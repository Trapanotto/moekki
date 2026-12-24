import { houseAt } from './interiors.ts'
import { sill } from './village.ts'
import { slots, type Slot } from './evening.ts'
import { clamp, deckHeight, floor, homes, inHome, type Point } from './grounds.ts'
import { forestCabin } from './region.ts'
import type { Player } from './player.ts'
import { escaped, type Spill } from './liquid.ts'
import type { Quaternion } from './engine/math.ts'

// The public origin is the bottom of the model, in metres above lake level.
// Vessels use a swing vector (pitch, roll) followed by world yaw. Logs
// retain YXZ so their long axis stays fixed through complete turns.
// Transient spring state is never serialized, so a save made mid-drag
// resumes as an ordinary falling object.
export type Placement = {
  pos: Point
  yaw: number
  quantity: number
  pitch: number
  roll: number
  velocity: Point
  angular?: Point
}
type Surface = 'wood' | 'snow' | 'wall' | 'item'
export type Contact = (slot: Slot, surface: Surface, speed: number, pos: Point) => void
type Motion = {
  rest: boolean
  tilt: number
  bank: number
  flow: number
  splash: number
  spin: number
  cooldown: number
  grounded: boolean
  base?: Slot
  gradeX: number
  gradeZ: number
  sampleX: number
  sampleZ: number
}
type Hand = { slot: Slot; goal: Point; yaw: number; previous?: Placement; velocity: Point; strain: number }

// A conservative swept foot print includes handles. Wood rolls about its
// long (local X) axis. Water and coffee add weight per remaining portion.
const items = {
  coffee: { radius: 0.101, height: 0.116, mass: 0.19, fill: 0.076, bounce: 0.16, friction: 0.39 },
  lamp: { radius: 0.147, height: 0.528, mass: 0.86, fill: 0, bounce: 0.09, friction: 0.54 },
  wood: { radius: 0.205, height: 0.086, mass: 0.63, fill: 0, bounce: 0.19, friction: 0.37 },
  water: { radius: 0.14, height: 0.316, mass: 0.74, fill: 0.84, bounce: 0.055, friction: 0.61 },
}
export const weight = (slot: Slot, quantity: number) => items[slot].mass + quantity * items[slot].fill
// Effective radii and body heights exclude handles. Handles still take
// part in collision detection, but carry little mass relative to the body.
const shells = {
  coffee: { radius: 0.057, height: 0.114 },
  water: { radius: 0.111, height: 0.192 },
  lamp: { radius: 0.096, height: 0.285 },
  wood: { radius: 0.064, height: 0.086 },
}
export function inertia(slot: Slot, quantity: number): Point {
  const mass = weight(slot, quantity)
  const { radius: r, height: h } = shells[slot]
  const across = (mass * (3 * r * r + h * h)) / 12
  const axis = mass * r * r * 0.5
  if (slot === 'wood') {
    const end = (mass * (3 * r * r + 0.38 ** 2)) / 12
    return [axis, end, end]
  }
  return [across, axis, across]
}
// Applying two Euler angles in succession made a diagonal knock less
// effective than a straight one, leaving a fallen mug perched on its rim.
// Use the same exponential map for the rendered mesh and its contacts.
export function orientVessel(out: Quaternion, m: Placement) {
  const a = Math.hypot(m.pitch, m.roll)
  const scale = a > 1e-8 ? Math.sin(0.5 * a) / a : 0.5
  const c = Math.cos(m.yaw * 0.5),
    s = Math.sin(m.yaw * 0.5),
    w = Math.cos(0.5 * a)
  return out.set((c * m.pitch + s * m.roll) * scale, s * w, (c * m.roll - s * m.pitch) * scale, c * w)
}
function migrateEuler(m: Placement) {
  const p = m.pitch * 0.5,
    r = m.roll * 0.5
  const x = Math.sin(p) * Math.cos(r),
    z = Math.sin(r) * Math.cos(p)
  const y = -Math.sin(p) * Math.sin(r),
    w = Math.cos(p) * Math.cos(r)
  const turn = Math.atan2(y, w)
  const length = Math.hypot(x, z)
  const scale = length < 1e-12 ? 2 : (2 * Math.atan2(length, Math.hypot(w, y))) / length
  m.yaw += turn * 2
  m.pitch = scale * (Math.cos(turn) * x - Math.sin(turn) * z)
  m.roll = scale * (Math.cos(turn) * z + Math.sin(turn) * x)
}
function upAxis(m: Placement): Point {
  const a = Math.hypot(m.pitch, m.roll)
  const scale = a > 1e-8 ? Math.sin(a) / a : 1
  const x = -m.roll * scale,
    z = m.pitch * scale
  const c = Math.cos(m.yaw),
    s = Math.sin(m.yaw)
  return [c * x + s * z, Math.cos(a), -s * x + c * z]
}
// The world position tracks the footprint centre, while these two meshes
// pivot about their base. Keep their centres aligned as they tip over.
export function modelOrigin(slot: Slot, m: Placement): Point {
  if ((slot !== 'water' && slot !== 'lamp') || (!m.pitch && !m.roll)) return m.pos
  const [x, , z] = upAxis(m),
    half = shells[slot].height / 2
  return [m.pos[0] - x * half, m.pos[1], m.pos[2] - z * half]
}
function span(slot: Slot, m: Placement) {
  if (slot === 'wood') return items.wood.height
  const c = Math.abs(Math.cos(Math.hypot(m.pitch, m.roll)))
  const tilted = 2 * shells[slot].radius
  return items[slot].height * c + tilted * Math.sqrt(Math.max(0, 1 - c * c))
}
export function centerHeight(slot: Slot, m: Placement) {
  if (slot === 'wood') return modelLift(slot, m) + 0.055
  const c = Math.abs(Math.cos(Math.hypot(m.pitch, m.roll)))
  return shells[slot].height * 0.5 * c + shells[slot].radius * Math.sqrt(Math.max(0, 1 - c * c))
}
// The log is a circular segment, with its cut face 13 mm above the centre
// of the bark. Its centre drops as the sawn face comes to rest underneath.
export function modelLift(slot: Slot, m: Placement) {
  if (slot !== 'wood') {
    const tilt = Math.cos(Math.hypot(m.pitch, m.roll))
    const projection = shells[slot].radius * Math.sqrt(Math.max(0, 1 - tilt * tilt))
    if (slot === 'coffee') return projection + 0.055 * (Math.abs(tilt) - 1)
    return projection + shells[slot].height * Math.max(0, -tilt)
  }
  const c = Math.cos(m.pitch)
  const bark = c >= -0.21 ? 0.064 : 0.063 * Math.abs(Math.sin(m.pitch)) - 0.013 * c
  return bark - 0.009 * c - 0.055
}
export function bounds(slot: Slot, m: Placement): Point {
  const { radius, height } = items[slot]
  if (slot === 'wood')
    return [0.074 + 0.125 * Math.abs(Math.cos(m.yaw)), height / 2, 0.074 + 0.125 * Math.abs(Math.sin(m.yaw))]
  if (slot === 'water' || slot === 'lamp') {
    const [x, , z] = upAxis(m)
    const arm = height - shells[slot].height * 0.5
    return [Math.max(radius, Math.abs(x) * arm), span(slot, m) * 0.5, Math.max(radius, Math.abs(z) * arm)]
  }
  return [radius, span(slot, m) / 2, radius]
}
export function body(pos: Point, yaw: number, quantity: number): Placement {
  return { pos: [...pos], yaw, quantity, velocity: [0, 0, 0], pitch: 0, roll: 0, angular: [0, 0, 0] }
}
export const slotOf = (id: string) => slots.find((k) => id === k + '-placed' || id === k)
const finite = (p: Point) => p.length === 3 && p.every(Number.isFinite)
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const gravity = 9.81
const desk = { x: 5.84, z: 0.15, w: 0.697, d: 0.424, top: 1.417, bottom: 1.333 }
const nearTable = (x: number, z: number) => Math.abs(x - desk.x) < 1.02 && Math.abs(z - desk.z) < 0.73
const overlapsTop = (x: number, z: number, r: number) =>
  Math.abs(x - desk.x) < desk.w + r && Math.abs(z - desk.z) < desk.d + r
