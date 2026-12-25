import { clamp, deckHeight, floor, support, type FocusTarget, type Grounds } from './grounds.ts'
import { sledway } from './sledway.ts'
import type { Anchor, Evening } from './evening.ts'

// Metres and radians. The runner tips point along local -Z. Steering
// and yaw are positive to the left. Track displacement is signed.
export type Sled = {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  speed: number
  steer: number
  distance: number
  throttle: number
  brake: number
}
const garage = { x: -2.25, z: 10.5, yaw: Math.PI + 0.19 }
const approach = (v: number, target: number, rate: number, dt: number) =>
  v + (target - v) * -Math.expm1(-rate * dt)
const reduce = (v: number, d: number) => Math.sign(v) * Math.max(0, Math.abs(v) - d)
const neutral = { speed: 0, steer: 0, distance: 0, throttle: 0, brake: 0 }
function terrain(x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  // The chassis bridges small grooves. Sample two front runners and the
  // edges of the contact patch under the rear track.
  const h = (side: number, front: number) => support(x + side * c - front * s, z - side * s - front * c)
  const fl = h(-0.46, 0.86),
    fr = h(0.46, 0.86),
    bl = h(-0.24, -0.86),
    br = h(0.24, -0.86)
  const middle = support(x, z)
  const y = 0.18 * (fl + fr + bl + br) + 0.28 * middle
  const pitch = Math.atan2(fl + fr - bl - br, 3.44)
  const roll = Math.atan2(fr - fl + br - bl, 1.4)
  return { y, pitch, roll }
}
export const parking: Sled = { ...garage, ...terrain(garage.x, garage.z, garage.yaw), ...neutral }

