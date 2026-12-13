import { Group, Scene, SpotLight, Vector3, Vector4 } from '../engine/index.ts'
import { occupancy } from '../engine/volume.ts'
import { homes } from '../grounds.ts'
import { Batch, type Palette } from './kit.ts'

// Two volumes insulate interior surfaces from the yard lights. The emissive coves
// use the distance to the closest point on the strip instead of a row of point lights.
const rooms = `
uniform highp sampler3D cabinField,saunaField,shoreField;
uniform bool fineLight;
// Integrate the density of a widening cone around the surface normal. The two
// rings cover details on the scale of planks and furniture respectively.
float visibility(highp sampler3D field,vec3 voxel, vec3 n,vec3 inv){
  vec3 u=normalize(cross(n,abs(n.z)>.94?vec3(1,0,0):vec3(0,0,1)));
  vec3 v=cross(n,u);
  float blockage=0.;
  for(int i=0;i<2;i++){
    float span=i==0?2.55:7.6;
    float level=i==0?1.37:2.95;
    vec3 centre=(voxel+span*n)*inv;
    vec3 dx=u*inv*span*.97,dy=v*inv*span*.97;
    float density=textureLod(field,centre+dx,level).r+textureLod(field,centre-dx,level).r+
                  textureLod(field,centre+dy,level).r+textureLod(field,centre-dy,level).r;
    blockage+=density*(i==0?.86:1.25);
  }
  return .265+.735*exp(-.92*blockage);
}
// Broad penumbra from the practical lamp. Sample farther along the ray
// at larger footprints, ending before the emitter's own housing.
float practical(highp sampler3D field, vec3 voxel, vec3 n,vec3 delta, vec3 inv){
  float dist=length(delta);
  vec3 dir=delta/max(dist,.001);
  if(dot(n,dir)<.01)return 1.;
  float occ=0.;
  for(int i=0;i<8;i++){
    float d=2.6+float(i)*2.3+float(i*i)*.52;
    if(d>=dist-4.3)break;
    float level=1.15+.24*float(i);
    occ+=textureLod(field,(voxel+n*1.62+dir*d)*inv,level).r;
  }
  return .16+.84*exp(-2.7*occ);
}
const vec3 roomScale=vec3(24.);
const vec3 roomOffset=vec3(4.,.5,4.);
const vec3 roomTexel=1./vec3(192.,96.,224.);
uniform vec3 saunaOrigin, cabinOrigin;uniform vec4 fireLight;

float segmentDistance(vec3 p,float halfWidth) {
  p.z-=clamp(p.z,-halfWidth,halfWidth);
  return length(p);
}
// Near-field spill from a mullioned window. Two soft lobes approximate
// the projected opening and the diffuse return from the snow beneath it.
float glazingLight(vec2 d,float width){
 float spread=max(0.,d.y);
 float u=d.x/(width+.206*spread);
 float falloff=1./(1.+.52*spread*spread);
 float edge=1.-smoothstep(.57,1.19,abs(u));
 float bars=smoothstep(.018,.093+.034*spread,abs(abs(u)-.319));
 float sill=smoothstep(.041,.77,spread);
 return falloff*edge*(.56+.44*bars)*sill;
}
float nearEdge(float d) {return .61+.39*smoothstep(0.,.33,d);}
float windowFill(vec3 p,vec3 n,vec2 size){
  vec2 relative=max(abs(p.xy)-size,0.);
  float d=length(vec3(relative,p.z));
  return (.12+.88*max(0.,dot(n,normalize(-p))))/(1.+d*d*1.4);
}
vec3 bounceLight(vec3 p,vec3 n,bool sauna){
  vec3 c=vec3(.112,.071,.051);
  // Floor bounce stays warm underneath chairs and cool light from the snow
  // catches the ceiling and the varnished edges facing the windows.
  c+=vec3(.144,.071,.026)*max(-n.y,0.)*exp(-max(.0,p.y)*.51);
  float throughPane=exp(-abs(p.x)*.95)*exp(-abs(p.z+(sauna?1.7:2.7))*.83);
  c+=vec3(.138,.266,.45)*throughPane*(.42+.58*max(0.,n.y));
  if(sauna){
    float high=segmentDistance(p-vec3(1.97,1.396,-.12),1.32);
    float low=segmentDistance(p-vec3(1.94,.936,-.12),1.31);
    float foot=segmentDistance(p-vec3(.955,.614,-.12),1.34);
    // Grazing amber light above and below the back rail, occluded by the rail itself.
    float wall=smoothstep(2.034,2.073,p.x);
    float spill=wall*(1.8*exp(-6.*max(0.,high-.106))+1.7*exp(-9.*max(0.,low-.106)));
    float bottom=exp(-max(foot-.13,0.)*6.)*(1.-smoothstep(.41,.70,p.y));
    c+=vec3(1.,.499,.175)*(spill+bottom*1.65+.114*exp(-high*1.7));
    c+=vec3(.11,.251,.435)*windowFill(p-vec3(.05,1.45,-1.69),n,vec2(.87,.59));
    c+=vec3(.08,.17,.32)*windowFill((p-vec3(-2.09,1.4,.25)).zyx,n.zyx,vec2(.53,.55));
    c+=vec3(.19,.104,.049)*max(n.y,0.)*exp(-abs(p.y-.79)*1.5);
  }else{
    c+=vec3(.18,.27,.41)*windowFill(p-vec3(0.,1.5,-2.68),n,vec2(.9,.62));
    c+=vec3(.095,.15,.26)*windowFill((p-vec3(-3.1,1.48,-.15)).zyx,n.zyx,vec2(.78,.72));
    c+=vec3(.032,.021,.012);
    float distanceToBed=length(max(abs(p.xz-vec2(1.779,-1.94))-vec2(1.055,.496),vec2(0.)));
    float distanceToDesk=length(max(abs(p.xz-vec2(1.84,.15))-vec2(.569,.327),vec2(0.)));
    c*=1.-.82*(1.-smoothstep(.0,.72,p.y))*exp(-min(distanceToBed,distanceToDesk)*4.7);
    c+=vec3(.112,.18,.243)*windowFill((p-vec3(3.1,1.49,.15)).zyx,n.zyx,vec2(.8,.69));
  }
  vec3 stove=sauna?vec3(-1.34,.59,-1.02):vec3(-2.04,.7,-1.20);
  vec3 fromFire=stove-p;
  float facing=.36+.64*max(0.,dot(n,normalize(fromFire)));
  c+=vec3(1.,.341,.082)*facing*(sauna?fireLight.y:fireLight.z)/(1.+dot(fromFire,fromFire)*.91);
  // Amber light reflected by the floor in front of each firebox.
  vec3 ember=p-stove-vec3(0.,-.5,.68);
  c+=vec3(1.18,.287,.041)*exp(-dot(ember,ember)*.94)*
     (sauna?fireLight.y:fireLight.z)*(.33+.67*max(.0,n.y));
  return c;
}
`
const roomInfo = `
vec3 sP=worldSurface-saunaOrigin;
vec3 cP=worldSurface-cabinOrigin;
bool saunaRoom=all(lessThan(abs(sP.xz),vec2(2.135,1.735))) && sP.y<2.398 && sP.y>-.033;
bool cabinRoom=all(lessThan(abs(cP.xz),vec2(3.135,2.735))) && cP.y<2.848 && cP.y>-.033;
bool interior=saunaRoom||cabinRoom;
vec3 center=saunaRoom?saunaOrigin:cabinOrigin;
vec3 cell=saunaRoom?sP:cP;
vec3 boxSize=saunaRoom?vec3(2.10,2.36,1.70):vec3(3.10,2.81,2.70);
`

