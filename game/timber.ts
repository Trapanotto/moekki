import { smoothstep, type Matrix4 } from './engine/math.ts'
import type { Node3D } from './engine/scene.ts'
import { shore, snow, type Box, type Grounds } from './grounds.ts'
import { forestCabin } from './region.ts'

// Standing trees that an axe can bring down, and what is left of them.
// The rules know nothing about meshes. Each trunk brings its own pose
// callback, so any forest can lend its trees.
export type Wood = 'spruce' | 'pine' | 'birch'
export type Trunk = {
  x: number
  z: number
  y: number
  h: number
  r: number
  wood: Wood
  box: Box
  // The matrix replaces the upright placement. Null hides the whole tree.
  pose: (m: Matrix4 | null) => void
}
export type Stage = 'notch' | 'fall' | 'down' | 'bolts' | 'gone'
export type Cut = {
  trunk: Trunk
  stage: Stage
  hits: number
  // The crown leans towards (-sin, -cos) of this yaw.
  yaw: number
  angle: number
  rate: number
  rest: number
  bolts: number
  // Which of the sawn lengths still lie there, counted from the stump.
  lying: number[]
  shake: number
  boxes: Box[]
}
export type TimberEvent = 'chop' | 'crack' | 'thud' | 'limb' | 'split' | 'lift'
// Places of the trees that an earlier evening has cut. The forest may be
// thinned out later, but never there, or their wood would disappear.
export const remembered: { x: number; z: number }[] = []
export const kept = (x: number, z: number) =>
  remembered.some((t) => Math.abs(t.x - x) < 0.02 && Math.abs(t.z - z) < 0.02)
export function recall(felled: unknown) {
  remembered.length = 0
  if (!Array.isArray(felled)) return
  for (const row of felled.slice(0, 600))
    if (Array.isArray(row) && Number.isFinite(row[0]) && Number.isFinite(row[1]))
      remembered.push({ x: row[0], z: row[1] })
}
export const stumpHeight = 0.56
// Where the axe meets the trunk.
export const notchHeight = 0.68
const reach = 2.25
export const strokes = (t: Trunk) => Math.max(3, Math.min(7, Math.round(1.6 + 0.42 * t.h + 5 * t.r)))
export const limbing = 3
export const boltCount = (t: Trunk) => Math.max(2, Math.min(5, Math.round(0.42 * t.h)))
// Places of the sawn lengths along the fallen stem, measured from the stump.
export const boltAt = (i: number) => 0.72 + 1.12 * i
const cell = (x: number, z: number) => Math.floor(x / 8) + Math.floor(z / 8) * 128
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export type Aim = { trunk: Trunk; cut?: Cut; piece?: number }
// A length on its way through the air to the snowmobile.
export type Lift = { trunk: Trunk; yaw: number; piece: number; age: number; goal: [number, number, number] }
export const liftTime = 1.45
// Where both gloves carry it, seen from the eyes.
export const carried = [0, -0.27, -0.74] as const
export const lifting = (age: number) => ({ up: smoothstep(age, 0.04, 0.36), over: smoothstep(age, 0.56, 0.98) })
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)

