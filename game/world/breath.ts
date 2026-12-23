import {
  Float32BufferAttribute,
  Geometry,
  Mesh,
  Scene,
  ShaderMaterial,
  PerspectiveCamera,
  Vector3,
} from '../engine/index.ts'
import { clamp } from '../grounds.ts'
import { smooth } from '../gesture.ts'
import type { View } from './scene.ts'

// Pack a whole exhalation into one transparent draw. Each puff leaves the
// mouth with the walker's velocity and gradually takes on the ambient wind.
export function breath(scene: Scene, camera: PerspectiveCamera) {
  const n = 8,
    geometry = new Geometry()
  const pos = new Float32BufferAttribute(new Float32Array(n * 12), 3)
  const shape = new Float32BufferAttribute(new Float32Array(n * 12), 3)
  const coords: number[] = [],
    tri: number[] = []
  const puffs = Array.from({ length: n }, (_, i) => {
    const a = 4 * i
    tri.push(a, a + 1, a + 2, a, a + 2, a + 3)
    coords.push(-1, -1, 1, -1, 1, 1, -1, 1)
    return { origin: new Vector3(), v: new Vector3(), time: 2 }
  })
  geometry.setAttribute('position', pos)
  geometry.setAttribute('normal', shape)
  geometry.setAttribute('uv', new Float32BufferAttribute(coords, 2))
  geometry.setIndex(tri)
  const warmth = { value: 0 }
  const fog = new Mesh(
    geometry,
    new ShaderMaterial({
      transparent: true,
      reactive: 1,
      depthWrite: false,
      uniforms: { warmth },
      vertexShader: `
      out vec2 st;
      out vec2 flow;
      void main(){
        vec4 eye=viewMatrix*vec4(position,1.);
        eye.xy+=uv*vec2(1.23,.93)*normal.x;
        gl_Position=projectionMatrix*eye;
        st=uv;
        flow=normal.yz;
      }`,
      fragmentShader: `
      in vec2 st;
      in vec2 flow;
      uniform float warmth;
      float hash(vec2 p){
        vec3 h=fract(p.xyx*vec3(.137,.257,.181));
        h+=dot(h,h.zxy+37.46);
        return fract((h.x+h.y)*h.z);
      }
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float d=dot(st,st);
        if(d>1.||flow.x<=0.)discard;
        vec2 p=st*2.44+vec2(flow.y,-.47*flow.y);
        float body=cloud(p)+.48*cloud(2.69*p+.44*flow.y)+.23*cloud(6.43*p);
        float density=smoothstep(.15,1.42,body)*pow(1.-d,2.)*flow.x;
        pixel=vec4(mix(vec3(.47,.63,.80),vec3(.98,.59,.24),warmth),density);
        /*display*/
      }`,
    }),
  )
  fog.layers.set(1)
  fog.frustumCulled = false
  fog.renderOrder = 9
  scene.add(fog)
  const last = new Vector3(),
    velocity = new Vector3()
  let phase = 0.74,
    next = n,
    effort = 0,
    valid = false
  return (view: View | undefined, dt: number, wind: number, hidden: boolean, lamp: boolean) => {
    fog.visible = false
    if (!view || hidden || view.mode === 'dip') {
      for (const p of puffs) p.time = 2
      valid = false
      return
    }
    const eye = camera.position
    if (valid && dt > 0) {
      velocity
        .copy(eye)
        .sub(last)
        .multiplyScalar(1 / dt)
      if (velocity.length() > 5) velocity.set(0, 0, 0)
    } else velocity.set(0, 0, 0)
    last.copy(eye)
    valid = true
    effort += (clamp(view.speed / 4.52, 0, 1) - effort) * (1 - Math.exp(-dt * 0.83))
    phase += dt * (0.233 + 0.17 * effort)
    if (phase >= 1) {
      phase -= 1
      next = 0
    }
    warmth.value = lamp ? 0.61 : 0
    while (next < n && phase >= next * 0.025) {
      const p = puffs[next++]
      p.origin.set(0, -0.113, -0.12).applyQuaternion(camera.quaternion).add(eye)
      p.v
        .set(
          -0.048 + 0.028 * Math.cos(next * 2.1),
          -0.184 - 0.05 * Math.sin(next * 2.3),
          -0.82 - 0.17 * effort,
        )
        .applyQuaternion(camera.quaternion)
        .add(velocity)
      p.time = 0
    }
    for (let j = 0; j < n; j++) {
      const p = puffs[j]
      p.time += dt
      const a = p.time
      const drag = 1 - Math.exp(-dt * 2.4)
      p.v.x += (wind * 0.25 - p.v.x) * drag
      p.v.z *= 1 - drag
      p.v.y += (0.205 - p.v.y) * drag
      if (a <= 1.32) {
        p.origin.x += p.v.x * dt
        p.origin.y += p.v.y * dt
        p.origin.z += p.v.z * dt
      }
      const alpha = smooth(0.03, 0.23, a) * (1 - smooth(0.24, 1.32, a)) * (0.039 + 0.019 * effort)
      if (alpha > 0) fog.visible = true
      for (let k = j * 4; k < j * 4 + 4; k++) {
        pos.setXYZ(k, p.origin.x, p.origin.y, p.origin.z)
        shape.setXYZ(k, 0.037 + Math.min(1.32, a) * 0.214, alpha, j * 2.64 + a * 0.68)
      }
    }
    pos.needsUpdate = shape.needsUpdate = true
  }
}