const matte = `
if(interior) {
  vec3 n=surfaceNormal;
  vec3 wallDist=boxSize-abs(cell);
  wallDist.y=min(wallDist.y,cell.y);
  // Avoid applying corner falloff to the surface's own plane.
  vec3 edge=wallDist+abs(n)*.38;
  float contact=nearEdge(edge.x)*nearEdge(edge.y)*nearEdge(edge.z);
  if(!saunaRoom)contact*=.66+.34*smoothstep(0.,.86,edge.y);
  if(saunaRoom){
    float under=(1.-smoothstep(.07,.76,cell.y))*smoothstep(.55,1.46,cell.x);
    contact*=1.-.72*under;
  }
  lightSum.indirectDiffuse=(lightSum.indirectDiffuse*.17+
    albedo*bounceLight(cell,n,saunaRoom))*contact;
  lightSum.directDiffuse*=mix(1.,contact,.63);
  lightSum.indirectSpecular*=.62;
  vec3 reflected=reflect(-eye,n);
  // Intersect the specular lobe with the actual back window plane.
  float r=max(.025,-reflected.z);
  float travel=max(0.,cell.z+boxSize.z)/r;
  vec2 onPane=abs(cell.xy+reflected.xy*travel-vec2(0.,1.49));
  float softness=.028+travel*roughness*roughness*.86;
  float aperture=1.-smoothstep(-softness,softness,max(onPane.x-.83,onPane.y-.58));
  vec3 glassTint=vec3(.19,.331,.51);
  float grazing=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  lightSum.indirectSpecular+=glassTint*aperture*(.061+grazing*.37+metalness*.61)
    *smoothstep(.035,.17,r)/(1.+softness*1.83);
}else if(worldSurface.y<3.37&&abs(worldSurface.x)<12.&&abs(worldSurface.z)<12.){
  vec3 n=surfaceNormal;
  vec3 p=worldSurface;
  float spill=glazingLight(vec2(p.z+.15,.8-p.x),.86)
       +glazingLight(vec2(abs(p.x-4.)-1.87,p.z-2.8),.75)
       +.72*glazingLight(vec2(p.x+.85,p.z+4.3),.52)
       +.71*glazingLight(vec2(p.z+5.86,-4.4-p.x),.58);
  float away=abs(p.y-.37);
  float glow=spill*(.35+.65*max(n.y,0.))/(1.+away*away*1.8);
  vec3 fromPit=vec3(-2.7,.64,1.2)-p;
  float red=fireLight.x*max(.15,dot(n,normalize(fromPit)))/(1.+dot(fromPit,fromPit)*.4);
  vec3 bounce=vec3(1.,.431,.121)*glow*.975+vec3(1.,.254,.039)*red;
  // Upward light from the sky reflected in the surrounding snow under eaves.
  bounce+=vec3(.073,.113,.181)*(.29+.71*max(-n.y,0.))*(1.-smoothstep(1.,3.24,p.y));
  // Diminishing light from the rows of bulbs underneath the eaves.
  vec3 eave=abs(cP.z-4.02)<abs(sP.z-3.07)?vec3(clamp(p.x,1.03,6.97),3.02,4.02)
    :vec3(clamp(p.x,-4.16,-.24),2.46,-3.03);
  vec3 lampRay=eave-p;
  bounce+=vec3(.594,.27,.081)*max(.12,dot(n,normalize(lampRay)))/(1.+2.*dot(lampRay,lampRay));
  lightSum.indirectDiffuse+=albedo*bounce;
}
if(fineLight && !mirrored){
  vec3 n=normalize(worldNormal)*(gl_FrontFacing?1.:-1.);
  float occ=1.,lit=1.;
  vec3 cellC=(cP+roomOffset)*roomScale, cellS=(sP+roomOffset)*roomScale;
  if(all(lessThan(abs(cP.xz-vec2(0.,.62)),vec2(3.82,4.41))) && cP.y<3.46){
    occ=visibility(cabinField,cellC,n,roomTexel);
    if(cabinRoom) lit=practical(cabinField,cellC,n,(vec3(-.24,2.29,.23)-cP)*roomScale,roomTexel);
  }else if(all(lessThan(abs(sP.xz-vec2(0.,.62)),vec2(2.84,3.49))) && sP.y<3.24){
    occ=visibility(saunaField,cellS,n,roomTexel);
    if(saunaRoom) lit=practical(saunaField,cellS,n,(vec3(.084,1.68,.29)-sP)*roomScale,roomTexel);
  }
  if(!interior && worldSurface.y<2.5 && all(lessThan(abs(worldSurface.xz-vec2(-4.,-4.)),vec2(7.,11.73)))){
    vec3 lawn=(worldSurface+vec3(12.,.5,16.))*10.;
    occ*=visibility(shoreField,lawn,n,1./vec3(224.,48.,240.));
  }
  lightSum.indirectDiffuse*=occ;
  lightSum.indirectSpecular*=mix(.20,1.,occ);
  lightSum.directDiffuse*=mix(.51,1.,occ)*mix(.42,1.,lit);
  lightSum.directSpecular*=mix(.61,1.,lit);
}

`
type Lodge = { base: Group; hinge: Group }
export function lightRooms(scene: Scene, cabin: Lodge, sauna: Lodge, structures: Group) {
  const room = (building: Lodge) => ({
    value: occupancy(
      building.base,
      building.base.position.clone().sub(new Vector3(4, 0.5, 4)),
      192,
      96,
      224,
      24,
      building.hinge,
    ),
  })
  const fineLight = { value: true }
  const fields = {
    cabinField: room(cabin),
    saunaField: room(sauna),
    shoreField: { value: occupancy(structures, new Vector3(-12, -0.5, -16), 224, 48, 240, 10) },
  }
  const origin = (h: typeof homes.cabin) => ({ value: new Vector3(h.x, h.floor, h.z) })
  const fireLight = { value: new Vector4() }
  scene.lighting = {
    functions: rooms,
    shade:
      roomInfo +
      `
    illuminate(surfaceNormal,eye,interior,center,boxSize);
  ` +
      matte,
    uniforms: {
      ...fields,
      fineLight,
      fireLight,
      saunaOrigin: origin(homes.sauna),
      cabinOrigin: origin(homes.cabin),
    },
  }
  return (t: number, pit: number, kiuas: number, hearth: number, fine: boolean) => {
    fineLight.value = fine
    const shimmer = 1 + 0.095 * Math.sin(t * 5.81) + 0.048 * Math.sin(t * 13.26)
    fireLight.value
      .set(0.45 * Math.min(1, pit / 14), 0.298 * Math.min(1, kiuas / 10), 0.56 * Math.min(1, hearth / 10), 0)
      .multiplyScalar(shimmer)
  }
}

export function downlight(
  root: Group,
  b: Batch,
  p: Palette,
  x: number,
  y: number,
  z: number,
  power: number,
  angle: number,
  tx = x,
  tz = z,
) {
  b.pole(p.graphite, x, y - 0.003, z, 0.074, 0.012, 0, 0, 0.074, 24)
  b.pole(p.glow, x, y - 0.011, z, 0.048, 0.006, 0, 0, 0.048, 24)
  const light = new SpotLight(0xffd5a3, power, 4.3, angle, 0.89, 1.74)
  light.position.set(x, y - 0.048, z)
  light.target.position.set(tx, 0.17, tz)
  light.castShadow = true
  light.shadow.mapSize.set(768, 768)
  light.shadow.camera.near = 0.06
  light.shadow.camera.far = 4.35
  light.shadow.normalBias = 0.005
  light.shadow.bias = -0.00029
  light.shadow.radius = 3.4
  root.add(light, light.target)
}