export class Snowmobile {
  readonly pose = { ...parking }
  readonly target: FocusTarget = { id: 'snowmobile', pos: [0, 0, 0], half: [0.56, 0.56, 1.22], range: 3.35 }
  private prior = { ...parking }
  private world: Grounds
  private evening: Evening
  private compression = 0
  private rate = 0
  private reverseWait = 0
  private collision = 0
  private onRestore?: (exit: Anchor) => void
  cue: (kind: 'bump' | 'touchdown', power: number) => void = () => {}
  aloft = false
  // Where the track left the snow, and the length of the last jump.
  private launch = [0, 0]
  leap = 0
  // Vertical speed in flight, and the filtered climb rate on the snow.
  private climb = 0
  // The throttle slips from the thumb for a moment after a hard stop.
  private stun = 0
  // Sideways push while the nose glances off a trunk.
  private slip = 0
  constructor(world: Grounds, s: Evening, onRestore?: (exit: Anchor) => void) {
    this.world = world
    this.evening = s
    this.onRestore = onRestore
    world.vehicle = this
    // Protect the approach to the woods if scenery has changed since
    // the authored parking spot was surveyed.
    const spots = [
      garage,
      { x: -2.75, z: 10.5, yaw: Math.PI + 0.39 },
      { x: -4.75, z: 13, yaw: Math.PI - 0.75 },
      { x: -6.8, z: 12.6, yaw: 2.68 },
      { x: -3.45, z: 9.75, yaw: 2.97 },
      { x: -3.6, z: 9.5, yaw: 3.22 },
      { x: -0.2, z: 12.9, yaw: 3.43 },
      { x: -5.3, z: 13.9, yaw: 2.7 },
    ]
    // A clear parking rectangle is insufficient if the ski tips point
    // straight into the next trunk. Check the departure corridor as well.
    for (const distance of [6, 3, 0]) {
      for (const a of spots) {
        let free = true
        for (let d = distance; d > 0; d -= 0.45) {
          if (world.sledBlocked(a.x - Math.sin(a.yaw) * d, a.z - Math.cos(a.yaw) * d, a.yaw, s)) {
            free = false
            break
          }
        }
        if (free && this.restore(a)) return
      }
    }
    this.sync()
  }
  get yaw() {
    return this.pose.yaw
  }
  contains(x: number, z: number) {
    const p = this.pose
    const dx = x - p.x,
      dz = z - p.z
    if (Math.abs(dx) > 1.97 || Math.abs(dz) > 1.97) return false
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const side = Math.abs(dx * c - dz * s),
      along = dx * s + dz * c
    return side < 0.8 && along > -1.68 && along < 1.56
  }
  private sync() {
    const m = this.pose
    this.target.pos[0] = m.x
    this.target.pos[1] = m.y + 0.64
    this.target.pos[2] = m.z
  }
  serialize() {
    const { x, z, yaw } = this.pose
    return { x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }
  }
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return false
    const { x, z, yaw } = raw as Anchor
    if (
      ![x, z, yaw].every(Number.isFinite) ||
      Math.abs(yaw) > 1e5 ||
      this.world.sledBlocked(x, z, yaw, this.evening)
    )
      return false
    const old = { ...this.pose }
    Object.assign(this.pose, { x, z, yaw }, terrain(x, z, yaw), neutral)
    const exit = this.exit()
    if (!exit) {
      Object.assign(this.pose, old)
      return false
    }
    this.stop()
    this.onRestore?.(exit)
    return true
  }
  stop() {
    const m = this.pose
    Object.assign(m, { speed: 0, steer: 0, throttle: 0, brake: 0 }, terrain(m.x, m.z, m.yaw))
    this.compression = this.rate = this.reverseWait = this.collision = this.climb = this.slip = this.stun = 0
    this.aloft = false
    this.sync()
    this.snapshot()
  }
  snapshot() {
    Object.assign(this.prior, this.pose)
  }
  sample(t: number): Sled {
    const a = this.prior,
      b = this.pose
    if (t >= 1) return b
    const mix = (k: keyof Sled) => a[k] + (b[k] - a[k]) * t
    return {
      x: mix('x'),
      y: mix('y'),
      z: mix('z'),
      yaw: mix('yaw'),
      pitch: mix('pitch'),
      roll: mix('roll'),
      speed: mix('speed'),
      steer: mix('steer'),
      distance: mix('distance'),
      throttle: mix('throttle'),
      brake: mix('brake'),
    }
  }
  // The head is above the saddle at +Z .37. Rotate the seated pelvis
  // with the suspension, leaving the upper body upright for stability.
  eye(p = this.pose) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const side = -0.78 * Math.sin(p.roll)
    const h = 0.78 * Math.cos(p.roll)
    const z = 0.37 * Math.cos(p.pitch) + h * Math.sin(p.pitch)
    return {
      x: p.x + side * c + z * s,
      y: p.y + 0.72 + h * Math.cos(p.pitch) - 0.37 * Math.sin(p.pitch),
      z: p.z - side * s + z * c,
    }
  }
  exit(prefer = 1): Anchor | undefined {
    const p = this.pose,
      c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const sign = prefer < 0 ? -1 : 1
    // Step beside the seat first, then try the running board or the
    // rear rack. Check the actual path so the rider cannot cross a wall.
    for (const [u, w] of [
      [1.09, 0.36],
      [-1.09, 0.36],
      [1.05, -0.48],
      [-1.05, -0.48],
      [1.04, 1.01],
      [-1.04, 1.01],
      [0, 1.85],
    ]) {
      const dx = sign * u * c + w * s,
        dz = -sign * u * s + w * c
      const x = p.x + dx,
        z = p.z + dz
      if (this.world.blocked(x, z, this.evening) || deckHeight(x, z) !== undefined) continue
      if (
        Math.abs(floor(x, z) - p.y) > 0.74 ||
        !this.world.visible(p.x, p.z, x, z, this.evening, 'snowmobile')
      )
        continue
      const inner = u === 0 ? 0.86 : 0.79
      if (this.world.blocked(p.x + dx * inner, p.z + dz * inner, this.evening)) continue
      return { x, z, yaw: Math.atan2(dx, dz), pitch: -0.52 }
    }
  }
  advance(dt: number, drive: number, turn: number, braking: boolean, fast: boolean) {
    if (!Number.isFinite(dt) || dt <= 0) return
    dt = Math.min(dt, 0.25)
    const parts = Math.ceil(dt * 60 - 1e-6)
    for (let i = 0; i < parts; i++) this.ride(dt / parts, drive, turn, braking, fast)
    this.sync()
  }
  private ride(dt: number, drive: number, turn: number, braking: boolean, fast: boolean) {
    const p = this.pose
    const n = Math.ceil(dt * 120)
    const h = dt / n
    const before = p.y,
      from = terrain(p.x, p.z, p.yaw).y
    for (let i = 0; i < n; i++) this.integrate(h, drive, turn, braking, fast)
    const ground = terrain(p.x, p.z, p.yaw)
    if (this.fly(dt, ground, before, from)) return
    // The spring follows the slope with the chassis' actual vertical
    // speed. Feed forward the climb rather than clipping into rising snow.
    const rate = 19
    const goal = ground.y + clamp((1.65 * p.speed * Math.tan(ground.pitch)) / rate, -0.43, 0.43)
    const offset = p.y - goal,
      j = this.compression + rate * offset
    const decay = Math.exp(-rate * dt)
    p.y = clamp(goal + (offset + j * dt) * decay, ground.y - 0.089, ground.y + 0.13)
    this.compression = (this.compression - rate * j * dt) * decay
    const load = p.throttle * 0.023 - p.brake * Math.sign(p.speed) * 0.043 - this.collision * 0.076
    p.pitch = approach(p.pitch, ground.pitch + load, 14, dt)
    p.roll = approach(p.roll, ground.roll + clamp(this.rate * p.speed * 0.018, -0.125, 0.125), 11, dt)
    this.collision *= Math.exp(-10 * dt)
    this.climb = approach(this.climb, (ground.y - from) / dt, 11, dt)
  }
  // Leave the snow when it drops away faster than the machine can fall.
  private fly(dt: number, ground: ReturnType<typeof terrain>, before: number, from: number) {
    const p = this.pose
    // Take off from the snow itself. The suspension may still be rebounding.
    const arc = (this.aloft ? before : from) + this.climb * dt - 4.905 * dt * dt
    if (!this.aloft) {
      if (Math.abs(p.speed) < 4 || this.climb < -4 || arc < ground.y + 0.022) return false
      this.aloft = true
      this.launch = [p.x, p.z]
    }
    this.climb -= 9.81 * dt
    p.y = arc
    // The heavier nose sinks a little. Throttle in the air lifts it again.
    p.pitch += dt * (0.19 * p.throttle - 0.24) * Math.sign(p.speed)
    p.roll = approach(p.roll, 0, 1.4, dt)
    this.collision *= Math.exp(-10 * dt)
    if (arc > ground.y + 0.02) return true
    // The slope under the track decides how hard the landing is.
    const along = p.speed * Math.tan(ground.pitch)
    const impact = Math.max(0, along - this.climb)
    this.aloft = false
    p.y = ground.y + 0.02
    this.compression = -Math.min(2.4, impact * 0.5)
    // Keep following the slope, or the next frame would launch again.
    this.climb = along
    p.speed *= 1 - Math.min(0.22, impact * 0.028)
    this.collision = clamp(impact * 0.12, 0, 0.7)
    this.leap = Math.hypot(p.x - this.launch[0], p.z - this.launch[1])
    if (impact > 0.6 || this.leap > 3.5) this.cue('touchdown', impact)
    return true
  }
  private integrate(dt: number, input: number, turn: number, braking: boolean, fast: boolean) {
    const p = this.pose
    this.stun = Math.max(0, this.stun - dt)
    if (this.stun) input = 0
    if (this.aloft) {
      input = turn = 0
      braking = false
    }
    const reversing = input * p.speed < -0.001
    if (reversing) this.reverseWait = 0.22
    else this.reverseWait = Math.max(0, this.reverseWait - dt)
    const brake = braking || reversing || this.reverseWait > 0
    const gas = brake ? 0 : input
    p.brake = approach(p.brake, Number(brake), brake ? 30 : 13, dt)
    p.throttle = approach(p.throttle, gas, gas ? 5.8 : 14, dt)
    const speed = Math.abs(p.speed)
    // Packed snow carries: more pull, more grip and a higher top speed.
    const firm = clamp((3.2 - sledway(p.x, p.z)) / 1.4, 0, 1)
    const limit = 0.625 / (1 + (0.028 - 0.008 * firm) * speed * speed)
    p.steer = approach(p.steer, turn * limit, turn ? 7.4 : 10.2, dt)
    const top = gas < 0 ? 3.2 : (fast ? 16.4 : 8.6) * (1 + 0.16 * firm)
    const pull = (gas < 0 ? 3.25 : fast ? 7.6 : 5.4) * (1 - 0.88 * (speed / top) ** 2) * (1 + 0.12 * firm)
    if (this.aloft) {
      p.speed = reduce(p.speed, dt * 0.12)
    } else if (brake) {
      p.speed = reduce(p.speed, dt * (3.2 + 7.1 * p.brake))
    } else {
      const slope = Math.sin(p.pitch) * clamp(speed / 1.5, 0, 1)
      p.speed += ((gas ? pull * p.throttle : 0) - 4.1 * slope) * dt
      p.speed = reduce(p.speed, dt * (gas ? 0.45 : 1.5 + 0.175 * speed))
      p.speed = clamp(p.speed, -3.55, 17.5 + 2 * firm)
    }
    // Bicycle model with a damped yaw rate. Reverse naturally reverses
    // the turning direction. Steering alone cannot spin a stationary sled.
    this.rate = approach(this.rate, clamp((p.speed * Math.tan(p.steer)) / 1.59, -1.29, 1.29), 12, dt)
    if (!p.speed) {
      this.rate = this.slip = 0
      return
    }
    if (this.slip) {
      // Shoulder past the obstacle, one ski scraping along the bark.
      const side = this.slip * dt
      const x = p.x + Math.cos(p.yaw) * side,
        z = p.z - Math.sin(p.yaw) * side
      if (this.world.sledBlocked(x, z, p.yaw, this.evening)) this.slip = 0
      else {
        p.x = x
        p.z = z
      }
      this.slip = reduce(this.slip, dt * 9)
    }
    const distance = p.speed * dt,
      angle = this.rate * dt
    const yaw = p.yaw + angle * 0.5
    const dx = -Math.sin(yaw) * distance,
      dz = -Math.cos(yaw) * distance
    let part = 1
    if (this.world.sledBlocked(p.x + dx, p.z + dz, p.yaw + angle, this.evening)) {
      // Sweep to contact. A square hit stops the throttle, while an
      // obstructed turn may still slide straight out beside the trunk.
      if (angle && !this.world.sledBlocked(p.x + dx, p.z + dz, p.yaw, this.evening)) {
        p.x += dx
        p.z += dz
        p.distance += distance
        this.rate = 0
        p.speed *= 0.98
        return
      }
      let lo = 0,
        hi = 1
      for (let i = 0; i < 6 && Math.abs(distance) * (hi - lo) > 0.00045; i++) {
        const t = (lo + hi) * 0.5
        if (this.world.sledBlocked(p.x + dx * t, p.z + dz * t, p.yaw + angle * t, this.evening)) hi = t
        else lo = t
      }
      part = lo
      // Only the edge of a ski caught? Then the nose is thrown aside and
      // keeps some way on. A square hit bounces back off the bumper.
      let glance = 0
      // A trail post gives way far enough to slip past it even head-on.
      const post = !this.world.sledBlocked(p.x + dx, p.z + dz, p.yaw + angle, this.evening, false)
      const reach = post ? [-0.16, 0.16, -0.32, 0.32, -0.5, 0.5, -0.7, 0.7] : [-0.16, 0.16, -0.32, 0.32]
      if (speed > 2.5 && p.speed > 0)
        for (const side of reach) {
          const x = p.x + dx + Math.cos(p.yaw) * side,
            z = p.z + dz - Math.sin(p.yaw) * side
          const ahead = Math.sign(distance) * 0.5
          if (
            this.world.sledBlocked(x, z, p.yaw, this.evening) ||
            this.world.sledBlocked(x - Math.sin(p.yaw) * ahead, z - Math.cos(p.yaw) * ahead, p.yaw, this.evening)
          )
            continue
          glance = side
          break
        }
      if (glance) {
        if (!this.slip) {
          this.cue('bump', speed * 0.5)
          this.collision = clamp(speed * 0.05, 0, 0.5)
          p.speed *= 0.72
        }
        this.slip = Math.sign(glance) * 2.7
        p.speed *= 0.99
        this.rate = -Math.sign(glance) * 0.5
      } else {
        if (speed > 1) {
          this.collision = clamp(p.speed * 0.16, -1, 1)
          this.cue('bump', speed)
        }
        if (speed > 4) this.stun = 0.45
        p.speed = speed > 4 ? -0.24 * p.speed : 0
        this.rate = p.throttle = 0
      }
    }
    p.x += dx * part
    p.z += dz * part
    p.yaw += angle * part
    p.distance += distance * part
  }
}
