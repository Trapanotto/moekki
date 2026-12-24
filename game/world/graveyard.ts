import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  Geometry,
  Group,
  Mesh,
  PlaneGeometry,
  SurfaceMaterial,
  UnlitMaterial,
  type Scene,
} from '../engine/index.ts'
import { graves, memorial, offerings, places, vigil, walls, type Grave } from '../graveyard.ts'
import { lychgate, yard } from '../region.ts'
import { Batch, glows, half, painted, sequence, type Palette } from './kit.ts'
import { drift } from './porch.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

const facing = -half
// The surface that is drawn, not the one that is walked on.
const snow = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y
// Snow on the crown of a round-headed stone: one soft roll that thins out
// where the arch gets too steep to hold it.
function hood(r: number, deep: number, seed: number) {
  const n = 28,
    m = 10,
    reach = 0.98
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let i = 0; i <= n; i++) {
    const s = (2 * i) / n - 1,
      a = s * reach + 0.03 * Math.sin(seed)
    const end = Math.sqrt(Math.max(0, 1 - s * s))
    const thick = 0.085 * end ** 0.8 * (1 + 0.13 * Math.sin(a * 7 + seed) + 0.06 * Math.sin(a * 17 + seed * 2))
    for (let k = 0; k <= m; k++) {
      const c = (k / m) * Math.PI
      const out = r - 0.012 + thick * Math.sin(c) ** 0.6
      pos.push(out * Math.sin(a), out * Math.cos(a), (deep / 2 + 0.018 * end) * Math.cos(c))
      uv.push(a * r * 2, k / m / 4)
      if (i && k) {
        const q = i * (m + 1) + k
        index.push(q, q - 1, q - m - 2, q, q - m - 2, q - m - 1)
      }
    }
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
type Set = (into: Batch, part: Batch, x: number, y: number, z: number, turn?: number) => void
export function graveyard(scene: Scene, p: Palette, set: Set) {
  const root = new Group()
  scene.add(root)
  const rnd = sequence(733)
  const b = new Batch()
  // Dark polished granite. The letters are cut in and gilded.
  // Some families chose the grey of the bedrock, some the red of Vehmaa.
  const stone = '#2c2d30',
    grey = '#6d6f72',
    red = '#6a3a33'
  const tones = graves.map((g, i) => (g.shape === 'cross' ? stone : [stone, grey, stone, red, grey, stone, stone][(i * 3 + 1) % 7]))
  const cols = 4,
    rows = 5
  const letters = painted(1024, 1024, (c) => {
    c.fillStyle = stone
    c.fillRect(0, 0, 1024, 1024)
    c.textAlign = 'center'
    ;[...graves.map((g) => g.name), ['MUUALLE', 'HAUDATTUJEN', 'MUISTOLLE'] as Grave['name']].forEach((name, i) => {
      const x = ((i % cols) + 0.5) * 256,
        y = Math.floor(i / cols) * 204.8
      const last = i === graves.length
      c.fillStyle = tones[i] ?? stone
      c.fillRect(x - 128, y, 256, 204.8)
      c.fillStyle = tones[i] === grey ? '#17181a' : '#cfae6a'
      c.font = `${last ? 36 : 40}px Georgia`
      c.fillText(name[0], x, y + 62, 226)
      c.font = `${last ? 36 : 27}px Georgia`
      c.fillText(name[1], x, y + (last ? 108 : 112), 226)
      if (name[2]) c.fillText(name[2], x, y + (last ? 154 : 150), 226)
      if (!last) c.fillRect(x - 34, y + 76, 68, 2)
    })
  })
  letters.anisotropy = 8
  const granite = new Map([stone, grey, red].map((color) => [color, new SurfaceMaterial({ color, roughness: color === stone ? 0.42 : 0.6 })]))
  const black = granite.get(stone)!,
    engraved = new SurfaceMaterial({ map: letters, roughness: 0.34 })
  const plate = (into: Batch, i: number, w: number, h: number, y: number, z: number) => {
    const g = new PlaneGeometry(w, h),
      { uv } = g.attributes
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % cols) + uv.getX(k)) / cols, 1 - (Math.floor(i / cols) + 1 - uv.getY(k)) / rows)
    into.add(g, engraved, 0, y, z)
  }
  // Warm light on the snow and on the stones, laid over them. The candles
  // are far too many for real lamps.
  const warmth = [0, 1, 2].map(() => ({ pos: [] as number[], uv: [] as number[], index: [] as number[] }))
  let turn = 0
  const pool = (x: number, z: number, r: number) => {
    const g = warmth[turn++ % 3],
      n = 6,
      first = g.pos.length / 3
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const u = (2 * i) / n - 1,
          v = (2 * j) / n - 1
        g.pos.push(x + r * u, snow(x + r * u, z + r * v) + 0.035, z + r * v)
        g.uv.push(i / n, j / n)
        if (i < n && j < n) {
          const k = first + j * (n + 1) + i
          g.index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
        }
      }
  }
  const wash = (x: number, y: number, z: number, w: number, h: number) => {
    const g = warmth[turn % 3],
      k = g.pos.length / 3
    for (const [s, t] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      g.pos.push(x, y + t * h, z + (s * w) / 2)
      // The brightest spot lies at the foot of the stone.
      g.uv.push(0.5 + s * 0.42, 0.5 + 0.46 * t)
    }
    g.index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  // Cups of thin plastic glow from the wick downwards.
  const cup = (stops: string[]) =>
    new UnlitMaterial({
      map: painted(4, 128, (c) => {
        const g = c.createLinearGradient(0, 128, 0, 0)
        stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
        c.fillStyle = g
        c.fillRect(0, 0, 4, 128)
      }),
    })
  const cups = {
    white: cup(['#a34a12', '#d9792a', '#ffc873', '#ffe9b8', '#ffb45c', '#c76a24']),
    red: cup(['#4a0703', '#8f1408', '#e23a14', '#ff7a35', '#c4220c', '#7a0e06']),
  }
  const tips: [number, number, number][] = []
  const candle = (into: Batch, x: number, z: number, kind: keyof typeof cups | 'lantern') => {
    const y = snow(x, z) - 0.015
    if (kind === 'lantern') {
      const l = new Batch()
      l.board(p.iron, 0, 0.012, 0, 0.15, 0.024, 0.15, 0.004)
      for (const u of [-1, 1]) for (const v of [-1, 1]) l.box(p.iron, u * 0.062, 0.12, v * 0.062, 0.012, 0.2, 0.012)
      l.pole(p.iron, 0, 0.247, 0, 0.108, 0.06, 0, 0, 0.03, 4)
      l.pole(p.iron, 0, 0.29, 0, 0.024, 0.03, 0, 0, 0.02, 10)
      l.pole(p.snow, 0, 0.262, 0, 0.1, 0.05, 0, 0, 0.026, 4)
      l.turn(cups.white, 0, 0.026, 0, [[0.03, 0], [0.032, 0.02], [0.031, 0.12], [0.004, 0.15]], 12)
      set(into, l, x, y, z, 0.785 + 0.5 * (rnd() - 0.5))
      tips.push([x, y + 0.14, z])
      return
    }
    const h = 0.13 + 0.05 * rnd()
    into.turn(cups[kind], x, y, z, [[0.03, 0], [0.036, 0.012], [0.039, h * 0.55], [0.038, h]], 14)
    into.pole(p.brass ?? p.nickel, x, y + h + 0.006, z, 0.041, 0.014, 0, 0, 0.036, 14)
    into.pole(p.graphite, x, y + h + 0.014, z, 0.018, 0.006, 0, 0, 0.016, 10)
    tips.push([x, y + h * 0.6, z])
  }
  graves.forEach((g, i) => {
    const s = new Batch(),
      y = snow(g.x, g.z) - 0.1
    const { w, h } = g
    const polished = granite.get(tones[i])!
    if (g.shape === 'slab') {
      s.board(p.fieldstone, 0, 0.04, 0, w + 0.16, 0.2, 0.34, 0.02)
      s.board(polished, 0, 0.12 + h / 2, 0, w, h, 0.15, 0.018)
      plate(s, i, Math.min(w - 0.12, 0.76), 0.5, 0.14 + h / 2, 0.0765)
      s.board(p.snow, 0, 0.15 + h, 0, w + 0.01, 0.1, 0.17, 0.045)
      s.oval(p.snow, 0.06 * w, 0.17 + h, 0, w * 0.4, 0.06, 0.075, 14)
    } else if (g.shape === 'arch') {
      s.board(p.fieldstone, 0, 0.04, 0, w + 0.18, 0.2, 0.34, 0.02)
      s.box(polished, 0, 0.12 + h / 2, 0, w, h, 0.14)
      s.pole(polished, 0, 0.12 + h, 0, w / 2, 0.14, half, 0, w / 2, 36)
      plate(s, i, w - 0.08, 0.42, 0.2 + h / 2, 0.0715)
      // Only the crown of the arch is flat enough to hold snow.
      s.add(hood(w / 2, 0.14, i), p.snow, 0, 0.12 + h, 0)
    } else if (g.shape === 'boulder') {
      s.oval(p.fieldstone, 0, 0.3, 0, w / 2, h - 0.24, 0.2, 18)
      s.board(polished, 0, 0.36, 0.165, 0.54, 0.37, 0.05, 0.012)
      plate(s, i, 0.5, 0.34, 0.36, 0.192)
      s.oval(p.snow, 0, h - 0.0, -0.01, w * 0.33, 0.085, 0.15, 14)
    } else {
      s.board(p.fieldstone, 0, 0.04, 0, 0.5, 0.2, 0.3, 0.02)
      s.board(p.light, 0, h / 2 + 0.1, 0, 0.1, h, 0.06, 0.008)
      s.board(p.light, 0, h * 0.72 + 0.1, 0.004, w, 0.1, 0.058, 0.008)
      s.board(polished, 0, 0.42, 0.045, 0.3, 0.21, 0.02, 0.006)
      plate(s, i, 0.28, 0.19, 0.42, 0.056)
      s.board(p.snow, 0, h + 0.125, 0, 0.105, 0.06, 0.065, 0.025)
      for (const e of [-1, 1]) s.board(p.snow, e * (w / 4 + 0.03), h * 0.72 + 0.175, 0.004, w / 2 - 0.07, 0.06, 0.062, 0.025)
    }
    drift(s, p, 0.03, 0.03, -0.04, w + 0.75, 0.42, 0.15, 0, 0, i * 0.7 + 1)
    // The wind has laid snow over one end of the plinth.
    if (i % 3) drift(s, p, (i % 2 ? 1 : -1) * w * 0.42, 0.05, 0.15, 0.55, 0.4, 0.13, 0, 0, i * 1.3)
    set(b, s, g.x, y, g.z, facing + 0.05 * (rnd() - 0.5))
    for (const c of g.candles) {
      candle(b, c.x, c.z, c.kind)
      pool(c.x, c.z, c.kind === 'red' ? 0.75 : 1.05)
    }
    if (g.shape !== 'cross') wash(g.x - (g.shape === 'boulder' ? 0.205 : 0.092), y + 0.12, g.z, w, h)
  })
  {
    const { x, z, w, h } = memorial,
      s = new Batch(),
      polished = black,
      y = snow(x, z) - 0.08
    s.board(p.fieldstone, 0, 0.06, 0, w + 0.4, 0.3, 0.62, 0.03)
    s.board(polished, 0, 0.2 + h / 2, 0, w, h, 0.24, 0.02)
    plate(s, graves.length, 1.15, 0.86, 0.28 + h / 2, 0.1215)
    s.board(p.snow, 0, 0.24 + h, 0, w + 0.015, 0.13, 0.26, 0.06)
    s.oval(p.snow, -0.1, 0.28 + h, 0, w * 0.42, 0.075, 0.12, 16)
    drift(s, p, 0, 0.04, -0.06, w + 1.1, 0.6, 0.22, 0, 0, 3)
    set(b, s, x, y, z, facing)
    for (const c of offerings) {
      candle(b, c.x, c.z, c.kind)
    }
    for (const k of [-0.72, 0, 0.72]) pool(x - 0.8, z + k, 1.7)
    wash(x - 0.132, y + 0.2, z, w, h)
    wash(x - 0.133, y + 0.2, z, w, h * 0.8)
  }
  // A splint basket with spare candles.
  {
    const x = memorial.x - 0.75,
      z = memorial.z + 1.35,
      y = snow(x, z) - 0.02
    b.turn(p.ash, x, y, z, [[0, 0.01], [0.15, 0.01], [0.17, 0.06], [0.19, 0.2], [0.178, 0.2], [0.16, 0.06], [0, 0.03]], 24)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI,
        c = a + Math.PI / 16
      b.stick(p.ash, [x, y + 0.2 + 0.2 * Math.sin(a), z - 0.18 * Math.cos(a)], [x, y + 0.2 + 0.2 * Math.sin(c), z - 0.18 * Math.cos(c)], 0.009)
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 1.05,
        r = i ? 0.1 : 0
      b.pole(p.white, x + r * Math.sin(a), y + 0.13, z + r * Math.cos(a), 0.034, 0.16)
      b.pole(p.brass, x + r * Math.sin(a), y + 0.215, z + r * Math.cos(a), 0.037, 0.012)
    }
  }
  // Everybody has walked from the aisle to the graves they know.
  {
    const pos: number[] = [],
      uv: number[] = [],
      index: number[] = []
    let left = false
    const walk = (way: [number, number][]) => {
      for (let i = 1; i < way.length; i++) {
        const [x0, z0] = way[i - 1],
          [x1, z1] = way[i]
        const long = Math.hypot(x1 - x0, z1 - z0),
          a = Math.atan2(x1 - x0, z1 - z0)
        for (let d = 0.2; d < long; d += 0.52 + 0.12 * rnd()) {
          left = !left
          const off = (left ? 0.1 : -0.1) + 0.05 * (rnd() - 0.5),
            turn = a + (left ? 0.13 : -0.13) + 0.2 * (rnd() - 0.5)
          const x = x0 + ((x1 - x0) * d) / long + off * Math.cos(a),
            z = z0 + ((z1 - z0) * d) / long - off * Math.sin(a)
          const first = pos.length / 3
          for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const px = x + 0.062 * u * Math.cos(turn) + 0.155 * v * Math.sin(turn),
              pz = z - 0.062 * u * Math.sin(turn) + 0.155 * v * Math.cos(turn)
            pos.push(px, snow(px, pz) + 0.014, pz)
            uv.push(left ? (u + 1) / 2 : (1 - u) / 2, (v + 1) / 2)
          }
          index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
        }
      }
    }
    for (const g of graves) {
      const x = g.x - 0.85 - 0.15 * rnd(),
        from: [number, number] = [x - 0.6 + 0.4 * rnd(), yard.aisle + Math.sign(g.z - yard.aisle) * 0.5]
      walk([from, [x, g.z - Math.sign(g.z - yard.aisle) * 0.5], [x + 0.16, g.z]])
      if (rnd() < 0.6) walk([[x + 0.05, g.z], [x - 0.35, g.z - Math.sign(g.z - yard.aisle) * 0.9], [from[0] - 0.5, from[1]]])
    }
    for (let i = 0; i < 5; i++) {
      const z = yard.aisle + (rnd() - 0.5) * 1.5
      walk([[lychgate.x + 0.6, lychgate.z + (rnd() - 0.5) * 0.7], [240 + 2 * rnd(), z], [memorial.x - 2 - 0.5 * rnd(), z + 0.6 * (rnd() - 0.5)]])
    }
    const g = new Geometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
    g.setIndex(index)
    g.computeVertexNormals()
    const sole = painted(64, 128, (c) => {
      c.filter = 'blur(2.5px)'
      c.fillStyle = 'rgba(255,255,255,.95)'
      c.beginPath()
      c.ellipse(34, 42, 17, 33, 0.08, 0, 7)
      c.ellipse(30, 104, 13, 16, 0, 0, 7)
      c.fill()
    })
    const print = new Mesh(g, new UnlitMaterial({ map: sole, color: new Color(0.03, 0.05, 0.11), transparent: true, opacity: 0.42, depthWrite: false }))
    print.renderOrder = 1
    root.add(print)
  }
  // The wall of field stones under its cap of snow.
  for (const [a, c, d, e] of walls) {
    const long = Math.hypot(d - a, e - c),
      along = Math.abs(d - a) > Math.abs(e - c)
    for (const course of [0, 1])
      for (let k = 0; k < long; ) {
        const step = Math.min(long - k, 0.42 + 0.4 * rnd())
        const m = k + step / 2,
          x = along ? a + m : a,
          z = along ? c : c + m
        const deep = 0.42 - 0.05 * course + 0.05 * rnd()
        const y = snow(x, z) + 0.1 + course * 0.28 + 0.02 * rnd()
        b.board(p.fieldstone, x, y, z, along ? step - 0.015 : deep, 0.3, along ? deep : step - 0.015, 0.06, 0.05 * (rnd() - 0.5))
        k += step
      }
    const parts = Math.max(1, Math.round(long / 1.6))
    for (let k = 0; k < parts; k++) {
      const m = ((k + 0.5) * long) / parts,
        x = along ? a + m : a,
        z = along ? c : c + m
      const part = new Batch()
      drift(part, p, 0, 0, 0, long / parts + 0.5, 0.27, 0.2, 0, 0, k + a + c)
      set(b, part, x, snow(x, z) + 0.49, z, along ? 0 : half)
    }
  }
  // A white gate with a little roof of its own.
  {
    const { x, z, half: wide } = lychgate,
      s = new Batch(),
      y = snow(x, z) - 0.1
    for (const e of [-1, 1]) {
      s.board(p.white, e * wide, 1.2, 0, 0.15, 2.4, 0.15, 0.012)
      s.board(p.white, e * (wide - 0.27), 2.11, 0, 0.8, 0.09, 0.07, 0.01, 0, 0, -e * 0.8)
    }
    s.board(p.white, 0, 2.42, 0, 2 * wide + 0.7, 0.15, 0.17, 0.012)
    for (const e of [-1, 1]) {
      s.board(p.carbon, 0, 2.6, e * 0.24, 2 * wide + 0.95, 0.04, 0.6, 0.006, 0, e * 0.6)
      s.board(p.snow, 0, 2.68, e * 0.235, 2 * wide + 0.93, 0.15, 0.6, 0.06, 0, e * 0.6)
    }
    s.oval(p.snow, 0, 2.83, 0, wide + 0.42, 0.07, 0.17, 18)
    s.board(p.white, 0, 3.02, 0, 0.05, 0.46, 0.05, 0.006)
    s.board(p.white, 0, 3.1, 0, 0.26, 0.05, 0.05, 0.006)
    // Both leaves stand open for the evening.
    for (const e of [-1, 1]) {
      for (let k = 0; k < 6; k++) s.box(p.white, e * (wide - 0.1), 0.62 - 0.02 * k, -0.18 - 0.15 * k, 0.03, 0.96, 0.07)
      for (const h of [0.34, 0.86]) s.box(p.white, e * (wide - 0.12), h, -0.55, 0.035, 0.08, 0.95)
    }
    set(b, s, x, y, z, facing)
  }
  root.add(b.finish(root, false))
  // The visitor's own candles.
  const mine = places.map((c) => {
    const one = new Batch()
    candle(one, c.x, c.z, 'white')
    tips.pop()
    const g = one.finish(root, false)
    g.visible = false
    return g
  })
  const halo = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [r, a] of [
      [0, 1],
      [0.1, 0.72],
      [0.25, 0.36],
      [0.5, 0.11],
      [0.8, 0.02],
      [1, 0],
    ])
      g.addColorStop(r, `rgba(255,255,255,${a})`)
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const sheen = warmth.map((w) => {
    const g = new Geometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(w.pos), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(w.uv), 2))
    g.index = new BufferAttribute(new Uint32Array(w.index), 1)
    g.computeVertexNormals()
    const m = new UnlitMaterial({ map: halo, color: new Color(1, 0.42, 0.12), transparent: true, blending: AdditiveBlending, depthWrite: false })
    const mesh = new Mesh(g, m)
    mesh.renderOrder = 2
    root.add(mesh)
    return m
  })
  const sparks = glows(root, tips, 0.42, 0.5, 0xffa347)
  let shown = -1
  return (t: number, x: number, z: number, night: number) => {
    const d = Math.hypot(yard.x0 + 6 - x, yard.aisle - z)
    root.visible = d < 95
    if (!root.visible) return
    if (shown !== vigil.now) {
      shown = vigil.now
      mine.forEach((g, i) => (g.visible = i < shown))
    }
    // Each third of the flames wavers in its own time.
    sheen.forEach((m, i) => {
      const breath = 1 + 0.05 * Math.sin(t * (5.1 + i) + i * 2) + 0.04 * Math.sin(t * (11.3 - 2 * i) + i)
      m.opacity = (0.2 + 0.4 * night) * breath
    })
    sparks.material.opacity = 0.2 + 0.34 * night
    const burn = 1.1 + 0.9 * night
    for (const { color } of [cups.white, cups.red]) Object.assign(color, { r: burn, g: burn, b: burn })
  }
}
