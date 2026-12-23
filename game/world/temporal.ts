// Shared by every pass that knows the camera: view positions from depth and
// the path of a pixel since the last frame.
export const space = `
uniform sampler2D depthMap;
uniform mat4 unproject;
vec3 viewPosition(vec2 at){
  float d=textureLod(depthMap,at,0.).r*2.-1.;
  float z=(d*unproject[2][2]+unproject[3][2])/(d*unproject[2][3]+unproject[3][3]);
  return vec3((1.-2.*at)*vec2(unproject[0][0],unproject[1][1])*z,z);
}
`
export const path = `
uniform sampler2D motionMap;
uniform mat4 reproject;
// Objects with a transform of their own were drawn into the motion buffer.
// All others stand still, so depth and the two cameras are enough.
vec2 pathOf(vec2 at){
  vec4 own=textureLod(motionMap,at,0.);
  if(own.a<.5)return own.xy;
  vec4 old=reproject*vec4(viewPosition(at),1.);
  return old.w>.01?at-(.5+.5*old.xy/old.w):vec2(0.);
}
`
// Eight sub-pixel offsets that cover the pixel evenly (Halton 2, 3).
export const grid = Array.from({ length: 8 }, (_, i) => {
  const radical = (n: number, base: number) => {
    let f = 1,
      out = 0
    for (; n; n = Math.floor(n / base)) out += (f /= base) * (n % base)
    return out
  }
  return [radical(i + 1, 2) - 0.5, radical(i + 1, 3) - 0.5] as const
})

// Temporal antialiasing. The history follows each surface, is limited to the
// colours around the pixel and counts its samples in alpha. A freshly
// uncovered pixel therefore settles as fast as an ordinary average.
export const accumulate =
  space +
  path +
  `
in vec2 v;
uniform sampler2D source,history;
uniform vec2 size,jitter;
uniform float keep;
vec3 squash(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 expand(vec3 c){return c/max(.002,1.-max(c.r,max(c.g,c.b)));}
vec3 toY(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 fromY(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
// Catmull-Rom in five bilinear taps. Plain bilinear history would soften
// the picture a little more with every step of the walk.
vec4 recall(vec2 uv){
  vec2 p=uv*size,centre=floor(p-.5)+.5,f=p-centre;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
  vec2 w12=w1+w2;
  vec2 a=(centre-1.)/size,b=(centre+w2/w12)/size,c=(centre+2.)/size;
  float n=w12.x*w0.y,s=w12.x*w3.y,west=w0.x*w12.y,e=w3.x*w12.y,m=w12.x*w12.y;
  vec4 middle=textureLod(history,b,0.);
  vec3 sum=squash(textureLod(history,vec2(b.x,a.y),0.).rgb)*n+squash(textureLod(history,vec2(b.x,c.y),0.).rgb)*s
    +squash(textureLod(history,vec2(a.x,b.y),0.).rgb)*west+squash(textureLod(history,vec2(c.x,b.y),0.).rgb)*e
    +squash(middle.rgb)*m;
  return vec4(max(vec3(0.),sum/(n+s+west+e+m)),middle.a);
}
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy),limit=ivec2(size)-1;
  vec3 mean=vec3(0.),square=vec3(0.),now=vec3(0.);
  float total=0.,nearest=2.,reactive=0.;
  vec2 lead=v;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 q=clamp(at+ivec2(x,y),ivec2(0),limit);
    vec4 s=texelFetch(source,q,0);
    vec3 c=toY(squash(max(s.rgb,vec3(0.))));
    mean+=c;
    square+=c*c;
    // The samples sit beside the pixel centres. Weigh them by where they
    // really are, which also undoes the small shift of the whole picture.
    vec2 d=vec2(x,y)-jitter;
    float w=exp(-2.1*dot(d,d));
    now+=c*w;
    total+=w;
    reactive=max(reactive,smoothstep(1.03,2.6,s.a)*(x==0&&y==0?1.:.55));
    float z=texelFetch(depthMap,q,0).r;
    if(z<nearest){nearest=z;lead=(vec2(q)+.5)/size;}
  }
  now/=total;
  mean/=9.;
  vec3 spread=sqrt(max(vec3(0.),square/9.-mean*mean));
  // An edge moves with the nearer of its two surfaces.
  vec2 way=pathOf(lead);
  vec2 old=v-way;
  float speed=length(way*size);
  if(keep<=0.||any(lessThan(old,vec2(0.)))||any(greaterThan(old,vec2(1.)))){
    pixel=vec4(expand(fromY(now)),1.);
    return;
  }
  vec4 before=recall(old);
  vec3 past=toY(before.rgb);
  vec3 extent=spread*mix(1.3,.95,smoothstep(.1,3.,speed))+vec3(.0015);
  vec3 offset=past-mean,unit=abs(offset)/extent;
  float outside=max(unit.x,max(unit.y,unit.z));
  if(outside>1.)past=mean+offset/outside;
  float count=min(before.a,mix(16.,8.,smoothstep(.2,8.,speed)));
  count=mix(count,min(count,2.),smoothstep(1.6,5.,outside));
  float share=max(1./(count+1.),reactive*.92);
  pixel=vec4(expand(fromY(mix(past,now,share))),count+1.);
}
`

