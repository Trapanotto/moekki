import {
  AdditiveBlending,
  BufferAttribute,
  Geometry,
  Matrix4,
  Points,
  ShaderMaterial,
  type Scene,
} from '../engine/index.ts'
import { celestial, figures, others, skyTurn, type Star } from '../stars.ts'

// Rotation shared by the named stars and the faint field behind them.
export const skyWheel = { value: new Matrix4() }
export function starlight(scene: Scene) {
  const pos: number[] = [],
    tint: number[] = [],
    kind: number[] = []
  const put = (v: number[], rgb: number[], magnitude: number, group: number) => {
    pos.push(...v)
    tint.push(...rgb)
    kind.push(magnitude, group)
  }
  const colour = (w: number) => [0.66 + 0.5 * w, 0.82 + 0.06 * w, 1.12 - 0.55 * w]
  const star = (s: Star, group: number) => put(celestial(s), colour(s[3]), s[2], group)
  figures.forEach((f, i) => {
    for (const s of f.stars) if (s[2] < 8) star(s, i)
    // Threads of fine dots that only show while somebody looks up.
    for (const pair of f.joins.split(' ')) {
      const a = celestial(f.stars[+pair[0]]),
        b = celestial(f.stars[+pair[1]])
      const angle = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
      const n = Math.floor(angle / 0.0062)
      for (let k = 2; k < n - 1; k++) {
        const v = a.map((u, j) => u + ((b[j] - u) * k) / n)
        const long = Math.hypot(...v)
        put(v.map((u) => u / long), [0.6, 0.8, 1], -9, i)
      }
    }
  })
  for (const s of others) star(s, -1)
  const geo = new Geometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3))
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(kind), 2))
  const night = { value: 0 },
    shown = { value: -1 },
    thread = { value: 0 },
    clock = { value: 0 }
  const field = new Points(
    geo,
    new ShaderMaterial({
      uniforms: { turn: skyWheel, night, shown, thread, time: clock },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `uniform mat4 turn;uniform float night,shown,thread,time;
      out vec4 glow;
      void main(){
        vec3 d=(turn*vec4(position,0.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d*279.,1.);
        float air=smoothstep(.05,.34,d.y);
        bool dot=uv.x<-5.;
        float mine=abs(uv.y-shown)<.5?thread:0.;
        float flux=pow(10.,-.4*uv.x);
        // Low stars flicker in the long path through the cold air.
        float twinkle=1.+.24*(1.-smoothstep(.1,.9,d.y))*sin(time*(5.+fract(uv.x*7.31)*4.)+position.x*91.);
        gl_PointSize=dot?2.4:3.2+3.4*sqrt(flux)+1.2*mine;
        float power=dot?.2*mine:(.62+1.75*sqrt(flux))*twinkle*(1.+.7*mine);
        glow=vec4(color,power*air*night);
        if(glow.a<.002)gl_Position=vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `in vec4 glow;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float a=exp(-r*r*4.6)*(1.-smoothstep(.8,1.,r));
        pixel=vec4(glow.rgb,glow.a*a);
        /*display*/
      }`,
    }),
  )
  field.frustumCulled = false
  field.renderOrder = 6.5
  scene.add(field)
  return (t: number, hour: number, blue: number, cover: number, watched: number, dt: number) => {
    const [x, y, z] = skyTurn(hour)
    skyWheel.value.elements.set([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1])
    const clear = Math.max(0, 1 - Math.max(0, cover - 0.12) / 0.5)
    night.value = (1 - Math.min(1, blue * 1.6)) ** 2 * clear * clear
    field.visible = night.value > 0.004
    clock.value = t
    if (watched >= 0 && thread.value < 0.02) shown.value = watched
    const goal = watched >= 0 && watched === shown.value ? 1 : 0
    thread.value += (goal - thread.value) * (1 - Math.exp(-(goal ? 1.6 : 2.6) * dt))
  }
}