export class Timber {
  trunks: Trunk[] = []
  cuts: Cut[] = []
  lifts: Lift[] = []
  eyes?: Node3D
  onEvent: (kind: TimberEvent, cut: Cut, power: number) => void = () => {}
  private bins = new Map<number, Trunk[]>()
  private world: Grounds
  constructor(world: Grounds) {
    this.world = world
  }
  add(t: Trunk) {
    this.trunks.push(t)
    const k = cell(t.x, t.z)
    if (!this.bins.has(k)) this.bins.set(k, [])
    this.bins.get(k)!.push(t)
  }
  private *near(x: number, z: number, r: number) {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++)
      for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++)
        yield* this.bins.get(i + j * 128) ?? []
  }
  of(t: Trunk) {
    return this.cuts.find((c) => c.trunk === t)
  }
  // A begun or falling tree close by keeps its low boughs out of the way.
  busy(x: number, z: number) {
    return this.cuts.some((c) => (c.stage === 'notch' || c.stage === 'fall') && Math.hypot(c.trunk.x - x, c.trunk.z - z) < 3.4)
  }
  aim(x: number, z: number, yaw: number): Aim | undefined {
    let best: Aim | undefined,
      score = Infinity
    const test = (tx: number, tz: number, slack: number, aim: Aim) => {
      const d = Math.hypot(tx - x, tz - z)
      if (d > reach || d < 0.05) return
      const off = Math.abs(wrap(Math.atan2(x - tx, z - tz) - yaw))
      if (off > Math.atan2(slack, d) + 0.16) return
      const s = d + off * 1.4
      if (s < score) {
        score = s
        best = aim
      }
    }
    for (const trunk of this.near(x, z, 3)) {
      if (this.of(trunk)) continue
      test(trunk.x, trunk.z, trunk.r + 0.1, { trunk })
    }
    for (const cut of this.cuts) {
      const { trunk, stage, yaw: way } = cut
      if (stage === 'fall' || stage === 'gone') continue
      if (Math.hypot(trunk.x - x, trunk.z - z) > trunk.h + 3) continue
      if (stage === 'notch') test(trunk.x, trunk.z, trunk.r + 0.1, { trunk, cut })
      else {
        const length = stage === 'down' ? trunk.h * 0.8 : boltAt(Math.max(...cut.lying)) + 0.4
        for (let d = 0.6; d <= length; d += 0.35) {
          // The length under the eyes, or the closest one that is left.
          const piece =
            stage === 'bolts'
              ? cut.lying.reduce((a, b) => (Math.abs(boltAt(b) - d) < Math.abs(boltAt(a) - d) ? b : a))
              : undefined
          test(trunk.x - Math.sin(way) * d, trunk.z - Math.cos(way) * d, 0.3, { trunk, cut, piece })
        }
      }
    }
    return best
  }
  label(a: Aim) {
    const { trunk, cut } = a
    const name = { spruce: 'Fichte', pine: 'Kiefer', birch: 'Birke' }[trunk.wood]
    if (!cut) return name + ' fällen · ' + Math.round(trunk.h) + ' m'
    if (cut.stage === 'notch') {
      const left = strokes(trunk) - cut.hits
      return 'Weiterschlagen · noch ' + left + (left === 1 ? ' Hieb' : ' Hiebe')
    }
    if (cut.stage === 'down') return 'Stamm entasten'
    return 'Stammstück spalten · noch ' + cut.bolts
  }
  // Fall away from the woodcutter, but never onto a roof, the parked
  // snowmobile or the lake. Prefer a gap between the neighbouring trees.
  private lane(t: Trunk, yaw: number) {
    let best = yaw,
      low = Infinity
    for (let k = 0; k < 15; k++) {
      const turn = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.3
      const way = yaw + turn
      let cost = Math.abs(turn) * 1.3
      for (let d = 0.8; d < t.h; d += 0.6) {
        const x = t.x - Math.sin(way) * d,
          z = t.z - Math.cos(way) * d
        if (z < shore(x) + 0.6) cost += 3
        if (this.world.vehicle?.contains(x, z)) cost += 60
        if (Math.hypot(x - forestCabin.x, z - forestCabin.z + 0.7) < 5) cost += 60
        if (this.world.solids.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.9 && Math.abs(z - b.z) < b.d / 2 + 0.9))
          cost += 60
        if (d > 1.4 && this.world.stone(x, z)) cost += 2.2
        for (const o of this.near(x, z, 0.6))
          if (o !== t && Math.hypot(o.x - x, o.z - z) < 0.55 && !this.of(o)) cost += 1.6
      }
      if (cost < low) {
        low = cost
        best = way
      }
    }
    return wrap(best)
  }
  strike(a: Aim, yaw: number, room = true, goal?: Lift['goal']): 'chop' | 'fall' | 'limb' | 'wood' | 'full' {
    let { cut } = a
    const { trunk } = a
    if (!cut) {
      cut = { trunk, stage: 'notch', hits: 0, yaw, angle: 0, rate: 0, rest: 0, bolts: 0, lying: [], shake: 0, boxes: [] }
      this.cuts.push(cut)
    }
    if (cut.stage === 'bolts' && !room) return 'full'
    cut.shake = 1
    if (cut.stage === 'notch') {
      if (!cut.hits) cut.yaw = yaw
      cut.hits++
      this.onEvent('chop', cut, 1)
      if (cut.hits < strokes(trunk)) return 'chop'
      cut.yaw = this.lane(trunk, cut.yaw)
      cut.stage = 'fall'
      cut.angle = 0.03
      cut.rate = 0.02
      cut.rest = this.lie(trunk, cut.yaw)
      this.onEvent('crack', cut, 1)
      return 'fall'
    }
    if (cut.stage === 'down') {
      cut.hits++
      this.onEvent('limb', cut, 1)
      if (cut.hits < strokes(trunk) + limbing) return 'chop'
      cut.stage = 'bolts'
      cut.bolts = boltCount(trunk)
      cut.lying = upTo(cut.bolts)
      trunk.pose(null)
      this.settle(cut)
      return 'limb'
    }
    const piece = a.piece ?? Math.max(...cut.lying)
    cut.lying = cut.lying.filter((i) => i !== piece)
    cut.bolts = cut.lying.length
    if (goal) this.lifts.push({ trunk, yaw: cut.yaw, piece, age: 0, goal })
    this.onEvent(goal ? 'lift' : 'split', cut, 1)
    if (!cut.bolts) cut.stage = 'gone'
    this.settle(cut)
    return 'wood'
  }
  private lie(t: Trunk, yaw: number) {
    const span = t.h * 0.82
    const x = t.x - Math.sin(yaw) * span,
      z = t.z - Math.cos(yaw) * span
    const slope = Math.atan2(snow(x, z) - snow(t.x, t.z) - 0.1, span)
    return Math.max(1.05, Math.min(2.1, Math.PI / 2 - slope))
  }
  // Swap the collision of an upright tree for its stump and fallen stem.
  private settle(cut: Cut) {
    const { trunk: t, yaw, stage, lying } = cut
    for (const b of cut.boxes) this.world.clear(b)
    cut.boxes.length = 0
    if (stage === 'notch') return
    this.world.clear(t.box)
    cut.boxes.push(this.world.scatter(t.x, t.z, t.box.w, t.box.d, true))
    if (stage === 'fall' || stage === 'gone') return
    const length = stage === 'down' ? t.h * 0.7 : boltAt(Math.max(...lying)) + 0.5
    for (let d = 0.7; d < length; d += 0.5) {
      if (stage === 'bolts' && !lying.some((i) => Math.abs(boltAt(i) - d) < 0.6)) continue
      cut.boxes.push(
        this.world.scatter(t.x - Math.sin(yaw) * d, t.z - Math.cos(yaw) * d, 0.36, 0.36, true),
      )
    }
  }
  get moving() {
    return this.cuts.some((c) => c.stage === 'fall')
  }
  update(dt: number) {
    for (const l of this.lifts) l.age += dt / liftTime
    if (this.lifts.some((l) => l.age >= 1)) this.lifts = this.lifts.filter((l) => l.age < 1)
    for (const c of this.cuts) {
      c.shake = Math.max(0, c.shake - dt * 2.6)
      if (c.stage !== 'fall') continue
      // A rod pivoting on its hinge. The crown carries most of the weight
      // and most of the air resistance.
      const h = c.trunk.h * 0.7
      const n = Math.max(1, Math.ceil(dt * 120)),
        step = dt / n
      for (let i = 0; i < n; i++) {
        c.rate += ((1.5 * 9.81) / h) * Math.sin(c.angle) * step - 0.16 * c.rate * Math.abs(c.rate) * step
        c.angle += c.rate * step
        if (c.angle < c.rest) continue
        c.angle = c.rest
        const power = c.rate * c.trunk.h
        this.onEvent('thud', c, power)
        if (c.rate < 0.42) {
          c.stage = 'down'
          this.settle(c)
          break
        }
        c.rate *= -0.17
      }
    }
  }
  serialize() {
    const at = (n: number) => Math.round(n * 100) / 100
    return this.cuts.map((c) => [
      at(c.trunk.x),
      at(c.trunk.z),
      c.hits,
      at(c.yaw),
      // A tree caught in the middle of its fall is found on the ground.
      ['notch', 'down', 'down', 'bolts', 'gone'][['notch', 'fall', 'down', 'bolts', 'gone'].indexOf(c.stage)],
      c.bolts,
      ...(c.stage === 'bolts' ? [c.lying] : []),
    ])
  }
  reset() {
    for (const c of this.cuts) {
      for (const b of c.boxes) this.world.clear(b)
      if (c.stage !== 'notch') {
        const { x, z, w, d } = c.trunk.box
        this.world.clear(c.trunk.box)
        c.trunk.box = this.world.scatter(x, z, w, d)
      }
      c.stage = 'notch'
      c.angle = c.hits = 0
    }
    const restored = this.cuts.map((c) => c.trunk)
    this.cuts = []
    this.lifts = []
    return restored
  }
  restore(raw: unknown) {
    this.reset()
    if (!Array.isArray(raw)) return
    for (const row of raw.slice(0, 600)) {
      if (!Array.isArray(row)) continue
      const [x, z, hits, yaw, stage, bolts, left] = row
      if (![x, z, hits, yaw, bolts].every(Number.isFinite)) continue
      if (!['notch', 'down', 'bolts', 'gone'].includes(stage)) continue
      let trunk: Trunk | undefined
      for (const t of this.near(x, z, 0.1))
        if (Math.abs(t.x - x) < 0.02 && Math.abs(t.z - z) < 0.02 && !this.of(t)) trunk = t
      if (!trunk || hits < 1 || hits > strokes(trunk) + limbing) continue
      if (stage === 'notch' && hits >= strokes(trunk)) continue
      const cut: Cut = {
        trunk,
        stage,
        hits,
        yaw,
        angle: 0,
        rate: 0,
        rest: 0,
        shake: 0,
        bolts: stage === 'bolts' ? Math.max(1, Math.min(boltCount(trunk), Math.round(bolts))) : 0,
        lying: [],
        boxes: [],
      }
      const known =
        Array.isArray(left) &&
        left.length === cut.bolts &&
        new Set(left).size === cut.bolts &&
        left.every((i) => Number.isInteger(i) && i >= 0 && i < boltCount(cut.trunk))
      cut.lying = known ? [...left] : upTo(cut.bolts)
      if (stage !== 'notch') cut.angle = cut.rest = this.lie(trunk, yaw)
      this.cuts.push(cut)
      this.settle(cut)
    }
  }
}
