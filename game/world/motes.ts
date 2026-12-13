import {
  AdditiveBlending,
  Float32BufferAttribute,
  Geometry,
  Points,
  Scene,
  ShaderMaterial,
} from '../engine/index.ts'
import { homes } from '../grounds.ts'
import { sequence } from './kit.ts'
import { panes } from './lighting.ts'

// Minute suspended particles become visible only as they drift into light.
// Keep their positions in room space. Camera movement gives true parallax,
// and depth testing hides them behind the stove, shelves and window frames.
export function motes(scene: Scene) {
  const rng = sequence(40285)
  const tick = { value: 0 }
  const clouds = [homes.cabin, homes.sauna].map((home) => {
    const sauna = home === homes.sauna
    const xyz: number[] = []
    for (let i = 0; i < (sauna ? 620 : 1260); i++) {
      xyz.push(
        (rng() - 0.5) * (home.w - 0.78),
        0.3 + rng() * (home.h - 0.62),
        (rng() - 0.5) * (home.d - 0.72),
      )
    }
    const g = new Geometry()
    g.setAttribute('position', new Float32BufferAttribute(xyz, 3))
    const dust = new Points(
      g,
      new ShaderMaterial({
        uniforms: { tick, bath: { value: sauna } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        vertexShader:
          panes +
          `
        uniform float tick,screenHeight;
        uniform bool bath;
        uniform vec3 sunAxis,sunTint;
        out vec4 tint;
        void main(){
          float seed=fract(float(gl_VertexID)*.618034);
          float phase=seed*64.+tick*(.13+seed*.37);
          vec3 p=position+vec3(.134*sin(phase),.185*cos(phase*1.28),.091*cos(phase*.79));
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          float d=-eye.z;
          float mask=moonMask(p,sunAxis,bath);
          vec3 fall=(bath?vec3(.98,1.98,.27):vec3(-.22,2.28,.24))-p;
          float lit=exp(-2.4*dot(fall.xz,fall.xz)-.64*abs(fall.y));
          float beam=porchRay(p,bath).mask;
          if(!bath)beam+=westWindow(p)*.31;
          vec3 color=sunTint*mask*.246+vec3(1.,.613,.249)*(lit*.89+beam*.62);
          float intensity=(.11+.73*seed*seed)*(.76+.24*sin(phase*2.8));
          float size=.005*screenHeight*(.43+.47*seed)/max(.45,d);
          gl_PointSize=clamp(size+.94,1.,6.);
          tint=vec4(color,intensity*smoothstep(.3,.87,d)*(1.-smoothstep(4.2,8.1,d)));
        }`,
        fragmentShader: `
        in vec4 tint;
        void main(){
          vec2 p=gl_PointCoord-.5;
          pixel=vec4(tint.rgb,tint.a*exp(-18.*dot(p,p)));
          /*display*/
        }`,
      }),
    )
    dust.position.set(home.x, home.floor, home.z)
    dust.layers.set(1)
    scene.add(dust)
    return dust
  })
  return (time: number, x: number, z: number, enabled: boolean) => {
    tick.value = time
    for (const cloud of clouds)
      cloud.visible = enabled && Math.hypot(x - cloud.position.x, z - cloud.position.z) < 9
  }
}
