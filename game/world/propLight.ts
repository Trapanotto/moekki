import type { Scene, Node3D } from '../engine/index.ts'
import type { Stay } from '../life.ts'
import { slots, type Slot } from '../evening.ts'

// Moving props are too small for the large, mostly static shadow atlas.
// Evaluate their umbra and widening penumbra against the actual receiver
// position in the surface pass. Each vec4 holds an origin and azimuth.
export const propLighting = `
uniform vec4 objects[4];
uniform bool anyObjects;
void propShadows(vec3 p, vec3 n,vec3 eye, bool indoor){
 if(!anyObjects||p.y>7.4)return;
 vec3 lamp=objects[3].xyz+vec3(0.,.14,0.)-p;
 float lampDistance=dot(lamp,lamp);
 bool nearby=lampDistance<2.89;
 if(n.y<.12&&!nearby)return;
 vec3 source=vec3(5.825,3.25,.017);
 if(p.z>85.)source=vec3(-26.377,5.75,92.12);
 else if(p.z< -3.5)source=vec3(-1.002,2.706,-5.745);
 else if(p.x<4.)source=vec3(2.54,3.17,-.31);
 vec2 wax=p.xz-vec2(5.84,.15);
 if(indoor&&doorLight.w>.0&&dot(wax,wax)<.7056&&abs(p.y-1.417)<.047)
   source=vec3(5.84,1.69,.15);
 vec3 mainRay=indoor?source-p:sunAxis*9.;
 float weight=1.-smoothstep(.19,2.89,lampDistance);
 if(nearby&&surfaceRoughness<.68&&dot(n,lamp)>.0){
   float grazing=1.-clamp(dot(n,eye),0.,1.);
   float fresnel=.091+metalness*.48+.42*grazing*grazing*grazing*grazing;
   lightSum.indirectSpecular+=lampReturn(lamp,reflect(-eye,n),surfaceRoughness,fresnel,.056)*weight;
 }
 float indirect=1.,visibility=1.;
 for(int i=0;i<4;i++){
  vec4 prop=objects[i];
  vec3 v=p-prop.xyz;
  if(v.y< -1.55||dot(v.xz,v.xz)>2.56)continue;
  bool logPiece=i==0;
  float w=logPiece?.058:(i==1?.115:(i==2?.053:.087));
  float tall=logPiece?.103:(i==1?.215:(i==2?.113:.334));
  bool backlit=nearby&&i!=3;
  // On a wall the old vertical projection cannot catch the umbra of
  // the coffee cup. Project the lamp segment onto the object's body.
  // The knotted rug sits up to 24 mm above the collision floor.
  if(v.y>.027||n.y<.12){
    if(!backlit||dot(n,lamp)<.0)continue;
    vec3 toCentre=vec3(0.,tall*.5,0.)-v;
    float t=dot(toCentre,lamp)/max(.001,lampDistance);
    if(t<=.06||t>=.94)continue;
    vec3 miss=toCentre-t*lamp;
    miss.y*=w/max(w,tall*.51);
    float blur=.02+.15*t;
    visibility*=1.-.65*weight*(1.-smoothstep(max(0.,w-blur),w+blur,length(miss)));
    continue;
  }
  vec2 q=v.xz;
  if(logPiece){
    vec2 axis=vec2(cos(prop.w),-sin(prop.w));
    q-=axis*clamp(dot(q,axis),-.131,.131);
  }
  float gap=max(-v.y,0.);
  float d=length(q);
  // Occlusion on contact, quickly widening and fading as the prop lifts.
  float base=w+.44*gap;
  float occlusion=(1.-smoothstep(.6,1.87,d/base))*w/base;
  indirect*=1.-.77*occlusion*occlusion;
  vec3 lightRay=backlit?mix(mainRay,lamp,weight):mainRay;
  if(lightRay.y<=gap+.018)continue;
  vec2 slope=lightRay.xz/max(.04,lightRay.y);
  vec2 start=q+slope*gap;
  vec2 lengthOnGround=slope*min(lightRay.y-gap,tall);
  float part=clamp(-dot(start,lengthOnGround)/max(.00001,dot(lengthOnGround,lengthOnGround)),0.,1.);
  float miss=length(start+lengthOnGround*part);
  float width=.006+(backlit?.128:(indoor?.22:.12))*(gap+tall*part);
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
  return (stay: Stay, rendered?: Partial<Record<Slot, Node3D>> | void) => {
    anyObjects.value = false
    for (let i = 0; i < slots.length; i++) {
      const key = slots[i],
        item = stay.placed[key]
      if (!item) {
        objects.value[4 * i + 1] = -100
        continue
      }
      anyObjects.value = true
      const model = rendered?.[key]
      if (model) {
        const { x, y, z } = model.position
        objects.value[4 * i] = x
        objects.value[4 * i + 1] = y - (key === 'wood' ? 0.057 : key === 'coffee' ? 0.055 : 0) * model.scale.y
        objects.value[4 * i + 2] = z
      } else objects.value.set(item.pos, 4 * i)
      objects.value[4 * i + 3] = model?.rotation.y ?? item.yaw
    }
  }
}
