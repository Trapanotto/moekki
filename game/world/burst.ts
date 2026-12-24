import { Float32BufferAttribute, Geometry, Points, ShaderMaterial, type Scene } from '../engine/index.ts'
import { sequence, tau } from './kit.ts'

export type Burst = 'chips' | 'crown' | 'powder' | 'splash' | 'drip' | 'trickle'
const room = 1400

// One ring of particles for every short event: wood chips, snow that lets
// go of a crown, the cloud under a falling trunk and water thrown up by a
// swimmer. The path of a grain is closed-form, so only a new event uploads.
export function bursts(scene: Scene) {
  const g = new Geometry()
  for (const key of ['position', 'track', 'shape', 'color'])
    g.setAttribute(key, new Float32BufferAttribute(new Float32Array(room * 3), 3))
  const { position, track, shape, color } = g.attributes
  const now = { value: 0 }
  const m = new ShaderMaterial({
    uniforms: { now },
    transparent: true,
    reactive: 1,
    depthWrite: false,
    vertexShader: `
    layout(location=11) in vec3 track;layout(location=10) in vec3 shape;
    uniform float now;
    out vec4 tone;
    out float soft;
    void main(){
      float t=now-shape.x,u=t/max(.01,shape.y);
      if(u<0.||u>=1.||shape.y<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;tone=vec4(0.);soft=1.;return;}
      float drag=color.z;
      vec3 p=position+track*(1.-exp(-drag*t))/drag;
      // Light powder soon reaches a constant sinking speed.
      p.y-=color.y*(t/drag-(1.-exp(-drag*t))/(drag*drag));
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      int kind=int(color.x+.5);
      soft=kind==1?1.:0.;
      float size=shape.z*(kind==1?.55+1.3*sqrt(u):1.);
      gl_PointSize=clamp(size*880./max(.05,-view.z),1.,kind==1?300.:kind==0?20.:kind==3?13.:9.);
      float fade=smoothstep(.12,.7,-view.z);
      tone=kind==0?vec4(.44,.29,.15,1.-smoothstep(.8,1.,u)):
        kind==1?vec4(.72,.835,1.,.2*(1.-u)*(1.-u)*smoothstep(0.,.06,u)):
        kind==2?vec4(.75,.86,1.,.8*(1.-smoothstep(.6,1.,u))):
        vec4(.5,.63,.76,.62*(1.-smoothstep(.7,1.,u)));
      tone.a*=fade;
    }`,
    fragmentShader: `
    in vec4 tone;
    in float soft;
    void main(){
      float d=length(gl_PointCoord-.5);
      float a=soft>.5?pow(1.-smoothstep(0.,.5,d),1.4):1.-smoothstep(.12,.5,d);
      pixel=vec4(tone.rgb,tone.a*a);
      /*display*/
    }`,
  })
  const points = new Points(g, m)
  points.layers.set(1)
  points.frustumCulled = false
  points.visible = false
  scene.add(points)
  const rand = sequence(5519)
  let head = 0,
    tail = -1
  function grain(
    kind: 0 | 1 | 2 | 3,
    at: [number, number, number],
    v: [number, number, number],
    life: number,
    size: number,
    gravity: number,
    drag: number,
    delay = 0,
  ) {
    position.setXYZ(head, ...at)
    track.setXYZ(head, ...v)
    shape.setXYZ(head, now.value + delay, life, size)
    color.setXYZ(head, kind, gravity, drag)
    head = (head + 1) % room
    tail = Math.max(tail, now.value + delay + life)
  }
  const spread = (k: number) => (rand() - 0.5) * 2 * k
  return {
    // Yaw points along (-sin, -cos), like every other heading in the game.
    emit(kind: Burst, x: number, y: number, z: number, power = 1, yaw = 0) {
      const fx = -Math.sin(yaw),
        fz = -Math.cos(yaw)
      if (kind === 'chips')
        for (let i = 0; i < 16; i++) {
          const out = 0.8 + 2.3 * rand(),
            side = spread(1.5)
          grain(
            0,
            [x, y + spread(0.04), z],
            [-fx * out + fz * side, 1 + 2.1 * rand(), -fz * out - fx * side],
            0.75 + 0.3 * rand(),
            0.011 + 0.018 * rand(),
            9.8,
            0.6,
          )
        }
      else if (kind === 'crown')
        for (let i = 0; i < 34 * power; i++) {
          const a = tau * rand(),
            r = 1.25 * Math.sqrt(rand())
          const puff = i % 4 === 0
          grain(
            puff ? 1 : 2,
            [x + r * Math.sin(a), y + spread(1.5), z + r * Math.cos(a)],
            [spread(0.35), -0.3 - rand(), spread(0.35)],
            1.6 + rand(),
            puff ? 0.42 + 0.4 * rand() : 0.009 + 0.016 * rand(),
            puff ? 2.4 : 7,
            puff ? 2 : 1.6,
            0.3 * rand(),
          )
        }
      else if (kind === 'powder')
        for (let i = 0; i < 36 * power; i++) {
          const a = tau * rand(),
            v = (0.7 + 2.3 * rand()) * (0.6 + 0.4 * power)
          const puff = i % 3 === 0
          grain(
            puff ? 1 : 2,
            [x + spread(0.25), y + 0.06, z + spread(0.25)],
            [v * Math.sin(a), (0.5 + 2.1 * rand()) * Math.min(1.5, power), v * Math.cos(a)],
            puff ? 1 + 0.9 * rand() : 0.7 + 0.5 * rand(),
            puff ? 0.3 + 0.42 * rand() * power : 0.008 + 0.016 * rand(),
            puff ? 1.8 : 9,
            puff ? 2.7 : 0.9,
          )
        }
      else if (kind === 'trickle')
        // Lake water runs off arms and hair. Each drop ends on the ground.
        for (let i = 0; i < 9 * power; i++) {
          const a = tau * rand(),
            r = 0.2 + 0.24 * rand(),
            h = 0.5 + 0.75 * rand()
          grain(3, [x + r * Math.sin(a), y + h, z + r * Math.cos(a)], [0, 0, 0], Math.sqrt((2 * h) / 9.8), 0.006 + 0.008 * rand(), 9.8, 0.1, 0.24 * rand())
        }
      else
        for (let i = 0; i < (kind === 'splash' ? 110 : 12) * power; i++) {
          const a = tau * rand(),
            v = (kind === 'splash' ? 0.5 + 2.1 * rand() : 0.4 + 0.5 * rand()) * power
          grain(
            3,
            [x + 0.35 * Math.sin(a), 0.02, z + 0.35 * Math.cos(a)],
            [v * Math.sin(a), (kind === 'splash' ? 1.3 + 3.6 * rand() : 0.7 + 0.8 * rand()) * power, v * Math.cos(a)],
            0.95,
            0.008 + 0.017 * rand(),
            9.8,
            0.35,
          )
          // The crown of white water around the body.
          if (kind === 'splash' && i % 4 === 0)
            grain(
              1,
              [x + 0.5 * Math.sin(a), 0.05, z + 0.5 * Math.cos(a)],
              [v * 0.6 * Math.sin(a), (1.2 + 2.4 * rand()) * power, v * 0.6 * Math.cos(a)],
              0.7 + 0.4 * rand(),
              0.28 + 0.35 * rand(),
              7,
              1.6,
            )
        }
      for (const a of [position, track, shape, color]) a.needsUpdate = true
    },
    update(t: number) {
      if (t < now.value - 1) tail = -1
      now.value = t
      points.visible = t < tail
    },
  }
}
