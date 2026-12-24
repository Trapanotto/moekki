import { Group, Scene, SpotLight, Vector3, Vector4 } from '../engine/index.ts'
import { propLighting } from './propLight.ts'
import { occupancy } from '../engine/volume.ts'
import { homes, parlourX } from '../grounds.ts'
import { forestCabin } from '../region.ts'
import { Batch, type Palette } from './kit.ts'

// Two volumes insulate interior surfaces from the yard lights. The emissive coves
// use the distance to the closest point on the strip instead of a row of point lights.
const rooms = `
#define ROOM_VAPOUR
uniform float mistFilm;
uniform highp sampler3D cabinField,saunaField,shoreField;
uniform bool fineLight,bounced;
// Integrate the density of a widening cone around the surface normal. The two
// rings cover details on the scale of planks and furniture respectively.
float visibility(highp sampler3D field,vec3 voxel, vec3 n,vec3 inv){
  vec3 u=normalize(cross(n,abs(n.z)>.94?vec3(1,0,0):vec3(0,0,1)));
  vec3 v=cross(n,u);
  float blockage=0.;
  for(int i=0;i<2;i++){
    float span=i==0?1.98:6.44;
    float level=i==0?1.04:2.78;
    vec3 centre=(voxel+span*n)*inv;
    vec3 dx=u*inv*span*.97,dy=v*inv*span*.97;
    float density=textureLod(field,centre+dx,level).r+textureLod(field,centre-dx,level).r+
                  textureLod(field,centre+dy,level).r+textureLod(field,centre-dy,level).r;
    blockage+=density*(i==0?.94:1.21);
  }
  return .198+.802*exp(-1.14*blockage);
}
// The broad irradiance cones miss the contact at the base of cups,
// chair legs and feet. Resolve the first 6 cm at a narrower footprint
// on upward-facing receivers, with a bias outside the occupied voxel.
float sole(highp sampler3D field,vec3 voxel,vec3 n,vec3 inv){
  if(n.y<.69)return 1.;
  vec3 q=(voxel+vec3(.0,1.58,.0))*inv;
  float close=textureLod(field,q,.39).r;
  return 1.-.60*smoothstep(.055,.86,close)*smoothstep(.69,.98,n.y);
}
// Broad penumbra from the practical lamp. Sample farther along the ray
// at larger footprints, ending before the emitter's own housing.
float practical(highp sampler3D field, vec3 voxel, vec3 n,vec3 delta, vec3 inv){
  float dist=length(delta);
  vec3 dir=delta/max(dist,.001);
  if(dot(n,dir)<.01)return 1.;
  float occ=0.;
  for(int i=0;i<8;i++){
    float d=1.92+float(i)*2.14+float(i*i)*.55;
    float inFront=1.-smoothstep(dist-6.,dist-3.9,d);
    if(inFront<=0.||occ>1.54)break;
    float level=.84+.276*float(i);
    occ+=textureLod(field,(voxel+n*1.29+dir*d)*inv,level).r*inFront;
  }
  return .105+.895*exp(-3.2*occ);
}
const vec3 roomScale=vec3(24.);
const vec3 roomOffset=vec3(4.,.5,4.);
const vec3 roomTexel=1./vec3(192.,96.,224.);
const vec3 cabinTexel=1./vec3(256.,96.,224.);
uniform vec3 saunaOrigin, cabinOrigin;
uniform vec4 fireLight;
// Lodge and sauna entries, remote refuge door and table candle.
uniform vec4 doorLight;

float segmentDistance(vec3 p,float halfWidth) {
  p.z-=clamp(p.z,-halfWidth,halfWidth);
  return length(p);
}
`

// The parlour extends the lake cabin to the east of its door. All lengths
// are relative to the door, like the furniture.
export const cabinShape = `
const float cabinMid=${(-homes.cabin.door).toFixed(3)};
const float cabinHalf=${(homes.cabin.w / 2).toFixed(3)};
const float cabinEast=${(homes.cabin.w / 2 - homes.cabin.door).toFixed(3)};
const float parlourPane=${parlourX.toFixed(3)};
const vec3 parlourLamp=vec3(${parlourX.toFixed(3)},2.28,1.42);
`

