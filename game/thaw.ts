import { inHome, homes, parlourX, clamp } from './grounds.ts'
import type { Evening, Door } from './evening.ts'
export const printLimit = 16
type Imprint = { x: number; z: number; yaw: number; mass: number; room: Door; age: number }
export class BootSnow {
  readonly prints: Imprint[] = []
  private powder = [0, 0]
  step(x: number, z: number, yaw: number, left: boolean, wood: boolean, depth: number) {
    const boot = Number(left)
    if (!wood) {
      this.powder[boot] = clamp(this.powder[boot] + 0.41 + depth * 0.34, 0, 1)
      return 0
    }
    const amount = this.powder[boot]
    const room = inHome(x, z, 'cabin', -0.12) ? 'cabin' : inHome(x, z, 'sauna', -0.12) ? 'sauna' : null
    this.powder[boot] *= room ? 0.58 : 0.84
    if (!room || amount < 0.085) return 0
    const offset = left ? -0.104 : 0.104
    if (this.prints.length >= printLimit) this.prints.shift()
    this.prints.push({
      x: x + offset * Math.cos(yaw),
      z: z - offset * Math.sin(yaw),
      room,
      yaw,
      mass: amount,
      age: 0,
    })
    return amount
  }
  advance(dt: number, fuel: Evening['fuel']) {
    for (let i = this.prints.length - 1; i >= 0; i--) {
      const mark = this.prints[i]
      const heat = fuel[mark.room === 'cabin' ? 'hearth' : 'kiuas']
      mark.age += dt * 0.38 + Math.min(dt, heat) * 0.91
      if (mark.age >= 48) this.prints.splice(i, 1)
    }
    const retain = Math.exp(-0.017 * dt)
    this.powder[0] *= retain
    this.powder[1] *= retain
  }
  reset() {
    this.prints.length = 0
    this.powder.fill(0)
  }
}
export function rugFold(u: number, v: number) {
  return 0.005 * Math.sin(v * 9.5 + u * 3) + 0.003 * Math.sin(u * 8.61 - v * 22)
}
export function soleHeight(room: Door, x: number, z: number) {
  const h = homes[room],
    u = x - h.x - h.door,
    v = h.z + 0.11 - z
  return (
    h.floor +
    0.003 +
    (room === 'cabin' && Math.abs(u) < 0.78 && Math.abs(v) < 1.17
      ? 0.018 + rugFold(u, v)
      : room === 'cabin' && Math.abs(u - parlourX) < 1.17 && Math.abs(z - h.z + 0.93) < 0.78
        ? 0.026
        : 0)
  )
}