// The longest path inside each tile, then across its neighbours. A blurred
// object can so reach beyond its own outline into the still background.
export const tileSize = 24
export const longest =
  space +
  path +
  `
in vec2 v;
uniform vec2 size;
uniform float shutter;
void main(){
  vec2 best=vec2(0.);
  float most=0.;
  vec2 origin=floor(gl_FragCoord.xy)*${tileSize}.;
  for(int y=0;y<6;y++)for(int x=0;x<6;x++){
    vec2 uv=(origin+(vec2(x,y)+.5)*${tileSize / 6}.)/size;
    if(uv.x>1.||uv.y>1.)continue;
    vec2 p=pathOf(uv)*size*shutter;
    float l=dot(p,p);
    if(l>most){most=l;best=p;}
  }
  float span=sqrt(most),cap=${tileSize}.;
  pixel=vec4(span>cap?best*cap/span:best,0.,1.);
}
`
export const neighbours = `
in vec2 v;
uniform sampler2D tiles;
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy),limit=textureSize(tiles,0)-1;
  vec2 best=vec2(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 p=texelFetch(tiles,clamp(at+ivec2(x,y),ivec2(0),limit),0).xy;
    if(dot(p,p)>dot(best,best))best=p;
  }
  pixel=vec4(best,0.,1.);
}
`
// Gather along the dominant path. A sample counts where its own movement
// carried it across this pixel, or where this pixel swept over it.
export const motionBlur = `
uniform sampler2D paths;
uniform float shutter;
vec3 sweep(vec3 c,float noise){
  if(shutter<=0.)return c;
  vec2 tiles=vec2(textureSize(paths,0));
  vec2 cell=v*size/${tileSize}.+(noise-.5)*.7;
  vec2 lead=texelFetch(paths,ivec2(clamp(cell,vec2(0.),tiles-1.)),0).xy;
  float reach=length(lead);
  if(reach<.8)return c;
  float depth=-viewPosition(v).z;
  float own=min(length(pathOf(v)*size*shutter),${tileSize}.);
  float weight=1.5/(1.+own);
  vec3 sum=c*weight;
  for(int i=0;i<10;i++){
    float t=(float(i)+noise)/10.-.5;
    vec2 at=v+lead*t/size;
    if(any(lessThan(at,vec2(0.)))||any(greaterThan(at,vec2(1.))))continue;
    float far=abs(t)*reach;
    float z=-viewPosition(at).z;
    float moving=min(length(pathOf(at)*size*shutter),${tileSize}.);
    float soft=.04*min(depth,z)+.01;
    float front=clamp(1.-(z-depth)/soft,0.,1.),back=clamp(1.-(depth-z)/soft,0.,1.);
    float w=front*smoothstep(1.,-1.,far-.5*moving)+back*smoothstep(1.,-1.,far-.5*own);
    w/=1.+.5*max(own,moving);
    w*=1.6;
    sum+=w*textureLod(source,at,0.).rgb;
    weight+=w;
  }
  return sum/weight;
}
`

// Bloom as a pyramid of ever wider, energy-conserving blurs. No threshold:
// a lens scatters a small, constant share of all light.
export const shrink = `
in vec2 v;
uniform sampler2D source;
uniform bool first;
void main(){
  vec2 t=1./vec2(textureSize(source,0));
  vec3 a=textureLod(source,v+t*vec2(-1.,-1.),0.).rgb,b=textureLod(source,v+t*vec2(1.,-1.),0.).rgb;
  vec3 c=textureLod(source,v+t*vec2(-1.,1.),0.).rgb,d=textureLod(source,v+t*vec2(1.,1.),0.).rgb;
  vec3 m=textureLod(source,v,0.).rgb;
  vec3 n=textureLod(source,v+t*vec2(0.,-2.),0.).rgb,s=textureLod(source,v+t*vec2(0.,2.),0.).rgb;
  vec3 w=textureLod(source,v+t*vec2(-2.,0.),0.).rgb,e=textureLod(source,v+t*vec2(2.,0.),0.).rgb;
  vec3 nw=textureLod(source,v+t*vec2(-2.,-2.),0.).rgb,ne=textureLod(source,v+t*vec2(2.,-2.),0.).rgb;
  vec3 sw=textureLod(source,v+t*vec2(-2.,2.),0.).rgb,se=textureLod(source,v+t*vec2(2.,2.),0.).rgb;
  vec3 blocks[5]=vec3[5]((a+b+c+d)*.25,(nw+n+w+m)*.25,(n+ne+m+e)*.25,(w+m+sw+s)*.25,(m+e+s+se)*.25);
  vec3 sum=vec3(0.);
  float total=0.;
  for(int i=0;i<5;i++){
    // A single bright pixel must not flash through the whole pyramid.
    float k=(i==0?.5:.125)/(first?1.+.5*max(blocks[i].r,max(blocks[i].g,blocks[i].b)):1.);
    sum+=blocks[i]*k;
    total+=k;
  }
  pixel=vec4(sum/total,1.);
}
`
export const grow = `
in vec2 v;
uniform sampler2D source,below;
uniform float width;
void main(){
  vec2 t=1./vec2(textureSize(below,0));
  vec3 sum=4.*textureLod(below,v,0.).rgb;
  for(int i=0;i<4;i++){
    vec2 d=vec2(i<2?float(i*2-1):0.,i>1?float(i*2-5):0.);
    sum+=2.*textureLod(below,v+d*t,0.).rgb;
    sum+=textureLod(below,v+(vec2(i&1,i>>1)*2.-1.)*t,0.).rgb;
  }
  pixel=vec4(mix(textureLod(source,v,0.).rgb,sum/16.,width),1.);
}
`
