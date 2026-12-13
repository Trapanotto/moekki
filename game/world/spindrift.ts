import { Geometry, Float32BufferAttribute, Points, Scene, ShaderMaterial, Vector4 } from '../engine/index.ts'
import type { SnowCover } from './snowprint.ts'
import { homes, inHome, snow, shore, onPier } from '../grounds.ts'
import type { Weather } from '../weather.ts'
import { sequence } from './kit.ts'

// Most blown snow travels in short hops. Each small plume follows a three
// point section of the terrain, with its own phase, height and grain size.
export function spindrift(scene: Scene, spruces: number[][] = []) {
  const random = sequence(18345)
  const dust: number[] = [],
    path: number[] = [],
    shape: number[] = []
  for (let i = 0; i < 252; i++) {
    const x = random() * 32 - 16,
      z = random() * 24 - 9
    if (
      z < shore(x) + 1.25 ||
      onPier(x, z) ||
      inHome(x, z, 'cabin', 2.55) ||
      inHome(x, z, 'sauna', 2.42) ||
      Math.hypot(x + 2.7, z - 1.2) < 1.75
    )
      continue
    const l = 1.46 + random() * 1.12,
      phase = random()
    const at = (u: number) => snow(x + l * u, z)
    for (let j = 0; j < 45; j++) {
      dust.push(x, at(0), z + (random() - 0.5) * 0.88)
      path.push(at(-0.5), at(0.5), l)
      shape.push(phase + 0.16 * random(), random() ** 2, j === 0 ? -1 : random())
    }
  }
  // Negative lengths describe powder shedding from a branch or eave.
  // The same integrated wind clock drives both lift and lateral drift.
  function shed(x: number, z: number, height: number) {
    const epoch = random(),
      length = 1.1 + random() * 1.3
    for (let j = 0; j < 58; j++) {
      dust.push(x + random() * 0.09, height - random() * 0.06, z + (random() - 0.5) * 0.49)
      path.push(snow(x + length, z), random() * 2 - 1, -length)
      shape.push(epoch + random() * 0.013, random(), j % 13 ? random() : -1)
    }
  }
  for (const [x, z, h] of spruces) shed(x, z, h)
  for (const { x, z, h, w, d, floor } of Object.values(homes)) {
    for (const offset of [-0.42, -0.13, 0.21, 0.55]) shed(x + w / 2 + 0.61, z + offset * d, h + floor - 0.08)
  }
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(dust, 3))
  g.setAttribute('track', new Float32BufferAttribute(path, 3))
  g.setAttribute('shape', new Float32BufferAttribute(shape, 3))
  const flow = { value: new Vector4() }
  const m = new ShaderMaterial({
    uniforms: { flow },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    layout(location=11) in vec3 track;layout(location=10) in vec3 shape;
    uniform vec4 flow;
    out vec2 opacity;
    void main(){
      float t=fract(flow.x*(.42+.14*shape.y)+shape.x);
      vec3 p=position;
      p.x+=track.z*(t-.5);
      float lift=sin(t*3.14159);
      p.y=mix(track.x,track.y,t)+(position.y-.5*(track.x+track.y))*lift;
      p.y+=.024+(.054+shape.y*.19*flow.y)*lift;
      p.z+=.11*sin(5.*t+shape.y*12.)+lift*.19*sin(.97*flow.x+position.z*.48);
      bool falling=track.z<0.;
      if(falling){
        t=fract(flow.x*.029+shape.x)*7.2;
        if(t>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;opacity=vec2(0.);return;}
        p=position;
        p.x-=track.z*t*(.69+.46*shape.y);
        p.z+=track.y*t*.52+sin(shape.y*11.+t*8.)*.084;
        p.y=mix(position.y,track.x+.055,t*t*(.82+.18*shape.y));
        lift=sin(t*3.14159)*smoothstep(.79,1.63,flow.y)*flow.w;
      }
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      bool puff=shape.z<0.;
      gl_PointSize=puff?clamp(935./-view.z,1.,198.):clamp((4.+shape.z*9.)/-view.z,1.,4.);
      opacity=vec2(flow.z*lift*(puff?.135:.385)*smoothstep(.4,1.54,-view.z)*(1.-smoothstep(8.,16.,-view.z)),puff?2.91:1.);
      if(falling&&puff){gl_PointSize*=.54+.32*t;opacity.y=1.22;}
    }`,
    fragmentShader: `
    in vec2 opacity;
    void main(){
      vec2 d=gl_PointCoord-.5;
      d.y*=opacity.y;
      float a=1.-smoothstep(.0,.5,length(d));
      pixel=vec4(.72,.835,1.,a*opacity.x);
      /*display*/
    }`,
  })
  const powder = new Points(g, m)
  powder.layers.set(1)
  scene.add(powder)
  return (w: Weather, cover: SnowCover) => {
    const strength = Math.min(1.35, Math.max(0, w.wind - 0.62) * (0.7 * w.density + 0.84 * cover.loose))
    flow.value.set(w.travel, w.wind, strength, Math.min(1.42, cover.load * 2.3))
    powder.visible = strength > 0.018
  }
}
