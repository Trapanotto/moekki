import type { Scene } from '../engine/index.ts'
import type { Stay } from '../life.ts'
import { slots } from '../evening.ts'

// Moving props are too small for the large, mostly static shadow atlas.
// Evaluate their umbra and widening penumbra against the actual receiver
// position in the surface pass. Each vec4 holds an origin and azimuth.
export const propLighting = `
uniform vec4 objects[4];
uniform bool anyObjects;
void propShadows(vec3 p, vec3 n, bool indoor){
 if(!anyObjects||n.y<.12||p.y>7.4)return;
 float indirect=1.,visibility=1.;
 for(int i=0;i<4;i++){
  vec4 prop=objects[i];
  vec3 v=p-prop.xyz;
  if(v.y>.016||v.y< -1.55||dot(v.xz,v.xz)>2.56)continue;
  bool logPiece=i==0;
  float w=logPiece?.058:(i==1?.115:(i==2?.053:.087));
  float tall=logPiece?.103:(i==1?.215:(i==2?.113:.334));
  vec2 axis=vec2(cos(prop.w),-sin(prop.w));
  vec2 q=v.xz;
  if(logPiece)q-=axis*clamp(dot(q,axis),-.131,.131);
  float gap=max(-v.y,0.);
  float d=length(q);
  // Occlusion on contact, quickly widening and fading as the prop lifts.
  float base=w+.44*gap;
  float occlusion=(1.-smoothstep(.6,1.87,d/base))*w/base;
  indirect*=1.-.77*occlusion*occlusion;
  vec3 source=vec3(5.825,3.25,.017);
  if(p.z>85.)source=vec3(-26.377,5.75,92.12);
  else if(p.z< -3.5)source=vec3(-1.002,2.706,-5.745);
  else if(p.x<4.)source=vec3(2.54,3.17,-.31);
  if(indoor&&doorLight.w>.0&&length(p.xz-vec2(5.84,.15))<.84&&abs(p.y-1.417)<.047)
   source=vec3(5.84,1.69,.15);
  vec3 lightRay=indoor?source-p:sunAxis*9.;
  if(lightRay.y<=gap+.018)continue;
  vec2 slope=lightRay.xz/max(.04,lightRay.y);
  vec2 start=q+slope*gap;
  vec2 lengthOnGround=slope*min(lightRay.y-gap,tall);
  float part=clamp(-dot(start,lengthOnGround)/max(.00001,dot(lengthOnGround,lengthOnGround)),0.,1.);
  float miss=length(start+lengthOnGround*part);
  float width=.006+(indoor?.22:.12)*(gap+tall*part);
  float shade=1.-smoothstep(max(.0,w-width),w+width,miss);
  visibility*=1.-.69*shade*w/(width+w);
 }
 lightSum.indirectDiffuse*=indirect;
 lightSum.indirectSpecular*=.48+.52*indirect;
 lightSum.directDiffuse*=visibility;
 lightSum.directSpecular*=visibility;
}
`

export function propLights(scene: Scene) {
  const objects = { value: new Float32Array(16) },
    anyObjects = { value: false }
  Object.assign(scene.lighting.uniforms, { objects, anyObjects })
  return (stay: Stay) => {
    anyObjects.value = false
    for (let i = 0; i < slots.length; i++) {
      const item = stay.placed[slots[i]]
      if (!item) {
        objects.value[4 * i + 1] = -100
        continue
      }
      anyObjects.value = true
      objects.value.set(item.pos, 4 * i)
      objects.value[4 * i + 3] = item.yaw
    }
  }
}
