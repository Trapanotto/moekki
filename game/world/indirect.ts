// Filter unbloomed, linear radiance once. A smaller pyramid supplies the
// widening footprint for rough reflections and the colour of nearby surfaces.
// Limit fireflies here rather than clipping the scene itself.
export const irradiance = `
uniform sampler2D source;
in vec2 v;
void main(){
  vec2 d=1./vec2(textureSize(source,0));
  vec3 sum=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 offset=vec2(i&1,i>>1)*2.-1.;
    vec3 s=texture(source,v+d*offset).rgb;
    sum+=s/(1.+.14*max(max(s.r,s.g),s.b));
  }
  pixel=vec4(sum*.25,1.);
}
`

// Single bounce at half resolution. The existing world-space light probes
// remain in place for off-screen emitters. Resolve the two terms together
// so that both use the same tangent frame and stop at the same depth edges.
export const indirect = `
uniform sampler2D source,depthMap,radiance;
uniform mat4 unproject;
uniform vec2 size;
uniform bool reflections,bounce;
in vec2 v;

float depthAt(vec2 uv){
  float d=textureLod(depthMap,uv,0.).r*2.-1.;
  return (d*unproject[2][2]+unproject[3][2])/(d*unproject[2][3]+unproject[3][3]);
}
vec3 positionAt(vec2 uv){
  float z=depthAt(uv);
  return vec3((1.-2.*uv)*vec2(unproject[0][0],unproject[1][1])*z,z);
}
vec2 projectPoint(vec3 p){
  return .5-.5*p.xy/(p.z*vec2(unproject[0][0],unproject[1][1]));
}
float border(vec2 uv){
  vec2 d=min(uv,1.-uv);
  return smoothstep(.001,.082,min(d.x,d.y));
}
vec3 gatherDiffuse(vec3 p,vec3 n,vec2 uv,vec3 receiver){
  vec2 footprint=.5/vec2(unproject[0][0],unproject[1][1]);
  vec2 radius=footprint*min(.44,.98/(-p.z));
  vec2 dir=vec2(.947,.321);
  vec3 incoming=vec3(0.);
  // A fixed spiral stays quiet on long straight boards. Weight according
  // to the solid angle of the emitter and reject geometry behind the plane.
  float contact=.0;
  for(int i=0;i<12;i++){
    float u=(float(i)+.5)/12.;
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    vec2 at=uv+dir*radius*u*(.58+.42*u);
    vec3 delta=positionAt(at)-p;
    float d2=dot(delta,delta);
    float cosine=(dot(n,delta)-.009)*inversesqrt(.002+d2);
    if(cosine<=.04||d2>1.5)continue;
    float visible=border(at)*(1.-smoothstep(.02,1.5,d2));
    // Near samples are already within a narrow cone. Reserve the second
    // visibility lookup for distant or discontinuous surfaces.
    if(d2>.034){
      float between=depthAt(.5*(at+uv));
      visible*=1.-smoothstep(.05,.17,between-(p.z+.5*delta.z));
    }
    float projected=cosine*visible;
    contact+=projected*(1.-smoothstep(.001,.053,d2));
    vec3 flux=textureLod(radiance,at,.48+u*2.53).rgb;
    // Keep the hue of small hot emitters. Gradually expand the compressed
    // radiance above a diffuse white, bounded even for a bare flame.
    float peak=max(max(flux.r,flux.g),flux.b);
    float emission=smoothstep(.34,2.1,peak);
    incoming+=flux*projected*(1.+.59*emission);
  }
  // Approximate surface tint on the receiver. Deep crevices stay dark.
  // Local light should still reach surfaces in cool shadow. Limit the
  // colour cast introduced by using shaded RGB as an albedo estimate.
  float grey=dot(receiver,vec3(.2126,.7152,.0722));
  vec3 tint=clamp(sqrt(max(mix(receiver,vec3(grey),.22),vec3(0.)))*1.94,.082,.85);
  return incoming*tint*(.119/(1.+.23*contact));
}

vec3 traceHighlight(vec3 p,vec3 n,float rough){
  vec3 incident=normalize(p);
  float nv=clamp(-dot(incident,n),0.,1.);
  vec3 dir=reflect(incident,n);
  if(dir.z>.46||nv<.035)return vec3(0.);
  float grazing=pow(1.-nv,4.);
  float fresnel=mix(.063,.81,grazing)*(1.-smoothstep(.26,.805,rough));
  float start=.024+.002*abs(p.z);
  vec3 origin=p+n*start;
  float last=0.;
  // Advance in view space and refine the first crossing to sub-step
  // precision. Reject disocclusions instead of smearing a foreground edge.
  for(int i=0;i<17;i++){
    float k=float(i+1);
    float t=k*(.027+k*(.0024+k*.00098));
    vec3 q=origin+t*dir;
    if(q.z>-.1)break;
    vec2 at=projectPoint(q);
    if(border(at)<=0.)break;
    float depth=depthAt(at);
    if(depth>=q.z){
      float lo=last,hi=t;
      for(int j=0;j<4;j++){
        float mid=.5*(lo+hi);
        vec3 probe=origin+dir*mid;
        if(depthAt(projectPoint(probe))>=probe.z)hi=mid;
        else lo=mid;
      }
      vec3 hit=origin+dir*hi;
      at=projectPoint(hit);
      float mismatch=abs(hit.z-depthAt(at));
      float confidence=1.-smoothstep(.045,.14+.038*hi,mismatch);
      float falloff=(1.-smoothstep(2.8,5.96,hi))*smoothstep(.022,.105,hi);
      // Cone footprints are in pixels at the reflected surface. Respect
      // the actual focal length, including the narrower camera lens.
      float spread=rough*rough*hi*size.y*.103/max(.12,-hit.z*unproject[1][1]);
      float level=log2(max(1.,spread*.25));
      vec3 light=textureLod(radiance,at,level).rgb;
      if(spread<4.){
        vec3 sharp=textureLod(source,at,0.).rgb;
        light=mix(sharp/(1.+.14*max(max(sharp.r,sharp.b),sharp.g)),light,smoothstep(.25,4.,spread));
      }
      light*=1.+.39*smoothstep(.59,2.9,max(light.r,light.b));
      return light*(1.17*fresnel*confidence*falloff*border(at));
    }
    last=t;
  }
  return vec3(0.);
}

void main(){
  vec2 uv=(floor(v*size)+.5)/size;
  vec3 p=positionAt(uv);
  float stop=-p.z;
  vec4 material=textureLod(source,uv,0.);
  pixel=vec4(0.,0.,0.,stop);
  if(stop<.16||stop>=13.||material.a>.98||(!bounce&&material.a>=.805))return;
  vec2 dx=vec2(2./size.x,0.),dy=vec2(0.,2./size.y);
  vec3 l=p-positionAt(uv-dx),r=positionAt(uv+dx)-p;
  vec3 b=p-positionAt(uv-dy),t=positionAt(uv+dy)-p;
  vec3 x=abs(l.z)<abs(r.z)?l:r;
  vec3 y=abs(b.z)<abs(t.z)?b:t;
  float edge=max(abs(x.z),abs(y.z))*size.y/stop;
  if(edge>17.)return;
  vec3 n=normalize(cross(x,y));
  vec3 sum=vec3(0.);
  if(bounce) sum+=gatherDiffuse(p,n,uv,material.rgb);
  if(reflections&&material.a<.805)sum+=traceHighlight(p,n,material.a);
  pixel.rgb=sum*(1.-smoothstep(7.,13.,stop))*(1.-smoothstep(8.,17.,edge));
}
`

export const reconstructIndirect = `
uniform sampler2D indirectMap;
uniform bool hasIndirect;
vec3 returnLight(vec2 uv,float depth){
  if(!hasIndirect||depth>13.)return vec3(0.);
  vec2 dims=vec2(textureSize(indirectMap,0));
  vec2 grid=uv*dims-.5;
  vec2 f=fract(grid);
  vec3 sum=vec3(0.);
  float total=0.;
  for(int i=0;i<4;i++){
    vec2 cell=vec2(i&1,i>>1);
    vec2 at=(floor(grid)+cell+.5)/dims;
    vec4 sampleLight=texture(indirectMap,at);
    vec2 bilinear=1.-abs(cell-f);
    float delta=(sampleLight.a-depth)/(.013+.014*depth);
    float weight=bilinear.x*bilinear.y/(1.+delta*delta);
    sum+=sampleLight.rgb*weight;
    total+=weight;
  }
  return sum/max(.19,total);
}
`
