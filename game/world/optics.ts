// One texel of scene-referred metering and seven projected light sources.
// This never reads pixels back to the CPU. Meter the original, unbloomed
// image, so the lens's own response cannot cause a feedback loop.
export const meter = `
uniform sampler2D source,previous,depthMap,metering;
uniform mat4 unproject,cameraPose;
uniform vec2 size;
uniform vec3 sunAxis,sunTint;
uniform float elapsed;
uniform bool autoExposure,glare;

float reading(){
  float sum=0.,total=0.,highlights=0.;
  // Integrate each patch of the radiance pyramid before taking logs.
  // Thin muntins and individual snowflakes then have little influence.
  // The economy path uses a single-level texture, clamped to level zero.
  float mip=max(0.,log2(float(textureSize(metering,0).y)/16.));
  for(int i=0;i<209;i++){
    vec2 xy=(vec2(i%19,i/19)+.5)/vec2(19.,11.);
    vec2 p=xy-.5;
    float w=1./(1.+8.*dot(p,p));
    vec3 c=textureLod(metering,xy,mip).rgb;
    float y=dot(c,vec3(.2126,.7152,.0722));
    sum+=w*log2(clamp(y,.006,1.38));
    highlights+=w*smoothstep(.24,1.1,y);
    total+=w;
  }
  // Weighted highlights protect detail in sunlit snow and around the pane.
  float raw=(-3.44-sum/total)*.253-highlights/total*.83;
  return .61*tanh(raw/.61);
}
const vec3 lightsAt[7]=vec3[7](
  vec3(0.),vec3(3.78,2.796,.24),vec3(-4.97,1.18,-1.67),
  vec3(-7.2,1.12,-14.),vec3(-9.2,1.12,-14.),
  vec3(2.11,.985,5.6),vec3(-1.12,1.18,7.93)
);
void main(){
  int index=int(gl_FragCoord.x)-1;
  if(index<0){
    float target=autoExposure?reading():0.;
    if(elapsed<0.||!autoExposure){pixel=vec4(target,target,target,1.);return;}
    vec4 last=texelFetch(previous,ivec2(0),0);
    if(elapsed==0.){pixel=last;return;}
    // Filter transient light before adapting. Contract faster than opening
    // and settle within a small dead band to suppress fire/snow shimmer.
    float goal=mix(last.g,target,1.-exp(-elapsed*(target<last.g?12.:7.)));
    float ev=mix(last.r,goal,1.-exp(-elapsed*(goal<last.r?4.3:1.83)));
    if(abs(goal-last.r)<.006)ev=last.r;
    pixel=vec4(ev,goal,target,1.);
    return;
  }
  pixel=vec4(0.);
  if(!glare)return;
  bool moon=index==0;
  vec3 delta=moon?sunAxis:lightsAt[index]-cameraPose[3].xyz;
  vec3 view=transpose(mat3(cameraPose))*delta;
  if(view.z>-.08)return;
  vec2 scale=vec2(unproject[0][0],unproject[1][1]);
  vec2 centre=.5-.5*view.xy/(view.z*scale);
  vec2 edge=min(centre,1.-centre);
  if(min(edge.x,edge.y)<0.)return;
  float visible=0.;
  float radius=clamp((moon?.0105:.032)*size.y/(-view.z*scale.y*2.),1.,20.);
  for(int i=0;i<13;i++){
    float a=float(i)*2.399963;
    vec2 uv=centre+sqrt(float(i)/13.)*radius*vec2(cos(a),sin(a))/size;
    float z=textureLod(depthMap,uv,0.).r;
    vec4 hit=unproject*vec4(uv*2.-1.,z*2.-1.,1.);
    float distance=-hit.z/hit.w;
    float gate=moon?smoothstep(60.,124.,distance):smoothstep(-.155,-.049,distance+view.z);
    vec3 c=textureLod(source,uv,0.).rgb;
    visible+=gate*smoothstep(.57,1.65,max(c.r,c.b));
  }
  float level=moon?min(1.,sunTint.b*.34):min(1.,6./length(delta));
  float power=visible/13.*level*smoothstep(0.,.028,min(edge.x,edge.y));
  // Smooth partial visibility at twigs and window frames, following the
  // source itself. Discard this history across a cut or a rapid pan.
  if(elapsed>0.){
    vec4 old=texelFetch(previous,ivec2(index+1,0),0);
    float history=exp(-21.*elapsed)*(1.-smoothstep(.001,.026,length(centre-old.xy)));
    power=mix(power,old.z,history*smoothstep(.01,.19,visible));
  }
  pixel=vec4(centre,power,radius/size.y);
}
`

