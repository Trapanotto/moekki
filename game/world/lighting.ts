import { Group, Scene, SpotLight, Vector2, Vector3, Vector4 } from '../engine/index.ts'
import { occupancy } from '../engine/volume.ts'
import { homes } from '../grounds.ts'
import { Batch, type Palette } from './kit.ts'

// Two volumes insulate interior surfaces from the yard lights. The emissive coves
// use the distance to the closest point on the strip instead of a row of point lights.
const rooms = `
uniform highp sampler3D cabinField,saunaField,shoreField;
uniform bool fineLight,bounced;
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
  return .105+.895*exp(-3.2*occ);
}
const vec3 roomScale=vec3(24.);
const vec3 roomOffset=vec3(4.,.5,4.);
const vec3 roomTexel=1./vec3(192.,96.,224.);
uniform vec3 saunaOrigin, cabinOrigin;
uniform vec4 fireLight;
uniform vec2 doorLight;

float segmentDistance(vec3 p,float halfWidth) {
  p.z-=clamp(p.z,-halfWidth,halfWidth);
  return length(p);
}
`

export const panes = `
// Signed distance to the opening in the plane of the wall. A distant
// receiver sees softer muntin shadows as the source subtends a larger
// fraction of each pane.
float opening(vec2 hit,vec2 halfSize,float blur,bool divided){
 vec2 d=abs(hit)-halfSize;
 float outside=max(d.x,d.y);
 float mask=1.-smoothstep(-blur,blur,outside);
 if(!divided)return mask;
 float bar=min(abs(abs(hit.x)-halfSize.x/3.),abs(hit.y));
  return mask*(1.-min(.82,.096/(blur+.025))*(1.-smoothstep(.009,blur+.035,bar)));
}
// p.z is distance into the room. The outward axis toward the moon
// therefore has a negative Z component in the local window frame.
float moonPane(vec3 p,vec3 dir,vec2 size,bool bars){
 if(p.z<.05||p.y>size.y||dir.z>=-.04)return 0.;
 float t=-p.z/dir.z;
 vec2 hit=p.xy+t*dir.xy;
 return opening(hit,size,.014+.009*t,bars)*smoothstep(.05,.19,p.z);
}
float moonMask(vec3 p,vec3 dir,bool sauna){
 if(sauna) return moonPane(p-vec3(0.,1.512,-1.8),dir,vec2(.86,.55),false)
   +moonPane((p-vec3(-2.2,1.512,.24)).zyx,dir.zyx,vec2(.575,.55),false);
 return moonPane(p-vec3(0.,1.505,-2.8),dir,vec2(.86,.665),true)
   +moonPane((p-vec3(-3.2,1.505,-.15)).zyx,dir.zyx,vec2(.86,.665),true);
}
// Trace a short cone back to the pane. The indoor occupancy field
// contains the radio, stove and furniture but no moving shadow map.
float windowVisibility(highp sampler3D field,vec3 cell,vec3 axis,float lengthToPane){
 vec3 coord=(cell+vec3(4.,.5,4.))*24.;
 float end=lengthToPane-.19;
 float obstruction=0.;
 for(int i=0;i<9;i++){
   float s=.079+.062*float(i)+.032*float(i*i);
   if(s>end)break;
   vec3 at=(coord+s*axis*24.)/vec3(192.,96.,224.);
   obstruction+=textureLod(field,at,.57+.23*float(i)).r;
 }
 return exp(-4.9*obstruction);
}
float projectionMask(vec3 p,vec2 size,vec3 lamp,bool bars){
 float t=p.z/(p.z+lamp.z);
 return opening(mix(p.xy,lamp.xy,t),size,.019+.062*t,bars);
}
`
const illumination = `
// The warm ceiling above a lamp behaves as an area emitter. Trace the
// receiver back to its centre and add the broad, dimmer return from glass.
float projectPane(vec3 p,vec3 n,vec2 size,vec3 lamp,bool bars){
 if(p.z<.015||p.z>5.6||abs(p.x)>4.9)return 0.;
 float t=p.z/(p.z+lamp.z);
 vec2 hit=mix(p.xy,lamp.xy,t);
 float aperture=projectionMask(p,size,lamp,bars);
 vec3 toGlass=vec3(hit,0.)-p;
 float shade=.16+.84*max(0.,dot(n,normalize(toGlass)));
 vec2 edge=max(abs(p.xy)-size,0.);
 float dist=dot(edge,edge)+p.z*p.z;
 float spill=1./(1.+dist*.85);
 float falloff=(1.-smoothstep(3.,5.6,p.z))*smoothstep(.015,.52,p.z);
 return falloff*shade*(.44*spill*spill+aperture*3.36/(1.+.175*dist));
}
// Light from an open door widens and moves with the hinged leaf.
float thresholdLight(vec3 p,vec3 n,float amount){
 if(amount<.002||p.z<=0.||p.z>4.)return 0.;
 float halfGap=.577*amount;
 float t=p.z/(p.z+2.2);
 vec2 hit=mix(p.xy,vec2(-.11,2.27),t)-vec2(.577-halfGap,1.09);
 float mask=opening(hit,vec2(halfGap,1.04),.086+.24*t,false);
 return mask*amount*max(.13,dot(n,normalize(vec3(0.,2.27,-2.2)-p)))*
        (1.-smoothstep(1.4,4.,p.z));
}
float nearEdge(float d) {return .61+.39*smoothstep(0.,.33,d);}
float windowFill(vec3 p,vec3 n,vec2 size){
  vec2 relative=max(abs(p.xy)-size,0.);
  float d=length(vec3(relative,p.z));
  return (.12+.88*max(0.,dot(n,normalize(-p))))/(1.+d*d*1.4);
}
vec3 bounceLight(vec3 p,vec3 n,bool sauna){
  vec3 c=vec3(.059,.041,.029);
  // Floor bounce stays warm underneath chairs and cool light from the snow
  // catches the ceiling and the varnished edges facing the windows.
  c+=vec3(.209,.107,.052)*max(-n.y,0.)*exp(-max(.0,p.y)*.42);
  float throughPane=exp(-abs(p.x)*.95)*exp(-abs(p.z+(sauna?1.7:2.7))*.83);
  c+=vec3(.138,.266,.45)*throughPane*(.42+.58*max(0.,n.y));
  vec3 sky=vec3(.41,.66,1.) * (.27+.73*min(1.,sunTint.b*.29));
  if(sauna){

    float high=segmentDistance(p-vec3(1.97,1.396,-.12),1.32);
    float low=segmentDistance(p-vec3(1.94,.936,-.12),1.31);
    float foot=segmentDistance(p-vec3(.955,.614,-.12),1.34);
    // Grazing amber light above and below the back rail, occluded by the rail itself.
    float wall=smoothstep(2.034,2.073,p.x);
    float spill=wall*(1.8*exp(-6.*max(0.,high-.106))+1.7*exp(-9.*max(0.,low-.106)));
    float bottom=exp(-max(foot-.13,0.)*6.)*(1.-smoothstep(.41,.70,p.y));
    c+=vec3(1.,.499,.175)*(spill*1.38+bottom*1.79+.32*exp(-high*1.54));
    c+=vec3(.11,.251,.435)*windowFill(p-vec3(.05,1.45,-1.69),n,vec2(.87,.59));
    c+=vec3(.08,.17,.32)*windowFill((p-vec3(-2.09,1.4,.25)).zyx,n.zyx,vec2(.53,.55));
    c+=vec3(.19,.104,.049)*max(n.y,0.)*exp(-abs(p.y-.79)*1.5);
  }else{

    // Downward light through the pendant shade, and the softer return
    // from its brass lip, reflected by the rug and the table top.
    vec3 pendant=vec3(-.22,2.28,.24)-p;
    float throwDist=max(.0,pendant.y);
    float cone=1.-smoothstep(.31+.42*throwDist,.53+throwDist,length(pendant.xz));
    c+=vec3(.71,.391,.164)*cone*max(0.,dot(normalize(pendant),n))
       *smoothstep(.04,.24,throwDist)/(1.+.318*dot(pendant,pendant));
    vec3 fromRug=p-vec3(0.,.03,.1);
    vec3 fromTable=p-vec3(1.84,.89,.12);
    c+=vec3(.22,.071,.018)*(.31+.69*max(0.,-n.y))/(1.+dot(fromRug,fromRug)*.69);
    c+=vec3(.27,.141,.055)*smoothstep(.83,1.04,p.y)/(1.+dot(fromTable,fromTable)*1.48);
    c+=vec3(.18,.27,.41)*windowFill(p-vec3(0.,1.5,-2.68),n,vec2(.9,.62));
    c+=vec3(.095,.15,.26)*windowFill((p-vec3(-3.1,1.48,-.15)).zyx,n.zyx,vec2(.78,.72));
    float distanceToBed=length(max(abs(p.xz-vec2(1.779,-1.94))-vec2(1.055,.496),vec2(0.)));
    float distanceToDesk=length(max(abs(p.xz-vec2(1.84,.15))-vec2(.569,.327),vec2(0.)));
    c*=1.-.8*(1.-smoothstep(.0,.72,p.y))*exp(-min(distanceToBed,distanceToDesk)*4.7);
    c+=vec3(.112,.18,.243)*windowFill((p-vec3(3.1,1.49,.15)).zyx,n.zyx,vec2(.8,.69));
  }
  // Broad return from the snow surrounding the far bank.
  c+=sky*.11*max(n.y,0.)*exp(-abs(p.z+(sauna?1.8:2.8))*.61);
  vec3 stove=sauna?vec3(-1.34,.59,-1.02):vec3(-2.04,.7,-1.20);
  vec3 fromFire=stove-p;
  float facing=.36+.64*max(0.,dot(n,normalize(fromFire)));
  c+=vec3(1.,.341,.082)*facing*(sauna?fireLight.y:fireLight.z)/(1.+dot(fromFire,fromFire)*.91);
  // Amber light reflected by the floor in front of each firebox.
  vec3 ember=p-stove-vec3(0.,-.5,.68);
  c+=vec3(1.48,.412,.077)*exp(-dot(ember,ember)*.87)*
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
  if(bounced)lightSum.indirectDiffuse=(lightSum.indirectDiffuse*.17+
    albedo*bounceLight(cell,n,saunaRoom))*contact;
  else lightSum.indirectDiffuse*=.17*contact;
  // Evaluate the narrow, cool key separately from the diffuse room return.
  // The grid is shared by the visible volume and its footprint on surfaces.
  float moon=moonMask(cell,sunAxis,saunaRoom);
  if(moon>0. && dot(n,sunAxis)>0.){
    float reach=(cell.z+(saunaRoom?1.8:2.8))/-sunAxis.z;
    if(fineLight&&!mirrored)moon*=saunaRoom?
        windowVisibility(saunaField,cell+n*.049,sunAxis,reach):
        windowVisibility(cabinField,cell+n*.049,sunAxis,reach);
    direct(n,eye,sunAxis,sunTint*moon*1.46);
  }
  lightSum.directDiffuse*=mix(.94,contact,.69);
  lightSum.indirectSpecular*=.59;
  vec3 reflected=reflect(-eye,n);
  // Intersect the specular lobe with the actual back window plane.
  float r=max(.025,-reflected.z);
  float travel=max(0.,cell.z+boxSize.z)/r;
  vec2 onPane=abs(cell.xy+reflected.xy*travel-vec2(0.,1.49));
  float softness=.028+travel*roughness*roughness*.86;
  float aperture=opening(onPane,saunaRoom?vec2(.86,.55):vec2(.86,.665),softness,!saunaRoom);
  vec3 glassTint=vec3(.32,.586,.925);
  float grazing=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  float fresnel=.071+grazing*.39+metalness*.58;
  lightSum.indirectSpecular+=glassTint*aperture*fresnel
    *smoothstep(.035,.17,r)/(1.+softness*1.42);
  // The stove, kettle and varnished floor also see the side windows.
  float side=reflected.x>0.?1.:-1.;
  if((side<0.||!saunaRoom)&&abs(reflected.x)>.04){
    float d=max(0.,boxSize.x-side*cell.x)/abs(reflected.x);
    float blur=.071+d*roughness*roughness*.74;
    vec2 hit=cell.zy+reflected.zy*d-vec2(saunaRoom?.24:.15*side,1.5);
    float window=opening(hit,saunaRoom?vec2(.56,.55):vec2(.85,.66),blur,!saunaRoom);
    lightSum.indirectSpecular+=glassTint*window*fresnel*smoothstep(.04,.29,abs(reflected.x))/(1.+blur*1.93);
  }
  vec3 fromLamp=(saunaRoom?vec3(1.19,2.26,.35):vec3(-.24,2.29,.23))-cell;
  float lobe=1.-clamp(dot(reflected,normalize(fromLamp)),0.,1.);
  float width=.008+.125*roughness*roughness;
  lightSum.indirectSpecular+=vec3(.68,.318,.104)*fresnel*width/(width+lobe*2.)/
    (1.+dot(fromLamp,fromLamp)*.27);
}else if(worldSurface.y<3.37&&abs(worldSurface.x)<12.&&abs(worldSurface.z)<12.){
  vec3 n=surfaceNormal;
  vec3 p=worldSurface;
  float glow=0.;
  if(p.y<3.1){
    if(abs(cP.x)>3.2){
      float side=sign(cP.x);
      glow+=projectPane(vec3(cP.z-.15*side,cP.y-1.505,abs(cP.x)-3.2),
         vec3(n.z,n.y,n.x*side),vec2(.86,.665),vec3(.16,1.19,1.49),true);
    }
    if(cP.z>2.8){
      glow+=projectPane(vec3(abs(cP.x)-1.87,cP.y-1.505,cP.z-2.8),
        vec3(sign(cP.x)*n.x,n.yz),vec2(.72,.665),vec3(-1.46,1.14,2.27),true);
      glow+=.86*thresholdLight(cP-vec3(0.,0.,2.8),n,doorLight.x);
    }else if(cP.z< -2.8)glow+=projectPane(vec3(cP.x,cP.y-1.505,-cP.z-2.8),
      vec3(n.xy,-n.z),vec2(.86,.665),vec3(-.24,1.08,2.72),true);
    float houseGlow=glow;
    glow=0.;
    if(sP.x< -2.2)glow+=.82*projectPane(vec3(sP.z-.24,sP.y-1.512,-sP.x-2.2),
      vec3(n.zy,-n.x),vec2(.575,.552),vec3(-.31,.78,1.62),false);
    if(sP.z>1.8){
      glow+=.86*projectPane(sP-vec3(1.35,1.512,1.8),n,vec2(.44,.552),vec3(-.55,.78,1.53),true);
      glow+=.76*thresholdLight(sP-vec3(0.,0.,1.8),n,doorLight.y);
    }else if(sP.z< -1.8)glow+=.86*projectPane(vec3(sP.x,sP.y-1.512,-sP.z-1.8),
      vec3(n.xy,-n.z),vec2(.86,.552),vec3(.17,.74,1.75),false);
    // Light returning from the fireboxes modulates only their own windows.
    glow=houseGlow*(1.+.37*fireLight.z)+glow*(1.+.48*fireLight.y);
    glow*=1.-smoothstep(2.53,3.1,p.y);
  }
  vec3 fromPit=vec3(-2.7,.64,1.2)-p;
  float red=fireLight.x*max(.15,dot(n,normalize(fromPit)))/(1.+dot(fromPit,fromPit)*.4);
  vec3 bounce=vec3(1.,.371,.072)*glow*1.59+vec3(1.,.274,.053)*red;
  // A warm, grazing lobe picks up the window reflected in glazed
  // snow and the varnished planks. It vanishes below the horizon.
  if(n.y>.37 && p.y<1.16 && cP.x< -3.2){
    vec3 r=reflect(-eye,n);
    if(r.x>.02){
      float t=(-3.2-cP.x)/r.x;
      vec2 hit=cP.zy+t*r.zy-vec2(-.15,1.505);
      float lobe=opening(hit,vec2(.86,.665),.027+t*roughness*roughness*.37,true);
      float grazing=pow(1.-clamp(dot(eye,n),0.,1.),4.);
      lightSum.indirectSpecular+=vec3(1.,.49,.14)*lobe*(.059+.67*grazing)/(1.+t*.42);
    }
  }
  // Upward light from the sky reflected in the surrounding snow under eaves.
  bounce+=vec3(.073,.113,.181)*(.29+.71*max(-n.y,0.))*(1.-smoothstep(1.,3.24,p.y));
  // The lit patch beneath the side window returns warm light from the
  // snow to the bottom boards, the backs of the posts and the eaves.
  vec3 fromSnow=vec3(-1.43,.19,-.38)-p;
  float distance2=dot(fromSnow,fromSnow);
  float wrap=max(0.,dot(n,fromSnow)*inversesqrt(.02+distance2));
  bounce+=vec3(1.,.395,.117)*wrap*(.89+.43*fireLight.z)/(1.+distance2*.62);
  // Diminishing light from the rows of bulbs underneath the eaves.
  vec3 cRay=vec3(clamp(p.x,1.03,6.97),3.02,4.02)-p;
  vec3 sRay=vec3(clamp(p.x,-4.16,-.24),2.46,-3.07)-p;
  vec3 lampRay=dot(cRay,cRay)<dot(sRay,sRay)?cRay:sRay;
  bounce+=vec3(.96,.414,.101)*max(.12,dot(n,normalize(lampRay)))/(1.+1.53*dot(lampRay,lampRay));
  // A lantern's metal base interrupts the cone directly below the flame.
  // The pierced sides cast a softer ring on the snow around each post.
  if(p.y<1.11 && n.y>.02){
    vec2 offset=p.xz-(p.z<1.?vec2(-4.97,-1.67):p.x<.6?vec2(-1.12,7.93):vec2(2.11,5.6));
    float d2=dot(offset,offset);
    float band=smoothstep(.033,.22,d2)*(1.-smoothstep(.29,2.52,d2));
    float shape=abs(offset.x*offset.y)/(d2+.01);
    float halo=band*(.57+.43*smoothstep(.07,.41,shape))*(1.-smoothstep(.49,1.11,p.y));
    bounce+=vec3(.81,.317,.057)*halo*n.y;
  }
  if(bounced)lightSum.indirectDiffuse+=albedo*bounce*(1.-smoothstep(3.1,3.37,p.y));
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
  lightSum.directDiffuse*=mix(.48,1.,occ)*mix(.27,1.,lit);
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
  const bounced = { value: true }
  const fields = {
    cabinField: room(cabin),
    saunaField: room(sauna),
    shoreField: { value: occupancy(structures, new Vector3(-12, -0.5, -16), 224, 48, 240, 10) },
  }
  const origin = (h: typeof homes.cabin) => ({ value: new Vector3(h.x, h.floor, h.z) })
  const fireLight = { value: new Vector4() }
  const doorLight = { value: new Vector2() }
  scene.lighting = {
    functions: rooms + panes + illumination,
    shade:
      roomInfo +
      `
    illuminate(surfaceNormal,eye,interior,center,boxSize);
  ` +
      matte,
    uniforms: {
      ...fields,
      fineLight,
      bounced,
      fireLight,
      doorLight,
      saunaOrigin: origin(homes.sauna),
      cabinOrigin: origin(homes.cabin),
    },
  }
  return (t: number, pit: number, kiuas: number, hearth: number, fine: boolean, useBounce: boolean) => {
    bounced.value = useBounce
    fineLight.value = fine
    doorLight.value.set(
      Math.abs(Math.sin(cabin.hinge.rotation.y)),
      Math.abs(Math.sin(sauna.hinge.rotation.y)),
    )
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
  const light = new SpotLight(0xffcea0, power * 1.37, 4.3, angle * 0.87, 0.82, 1.74)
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
