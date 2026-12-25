import {
  BufferAttribute,
  Color,
  Group,
  ConeGeometry,
  Geometry,
  Euler,
  Matrix4,
  Mesh,
  PlaneGeometry,
  SurfaceMaterial,
  UnlitMaterial,
  type Scene,
} from '../engine/index.ts'
import { Step, freight } from '../errands.ts'
import { snow, type Grounds } from '../grounds.ts'
import { chat, houseAt, inward, obstruct, outward, plans, street, streetTargets, visiting, type Look, type Plan, type Pose } from '../interiors.ts'
import { ease, isleSnow, laneOffset, road, roadDistance, signal, village } from '../region.ts'
import {
  cars,
  facing,
  plates,
  houses,
  koskelaSign,
  lamps,
  letterbox,
  sill,
  tannenbaum,
  tower,
  type Coat,
  type House,
} from '../village.ts'
import type { Weather } from '../weather.ts'
import { car, socketPost } from './car.ts'
import { figure, rehearse, singersStar, snowScoop, type Figure, type Pause } from './figure.ts'
import { parcels, shelves } from './freight.ts'
import { vapor } from './hearth.ts'
import { interiors, type Opening } from './interior.ts'
import { memorial, settleGraves } from '../graveyard.ts'
import { graveyard } from './graveyard.ts'
import { kickSled, lacquer } from './kicksled.ts'
import { lodging } from './lodging.ts'
import { Batch, glow, half, light, painted, sequence, tau, type Mat, type Palette } from './kit.ts'
import { icicle } from './icicle.ts'
import { drift } from './porch.ts'
import { roofSnow } from './roofsnow.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'
import { mound, spills, wear } from './streetlife.ts'


// Build in a convenient frame, then set the parts down where they belong.
function set(into: Batch, part: Batch, x: number, y: number, z: number, turn = 0, tilt = 0) {
  const m = new Matrix4().makeRotationFromEuler(new Euler(tilt, turn, 0, 'YXZ')).setPosition(x, y, z)
  for (const [mat, list] of part.pieces)
    for (const g of list) {
      g.applyMatrix4(m)
      if (!into.pieces.has(mat)) into.pieces.set(mat, [])
      into.pieces.get(mat)!.push(g)
    }
  part.pieces.clear()
}

// The ground of the village has its own, finer mesh. Houses darken the snow
// along their walls.
function ground(mat: Mat) {
  const { x0, x1, z0, z1 } = village
  const cols = 220,
    rows = 210
  // The rows gather along the street, where tyres and plough leave edges.
  const across = (t: number) => {
    const u = t * rows
    return u < 62 ? z0 + (32 - z0) * (u / 62) : u < 132 ? 32 + (16 * (u - 62)) / 70 : 48 + ((z1 - 48) * (u - 132)) / (rows - 132)
  }
  const n = (cols + 1) * (rows + 1)
  const pos = new Float32Array(3 * n),
    color = new Float32Array(3 * n),
    uv = new Float32Array(2 * n),
    index = new Uint32Array(cols * rows * 6)
  const rnd = sequence(5519)
  let c = 0
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i
      const x = x0 + ((x1 - x0) * i) / cols,
        z = across(j / rows)
      const { y, path, shade } = settledSnow(x, z, track(x, z), rnd())
      const rim = Math.min(x1 - x, z - z0, z1 - z)
      let wall = 9
      for (const h of houses) {
        const [s, q] = facing(h.turn)
        const dx = x - h.x,
          dz = z - h.z
        const across = Math.abs(dx * q - dz * s) - h.w / 2,
          along = Math.abs(dx * s + dz * q) - h.d / 2
        wall = Math.min(wall, Math.max(across, along))
      }
      pos.set([x, y - 0.35 * ease(1 - rim / 2.4), z], 3 * k)
      uv.set([x * 0.42, z * 0.42], 2 * k)
      // Two worn wheel tracks in each direction of the packed road.
      const lane = laneOffset(x, z)
      const rut = Math.exp(-(((lane - 0.62) / 0.2) ** 2)) + 0.7 * Math.exp(-(((lane - 1.62) / 0.2) ** 2))
      const worn = lane < 2.3 ? 0.22 * rut * (0.75 + 0.25 * Math.sin(x * 0.7 + z)) + 0.05 : 0
      pos[3 * k + 1] -= 0.035 * rut * Number(lane < 2.3)
      const a = (1 - worn) * (0.58 + 0.42 * ease((wall + 0.1) / 1.5)) * (0.98 + 0.03 * rnd() - path * (0.05 + 0.06 * rnd())) * shade
      color.set([a * (1 - 0.08 * path), a, a * (1 + 0.05 * path)], 3 * k)
      if (i === cols || j === rows) continue
      const l = k + cols + 1
      index.set([k, l, k + 1, k + 1, l, l + 1], c)
      c += 6
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.index = new BufferAttribute(index, 1)
  g.computeVertexNormals()
  const mesh = new Mesh(g, mat)
  mesh.renderOrder = 1
  mesh.receiveShadow = true
  const { g: strip, m } = wear(g, cols, rows)
  const used = new Mesh(strip, m)
  used.renderOrder = 2
  used.receiveShadow = true
  return [mesh, used]
}

// Lit rooms behind glass: curtains, a plant or the electric candle arch that
// stands in every Finnish window in December.
function rooms() {
  // Three households: warm lamps, a bright kitchen, dim light behind green paper.
  const tones = [
    ['#d98c41', '#efaa58', '#8a4a20', '#fff0c4d0', '#7a451f70', '#5e341a80'],
    ['#d8b98a', '#f1d9ae', '#a5805a', '#fffbe8e0', '#8d7a6470', '#6f7f7a80'],
    ['#8d6a34', '#b98d4a', '#54371c', '#ffdc9ac0', '#3d2a1670', '#7a2f2280'],
  ]
  const draw = (kind: number, home: number) =>
    painted(192, 224, (c) => {
      const rnd = sequence(300 + kind + 40 * home)
      const dark = kind === 3
      const [high, middle, low, bright, wood, frame] = tones[home]
      const wall = c.createLinearGradient(0, 0, 0, 224)
      wall.addColorStop(0, dark ? '#10151f' : high)
      wall.addColorStop(0.45, dark ? '#1b2431' : middle)
      wall.addColorStop(1, dark ? '#0c1119' : low)
      c.fillStyle = wall
      c.fillRect(0, 0, 192, 224)
      if (!dark) {
        const lamp = c.createRadialGradient(96 + 34 * (home - 1), 60 - 12 * home, 4, 96 + 34 * (home - 1), 60 - 12 * home, 120)
        lamp.addColorStop(0, bright)
        lamp.addColorStop(1, bright.slice(0, 7) + '00')
        c.fillStyle = lamp
        c.fillRect(0, 0, 192, 224)
        // A cupboard and a picture on the far wall.
        const flip = (kind === 1) !== (home === 1)
        c.filter = 'blur(1.6px)'
        c.fillStyle = wood
        c.fillRect(flip ? 18 : 118, 112 - 26 * (home === 2 ? 1 : 0), 54 + 14 * home, 140)
        c.fillStyle = frame
        if (home === 1) for (let i = 0; i < 9; i++) c.fillRect(112 + i * 7, 92 - 10 * rnd(), 4 + 2 * rnd(), 18)
        else c.fillRect(flip ? 118 : 34, 66, 34, 28)
        // The shade of the lamp over the table.
        const lx = 96 + 34 * (home - 1)
        c.fillStyle = home === 1 ? '#fffaf0' : '#ffe9b8'
        c.beginPath()
        c.moveTo(lx - 7, 44 - 12 * home)
        c.lineTo(lx + 7, 44 - 12 * home)
        c.lineTo(lx + 19, 62 - 12 * home)
        c.lineTo(lx - 19, 62 - 12 * home)
        c.fill()
        c.filter = 'none'
      }
      for (const side of [0, 1])
        for (let i = 0; i < 26; i++) {
          const x = side ? 192 - i : i
          const fold = 0.5 + 0.5 * Math.sin(i * 1.1 + side)
          c.fillStyle = dark ? `rgba(70,80,96,${0.3 + 0.3 * fold})` : `rgba(${225 + 30 * fold},${170 + 50 * fold},${110 + 50 * fold},.86)`
          c.fillRect(x, 0, 1.2, 224 - 10 * Math.sin(i * 0.3))
        }
      c.fillStyle = dark ? '#3a4454' : '#f7d49b'
      c.fillRect(0, 0, 192, 17)
      if (kind === 0) {
        c.strokeStyle = '#4b2812'
        c.lineWidth = 5
        c.beginPath()
        c.moveTo(48, 212)
        c.lineTo(96, 158)
        c.lineTo(144, 212)
        c.stroke()
        for (let i = -3; i <= 3; i++) {
          const x = 96 + i * 15,
            y = 154 + Math.abs(i) * 17
          c.fillStyle = '#fff3d6'
          c.fillRect(x - 2, y - 15, 4, 18)
          const flame = c.createRadialGradient(x, y - 20, 0, x, y - 20, 13)
          flame.addColorStop(0, '#ffffff')
          flame.addColorStop(0.3, '#ffeeb0e0')
          flame.addColorStop(1, '#ffc86000')
          c.fillStyle = flame
          c.fillRect(x - 14, y - 34, 28, 28)
        }
      }
      if (kind === 1) {
        c.fillStyle = '#4a2413'
        c.fillRect(78, 192, 34, 32)
        for (let i = 0; i < 26; i++) {
          c.fillStyle = i % 5 ? '#2c3a1c' : '#a3261d'
          c.beginPath()
          c.ellipse(95 + 34 * (rnd() - 0.5), 178 - 36 * rnd(), 9, 4, rnd() * 3, 0, tau)
          c.fill()
        }
      }
      // Frost creeps up from the sill.
      const frost = c.createLinearGradient(0, 224, 0, 168)
      frost.addColorStop(0, '#dcebff90')
      frost.addColorStop(1, '#dcebff00')
      c.fillStyle = frost
      c.fillRect(0, 168, 192, 56)
    })
  return [0, 1, 2].flatMap((home) => [0, 1, 2, 3].map((k) => new UnlitMaterial({ map: draw(k, home) })))
}

