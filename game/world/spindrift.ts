import { Geometry, Float32BufferAttribute, Points, Scene, ShaderMaterial, Vector3 } from '../engine/index.ts'
import { inHome, snow, shore, onPier } from '../grounds.ts'
import type { Weather } from '../weather.ts'
import { sequence } from './kit.ts'

// Most blown snow travels in short hops. Each small plume follows a three
// point section of the terrain, with its own phase, height and grain size.
export function spindrift(scene: Scene) {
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
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(dust, 3))
  g.setAttribute('track', new Float32BufferAttribute(path, 3))
  g.setAttribute('shape', new Float32BufferAttribute(shape, 3))
  const flow = { value: new Vector3() }
  const m = new ShaderMaterial({
    uniforms: { flow },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    layout(location=11) in vec3 track;layout(location=10) in vec3 shape;
    uniform vec3 flow;
    out vec2 opacity;
    void main(){
      float t=fract(flow.x*.56+shape.x);
      vec3 p=position;
      p.x+=track.z*(t-.5);
      float lift=sin(t*3.14159);
      p.y=mix(track.x,track.y,t)+(position.y-.5*(track.x+track.y))*lift;
      p.y+=.024+(.054+shape.y*.19*flow.y)*lift;
      p.z+=.11*sin(5.*t+shape.y*12.);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      bool puff=shape.z<0.;
      gl_PointSize=puff?clamp(935./-view.z,1.,198.):clamp((4.+shape.z*9.)/-view.z,1.,4.);
      opacity=vec2(flow.z*lift*(puff?.135:.385)*smoothstep(.4,1.54,-view.z)*(1.-smoothstep(8.,16.,-view.z)),puff?2.91:1.);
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
  return (w: Weather) => {
    const strength = Math.min(1.35, Math.max(0, w.wind - 0.62) * w.density)
    flow.value.set(w.travel, w.wind, strength)
    powder.visible = strength > 0.018
  }
}