export const panes = cabinShape + `
// Signed distance to the opening in the plane of the wall. A distant
// receiver sees softer muntin shadows as the source subtends a larger
// fraction of each pane.
float opening(vec2 hit,vec2 halfSize,float blur,bool divided){
 vec2 d=abs(hit)-halfSize;
 float outside=max(d.x,d.y);
 float mask=1.-smoothstep(-blur,blur,outside);
 if(!divided)return mask;
 float bar=min(abs(abs(hit.x)-halfSize.x/3.),abs(hit.y));
 // Integrate a finite-width shadow strip instead of thickening the
 // muntin indefinitely when projecting onto a distant receiver.
 float broadening=.015+.72*blur;
 return mask*(1.-min(.965,.034/broadening)*(1.-smoothstep(.005,broadening,bar)));
}
// Project the full depth of a frame, not just the width of its front
// face. Muntins cast wider shadows across a floor at grazing incidence.
float framedPane(vec2 hit,vec2 size,vec2 slope,float blur){
 vec2 tilt=abs(slope);
 vec2 outside=abs(hit)-size+vec2(.014,.037)+.082*tilt;
 vec2 bars=abs(vec2(abs(hit.x)-size.x/3.,hit.y))-vec2(.014,.017)-vec2(.037,.041)*tilt;
 float aperture=1.-smoothstep(-blur,blur,max(outside.x,outside.y));
 return aperture*mix(.028,1.,smoothstep(-blur,blur,min(bars.x,bars.y)));
}
// p.z is distance into the room. The outward axis toward the moon
// therefore has a negative Z component in the local window frame.
float moonPane(vec3 p,vec3 dir,vec2 size,bool bars){
 if(p.z<.05||p.y>size.y||dir.z>=-.04)return 0.;
 float t=-p.z/dir.z;
 vec2 hit=p.xy+t*dir.xy;
 float blur=.006+.0048*t;
 float aperture=bars?framedPane(hit,size,dir.xy/dir.z,blur):opening(hit,size,blur,false);
 return aperture*smoothstep(.05,.19,p.z);
}
float moonMask(vec3 p,vec3 dir,bool sauna){
 if(sauna){
   // The soapstone heat shield extends into the window recess. Its
   // exposed bevels and the room beyond are shaded by the same reveal.
   float reveal=p.x+dir.x*max(0.,p.z+1.616)/max(.05,-dir.z);
   return moonPane(p-vec3(0.,1.512,-1.8),dir,vec2(.86,.55),false)*smoothstep(-.66,-.606,reveal)
     +moonPane((p-vec3(-2.2,1.512,.24)).zyx,dir.zyx,vec2(.575,.55),false);
 }
 return moonPane(p-vec3(0.,1.505,-2.8),dir,vec2(.86,.665),true)
   +moonPane(p-vec3(parlourPane,1.505,-2.8),dir,vec2(.86,.665),true)
   +moonPane((p-vec3(-3.2,1.505,-.15)).zyx,dir.zyx,vec2(.86,.665),true);
}
// Trace only to the first wall, even when looking through the side pane.
float paneReach(vec3 p,vec3 axis,bool bath){
 vec2 t=(p.xz+(bath?vec2(2.2,1.8):vec2(3.2,2.8)))/max(-axis.xz,vec2(.0001));
 return max(0.,min(t.x,t.y));
}
// Opposite angles of warm and cool light. Positions are in building
// coordinates, matching the first cabin and last sauna festoon bulbs.
// The projecting aperture is recessed behind the exterior glass.
struct WindowRay {
 vec3 axis;
 float reach;
 float mask;
};
// Z points towards the front of the building. The hinge moves the centre
// as the opening widens. Use this exact frustum for both dust and surfaces.
WindowRay doorway(vec3 p,float width,float amount){
 float w=max(.012,width*amount);
 vec3 delta=vec3(width-w,2.4,1.73)-p;
 float t=clamp(-p.z/delta.z,0.,1.);
 vec2 hit=p.xy+delta.xy*t-vec2(width-w,1.086);
 float mask=opening(hit,vec2(w,1.042),.025+.29*t,false);
 float dist=length(delta);
 return WindowRay(delta/dist,t*dist,mask*amount*1.48/(1.+.19*p.z*p.z));
}
WindowRay porchRay(vec3 p,bool sauna){
 vec3 source=sauna?vec3(2.,2.115,3.03):vec3(-2.75,2.527,4.03);
 vec3 pane=sauna?vec3(1.35,1.512,1.853):vec3(-1.87,1.505,2.853);
 vec2 halfSize=sauna?vec2(.44,.552):vec2(.72,.665);
 vec3 delta=source-p;
 float t=clamp((pane.z-p.z)/max(.01,delta.z),0.,1.);
 vec2 hit=p.xy+delta.xy*t-pane.xy;
 float penumbra=.006+.021*t;
 float mask=framedPane(hit,halfSize,delta.xy/max(.01,delta.z),penumbra);
 float edge=abs(hit.x)/halfSize.x;
 if(!sauna)mask*=1.-smoothstep(.78,1.03,edge);
 float dist=length(delta);
 // The bulb holder and eave mask grazing rays. At the far wall most
 // of the transmitted energy is already lost to the rug and furniture.
 float shade=smoothstep(.145,.51,delta.y/max(.01,dist));
 float power=(sauna?1.16:2.41)*shade*(1.-smoothstep(4.2,6.9,dist))/(1.+.115*dist*dist);
 return WindowRay(delta/max(dist,.001),t*dist,mask*power*smoothstep(.05,.3,pane.z-p.z));
}
// Off-axis light from the sauna porch enters the west-facing cottage
// window. The outer and inner jambs clip the oblique column of light.
float westWindow(vec3 p){
 vec3 lamp=vec3(-6.2,2.29,-3.52);
 float t=clamp((p.x+3.2)/(p.x-lamp.x),0.,1.);
 vec2 hit=mix(p.zy,lamp.zy,t)-vec2(-.15,1.505);
 float beam=framedPane(hit,vec2(.86,.665),(p.zy-lamp.zy)/(p.x-lamp.x),.009+.019*t);
 return beam*(1.-smoothstep(.61,.81,abs(hit.x)))*smoothstep(.0,.26,p.x+3.2);
}
// Trace a short cone back to the pane. The indoor occupancy field
// contains the radio, stove and furniture but no moving shadow map.
float windowVisibility(highp sampler3D cabin,highp sampler3D bath,bool sauna,vec3 cell,vec3 axis,float lengthToPane){
 vec3 coord=(cell+vec3(4.,.5,4.))*24.;
 float end=lengthToPane-.19;
 float obstruction=0.;
 for(int i=0;i<9;i++){
   float s=.079+.062*float(i)+.032*float(i*i);
   float weight=1.-smoothstep(end-.09,end+.015,s);
   if(weight<=0.||obstruction>1.)break;
   vec3 at=(coord+s*axis*24.)/vec3(sauna?192.:256.,96.,224.);
   float level=.57+.23*float(i);
   obstruction+=(sauna?textureLod(bath,at,level).r:textureLod(cabin,at,level).r)*weight;
 }
 return exp(-4.9*obstruction);
}
float projectionMask(vec3 p,vec2 size,vec3 lamp,bool bars){
 float t=p.z/(p.z+lamp.z);
 vec2 hit=mix(p.xy,lamp.xy,t);
 return bars?framedPane(hit,size,(lamp.xy-p.xy)/(p.z+lamp.z),.045+.2*t*t)
            :opening(hit,size,.02+.2*t*t,false);
}
// The forest refuge is outside the yard's shadow atlas. Intersect a ray
// with the front or side plane and resolve the crossbars and log reveal.
float forestMoon(vec3 p,vec3 ray){
  float front=(p.z+2.)/max(.001,-ray.z);
  float side=(2.5-sign(ray.x)*p.x)/max(.001,abs(ray.x));
  bool porch=front<side;
  float t=min(front,side);
  vec3 q=p+ray*t;
  vec2 a=vec2(porch?abs(q.x)-1.542:q.z,q.y-1.5);
  vec2 halfSize=vec2(porch?.455:.63,.5);
  vec2 depth=.084*abs(vec2(porch?ray.x:ray.z,ray.y))/max(.01,abs(porch?ray.z:ray.x));
  vec2 edge=abs(a)-halfSize+depth;
  vec2 bars=abs(a-vec2(.0,.04))-.023-.56*depth;
  float gap=min(-max(edge.x,edge.y),min(bars.x,bars.y));
  float blur=.008+.012*t;
  return smoothstep(-blur,blur,gap)*(1.-smoothstep(6.,8.,t));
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
 float shade=.105+.895*max(0.,dot(n,normalize(toGlass)));
 vec2 edge=max(abs(p.xy)-size,0.);
 float dist=dot(edge,edge)+p.z*p.z;
 float spill=1./(1.+dist*.85);
 float falloff=(1.-smoothstep(1.7,5.5,p.z))*smoothstep(.015,.52,p.z);
 return falloff*shade*(.68*spill*spill+aperture*3.9/(1.+.36*dist));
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
float nearEdge(float d) {return .52+.48*smoothstep(0.,.31,d);}
// Soft irradiance from a rectangular aperture. Its projected area shrinks
// at oblique angles, but a receiver beside the sill still sees part of
// the sky when the centre of the window drops below its tangent plane.
float windowFill(vec3 p,vec3 n,vec2 size){
  float area=size.x*size.y;
  float d2=.021+dot(p,p);
  float inv=inversesqrt(d2);
  float face=dot(-p,n)*inv;
  float angular=area/(area+d2);
  float wrap=.5*(face+sqrt(face*face+.56*angular));
  float projected=.25+.75*abs(p.z)*inv;
  return min(1.,2.54*angular*projected)*(.057+.943*wrap);
}
// Two sources are visible through a moving door. The upper half sees
// the winter sky and the lower half sees the bright field of snow.
// Positive Z points into the room and the hinge is on the left.
vec3 entryLight(vec3 p,vec3 n,float openDoor,float halfWidth,vec3 sky){
  float seam=exp(-8.2*abs(p.z)-10.7*abs(p.y))*(1.-smoothstep(halfWidth-.07,halfWidth+.08,abs(p.x)));
  if(openDoor<.007)return vec3(.46,.34,.19)*seam;
  float w=max(.012,openDoor*halfWidth);
  WindowRay beam=doorway(vec3(p.xy,-p.z),halfWidth,openDoor);
  p.x-=halfWidth-w;
  float angle=max(0.,dot(vec3(n.xy,-n.z),beam.axis));
  vec3 over=sky*(.13+angle)*beam.mask;
  vec3 under=sky*windowFill(p-vec3(.0,.43,-.09),n,vec2(w,.43));
  return over+under*.97+vec3(.46,.34,.19)*seam*(1.-openDoor);
}
// Reflection of a finite flame or lantern in lacquer, enamel and brass.
// Broaden the source with roughness and distance to avoid pinprick glare.
vec3 lampReturn(vec3 offset,vec3 r,float rough,float fresnel,float radius){
  float t=dot(offset,r);
  vec3 d=offset-r*max(.0,t);
  float w=radius+max(.0,t)*(.017+.29*rough*rough);
  float lobe=max(.0,1.-dot(d,d)/(w*w));
  // Highly porous surfaces scatter the return over a much larger area.
  // Suppress a hard reflection of the lantern on rough log walls.
  float flux=fresnel*radius/w*(1.-.93*smoothstep(.31,.68,rough));
  return vec3(3.1,1.44,.38)*flux*lobe*lobe*smoothstep(.012,.17,t);
}
// Warm light reaching the floor and close walls in front of the iron
// stove. The deep reveal of its glass door cuts off the side lobes.
vec3 firebox(vec3 q,vec3 n,float strength){
  if(strength<=.0 || q.z<-.06)return vec3(0.);
  float range2=dot(q,q);
  float inv=inversesqrt(.061+range2);
  float facing=max(.0,-dot(q,n)*inv);
  float hood=smoothstep(.03,.41,q.z*inv);
  float rim=1.-smoothstep(.22,.62,abs(q.x)-.91*q.z);
  float heat=(.16+.84*facing)*(.17+.83*rim)*hood;
  return vec3(3.4,1.22,.225)*strength*heat/(.42+.95*range2);
}
// Light escaping around the stone ring. Probe the actual terrain field
// across the crown of the stones and again at the diameter of the seat
// log. Keep the warm return independent of the blue sky and moon key.
float hearthSpill(vec3 p,vec3 n){
 vec3 ember=vec3(-2.7+.066*fireLight.w,.818+.068*fireLight.w,1.2-.044*fireLight.w);
 vec3 delta=p-ember;
 float d2=dot(delta,delta);
 if(d2>=16.||fireLight.x<=0.)return 0.;
 float angle=max(0.,-dot(n,delta)*inversesqrt(.04+d2));
 float transmission=1.;
 float reach=length(delta.xz);
 if(fineLight&&!mirrored&&reach>.79&&p.y<1.14){
   vec3 stepRay=delta/reach;
   const vec3 texel=10./vec3(224.,48.,240.);
   vec3 origin=ember+vec3(12.,.5,16.);
   float stones=textureLod(shoreField,(origin+.73*stepRay)*texel,.24).r+
                textureLod(shoreField,(origin+.87*stepRay)*texel,.36).r;
   float logSeat=textureLod(shoreField,(origin+1.65*stepRay)*texel,.85).r;
   float density=stones*smoothstep(.79,1.05,reach)+
                 1.8*logSeat*smoothstep(1.65,1.94,reach);
   transmission=exp(-2.76*density);
 }
 float rim=smoothstep(.39,.95,reach);
 float pool=(.102+angle)*(.74+rim*2.28)*(.11+.89*transmission);
 return fireLight.x*pool*(1.-smoothstep(7.,16.,d2))/(1.+.47*d2);
}
vec3 bounceLight(vec3 p,vec3 n,bool sauna){
  vec3 c=vec3(.048,.032,.024);
  // Floor bounce stays warm underneath chairs and cool light from the snow
  // catches the ceiling and the varnished edges facing the windows.
  c+=vec3(.178,.086,.039)*max(-n.y,0.)*exp(-max(.0,p.y)*.42);
  float across=sauna?abs(p.x):min(abs(p.x),abs(p.x-parlourPane));
  float throughPane=exp(-across*.95-abs(p.z+(sauna?1.7:2.7))*.83);
  vec3 sky=vec3(.29,.51,.96) * (.32+.52*min(1.,sunTint.b*.29))+.362*skyLight;
  // The hot room keeps its lamp colour. By night the lake adds little blue.
  float day=min(1.,.6*skyLight.b);
  if(sauna)sky*=mix(.42,1.,day);
  // Snow outside makes the lower portion of the pane an extended source.
  // Bounce this onto the ceiling and sill, retaining the actual sky hue.
  c+=sky*throughPane*(.14+.34*abs(n.y));
  c+=entryLight(vec3(p.x,p.y,(sauna?1.8:2.8)-p.z),vec3(n.xy,-n.z),sauna?doorLight.y:doorLight.x,.58,
    // At night the bulbs under the porch roof outshine the sky at this door.
    sauna?mix(vec3(.2,.105,.045),sky,day):sky);
  if(sauna){
    c+=vec3(.15,.078,.03);
    float high=segmentDistance(p-vec3(1.97,1.396,-.12),1.32);
    float low=segmentDistance(p-vec3(1.94,.936,-.12),1.31);
    float foot=segmentDistance(p-vec3(.955,.614,-.12),1.34);
    // Grazing amber light above and below the back rail, occluded by the rail itself.
    float wall=smoothstep(2.034,2.073,p.x);
    float spill=wall*(1.8*exp(-6.*max(0.,high-.106))+1.7*exp(-9.*max(0.,low-.106)));
    float bottom=exp(-max(foot-.13,0.)*6.)*(1.-smoothstep(.41,.70,p.y));
    c+=vec3(1.,.499,.175)*(spill*1.38+bottom*1.79+.32*exp(-high*1.54));
    c+=sky*.62*windowFill(p-vec3(.05,1.45,-1.69),n,vec2(.87,.59));
    c+=vec3(.124,.063,.027)*max(n.y,0.)*exp(-abs(p.y-.79)*1.5);
    // The barrel and stone floor return a narrow cool edge from the lake.
    c+=sky*(.7+.15*mistFilm)*windowFill((p-vec3(-2.09,1.4,.25)).zyx,n.zyx,vec2(.53,.55));
  }else{
    // Downward light through the pendant shade, and the softer return
    // from its brass lip, reflected by the rug and the table top.
    vec3 pendant=vec3(-.22,2.28,.24)-p;
    float throwDist=max(.0,pendant.y);
    float cone=1.-smoothstep(.18+.25*throwDist,.36+.56*throwDist,length(pendant.xz));
    c+=vec3(.84,.462,.211)*cone*max(0.,dot(normalize(pendant),n))
       *smoothstep(.04,.24,throwDist)/(1.+.318*dot(pendant,pendant));
    vec3 fromRug=p-vec3(0.,.03,.1);
    vec3 fromTable=p-vec3(1.84,.89,.12);
    float rugView=max(0.,dot(-fromRug,n)*inversesqrt(.01+dot(fromRug,fromRug)));
    c+=vec3(.319,.117,.029)*(.08+.92*rugView)/(1.+dot(fromRug,fromRug)*.61);
    c+=vec3(.27,.141,.055)*smoothstep(.83,1.04,p.y)/(1.+dot(fromTable,fromTable)*1.48);
    // Spill from the small flame reaches the open pages. Its brass base
    // shields the strip of wood directly beneath it from the warm pool.
    vec3 flame=vec3(1.84,1.122,.15)-p;
    float wax=smoothstep(.834,.898,p.y)*smoothstep(.002,.027,dot(flame.xz,flame.xz));
    float candleView=max(.0,dot(n,flame)*inversesqrt(.01+dot(flame,flame)));
    c+=vec3(.84,.319,.047)*doorLight.w*wax*candleView/(1.+dot(flame,flame)*12.);
    // Reflected light from the brass pendant warms the ceiling above
    // its shade, leaving the beams at the edge of the room in shadow.
    c+=vec3(.68,.283,.085)*max(.0,-n.y)*smoothstep(2.3,2.72,p.y)
       /(1.+dot(pendant.xz,pendant.xz)*1.63);
    // The parlour lamp, and its light returned by the rug and the sofa.
    vec3 second=parlourLamp-p;
    float below=max(.0,second.y);
    float pool=1.-smoothstep(.18+.25*below,.36+.56*below,length(second.xz));
    c+=vec3(.67,.37,.169)*pool*max(0.,dot(normalize(second),n))
       *smoothstep(.04,.24,below)/(1.+.318*dot(second,second));
    c+=vec3(.68,.283,.085)*max(.0,-n.y)*smoothstep(2.3,2.72,p.y)
       /(1.+dot(second.xz,second.xz)*1.63);
    vec3 fromSofa=p-vec3(parlourPane,.2,-.3);
    float sofaView=max(0.,dot(-fromSofa,n)*inversesqrt(.01+dot(fromSofa,fromSofa)));
    c+=vec3(.319,.127,.037)*(.12+.88*sofaView)/(1.+dot(fromSofa,fromSofa)*.61);
    vec3 fromReading=p-vec3(5.6,1.5,-2.34);
    c+=vec3(.21,.105,.038)/(1.+dot(fromReading,fromReading)*1.48);
    c+=sky*1.42*windowFill(p-vec3(parlourPane,1.5,-2.68),n,vec2(.9,.62));
    c+=vec3(.438,.258,.145)*windowFill(p-vec3(parlourPane,1.505,2.72),n,vec2(.72,.65));
    c+=sky*1.42*windowFill(p-vec3(0.,1.5,-2.68),n,vec2(.9,.62));
    c+=sky*1.09*windowFill((p-vec3(-3.1,1.48,-.15)).zyx,n.zyx,vec2(.78,.72));
    float distanceToBed=length(max(abs(p.xz-vec2(1.779,-1.94))-vec2(1.055,.496),vec2(0.)));
    float distanceToDesk=length(max(abs(p.xz-vec2(1.84,.15))-vec2(.569,.327),vec2(0.)));
    c*=1.-.8*(1.-smoothstep(.0,.72,p.y))*exp(-min(distanceToBed,distanceToDesk)*4.7);
    c+=sky*1.04*windowFill((p-vec3(cabinEast-.1,1.49,.15)).zyx,n.zyx,vec2(.8,.69));
    vec3 porchPoint=vec3(abs(p.x)-1.87,p.y-1.505,p.z-2.72);
    c+=vec3(.438,.258,.145)*windowFill(porchPoint,vec3(sign(p.x)*n.x,n.yz),vec2(.72,.65));
  }
  // Broad return from the snow surrounding the far bank.
  c+=sky*.11*max(n.y,0.)*exp(-abs(p.z+(sauna?1.8:2.8))*.61);
  vec3 stove=sauna?vec3(-1.34,.51,-.434):vec3(-2.04,.51,-1.314);
  c+=firebox(p-stove,n,sauna?fireLight.y:fireLight.z);
  vec3 fromFire=stove-p;
  float facing=.36+.64*max(0.,dot(n,normalize(fromFire)));
  c+=vec3(1.,.341,.082)*facing*(sauna?fireLight.y:fireLight.z)/(1.+dot(fromFire,fromFire)*.91);
  // Diffuse return from the moving pool of firelight on the hearth.
  // Project its area onto the walls and undersides of nearby furniture.
  vec3 ember=p-stove-vec3(.08*fireLight.w,-.5,.71+.10*fireLight.w);
  float fireView=max(0.,-dot(n,ember)*inversesqrt(.12+dot(ember,ember)));
  float pool=dot(ember*vec3(1.37,.65,.77),ember);
  float ground=max(0.,n.y)*exp(-pool);
  c+=vec3(1.57,.449,.079)*(sauna?fireLight.y:fireLight.z)*
     (ground+(.155+.74*fireView)/(1.+pool*1.34));
  return c;
}
`
const roomInfo = `
vec3 sP=worldSurface-saunaOrigin;
vec3 cP=worldSurface-cabinOrigin;
bool saunaRoom=all(lessThan(abs(sP.xz),vec2(2.135,1.735))) && sP.y<2.398 && sP.y>-.033;
bool cabinRoom=all(lessThan(abs(cP.xz-vec2(cabinMid,0.)),vec2(cabinHalf-.065,2.735))) && cP.y<2.848 && cP.y>-.033;
bool interior=saunaRoom||cabinRoom;
const vec3 hutOrigin=vec3(${forestCabin.x.toFixed(2)},${forestCabin.floor.toFixed(2)},${forestCabin.z.toFixed(2)});
vec3 hut=worldSurface-hutOrigin;
bool refuge=abs(hut.x)<2.454 && abs(hut.z)<1.961 && hut.y>-.044 && hut.y<3.926-.523*abs(hut.x);
vec3 middle=vec3(saunaRoom?0.:cabinMid,0.,0.);
vec3 center=(saunaRoom?saunaOrigin:cabinOrigin)+middle;
vec3 cell=saunaRoom?sP:cP;
vec3 boxSize=saunaRoom?vec3(2.10,2.36,1.70):vec3(cabinHalf-.1,2.81,2.70);
if(refuge){
  indoorTransmission=.08+.89*forestMoon(hut,sunAxis);
  center=hutOrigin;
  boxSize=vec3(2.5,3.93,2.);
}
`

