import {
  Mesh,
  InstancedMesh,
  SurfaceMaterial,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  type Material,
  type Shader,
  type Texture,
} from './scene.ts'

// A finish belongs to the shared texture, so clones can retain it while
// also supplying their own material-specific pigment or deformation.
export const finishes = new WeakMap<Texture, (shader: Shader) => void>()

// Fixed locations keep VAOs reusable for colour, lake reflection and shadow passes.
export const slots: Record<string, number> = {
  position: 0,
  normal: 1,
  uv: 2,
  color: 3,
  instanceMatrix: 4,
  instanceColor: 8,
  bend: 9,
  shape: 10,
  track: 11,
  cutFace: 12,
  cutTag: 13,
  limbs: 9,
  weights: 10,
  blink: 14,
  speak: 15,
}
const attributes = `
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec3 color;
layout(location=4) in mat4 instanceMatrix;
layout(location=8) in vec3 instanceColor;
uniform mat4 modelMatrix,modelViewMatrix,viewMatrix,projectionMatrix;
uniform vec3 cameraPosition;
`
const output = `
out vec4 pixel;
uniform vec3 cameraPosition;
uniform float exposure;
vec3 displayColor(vec3 rgb){
  // The ACES reference and output transforms (fit by Stephen Hill). Bright
  // flames lose saturation like film instead of clipping one channel.
  vec3 x=max(vec3(0.),rgb*exposure*1.78);
  x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;
  x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);
  x=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);
  return mix(1.055*pow(x,vec3(1./2.4))-.055,12.92*x,lessThan(x,vec3(.0031308)));
}
`
// WebGL links an entire lighting program for every vertex variant. Select
// the per-draw transform without recompiling the fragment stage for tints,
// plain meshes and instances. Depth and unlit shaders remain specialized.
const litTransform = `
 if(tintVertices)vColor*=color;
 if(drawInstances)model*=instanceMatrix;
 if(tintInstances)vColor*=instanceColor;
`
const basicTransform = `
 #ifdef TINT
 vColor*=color;
 #endif
 #ifdef INSTANCED
 model*=instanceMatrix;
 #endif
 #ifdef COLORED_INSTANCES
 vColor*=instanceColor;
 #endif`
