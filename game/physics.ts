import { slots, type Slot } from './evening.ts'
import { clamp, deckHeight, floor, homes, inHome, type Point } from './grounds.ts'
import { forestCabin } from './region.ts'
import type { Player } from './player.ts'

// The public origin is the bottom of the model, in metres above lake level.
// YXZ rotations match the render transforms. Transient spring state is never
// serialized, so a save made mid-drag resumes as an ordinary falling object.
export type Placement = {
  pos: Point
  yaw: number
  quantity: number
  pitch: number
  roll: number
  velocity: Point
}
type Surface = 'wood' | 'snow' | 'wall' | 'item'
export type Contact = (slot: Slot, surface: Surface, speed: number, pos: Point) => void
type Motion = { rest: boolean; tilt: number; spin: number; cooldown: number }
type Hand = { slot: Slot; goal: Point; yaw: number; previous?: Placement }

// A conservative swept foot print includes handles. Wood rolls about its
// long (local X) axis. Water and coffee add weight per remaining portion.
const items = {
  coffee: { radius: 0.101, height: 0.116, mass: 0.19, fill: 0.076, bounce: 0.16, friction: 0.39 },
  lamp: { radius: 0.147, height: 0.528, mass: 0.86, fill: 0, bounce: 0.09, friction: 0.54 },
  wood: { radius: 0.205, height: 0.086, mass: 0.63, fill: 0, bounce: 0.19, friction: 0.37 },
  water: { radius: 0.14, height: 0.316, mass: 0.74, fill: 0.84, bounce: 0.055, friction: 0.61 },
}
export const weight = (slot: Slot, quantity: number) => items[slot].mass + quantity * items[slot].fill
export function bounds(slot: Slot, m: Placement): Point {
  const { radius, height } = items[slot]
  if (slot === 'wood')
    return [0.074 + 0.125 * Math.abs(Math.cos(m.yaw)), height / 2, 0.074 + 0.125 * Math.abs(Math.sin(m.yaw))]
  return [radius, height / 2, radius]
}
export function body(pos: Point, yaw: number, quantity: number): Placement {
  return { pos: [...pos], yaw, quantity, velocity: [0, 0, 0], pitch: 0, roll: 0 }
}
export const slotOf = (id: string) => slots.find((k) => id === k + '-placed' || id === k)
const finite = (p: Point) => p.length === 3 && p.every(Number.isFinite)
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const gravity = 9.81
const desk = { x: 5.84, z: 0.15, w: 0.697, d: 0.424, top: 1.417, bottom: 1.333 }
const nearTable = (x: number, z: number) => Math.abs(x - desk.x) < 1.02 && Math.abs(z - desk.z) < 0.73
const overlapsTop = (x: number, z: number, r: number) =>
  Math.abs(x - desk.x) < desk.w + r && Math.abs(z - desk.z) < desk.d + r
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
function intersects(k: Slot, a: Point, l: Slot, b: Point) {
  return (
    a[1] + items[k].height > b[1] + 1e-6 &&
    b[1] + items[l].height > a[1] + 1e-6 &&
    (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 < (items[k].radius + items[l].radius) ** 2
  )
}
const idle = (): Motion => ({ rest: false, tilt: 0, spin: 0, cooldown: 0 })

export class Props {
  readonly placed: Partial<Record<Slot, Placement>> = {}
  hand?: Hand
  private motions: Record<Slot, Motion> = { coffee: idle(), lamp: idle(), wood: idle(), water: idle() }
  private verify = false
  restore(k: Slot, m: Placement) {
    const b = body(m.pos, m.yaw, m.quantity)
    if (Array.isArray(m.velocity) && finite(m.velocity) && Math.hypot(...m.velocity) <= 9)
      b.velocity = [...m.velocity]
    for (const axis of ['pitch', 'roll'] as const)
      if (Number.isFinite(m[axis])) b[axis] = clamp(m[axis], -0.92, 0.92)
    this.placed[k] = b
    this.verify = true
  }
  private free(p: Player, k: Slot, a: Point) {
    if (blocked(p, k, ...a) || a[1] + items[k].height > ceiling(a[0], a[2])) return false
    return !slots.some((l) => k !== l && this.placed[l] && intersects(k, a, l, this.placed[l]!.pos))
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
      previous: previous && body(previous.pos, previous.yaw, previous.quantity),
    }
    this.motions[k] = idle()
    return true
  }
  aim(p: Player, goal: Point, yaw?: number) {
    if (!this.hand || !finite(goal)) return
    const { x, y, z } = p.view
    const t = Math.min(1, 2.86 / Math.max(0.001, distance([x, y, z], goal)))
    this.hand.goal = [x + (goal[0] - x) * t, y + (goal[1] - y) * t, z + (goal[2] - z) * t]
    if (yaw !== undefined && Number.isFinite(yaw)) this.hand.yaw = yaw
  }
  release(impulse?: Point) {
    if (!this.hand) return
    const k = this.hand.slot
    this.hand = undefined
    const m = this.placed[k]!
    const damping = impulse?.some((v) => v !== 0) ? 0.48 : 0.12
    m.velocity = m.velocity.map((v) => v * damping) as Point
    if (impulse) this.push(k, impulse)
  }
  push(k: Slot, impulse: Point) {
    const m = this.placed[k]
    if (!m || this.hand?.slot === k || !finite(impulse)) return false
    const mass = weight(k, m.quantity)
    const v = m.velocity
    const len = Math.hypot(...impulse)
    const scale = Math.min(1 / mass, 7 / Math.max(0.001, len))
    for (let i = 0; i < 3; i++) v[i] += impulse[i] * scale
    const speed = Math.hypot(...v)
    if (speed > 7) for (let i = 0; i < 3; i++) v[i] *= 7 / speed
    const state = this.motions[k]
    state.rest = false
    state.spin = clamp(state.spin + 1.4 * (v[2] * Math.sin(m.yaw) + v[0] * Math.cos(m.yaw)), -5, 5)
    return true
  }
  private repair(p: Player, k: Slot, m: Placement) {
    const [x, y, z] = m.pos
    const h = support(k, x, y, z)
    if (this.free(p, k, m.pos) && y <= h + 3.3 && y >= h - 0.1) {
      m.pos[1] = Math.max(y, h)
      return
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
          this.set(k, body(q, m.yaw, m.quantity))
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
      const aboveTable = gy >= desk.top && overlapsTop(gx, gz, 0) && Math.hypot(q[0] - gx, q[2] - gz) > 0.026
      for (let i = 0; i < 3; i++) {
        const delta = q[i] - (aboveTable && i === 1 ? Math.max(gy, desk.top + 0.378) : hand.goal[i])
        const j = v[i] + frequency * delta
        v[i] = clamp((v[i] - frequency * j * dt) * decay, -5.5, 5.5)
      }
      const angle = hand.yaw - m.yaw
      m.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - decay)
    } else {
      v[1] -= gravity * dt
      m.yaw += state.spin * dt
      state.spin *= Math.exp(-4.2 * dt)
    }
    for (const i of [0, 2] as const) {
      const old = q[i]
      q[i] += v[i] * dt
      if (blocked(p, k, ...q) || floor(q[0], q[2]) - q[1] > 0.115) {
        q[i] = old
        this.contact(k, 'wall', Math.abs(v[i]), notify)
        v[i] *= hand ? 0 : -def.bounce
      }
    }
    const [x, y, z] = q
    let ground = support(k, x, y, z)
    let top = ceiling(x, z) - def.height
    let surface: Surface =
      (ground >= desk.top && overlapsTop(x, z, def.radius)) || deckHeight(x, z) !== undefined
        ? 'wood'
        : 'snow'
    if (y < desk.bottom && overlapsTop(x, z, def.radius))
      top = Math.min(top, underTable(x, z, def.radius) - def.height)
    for (const l of slots) {
      const b = this.placed[l]
      if (!b || l === k || Math.hypot(x - b.pos[0], z - b.pos[2]) >= def.radius + items[l].radius) continue
      const otherTop = b.pos[1] + items[l].height
      if (y >= otherTop - 1e-6 && otherTop > ground) {
        ground = otherTop
        surface = 'item'
      }
      if (y + def.height <= b.pos[1] + 1e-6) top = Math.min(top, b.pos[1] - def.height)
    }
    q[1] = Math.max(ground, Math.min(top, y + v[1] * dt))
    if (q[1] >= top && v[1] > 0) {
      this.contact(k, 'wall', v[1], notify)
      v[1] *= -0.07
    }
    const resting = q[1] <= ground + 0.0001
    if (resting) {
      const speed = -v[1]
      if (!hand && speed >= 0) q[1] = ground
      this.contact(k, surface, speed, notify)
      if (speed > 0) v[1] = !hand && speed > 0.84 ? speed * def.bounce * (surface === 'snow' ? 0.31 : 1) : 0
      if (!hand) {
        const planar = Math.hypot(v[0], v[2])
        const drag = def.friction * gravity * (surface === 'snow' ? 1.85 : 1) * dt
        const friction = Math.max(0, 1 - drag / Math.max(0.00001, planar))
        v[0] *= friction
        v[2] *= friction
        if (speed > 0.5) state.tilt += Math.min(3.6, speed * 0.82)
      }
    }
    const forward = v[2] * Math.cos(m.yaw) + v[0] * Math.sin(m.yaw)
    const lateral = v[0] * Math.cos(m.yaw) - v[2] * Math.sin(m.yaw)
    const rock = k === 'wood' ? 0.64 : 0.096
    const roll = clamp(-0.043 * lateral, -0.09, 0.09)
    // A split log rocks on its bark and settles. No endless rolling on
    // slopes, and the heavy bucket remains upright as its handle swings.
    state.tilt += dt * (155 * (clamp(0.095 * forward, -rock, rock) - m.pitch) - 12 * state.tilt)
    m.pitch = clamp(m.pitch + state.tilt * dt, -rock, rock)
    m.roll += (roll - m.roll) * (1 - Math.exp(-14 * dt))
    if (
      !hand &&
      resting &&
      Math.hypot(...v) < 0.004 &&
      Math.abs(state.spin) + Math.abs(state.tilt) + Math.abs(m.pitch) + Math.abs(m.roll) < 0.003
    ) {
      v.fill(0)
      m.pitch = m.roll = 0
      state.rest = true
    }
  }
  private pair(p: Player, a: Slot, b: Slot, u: Placement, v: Placement, notify?: Contact) {
    if (!intersects(a, u.pos, b, v.pos)) return
    const dx = v.pos[0] - u.pos[0],
      dz = v.pos[2] - u.pos[2],
      d = Math.hypot(dx, dz)
    const nx = d ? dx / d : 1,
      nz = d ? dz / d : 0
    const push = items[a].radius + items[b].radius - d + 0.00001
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
      const impulse = (1.12 * dv) / (ia + ib)
      u.velocity[0] -= nx * impulse * ia
      u.velocity[2] -= nz * impulse * ia
      v.velocity[0] += nx * impulse * ib
      v.velocity[2] += nz * impulse * ib
      this.contact(a, 'item', dv, notify)
    }
    this.motions[a].rest = this.motions[b].rest = false
  }
  step(p: Player, dt: number, notify?: Contact) {
    if (!(dt > 0 && Number.isFinite(dt))) return false
    const keys = slots.filter((k) => this.placed[k])
    if (!keys.length) return false
    const palm = this.hand
    if (palm && distance(this.placed[palm.slot]!.pos, [p.view.x, p.view.y, p.view.z]) > 3.65) this.release()
    let dirty = this.verify
    for (const k of keys) {
      const m = this.placed[k]!
      if (this.verify || blocked(p, k, ...m.pos)) {
        this.repair(p, k, m)
        dirty = true
      }
      // A supporting object may have been taken away since this one slept.
      if (
        this.motions[k].rest &&
        m.pos[1] > support(k, ...m.pos) + 0.0001 &&
        !keys.some((l) => {
          if (l === k) return false
          const base = this.placed[l]!.pos
          return (
            Math.abs(m.pos[1] - base[1] - items[l].height) < 0.0001 &&
            Math.hypot(m.pos[0] - base[0], m.pos[2] - base[2]) < items[l].radius + items[k].radius
          )
        })
      )
        this.motions[k].rest = false
      if (this.hand?.slot === k) this.motions[k].rest = false
    }
    this.verify = false
    if (keys.every((k) => this.motions[k].rest)) return dirty
    // A 120 Hz internal step keeps even a hard toss below a handle width.
    const count = Math.ceil(Math.min(dt, 0.25) * 120)
    const h = Math.min(dt, 0.25) / count
    for (let n = 0; n < count; n++) {
      for (const k of keys) if (!this.motions[k].rest) this.move(p, k, this.placed[k]!, h, notify)
      for (let i = 0; i < keys.length; i++)
        for (let j = i + 1; j < keys.length; j++) {
          const a = keys[i],
            b = keys[j]
          this.pair(p, a, b, this.placed[a]!, this.placed[b]!, notify)
        }
    }
    return true
  }
}
