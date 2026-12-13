import type { Scene, Node3D } from '../engine/index.ts'
import { Vector3 } from '../engine/index.ts'
import type { Stay } from '../life.ts'
import { slots, type Slot } from '../evening.ts'

// Moving props are too small for the large, mostly static shadow atlas.
// Evaluate their umbra and widening penumbra against the actual receiver
// position in the surface pass. Each caster also carries its rotated
// longitudinal axis and scale, sampled at the displayed physics pose.
export const propLighting = `
uniform vec4 objects[4],bodyAxes[4];
uniform bool anyObjects;
void propShadows(vec3 p, vec3 n,vec3 eye, bool indoor){
 if(!anyObjects||p.y>7.4)return;
 vec3 lamp=objects[3].xyz+.14*bodyAxes[3].xyz*bodyAxes[3].w-p;
 float lampDistance=dot(lamp,lamp);
 bool nearby=lampDistance<2.89;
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
  if(prop.y< -30.)continue;
  vec3 v=p-prop.xyz;
  if(v.y< -1.55||dot(v.xz,v.xz)>2.56)continue;
  vec3 axis=bodyAxes[i].xyz;
  float scale=bodyAxes[i].w;
  float radius=scale*(i==0?.056:(i==1?.108:(i==2?.053:.089)));
  float extent=scale*(i==0?.139:(i==1?.037:(i==2?.017:.078)));
  // Cup and wood pivot about their centres. The pail and the lantern
  // pivot about their feet. Rotate the centres before casting shadows.
  vec3 centre=i==0||i==2?vec3(0.,scale*(i==0?.057:.055),0.):
    axis*scale*(i==1?.096:.14);
  vec3 offset=centre-v;
  float face=dot(offset,n);
  if(face<.013*scale)continue;
  // The nearest end of a tilted log can stay in contact on its own.
  vec3 nearest=offset-axis*clamp(dot(offset,axis),-extent,extent);
  float gap=max(0.,dot(nearest,n)-radius);
  float span=radius+.36*gap;
  float distanceToFoot=length(nearest-n*dot(nearest,n));
  float occlusion=(1.-smoothstep(.57,1.92,distanceToFoot/span))*radius/(span+gap);
  indirect*=1.-.76*occlusion*occlusion;
  bool backlit=nearby&&i!=3;
  vec3 ray=backlit?mix(mainRay,lamp,weight):mainRay;
  if(dot(ray,n)<.013)continue;
  // Project the finite body onto the plane perpendicular to the light
  // ray. This also resolves side-on shadows cast on vertical boards.
  float inv=1./max(.0001,dot(ray,ray));
  vec3 silhouette=axis-ray*(dot(axis,ray)*inv);
  float t=clamp(-dot(offset,silhouette)/max(.0001,dot(silhouette,silhouette)),-extent,extent);
  vec3 blocker=offset+t*axis;
  float fraction=dot(blocker,ray)*inv;
  if(fraction<=0.||fraction>=.98)continue;
  float miss=length(blocker-ray*fraction);
  float blur=.005+(backlit?.142:(indoor?.21:.093))*length(blocker);
  float shade=1.-smoothstep(max(.0,radius-blur),radius+blur,miss);
  visibility*=1.-.78*shade*radius/(blur+radius);
 }
 lightSum.indirectDiffuse*=indirect;
 lightSum.indirectSpecular*=.48+.52*indirect;
 lightSum.directDiffuse*=visibility;
 lightSum.directSpecular*=visibility;
}
`

export function propLights(scene: Scene) {
  const objects = { value: new Float32Array(16) },
    bodyAxes = { value: new Float32Array(16) },
    anyObjects = { value: false }
  const axis = new Vector3()
  Object.assign(scene.lighting.uniforms, { objects, bodyAxes, anyObjects })
  return (stay: Stay, rendered?: Partial<Record<Slot, Node3D>> | void) => {
    anyObjects.value = false
    for (let i = 0; i < slots.length; i++) {
      const key = slots[i],
        item = stay.placed[key]
      if (!item) {
        objects.value[4 * i + 1] = -100
        bodyAxes.value[4 * i + 3] = 0
        continue
      }
      anyObjects.value = true
      const model = rendered?.[key]
      // Read the interpolated quaternion, including the view-rig handoff.
      // A slot can be rendered before its first physics integration.
      if (key === 'wood') axis.set(1, 0, 0)
      else axis.set(0, 1, 0)
      if (model) axis.applyQuaternion(model.quaternion)
      else if (key === 'wood') axis.set(Math.cos(item.yaw), 0, -Math.sin(item.yaw))
      bodyAxes.value[4 * i] = axis.x
      bodyAxes.value[4 * i + 1] = axis.y
      bodyAxes.value[4 * i + 2] = axis.z
      bodyAxes.value[4 * i + 3] = model?.scale.y ?? 1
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
