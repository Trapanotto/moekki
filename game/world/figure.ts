// People, modelled as signed distances and turned into one smooth skin per
// limb. The limbs overlap inside sleeves and trousers, so every pose keeps
// its joints closed without weights.
import { BoxGeometry, BufferAttribute, Geometry, Group, Mesh, RepeatWrapping, SurfaceMaterial, coarser, standIn, within } from '../engine/index.ts'
import { painted } from './kit.ts'
import type { Look, Pose } from '../interiors.ts'
import { ease } from '../region.ts'
import { eyes, frames, lengthened, seedOf, shapes, skinned, traits, type Skin, type Slot, type V } from './anatomy.ts'
import WorkerThread from './figureWorker.ts?worker&inline'

const { hypot, max, min, sin, cos, abs, atan2, exp } = Math

const rgb = (hex: string): V => {
  const v = parseInt(hex.slice(1), 16)
  return [v >> 16, (v >> 8) & 255, v & 255].map((n) => (n / 255) ** 2.2) as V
}
const blend = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
type Paint = (x: number, y: number, z: number, ny: number) => V
function* dress(s: Skin, paint: Paint, turns = 1): Generator<void, Geometry> {
  const n = s.position.length / 3,
    color = new Float32Array(3 * n),
    uv = new Float32Array(2 * n)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [s.position[3 * i], s.position[3 * i + 1], s.position[3 * i + 2]]
    const c = paint(x, y, z, s.normal[3 * i + 1])
    for (let k = 0; k < 3; k++) color[3 * i + k] = c[k] * s.shade[i]
    // Clothes hang from the collar: v runs from there over 80 cm.
    uv.set([(atan2(x, z) / (2 * Math.PI) + 0.5 + Number(i >= (s.own ?? n))) * turns, 1 + (y - 0.5) / 0.8], 2 * i)
    if (i % 2500 === 2499) yield
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(s.position, 3))
  g.setAttribute('normal', new BufferAttribute(s.normal, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.index = new BufferAttribute(s.index, 1)
  return g
}
// Only the triangles whose corners all pass.
function cut(s: Skin, keep: (y: number) => boolean): Skin {
  const index: number[] = []
  for (let t = 0; t < s.index.length; t += 3) {
    const middle = (s.position[3 * s.index[t] + 1] + s.position[3 * s.index[t + 1] + 1] + s.position[3 * s.index[t + 2] + 1]) / 3
    if (keep(middle)) index.push(s.index[t], s.index[t + 1], s.index[t + 2])
  }
  return { ...s, index: new Uint32Array(index) }
}
// A skin made once serves everybody of the same build. A second thread counts
// them out, so nothing stutters while the visitor walks up to the village.
const skins = new Map<string, Skin>()
let thread: Worker | false | undefined
function order(look: Look, pose: Pose) {
  if (thread === undefined)
    try {
      thread = new WorkerThread()
      thread.onmessage = (e: MessageEvent<{ key: string; skin: Skin }>) => skins.set(e.data.key, e.data.skin)
      thread.onerror = (e) => {
        e.preventDefault()
        if (thread) thread.terminate()
        thread = false
      }
    } catch {
      thread = false
    }
  if (thread) thread.postMessage({ look, pose })
}
// 'wait' asks the caller to come back in the next frame.
export type Pause = void | 'wait'
const cloth = new SurfaceMaterial({ vertexColors: true, roughness: 0.86 })
const wool = new Map<string, SurfaceMaterial>()
// One turn around the body by 80 cm of height, stitch by stitch.
type Knit = 'yoke' | 'sleeve' | 'plain' | 'stripes' | 'cardigan'
function* knitted(top: string, accent: string, style: Knit): Generator<void, SurfaceMaterial> {
  const yoke = style === 'yoke'
  const key = top + accent + style
  let m = wool.get(key)
  if (m) return m
  const cols = 96,
    rows = 100,
    cw = 1024 / cols,
    ch = 1024 / rows
  // A chart of eight stitches: small trees, crosses and dots.
  const chart = ['........', '#...#...', '........', '########', '........', '...#....', '..###...', '.#####..', '...#....', '..###...', '.#####..', '#######.', '...#....', '........', '########', '........', '#.#.#.#.', '.#.#.#.#', '........', '..#...#.']
  let c!: CanvasRenderingContext2D
  const map = painted(1024, 1024, (ctx) => (c = ctx))
  {
    c.fillStyle = top
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < rows; j++) {
      if (j % 4 === 3) yield
      for (let i = 0; i < cols; i++) {
        // Rows are counted from the collar down.
        const row = j - 7
        // The middle of the chest is the middle of the picture.
        const off = abs(i + 0.5 - cols / 2)
        const shirt = style === 'cardigan' && (j > 90 || off < 8 - 0.27 * j)
        if (shirt) {
          c.fillStyle = '#d9dee2'
          c.fillRect(i * cw - 0.5, j * ch - 0.5, cw + 1, ch + 1)
          continue
        }
        const on = yoke
          ? row >= 0 && row < chart.length && chart[row][i % 8] === '#'
          : style === 'stripes'
            ? j % 12 < 3
            : style === 'cardigan'
              ? off < 9.6 - 0.27 * j || off < 1.4
              : style === 'sleeve' && (j % 34 === 30 || j % 34 === 32)
        const x = i * cw,
          y = j * ch
        c.strokeStyle = on ? accent : top
        c.lineWidth = 4.6
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(x + 1.6, y)
        c.lineTo(x + cw / 2, y + ch * 0.78)
        c.lineTo(x + cw - 1.6, y)
        c.stroke()
        c.strokeStyle = 'rgba(0,0,0,.34)'
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(x + 0.3, y + ch * 0.1)
        c.lineTo(x + cw / 2, y + ch * 0.98)
        c.lineTo(x + cw - 0.3, y + ch * 0.1)
        c.stroke()
      }
    }
  }
  // Collar points of the shirt, and buttons of horn.
  if (style === 'cardigan') {
    c.strokeStyle = 'rgba(60,60,70,.5)'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(512, 0)
    c.lineTo(512, 320)
    c.stroke()
    for (let j = 0; j < 5; j++) {
      c.fillStyle = '#4a3322'
      c.beginPath()
      c.arc(512, 345 + j * 105, 7, 0, 7)
      c.fill()
    }
  }
  map.wrapS = map.wrapT = RepeatWrapping
  m = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0016, vertexColors: true, roughness: 0.95 })
  wool.set(key, m)
  return m
}
// Pores and fine lines. One texel is wide and low, as the texture is wound
// around the head several times.
const pores = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 9000; i++) {
      const v = Math.random() < 0.5 ? 60 : 190
      c.fillStyle = `rgba(${v},${v},${v},${0.1 + 0.22 * Math.random()})`
      c.fillRect(Math.random() * 512, Math.random() * 512, 5 + 9 * Math.random(), 1 + Math.random())
    }
  })
