import { BackSide, type Texture, UnlitMaterial } from '../engine/index.ts'
import { painted, sequence } from './kit.ts'

// Ice grows from the frame along a curved spine with short secondary branches.
// Share the pattern between the panes. Keep the centre clear for the lake view.
let crystals: Texture | undefined
function rime() {
  const rand = sequence(9272)
  return painted(768, 768, (c) => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, 768, 768)
    c.globalCompositeOperation = 'lighter'
    const needles = (x: number, y: number, angle: number, span: number, order: number) => {
      const run = order === 2 ? 14 : order === 1 ? 6 : 3
      const curve = (rand() - 0.5) * 1.14
      c.lineWidth = order * 0.51 + 0.53
      c.strokeStyle = order === 2 ? '#616161' : order === 1 ? '#474747' : '#252525'
      c.beginPath()
      c.moveTo(x, y)
      for (let k = 0; k < run; k++) {
        const a = angle + (k * curve) / run + 0.15 * (rand() - 0.5)
        x += (Math.cos(a) * span) / run
        y += (Math.sin(a) * span) / run
        c.lineTo(x, y)
      }
      c.stroke()
      if (order > 0) {
        for (let k = run - 1; k > 0; k--) {
          const a = angle + (k * curve) / run
          x -= (Math.cos(a) * span) / run
          y -= (Math.sin(a) * span) / run
          if (rand() < 0.21) continue
          needles(
            x,
            y,
            a + (k % 2 ? 1 : -1) * (0.49 + 0.34 * rand()),
            span * (1 - k / run) * (0.32 + 0.64 * rand()),
            order - 1,
          )
        }
      }
    }
    for (let side = 0; side < 4; side++) {
      c.save()
      c.translate(384, 384)
      c.rotate((side * Math.PI) / 2)
      c.translate(-384, -384)
      for (let k = 0; k < 189; k++) {
        const x = rand() * 768
        const bank = 1 + Math.abs(x / 384 - 1) ** 5 + 0.43 * Math.cos(0.049 * x)
        const length = (3 + Math.pow(rand(), 3) * 43) * bank * (side === 0 ? 1.39 : 1)
        needles(x, 762, -1.57 + (rand() - 0.5) * 1.28, length, length > 21 ? 2 : 1)
      }
      c.restore()
    }
    for (let i = 0; i < 9500; i++) {
      const x = rand(),
        y = rand()
      if (Math.min(x, y, 1 - x, 1 - y) > 0.17) continue
      c.fillStyle = rand() < 0.5 ? '#7f7f7f' : '#404040'
      c.fillRect(x * 768, y * 768, 1, 1 + 2 * rand())
    }
  })
}

const frosting = `
uniform sampler2D frostMap;
uniform float humidity, rainTime;
float iceHash(vec2 cell){
 return fract(723.8*sin(dot(cell,vec2(24.46,8.51))));
}
// Droplets gather along the cooler edges of the pane following a sauna pour.
float dew(vec2 uv){
 vec2 grid=uv*vec2(113.,54.);
 float seed=iceHash(vec2(floor(grid.x),.3));
 grid.y+=rainTime*.46*smoothstep(.72,1.,seed);
 vec2 cell=floor(grid);
 float noise=iceHash(cell);
 vec2 q=(fract(grid)-.5)+.28*vec2(noise-.5,iceHash(cell+2.)-.5);
 q.y*=1.36;
 return (1.-smoothstep(.03,.21,length(q)))*step(.69,noise);
}
`
export function glassSurface(pane: UnlitMaterial) {
  const glass = new UnlitMaterial({
    transparent: true,
    opacity: 0.034,
    color: '#accbdd',
    side: BackSide,
    depthWrite: false,
  })
  const frostMap = { value: (crystals ??= rime()) }
  const humidity = { value: 0 },
    rainTime = { value: 0 }
  for (const material of [pane, glass]) {
    material.customize = (s) => {
      s.uniforms.frostMap = frostMap
      s.uniforms.humidity = humidity
      s.uniforms.rainTime = rainTime
      s.fragmentShader =
        frosting +
        s.fragmentShader.replace(
          '/*pigment*/',
          `
       vec2 border=min(st,1.-st);
       float frame=min(border.x,border.y);
       float cold=1.-smoothstep(.018,.17,frame);
       vec3 direction=normalize(vViewPosition);
       float grazing=pow(max(0.,1.-abs(dot(direction,normalize(worldNormal)))),4.);
       float frost=clamp(texture(frostMap,st).r*1.57,0.,1.);
       float moisture=humidity*(.21+.64*cold+.31*dew(st));
       vec3 ice=vec3(.32,.49,.64);
       if(gl_FrontFacing) {
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.875,.714,.51)+ice*.47, frost*.77);
         diffuseColor.rgb=mix(diffuseColor.rgb,ice,grazing*.43);
         float skyReturn=mix(.16,1.,smoothstep(1.2,5.7,length(vViewPosition)));
         diffuseColor.a=clamp(diffuseColor.a*skyReturn+.21*cold+.44*frost+moisture*.17+.25*grazing,.0,.99);
       }else{
         diffuseColor.rgb=mix(ice,vec3(.87,.715,.485),moisture*.81);
         diffuseColor.a=clamp(.024+.135*cold+.58*frost+.18*grazing+.49*moisture,.0,.79);
       }
     `,
        )
    }
  }
  return {
    glass,
    update(time: number, steam: number) {
      rainTime.value = time
      const elapsed = 9 - steam
      const target = steam > 0 && elapsed > 0.84 ? Math.min(1, steam / 5) : 0
      humidity.value = target * Math.min(1, Math.max(0, (elapsed - 0.84) * 1.6))
    },
  }
}
