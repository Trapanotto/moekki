import type { Placement } from './physics.ts'
import type { Point } from './grounds.ts'

export type Spill = {
  vessel: 'water' | 'coffee'
  origin: Point
  velocity: Point
  age: number
  floor: number
}
// Smallest sustainable tilt for the current fill. The rim of a nearly
// empty vessel must point almost downwards before the last portion drains.
const rims = { water: [Infinity, 1.01, 0.59, 0.238], coffee: [Infinity, 1.18, 0.74, 0.321] }
export function escaped(vessel: 'water' | 'coffee', portions: number, vertical: number) {
  if (!portions) return 0
  const angle = Math.acos(Math.min(1, Math.max(-1, vertical)))
  return Math.max(0, angle - rims[vessel][portions])
}

// Two damped gravity modes. A velocity change excites the free surface.
// Separate states for each vessel avoid resetting the wave at release.
export class Liquid {
  private vx = 0
  private vy = 0
  private vz = 0
  private x = 0
  private z = 0
  private dx = 0
  private dz = 0
  private body?: Placement
  xAngle = 0
  zAngle = 0
  level = 0
  constructor(vessel: 'water' | 'coffee') {
    this.frequency = vessel === 'water' ? 11.6 : 17.4
    // A full pail leaves about 2 cm between the water and the stave tips.
    this.freeboard = vessel === 'water' ? Math.atan(0.0175 / 0.11) : 0.17
  }
  private frequency: number
  private freeboard: number
  update(m: Placement, dt: number, identity: Placement = m) {
    // Render interpolation may alternate between a sampled pose and the
    // physical body. Both belong to the same vessel and share one wave.
    if (identity !== this.body) {
      this.body = identity
      this.level = m.quantity
      this.vx = m.velocity[0]
      this.vy = m.velocity[1]
      this.vz = m.velocity[2]
      this.x = this.z = this.dx = this.dz = 0
      this.xAngle = this.zAngle = 0
    }
    if (!Number.isFinite(dt) || dt <= 0) return
    // Inventory uses whole portions. Lower the meniscus through that last
    // centimetre while the corresponding stream is crossing the lip.
    this.level += (m.quantity - this.level) * -Math.expm1(-dt * 32)
    if (!m.quantity) {
      this.xAngle *= Math.exp(-dt * 18)
      this.zAngle *= Math.exp(-dt * 18)
      return
    }
    // As the vessel empties its shallower free surface travels more slowly.
    // Excite the modes from the physical velocity delta rather than camera
    // movement. A landing disturbs the surface around the vessel's rim.
    const fill = m.quantity / 3
    const k = this.frequency ** 2 * (0.65 + 0.35 * fill)
    const impulse = k / 9.81
    const landing = Math.min(2.6, Math.max(0, m.velocity[1] - this.vy - 0.3) * 0.54)
    const jumpX = (m.velocity[0] - this.vx) * impulse + landing * Math.cos(m.yaw + 0.67)
    const jumpZ = (m.velocity[2] - this.vz) * impulse + landing * Math.sin(m.yaw + 0.67)
    const force = Math.min(1, 8 / Math.max(0.0001, Math.hypot(jumpX, jumpZ)))
    this.dx += jumpX * force
    this.dz += jumpZ * force
    this.vx = m.velocity[0]
    this.vy = m.velocity[1]
    this.vz = m.velocity[2]
    // Exact damped harmonic solution. One update is equivalent to any
    // subdivision of the interval, including fractional refresh rates.
    const damping = 3.125 + 0.55 * (1 - fill)
    const frequency = Math.sqrt(k - damping * damping)
    const time = Math.min(20, dt)
    const decay = Math.exp(-time * damping)
    const a = decay * Math.cos(frequency * time)
    const b = (decay * Math.sin(frequency * time)) / frequency
    const vx = (a - damping * b) * this.dx - k * b * this.x
    const vz = (a - damping * b) * this.dz - k * b * this.z
    this.x = (a + damping * b) * this.x + b * this.dx
    this.z = (a + damping * b) * this.z + b * this.dz
    this.dx = vx
    this.dz = vz
    const c = Math.cos(m.yaw),
      s = Math.sin(m.yaw)
    const x = this.z * c + this.x * s - m.pitch,
      z = this.z * s - this.x * c - m.roll
    const limit = this.freeboard + 0.05 * (3 - this.level)
    const f = limit / Math.max(limit, Math.hypot(x, z))
    this.xAngle = x * f
    this.zAngle = z * f
  }
}
