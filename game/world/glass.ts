import { BackSide, type Texture, UnlitMaterial, Vector2 } from '../engine/index.ts'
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
      c.strokeStyle = order === 2 ? '#610000' : order === 1 ? '#470000' : '#250000'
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
      c.fillStyle = rand() < 0.5 ? '#7f0000' : '#400000'
      c.fillRect(x * 768, y * 768, 1, 1 + 2 * rand())
    }
    // Ice, dust and dried runoff occupy independent channels of one tile.
    for (let j = 0; j < 4900; j++) {
      const x = rand() * 768,
        y = rand() * 768
      c.fillStyle = rand() < 0.14 ? '#00de00' : '#007500'
      c.fillRect(x, y, 0.62 + rand() ** 3 * 1.7, 0.74 + rand() ** 2 * 1.49)
    }
    for (let j = 0; j < 268; j++) {
      const x = rand() * 768,
        y = 768 - rand() ** 2 * 768
      const span = 6 + rand() ** 3 * 149
      c.strokeStyle = j % 5 ? '#000080' : '#0000b0'
      c.lineWidth = 0.62 + rand() ** 3 * 2.29
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(x - 1, y - span * 0.32, x + 1.6, y - span * 0.61, x + (rand() - 0.5) * 3, y - span)
      c.stroke()
      c.beginPath()
      c.ellipse(x, y, 1.2 + rand(), 1.3 + rand() * 1.68, 0, 0, Math.PI * 2)
      c.stroke()
    }
  })
}

