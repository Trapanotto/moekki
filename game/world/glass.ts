import { BackSide, type Texture, UnlitMaterial, Vector2 } from '../engine/index.ts'
import type { Door, Evening } from '../evening.ts'
import { painted, sequence } from './kit.ts'

// Ice reacts to the slowly changing temperature of the glass. Condensation
// reacts to the last ladle or a simmering pot, and runs off much faster.
export function paneClimate(room: Door) {
  const sauna = room === 'sauna'
  const state = { frost: 0, moisture: 0, runoff: 0 }
  let fresh = true
  return (s: Evening, dt: number, outside: number, simmer = 0) => {
    const vent = s.door[room] ? 1 : 0
    const cold = Math.min(1, Math.max(0, (-outside - 4) / 15))
    const heat = sauna ? Math.max(0, (s.heat - 12) / 76) : Math.min(1, s.fuel.hearth / 11)
    // The room stays warm for a while after the fire has died.
    const room24 = sauna ? heat : Math.max(heat, Math.min(1, Math.max(0, (s.warmth - 13) / 9)))
    const ice = Math.max(0, Math.min(1, 0.26 + 0.82 * cold - 0.78 * room24 + 0.13 * vent))
    const plume = sauna
      ? Math.min(1, s.steam / 5) * Math.min(1, Math.max(0, (8.16 - s.steam) * 1.6))
      : Math.min(1, simmer / 10) * heat * 0.68
    const vapour = plume * (0.74 + 0.26 * cold) * (1 - 0.64 * vent)
    const drying = 0.083 + 0.063 * heat + 0.29 * vent
    const wetRate = vapour > state.moisture ? (sauna ? 3.75 : 0.39) : drying
    state.moisture += (vapour - state.moisture) * (fresh ? 1 : 1 - Math.exp(-dt * wetRate))
    const thaw = ice < state.frost
    state.frost += (ice - state.frost) * (fresh ? 1 : 1 - Math.exp(-dt * (thaw ? 0.114 : 0.033)))
    state.runoff += dt * Math.max(0, state.moisture - 0.14)
    fresh = false
    return state
  }
}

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
uniform float humidity,rainTime,iceCover,nightfall;
uniform vec2 lampHeat;
float iceHash(vec2 cell){
 return fract(723.8*sin(dot(cell,vec2(24.46,8.51))));
}
// A small bead and the cleared streak it leaves as it runs down the glass.
// The changing highlight follows the reflected light rather than the view.
vec3 dew(vec2 uv,vec2 light){
 vec2 grid=uv*vec2(83.,62.);
 // Warp the drainage paths slightly before indexing. A staggered vertical
 // phase and independent placement break up regular rows of droplets.
 grid.x+=.21*sin(.69*grid.y+grid.x*.41)+.126*sin(grid.y*.23-grid.x*.46);
 float footprint=max(fwidth(grid.x),fwidth(grid.y));
 float seed=iceHash(vec2(floor(grid.x),.3));
 grid.y+=seed*9.71+rainTime*.57*smoothstep(.72,1.,seed);
 vec2 cell=floor(grid);
 float noise=iceHash(cell);
 float radius=(.069+.128*noise*noise)*(.74+.52*humidity);
 vec2 jitter=vec2(iceHash(cell+1.73),iceHash(cell+3.36))-.5;
 vec2 q=(fract(grid)-.5)+(1.-vec2(2.14,2.6)*radius)*jitter;
 q.y*=.81;
 float visible=smoothstep(.32,.74,iceHash(cell-3.1))*(1.-smoothstep(.23,.86,footprint));
 float bead=1.-smoothstep(.4*radius,radius+.36*footprint,length(q));
 float shine=1.-smoothstep(.0,.44*radius+.32*footprint,length(q-light*radius*.53));
 float track=smoothstep(.02,.16,q.y)*(1.-smoothstep(.16,.38,q.y))
            *(1.-smoothstep(.01,.078,abs(q.x)))*smoothstep(.72,.9,seed);
 return vec3(bead,shine*(.39+.72*noise),track)*visible;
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
export function glassSurface(pane: UnlitMaterial, room: Door) {
  const glass = new UnlitMaterial({
    transparent: true,
    opacity: 0.034,
    color: '#accbdd',
    side: BackSide,
    depthWrite: false,
  })
  const frostMap = { value: (crystals ??= rime()) }
  const climate = paneClimate(room)
  const humidity = { value: 0 },
    iceCover = { value: 0 },
    lampHeat = { value: new Vector2() },
    rainTime = { value: 0 },
    nightfall = { value: 0 }
  for (const material of [pane, glass]) {
    material.customize = (s) => {
      s.uniforms.frostMap = frostMap
      s.uniforms.humidity = humidity
      s.uniforms.iceCover = iceCover
      s.uniforms.lampHeat = lampHeat
      s.uniforms.rainTime = rainTime
      s.uniforms.nightfall = nightfall
      s.fragmentShader =
        frosting +
        s.fragmentShader.replace(
          '/*pigment*/',
          `
       vec2 border=min(st,1.-st);
       float frame=min(border.x,border.y);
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
       // Thaw starts at the centre. Crystals recede along their original
       // branches while the lower corners stay cold above the snow sill.
       vec3 coarse=texture(frostMap,vec2(1.-uv.y,uv.x),1.67).rgb;
       float bank=iceCover*(.73+.36*(1.-uv.y))+.081*deposit.b+.19*coarse.r;
       float cold=1.-smoothstep(.006,.038+.21*bank,frame);
       float crystal=1.-smoothstep(.003+.053*bank,.028+.181*bank,frame);
       float frost=clamp((deposit.r*1.96+.65*coarse.r)*crystal*(.33+bank),0.,1.);
       vec2 lamp=normalize(vec2(.45+reflected.x*.55,.58+reflected.y*.38));
       vec3 beads=dew(uv,lamp);
       // The warm vapour reaches the upper pane first. Gravity clears
       // narrow tracks through the film behind coalescing droplets.
       float veil=smoothstep(.17,.93,humidity+.31*cold+.22*uv.y);
       float moisture=humidity*(.041+.28*veil+.54*cold+.38*beads.x);
       moisture*=1.-.81*max(beads.z,deposit.b);
       cold*=.19+.81*iceCover;
       float dust=deposit.g*(.21+.62*cold);
       float streak=deposit.b*(.10+.39*cold+.67*humidity);
       vec3 ice=vec3(.32,.49,.64);
       if(gl_FrontFacing) {
         // Look past the frame at a wall two metres behind the glass.
         bool bath=worldSurface.z< -3.4;
         vec3 across=normalize(cross(vec3(0.,1.,0.),plane));
         vec2 slide=-vec2(dot(direction,across),direction.y)/max(.24,dot(direction,plane))*(bath?1.7:2.3);
         vec2 room=vec2(.49,.56)+((st-.5)*vec2(1.5,1.3)+slide)/vec2(5.,2.6)+.07*vec2(plane.x-plane.z,0.);
         room=1.-abs(1.-mod(room,2.));
         diffuseColor=tint*vec4(texture(map,room,.4).rgb,1.);
         // Dark cloth hangs in folds on both sides and glows at its edge.
         if(!bath){
           float hem=.15+.018*sin(st.y*5.+plane.x*2.)-min(st.x,1.-st.x);
           float cloth=smoothstep(-.012,.012,hem);
           float fold=.5+.5*sin(st.x*118.+1.3*sin(st.x*31.));
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.046,.036)*(.5+fold)+vec3(.3,.13,.04)*exp(-hem*42.)*cloth,cloth);
         }
         diffuseColor.rgb*=mix(.62,1.,nightfall);
         diffuseColor.rgb*=vec3(.934,1.,1.16)*(1.-.31*cold);
         diffuseColor.rgb+=vec3(.004,.018,.056);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.875,.714,.51)+ice*.47, frost*.77);
         vec3 sky=mix(vec3(.161,.204,.29),ice,smoothstep(-.09,.37,reflected.y));
         diffuseColor.rgb=mix(diffuseColor.rgb,sky,grazing*.73+.08*cold);
         float skyReturn=mix(.16,1.,smoothstep(1.2,5.7,length(vViewPosition)));
         diffuseColor.a=clamp(diffuseColor.a*skyReturn+.21*cold+.44*frost+moisture*.17+.25*grazing,.0,.99);
       }else{
         bool sauna=worldSurface.x< -6.;
         vec3 ceiling=sauna?vec3(-11.602,2.754,-2.045):vec3(3.78,2.817,.24);
         float sheen=glimmer(ceiling-worldSurface,reflected)*(sauna?.32:1.);
         // Oblique rays return a weaker second image from the outer pane.
         vec3 outer=worldSurface-.046*plane;
         sheen+=glimmer(ceiling-outer,reflected)*(.13+.24*grazing);
         vec3 wick=sauna?vec3(-11.165,1.447,-1.246):vec3(5.84,1.662,.15);
         vec3 hearth=sauna?vec3(-14.14,.95,-2.834):vec3(1.96,1.05,-1.314);
         float candles=glimmer(wick-worldSurface,reflected)*(sauna?.56:lampHeat.y);
         float fire=glimmer((hearth-worldSurface)*.61,reflected)*lampHeat.x;
         float amber=(candles*.62+fire)*(.68+.51*grazing);
         diffuseColor.rgb=mix(ice,vec3(.87,.715,.485),moisture*.81);
         diffuseColor.rgb+=vec3(1.43,.69,.186)*sheen+vec3(1.7,.492,.071)*amber;
         diffuseColor.a=clamp(.029+.15*cold+.62*frost+.27*grazing+.49*moisture+.29*sheen+.27*amber,.0,.79);
       }
       float glint=beads.y*(.093*cold+humidity)*(1.+.51*lampHeat.x);
       diffuseColor.rgb+=vec3(1.17,.97,.73)*(glint+streak*(.34+.73*grazing));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.167,.146),dust);
       diffuseColor.a=min(.995,diffuseColor.a+.34*glint+.49*streak+.48*dust);
       // From a lit room the night outside is far darker than the lamp on
       // the glass. A camera set for the room lets it sink into deep blue.
       if(!gl_FrontFacing){
         float dim=.82*nightfall;
         float solid=1.-(1.-diffuseColor.a)*(1.-dim);
         diffuseColor.rgb=(diffuseColor.rgb*diffuseColor.a+vec3(.004,.007,.014)*dim*(1.-diffuseColor.a))/solid;
         diffuseColor.a=solid;
       }
     `,
        )
    }
  }
  return {
    glass,
    update(time: number, dt: number, s: Evening, outside: number, simmer: number, night = 0) {
      const state = climate(s, dt, outside, simmer)
      const fire = room === 'sauna' ? s.fuel.kiuas : s.fuel.hearth
      rainTime.value = state.runoff
      nightfall.value = night
      humidity.value = state.moisture
      iceCover.value = state.frost
      lampHeat.value.set(
        Math.min(1, fire / 11) * (1 + 0.064 * Math.sin(time * 7.83) + 0.042 * Math.sin(time * 12.22)),
        room === 'cabin' && s.candle ? 1 : 0,
      )
    },
  }
}