export const wetFloor = (x: number, z: number, y: number) =>
  overlapsTop(x, z, 0) && y >= desk.top ? desk.top : floor(x, z)
export function dropContact(origin: Point, vx: number, vy: number, vz: number) {
  const [x, y, z] = origin
  const flight = (h: number) => (vy + Math.sqrt(vy * vy + 2 * gravity * Math.max(0, y - h))) / gravity
  // Intersect the tabletop plane first. Iterating a discontinuous height
  // field can jump back and forth between the table edge and floor.
  if (y >= desk.top) {
    const t = flight(desk.top)
    if (overlapsTop(x + vx * t, z + vz * t, 0)) return { ground: desk.top, flight: t }
  }
  let ground = floor(x, z)
  for (let i = 0; i < 5; i++) {
    const t = flight(ground)
    const h = floor(x + vx * t, z + vz * t)
    if (Math.abs(h - ground) < 0.0002) return { ground: h, flight: t }
    ground = h
  }
  return { ground, flight: flight(ground) }
}
// Rectangular and circular footprints of the bound journal, pencil, books,
// tea service, candle and bottle already present in the cabin.
const clutter = [
  { x: 5.527, z: 0.413, w: 0.21, d: 0.166, h: 0.044 },
  { x: 5.806, z: 0.438, w: 0.061, d: 0.094, h: 0.021 },
  { x: 6.211, z: 0.302, w: 0.16, d: 0.185, h: 0.153 },
  { x: 5.419, z: 0.002, r: 0.148, h: 0.151 },
  { x: 5.84, z: 0.15, r: 0.099, h: 0.284 },
  { x: 6.283, z: -0.092, r: 0.089, h: 0.355 },
]
function clutterHeight(x: number, z: number, r: number) {
  let h = 0
  for (const o of clutter) {
    const dx = Math.abs(x - o.x),
      dz = Math.abs(z - o.z)
    if (
      o.r
        ? dx * dx + dz * dz < (o.r + r) ** 2
        : Math.max(0, dx - o.w!) ** 2 + Math.max(0, dz - o.d!) ** 2 < r * r
    )
      h = Math.max(h, o.h)
  }
  return desk.top + h
}
function ceiling(x: number, z: number) {
  for (const id of ['cabin', 'sauna'] as const)
    if (inHome(x, z, id)) return homes[id].floor + homes[id].h - 0.09
  if (Math.abs(x - forestCabin.x) < forestCabin.w / 2 && Math.abs(z - forestCabin.z) < forestCabin.d / 2)
    return forestCabin.floor + 2.41
  const guest = houseAt(x, z)
  if (guest) return guest.house.y + sill + guest.rooms[0].top - 0.09
  return Infinity
}
// Grounds uses a 22 cm walking clearance, sufficient for every loose prop.
// Replace only the table's solid walking box with its actual top, apron and
// four legs. Never relax the other walls to reach a spot behind the table.
function blocked(p: Player, k: Slot, x: number, y: number, z: number) {
  if (!nearTable(x, z)) return p.world.blocked(x, z, p.s)
  const { radius: r, height: h } = items[k]
  for (const b of p.world.solids) {
    if ((b.x === desk.x && b.z === desk.z) || (b.door && p.s.door[b.door])) continue
    if (Math.abs(x - b.x) < b.w * 0.5 + r && Math.abs(z - b.z) < b.d * 0.5 + r) return true
  }
  if (!overlapsTop(x, z, r)) return false
  if (y >= desk.top - 1e-6) return y + 1e-6 < clutterHeight(x, z, r)
  const side = Math.abs(x - desk.x),
    front = Math.abs(z - desk.z)
  if (Math.abs(side - 0.556) < 0.05 + r && Math.abs(front - 0.32) < 0.05 + r) return true
  return y + h > underTable(x, z, r) + 1e-6
}
function underTable(x: number, z: number, r: number) {
  const side = Math.abs(x - desk.x),
    front = Math.abs(z - desk.z)
  return side < 0.595 + r && front < 0.35 + r && (side > 0.53 - r || front > 0.292 - r) ? 1.18 : desk.bottom
}