const vertex = `
out vec3 worldSurface,worldNormal,vColor;
out vec2 st;
uniform float screenHeight,pointSize,billboardAngle;
void main(){
 vec3 transformed=position;
 /*deform*/
 mat4 model=modelMatrix;
 vColor=vec3(1.);
 /*transform*/
 st=uv;
 worldSurface=(model*vec4(transformed,1.)).xyz;
 worldNormal=vec3(0.,1.,0.);
 #ifdef LIT
 mat3 basis=mat3(model);
 vec3 norms=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
 worldNormal=normalize(basis*(normal/max(norms,vec3(1e-10))));
 #endif
 vec4 view=viewMatrix*vec4(worldSurface,1.);
 #ifdef BILLBOARD
 float c=cos(billboardAngle),s=sin(billboardAngle);
 view.xy+=mat2(c,s,-s,c)*(position.xy*vec2(length(model[0].xyz),length(model[1].xyz)))-(mat3(viewMatrix)*mat3(model)*position).xy;
 view.z=(viewMatrix*model)[3].z;
 #endif
 #ifdef POINTS
 gl_PointSize=pointSize*screenHeight*.5/max(.02,-view.z);
 #endif
 gl_Position=projectionMatrix*view;
}
`
const brdf = `
uniform vec3 skyLight,groundLight,sunTint,sunAxis;
uniform int lights;
uniform vec4 lightPosition[32],lightEnergy[32],lightAxis[32],lightCone[32];
uniform mat4 shadowMatrix[5];
uniform vec4 shadowParams[5];
uniform highp sampler2DArrayShadow sunDepth,indoorDepth;
uniform bool receive,writeFinish;
uniform float roughness,metalness,bumpScale;
uniform sampler2D relief,slopes,environment;
// Where each surrounding was captured, and how far its image has faded in.
uniform vec4 probes[4];
// The open house of the village: middle and half size of room and hall.
uniform vec4 guestRoom,guestHall;
uniform vec3 guestLevel;
bool guesting=false;
bool enterGuest(vec3 p,inout vec3 centre,inout vec3 size){
 float up=p.y-guestLevel.x;
 if(up<-.06)return false;
 vec2 a=abs(p.xz-guestRoom.xy)-guestRoom.zw,b=abs(p.xz-guestHall.xy)-guestHall.zw;
 if(max(a.x,a.y)<.05&&up<guestLevel.y+.05){
  centre=vec3(guestRoom.x,guestLevel.x,guestRoom.y);size=vec3(guestRoom.z,guestLevel.y,guestRoom.w);
  guesting=true;
 }else if(max(b.x,b.y)<.05&&up<guestLevel.z+.05){
  centre=vec3(guestHall.x,guestLevel.x,guestHall.y);size=vec3(guestHall.z,guestLevel.z,guestHall.w);
  guesting=true;
 }
 return guesting;
}
struct Lighting {vec3 directDiffuse,directSpecular,indirectDiffuse,indirectSpecular;};
Lighting lightSum;
vec3 albedo,f0;
float width2,surfaceRoughness;
float indoorTransmission=.03;
float microVariance=0.,microRough=1.,microShade=1.;

// Eight Vogel-disk taps, in texels. Shadow atlases have just one level.
// Explicit gradients avoid implicit derivatives in divergent light loops.
const vec2 disk[8]=vec2[8](
  vec2(0.25000000,0.00000000),
  vec2(-0.31928915,0.29249691),
  vec2(0.04886887,-0.55687686),
  vec2(0.40244956,0.52491366),
  vec2(-0.73853680,-0.13062692),
  vec2(0.69959775,-0.44504269),
  vec2(-0.23398729,0.87048834),
  vec2(-0.44629073,-0.85925816));
float block(int layer,vec3 n){
 if(!receive)return 1.;
 vec4 p=shadowParams[layer];
 vec4 clip=shadowMatrix[layer]*vec4(worldSurface+p.x*n,1.);
 vec3 at=clip.xyz/clip.w*.5+.5;
 if(any(greaterThan(abs(at-.5),vec3(.5))))return 1.;
 float z=at.z+p.y;
 // The edge of the roof's long shadow blurs with its distance from the eaves.
 if(layer==0)p.z*=1.+2.6*smoothstep(8.5,14.,worldSurface.z);
 float sum=0.;
 for(int i=0;i<8;i++){
   vec2 uv=at.xy+disk[i]*p.z;
   sum+=layer==0?textureGrad(sunDepth,vec4(uv,0.,z),vec2(0.),vec2(0.)):textureGrad(indoorDepth,vec4(uv,float(layer-1),z),vec2(0.),vec2(0.));
 }
 float visible=.125*sum;
 // The yard atlas ends in the open. Let long tree shadows fade out there.
 if(layer==0)visible=mix(visible,1.,smoothstep(.27,.49,max(max(abs(at.x-.5),abs(at.y-.5)),at.z-.5)+.028*sin(worldSurface.x*.83+worldSurface.z*.41)+.019*sin(worldSurface.z*1.37-worldSurface.x*.52)));
 if(layer==0 && p.w>0. && visible>.0 && worldSurface.y<4.){
   // The animal atlas uses exactly the same sun transform at lower
   // resolution. Four bilinear comparisons soften moving silhouettes.
   float body=0.;
   for(int i=0;i<4;i++){
     vec2 r=vec2(i<2?-.48:.48,(i&1)==0?-.48:.48);
     body+=textureGrad(indoorDepth,vec4(at.xy+r*p.w,4.,z-.00011),vec2(0.),vec2(0.));
   }
   visible=min(visible,.25*body);
 }
 return visible;
}
// Isotropic GGX with height-correlated masking. All radiance is scene-linear.
void direct(vec3 n,vec3 view,vec3 l,vec3 flux){
 float nl=dot(n,l);
 if(nl<=0.)return;
 vec3 h=normalize(view+l);
 float nv=max(.002,dot(n,view)),nh=max(0.,dot(n,h)),vh=max(0.,dot(view,h));
 float den=nh*nh*(width2-1.)+1.;
 float distribution=width2/(3.141593*den*den);
 float masking=.5/max(.0001,nl*sqrt(nv*nv*(1.-width2)+width2)+nv*sqrt(nl*nl*(1.-width2)+width2));
 vec3 reflectance=mix(f0,vec3(1.),pow(1.-vh,5.));
 lightSum.directDiffuse+=flux*(.3183099*nl)*albedo;
 lightSum.directSpecular+=flux*nl*reflectance*distribution*masking;
}
// High dynamic range images of the surroundings: yard or forest, cottage,
// sauna and refuge. Each is an octahedral map, filtered with the GGX lobe
// in four steps of roughness. The fifth row holds relative irradiance.
vec3 surround(int room,vec3 d,float row){
 d/=abs(d.x)+abs(d.y)+abs(d.z);
 vec2 p=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x<0.?-1.:1.,d.z<0.?-1.:1.);
 vec2 at=(vec2(float(room),row)*128.+64.+62.*p)/vec2(512.,640.);
 return textureLod(environment,at,0.).rgb;
}
vec3 glossy(int room,vec3 d,float rough){
 float row=clamp(rough*4.,0.,3.);
 float low=floor(min(row,2.));
 return mix(surround(room,d,low),surround(room,d,low+1.),row-low);
}
// Karis' fit of the split-sum integral over the GGX lobe.
vec3 environmentResponse(float nv,float rough){
 vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
 float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
 vec2 ab=vec2(-1.04,1.04)*a+r.zw;
 // Rough metal loses energy between its facets. Return it as colour.
 vec3 once=f0*ab.x+ab.y;
 return once*(1.+f0*(1./max(.2,ab.x+ab.y)-1.));
}
void illuminate(vec3 n,vec3 view,bool indoor,vec3 center,vec3 boxSize){
 lightSum.directDiffuse=lightSum.directSpecular=vec3(0.);
 vec3 sky=mix(groundLight,skyLight,.5+.5*n.y);
 lightSum.indirectDiffuse=albedo*(.31831*sky+vec3(.073,.071,.067));
 vec3 r=reflect(-view,n);
 float edge=pow(max(0.,1.-max(dot(view,n),0.)),5.);
 vec3 env=mix(vec3(.039,.041,.058),vec3(.143,.168,.205),r.y*.5+.5);
 env+=vec3(.63,.392,.171)*pow(max(0.,dot(r,normalize(vec3(.66,.31,.67)))),mix(24.,2.,surfaceRoughness));
 lightSum.indirectSpecular=mix(f0,vec3(1.),edge*.74)*env;
 int room=!indoor?0:guesting?1:center.z>50.?3:center.x<1.?2:1;
 vec4 probe=probes[room];
 if(probe.w>0.){
   vec3 seen=r;
   if(indoor){
     // Walls are close. Follow the reflection to the wall it really meets.
     vec3 low=center-vec3(boxSize.x,0.,boxSize.z)-worldSurface,high=center+boxSize-worldSurface;
     vec3 reach=mix(low/min(r,-vec3(1e-4)),high/max(r,vec3(1e-4)),step(0.,r));
     float t=max(.05,min(reach.x,min(reach.y,reach.z)));
     seen=worldSurface+t*r-(guesting?center+vec3(0.,1.4,0.):probe.xyz);
   }
   float nv=max(0.,dot(view,n));
   vec3 image=glossy(room,seen,surfaceRoughness)*environmentResponse(nv,surfaceRoughness);
   // A normal bent by relief can reflect into its own surface.
   float horizon=clamp(1.+1.6*dot(r,normalize(worldNormal)*(gl_FrontFacing?1.:-1.)),0.,1.);
   lightSum.indirectSpecular=mix(lightSum.indirectSpecular,image*horizon*horizon,probe.w);
   // Keep the calibrated level of the ambient light. Its direction and
   // colour now come from what the surface actually faces.
   vec3 around=surround(room,n,4.);
   // The ambient light already carries the hue of the sky. Do not tint twice.
   around=mix(vec3(dot(around,vec3(.2126,.7152,.0722))),around,indoor?.7:.32);
   lightSum.indirectDiffuse*=mix(vec3(1.),around,probe.w*(indoor?.4:.6));
 }
 lightSum.indirectDiffuse*=microShade;
 lightSum.indirectSpecular*=microShade;
 if(dot(n,sunAxis)>0.)direct(n,view,sunAxis,sunTint*(indoor?indoorTransmission:block(0,n)*smoothstep(0.,.07,dot(n,sunAxis))));
 for(int i=0;i<lights;i++){
   vec3 ray=lightPosition[i].xyz-worldSurface;
   float d2=dot(ray,ray),range=lightPosition[i].w;
   if(d2>range*range||dot(n,ray)<=0.)continue;
   float d=sqrt(d2);
   vec3 l=ray/max(.001,d);
   float falloff=1.-pow(d/range,4.);
   // A finite emitter keeps nearby leather and glass below clipping.
   float power=falloff*falloff/max(.01,pow(sqrt(d2+lightCone[i].z),lightEnergy[i].w));
   if(lightCone[i].y>0.){
     float angle=dot(-l,lightAxis[i].xyz);
     if(angle<lightAxis[i].w)continue;
     power*=smoothstep(lightAxis[i].w,lightCone[i].x,angle)*block(int(lightCone[i].y),n);
   }else if(indoor&&any(greaterThan(abs(lightPosition[i].xz-center.xz),boxSize.xz+.08)))power*=.025;
   direct(n,view,l,lightEnergy[i].rgb*power);
 }
}
// Convert the derivative of a height in metres into a surface gradient.
// A bounded tilt keeps tiny objects and grazing footprints well behaved.
vec3 raisedNormal(vec3 n,vec2 slope,float cap){
 vec3 u=dFdx(worldSurface),v=dFdy(worldSurface);
 vec3 x=cross(v,n),y=cross(n,u);
 float area=dot(x,u);
 vec3 tilt=sign(area)*(slope.x*x+slope.y*y)/max(1e-9,abs(area));
 return normalize(n-tilt*inversesqrt(1.+dot(tilt,tilt)/(cap*cap)));
}
// The normal map stores gradients per texel, their mean square and the
// height. What the mip levels average away returns as roughness.
vec3 detailedNormal(vec3 n){
 if(bumpScale==0.)return n;
 vec4 m=texture(slopes,st);
 vec2 size=vec2(textureSize(slopes,0));
 vec2 dx=dFdx(st)*size,dy=dFdy(st)*size;
 float cap=mix(.32,.048,smoothstep(.0,.53,metalness));
 n=raisedNormal(n,vec2(dot(m.xy,dx),dot(m.xy,dy))*bumpScale,cap);
 vec3 u=dFdx(worldSurface),v=dFdy(worldSurface);
 float density=(dot(dx,dx)+dot(dy,dy))/max(1e-12,dot(u,u)+dot(v,v));
 microVariance=min(.12,max(0.,m.z-dot(m.xy,m.xy))*bumpScale*bumpScale*density);
 // Raised fibres are worn smooth. Pores and gaps stay rough and dim.
 float mean=textureLod(slopes,st,20.).a;
 float height=clamp((m.a-mean)/(.12+mean),-1.,1.);
 microRough=1.-.1*height;
 microShade=1.+.2*min(0.,height);
 return n;
}
`
// A surface can change maps without relinking the room lighting. Unlit
// materials keep their smaller, specialized particle and sprite paths.
const surfaceColor = `
 if(hasEmit)totalEmissiveRadiance*=texture(emberMap,st).rgb;
 vec4 texel=hasMap?texture(map,st):vec4(1.);
 diffuseColor*=texel;`