let flesh: SurfaceMaterial
// Single hairs, running down from the crown.
let locks: SurfaceMaterial
function materials() {
  if (locks) return
  const skin = pores()
  skin.wrapS = skin.wrapT = RepeatWrapping
  flesh = new SurfaceMaterial({ vertexColors: true, roughness: 0.52, bumpMap: skin, bumpScale: 0.0005 })
  const map = painted(1024, 256, (c) => {
    c.fillStyle = '#b4b4b4'
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 1024,
        y = Math.random() * 300 - 40,
        long = 40 + 150 * Math.random(),
        lean = 14 * (Math.random() - 0.5)
      const v = Math.random() < 0.52 ? 40 + 60 * Math.random() : 215 + 40 * Math.random()
      c.strokeStyle = `rgba(${v},${v},${v},${0.12 + 0.3 * Math.random()})`
      c.lineWidth = 0.7 + 1.5 * Math.random()
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + lean, y + long / 2, x + 0.4 * lean, y + long)
      c.stroke()
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  locks = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0022, vertexColors: true, roughness: 0.55 })
}

export type Figure = {
  root: Group
  // Radians the head may still turn towards somebody.
  update: (t: number, dt: number, toward?: { yaw: number; pitch: number }, talking?: boolean | 'song', stride?: number) => void
}
export function* figure(look: Look, pose: Pose, seat = 0): Generator<Pause, Figure> {
  const plan = shapes(look, pose)
  if (Object.values(plan).some((s) => s && !skins.has(s.key))) order(look, pose)
  function* skinOf(slot: Slot): Generator<Pause, Skin> {
    const shape = plan[slot]!
    while (!skins.has(shape.key)) {
      if (thread) yield 'wait'
      else skins.set(shape.key, yield* skinned(shape))
    }
    return skins.get(shape.key)!
  }
  materials()
  const f = frames[look.build],
    seed = seedOf(look),
    who = traits(look)
  const skin = rgb(look.skin ?? '#e6b496'),
    hair = rgb(look.tint),
    top = rgb(look.top),
    accent = rgb(look.accent),
    legs = rgb(look.legs),
    leather = rgb('#3a2a20')
  const sleeve = look.wear === 'coat'
  const jumper = !sleeve && look.wear !== 'robe'
  const plain: V = [1, 1, 1]
  const trunk = yield* skinOf('torso')
  const root = new Group(),
    body = new Group()
  root.scale.setScalar(f.scale * (look.size ?? 1))
  root.add(body)
  const part = (g: Geometry, m: SurfaceMaterial, into: Group) => {
    const o = new Mesh(g, m)
    o.receiveShadow = o.castShadow = true
    into.add(o)
    return o
  }
  const chest = new Group()
  body.add(chest)
  const style: Knit = look.build === 'child' ? (seed % 2 ? 'yoke' : 'stripes') : (['yoke', 'cardigan', 'plain', 'cardigan', 'stripes'] as const)[seed % 5]
  const knit = yield* knitted(look.top, look.accent, style),
    sleeves = yield* knitted(look.top, look.accent, style === 'cardigan' ? 'plain' : style === 'yoke' ? 'sleeve' : style)
  if (jumper) {
    const hem = look.wear === 'skirt' ? 0.075 : -0.055
    part(yield* dress(cut(trunk, (y) => y >= hem), () => plain), knit, chest)
    part(yield* dress(cut(trunk, (y) => y < hem), () => legs), cloth, chest)
  } else
    part(
      yield* dress(trunk, (x, y, z) => {
        // Edges run softly between two corners of the net.
        const edge = (d: number) => ease(0.5 + d / 0.009)
        const collar = min(y - 0.45, 0.104 - hypot(x, z + 0.01))
        if (look.wear === 'robe') return blend(top, accent, edge(collar - 0.014))
        if (look.sack) {
          // White fur along the opening and the hem, a broad belt.
          if (y > 0.028 && y < 0.082) return z > 0 && abs(x) < 0.032 ? [0.62, 0.42, 0.14] : [0.02, 0.016, 0.014]
          return blend(top, accent, max(edge(min(y - 0.42, 0.124 - hypot(x, z + 0.01))), edge(-0.345 - y), z > 0 ? edge(0.03 - abs(x)) : 0))
        }
        return blend(abs(x) < 0.006 && z > 0 ? leather : top, accent, edge(collar))
      }),
      cloth,
      chest,
    )
  if (look.sack) {
    const burlap = rgb('#8a6a42')
    const load = yield* skinOf('sack')
    part(yield* dress(load, (x, y) => blend(burlap, [0.05, 0.03, 0.015], 0.18 + 0.16 * sin(x * 160) * sin(y * 160))), cloth, chest)
  }
  yield
  // Shoulders, elbows, hips and knees turn as nested groups.
  const upper = yield* skinOf('upper')
  const joint = (into: Group, x: number, y: number, z: number) => {
    const g = new Group()
    g.position.set(x, y, z)
    into.add(g)
    return g
  }
  const arms: { shoulder: Group; elbow: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const lower = yield* skinOf(s > 0 ? 'right' : 'left')
    const shoulder = joint(body, s * (f.shoulder - 0.006), 0.4, -0.008),
      elbow = joint(shoulder, 0, -0.27 * f.arm, 0)
    shoulder.scale.setScalar(1)
    const a = part(yield* dress(upper, () => (jumper ? plain : top), 1 / 3), jumper ? sleeves : cloth, shoulder)
    a.scale.set(1, f.arm, 1)
    const wrist = -0.237
    for (const b of [
      part(yield* dress(cut(lower, (y) => y >= wrist), () => (jumper ? plain : top), 1 / 4), jumper ? sleeves : cloth, elbow),
      // Nobody goes out without mittens.
      sleeve
        ? part(yield* dress(cut(lower, (y) => y < wrist), (_x, y) => (look.sack ? [0.05, 0.035, 0.025] : y > -0.265 ? accent : blend(accent, legs, 0.35))), cloth, elbow)
        : part(yield* dress(cut(lower, (y) => y < wrist), (_x, y) => blend(skin, [0.62, 0.2, 0.13], y < -0.32 ? 0.28 : 0.1)), flesh, elbow),
    ])
      b.scale.set(s * f.arm, f.arm, f.arm)
    arms.push({ shoulder, elbow, s })
  }
  yield
  const hip = yield* skinOf('thigh')
  const calf = yield* skinOf('shin')
  const limbs: { top: Group; knee: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const top = joint(body, s * 0.082, -0.03, 0),
      knee = joint(top, 0, -0.42 * f.leg, 0)
    part(yield* dress(hip, () => legs), cloth, top).scale.set(1, f.leg, 1)
    part(yield* dress(calf, (_x, y) => (y < -0.455 ? [0.012, 0.01, 0.01] : y < -0.3 ? leather : legs)), cloth, knee).scale.set(1, f.leg, 1)
    limbs.push({ top, knee, s })
  }
  yield
  // The head sits on a neck that disappears in the collar.
  const neck = joint(body, 0, 0.545, 0.004)
  neck.scale.setScalar(f.head * 1.05)
  const visage = yield* skinOf('face')
  const old = hair[0] > 0.24 && hair[2] > 0.2 && look.build !== 'child'
  const brow = blend(hair, [0.03, 0.02, 0.015], 0.35)
  part(
    yield* dress(visage, (x, y0, z) => {
      const y = lengthened(y0, who.long),
        s = abs(x)
      // Frost brings out the red of cheeks and nose.
      const flush = sleeve ? 1.75 : look.build === 'child' ? 1.35 : 1
      let c = blend(skin, [0.55, 0.23, 0.17], 0.05 + 0.05 * sin(x * 70 + 3 * sin(y * 60)) * sin(y * 85 + z * 50))
      c = blend(c, [0.66, 0.2, 0.14], 0.34 * flush * exp(-(((s - 0.04) / 0.021) ** 2) - ((y - 0.066) / 0.016) ** 2) * Number(z > 0.03))
      c = blend(c, [0.62, 0.17, 0.12], 0.3 * flush * exp(-((x / 0.013) ** 2) - ((y - 0.068) / 0.011) ** 2) * Number(z > 0.085))
      const lip = exp(-((x / 0.02) ** 4) - ((y - 7 * s * s - 0.0395) / (look.build === 'man' ? 0.0078 : 0.0088)) ** 4) * Number(z > 0.074)
      c = blend(c, look.build === 'man' ? [0.42, 0.14, 0.1] : [0.46, 0.09, 0.08], 0.72 * lip)
      const arch = 0.1175 + 0.0055 * sin(min(1, max(0, (s - 0.012) / 0.036)) * 2.6)
      const thickBrow = look.build === 'man' ? 0.0042 : 0.0029
      if (s > 0.011 && s < 0.05 && z > 0.04) c = blend(c, brow, 0.85 * exp(-(((y - arch) / thickBrow) ** 4)))
      // A blue shadow under the lids and on a shaven chin.
      c = blend(c, [0.33, 0.17, 0.15], 0.3 * exp(-(((s - 0.031) / 0.015) ** 2) - ((y - 0.092) / 0.012) ** 2) * Number(z > 0.05))
      if (look.build === 'man') c = blend(c, [0.24, 0.17, 0.15], 0.2 * ease((0.062 - y) / 0.03) * Number(z > 0.01 && y > -0.02))
      // Age draws lines from the nose to the mouth and under the eyes.
      if (old) c = blend(c, [0.3, 0.13, 0.1], 0.34 * exp(-(((s - 0.02 - 0.32 * (0.066 - y)) / 0.0024) ** 2)) * Number(y > 0.034 && y < 0.068 && z > 0.05) + 0.22 * exp(-(((y - 0.083 + 0.1 * abs(s - 0.031)) / 0.0018) ** 2)) * Number(s > 0.018 && s < 0.046 && z > 0.05) + 0.16 * exp(-(((sin(y * 520)) / 0.32) ** 2)) * Number(y > 0.137 && y < 0.166 && s < 0.034))
      return c
    }, 7),
    flesh,
    neck,
  )
  yield
  const mop = yield* skinOf('hair')
  const capped = look.hair === 'hat' || look.hair === 'cap'
  part(
    yield* dress(mop, (x, y, z) => {
      const line = 1.5 + 0.18 * sin(atan2(x, -z) * 17 + y * 30)
      if (look.sack && y > 0.1) {
        const brim = 0.15 + 0.1 * (-z - 0.01)
        if (y > brim - 0.027) return (y < brim + 0.0225 && x < 0.112) || hypot(x - 0.124, y - 0.236, z + 0.112) < 0.036 ? [1.15, 1.13, 1.08] : [top[0] * 1.5, top[1] * 1.5, top[2] * 1.5]
      }
      if (capped && y > 0.126 + 0.1 * (-z - 0.01) - 0.012) {
        const rib = 0.9 + 0.12 * sin(atan2(x, -z) * 40)
        const c = y > 0.221 || (y > 0.171 && y < 0.182) ? accent : top
        return [c[0] * rib * 1.5, c[1] * rib * 1.5, c[2] * rib * 1.5]
      }
      return [hair[0] * line, hair[1] * line, hair[2] * line]
    }, 3),
    locks,
    neck,
  )
  yield
  // Eyes: a wet ball with iris and pupil, and lids that close over it.
  const iris = rgb(look.tint === '#241a16' || look.tint === '#4a3021' ? '#5c3b22' : '#5d7f93')
  for (const s of [-1, 1]) {
    const ball = part(sphere(eyes.r, 28, 20, (a) => (a < 0.21 ? [0.006, 0.006, 0.008] : a < 0.5 ? blend(iris, [0.01, 0.01, 0.012], a > 0.44 ? 0.65 : 0.12) : blend([0.52, 0.46, 0.43], [0.4, 0.2, 0.17], ease((a - 0.75) / 0.5)))), wet, neck)
    ball.position.set(s * eyes.x, eyes.y, eyes.z)
  }
  const lids = joint(neck, 0, eyes.y, eyes.z)
  const under = joint(neck, 0, eyes.y, eyes.z)
  const lidSkin = blend(skin, [0.5, 0.2, 0.15], 0.22)
  for (const s of [-1, 1]) {
    part(lid(eyes.r + 0.0013, lidSkin, brow), flesh, lids).position.set(s * eyes.x, 0, 0)
    part(lid(eyes.r + 0.0011, lidSkin, lidSkin), flesh, under).position.set(s * eyes.x, 0, 0)
  }
  under.rotation.x = Math.PI + 0.12
  if (look.glasses) {
    const rim = new SurfaceMaterial({ color: '#2a2320', roughness: 0.35, metalness: 0.4 })
    const g = yield* skinOf('glasses')
    part(yield* dress(g, () => [1, 1, 1]), rim, neck)
  }

  // Whoever sits over coffee has a mug in the right hand.
  let cup: Group | undefined
  if (pose === 'mug') {
    cup = joint(arms[1].elbow, -0.05 * f.arm, -0.302 * f.arm, 0.004)
    const mug = yield* skinOf('mug')
    const glaze = rgb(['#d8d2c2', '#39566e', '#8d3a2e'][seed % 3])
    part(yield* dress(mug, (x, y, z) => (hypot(x, z) < 0.0325 && y > 0 ? [0.03, 0.014, 0.006] : glaze)), wet, cup)
  }
  const sitting = seat > 0
  const upright = 0.03 + 0.42 * f.leg + 0.475 * f.leg
  body.position.y = sitting ? seat / root.scale.x + 0.075 : upright
  const seated = body.position.y
  let folded = 0
  for (const { top, knee, s } of limbs) {
    if (!sitting) continue
    const drop = (body.position.y - 0.03 - 0.475 * f.leg) / (0.42 * f.leg)
    const a = Math.acos(max(-0.2, min(1, drop)))
    folded = a
    top.rotation.set(-a, s * 0.12, 0, 'YXZ')
    knee.rotation.x = a + (look.build === 'child' ? 0.1 : -0.05)
  }
  const rest: Record<Pose, [V, number][]> = {
    stand: [
      [[0.06, 0, -0.1], -0.22],
      [[0.04, 0, 0.1], -0.26],
    ],
    clasp: [
      [[-0.38, 0.5, -0.08], -1.16],
      [[-0.44, -0.47, 0.08], -1.12],
    ],
    sit: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.46, -0.26, 0.05], -0.74],
    ],
    mug: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.55, -0.5, 0.06], -1.62],
    ],
    table: [
      [[-0.66, 0.5, -0.05], -1.02],
      [[-0.7, -0.45, 0.05], -0.98],
    ],
  }
  // A hymn book for those who rise when the organ begins.
  const book = new Group()
  if (sitting && !cup) {
    const cover = new SurfaceMaterial({ color: '#33120f', roughness: 0.6 }),
      paper = new SurfaceMaterial({ color: '#e9dfc8', roughness: 0.9 })
    for (const s of [-1, 1]) {
      const board = new Mesh(new BoxGeometry(0.098, 0.006, 0.158), cover),
        leaf = new Mesh(new BoxGeometry(0.092, 0.011, 0.148), paper)
      for (const [m, y] of [[board, -0.008], [leaf, 0]] as const) {
        m.position.set(s * 0.047, y + 0.008, 0)
        m.rotation.z = s * 0.16
        m.castShadow = m.receiveShadow = true
        book.add(m)
      }
    }
    book.position.set(0, 0.425 - 0.15 * f.arm, 0.39 * f.arm)
    book.rotation.x = -0.55
    body.add(book)
  }
  book.visible = false
  let risen = 0
  // Some look more sleepily into the world than others.
  const heavy = 0.02 + 0.035 * (seed % 4) + (old ? 0.05 : 0)
  let blink = 1.5 + 3 * Math.random(),
    yaw = 0,
    pitch = 0,
    lively = 0,
    song = 0
  const phase = Math.random() * 9
  const update: Figure['update'] = (t, dt, toward, talking = false, stride) => {
    const k = 1 - exp(-dt * 3.2)
    const idle = 0.09 * sin(0.31 * t + phase) + 0.05 * sin(0.83 * t + 2 * phase)
    const seen = toward && abs(toward.yaw) < 1.9
    yaw += ((seen ? max(-1.05, min(1.05, toward.yaw)) : idle * 1.6) - yaw) * k
    pitch += ((seen ? max(-0.5, min(0.42, toward.pitch)) : 0.05) - pitch) * k
    lively += (Number(talking === true) - lively) * k
    song += (Number(talking === 'song') - song) * k
    const nod = lively * 0.045 * sin(t * 5.3)
    // Singers lift the chin and sway with the bars, all of them together.
    const bar = sin((t * Math.PI) / 2.16)
    neck.rotation.set(-pitch * (1 - 0.7 * song) + nod - song * (0.1 + 0.04 * sin((t * Math.PI) / 1.08)), yaw * (1 - 0.6 * song), idle * 0.25 + lively * 0.04 * sin(t * 2.1) + song * 0.07 * bar, 'YXZ')
    // Breath lifts the chest and the shoulders a little.
    const breath = sin(t * 1.45 + phase)
    const stout = look.sack ? 1.06 : 1
    chest.scale.set(stout + 0.004 * breath, 1, stout * stout + 0.012 * breath)
    const walk = stride === undefined ? 0 : sin(stride)
    if (!sitting) {
      body.rotation.set(0, yaw * 0.12, 0.012 * sin(0.42 * t + phase))
      if (stride !== undefined) {
        body.position.y = 0.03 + 0.895 * f.leg - 0.022 * abs(sin(stride))
        for (const { top, knee, s } of limbs) {
          top.rotation.x = -0.4 * walk * s
          knee.rotation.x = 0.12 + 0.62 * max(0, cos(stride) * s)
        }
      } else
        for (const { top, knee, s } of limbs) {
          top.rotation.set(0, s * 0.1, s * 0.025, 'YXZ')
          knee.rotation.x = 0.02
        }
    } else {
      // Everybody gets up for the hymn, one a little sooner than the other.
      const wish = talking === 'song' && !cup ? 1 : 0
      risen += Math.sign(wish - risen) * min(abs(wish - risen), dt / (1.5 + 0.35 * sin(phase * 7)))
      const u = ease(risen),
        a = folded * (1 - u),
        lean = 0.5 * sin(Math.PI * u) * (1 - 0.4 * u)
      body.position.y = seated + (upright - seated) * u
      // The feet stay where they are. The hips come over them.
      body.position.z = 0.42 * f.leg * (sin(folded) - sin(a)) - 0.12 * sin(Math.PI * u)
      body.rotation.set(lean, yaw * 0.1, song * 0.028 * bar)
      for (const { top, knee, s } of limbs) {
        top.rotation.set(-a - lean, s * 0.12 * (1 - u), 0, 'YXZ')
        knee.rotation.x = a + (look.build === 'child' ? 0.1 : -0.05) * (1 - u) + 0.02 * u
      }
      book.visible = risen > 0.74
    }
    for (const { shoulder, elbow, s } of arms) {
      const [[a, b, c], e] = rest[pose][s < 0 ? 0 : 1]
      // The right hand helps with the story.
      if (look.sack && s > 0) {
        // The fist holds the sack over the shoulder.
        shoulder.rotation.set(-0.5 + 0.03 * walk, -0.12, 0.12, 'YXZ')
        elbow.rotation.set(-2.36, 0, 0)
        continue
      }
      if (risen > 0.3) {
        const v = ease((risen - 0.3) / 0.45)
        shoulder.rotation.set(-0.36 * v + a * (1 - v) + 0.012 * breath, -s * 0.36 * v + b * (1 - v), 0, 'YXZ')
        elbow.rotation.set(-1.52 * v + e * (1 - v), 0, 0)
        continue
      }
      const tell = s > 0 && pose !== 'mug' ? lively : 0
      const sip = pose === 'mug' && s > 0 ? ease((sin(0.23 * t + phase) - 0.86) / 0.1) : 0
      shoulder.rotation.set(
        a + 0.012 * breath + 0.42 * walk * s - tell * (0.1 + 0.12 * sin(t * 2.7)) - 0.42 * sip,
        b + tell * 0.35,
        c + 0.04 * tell,
        'YXZ',
      )
      elbow.rotation.set(e - tell * (0.2 + 0.24 * sin(t * 3.4 + 1)) - 0.62 * sip - 0.2 * abs(walk), 0, 0)
      if (cup && s > 0) cup.rotation.x = -shoulder.rotation.x - elbow.rotation.x - 0.75 * sip
    }
    blink -= dt
    if (blink < 0) blink = 2 + 4 * Math.random()
    const shut = max(0, 1 - abs(blink - 0.09) / 0.09)
    lids.rotation.x = heavy - 0.3 * pitch + (0.74 - heavy) * shut
  }
  // Knitwear and folds do not show from across the square.
  const all: Mesh[] = []
  root.traverse((o) => {
    if (o instanceof Mesh) all.push(o)
  })
  for (const part of all) {
    if (part.geometry.index!.count < 1200) {
      if (part.geometry.bounds ? part.geometry.bounds.radius < 0.05 : part.geometry.computeBoundingSphere().radius < 0.05) within(part, 16)
      continue
    }
    const twin = standIn(part, yield* coarser(part.geometry, 0.021), 8.5)
    twin.castShadow = false
    part.add(twin)
    yield
  }
  update(0, 1)
  return { root, update }
}
const wet = new SurfaceMaterial({ vertexColors: true, roughness: 0.13 })
// A ball whose pole looks along +z. The paint depends on the angle to it.
function sphere(r: number, n: number, m: number, paint: (angle: number) => V, to = Math.PI) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = (j / m) ** 1.35 * to,
        b = (i / n) * Math.PI * 2
      const p = [sin(a) * cos(b), sin(a) * sin(b), cos(a)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...paint(a))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
// Half a shell over the eye. Its lower edge carries the lashes.
function lid(r: number, tone: V, edge: V) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const n = 20,
    m = 9
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      // From the rim, just above the middle of the eye, over the top.
      const lift = 0.3 + (j / m) * 1.5,
        b = (i / n) * Math.PI
      const p = [cos(b), sin(b) * sin(lift), sin(b) * cos(lift)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...(j ? tone : edge))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