function support(k: Slot, x: number, y: number, z: number) {
  const r = items[k].radius
  if (y >= desk.top - 1e-6 && overlapsTop(x, z, r)) return clutterHeight(x, z, r)
  return floor(x, z)
}
function intersects(k: Slot, a: Point, l: Slot, b: Point, ha = items[k].height, hb = items[l].height) {
  return (
    a[1] + ha > b[1] + 1e-6 &&
    b[1] + hb > a[1] + 1e-6 &&
    (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 < (items[k].radius + items[l].radius) ** 2
  )
}
const idle = (): Motion => ({
  rest: false,
  grounded: false,
  tilt: 0,
  bank: 0,
  flow: 0,
  splash: 0,
  spin: 0,
  cooldown: 0,
  gradeX: 0,
  gradeZ: 0,
  sampleX: Infinity,
  sampleZ: Infinity,
})
const maxSpeed = (v: Point, limit: number) => {
  const speed = Math.hypot(...v)
  if (speed > limit) for (let i = 0; i < 3; i++) v[i] *= limit / speed
}
// Use the powder under the full footprint. Tiny grooves compress under
// load instead of tipping a mug each time it crosses a patch of grain.
function grade(state: Motion, x: number, z: number) {
  if (Math.abs(state.sampleX - x) + Math.abs(state.sampleZ - z) < 0.046) return
  state.sampleX = x
  state.sampleZ = z
  const a = (floor(x + 0.2, z) - floor(x - 0.2, z)) / 0.4
  const b = (floor(x, z + 0.2) - floor(x, z - 0.2)) / 0.4
  const slope = Math.hypot(a, b)
  const scale = clamp((slope - 0.15) / 0.09, 0, 1) * Math.min(1, 0.87 / Math.max(0.001, slope))
  state.gradeX = a * scale
  state.gradeZ = b * scale
}

export class Props {
  readonly placed: Partial<Record<Slot, Placement>> = {}
  readonly spills: Spill[] = []
  hand?: Hand
  private motions: Record<Slot, Motion> = { coffee: idle(), lamp: idle(), wood: idle(), water: idle() }
  // Render the same instant as the interpolated camera. Keep these poses
  // out of game saves and never feed a presentation value back into physics.
  private frames = new WeakMap<Placement, { before: Placement; display: Placement }>()
  private snapshot(m: Placement) {
    let frame = this.frames.get(m)
    if (!frame) {
      frame = { before: body(m.pos, m.yaw, m.quantity), display: body(m.pos, m.yaw, m.quantity) }
      this.frames.set(m, frame)
    }
    const a = frame.before
    for (let i = 0; i < 3; i++) a.pos[i] = m.pos[i]
    a.yaw = m.yaw
    a.pitch = m.pitch
    a.roll = m.roll
  }
  sample(k: Slot, alpha: number) {
    const m = this.placed[k]
    if (!m || alpha >= 1) return m
    const frame = this.frames.get(m)
    if (!frame) return m
    const { before: a, display: q } = frame
    // Repairs and restores are discontinuities, not motions through walls.
    if (distance(a.pos, m.pos) > 0.25) return m
    const t = Math.max(0, alpha)
    for (let i = 0; i < 3; i++) {
      q.pos[i] = a.pos[i] + (m.pos[i] - a.pos[i]) * t
      q.velocity[i] = m.velocity[i]
      if (q.angular) q.angular[i] = m.angular?.[i] ?? 0
    }
    q.yaw = a.yaw + (m.yaw - a.yaw) * t
    const angle = m.pitch - a.pitch
    if (k === 'wood') {
      q.pitch =
        a.pitch + (Math.abs(angle) > Math.PI ? Math.atan2(Math.sin(angle), Math.cos(angle)) : angle) * t
      q.roll = a.roll + (m.roll - a.roll) * t
    } else {
      // The principal swing wraps at half a turn. Interpolate across the
      // seam on the short arc, including simultaneous pitch and roll.
      const scale =
        Math.hypot(angle, m.roll - a.roll) > Math.PI
          ? 1 - (2 * Math.PI) / Math.max(0.001, Math.hypot(m.pitch, m.roll))
          : 1
      q.pitch = a.pitch + (m.pitch * scale - a.pitch) * t
      q.roll = a.roll + (m.roll * scale - a.roll) * t
    }
    q.quantity = m.quantity
    return q
  }
  private verify = false
  private keys: Slot[] = []
  private probe = 0
  private lastSolids = -1
  private doors = -1
  restore(k: Slot, m: Placement, legacy = false) {
    const b = body(m.pos, m.yaw, m.quantity)
    if (Array.isArray(m.velocity) && finite(m.velocity) && Math.hypot(...m.velocity) <= 9)
      b.velocity = [...m.velocity]
    if (Number.isFinite(m.pitch))
      b.pitch = k === 'wood' ? clamp(m.pitch, -64, 64) : clamp(m.pitch, -Math.PI, Math.PI)
    if (Number.isFinite(m.roll)) b.roll = clamp(m.roll, -Math.PI, Math.PI)
    if (legacy && k !== 'wood' && b.pitch && b.roll) migrateEuler(b)
    this.placed[k] = b
    this.motions[k] = idle()
    if (Array.isArray(m.angular) && finite(m.angular) && Math.hypot(...m.angular) <= 50) {
      b.angular = [...m.angular]
      ;[this.motions[k].tilt, this.motions[k].spin, this.motions[k].bank] = b.angular
    }
    this.verify = true
  }
  private free(p: Player, k: Slot, a: Point) {
    if (blocked(p, k, ...a) || a[1] + items[k].height > ceiling(a[0], a[2])) return false
    const m = this.placed[k]
    return !slots.some(
      (l) =>
        k !== l &&
        this.placed[l] &&
        intersects(
          k,
          a,
          l,
          this.placed[l]!.pos,
          m && a === m.pos ? span(k, m) : items[k].height,
          span(l, this.placed[l]!),
        ),
    )
  }
  destination(p: Player, k: Slot): Point | string {
    const { x, y, z, pitch, yaw } = p.view
    const dx = -Math.sin(yaw),
      dz = -Math.cos(yaw)
    const reach = (h: number) => (y - h) / Math.tan(Math.max(0.18, -pitch))
    const d = reach(desk.top)
    const table = pitch < -0.14 && d > 0 && d < 2.35 && overlapsTop(x + d * dx, z + d * dz, 0)
    let dist = d
    if (!table) {
      dist = 0
      for (let i = 0; i < 4; i++) dist = clamp(reach(floor(x + dx * dist, z + dz * dist)), 0.57, 1.6)
    }
    // First try the exact aim point. Sample concentric rings only for an
    // occupied patch, keeping placement continuous rather than snapping to slots.
    const r = items[k].radius
    const ax = x + dx * dist,
      az = z + dz * dist
    for (let ring = 0; ring <= (table ? 33 : 8); ring++) {
      const count = Math.max(1, ring * 6)
      for (let i = 0; i < count; i++) {
        const theta = (2 * Math.PI * i) / count
        const u = ax + Math.cos(theta) * ring * 0.029,
          v = az + Math.sin(theta) * ring * 0.029
        if (table && (!overlapsTop(u, v, -r * 0.76) || clutterHeight(u, v, r) > desk.top)) continue
        const point: Point = [u, table ? desk.top : floor(u, v), v]
        if (!this.free(p, k, point) || !p.world.visible(x, z, u, v, p.s, 'loose')) continue
        let clear = true
        for (let j = 1; j < 15; j++) {
          const t = j / 15
          const a = x + (u - x) * t,
            b = z + (v - z) * t
          if (
            blocked(
              p,
              k,
              a,
              table ? desk.top + 0.39 : Math.max(point[1], y - 0.22 - (y - 0.22 - point[1]) * t),
              b,
            )
          ) {
            clear = false
            break
          }
        }
        if (clear) return point
      }
    }
    return table ? 'Auf dem Tisch ist zu wenig Platz.' : 'Suche eine freie Stelle auf dem Boden.'
  }
  set(k: Slot, m: Placement, rest = true) {
    this.placed[k] = m
    this.motions[k] = { ...idle(), rest }
  }
  grasp(p: Player, k: Slot, quantity: number, initial?: Point) {
    const previous = this.placed[k]
    const { x, y, z, yaw } = p.view
    let target: Point = initial ?? [
      x - 0.55 * Math.sin(yaw),
      y - 0.34 - items[k].height * 0.5,
      z - 0.55 * Math.cos(yaw),
    ]
    if (previous) {
      target = previous.pos
      if (distance([x, y, z], target) > 3.35 || !p.world.visible(x, z, target[0], target[2], p.s, 'loose'))
        return false
    } else {
      if (!finite(target)) return false
      // Looking straight down brings the apparent hand close to the eye
      // axis. Preserve a little space for the wrist instead of refusing G.
      if (Math.hypot(target[0] - x, target[2] - z) < 0.2)
        target = [x - 0.2 * Math.sin(yaw), target[1], z - 0.2 * Math.cos(yaw)]
      const from: Point = [x, y - 0.31, z]
      const start = distance(target, from)
      if (start > 2.75) return false
      // Sweep from the player, stopping on the near side of a wall.
      const steps = Math.max(1, Math.ceil(start / 0.044))
      let last: Point | undefined
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        const a: Point = [
          x + (target[0] - x) * t,
          from[1] + (target[1] - from[1]) * t,
          z + (target[2] - z) * t,
        ]
        if (!this.free(p, k, a) || a[1] < support(k, ...a)) break
        last = a
      }
      if (!last || Math.hypot(last[0] - x, last[2] - z) < 0.17) return false
      target = last
      this.set(k, body(target, yaw, quantity), false)
    }
    this.hand = {
      slot: k,
      goal: [...target],
      yaw: previous?.yaw ?? yaw,
      previous: previous && {
        ...previous,
        pos: [...previous.pos],
        velocity: [...previous.velocity],
        angular: previous.angular && [...previous.angular],
      },
      velocity: [0, 0, 0],
      strain: 0,
    }
    this.motions[k] = idle()
    return true
  }
  aim(p: Player, goal: Point, yaw?: number) {
    if (!this.hand || !finite(goal)) return
    const { x, y, z } = p.view
    const reach = distance([x, y, z], goal)
    const t = reach < 2.4 ? 1 : (2.4 + 0.46 * Math.tanh((reach - 2.4) / 0.46)) / reach
    this.hand.goal = [x + (goal[0] - x) * t, y + (goal[1] - y) * t, z + (goal[2] - z) * t]
    if (yaw !== undefined && Number.isFinite(yaw)) this.hand.yaw = yaw
  }
  release(impulse?: Point, mode: 'free' | 'set' = 'free', point?: Point) {
    if (!this.hand) return
    const { slot: k, velocity } = this.hand
    this.hand = undefined
    const m = this.placed[k]!
    // Preserve hand motion on free release. The automatic gesture deliberately
    // decelerates above the surface. Never propel a prop through a wall just
    // because the hand's velocity before contact was still in the filter.
    for (let i = 0; i < 3; i++) {
      const v = m.velocity[i]
      m.velocity[i] =
        mode === 'set' || Math.abs(v) < 0.032
          ? 0
          : v * velocity[i] > 0
            ? 0.67 * v + 0.33 * velocity[i]
            : v * 0.6
    }
    maxSpeed(m.velocity, 3.85 / Math.pow(weight(k, m.quantity), 0.14))
    if (mode === 'set') {
      // A careful set arrests the rotational motion as the fingers open.
      const state = this.motions[k]
      state.spin = state.tilt = state.bank = 0
    }
    if (impulse) {
      const { height } = shells[k]
      const rim: Point = [m.pos[0], m.pos[1] + height * 0.94, m.pos[2]]
      const hard = Math.hypot(impulse[0], impulse[2]) > 1.25 * weight(k, m.quantity)
      this.push(k, impulse, point ?? (hard ? rim : undefined))
    }
    this.syncAngular(k, m)
  }
  // Δω = I⁻¹ (r × J). Transform the world impulse into the body yaw
  // frame. A grounded object initially pivots about its support edge, so
  // the transverse inertia includes the parallel-axis contribution.
  private torque(k: Slot, m: Placement, impulse: Point, point: Point, factor = 1) {
    const runtime = this.motions[k]
    const [ix, iy, iz] = inertia(k, m.quantity)
    const { height: h, radius: r } = shells[k]
    const c = Math.cos(m.yaw),
      s = Math.sin(m.yaw)
    const dx = clamp(point[0] - m.pos[0], -items[k].radius, items[k].radius)
    const dz = clamp(point[2] - m.pos[2], -items[k].radius, items[k].radius)
    const rx = c * dx - s * dz,
      rz = s * dx + c * dz
    const ry = clamp(point[1] - m.pos[1], 0, h) - (runtime.grounded ? 0 : h * 0.5)
    const jx = (c * impulse[0] - s * impulse[2]) * factor
    const jz = (s * impulse[0] + c * impulse[2]) * factor
    const jy = impulse[1] * factor
    const shift = runtime.grounded ? weight(k, m.quantity) * (r * r + h * h * 0.25) : 0
    runtime.spin = clamp(runtime.spin + (rz * jx - rx * jz) / iy, -9, 9)
    runtime.tilt = clamp(runtime.tilt + (ry * jz - rz * jy) / (ix + shift), -21, 21)
    runtime.bank = clamp(runtime.bank + (rx * jy - ry * jx) / (iz + shift), -21, 21)
    this.syncAngular(k, m)
  }
  private syncAngular(k: Slot, m: Placement) {
    const state = this.motions[k]
    const w = (m.angular ??= [0, 0, 0])
    w[0] = state.tilt
    w[1] = state.spin
    w[2] = state.bank
  }
  push(k: Slot, impulse: Point, point?: Point) {
    const m = this.placed[k]
    if (!m || this.hand?.slot === k || !finite(impulse) || (point && !finite(point))) return false
    const mass = weight(k, m.quantity)
    const v = m.velocity
    const len = Math.hypot(...impulse)
    const scale = Math.min(1 / mass, 7 / Math.max(0.001, len))
    for (let i = 0; i < 3; i++) v[i] += impulse[i] * scale
    maxSpeed(v, 7)
    const state = this.motions[k]
    state.rest = false
    if (point) this.torque(k, m, impulse, point, Math.min(1, scale * mass))
    return true
  }
  private pour(k: 'water' | 'coffee', m: Placement, state: Motion, dt: number) {
    if (!m.quantity) {
      state.flow = state.splash = 0
      return
    }
    const [x, y, z] = upAxis(m)
    const excess = escaped(k, m.quantity, y)
    state.flow = excess > 0 ? state.flow + dt * (0.28 + excess) : 0
    if (state.flow < 0.073 && state.splash < 1) return
    state.flow = 0
    state.splash = 0
    const { radius: r, height: h } = shells[k]
    const len = Math.hypot(x, z)
    const speed = Math.hypot(m.velocity[0], m.velocity[2])
    const a = len > 0.01 ? x / len : speed > 0.01 ? m.velocity[0] / speed : 1
    const b = len > 0.01 ? z / len : speed > 0.01 ? m.velocity[2] / speed : 0
    // The liquid departs from the lowest rim point, with that point's
    // velocity (translation + angular cross radius). Preserve a little
    // of the upward splash only on impact, not while draining on its side.
    const reach = len * h * 0.5 + r * y
    const arm = 0.5 * h * y - r * len
    const spin = state.spin
    const turn = (m.pitch * state.tilt + m.roll * state.bank) / Math.max(0.001, Math.hypot(m.pitch, m.roll))
    const jet = clamp(0.45 + arm * turn, 0.16, 1.45)
    const ox = m.pos[0] + reach * a,
      oz = m.pos[2] + reach * b
    const oy = m.pos[1] + Math.max(0.012, centerHeight(k, m) + arm)
    const landing = wetFloor(ox, oz, oy)
    this.spills.push({
      vessel: k,
      age: 0,
      floor: landing,
      origin: [ox, oy, oz],
      velocity: [
        m.velocity[0] * 0.79 + jet * a + spin * reach * b,
        clamp(0.17 + 0.37 * Math.max(0, y) + m.velocity[1] * 0.65 - turn * reach, -4, 1.72),
        m.velocity[2] * 0.79 + jet * b - spin * reach * a,
      ],
    })
    if (this.spills.length > 8) this.spills.shift()
    m.quantity--
  }
  private repair(p: Player, k: Slot, m: Placement) {
    const [x, y, z] = m.pos
    const h = support(k, x, y, z)
    if (this.free(p, k, m.pos) && y <= h + 3.3 && y >= h - 0.1) {
      m.pos[1] = Math.max(y, h)
      return
    }
    // A swinging door can encroach only a few millimetres per frame.
    // Correct the shortest distance at the current height, preserving the
    // same body and the hand spring, instead of resetting it on the floor.
    if (y >= h - 0.12 && y < h + 3.3) {
      for (let r = 0.004; r < 0.55; r *= 1.48)
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8
          const u = x + Math.cos(a) * r,
            v = z + Math.sin(a) * r
          const candidate: Point = [u, Math.max(y, support(k, u, y, v)), v]
          if (!this.free(p, k, candidate)) continue
          m.pos = candidate
          this.motions[k].rest = false
          return
        }
    }
    // Old table slots, a closing door or changed terrain may obstruct the
    // saved point. Resolve locally before falling back to the arrival path.
    for (const [u, v] of [
      [x, z],
      [-7.25, 7.81],
      [p.view.x, p.view.z],
    ]) {
      for (let j = 0; j < 320; j++) {
        const r = 0.126 * Math.sqrt(j),
          a = u + Math.cos(j * 2.4) * r,
          b = v + Math.sin(j * 2.4) * r
        const q: Point = [a, overlapsTop(a, b, -0.08) && y > 1.32 ? desk.top : floor(a, b), b]
        if (this.free(p, k, q)) {
          this.set(k, body(q, m.yaw, m.quantity), false)
          return
        }
      }
    }
  }
  private contact(k: Slot, s: Surface, speed: number, notify?: Contact) {
    const state = this.motions[k]
    if (speed < 0.35) return
    if (state.cooldown > 0) {
      state.cooldown = 0.135
      return
    }
    state.cooldown = 0.135
    notify?.(k, s, speed, [...this.placed[k]!.pos])
  }
  private move(p: Player, k: Slot, m: Placement, dt: number, notify?: Contact) {
    const state = this.motions[k],
      def = items[k]
    state.cooldown -= dt
    const hand = this.hand?.slot === k ? this.hand : undefined
    const q = m.pos,
      v = m.velocity
    if (hand) {
      const frequency = 26 / Math.pow(weight(k, m.quantity), 0.19)
      const decay = Math.exp(-frequency * dt)
      const [gx, gy, gz] = hand.goal
      // On a tabletop reach clear the candle and books before lowering.
      const across = Math.hypot(q[0] - gx, q[2] - gz)
      const clearance =
        gy >= desk.top && overlapsTop(gx, gz, 0)
          ? Math.max(0, desk.top + 0.378 - gy) * clamp((across - 0.02) / 0.134, 0, 1)
          : 0
      for (let i = 0; i < 3; i++) {
        const delta = q[i] - (i === 1 ? gy + clearance : hand.goal[i])
        const j = v[i] + frequency * delta
        v[i] = clamp((v[i] - frequency * j * dt) * decay, -5.5, 5.5)
      }
      const angle = hand.yaw - m.yaw
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
      // Critically damped grip in angle space. The lamp handle lags a
      // quick wrist turn and the object carries angular momentum on release.
      const rate = frequency * 0.92
      const delta = (state.spin + rate * (rate * turn - state.spin) * dt) * Math.exp(-rate * dt)
      state.spin = clamp(delta, -9, 9)
      m.yaw += state.spin * dt
    } else {
      v[1] -= gravity * dt
      m.yaw += state.spin * dt
      state.spin *= Math.exp(-(state.grounded ? 5.3 : 0.18) * dt)
    }
    for (const i of [0, 2] as const) {
      if (!v[i]) continue
      const old = q[i]
      q[i] += v[i] * dt
      if (blocked(p, k, ...q) || floor(q[0], q[2]) - q[1] > 0.115) {
        // Sweep up to the contact plane rather than rebounding a full
        // step too early. Retain velocity tangent to a wall or table leg.
        let clear = old,
          stop = q[i]
        for (let j = 0; j < 6 && Math.abs(clear - stop) > 0.00045; j++) {
          q[i] = (clear + stop) * 0.5
          if (blocked(p, k, ...q) || floor(q[0], q[2]) - q[1] > 0.115) stop = q[i]
          else clear = q[i]
        }
        q[i] = clear
        if (!hand && Math.abs(v[i]) > 1.1 && k !== 'wood') {
          const impulse: Point = [0, 0, 0]
          impulse[i] = -v[i] * weight(k, m.quantity) * (1 + def.bounce)
          const contact: Point = [q[0], q[1] + shells[k].height * 0.8, q[2]]
          contact[i] += Math.sign(v[i]) * shells[k].radius
          this.torque(k, m, impulse, contact, 0.44)
          if (Math.abs(v[i]) > 2.15) state.splash = 1
        }
        this.contact(k, 'wall', Math.abs(v[i]), notify)
        v[i] *= hand || Math.abs(v[i]) < 0.45 ? 0 : -def.bounce
        if (hand) hand.velocity[i] = 0
      }
    }
    const [x, y, z] = q
    let ground = support(k, x, y, z)
    const height = span(k, m)
    let top = ceiling(x, z) - height
    let surface: Surface =
      (ground >= desk.top && overlapsTop(x, z, def.radius)) || deckHeight(x, z) !== undefined
        ? 'wood'
        : 'snow'
    if (y < desk.bottom && overlapsTop(x, z, def.radius))
      top = Math.min(top, underTable(x, z, def.radius) - height)
    const priorBase = state.base
    state.base = undefined
    for (const l of this.keys) {
      const b = this.placed[l]
      if (!b || l === k || Math.hypot(x - b.pos[0], z - b.pos[2]) >= def.radius + items[l].radius) continue
      const otherTop = b.pos[1] + span(l, b)
      if (
        (y >= otherTop - 1e-6 || (priorBase === l && Math.abs(y - otherTop) < 0.054)) &&
        otherTop > ground
      ) {
        ground = otherTop
        surface = 'item'
        state.base = l
      }
      if (y + height <= b.pos[1] + 1e-6) {
        // A load resting on this object is not a ceiling. Let the base
        // lift it through the same contact, retaining clearance overhead.
        const riding = this.motions[l].base === k && this.hand?.slot !== l
        if (riding) {
          const roof = ceiling(b.pos[0], b.pos[2])
          const under = b.pos[1] < desk.bottom && overlapsTop(b.pos[0], b.pos[2], items[l].radius)
          top = Math.min(
            top,
            (under ? Math.min(roof, underTable(b.pos[0], b.pos[2], items[l].radius)) : roof) -
              span(l, b) -
              height,
          )
        } else top = Math.min(top, b.pos[1] - height)
      }
    }
    q[1] = Math.max(ground, Math.min(top, y + v[1] * dt))
    // Follow a continuous downhill contact patch. Losing and regaining
    // contact at every grid sample would chatter and replay landing sounds.
    if (state.grounded && !hand && surface === 'snow' && v[1] <= 0 && y - ground < 0.064) q[1] = ground
    if (q[1] >= top && v[1] > 0) {
      this.contact(k, 'wall', v[1], notify)
      v[1] *= -0.07
    }
    const resting = q[1] <= ground + 0.0001
    state.grounded = resting
    if (!resting) state.base = undefined
    let edgeX = 0,
      edgeZ = 0
    if (resting && !hand) {
      // The broad collision envelope includes handles. Only a contact patch
      // below the centre of mass can actually support an object at rest.
      if (state.base) {
        const b = this.placed[state.base]!
        const dx = x - b.pos[0],
          dz = z - b.pos[2]
        const c = Math.cos(b.yaw),
          s = Math.sin(b.yaw)
        const side = dx * c - dz * s,
          forward = dx * s + dz * c
        const topRadius = state.base === 'water' ? 0.096 : state.base === 'lamp' ? 0.029 : 0.053
        const width = state.base === 'wood' ? 0.18 : topRadius
        if ((side / width) ** 2 + (forward / topRadius) ** 2 > 1) {
          edgeX = dx
          edgeZ = dz
        }
      } else if (overlapsTop(x, z, def.radius) && ground >= desk.top) {
        edgeX = x - clamp(x, desk.x - desk.w, desk.x + desk.w)
        edgeZ = z - clamp(z, desk.z - desk.d, desk.z + desk.d)
        if (ground > desk.top + 0.00001) {
          for (const o of clutter) {
            if (Math.abs(ground - desk.top - o.h) > 0.00001) continue
            const dx = x - o.x,
              dz = z - o.z
            if (o.r ? Math.hypot(dx, dz) > o.r * 0.56 : Math.abs(dx) > o.w! || Math.abs(dz) > o.d!) {
              edgeX = dx
              edgeZ = dz
            }
          }
        }
      }
    }
    const edge = Math.hypot(edgeX, edgeZ)
    const terrain = surface === 'snow' && resting && !hand
    if (terrain) grade(state, x, z)
    const sx = terrain ? state.gradeX : 0,
      sz = terrain ? state.gradeZ : 0
    const c = Math.cos(m.yaw),
      s = Math.sin(m.yaw)
    if (resting) {
      const rising = state.base ? Math.max(0, this.placed[state.base]!.velocity[1]) : 0
      const speed = rising - v[1]
      if (!hand && speed >= 0) q[1] = ground
      this.contact(k, surface, speed, notify)
      const bounce = !hand && speed > 0.84 && (!state.base || priorBase !== state.base)
      if (speed > 0) v[1] = rising + (bounce ? speed * def.bounce * (surface === 'snow' ? 0.31 : 1) : 0)
      if (!hand) {
        const incline = Math.hypot(sx, sz)
        const load = (gravity * dt) / (1 + incline ** 2)
        if (edge > 0.00001) {
          v[0] += (edgeX / edge) * load * 0.57
          v[2] += (edgeZ / edge) * load * 0.57
        } else {
          const sliding = Math.hypot(v[0], v[2]) > 0.015
          const roughness = def.friction * (terrain ? 1.45 : 1)
          const unstable = incline > roughness * (sliding ? 1 : 1.16)
          if (sliding || unstable) {
            v[0] -= sx * load
            v[2] -= sz * load
          }
          // A split log glides more easily across the grain, but resists
          // end-on sliding. Resolve friction in the local X/Z directions.
          // A slow push to the support carries the upper object along.
          // A sudden tug exceeds static friction and leaves the load behind.
          const base = state.base && this.placed[state.base]?.velocity
          const bx = base?.[0] ?? 0,
            bz = base?.[2] ?? 0
          const ax = (v[0] - bx) * c - (v[2] - bz) * s,
            az = (v[0] - bx) * s + (v[2] - bz) * c
          const drag = (roughness * load) / Math.max(0.00001, Math.hypot(ax, az))
          const along = ax * Math.max(0, 1 - drag * (k === 'wood' ? 1.31 : 1))
          const across = az * Math.max(0, 1 - drag * (k === 'wood' ? 0.75 : 1))
          const dx = bx + along * c + across * s - v[0]
          const dz = bz + across * c - along * s - v[2]
          if (base && state.base && this.hand?.slot !== state.base) {
            // Friction acts on both bodies. The two velocities cannot
            // cross while the surface below the load is free to move.
            const lower = weight(state.base, this.placed[state.base]!.quantity)
            const share = lower / (lower + weight(k, m.quantity))
            v[0] += dx * share
            v[2] += dz * share
            base[0] -= dx * (1 - share)
            base[2] -= dz * (1 - share)
            if (Math.abs(dx) + Math.abs(dz) > 0.0001) this.motions[state.base].rest = false
          } else {
            v[0] += dx
            v[2] += dz
          }
        }
        if (speed > 0.5 && k === 'wood') {
          const slip = v[0] * s + v[2] * c - state.tilt * 0.064
          state.tilt += clamp(slip * 6, -speed * 0.82, speed * 0.82)
        }
        if (k !== 'wood' && speed > 2.5 && Math.hypot(v[0], v[2]) > 1.56) state.splash = 1
      }
    }
    const forward = v[2] * c + v[0] * s,
      lateral = v[0] * c - v[2] * s
    const slopePitch = -Math.atan(sx * s + sz * c)
    const slopeRoll = Math.atan(sx * c - sz * s)
    const airborne = !resting && !hand
    const priorLift = airborne ? centerHeight(k, m) : 0
    const rolling = k === 'wood' && resting && !hand && Math.abs(forward) > 0.14
    const restAngle = k === 'wood' ? Math.round((m.pitch - slopePitch) / Math.PI) * Math.PI : 0
    const pitch = restAngle + slopePitch + clamp(0.091 * forward, -0.096, 0.096)
    const roll = slopeRoll + clamp(-0.043 * lateral, -0.09, 0.09)
    let settledPitch = restAngle + slopePitch,
      settledRoll = slopeRoll
    if (rolling) {
      // No-slip angular speed on the round bark. Damp the transition back
      // onto the cut face rather than snapping the orientation on release.
      state.tilt += (clamp(forward / 0.064, -25, 25) - state.tilt) * (1 - Math.exp(-31 * dt))
    } else if ((k === 'wood' && resting) || hand) {
      state.tilt += dt * (155 * (pitch - m.pitch) - 14 * state.tilt)
      state.bank += dt * (165 * (roll - m.roll) - 16 * state.bank)
    } else if (resting) {
      // Gravity resolved about the active contact edge. Once the mass
      // centre passes that edge the torque changes sign and the body
      // settles on its side. Damping increases near either stable pose.
      const { radius: r, height: h } = shells[k]
      const mass = weight(k, m.quantity)
      const d = h * 0.5
      const pivot = mass * (r * r + d * d) + inertia(k, m.quantity)[0]
      const ax = m.pitch - slopePitch,
        az = m.roll - slopeRoll
      const angle = Math.hypot(ax, az)
      const nx = ax / Math.max(angle, 0.001),
        nz = az / Math.max(angle, 0.001)
      const side = angle > Math.atan2(r, d)
      if (side) {
        settledPitch += nx * Math.PI * 0.5
        settledRoll += nz * Math.PI * 0.5
      }
      const lever = d * Math.sin(angle) - r * Math.cos(angle)
      const force = (mass * gravity * lever) / pivot
      const damp = Math.exp(-(angle < 0.17 || angle > 1.31 ? 15 : 3.9) * dt)
      // Over-rotated throws have to rock back onto the nearest side.
      // A unilateral impact arrests outward motion but never hard-clamps
      // the attitude at the first frame of contact.
      const swing =
        angle > Math.PI / 2
          ? -Math.min(128, (angle - Math.PI / 2) * 274)
          : force * clamp(Math.min(angle, Math.PI / 2 - angle) / 0.14, 0, 1)
      state.tilt = (state.tilt + nx * swing * dt) * damp
      state.bank = (state.bank + nz * swing * dt) * damp
      if (edge > 0.001) {
        state.tilt += (dt * 32 * (edgeX * s + edgeZ * c)) / edge
        state.bank -= (dt * 32 * (edgeX * c - edgeZ * s)) / edge
      }
    } else {
      state.tilt *= Math.exp(-0.42 * dt)
      state.bank *= Math.exp(-0.42 * dt)
    }
    if (rolling) state.bank *= Math.exp(-12 * dt)
    m.pitch += state.tilt * dt
    m.roll += state.bank * dt
    if (k !== 'wood' && !hand) {
      const turn = Math.hypot(m.pitch, m.roll)
      if (airborne && turn > Math.PI) {
        const scale = 1 - (2 * Math.PI) / turn
        m.pitch *= scale
        m.roll *= scale
      }
      const ax = m.pitch - slopePitch,
        az = m.roll - slopeRoll
      const angle = Math.hypot(ax, az)
      if (resting && angle > Math.PI * 0.5) {
        const nx = ax / angle,
          nz = az / angle
        const outward = Math.max(0, state.tilt * nx + state.bank * nz)
        this.contact(k, surface, outward * shells[k].height, notify)
        state.tilt -= 1.1 * outward * nx
        state.bank -= 1.1 * outward * nz
      }
    }
    if (airborne) {
      // The render anchor is the lowest point. In free flight gravity
      // acts on the centre of mass, not that point as the body rotates.
      q[1] = clamp(q[1] + priorLift - centerHeight(k, m), ground, Math.max(ground, top))
    }
    if (!hand && (k === 'water' || k === 'coffee')) this.pour(k, m, state, dt)
    if (hand) {
      const gain = 1 - Math.exp(-31 * dt)
      for (let i = 0; i < 3; i++) hand.velocity[i] += (v[i] - hand.velocity[i]) * gain
    }
    if (
      !hand &&
      resting &&
      Math.hypot(...v) < 0.004 &&
      edge <= 0.00001 &&
      Math.abs(state.spin) +
        Math.abs(state.tilt) +
        Math.abs(state.bank) +
        Math.abs(m.pitch - settledPitch) +
        Math.abs(m.roll - settledRoll) <
        0.003 &&
      state.flow === 0
    ) {
      v.fill(0)
      m.pitch = settledPitch % (2 * Math.PI) || 0
      m.roll = settledRoll || 0
      state.spin = state.tilt = state.bank = 0
      // Never sleep atop an active support. A sub-millimetre rise during
      // the second substep could otherwise resolve as a full side impact.
      state.rest = !state.base || this.motions[state.base].rest
    }
    this.syncAngular(k, m)
  }
  private pair(p: Player, a: Slot, b: Slot, u: Placement, v: Placement, notify?: Contact) {
    if (!intersects(a, u.pos, b, v.pos, span(a, u), span(b, v))) return false
    const dx = v.pos[0] - u.pos[0],
      dz = v.pos[2] - u.pos[2],
      d = Math.hypot(dx, dz)
    const nx = d ? dx / d : 1,
      nz = d ? dz / d : 0
    const push = items[a].radius + items[b].radius - d + 0.00001
    // A rotating base can gain height after its sweep, especially on a
    // two- or three-piece stack. Correct the shortest contact normal.
    const lower = u.pos[1] <= v.pos[1] ? a : b
    const upper = lower === a ? b : a
    const foot = this.placed[lower]!,
      load = this.placed[upper]!
    const overlap = foot.pos[1] + span(lower, foot) - load.pos[1]
    if (
      overlap <= Math.min(push, 0.042) &&
      this.hand?.slot !== upper &&
      (this.motions[upper].base === lower || load.pos[1] - foot.pos[1] > 0.06)
    ) {
      load.pos[1] += overlap
      load.velocity[1] = Math.max(foot.velocity[1], load.velocity[1])
      this.motions[upper].base = lower
      this.motions[upper].rest = false
      return true
    }
    const inverse = (slot: Slot, m: Placement) =>
      (this.hand?.slot === slot ? 0.12 : 1) / weight(slot, m.quantity)
    const ia = inverse(a, u),
      ib = inverse(b, v)
    const slide = (slot: Slot, m: Placement, by: number) => {
      const x = m.pos[0] + nx * by,
        z = m.pos[2] + nz * by
      if (blocked(p, slot, x, m.pos[1], z)) return false
      m.pos[0] = x
      m.pos[2] = z
      return true
    }
    const da = (push * ia) / (ia + ib)
    if (!slide(a, u, -da)) slide(b, v, push)
    else if (!slide(b, v, push - da)) slide(a, u, da - push)
    const dv = (u.velocity[0] - v.velocity[0]) * nx + (u.velocity[2] - v.velocity[2]) * nz
    if (dv > 0) {
      // Resolve slip at the two contact points, including their velocity
      // due to spin. Coulomb friction transfers yaw in a glancing blow.
      const sa = this.motions[a],
        sb = this.motions[b]
      const ra = items[a].radius,
        rb = items[b].radius
      const restitution = Math.sqrt(items[a].bounce * items[b].bounce)
      const impulse = ((1 + restitution) * dv) / (ia + ib)
      const slip =
        (u.velocity[0] - v.velocity[0]) * nz -
        (u.velocity[2] - v.velocity[2]) * nx +
        sa.spin * ra +
        sb.spin * rb
      const resistance =
        ia + ib + (ra * ra) / inertia(a, u.quantity)[1] + (rb * rb) / inertia(b, v.quantity)[1]
      const drag = impulse * Math.sqrt(items[a].friction * items[b].friction)
      const tangent = clamp(slip / resistance, -drag, drag)
      const jx = nx * impulse + nz * tangent,
        jz = nz * impulse - nx * tangent
      u.velocity[0] -= jx * ia
      u.velocity[2] -= jz * ia
      v.velocity[0] += jx * ib
      v.velocity[2] += jz * ib
      maxSpeed(u.velocity, 7)
      maxSpeed(v.velocity, 7)
      const h = Math.min(u.pos[1] + span(a, u), v.pos[1] + span(b, v))
      const point: Point = [
        u.pos[0] + nx * items[a].radius,
        0.5 * (Math.max(u.pos[1], v.pos[1]) + h),
        u.pos[2] + nz * items[a].radius,
      ]
      if (this.hand?.slot !== a) this.torque(a, u, [-jx, 0, -jz], point, 0.57)
      if (this.hand?.slot !== b) this.torque(b, v, [jx, 0, jz], point, 0.57)
      this.contact(a, 'item', dv, notify)
    }
    this.motions[a].rest = this.motions[b].rest = false
    return true
  }
  step(p: Player, dt: number, notify?: Contact) {
    if (!(dt > 0 && Number.isFinite(dt))) return false
    for (let i = this.spills.length - 1; i >= 0; i--)
      if ((this.spills[i].age += dt) > 27) this.spills.splice(i, 1)
    const keys = this.keys
    keys.length = 0
    for (const k of slots) if (this.placed[k]) keys.push(k)
    if (!keys.length) return false
    const palm = this.hand
    if (palm) {
      const q = this.placed[palm.slot]!.pos
      const reach = distance(q, [p.view.x, p.view.y, p.view.z])
      palm.strain = Math.max(0, palm.strain + dt * (reach > 3.29 ? 1 : -3))
      if (reach > 4.3 || palm.strain > 0.13) this.release(undefined, 'set')
    }
    let dirty = this.verify
    this.probe -= dt
    const doors = Number(p.s.door.cabin) + 2 * Number(p.s.door.sauna)
    const probe = this.probe <= 0 || this.lastSolids !== p.world.solids.length || doors !== this.doors
    if (probe) {
      this.probe = 0.15
      this.lastSolids = p.world.solids.length
      this.doors = doors
    }
    for (const k of keys) {
      const m = this.placed[k]!
      const state = this.motions[k]
      this.snapshot(m)
      if (this.verify || ((probe || !state.rest) && blocked(p, k, ...m.pos))) {
        this.repair(p, k, m)
        dirty = true
      }
      // A supporting object may have been taken away since this one slept.
      if (state.base && (!this.placed[state.base] || !this.motions[state.base].rest)) state.rest = false
      if (this.hand?.slot === k) this.motions[k].rest = false
    }
    this.verify = false
    if (keys.every((k) => this.motions[k].rest)) return dirty
    // Integrate supporting objects first, regardless of inventory order.
    if (keys.length > 1) keys.sort((a, b) => this.placed[a]!.pos[1] - this.placed[b]!.pos[1])
    // A 120 Hz internal step keeps even a hard toss below a handle width.
    const count = Math.ceil(Math.min(dt, 0.25) * 120)
    const h = Math.min(dt, 0.25) / count
    for (let n = 0; n < count; n++) {
      for (const k of keys) if (!this.motions[k].rest) this.move(p, k, this.placed[k]!, h, notify)
      // Extra contact passes handle chains (a mug between two heavier
      // props) without spending extra solver work on non-touching pairs.
      for (let pass = 0; pass < 3 && keys.length > 1; pass++) {
        let overlap = false
        for (let i = 0; i < keys.length; i++)
          for (let j = i + 1; j < keys.length; j++) {
            const a = keys[i],
              b = keys[j]
            if (this.pair(p, a, b, this.placed[a]!, this.placed[b]!, notify)) overlap = true
          }
        if (!overlap) break
      }
    }
    return true
  }
}
