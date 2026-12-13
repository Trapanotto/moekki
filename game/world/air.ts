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
uniform vec4 objects[4];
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
 if(abs(c.x)>3.2)
   a=through(vec3(c.z-.15*sign(c.x),c.y-1.505,abs(c.x)-3.2),
     vec2(.86,.665),vec3(.16,1.19,1.49),true);
 if(c.z>2.8){
   a+=through(vec3(abs(c.x)-1.87,c.y-1.505,c.z-2.8),
     vec2(.72,.665),vec3(-1.46,1.14,2.27),true);
   a+=fromDoor(c-vec3(0.,0.,2.8),doorLight.x);
 }else if(c.z< -2.8)
   a+=through(vec3(c.x,c.y-1.505,-c.z-2.8),vec2(.86,.665),vec3(-.24,1.08,2.72),true);
 if(s.x< -2.2)
   b=through(vec3(s.z-.24,s.y-1.512,-s.x-2.2),vec2(.575,.552),vec3(-.31,.78,1.62),false);
 if(s.z>1.8){
   b+=through(s-vec3(1.35,1.512,1.8),vec2(.44,.552),vec3(-.55,.78,1.53),true);
   b+=fromDoor(s-vec3(0.,0.,1.8),doorLight.y);
 }else if(s.z< -1.8)
   b+=through(vec3(s.x,s.y-1.512,-s.z-1.8),vec2(.86,.552),vec3(.17,.74,1.75),false);
 return a*(1.+.37*fireLight.z)+b*(1.+.48*fireLight.y);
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
 float stepSize=march/28.;
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
 vec3 start=origin+ray*(stepSize*jitter);
 vec3 stepRay=ray*stepSize;
 vec3 shadow=(shadowMatrix[0]*vec4(start,1.)).xyz*.5+.5;
 vec3 ds=mat3(shadowMatrix[0])*stepRay*.5;
 float cold=0.,warm=0.,ice=0.,amber=0.;
 float localMist=0.;
 vec3 co=abs(origin-cabinOrigin),so=abs(origin-saunaOrigin);
 float outdoors=smoothstep(-.19,.24,min(max(co.x-3.2,co.z-2.8),max(so.x-2.2,so.z-1.8)));
 for(int i=0;i<28;i++){
   vec3 p=start+stepRay*float(i);
   if(p.y>8.&&ray.y>0.) break;
   vec3 c=p-cabinOrigin,s=p-saunaOrigin;
   bool cabin=abs(c.x)<3.2 && abs(c.z)<2.8 && c.y<2.88;
   bool bath=abs(s.x)<2.2 && abs(s.z)<1.8 && s.y<2.43;
   if(abs(p.x+26.)<2.47&&abs(p.z-91.)<1.97&&p.y<7.5){
     vec3 hut=p-vec3(-26.,4.5,91.);
     float window=forestMoon(hut,sunAxis);
     float reach=(hut.z+2.)/max(.001,-sunAxis.z);
     vec2 h=(hut+sunAxis*reach).xy-vec2(0.,1.06);
     float opening=(1.-smoothstep(.53,.66,abs(h.x)))*(1.-smoothstep(.98,1.07,abs(h.y)));
     cold+=window*.89+opening*doorLight.z;
     vec3 lamp=hut-vec3(-.377,1.28,1.119);
     amber+=.89/(1.+dot(lamp,lamp)*8.);
   }else if(cabin||bath){
     float humidity=bath?mistFilm:0.;
     localMist+=humidity;
     vec3 cell=bath?s:c;
     float beam=moonMask(cell,sunAxis,bath);
     if(beam>0.){
       float reach=(cell.z+(bath?1.8:2.8))/-sunAxis.z;
       float transmission=bath?windowVisibility(saunaField,cell,sunAxis,reach):
                              windowVisibility(cabinField,cell,sunAxis,reach);
       // Multiply illuminated path length by aerosol density. The wet
       // sauna holds more vapour than the cabin after a ladle of water.
       cold+=beam*transmission*(1.15+humidity*1.34);
     }
     // The warm column fans out from the smaller near light. Its
     // penumbra widens across the room along the same rays as the rug.
     WindowRay porch=porchRay(cell,bath);
     if(porch.mask>.001){
       float transmission=bath?windowVisibility(saunaField,cell,porch.axis,porch.reach):
                              windowVisibility(cabinField,cell,porch.axis,porch.reach);
       float forward=max(0.,dot(ray,porch.axis));
       amber+=transmission*porch.mask*(.61+.82*forward*forward)*(1.+humidity);
     }
     if(!bath){
       amber+=westWindow(cell)*.27;
       vec3 toFlame=p-vec3(5.84,1.69,.15);
       amber+=doorLight.w*.78/(1.+dot(toFlame,toFlame)*27.);
     }
     // Dust picks up light close to the moving lantern, bounded by the
     // eye ray's nearest opaque hit and the room shell.
     if(anyObjects&&objects[3].y>-.5){
       vec3 lamp=p-objects[3].xyz-vec3(0.,.155,0.);
       amber+=1.54/(1.+dot(lamp,lamp)*22.);
     }
   }else{
     if(p.y<3.35&&abs(p.x)<11.6&&abs(p.z)<12.6)
       warm+=warmLight(c,s);
     vec3 at=shadow+float(i)*ds;
     vec3 edge=abs(at-.5);
     if(all(lessThan(edge,vec3(.5)))){
       float visible=texture(sunDepth,vec4(at.xy,0.,at.z-.0001));
       float fade=1.-smoothstep(.38,.50,max(edge.x,max(edge.y,edge.z)));
       ice+=visible*fade*(1.-smoothstep(2.,8.,p.y));
     }
   }
 }
 float density=.92+1.1*weather.x;
 vec3 scatter=sunTint*(cold*(.0045+.0069*pow(phase,6.))
         +ice*(.000083+.0017*pow(phase,10.))*density*mix(.42,1.,outdoors));
 scatter+=vec3(1.,.53,.19)*warm*.079*density*mix(.15,1.,outdoors);
 scatter+=vec3(1.,.583,.26)*amber*.016*mix(1.,.42,outdoors);
 scatter+=vec3(.0044,.0046,.0051)*localMist;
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
 vec3 result=vec3(0.);
 float total=.0;
 for(int i=0;i<4;i++){
   vec2 corner=vec2(i&1,i>>1);
   vec2 at=(floor(grid)+corner+.5)/dims;
   vec4 fog=texture(airMap,at);
   vec2 w=1.-abs(corner-f);
   // Far geometry beyond the end of the march shares the same air.
   float delta=(min(19.,fog.a)-min(19.,stop))/(.11+.056*stop);
   float weight=w.x*w.y/(1.+delta*delta);
   result+=fog.rgb*weight;
   total+=weight;
 }
 return result/max(.19,total);
}
`