const frosting = `
uniform sampler2D frostMap;
uniform float humidity, rainTime;
uniform vec2 lampHeat;
float iceHash(vec2 cell){
 return fract(723.8*sin(dot(cell,vec2(24.46,8.51))));
}
// A small bead and the cleared streak it leaves as it runs down the glass.
// The changing highlight follows the reflected light rather than the view.
vec3 dew(vec2 uv,vec2 light){
 vec2 grid=uv*vec2(83.,62.);
 float footprint=max(fwidth(grid.x),fwidth(grid.y));
 float seed=iceHash(vec2(floor(grid.x),.3));
 grid.y+=rainTime*.57*smoothstep(.72,1.,seed);
 vec2 cell=floor(grid);
 float noise=iceHash(cell);
 vec2 q=(fract(grid)-.5)+.37*vec2(noise-.5,iceHash(cell+2.)-.5);
 q.y*=.79;
 float radius=.061+.149*noise*noise;
 float visible=step(.49,noise)*(1.-smoothstep(.23,.86,footprint));
 float bead=1.-smoothstep(.4*radius,radius+.36*footprint,length(q));
 float shine=1.-smoothstep(.0,.44*radius+.32*footprint,length(q-light*radius*.53));
 float track=smoothstep(.02,.16,q.y)*(1.-smoothstep(.16,.38,q.y))
            *(1.-smoothstep(.01,.078,abs(q.x)))*smoothstep(.72,.9,seed);
 return vec3(bead,shine,track)*visible;
}
// Evaluate a slightly blurred image of the pendant reflected in the glass.
// The two lobes are the bulb and the softer glow of the opaque shade.
float glimmer(vec3 toBulb,vec3 reflected){
 float along=dot(toBulb,reflected);
 vec3 delta=toBulb-reflected*max(.0,along);
 float d=dot(delta,delta);
 return smoothstep(.08,.6,along)*(.69*exp(-d*86.)+.31*exp(-d*6.));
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
    lampHeat = { value: new Vector2() },
    rainTime = { value: 0 }
  for (const material of [pane, glass]) {
    material.customize = (s) => {
      s.uniforms.frostMap = frostMap
      s.uniforms.humidity = humidity
      s.uniforms.lampHeat = lampHeat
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
       // Unlit panes have no lighting normal. Recover the plane on both
       // sides, including the side walls rotated by a quarter turn.
       vec3 plane=normalize(cross(dFdx(worldSurface),dFdy(worldSurface)));
       float grazing=pow(max(0.,1.-abs(dot(direction,plane))),4.);
       vec3 reflected=reflect(-direction,plane);
       // Each pane has a different crystal bank, with frost still anchored
       // to the frame. A wider, softer layer scatters cold sky light.
       vec2 uv=st;
       if(plane.x+plane.z<0.)uv.x=1.-uv.x;
       vec3 deposit=texture(frostMap,uv).rgb;
       float dendrite=deposit.r;
       float rime=texture(frostMap,vec2(1.-uv.y,uv.x),1.67).r;
       float frost=clamp(dendrite*1.73+.56*rime,0.,1.);
       vec2 lamp=normalize(vec2(.45+reflected.x*.55,.58+reflected.y*.38));
       vec3 beads=dew(st,lamp);
       float moisture=humidity*(.21+.64*cold+.29*beads.x-.19*beads.z);
       float dust=deposit.g*(.21+.62*cold);
       float streak=deposit.b*(.10+.39*cold+.67*humidity);
       vec3 ice=vec3(.32,.49,.64);
       if(gl_FrontFacing) {
         diffuseColor.rgb*=vec3(.934,1.,1.16)*(1.-.31*cold);
         diffuseColor.rgb+=vec3(.004,.018,.056);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.875,.714,.51)+ice*.47, frost*.77);
         vec3 sky=mix(vec3(.161,.204,.29),ice,smoothstep(-.09,.37,reflected.y));
         diffuseColor.rgb=mix(diffuseColor.rgb,sky,grazing*.73+.08*cold);
         float skyReturn=mix(.16,1.,smoothstep(1.2,5.7,length(vViewPosition)));
         diffuseColor.a=clamp(diffuseColor.a*skyReturn+.21*cold+.44*frost+moisture*.17+.25*grazing,.0,.99);
       }else{
         bool sauna=worldSurface.z< -3.9;
         vec3 ceiling=sauna?vec3(-1.002,2.754,-5.745):vec3(3.78,2.817,.24);
         float sheen=glimmer(ceiling-worldSurface,reflected)*(sauna?.32:1.);
         // Oblique rays return a weaker second image from the outer pane.
         vec3 outer=worldSurface-.046*plane;
         sheen+=glimmer(ceiling-outer,reflected)*(.13+.24*grazing);
         vec3 wick=sauna?vec3(-.565,1.447,-4.946):vec3(5.84,1.662,.15);
         vec3 hearth=sauna?vec3(-3.54,.95,-6.534):vec3(1.96,1.05,-1.314);
         float candles=glimmer(wick-worldSurface,reflected)*(sauna?.56:lampHeat.y);
         float fire=glimmer((hearth-worldSurface)*.61,reflected)*lampHeat.x;
         float amber=(candles*.62+fire)*(.68+.51*grazing);
         diffuseColor.rgb=mix(ice,vec3(.87,.715,.485),moisture*.81);
         diffuseColor.rgb+=vec3(1.43,.69,.186)*sheen+vec3(1.7,.492,.071)*amber;
         diffuseColor.a=clamp(.029+.15*cold+.62*frost+.27*grazing+.49*moisture+.29*sheen+.27*amber,.0,.79);
       }
       float glint=beads.y*(.093*cold+humidity);
       diffuseColor.rgb+=vec3(1.17,.97,.73)*(glint+streak*(.34+.73*grazing));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.167,.146),dust);
       diffuseColor.a=min(.995,diffuseColor.a+.34*glint+.49*streak+.48*dust);
     `,
        )
    }
  }
  return {
    glass,
    update(time: number, steam: number, fire = 0, candle = false) {
      const dt = Math.min(0.2, Math.max(0, time - rainTime.value))
      rainTime.value = time
      lampHeat.value.set(
        Math.min(1, fire / 11) * (1 + 0.064 * Math.sin(time * 7.83) + 0.042 * Math.sin(time * 12.22)),
        candle ? 1 : 0,
      )
      const elapsed = 9 - steam
      const target = steam > 0 && elapsed > 0.84 ? Math.min(1, steam / 5) : 0
      const wet = target * Math.min(1, Math.max(0, (elapsed - 0.84) * 1.6))
      humidity.value += (wet - humidity.value) * (1 - Math.exp(-dt * (wet > humidity.value ? 3.75 : 0.18)))
    },
  }
}