// Distort all spatial signals together, including the AO, light shafts,
// diffraction and focus. HUD and menus stay at native resolution.
export const opticsShader = `
uniform vec2 size;
uniform vec4 optics; // lens strength, detail, time, glare
uniform float mount; // slide frame around photographs
uniform sampler2D source;
vec2 v;
vec2 lensUV(vec2 uv){
  vec2 p=uv*2.-1.;
  return .5+.5*p*(1.+optics.x*(.0515*dot(p,p)-.103));
}
vec3 resolveDetail(vec2 st){
  vec2 radial=2.*st-1.;
  float offAxis=dot(radial,radial)*.5;
  vec2 texel=1./size;
  vec3 c=texture(source,v).rgb;
  vec3 a=texture(source,v+vec2(texel.x,0.)).rgb;
  vec3 b=texture(source,v-vec2(texel.x,0.)).rgb;
  vec3 d=texture(source,v+vec2(0.,texel.y)).rgb;
  vec3 e=texture(source,v-vec2(0.,texel.y)).rgb;
  vec3 low=min(min(a,b),min(d,e)),high=max(max(a,b),max(d,e));
  vec3 mean=(a+b+d+e)*.25;
  // Relative bounds prevent ringing next to glowing filament bulbs.
  vec3 detail=clamp(c-mean,-.23*c,.28*c+.002);
  vec3 contrast=(high-low)/(high+low+.012);
  c+=detail*(.94-.60*contrast)*optics.y;
  float fringe=optics.x*offAxis*offAxis;
  vec2 shift=radial*texel*fringe*1.53;
  vec3 edge=c;
  edge.r=texture(source,v+shift).r;
  edge.b=texture(source,v-shift*.85).b;
  c=mix(c,edge,smoothstep(.0,.32,fringe)*.82);
  return mix(c,mean,.23*fringe);
}
// Preserve hue on the shoulder by gradually sharing energy between
// channels above diffuse white. Leave the low blue light under the eaves.
vec3 negative(vec3 c){
  float y=dot(c,vec3(.2126,.7152,.0722));
  float dark=1.-smoothstep(.015,.185,y);
  vec3 toe=vec3(.00131,.0024,.0043)/(1.+32.*y);
  float sat=.932-.139*dark-.103*smoothstep(.45,3.48,y);
  c=mix(vec3(y),c,sat);
  c*=mix(vec3(1.038,1.016,.982),vec3(.898,.971,1.067),dark);
  c*=.756+.352*smoothstep(.012,.235,y);
  float peak=max(max(c.r,c.g),c.b);
  // Roll each highlight off with one shared scale. A gradual knee keeps
  // the flame's orange surround and the warm white centre of the bulb.
  float over=max(0.,peak-.73);
  return (c+toe)/(1.+.158*over*over/(.71+over));
}
float gate(vec2 uv){
  vec2 p=abs(2.*uv-1.);
  float aspect=size.x/size.y;
  vec2 q=(p-vec2(.988,.992))*vec2(aspect,1.)+.091;
  float sdf=min(max(q.x,q.y),0.)+length(max(q,0.))-.091;
  float mask=1.-smoothstep(-.014,.005,sdf+.008*p.x*p.y);
  float r=dot(p,p);
  float falloff=1.-.27*r*r/(.85+r);
  return mix(1.,falloff,optics.x)*mix(1.,mask,mount);
}
vec3 develop(vec3 color,vec2 uv){
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))
                      +mod(floor(optics.z*24.),4096.)*.01537))-.5;
  float luminance=dot(color,vec3(.213,.715,.072));
  float grain=noise*(.021-.014*smoothstep(.11,.8,luminance));
  return (color+grain)*gate(uv);
}
`

export const diffraction = `
uniform sampler2D measurements;
vec3 starbursts(){
  if(optics.w<.5)return vec3(0.);
  vec3 sum=vec3(0.);
  // The moon only blooms. Bare lamps keep a faint trace of the aperture.
  for(int i=2;i<=7;i++){
    vec4 point=texelFetch(measurements,ivec2(i,0),0);
    if(point.z<.005)continue;
    vec2 q=(v-point.xy)*size/size.y;
    float r=length(q);
    float reach=.085;
    if(r>reach)continue;
    // Four pairs of diffraction spikes in the plane of the aperture.
    vec2 a=abs(mat2(.99156,-.12963,.12963,.99156)*q);
    vec2 sep=vec2(min(a.x,a.y),abs(a.x-a.y)*.707107);
    float width=.00061+.53/size.y+.013*r;
    vec2 spike=exp(-sep/width);
    float power=point.z*(spike.x+.59*spike.y)*(1.-smoothstep(.0,reach,r));
    power*=smoothstep(.3,1.3,r/max(.0001,point.w))/(1.+48.*r);
    sum+=power*vec3(.38,.24,.11);
  }
  return sum;
}
`
