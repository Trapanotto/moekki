import { panes } from './lighting.ts'

// A third-resolution single-scattering buffer. Alpha stores the distance
// to the first hit so thin geometry survives reconstruction at the lens.
export const air =
  panes +
  `
in vec2 v;
uniform sampler2D depthMap;
uniform highp sampler2DArrayShadow sunDepth;
uniform mat4 unproject,cameraPose,shadowMatrix[5];
uniform vec3 sunAxis,sunTint,cabinOrigin,saunaOrigin;
uniform vec4 weather,fireLight;
uniform vec4 doorLight;
uniform float mistFilm;
uniform bool anyObjects;
uniform float turn;
uniform vec4 objects[4],bodyAxes[4];
uniform highp sampler3D cabinField,saunaField;

float through(vec3 p,vec2 size,vec3 lamp,bool bars){
 if(p.z<.02||p.z>4.6||p.y>size.y+.1)return 0.;
 float opening=projectionMask(p,size,lamp,bars);
 return opening*(1.-smoothstep(1.,4.6,p.z))/(1.+.47*p.z*p.z);
}

float fromDoor(vec3 p, float amount){
 if(p.z<=0.||p.z>=3.||amount<.002)return 0.;
 float gap=.577*amount;
 vec2 hit=mix(p.xy,vec2(-.11,2.27),p.z/(p.z+2.2))-vec2(.577-gap,1.09);
 return amount*opening(hit,vec2(gap,1.04),.042+.047*p.z,false)*(1.-smoothstep(.02,3.,p.z));
}

float warmLight(vec3 c,vec3 s){
 float a=0.,b=0.;
 float beyond=abs(c.x-cabinMid)-cabinHalf;
 if(beyond>0.)
   a=through(vec3(c.z-.15*sign(c.x),c.y-1.505,beyond),
     vec2(.86,.665),vec3(.16,1.19,1.49),true);
 if(c.z>2.8){
   a+=through(vec3(abs(c.x)-1.87,c.y-1.505,c.z-2.8),
     vec2(.72,.665),vec3(-1.46,1.14,2.27),true);
   a+=through(vec3(c.x-parlourPane,c.y-1.505,c.z-2.8),vec2(.72,.665),vec3(0.,1.14,1.7),true);
   a+=fromDoor(c-vec3(0.,0.,2.8),doorLight.x);
 }else if(c.z< -2.8){
   a+=through(vec3(c.x,c.y-1.505,-c.z-2.8),vec2(.86,.665),vec3(-.24,1.08,2.72),true);
   a+=through(vec3(c.x-parlourPane,c.y-1.505,-c.z-2.8),vec2(.86,.665),vec3(0.,1.08,3.4),true);
 }
 if(s.x< -2.2)
   b=through(vec3(s.z-.24,s.y-1.512,-s.x-2.2),vec2(.575,.552),vec3(-.31,.78,1.62),false);
 if(s.z>1.8){
   b+=through(s-vec3(1.35,1.512,1.8),vec2(.44,.552),vec3(-.55,.78,1.53),true);
   b+=fromDoor(s-vec3(0.,0.,1.8),doorLight.y);
 }else if(s.z< -1.8)
   b+=through(vec3(s.x,s.y-1.512,-s.z-1.8),vec2(.86,.552),vec3(.17,.74,1.75),false);
 return a*(1.+.37*fireLight.z)+b*(1.+.48*fireLight.y);
}

// A shaft covers many more voxels than a shadow on a nearby surface.
// Integrate four widening footprints along the actual visible segment.
// Sampling near the pane resolves furniture even at the far end of a room.
float passage(highp sampler3D field,vec3 p,vec3 axis,float reach){
  float end=reach-.151;
  if(end<.08)return 1.;
  vec3 grid=vec3(textureSize(field,0));
  vec3 cell=(p+vec3(4.,.5,4.))*24./grid;
  vec3 slope=axis*(24.*end)/grid;
  float mip=clamp(.49+end*.53,.61,2.29);
  float density=textureLod(field,cell+.12*slope,.68*mip).r+
                textureLod(field,cell+.36*slope,mip).r+
                textureLod(field,cell+.65*slope,mip+.21).r+
                textureLod(field,cell+.891*slope,mip+.25).r;
  return exp(-6.2*density);
}

void main(){
 vec4 view=unproject*vec4(2.*v-1.,2.*texture(depthMap,v).r-1.,1.);
 vec3 ray=mat3(cameraPose)*normalize(view.xyz);
 vec3 origin=cameraPose[3].xyz;
 float stop=length(view.xyz/view.w);
 float phase=max(0.,dot(ray,sunAxis));
 // Restrict expensive integration to the local shadow atlas. A working
 // distance cap keeps samples fine even when the background is the sky.
 float march=min(stop,19.);
 // Reject rays wholly beyond the moon atlas and the outlying refuge.
 vec2 range=abs(ray.xz)*march;
 bool yard=all(lessThan(abs(origin.xz)-range,vec2(29.)));
 bool refuge=all(lessThan(abs(origin.xz-vec2(-26.,91.))-range,vec2(2.5,2.)));
 if(!yard&&!refuge){pixel=vec4(0.,0.,0.,stop);return;}
 // Keep samples anchored to the viewer as the hit depth changes. The
 // fractional last stratum ends at the surface rather than behind it.
 float budget=clamp(march*5.92,16.,28.);
 int steps=int(ceil(budget));
 float stepSize=march/budget;
 float jitter=.09+.82*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))+turn*.618034);
 vec3 start=origin+ray*(stepSize*jitter);
 vec3 stepRay=ray*stepSize;
 vec3 shadow=(shadowMatrix[0]*vec4(start,1.)).xyz*.5+.5;
 vec3 ds=mat3(shadowMatrix[0])*stepRay*.5;
 float cold=0.,warm=0.,ice=0.,amber=0.;
 float localMist=0.,emberDust=0.;
 bool within=false;
 vec3 co=abs(origin-cabinOrigin-vec3(cabinMid,0.,0.)),so=abs(origin-saunaOrigin);
 float outdoors=smoothstep(-.19,.24,min(max(co.x-cabinHalf,co.z-2.8),max(so.x-2.2,so.z-1.8)));
 for(int i=0;i<steps;i++){
   float fraction=min(1.,budget-float(i));
   float offset=float(i)-jitter*(1.-fraction);
   vec3 p=start+stepRay*offset;
   if(p.y>8.&&ray.y>0.) break;
   vec3 c=p-cabinOrigin,s=p-saunaOrigin;
   bool cabin=abs(c.x-cabinMid)<cabinHalf && abs(c.z)<2.8 && c.y<2.88;
   bool bath=abs(s.x)<2.2 && abs(s.z)<1.8 && s.y<2.43;
   // The dark panes hide the lit air behind the far side of a room.
   if(cabin||bath)within=true;
   else if(within)break;
   if(refuge&&abs(p.x+26.)<2.47&&abs(p.z-91.)<1.97&&p.y<8.41){
     vec3 hut=p-vec3(-26.,4.5,91.);
     float window=forestMoon(hut,sunAxis);
     float reach=(hut.z+2.)/max(.001,-sunAxis.z);
     vec2 h=(hut+sunAxis*reach).xy-vec2(0.,1.06);
     float opening=(1.-smoothstep(.53,.66,abs(h.x)))*(1.-smoothstep(.98,1.07,abs(h.y)));
     cold+=(window*.89+opening*doorLight.z)*fraction;
     vec3 lamp=hut-vec3(-.377,1.28,1.119);
     vec3 ember=hut-vec3(1.834,.57,.706);
     amber+=fraction*1.06/(1.+dot(lamp,lamp)*8.);
     emberDust+=fraction*(.49+.09*fireLight.w)/(1.+dot(ember,ember)*8.);
   }else if(cabin||bath){
     float humidity=bath?mistFilm:0.;
     // Steam gathers under the ceiling and drifts in slow swaths.
     localMist+=humidity*fraction*(.35+1.5*smoothstep(.7,2.2,p.y-saunaOrigin.y))
       *(.72+.28*sin(p.x*2.3+1.7*sin(p.z*1.9))*sin(p.y*3.1+p.z));
     vec3 cell=bath?s:c;
     float beam=moonMask(cell,sunAxis,bath);
     if(beam>.001){
       float reach=paneReach(cell,sunAxis,bath);
       float transmission=bath?passage(saunaField,cell,sunAxis,reach):
                              passage(cabinField,cell,sunAxis,reach);
       // Multiply illuminated path length by aerosol density. The wet
       // sauna holds more vapour than the cabin after a ladle of water.
       cold+=fraction*beam*transmission*(.8+humidity*1.65);
     }
     float amount=bath?doorLight.y:doorLight.x;
     if(amount>.007){
       WindowRay entry=doorway(cell-vec3(0.,0.,bath?1.8:2.8),.58,amount);
       if(entry.mask>.001){
         float visible=bath?passage(saunaField,cell,entry.axis,entry.reach):
                            passage(cabinField,cell,entry.axis,entry.reach);
         float forward=max(0.,dot(ray,entry.axis));
         cold+=fraction*entry.mask*visible*(.59+forward*forward)*(.81+humidity)*(bath?.35:1.);
       }
     }
     // The warm column fans out from the smaller near light. Its
     // penumbra widens across the room along the same rays as the rug.
     WindowRay porch=porchRay(cell,bath);
     if(porch.mask>.001){
       float transmission=bath?passage(saunaField,cell,porch.axis,porch.reach):
                              passage(cabinField,cell,porch.axis,porch.reach);
       float forward=max(0.,dot(ray,porch.axis));
       amber+=fraction*transmission*porch.mask*(.69+.92*forward*forward)*(1.+humidity);
     }
     // Suspended particles catch the firebox glow above the glass,
     // confined to the room and bounded by the opaque depth buffer.
     vec3 ember=cell-(bath?vec3(-1.34,.54,-.411):vec3(-2.04,.54,-1.291));
     ember.xy-=vec2(.04,.074)*fireLight.w;
     float stream=dot(ember.xz,ember.xz)+.63*ember.y*ember.y;
     emberDust+=fraction*(bath?fireLight.y:fireLight.z)*(3.53+humidity)*
                smoothstep(-.15,.14,ember.z)/(1.+9.*stream);
     if(!bath){
       amber+=fraction*westWindow(cell)*.27;
       vec3 toFlame=p-vec3(5.84,1.69,.15);
       amber+=fraction*doorLight.w*.78/(1.+dot(toFlame,toFlame)*27.);
     }
     // Dust picks up light close to the moving lantern, bounded by the
     // eye ray's nearest opaque hit and the room shell.
     if(anyObjects&&objects[3].y>-.5){
       vec3 lamp=p-objects[3].xyz-.14*bodyAxes[3].xyz*bodyAxes[3].w;
       amber+=fraction*1.54/(1.+dot(lamp,lamp)*22.);
     }
   }else if(yard){
     if(p.y<3.35&&abs(p.x)<11.6&&abs(p.z)<12.6)
       warm+=fraction*warmLight(c,s);
     vec3 at=shadow+offset*ds;
     vec3 edge=abs(at-.5);
     if(all(lessThan(edge,vec3(.5)))){
       float visible=texture(sunDepth,vec4(at.xy,0.,at.z-.0001));
       float fade=1.-smoothstep(.38,.50,max(edge.x,max(edge.y,edge.z)));
       ice+=fraction*visible*fade*(1.-smoothstep(2.,8.,p.y));
     }
   }
 }
 float density=.92+1.1*weather.x;
 vec3 scatter=sunTint*(cold*(.0045+.0069*pow(phase,6.))
         +ice*(.000083+.0017*pow(phase,10.))*density*mix(.42,1.,outdoors));
 scatter+=vec3(1.,.53,.19)*warm*.079*density*mix(.15,1.,outdoors);
 scatter+=(vec3(1.,.583,.26)*amber+vec3(1.41,.49,.103)*emberDust)*.016*mix(1.,.42,outdoors);
 scatter+=vec3(.0105,.0078,.0056)*localMist;
 pixel=vec4(scatter*stepSize,stop);
}
`