function board(text: string, w: number, ink: string, base: string) {
  const map = painted(1024, 160, (c) => {
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 160)
    c.strokeStyle = ink
    c.lineWidth = 5
    c.strokeRect(12, 12, 1000, 136)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = 'bold 98px Georgia'
    c.fillText(text, 512, 114, 940)
  })
  map.anisotropy = 4
  return { g: new PlaneGeometry(w, w * 0.156), m: new SurfaceMaterial({ map, roughness: 0.7 }) }
}

export function koskela(scene: Scene, p: Palette, grounds: Grounds, soil: Mat) {
  for (const m of ground(soil)) scene.add(m)
  const rnd = sequence(90217)
  // Paint covers the colour of the timber. Rain and frost leave pale streaks.
  const grain = sequence(4483)
  // The village was laid out behind these draws; keep every house as it is.
  for (let i = 0; i < 5400; i++) rnd()
  const weathered = painted(1024, 512, (c) => {
    c.fillStyle = '#e2e2e2'
    c.fillRect(0, 0, 1024, 512)
    // Streaks leaving on one side return on the other, so the boards join.
    const streak = (x: number, y: number, l: number, thick: number, ink: string) => {
      c.fillStyle = ink
      for (const o of [0, -1024]) c.fillRect(x + o, y, l, thick)
    }
    for (let i = 0; i < 70; i++) {
      const v = 185 + 60 * grain()
      streak(grain() * 1024, grain() * 512, 200 + 500 * grain(), 4 + 14 * grain(), `rgba(${v},${v},${v},.1)`)
    }
    // Late wood stands proud of the paint in fine, long lines.
    for (let i = 0; i < 3400; i++) {
      const v = grain() < 0.5 ? 120 + 50 * grain() : 235 + 20 * grain()
      streak(grain() * 1024, grain() * 512, 60 + 330 * grain(), 0.5 + 0.7 * grain(), `rgba(${v},${v},${v * 1.01},${0.07 + 0.13 * grain()})`)
    }
    // Dry cracks and a few knots that show through every coat.
    for (let i = 0; i < 46; i++) streak(grain() * 1024, grain() * 512, 30 + 120 * grain(), 0.55, `rgba(52,50,48,${0.25 + 0.3 * grain()})`)
    for (let i = 0; i < 6; i++) {
      const x = 40 + 940 * grain(),
        y = 20 + 470 * grain(),
        r = 3 + 3 * grain()
      for (let k = 3; k; k--) {
        c.strokeStyle = 'rgba(110,106,102,.13)'
        c.lineWidth = 1.3
        c.beginPath()
        c.ellipse(x, y, r * (1 + k * k * 0.9), r * (0.5 + k * 0.22), 0.05 * (grain() - 0.5), 0, 7)
        c.stroke()
      }
      c.fillStyle = 'rgba(96,92,88,.26)'
      c.beginPath()
      c.ellipse(x, y, r * 1.3, r * 0.6, 0, 0, 7)
      c.fill()
    }
  })
  weathered.anisotropy = 8
  weathered.wrapS = weathered.wrapT = p.snow.map!.wrapS
  const shade = (color: string) =>
    new SurfaceMaterial({ color, map: weathered, bumpMap: weathered, bumpScale: 0.0035, roughness: 0.82 })
  const coats: Record<Coat, Mat> = {
    red: shade('#7d2a20'),
    ochre: shade('#c08f45'),
    cream: shade('#d9ceb4'),
    blue: shade('#5f7f92'),
    green: shade('#6b8068'),
    grey: p.dark.clone(),
  }
  const trim = shade('#f4efe2'),
    doorCoat = shade('#2f4a42'),
    needles = shade('#24402a'),
    // Untreated timber turns silver out here.
    grey = shade('#6b625a'),
    // Poles have stood in the weather for decades: dry cracks run up them.
    pole = new SurfaceMaterial({ color: '#837a72', map: p.ash.map, bumpMap: p.ash.map, bumpScale: 0.03, roughness: 0.9 }),
    tar = p.carbon,
    glass = rooms()
  const furnish = interiors(p)
  const make = parcels((color) => new SurfaceMaterial({ color, map: p.linen.map, bumpMap: p.linen.map, bumpScale: 0.004, roughness: 0.95 }))
  type Home = { plan: Plan; base: Group; leaves: { group: Group; turn: number }[]; angle: number; openings: Opening[]; room?: Group; fire?: (t: number) => void; stock?: () => void; people: { figure: Figure; index: number }[]; queued?: boolean }
  const residences: Home[] = []

  const spill = spills(),
    halos = new Batch()
  function pane(b: Batch, w: number, h: number, kind: number, dark: boolean, home = 0) {
    b.add(new PlaneGeometry(w, h), glass[kind + 4 * home], 0, 0, 0.032)
    const frame = dark ? grey : trim
    for (const s of [-1, 1]) {
      b.board(frame, (s * (w + 0.11)) / 2, 0, 0.045, 0.13, h + 0.26, 0.07)
      b.board(frame, 0, (s * (h + 0.11)) / 2, 0.047, w + 0.24, 0.13, 0.075)
    }
    b.box(frame, 0, 0, 0.042, 0.045, h, 0.03)
    b.box(frame, 0, h * 0.17, 0.042, w, 0.045, 0.03)
    b.board(frame, 0, -h / 2 - 0.13, 0.1, w + 0.3, 0.05, 0.16)
    b.board(p.snow, 0, -h / 2 - 0.075, 0.105, w + 0.26, 0.075, 0.13, 0.03)
    b.board(p.snow, 0, h / 2 + 0.135, 0.075, w + 0.24, 0.05, 0.09, 0.02)
  }

  function build(into: Batch, h: House) {
    const b = new Batch(),
      part = new Batch()
    const wall = coats[h.coat]
    const front = h.gable === 'front'
    // The roof frame has its ridge along z.
    const span = front ? h.w : h.d,
      long = front ? h.d : h.w
    const pitch = h.pitch ?? 0.56,
      peak = (span / 2) * Math.tan(pitch)
    const foot = 0.32,
      top = foot + h.h
    b.box(p.rock, 0, foot / 2 - 0.3, 0, span + 0.06, foot + 0.6, long + 0.06)
    for (const s of [-1, 1]) {
      const gable = new PlaneGeometry(span, peak)
      const v = gable.attributes.position,
        uv = gable.attributes.uv
      for (let i = 0; i < v.count; i++) {
        if (v.getY(i) > 0) v.setXYZ(i, 0, v.getY(i), 0)
        uv.setXY(i, (v.getY(i) + peak) / 1.55, v.getX(i) / 0.87)
      }
      b.add(gable, wall, 0, top + peak / 2, (s * long) / 2 + 0.001 * s, 0, s < 0 ? Math.PI : 0)
      for (const e of [-1, 1]) b.board(h.kind === 'barn' ? grey : trim, (s * span) / 2, foot + h.h / 2, (e * long) / 2, 0.17, h.h, 0.17, 0.01)
      // Slope, verge boards and the winter's snow on top.
      const over = 0.5,
        reach = (span / 2 + over) / Math.cos(pitch),
        mx = (s * (span / 2 + over)) / 2,
        my = top + peak - ((span / 2 + over) / 2) * Math.tan(pitch) + 0.07
      b.box(tar, mx, my, 0, reach, 0.11, long + 2 * over, 0, 0, -s * pitch)
      for (const e of [-1, 1])
        b.box(h.kind === 'barn' ? grey : trim, mx, my - 0.05, e * (long / 2 + over), reach, 0.2, 0.045, 0, 0, -s * pitch)
      b.box(h.kind === 'barn' ? grey : trim, s * (span / 2 + over - 0.03), top - over * Math.tan(pitch) + 0.02, 0, 0.045, 0.18, long + 2 * over)
      const thick = h.kind === 'church' ? 0.2 : 0.36
      b.add(
        roofSnow(reach + 0.12, thick, long + 2 * over + 0.12, s, h.x + s, 0.47, 26),
        p.snow,
        mx + s * Math.sin(pitch) * (thick / 2 + 0.03),
        my + Math.cos(pitch) * (thick / 2 + 0.03),
        0,
        0,
        0,
        -s * pitch,
      )
      // Snow that slid off the eaves lies along the walls.
      drift(b, p, s * (span / 2 + 0.75), -0.02, 0, long * 0.94, 0.5, 0.3, half, 0, h.x * 0.7 + s)
      // The wind packs snow against the back wall and hides the footing.
      if (s < 0 || h.kind === 'barn') drift(b, p, 0, -0.04, s * (long / 2 + 0.2), span * 0.96, 0.62, 0.42, 0, 0, h.z * 0.6 + s)
      // Warm rooms melt the roof from below. The water freezes at the eaves,
      // in groups where the most of it runs.
      if (h.kind !== 'barn') {
        const ice = sequence(Math.round(Math.abs(h.x * 31 + h.z * 17)) + 7 + s)
        for (let i = 0; i < long * 5; i++) {
          const z = (ice() - 0.5) * (long + 0.8)
          const wet = Math.max(0, Math.sin(z * 2.1 + h.x + s) * 0.6 + Math.sin(z * 0.8 + h.z) * 0.55)
          const length = 0.04 + (0.1 + 0.78 * wet) * ice() ** 1.5
          // None in front of the door, where the canopy catches the drops.
          if (!front && Math.abs(Math.abs(z) - Math.abs(h.door)) < 1.5) continue
          if (length > 0.06) icicle(b, p, s * (span / 2 + over - 0.02 + 0.02 * ice()), top - over * Math.tan(pitch) - 0.06, z, length, 1.7)
        }
      }
    }
    if (h.kind !== 'barn') {
      const cx = span * 0.16,
        base = top + peak - cx * Math.tan(pitch)
      const cz = long * (h.kind === 'church' ? -0.3 : 0.14)
      b.box(p.fieldstone, cx, base + 0.35, cz, 0.62, 1.7, 0.62)
      b.board(p.rock, cx, base + 1.22, cz, 0.76, 0.1, 0.76)
      b.board(p.snow, cx, base + 1.31, cz, 0.72, 0.13, 0.72, 0.05)
    }
    // Turn the finished body so that +z is the front.
    const body = new Batch()
    set(body, b, 0, 0, 0, front ? 0 : half)
    const face = h.d / 2,
      storeys = h.h > 4.6 ? 2 : 1
    const openings: Opening[] = []
    const place = (w: number, tall: number, u: number, y: number, side: number, kind: number) => {
      // Nobody sits in the dark at the café.
      if (h.id === 'cafe' && kind === 3) kind = 1
      openings.push({ side, u, y, w, h: tall, kind })
      const home = h.kind === 'church' ? 0 : h.kind === 'shop' ? 1 : Math.floor(3 * Math.abs(Math.sin(h.x * 3.1 + u * 5.7 + y * 2.3 + side)))
      pane(part, w, tall, kind, h.kind === 'barn', home)
      if (kind !== 3 && y < foot + 3) {
        // The room shines out on the snow.
        const [lx, lz, q] = side === 0 ? [u, face, 0] : side === 2 ? [-u, -face, 2] : side === 1 ? [h.w / 2, u, 1] : [-h.w / 2, u, 3]
        const a = h.turn * half
        spill.window(halos, h.x + lx * Math.cos(a) + lz * Math.sin(a), h.z - lx * Math.sin(a) + lz * Math.cos(a), a + q * half, w, (q % 2 === 1) === front)
      }
      if (side === 0) set(body, part, u, y, face)
      else if (side === 2) set(body, part, -u, y, -face, Math.PI)
      else set(body, part, (side === 1 ? 1 : -1) * (h.w / 2), y, u, side === 1 ? half : -half)
    }
    const pick = () => [0, 1, 2, 0, 3, 2][Math.floor(rnd() * 5.99)]
    if (h.kind === 'barn') {
      for (const s of [-1, 1]) {
        body.board(grey, s * 0.62, foot + 1.1, face + 0.05, 1.2, 2.2, 0.07)
        body.board(p.dark, s * 0.62, foot + 1.1, face + 0.1, 1.5, 0.13, 0.05, 0.01, 0, 0, s * 0.95)
        body.board(p.iron, s * 0.14, foot + 1.15, face + 0.12, 0.05, 0.2, 0.05)
      }
      place(0.7, 0.6, -h.w / 2 + 1.1, foot + 1.9, 0, 3)
    } else if (h.kind === 'church') {
      for (const side of [1, 3]) for (const u of [-4.6, -1.6, 1.4, 4.4]) place(1.0, 2.7, u, foot + 2.7, side, 2)
      const t = tower,
        high = 9.4,
        mid = face + t / 2
      body.box(p.rock, 0, 0, mid, t + 0.08, 0.7, t + 0.08)
      shell(body, wall, t, high, t, foot, mid, { door: [h.door, 1.5], back: [0, 1.6] })
      for (let i = 0; i < 11; i++) {
        const x = -t / 2 + 0.17 + i * 0.327
        for (const s of [-1, 1]) {
          // Leave the door and the passage to the nave open.
          const low = Math.abs(x) < 0.84 ? (s > 0 ? sill + 2.1 : sill + 2.45) : foot
          body.box(wall, x, (low + foot + high) / 2, mid + (s * t) / 2, 0.055, foot + high - low, 0.036)
          body.box(wall, (s * t) / 2, foot + high / 2, mid + x, 0.036, high, 0.055)
        }
      }
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) body.board(trim, (sx * t) / 2, foot + high / 2, mid + (sz * t) / 2, 0.22, high, 0.22, 0.01)
      for (const y of [foot + 5.7, foot + high]) body.board(trim, 0, y, mid, t + 0.5, 0.2, t + 0.5, 0.02)
      body.board(p.snow, 0, foot + high + 0.15, mid, t + 0.44, 0.13, t + 0.44, 0.05)
      // Louvres of the bell chamber on all four sides.
      for (let q = 0; q < 4; q++) {
        part.box(p.black, 0, 0, 0.02, 1.2, 1.9, 0.03)
        for (let i = 0; i < 9; i++) part.box(grey, 0, -0.84 + i * 0.21, 0.07, 1.2, 0.03, 0.14, 0.6)
        for (const s of [-1, 1]) part.board(trim, s * 0.66, 0, 0.06, 0.13, 2.1, 0.09)
        part.board(trim, 0, 1.02, 0.07, 1.5, 0.14, 0.11)
        const a = q * half
        set(body, part, (Math.sin(a) * t) / 2, foot + 7.6, mid + (Math.cos(a) * t) / 2, a)
      }
      const spire = new ConeGeometry(t * 0.76, 6.4, 4)
      spire.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 4))
      body.add(spire, tar, 0, foot + high + 3.3, mid)
      body.pole(p.brass, 0, foot + high + 7.1, mid, 0.035, 1.5)
      body.box(p.brass, 0, foot + high + 7.4, mid, 0.62, 0.07, 0.07)
      body.oval(p.brass, 0, foot + high + 6.5, mid, 0.13, 0.13, 0.13)
      pane(part, 0.8, 1.5, 3, false)
      set(body, part, 0, foot + 4.1, mid + t / 2)
    } else {
      for (let s = 0; s < storeys; s++) {
        const y = foot + 1.62 + s * 2.45
        if (h.kind === 'shop') {
          for (const u of [-4.9, -2.7, 2.7, 4.9]) place(1.9, 1.75, u, y, 0, u === 2.7 ? 1 : 2)
        } else {
          const n = h.w > 6 ? [-h.w / 2 + 1.5, h.w / 2 - 1.5] : [-h.w / 2 + 1.05]
          for (const u of n) place(h.w > 6 ? 1.25 : 0.7, h.w > 6 ? 1.35 : 0.7, u, y, 0, pick())
          if (s) place(1.0, 1.35, 0, y, 0, 0)
        }
        if (h.w > 6) {
          for (const u of [-1.7, 1.7]) for (const side of [1, 3]) place(1.05, 1.3, u, y, side, pick())
          for (const u of [-h.w / 4, h.w / 4]) place(1.05, 1.3, u, y, 2, pick())
        }
      }
      // A small window under the ridge.
      if (h.w > 6) for (const side of [1, 3]) place(0.62, 0.72, 0, top + peak * 0.36, side, rnd() < 0.5 ? 2 : 3)
    }
    // The outer skin only shows from outside. From within one looks through
    // it, past the panes, into the real evening.
    shell(body, wall, h.w, h.h, h.d, foot, 0, h.kind === 'barn' ? {} : h.kind === 'church' ? { door: [0, 1.6] } : { door: [h.door, plans.get(h.id)!.door.wide] })
    for (let q = 0; q < 4; q++) {
      const length = q % 2 ? h.d : h.w,
        deep = q % 2 ? h.w : h.d
      const gabled = (q % 2 === 0) === front
      for (let c = -length / 2 + 0.17; c < length / 2; c += 0.34) {
        // Battens stop at the casing of every window.
        const tall = h.h + (gabled ? peak * (1 - Math.abs(c) / (span / 2)) : 0)
        const gaps = openings.filter((o) => o.side === q && Math.abs(c - (q === 2 ? -o.u : o.u)) < o.w / 2 + 0.05).map((o) => [o.y - o.h / 2, o.y + o.h / 2])
        if (q === 0 && h.kind !== 'barn' && Math.abs(c - h.door) < (h.kind === 'church' ? 0.84 : plans.get(h.id)!.door.wide / 2 + 0.06)) gaps.push([foot, sill + (h.kind === 'church' ? 2.45 : 2.12)])
        gaps.sort((a, b) => a[0] - b[0])
        let from = foot
        for (const [a, e] of [...gaps, [foot + tall, foot + tall]]) {
          if (a - from > 0.03) {
            const y = (from + a) / 2
            if (q % 2) body.box(wall, ((q === 1 ? 1 : -1) * deep) / 2, y, c, 0.036, a - from, 0.055)
            else body.box(wall, c, y, ((q === 0 ? 1 : -1) * deep) / 2, 0.055, a - from, 0.036)
          }
          from = Math.max(from, e)
        }
      }
    }
    if (h.kind !== 'barn') {
      // Door, step, canopy and an outdoor lamp.
      const z = face + (h.kind === 'church' ? tower : 0),
        u = h.door
      const wide = h.kind === 'church' || h.kind === 'shop' ? 1.5 : 1
      const plan = plans.get(h.id)!
      const base = new Group()
      base.position.set(h.x, h.y, h.z)
      base.rotation.y = h.turn * half
      scene.add(base)
      const leaves = (wide > 1.2 ? [-1, 1] : [-1]).map((s) => {
        const l = new Batch(),
          size = wide > 1.2 ? wide / 2 : wide,
          c = (-s * size) / 2
        l.board(doorCoat, c, sill + 1.04, 0, size - 0.002, 2.078, 0.06)
        for (const f of [-1, 1]) {
          for (const e of size > 0.9 ? [-1, 1] : [0]) for (const j of [0.55, 1.5]) l.board(doorCoat, c + e * size * 0.23, sill + j, f * 0.036, size * (e ? 0.34 : 0.66), 0.72, 0.024, 0.01)
          l.board(p.brass, -s * (size - 0.11), sill + 1.02, f * 0.06, 0.13, 0.03, 0.05, 0.01)
        }
        // A wreath for Christmas.
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * tau,
            r = 0.17
          l.oval(needles, c + r * Math.sin(a), sill + 1.52 + r * Math.cos(a), 0.06, 0.05, 0.05, 0.035, 6)
          if (i % 5 === 0) l.oval(p.fabric, c + r * Math.sin(a), sill + 1.52 + r * Math.cos(a), 0.1, 0.018, 0.018, 0.018, 6)
        }
        const group = l.finish(base, false)
        group.position.set(u + (s * wide) / 2, 0, z - 0.05)
        return { group, turn: -s }
      })
      residences.push({ plan, base, leaves, angle: 0, openings, people: [] })
      for (const s of [-1, 1]) {
        body.board(trim, u + s * (wide / 2 + 0.07), sill + 1.06, z + 0.05, 0.14, 2.24, 0.1)
        const px = u + s * (wide / 2 + 0.42)
        body.board(grey, px, 1.32, z + 1.16, 0.11, 2.4, 0.11)
        body.board(grey, px, 2.52, z + 0.58, 0.09, 0.11, 1.3)
      }
      body.board(trim, u, sill + 2.16, z + 0.055, wide + 0.3, 0.15, 0.11)
      body.board(grey, u, sill - 0.09, z + 0.65, wide + 1, 0.12, 1.3)
      body.board(grey, u, sill - 0.27, z + 1.45, wide + 0.7, 0.06, 0.34)
      // Boards close the porch down to the snow.
      body.board(grey, u, sill - 0.5, z + 1.25, wide + 0.96, 0.76, 0.03)
      body.board(grey, u, sill - 0.62, z + 1.56, wide + 0.66, 0.66, 0.03)
      for (const s of [-1, 1]) {
        body.board(grey, u + s * (wide / 2 + 0.47), sill - 0.5, z + 0.64, 0.03, 0.76, 1.24)
        body.board(grey, u + s * (wide / 2 + 0.32), sill - 0.6, z + 1.43, 0.035, 0.66, 0.3)
      }
      body.board(p.snow, u - wide / 2 - 0.22, sill + 0.005, z + 0.7, 0.44, 0.1, 1.1, 0.04)
      body.board(tar, u, 2.72, z + 0.64, wide + 1.3, 0.09, 1.5, 0.01, 0, 0.16)
      body.board(p.snow, u, 2.86, z + 0.64, wide + 1.34, 0.21, 1.54, 0.09, 0, 0.16)
      const lx = u + wide / 2 + 0.3
      body.board(p.iron, lx, sill + 1.82, z + 0.06, 0.08, 0.2, 0.08)
      body.oval(p.filament, lx, sill + 1.8, z + 0.15, 0.05, 0.08, 0.05, 8)
      if (h.sign) {
        const w = h.kind === 'shop' ? 5.2 : h.sign.length > 6 ? 3 : 2
        const { g, m } = board(h.sign, w, h.coat === 'blue' ? '#fff1cf' : '#ffe9bd', h.coat === 'blue' ? '#263d4c' : '#5b251d')
        const y = foot + h.h - (h.kind === 'shop' ? 0.35 : 0.52)
        const at = h.kind === 'shop' ? 0 : u
        body.board(grey, at, y, z + 0.07, w + 0.12, w * 0.156 + 0.12, 0.08)
        body.add(g, m, at, y, z + 0.115)
        body.board(p.snow, at, y + w * 0.078 + 0.1, z + 0.09, w + 0.14, 0.08, 0.15, 0.03)
      }
    }
    set(into, body, h.x, h.y, h.z, h.turn * half)
    const side = h.turn % 2 === 1
    if (h.kind === 'barn') grounds.scatter(h.x, h.z, side ? h.d : h.w, side ? h.w : h.d)
    else obstruct(grounds, plans.get(h.id)!)
  }

  // Four walls that face outwards, with a gap for the door.
  function shell(b: Batch, m: Mat, w: number, tall: number, d: number, foot: number, z: number, gaps: { door?: number[]; back?: number[] }) {
    const face = (c: number, y: number, wide: number, high: number, q: number) => {
      const g = new PlaneGeometry(wide, high),
        uv = g.attributes.uv,
        at = g.attributes.position
      // The cladding stands upright, and so does its grain.
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ((at.getY(i) + y) * 1.4) / 2, (at.getX(i) + c) * 0.9)
      const a = q * half,
        out = (q % 2 ? w : d) / 2
      b.add(g, m, Math.sin(a) * out + Math.cos(a) * c, y, z + Math.cos(a) * out - Math.sin(a) * c, 0, a)
    }
    for (let q = 0; q < 4; q++) {
      const wide = q % 2 ? d : w
      const gap = q === 0 ? gaps.door : q === 2 ? gaps.back : undefined
      if (!gap) {
        face(0, foot + tall / 2, wide, tall, q)
        continue
      }
      const [u, open] = gap,
        top = sill + (open === 1.6 ? 2.4 : 2.08)
      face((-wide / 2 + u - open / 2) / 2, (foot + top) / 2, wide / 2 + u - open / 2, top - foot, q)
      face((wide / 2 + u + open / 2) / 2, (foot + top) / 2, wide / 2 - u - open / 2, top - foot, q)
      face(0, (top + foot + tall) / 2, wide, foot + tall - top, q)
    }
  }

  function park(b: Batch, { x, z, yaw, paint, body, post }: (typeof cars)[0], seed: number) {
    const c = new Batch(),
      sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    car(c, p, body, paint, seed)
    // The wheels follow the slope and have sunk in a little.
    const [nose, tail] = [1.38, -1.3].map((k) => snow(x + sin * k, z + cos * k))
    set(b, c, x, (nose + tail) / 2 - 0.075, z, yaw, -Math.atan((nose - tail) / 2.68))
    const s = Math.abs(sin),
      q = Math.abs(cos)
    grounds.scatter(x, z, 1.8 * q + 4.5 * s, 1.8 * s + 4.5 * q).tall = 1.5
    if (!post) return
    // The cable hangs from the socket to the grille.
    const y = snow(...post)
    const stand = new Batch()
    socketPost(stand, p)
    const fx = x + sin * 2.29,
      fz = z + cos * 2.29,
      fy = nose + 0.55
    set(b, stand, post[0], y, post[1], Math.atan2(fx - post[0], fz - post[1]))
    grounds.scatter(post[0], post[1], 0.26).post = true
    const at = (t: number): [number, number, number] => {
      const px = post[0] + (fx - post[0]) * t,
        pz = post[1] + (fz - post[1]) * t
      return [px, Math.max(snow(px, pz) + 0.015, y + 1 + (fy - y - 1) * t - 3.2 * t * (1 - t)), pz]
    }
    for (let i = 0; i < 14; i++) b.stick(p.black, at(i / 14), at((i + 1) / 14), 0.008, 0.008, 6)
  }

  const quarters = [new Batch(), new Batch(), new Batch(), new Batch(), new Batch()]
  const quarter = (x: number, _z?: number) => quarters[x < 0 ? 0 : x < 95 ? 1 : x < 149 ? 2 : x < 207 ? 3 : 4]
  for (const h of houses) build(quarter(h.x, h.z), h)
  cars.forEach((c, i) => park(quarter(c.x, c.z), c, i * 1.9 + 1))

  // Street lamps on wooden poles, with a small cap of snow.
  const bulbs: { x: number; y: number; z: number; halo: ReturnType<typeof glow>; power?: number }[] = lamps.map(([x, z]) => {
    const b = quarter(x, z),
      y = snow(x, z)
    const village = x > 149,
      h = village ? 4.7 : 3.4
    const toward = village ? (Math.abs(z - 40) < 8 ? Math.sign(40 - z) : 0) : 1
    const dx = toward ? 0 : Math.sign(216 - x)
    b.shaft(pole, x, y + h / 2 - 0.3, z, 0.105, h + 0.6, 0, 0, 0.075, 10)
    b.shaft(p.snow, x - 0.011, y + h / 2 - 0.5, z - 0.013, 0.09, h, 0, 0, 0.0615, 14)
    b.oval(p.snow, x - 0.03, y - 0.01, z - 0.03, 0.36, 0.13, 0.33, 18)
    b.stick(p.iron, [x, y + h - 0.25, z], [x + dx * 1.05, y + h + 0.12, z + toward * 1.05], 0.03, 0.026, 8)
    const lx = x + dx * 1.1,
      lz = z + toward * 1.1,
      ly = y + h + 0.05
    b.pole(p.iron, lx, ly + 0.05, lz, 0.23, 0.13, 0, 0, 0.09, 18)
    b.oval(p.filament, lx, ly - 0.05, lz, 0.1, 0.09, 0.1, 10)
    b.oval(p.snow, lx, ly + 0.13, lz, 0.17, 0.08, 0.17, 12)
    mound(b, soil, x, z, 0.75, 0.15)
    spill.lamp(halos, lx, lz, village ? 6.4 : 5)
    grounds.scatter(x, z, 0.24).post = true
    const halo = glow(scene, lx, ly - 0.05, lz, 1.9, 0.5, 0xffb060)
    return { x: lx, y: ly - 0.25, z: lz, halo }
  })
  // Marker sticks show the edges of the road to the snow plough.
  for (const line of road.slice(0, 1))
    for (let j = 1; j < line.length; j++) {
      const [u, v] = line[j - 1],
        [a, c] = line[j]
      const len = Math.hypot(a - u, c - v)
      for (let d = 5; d < len; d += 12)
        for (const s of [-1, 1]) {
          const x = u + ((a - u) * d) / len - (s * 2.75 * (c - v)) / len,
            z = v + ((c - v) * d) / len + (s * 2.75 * (a - u)) / len
          if (x > 172 || roadDistance(x, z) < 0.45) continue
          const y = snow(x, z),
            b = quarter(x, z)
          b.pole(grey, x, y + 0.75, z, 0.022, 1.7, 0.03 * s, 0.02, 0.018, 7)
          b.pole(p.fabric, x, y + 1.42, z, 0.025, 0.16, 0.03 * s, 0.02, 0.025, 7)
          grounds.scatter(x, z, 0.08).post = true
        }
    }
  // Overhead lines follow the street.
  const poles = [158, 186.5, 213.6, 236].map((x) => [x, 45.4 - (x < 170 ? 7 : 0)] as const)
  poles.forEach(([x, z], i) => {
    const b = quarter(x, z),
      y = snow(x, z)
    b.shaft(pole, x, y + 3.5, z, 0.145, 7.6, 0, 0, 0.095, 12)
    b.shaft(p.snow, x - 0.013, y + 3.2, z - 0.015, 0.1275, 7, 0, 0, 0.081, 14)
    b.oval(p.snow, x - 0.03, y - 0.01, z - 0.04, 0.44, 0.15, 0.4, 18)
    b.board(grey, x, y + 6.7, z, 0.1, 0.12, 1.3)
    b.board(p.snow, x, y + 6.8, z, 0.11, 0.07, 1.3, 0.03)
    mound(b, soil, x, z, 0.8, 0.17)
    grounds.scatter(x, z, 0.32)
    for (const s of [-0.5, 0.5]) b.pole(p.white, x, y + 6.86, z + s, 0.035, 0.14)
    if (!i) return
    const [u, v] = poles[i - 1],
      w = snow(u, v)
    for (const s of [-0.5, 0.5])
      for (let k = 0; k < 10; k++) {
        const at = (t: number): [number, number, number] => [
          u + (x - u) * t,
          w + (y - w) * t + 6.93 - 2.6 * t * (1 - t),
          v + (z - v) * t + s,
        ]
        quarters[3].stick(p.black, at(k / 10), at((k + 1) / 10), 0.012, 0.012, 4)
      }
  })
  // Letterboxes, the yellow box at the post office and the village sign.
  {
    const [x, z] = letterbox,
      y = snow(x, z),
      b = quarter(x, z)
    b.pole(p.iron, x, y + 0.45, z, 0.045, 1.2)
    mound(b, soil, x, z, 0.5, 0.11)
    const yellow = new SurfaceMaterial({ color: '#d9952b', roughness: 0.42 })
    b.board(yellow, x, village.y + 1.25, z, 0.46, 0.62, 0.38, 0.05)
    b.board(p.black, x, village.y + 1.42, z + 0.193, 0.3, 0.03, 0.01)
    b.board(p.snow, x, village.y + 1.6, z, 0.47, 0.12, 0.39, 0.05)
    grounds.scatter(x, z, 0.4)
    const [u, v] = koskelaSign,
      w = snow(u, v)
    const plate = board('KOSKELA', 2.3, '#fbfbf5', '#1f5e9e')
    const s = new Batch()
    for (const e of [-0.85, 0.85]) s.pole(p.nickel, e, 0.8, 0, 0.035, 2.3)
    s.board(p.nickel, 0, 1.7, 0.03, 2.36, 0.42, 0.03)
    s.add(plate.g, plate.m, 0, 1.7, 0.05)
    s.board(p.snow, 0, 1.96, 0.03, 2.36, 0.11, 0.1, 0.04)
    set(quarter(u, v), s, u, w, v, -half - 0.24)
    grounds.scatter(u, v, 0.4, 1.8)
    for (const [id, a, c] of plates) {
      const d = snow(a, c),
        q = quarter(a, c)
      q.pole(grey, a, d + 0.5, c, 0.05, 1.3)
      mound(q, soil, a, c, 0.5, 0.12)
      const name = board(id, 0.62, '#2b1a0f', '#e8dcc0')
      const box = new Batch()
      box.board(p.nickel, 0, 1.18, 0, 0.36, 0.3, 0.44, 0.05)
      box.add(name.g, name.m, 0, 1.18, 0.226)
      box.board(p.snow, 0, 1.37, 0, 0.37, 0.12, 0.45, 0.05)
      set(q, box, a, d, c)
      grounds.scatter(a, c, 0.3)
    }
  }
  // Everybody comes by kick sled. Shoppers leave theirs along the wall.
  const red = lacquer('#a3261c'),
    blue = lacquer('#2c5588'),
    green = lacquer('#3c5f45'),
    black = lacquer('#1d2024')
  for (const [x, z, turn, paint] of [
    [199.6, 32.4, 1.72, red],
    [200.7, 32.6, 1.5, black],
    [188.6, 46.9, 1.45, blue],
    [231.3, 43.1, 0.12, red],
    [206.6, 32.6, 1.62, green],
  ] as const) {
    const sled = new Batch()
    kickSled(sled, p, paint)
    // Rest the runners on the snow from tail to tip.
    const [tail, tip] = [0.5, -1.25].map((k) => snow(x + Math.sin(turn) * k, z + Math.cos(turn) * k))
    // A swell between the ends would swallow the treads: lie on top of it.
    let swell = 0
    for (let i = 0; i <= 8; i++)
      for (const s of [-0.21, 0.21]) {
        const k = 0.5 - (1.75 * i) / 8
        const under = snow(x + Math.sin(turn) * k + Math.cos(turn) * s, z + Math.cos(turn) * k - Math.sin(turn) * s)
        swell = Math.max(swell, under - tail - ((tip - tail) * i) / 8)
      }
    set(quarter(x, z), sled, x, tail + ((tip - tail) * 0.5) / 1.75 + Math.min(0.06, swell) + 0.002, z, turn, Math.atan((tip - tail) / 1.75))
    const across = Math.abs(Math.sin(turn)) > 0.7
    grounds.scatter(x - Math.sin(turn) * 0.45, z - Math.cos(turn) * 0.45, across ? 2 : 0.5, across ? 0.5 : 2).tall = 0.7
  }
  // Picket fences along two gardens.
  for (const [x0, x1, z] of [
    [174.6, 178.6, 47],
    [181.8, 185.4, 47],
    [221.4, 224.8, 47],
    [228, 230.6, 47],
  ]) {
    const b = quarter(x0, z)
    for (let x = x0; x <= x1; x += 0.17) {
      const y = snow(x, z)
      b.box(trim, x, y + 0.42, z, 0.075, 0.95, 0.022, 0, 0, 0.02 * Math.sin(x * 9))
    }
    const y = snow((x0 + x1) / 2, z)
    for (const h of [0.25, 0.7]) b.box(trim, (x0 + x1) / 2, y + h, z + 0.03, x1 - x0 + 0.1, 0.07, 0.035)
    b.board(p.snow, (x0 + x1) / 2, y + 0.93, z, x1 - x0 + 0.1, 0.075, 0.08, 0.03)
    grounds.scatter((x0 + x1) / 2, z, x1 - x0, 0.14).tall = 1
  }
  // Strings of light on the tree in the square.
  {
    const { x, z, h } = tannenbaum,
      y = snow(x, z),
      b = quarter(x, z)
    for (let i = 0; i < 150; i++) {
      const f = 0.07 + 0.86 * (i / 150),
        a = i * 0.62,
        r = 0.42 * h * 0.47 * (1 - 0.92 * f ** 1.15) + 0.03
      b.oval(p.filament, x + r * Math.cos(a), y + h * (f + 0.05), z + r * Math.sin(a), 0.035, 0.045, 0.035, 5)
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * tau
      b.stick(p.filament, [x, y + h * 1.02, z], [x + 0.32 * Math.sin(a), y + h * 1.02 + 0.32 * Math.cos(a), z], 0.05, 0.006, 5)
    }
    glow(scene, x, y + h * 0.45, z, 7, 0.2, 0xffa64a)
    bulbs.push({ x: x, y: y + 2.4, z: z - 2.6, halo: glow(scene, x, y + h * 1.03, z, 1.6, 0.5, 0xffd07a) })
  }
  // Niilo and Oona built a snowman beside the tree.
  {
    const x = 210.7,
      z = 44.9,
      y = snow(x, z),
      b = quarter(x, z)
    b.oval(p.snow, x, y + 0.36, z, 0.5, 0.46, 0.49, 22)
    b.oval(p.snow, x + 0.01, y + 0.98, z, 0.355, 0.34, 0.35, 20)
    b.oval(p.snow, x, y + 1.43, z, 0.225, 0.222, 0.222, 18)
    // It looks towards the street.
    for (const s of [-1, 1]) {
      b.oval(p.black, x + s * 0.075, y + 1.49, z - 0.2, 0.023, 0.026, 0.017, 7)
      b.stick(p.bark, [x + s * 0.2, y + 1.0, z], [x + s * 0.72, y + 1.27 + 0.06 * s, z - 0.12], 0.016, 0.009, 6)
      b.stick(p.bark, [x + s * 0.6, y + 1.21 + 0.04 * s, z - 0.085], [x + s * 0.68, y + 1.38, z - 0.05], 0.009, 0.005, 5)
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.5
      b.oval(p.black, x + 0.105 * Math.sin(a), y + 1.375 - 0.035 * Math.cos(a), z - 0.205 + 0.02 * Math.abs(a), 0.013, 0.013, 0.01, 6)
    }
    for (const [i, h] of [1.16, 1.03, 0.9].entries()) b.oval(p.black, x + 0.012 * (i - 1), y + h, z - 0.33 - 0.012 * (i % 2), 0.024, 0.024, 0.017, 7)
    const carrot = new SurfaceMaterial({ color: '#c8591c', roughness: 0.7 })
    const nose = new ConeGeometry(0.028, 0.23, 9)
    nose.rotateX(-half - 0.08)
    b.add(nose, carrot, x, y + 1.43, z - 0.32)
    // Somebody gave away a bucket for a hat.
    b.pole(p.iron, x + 0.02, y + 1.71, z + 0.02, 0.165, 0.24, 0.07, -0.1, 0.125, 18)
    grounds.solids.push({ x, z, w: 0.8, d: 0.8 } as (typeof grounds.solids)[0])
  }
  settleGraves(grounds)
  const candles = graveyard(scene, p, set)
  // One real light among the offerings, the rest is painted on the snow.
  bulbs.push({ x: memorial.x - 0.85, y: snow(memorial.x, memorial.z) + 0.34, z: memorial.z, halo: glow(scene, 0, -50, 0, 0.1, 0), power: 0.16 })
  // Behind the forest nobody sees the farms and the village.
  const parts = quarters.map((b) => b.finish(scene, false))
  for (const m of halos.finish(scene, false).children) m.renderOrder = 3
  const sights = [
    [-104, 57, 105],
    [74, 6, 100],
    [118, 10, 105],
    [190, 40, 125],
    [226, 44, 150],
  ]
  const smoke = houses
    .filter((h) => h.smoke)
    .map((h) => {
      const pitch = h.pitch ?? 0.56,
        a = h.turn * half + half
      const cx = h.d * 0.16,
        cz = h.w * 0.14
      const y = h.y + 0.32 + h.h + (h.d / 2 - cx) * Math.tan(pitch) + 1.35
      return { h, puff: vapor(scene, [h.x + cx * Math.cos(a) + cz * Math.sin(a), y, h.z - cx * Math.sin(a) + cz * Math.cos(a)], 1.9, 0.9) }
    })
  // People and rooms are made while the visitor walks up, a little per frame.
  const jobs: { x: number; z: number; first?: boolean; work: Generator<Pause, void> }[] = []
  function* settle(look: Look, pose: Pose, seat: number, place: (f: Figure) => void): Generator<Pause, void> {
    place(yield* figure(look, pose, seat))
  }
  rehearse(scene)
  const underfoot = new PlaneGeometry(1, 1)
  underfoot.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(-Math.PI / 2, 0, 0)))
  const dusk = new UnlitMaterial({
    map: painted(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.35, 'rgba(255,255,255,.62)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
    color: new Color(0.012, 0.018, 0.04),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  })
  const passers = street.map((person, i) => ({ person, i, figure: undefined as Figure | undefined, x: person.path[0][0], z: person.path[0][1], leg: 1, yaw: person.yaw ?? 0, stride: 0, pace: 0, out: false, placed: false, shadow: undefined as Mesh | undefined, scoop: undefined as Group | undefined, wheel: undefined as Group | undefined, box: person.box ? { x: 0, z: 0, w: 0, d: 0 } : undefined }))
  // The star of the singers shines on their faces.
  const bearer = street.find((s) => s.pose === 'bear')!.path[0]
  const above = snow(...bearer) + 1.5
  const starlight: (typeof bulbs)[number] = { x: bearer[0] + 0.25, y: above, z: bearer[1] - 0.75, halo: glow(scene, bearer[0], above, bearer[1] - 0.3, 1.3, 0.3, 0xffb060), power: 0 }
  starlight.halo.visible = false
  bulbs.push(starlight)
  for (const q of passers) {
    grounds.add(q.x, q.z, 0.4, 0.4)
    q.box = grounds.solids.at(-1)
  }
  // The keeper's parcel stands before his door until May.
  const crate = make('crate')
  crate.position.set(signal.x - 0.78, isleSnow(signal.x - 0.78, signal.z + 1.75), signal.z + 1.75)
  crate.rotation.y = 0.3
  crate.visible = false
  scene.add(crate)
  let invited = false
  const roomlamps = [0, 1, 2].map(() => light(scene, 0, -60, 0, 0, 9, 0xffb878))
  // A shade of linen, not a bare bulb: whoever sits right below is not burnt.
  for (const l of roomlamps) l.radius = 0.95
  let hush = 0
  let shown: Home | undefined,
    before = 0
  function indoors(t: number, dt: number, x: number, y: number, z: number, weather: Weather) {
    const inside = houseAt(x, z)
    const now = residences.find((r) => r.plan.house.id === visiting.open) ?? residences.find((r) => r.plan === inside)
    for (const r of residences) {
      const { house: h } = r.plan
      const goal = visiting.open === h.id ? 1.62 : 0
      const d = Math.hypot(h.x - x, h.z - z)
      r.base.visible = d < 90
      if (d < 70 && !r.queued) {
        r.queued = true
        jobs.push({
          x: h.x,
          z: h.z,
          work: (function* () {
            const made = yield* furnish(r.base, r.plan, r.openings)
            r.room = made.group
            r.fire = made.fire
            yield
            r.stock = shelves(r.room, r.plan, make)
            r.room.position.y = sill
            r.room.visible = false
            yield
            for (const [index, who] of r.plan.people.entries()) {
              const f = yield* figure(who.look, who.pose, who.seat)
              f.root.position.set(who.u, 0, who.v)
              f.root.rotation.y = who.yaw
              r.room.add(f.root)
              r.people.push({ figure: f, index })
              yield
            }
          })(),
        })
      }
      if (r.angle !== goal) {
        r.angle += (goal - r.angle) * (1 - Math.exp(-dt * 5.5))
        if (Math.abs(goal - r.angle) < 0.004) r.angle = goal
        for (const l of r.leaves) l.group.rotation.y = r.angle * l.turn
      }
      if (r.room) r.room.visible = r === now || (r.angle > 0.01 && d < 30)
    }
    if (now !== shown) {
      shown = now
      lodging.set(now?.plan)
    }
    // While the hymn runs, the lamps of the church step back.
    hush += (Number(chat.hymn) - hush) * (1 - Math.exp(-dt * 0.9))
    roomlamps.forEach((l, i) => {
      const at = now?.plan.lights[i]
      l.intensity = at ? (now.plan.style === 'church' ? 21 - 9.4 * hush : now.plan.style === 'sauna' ? 7 : now.plan.style === 'cafe' ? 10.4 : 13.8) * (1 + 0.012 * Math.sin(t * 7 + i * 2)) : 0
      if (!at) return
      const h = now.plan.house
      const [a, b] = outward(h, at[0], at[2])
      l.position.set(a, h.y + sill + at[1], b)
    })
    if (now) {
      now.fire?.(t)
      now.stock?.()
      const h = now.plan.house
      const [u, v] = inward(h, x, z)
      for (const { figure: f, index } of now.people) {
        const who = now.plan.people[index]
        const du = u - who.u,
          dv = v - who.v,
          far = Math.hypot(du, dv)
        const tall = f.tall ?? f.root.scale.x * (who.seat ? 0.72 : 1.55) + (who.seat ?? 0)
        const turn = Math.atan2(du, dv) - who.yaw
        const toward = far < 5.5 && (far < 2.6 || who.look.wear !== 'robe') ? { yaw: Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: Math.atan2(y - h.y - sill - tall, far) } : undefined
        // The whole church sings along with the organ.
        f.update(t, dt, toward, (chat.left > 0 && chat.id === `guest-${h.id}-${index}`) || (chat.hymn && h.id === 'church' ? 'song' : false))
      }
    }
    // The people outside: some look at the tree, one walks the street.
    if (x > 104 && !invited) {
      invited = true
      for (const q of passers)
        jobs.push({
          x: q.x,
          z: q.z,
          first: q.person.look.sack,
          work: settle(q.person.look, q.person.pose ?? 'stand', 0, (f) => {
            q.figure = f
            q.shadow = new Mesh(underfoot, dusk)
            q.shadow.renderOrder = 1
            f.root.add(q.shadow)
            if (q.person.pose === 'push') f.root.add((q.scoop = snowScoop(p.snow)))
            if (q.person.pose === 'bear') {
              const star = singersStar()
              q.wheel = star.wheel
              f.root.add(star.group)
            }
            scene.add(f.root)
          }),
        })
    }
    crate.visible = freight.now.crate === Step.done
    for (const q of passers) {
      if (!q.figure) {
        // Nobody can talk to a person who is not drawn yet.
        streetTargets[q.i].pos[1] = -50
        if (q.box) q.box.w = q.box.d = -1
        continue
      }
      // Some are only out at certain hours. Nobody vanishes before one's eyes.
      const { hours } = q.person
      const { local } = weather.light
      const due = !hours || (local >= hours[0] && local < hours[1])
      if (due !== q.out && (!q.placed || Math.hypot(q.x - x, q.z - z) > 45)) q.out = due
      q.placed = true
      if (q.wheel) {
        q.wheel.rotation.z = 0.5 * t
        starlight.power = q.out ? 0.3 : 0
        starlight.halo.visible = q.out
      }
      if (!q.out) {
        q.figure.root.visible = false
        streetTargets[q.i].pos[1] = -50
        if (q.box) q.box.w = q.box.d = -1
        continue
      }
      if (q.box) q.box.w = q.box.d = 0.4
      const { path } = q.person
      const near = Math.hypot(q.x - x, q.z - z)
      q.figure.root.visible = near < 75
      if (near > 100) continue
      let walk = 0
      if (path.length > 1 && !(chat.left > 0 && chat.id === `guest-street-${q.i}`)) {
        const [a, b] = path[q.leg]
        const left = Math.hypot(a - q.x, b - q.z)
        if (left < 0.3) q.leg = (q.leg + 1) % path.length
        walk = near < 2.1 ? 0 : 1.05
        const turn = Math.atan2(a - q.x, b - q.z) - q.yaw
        q.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 3.5))
      }
      q.pace += (walk - q.pace) * (1 - Math.exp(-dt * 5))
      q.x += Math.sin(q.yaw) * q.pace * dt
      q.z += Math.cos(q.yaw) * q.pace * dt
      q.stride += (q.pace * dt * Math.PI) / 0.66
      if (q.box) Object.assign(q.box, { x: q.x, z: q.z })
      const ground = snow(q.x, q.z)
      q.figure.root.position.set(q.x, ground - 0.02, q.z)
      q.figure.root.rotation.y = q.yaw
      // The soft shade under the feet lies on the slope of the snow.
      const ex = (snow(q.x + 0.3, q.z) - snow(q.x - 0.3, q.z)) / 0.6,
        ez = (snow(q.x, q.z + 0.3) - snow(q.x, q.z - 0.3)) / 0.6
      const s = Math.sin(q.yaw),
        c = Math.cos(q.yaw)
      q.shadow!.rotation.set(-Math.atan(ex * s + ez * c), 0, Math.atan(ex * c - ez * s))
      q.shadow!.position.y = 0.035
      // The tray glides on the snow in front of the feet.
      if (q.scoop) {
        const ahead = snow(q.x + s, q.z + c) - ground
        // It turns about the bar, which stays in the hands.
        const tip = Math.max(-0.26, Math.min(0.26, -1.5 * ahead))
        q.scoop.rotation.x = tip
        q.scoop.position.set(0, 1.04 - Math.cos(tip) + 0.47 * Math.sin(tip), 0.45 - Math.sin(tip) - 0.47 * Math.cos(tip))
      }
      const pos = streetTargets[q.i].pos
      const tall = q.figure.tall ?? 1.62 * q.figure.root.scale.x
      pos[0] = q.x
      pos[1] = ground + tall - 0.45
      pos[2] = q.z
      const turn = Math.atan2(x - q.x, z - q.z) - q.yaw
      const toward = near < 6 ? { yaw: Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: Math.atan2(y - ground - tall, near) } : undefined
      q.figure.update(t, dt, toward, q.person.choir ? (chat.choir ? 'song' : false) : chat.left > 0 && chat.id === `guest-street-${q.i}`, q.pace > 0.08 ? q.stride : undefined)
    }
    chat.left = Math.max(0, chat.left - dt)
    // Whoever is closest comes first. Two milliseconds of a frame are
    // enough for the modeller, some more right in front of the house.
    if (!jobs.length) return
    // Joulupukki goes ahead of everybody else in the street.
    const away = (j: (typeof jobs)[0]) => Math.hypot(j.x - x, j.z - z) - (j.first ? 40 : 0)
    const line = jobs.length > 1 ? [...jobs].sort((a, b) => away(a) - away(b)) : jobs
    const start = performance.now()
    const budget = away(line[0]) < 16 ? 6 : 2
    let next = line[0],
      turn = 0
    while (performance.now() - start < budget) {
      const step = next.work.next()
      // While the second thread still counts, somebody else may go on.
      if (!step.done && step.value === 'wait') {
        if (++turn > 2 || !line[turn]) break
        next = line[turn]
        continue
      }
      if (step.done) {
        jobs.splice(jobs.indexOf(next), 1)
        break
      }
    }
  }
  // Three lights walk along with the visitor from lamp to lamp.
  const pool = [0, 1, 2].map(() => light(scene, 0, -50, 0, 0, 13, 0xffb55a))
  return (t: number, x: number, y: number, z: number, weather: Weather) => {
    indoors(t, Math.min(0.1, Math.max(0, t - before)), x, y, z, weather)
    before = t
    parts.forEach((g, i) => (g.visible = Math.hypot(sights[i][0] - x, sights[i][1] - z) < sights[i][2]))
    const { blue, peach } = weather.light
    const night = 1 - 0.72 * blue - 0.2 * peach
    spill.set(night)
    glass.forEach((m, k) => (k % 4 === 3 ? Object.assign(m.color, { r: 0.5 + blue, g: 0.5 + blue, b: 0.55 + blue }) : Object.assign(m.color, { r: 1.55, g: 1.42, b: 1.25 })))
    candles(t, x, z, night)
    const near = bulbs.map((b) => ({ b, d: Math.hypot(b.x - x, b.z - z) })).sort((a, b) => a.d - b.d)
    // Each lamp fades out before another one takes its place.
    const edge = near[3].d
    pool.forEach((l, i) => {
      const { b, d } = near[i]
      l.position.set(b.x, b.y, b.z)
      l.intensity = 26 * (b.power ?? 1) * night * ease((Math.min(edge, 60) - d) / 7)
    })
    for (const { halo } of bulbs) halo.material.opacity = 0.18 + 0.4 * night
    for (const { h, puff } of smoke) {
      const d = Math.hypot(h.x - x, h.z - z)
      puff(t, d < 110 ? 0.75 * ease((110 - d) / 30) : 0, weather.wind)
    }
  }
}