const unlitColor = `
 #ifdef FIRE_MAP
 totalEmissiveRadiance*=texture(emberMap,st).rgb;
 #endif
 #ifdef ALBEDO
 #ifdef POINTS
 vec4 texel=texture(map,vec2(gl_PointCoord.x,1.-gl_PointCoord.y));
 #else
 vec4 texel=texture(map,st);
 #endif
 diffuseColor*=texel;
 #endif`
const fragment = `
in vec3 worldSurface,worldNormal,vColor;
in vec2 st;
uniform sampler2D map,emberMap;
uniform vec4 tint,haze;
uniform vec3 glow;
uniform bool hasMap,hasGrain,hasEmit;
uniform float cut;
uniform bool mirrored;
#ifdef LIT
/*lighting*/
#endif
void main(){
 if(mirrored&&worldSurface.y<-.017)discard;
 vec3 vViewPosition=cameraPosition-worldSurface;
 vec4 diffuseColor=tint*vec4(vColor,1.);
 vec3 totalEmissiveRadiance=glow;
 /*baseColor*/
 /*pigment*/
 if(cut>0.){
  float w=max(.001,fwidth(diffuseColor.a));
  diffuseColor.a=smoothstep(cut-w*.5,cut+w*.5,diffuseColor.a);
  if(diffuseColor.a<.01)discard;
 }
 vec3 result=diffuseColor.rgb;
 #ifdef LIT
 vec3 eye=normalize(vViewPosition);
 vec3 surfaceNormal=detailedNormal(normalize(worldNormal)*(gl_FrontFacing?1.:-1.));
 float grain=roughness;
 grain*=microRough;
 if(hasGrain)grain*=mix(1.13,.74,texel.g);
 /*finish*/
 // Approximate filtering of the microfacet distribution across a pixel.
 vec3 gx=dFdx(surfaceNormal),gy=dFdy(surfaceNormal);
 float variance=min(.064,.065*(dot(gx,gx)+dot(gy,gy)))+microVariance;
 width2=min(1.,pow(clamp(grain,.145,1.),4.)+variance);
 surfaceRoughness=sqrt(sqrt(width2));
 albedo=diffuseColor.rgb*(1.-metalness);
 f0=mix(vec3(.04),diffuseColor.rgb,metalness);
 /*room*/
 /*response*/
 result=lightSum.directDiffuse+lightSum.indirectDiffuse+lightSum.directSpecular+lightSum.indirectSpecular+totalEmissiveRadiance;
 #endif
 float extinction=exp(-haze.w*haze.w*dot(vViewPosition,vViewPosition));
 pixel=vec4(mix(haze.rgb,result,extinction),diffuseColor.a);
 #ifdef LIT
 if(writeFinish)pixel.a=clamp(surfaceRoughness,.12,1.);
 #endif
 /*display*/
}
`
const depth = `
in vec2 st;
uniform sampler2D map;
uniform float cut;
void main(){
 #ifdef ALBEDO
 if(texture(map,st).a<cut)discard;
 #endif
}
`
// Screen-space movement since the last frame. Only objects with a moving
// transform are drawn, everything else follows from depth and camera.
const travel = `
in vec2 st;
in vec4 nowAt,wasAt;
uniform sampler2D map;
uniform float cut;
void main(){
 #ifdef ALBEDO
 if(texture(map,st).a<cut)discard;
 #endif
 pixel=vec4(.5*(nowAt.xy/nowAt.w-wasAt.xy/max(.001,wasAt.w)),0.,0.);
}
`
export function source(
  o: Mesh | null,
  m: Material,
  scene: Scene,
  shadow = false,
  screen = false,
  motion = false,
): Shader {
  const custom = m instanceof ShaderMaterial
  const features: string[] = []
  if (o instanceof InstancedMesh) {
    features.push('INSTANCED')
    if (o.instanceColor && !shadow) features.push('COLORED_INSTANCES')
  }
  if (o instanceof Points) features.push('POINTS')
  if (o instanceof Sprite || (o && m instanceof SpriteMaterial)) features.push('BILLBOARD')
  if (m.vertexColors && !shadow) features.push('TINT')
  if (m.map && (!shadow || m.alphaTest > 0)) features.push('ALBEDO')
  if (m.bumpMap && !shadow) features.push('BUMP')
  if (m.roughnessMap && !shadow) features.push('GRAIN')
  if (m.emissiveMap && !shadow) features.push('FIRE_MAP')
  if (m instanceof SurfaceMaterial && !shadow) features.push('LIT')
  const lit = features.includes('LIT')
  const model = lit && m instanceof SurfaceMaterial ? m.lightingModel : undefined
  const illumination = lit
    ? (m instanceof SurfaceMaterial && m.outdoor && scene.lighting.exterior) || scene.lighting.shade
    : ''
  // All standard surfaces use the same uniform-driven texture code.
  // Deforming and custom shaders keep their authored feature flags.
  const header = '#version 300 es\nprecision highp float;\nprecision highp int;\n'
  const shader: Shader = custom
    ? { vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: m.uniforms }
    : {
        vertexShader: vertex.replace('/*transform*/', lit ? litTransform : basicTransform),
        fragmentShader: shadow
          ? depth
          : fragment
              .replace('/*baseColor*/', lit ? surfaceColor : unlitColor)
              .replace('/*lighting*/', lit ? brdf + (model?.functions ?? scene.lighting.functions) : '')
              .replace('/*room*/', model?.shade ?? illumination),
        uniforms: {},
      }
  if (lit) {
    Object.assign(shader.uniforms, {
      tintVertices: { value: m.vertexColors },
      drawInstances: { value: o instanceof InstancedMesh },
      tintInstances: { value: o instanceof InstancedMesh && !!o.instanceColor },
    })
    shader.vertexShader = 'uniform bool tintVertices,drawInstances,tintInstances;\n' + shader.vertexShader
  }
  const vs = shader.vertexShader,
    fs = shader.fragmentShader
  m.customize(shader)
  // Surface-only pigment hooks may prepend samplers to the depth pass.
  // Keep the matching vertex deformation, but share the small cutout shader.
  if (shadow && !custom) shader.fragmentShader = motion ? travel : depth
  if (motion)
    shader.vertexShader =
      'uniform mat4 steadyClip,previousClip,previousModel;\nout vec4 nowAt,wasAt;\n' +
      shader.vertexShader.replace(
        ' gl_Position=projectionMatrix*view;',
        ` gl_Position=projectionMatrix*view;
 // Joints and instances sit between the object and its vertices. An
 // animal also hands over its previous pose, so that legs stay sharp.
 ${shader.vertexShader.includes('mat4 bent=') ? 'mat4 was=previousModel*bent;' : 'mat4 was=previousModel*(inverse(modelMatrix)*model);'}
 nowAt=steadyClip*model*vec4(transformed,1.);
 wasAt=previousClip*was*vec4(transformed,1.);`,
      )
  if (!shadow && !model && m instanceof SurfaceMaterial && m.map) finishes.get(m.map)?.(shader)
  if (
    lit &&
    m instanceof SurfaceMaterial &&
    !model &&
    !m.outdoor &&
    vs === shader.vertexShader &&
    fs === shader.fragmentShader
  )
    scene.standardFinish?.(shader)
  const convert = screen ? 'pixel.rgb=displayColor(pixel.rgb);' : ''
  // Exclude stage-irrelevant flags from the source cache key. An instanced
  // plank and a regular plank must share the same expensive fragment stage.
  const defines = (stage: string) =>
    header +
    features
      .filter((f) => custom || stage.includes(f))
      .map((k) => '#define ' + k + '\n')
      .join('')
  shader.vertexShader = defines(shader.vertexShader) + attributes + shader.vertexShader
  shader.fragmentShader =
    defines(shader.fragmentShader) + output + shader.fragmentShader.replace('/*display*/', convert)
  return shader
}
