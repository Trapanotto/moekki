import type { Placement } from './physics.ts'

// Two damped gravity modes. A velocity change excites the free surface.
// Separate states for each vessel avoid resetting the wave at release.
export class Liquid {
  private vx = 0
  private vz = 0
  private x = 0
  private z = 0
  private dx = 0
  private dz = 0
  private body?: Placement
  xAngle = 0
  zAngle = 0
  constructor(vessel: 'water' | 'coffee') {
    this.frequency = vessel === 'water' ? 11.6 : 17.4
    this.freeboard = vessel === 'water' ? 0.23 : 0.17
  }
  private frequency: number
  private freeboard: number
  update(m: Placement, dt: number) {
    if (m !== this.body) {
      this.body = m
      this.vx = m.velocity[0]
      this.vz = m.velocity[2]
      this.x = this.z = this.dx = this.dz = 0
    }
    const k = this.frequency * this.frequency
    const impulse = k / 9.81
    this.dx += Math.max(-8, Math.min(8, (m.velocity[0] - this.vx) * impulse))
    this.dz += Math.max(-8, Math.min(8, (m.velocity[2] - this.vz) * impulse))
    this.vx = m.velocity[0]
    this.vz = m.velocity[2]
    for (let t = dt; t > 0; t -= 1 / 120) {
      const h = Math.min(1 / 120, t)
      this.dx -= (k * this.x + 6.25 * this.dx) * h
      this.dz -= (k * this.z + 6.25 * this.dz) * h
      this.x += this.dx * h
      this.z += this.dz * h
    }
    const c = Math.cos(m.yaw),
      s = Math.sin(m.yaw)
    const x = this.z * c + this.x * s - m.pitch,
      z = this.z * s - this.x * c - m.roll
    const limit = this.freeboard + 0.05 * (3 - m.quantity)
    const f = limit / Math.max(limit, Math.hypot(x, z))
    this.xAngle = x * f
    this.zAngle = z * f
  }
}