const matte = `
if(refuge) {
  vec3 edge=vec3(2.411-abs(hut.x),hut.y,1.91-abs(hut.z))+.43*abs(surfaceNormal);
  float corner=nearEdge(edge.x)*nearEdge(edge.y)*nearEdge(edge.z);
  lightSum.indirectDiffuse=(.31*lightSum.indirectDiffuse+vec3(.061,.033,.017)*albedo)*corner;
  lightSum.indirectSpecular*=.53*corner;
  lightSum.directDiffuse*=mix(.37,1.,corner);
  if(bounced){
    vec3 air=vec3(.31,.52,.93)*(.32+.52*min(1.,sunTint.b*.29))+.31*skyLight;
    vec3 n=surfaceNormal;
    vec3 spill=entryLight(vec3(-hut.x,hut.y,hut.z+2.),vec3(-n.x,n.yz),doorLight.z,.645,air);
    vec3 front=vec3(abs(hut.x)-1.542,hut.y-1.5,hut.z+2.);
    vec3 side=vec3(hut.z,hut.y-1.5,abs(hut.x)-2.5);
    spill+=air*windowFill(front,vec3(sign(hut.x)*n.x,n.yz),vec2(.455,.5));
    spill+=air*windowFill(side,vec3(n.zy,sign(hut.x)*n.x),vec2(.63,.5));
    vec3 ember=vec3(hut.x-1.834,hut.y-.55,.782-hut.z);
    spill+=firebox(ember,vec3(n.xy,-n.z),.67+.11*fireLight.w);
    lightSum.indirectDiffuse+=albedo*spill*corner;
    vec3 ray=reflect(-eye,n);
    float fresnel=.089+metalness*.53+.49*pow(1.-clamp(dot(n,eye),0.,1.),4.);
    lightSum.indirectSpecular+=lampReturn(vec3(-.377,1.198,1.171)-hut,ray,surfaceRoughness,fresnel,.106);
    lightSum.indirectSpecular+=lampReturn(vec3(-ember.xy,ember.z),ray,surfaceRoughness,fresnel,.215)*vec3(1.3,.71,.32);
  }
}else if(interior) {
  vec3 n=surfaceNormal;
  vec3 wallDist=boxSize-abs(cell-middle);
  wallDist.y=min(wallDist.y,cell.y);
  // Avoid applying corner falloff to the surface's own plane.
  vec3 edge=wallDist+abs(n)*.38;
  float contact=nearEdge(edge.x)*nearEdge(edge.y)*nearEdge(edge.z);
  if(!saunaRoom)contact*=.66+.34*smoothstep(0.,.86,edge.y);
  if(saunaRoom){
    float under=(1.-smoothstep(.07,.76,cell.y))*smoothstep(.55,1.46,cell.x);
    contact*=1.-.72*under;
  }
  if(bounced)lightSum.indirectDiffuse=(lightSum.indirectDiffuse*.14+
    albedo*(bounceLight(cell,n,saunaRoom)*(saunaRoom?vec3(1.95,1.62,1.3):vec3(1.22))+vec3(.05,.029,.015)))*contact;
  else lightSum.indirectDiffuse*=.17*contact;
  // Evaluate the narrow, cool key separately from the diffuse room return.
  // The grid is shared by the visible volume and its footprint on surfaces.
  float oldWidth=width2;
  width2=max(.0012,width2);
  float moon=moonMask(cell,sunAxis,saunaRoom);
  if(moon>0. && dot(n,sunAxis)>0.){
    float reach=paneReach(cell,sunAxis,saunaRoom);
    if(fineLight&&!mirrored)moon*=windowVisibility(cabinField,saunaField,saunaRoom,cell+n*.049,sunAxis,reach);
    // Wool and linen scatter moonlight. They must not sparkle like frost.
    vec3 gloss=lightSum.directSpecular;
    direct(n,eye,sunAxis,sunTint*moon*(saunaRoom?1.1:1.05));
    lightSum.directSpecular=mix(lightSum.directSpecular,gloss,.9*smoothstep(.6,.82,surfaceRoughness));
  }
  // A finite aperture keeps the specular from becoming a subpixel
  // flash on the kettle. Retain the actual material's roughness.
  width2=max(.0031,width2);
  WindowRay porch=porchRay(cell,saunaRoom);
  if(porch.mask>.001 && dot(n,porch.axis)>0.){
    float transmission=porch.mask;
    if(fineLight&&!mirrored)transmission*=windowVisibility(cabinField,saunaField,saunaRoom,cell+n*.045,porch.axis,porch.reach);
    direct(n,eye,porch.axis,vec3(1.,.554,.22)*transmission*(saunaRoom?2.6:6.3));
  }
  if(!saunaRoom){
    float warm=westWindow(cell);
    if(warm>.001){
      vec3 delta=vec3(-6.2,2.29,-3.52)-cell;
      direct(n,eye,normalize(delta),vec3(1.,.467,.148)*warm*3.18/(1.+.034*dot(delta,delta)));
    }
  }
  width2=oldWidth;
  lightSum.directDiffuse*=mix(.94,contact,.69);
  // The broad lights behind the shade and its return share the energy
  // falling on pale linen. Limit that part without clipping speculars.
  float irradiance=max(lightSum.directDiffuse.r,max(lightSum.directDiffuse.g,lightSum.directDiffuse.b));
  lightSum.directDiffuse/=(1.+.17*max(0.,irradiance-1.01));
  lightSum.indirectSpecular*=.9;
  vec3 reflected=reflect(-eye,n);
  // Intersect the specular lobe with the actual back window plane.
  float r=max(.025,-reflected.z);
  float travel=max(0.,cell.z+boxSize.z)/r;
  vec2 onPane=cell.xy+reflected.xy*travel-vec2(0.,1.49);
  if(!saunaRoom&&onPane.x>.5*parlourPane)onPane.x-=parlourPane;
  onPane=abs(onPane);
  float softness=.021+travel*surfaceRoughness*surfaceRoughness*.61;
  float aperture=opening(onPane,saunaRoom?vec2(.86,.55):vec2(.86,.665),softness,!saunaRoom);
  vec3 glassTint=vec3(.37,.632,.986)*(.63+.45*min(1.,sunTint.b*.37))+.225*skyLight;
  float grazing=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  float fresnel=.066+grazing*.54+metalness*.58;
  vec3 candle=(saunaRoom?vec3(1.635,1.007,1.154):vec3(1.84,1.122,.15))-cell;
  float wick=saunaRoom?1.:doorLight.w;
  lightSum.indirectSpecular+=lampReturn(candle,reflected,surfaceRoughness,fresnel,saunaRoom?.066:.031)*wick;
  // A rough floor sees the sill and snow, while brass near the windows
  // resolves the crossbars. The reflected view changes with daylight.
  float snowLine=1.-smoothstep(-.26-softness,.09+softness,cell.y+reflected.y*travel-1.49);
  lightSum.indirectSpecular+=glassTint*aperture*fresnel
    *smoothstep(.035,.17,r)*(.79+.68*snowLine)/(1.+softness*1.42);
  // The stove, kettle and varnished floor also see the side windows.
  float side=reflected.x>0.?1.:-1.;
  if((side<0.||!saunaRoom)&&abs(reflected.x)>.04){
    float d=max(0.,boxSize.x-side*(cell.x-middle.x))/abs(reflected.x);
    float blur=.033+d*surfaceRoughness*surfaceRoughness*.62;
    vec2 hit=cell.zy+reflected.zy*d-vec2(saunaRoom?.24:.15*side,1.5);
    float window=opening(hit,saunaRoom?vec2(.56,.55):vec2(.85,.66),blur,!saunaRoom);
    lightSum.indirectSpecular+=glassTint*window*fresnel*smoothstep(.04,.29,abs(reflected.x))/(1.+blur*1.93);
  }
  vec3 fromLamp=(saunaRoom?vec3(1.19,2.26,.35):vec3(-.24,2.29,.23))-cell;
  float lobe=1.-clamp(dot(reflected,normalize(fromLamp)),0.,1.);
  float width=.005+.109*surfaceRoughness*surfaceRoughness;
  lightSum.indirectSpecular+=vec3(.68,.318,.104)*fresnel*width/(width+lobe*2.)/
    (1.+dot(fromLamp,fromLamp)*.27);
  // The stove opening faces into the room. Occlude its reflected slit
  // behind the firebox and let the flicker move across damp surfaces.
  float fire=saunaRoom?fireLight.y:fireLight.z;
  if(fire>.002 && reflected.z<-.05){
    vec3 delta=cell-(saunaRoom?vec3(-1.34,.51,-.434):vec3(-2.04,.51,-1.314));
    float d=max(0.,-delta.z/reflected.z);
    vec2 hit=delta.xy+reflected.xy*d;
    hit.y-=.024*fireLight.w;
    float radius=.033+.31*d*surfaceRoughness*surfaceRoughness;
    float slit=opening(hit,vec2(.21,.187),radius,false);
    // Keep an incandescent core above the dimmer bed of coals. Broaden
    // both zones together on rough finishes and at longer distances.
    vec2 tongue=hit-vec2(.047*fireLight.w+.24*hit.y,-.042);
    float core=1.-smoothstep(.012,.156+radius,length(tongue*vec2(1.21,.73)));
    vec3 hot=mix(vec3(2.8,.61,.086),vec3(7.9,3.7,.97),core/(1.+radius*4.));
    lightSum.indirectSpecular+=hot*fire*fresnel*slit*smoothstep(.01,.31,delta.z)/(1.+1.91*radius);
  }
}`
const yardLighting = `
if(worldSurface.y<3.37&&worldSurface.x>-12.&&worldSurface.x<16.&&abs(worldSurface.z)<12.){
  vec3 n=surfaceNormal;
  vec3 p=worldSurface;
  float glow=0.;
  if(p.y<3.1){
    float beyond=abs(cP.x-cabinMid)-cabinHalf;
    if(beyond>0.){
      float side=sign(cP.x);
      glow+=projectPane(vec3(cP.z-.15*side,cP.y-1.505,beyond),
         vec3(n.z,n.y,n.x*side),vec2(.86,.665),vec3(.16,1.19,1.49),true);
    }
    if(cP.z>2.8){
      glow+=projectPane(vec3(abs(cP.x)-1.87,cP.y-1.505,cP.z-2.8),
        vec3(sign(cP.x)*n.x,n.yz),vec2(.72,.665),vec3(-1.46,1.14,2.27),true);
      glow+=projectPane(vec3(cP.x-parlourPane,cP.y-1.505,cP.z-2.8),
        n,vec2(.72,.665),vec3(0.,1.14,1.7),true);
      glow+=.86*thresholdLight(cP-vec3(0.,0.,2.8),n,doorLight.x);
    }else if(cP.z< -2.8){
      glow+=projectPane(vec3(cP.x,cP.y-1.505,-cP.z-2.8),
        vec3(n.xy,-n.z),vec2(.86,.665),vec3(-.24,1.08,2.72),true);
      glow+=projectPane(vec3(cP.x-parlourPane,cP.y-1.505,-cP.z-2.8),
        vec3(n.xy,-n.z),vec2(.86,.665),vec3(0.,1.08,3.4),true);
    }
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
  vec3 bounce=vec3(1.,.419,.121)*glow*1.79+vec3(1.,.341,.079)*hearthSpill(p,n);
  // A warm, grazing lobe picks up the window reflected in glazed
  // snow and the varnished planks. It vanishes below the horizon.
  if(n.y>.37 && p.y<1.16 && cP.x< -3.2){
    vec3 r=reflect(-eye,n);
    if(r.x>.02){
      float t=(-3.2-cP.x)/r.x;
      vec2 hit=cP.zy+t*r.zy-vec2(-.15,1.505);
      float lobe=opening(hit,vec2(.86,.665),.027+t*surfaceRoughness*surfaceRoughness*.37,true);
      float grazing=pow(1.-clamp(dot(eye,n),0.,1.),4.);
      lightSum.indirectSpecular+=vec3(1.,.51,.19)*lobe*(.098+.81*grazing)/(1.+t*.39);
    }
  }
  // Upward light from the sky reflected in the surrounding snow under eaves.
  vec3 diffuseSnow=vec3(.043,.077,.128)+skyLight*.079;
  bounce+=diffuseSnow*(.24+.76*max(-n.y,0.))*(1.-smoothstep(1.,3.24,p.y));
  // The lit patch beneath the side window returns warm light from the
  // snow to the bottom boards, the backs of the posts and the eaves.
  vec3 fromSnow=vec3(-1.43,.19,-.38)-p;
  float distance2=dot(fromSnow,fromSnow);
  float wrap=max(0.,dot(n,fromSnow)*inversesqrt(.02+distance2));
  bounce+=vec3(1.,.395,.117)*wrap*(1.12+.53*fireLight.z)/(1.+distance2*.68);
  // Diminishing light from the rows of bulbs underneath the eaves.
  vec3 cRay=vec3(clamp(p.x,1.03,9.77),3.02,4.02)-p;
  vec3 sRay=vec3(clamp(p.x,-4.16,-.24),2.46,-3.07)-p;
  vec3 lampRay=dot(cRay,cRay)<dot(sRay,sRay)?cRay:sRay;
  bounce+=vec3(.96,.414,.101)*max(.12,dot(n,normalize(lampRay)))/(1.+1.53*dot(lampRay,lampRay));
  // A lantern's metal base interrupts the cone directly below the flame.
  // The pierced sides cast a softer ring on the snow around each post.
  if(p.y<1.11 && n.y>.02){
    vec2 offset=p.xz-(p.z<1.?vec2(-4.97,-1.67):p.x<.6?vec2(-1.12,7.93):vec2(2.11,5.6));
    float d2=dot(offset,offset);
    float band=smoothstep(.05,.235,d2)*(1.-smoothstep(.4,2.52,d2));
    // Six vertical iron ribs surround the flame. sin(3*angle) gives
    // their angular separation without a branch cut at the back.
    float u=offset.x*inversesqrt(max(d2,.001));
    float ribs=abs(u*(3.-4.*u*u));
    float beam=smoothstep(.014,.25+.104*d2,ribs);
    float halo=band*(.21+.79*beam)*(1.-smoothstep(.49,1.11,p.y));
    bounce+=vec3(1.16,.483,.123)*halo*n.y;
  }
  if(bounced)lightSum.indirectDiffuse+=albedo*bounce*(1.-smoothstep(2.2,3.37,p.y));
}
if(fineLight && !mirrored){
  vec3 n=normalize(worldNormal)*(gl_FrontFacing?1.:-1.);
  float occ=1.,lit=1.;
  vec3 cellC=(cP+roomOffset)*roomScale, cellS=(sP+roomOffset)*roomScale;
  if(all(lessThan(abs(cP.xz-vec2(cabinMid,.62)),vec2(cabinHalf+.6,4.41))) && cP.y<3.46){
    occ=visibility(cabinField,cellC,n,cabinTexel);
    // The grid ends below the ridge. Outside, let its contacts fade out
    // before that height would draw a line across the snowy roof.
    if(!interior)occ=mix(occ,1.,smoothstep(2.2,2.9,cP.y));
    if(cabinRoom) {
      occ*=sole(cabinField,cellC,n,cabinTexel);
      float parlour=smoothstep(2.5,3.6,cP.x);
      if(parlour<1.)lit=practical(cabinField,cellC,n,(vec3(-.24,2.29,.23)-cP)*roomScale,cabinTexel);
      if(parlour>0.)lit=mix(lit,practical(cabinField,cellC,n,(parlourLamp-cP)*roomScale,cabinTexel),parlour);
    }
  }else if(all(lessThan(abs(sP.xz-vec2(0.,.62)),vec2(2.84,3.49))) && sP.y<3.24){
    occ=visibility(saunaField,cellS,n,roomTexel);
    if(!interior)occ=mix(occ,1.,smoothstep(2.,2.7,sP.y));
    if(saunaRoom) {
      occ*=sole(saunaField,cellS,n,roomTexel);
      lit=practical(saunaField,cellS,n,(vec3(.084,1.68,.29)-sP)*roomScale,roomTexel);
    }
  }
  if(!interior && worldSurface.y<2.5 && all(lessThan(abs(worldSurface.xz-vec2(-4.,-4.)),vec2(7.,11.73)))){
    vec3 lawn=(worldSurface+vec3(12.,.5,16.))*10.;
    occ*=visibility(shoreField,lawn,n,1./vec3(224.,48.,240.));
  }
  // The diffuse return is cooler below the open sky. Leave a small
  // amount of it in shadowed snow under the eaves and between rocks.
  lightSum.indirectDiffuse*=interior?vec3(occ):mix(vec3(0.,.022,.094),vec3(1.),occ);
  lightSum.indirectSpecular*=mix(.20,1.,occ);
  lightSum.directDiffuse*=mix(interior?.31:.48,1.,occ)*mix(.27,1.,lit);
  lightSum.directSpecular*=mix(.61,1.,lit)*mix(.62,1.,occ);
}

`
type Lodge = { base: Group; hinge: Group }
// The compiler can work with the immutable lighting model before the
// innermost rooms and their voxel fields have been populated.
export const roomShader = {
  functions: rooms + panes + illumination + propLighting,
  shade:
    roomInfo +
    '\n    illuminate(surfaceNormal,eye,interior||refuge,center,boxSize);\n  ' +
    matte +
    'else ' +
    yardLighting +
    '\n propShadows(worldSurface,surfaceNormal,eye,interior||refuge);',
  // Snow and foliage have no indoor receivers. Keeping the same
  // yard path preserves all window spill, voxel contacts and prop shadows.
  exterior: `
    vec3 sP=worldSurface-saunaOrigin;
    vec3 cP=worldSurface-cabinOrigin;
    const bool saunaRoom=false, cabinRoom=false, interior=false;
    illuminate(surfaceNormal,eye,false,vec3(0.),vec3(0.));
    ${yardLighting}
    propShadows(worldSurface,surfaceNormal,eye,false);
  `,
}
// The start position is always outdoors. Keep the exterior material,
// window spill, shadows, fog and sky identical while the driver links the
// extra interior bounces. Open doors still show direct lamps and warm fill.
export const arrivalLight =
  roomInfo +
  `
    illuminate(surfaceNormal,eye,interior||refuge,center,boxSize);
    if(interior||refuge){
      vec3 offset=refuge?hut:cell;
      float contact=nearEdge(boxSize.x-abs(offset.x)+abs(surfaceNormal.x)*.38)
                   *nearEdge(offset.y+abs(surfaceNormal.y)*.38)
                   *nearEdge(boxSize.z-abs(offset.z)+abs(surfaceNormal.z)*.38);
      lightSum.indirectDiffuse=(.17*lightSum.indirectDiffuse+albedo*vec3(.146,.088,.052))*contact;
      lightSum.indirectSpecular*=.52*contact;
    }else ` +
  yardLighting +
  `
    propShadows(worldSurface,surfaceNormal,eye,interior||refuge);
  `