export const reconstructAir = `
uniform sampler2D airMap;
uniform bool shafts;
vec3 volume(vec2 uv, float stop){
 if(!shafts)return vec3(0.);
 vec2 dims=vec2(textureSize(airMap,0));
 vec2 grid=uv*dims-.5;
 vec2 f=fract(grid);
 // Group a separable cubic B-spline into four hardware-filtered pairs.
 // Each sample carries its own hit depth, rejecting foreground geometry
 // without repeatedly marching the same shaft at full display resolution.
 vec2 a=1.-f;
 vec2 w0=a*a*a*(1./6.);
 vec2 w3=f*f*f*(1./6.);
 vec2 weightA=w0+2./3.-f*f+.5*f*f*f;
 vec2 weightB=1.-weightA;
 vec2 left=(floor(grid)+.5-w0/weightA)/dims;
 vec2 right=(floor(grid)+1.5+w3/weightB)/dims;
 vec3 result=vec3(0.);
 float total=.0;
 for(int i=0;i<4;i++){
   vec2 corner=vec2(i&1,i>>1);
   vec4 fog=texture(airMap,mix(left,right,corner));
   vec2 w=mix(weightA,weightB,corner);
   // Far geometry beyond the end of the march shares the same air.
   float delta=(min(19.,fog.a)-min(19.,stop))/(.11+.056*stop);
   float weight=w.x*w.y/(1.+delta*delta);
   result+=fog.rgb*weight;
   total+=weight;
 }
 return result/max(.10,total);
}
`