export function lightRooms(
  scene: Scene,
  cabin: Lodge,
  sauna: Lodge,
  structures: Group,
  baked?: ReturnType<typeof occupancy>[],
) {
  const room = (building: Lodge, width: number) => ({
    value: occupancy(
      building.base,
      building.base.position.clone().sub(new Vector3(4, 0.5, 4)),
      width,
      96,
      224,
      24,
      building.hinge,
    ),
  })
  const fineLight = { value: true }
  const bounced = { value: true }
  const fields = {
    cabinField: baked ? { value: baked[0] } : room(cabin, 256),
    saunaField: baked ? { value: baked[1] } : room(sauna, 192),
    shoreField: { value: baked?.[2] ?? occupancy(structures, new Vector3(-12, -0.5, -16), 224, 48, 240, 10) },
  }
  const origin = (h: typeof homes.cabin) => ({ value: new Vector3(h.x + h.door, h.floor, h.z) })
  const fireLight = { value: new Vector4() }
  const doorLight = { value: new Vector4() }
  const mistFilm = { value: 0 }
  scene.lighting = {
    ...roomShader,
    uniforms: {
      ...fields,
      fineLight,
      bounced,
      fireLight,
      doorLight,
      mistFilm,
      saunaOrigin: origin(homes.sauna),
      cabinOrigin: origin(homes.cabin),
    },
  }
  let previous: number | undefined
  return (
    t: number,
    pit: number,
    kiuas: number,
    hearth: number,
    fine: boolean,
    useBounce: boolean,
    steam = 0,
    refugeOpen = false,
    candle = false,
  ) => {
    const initial = previous === undefined || t < previous
    const dt = Math.min(0.2, Math.max(0, t - (previous ?? t)))
    previous = t
    const target = Math.min(1, steam / 4)
    if (initial) {
      mistFilm.value = target
      doorLight.value.z = Number(refugeOpen)
    }
    mistFilm.value +=
      (target - mistFilm.value) * (1 - Math.exp(-dt * (target > mistFilm.value ? 0.82 : 0.056)))
    bounced.value = useBounce
    fineLight.value = fine
    doorLight.value.set(
      Math.abs(Math.sin(cabin.hinge.rotation.y)),
      Math.abs(Math.sin(sauna.hinge.rotation.y)),
      doorLight.value.z + (Number(refugeOpen) - doorLight.value.z) * (1 - Math.exp(-8 * dt)),
      candle ? 1 + 0.038 * Math.sin(13 * t) : 0,
    )
    const shimmer = 1 + 0.095 * Math.sin(t * 5.81) + 0.048 * Math.sin(t * 13.26)
    fireLight.value
      .set(
        0.45 * Math.min(1, pit / 14),
        0.298 * Math.min(1, kiuas / 10),
        0.56 * Math.min(1, hearth / 10),
        0.64 * Math.sin(t * 4.57) + 0.36 * Math.cos(t * 7.72),
      )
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
  const light = new SpotLight(0xffce9b, power * 1.44, 4.3, angle * 0.75, 0.64, 1.74)
  light.position.set(x, y - 0.048, z)
  light.target.position.set(tx, 0.17, tz)
  light.castShadow = true
  light.shadow.mapSize.set(768, 768)
  light.shadow.camera.near = 0.06
  light.shadow.camera.far = 4.35
  light.shadow.normalBias = 0.005
  light.shadow.bias = -0.00029
  light.shadow.radius = 2.85
  root.add(light, light.target)
}
