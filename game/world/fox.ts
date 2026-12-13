import { CatmullRomCurve3, Vector3, smoothstep } from '../engine/index.ts'
import { clamp } from '../grounds.ts'
import { track } from './snowfield.ts'
import { settledSnow } from './snowbanks.ts'
import { Hunt } from './hunt.ts'
import type { MarkAnimal } from './snowprint.ts'

// Broad bends clear the fire ring, log seat, chopping block and porch.
const route = new CatmullRomCurve3(
  [
    [-1.72, 3.84],
    [-3.38, 3.72],
    [-4.28, 4.48],
    [-4.08, 5.66],
    [-2.55, 6.36],
    [-0.32, 6.54],
    [2.07, 7.32],
    [4.66, 7.45],
    [5.69, 6.5],
    [5.36, 5.51],
    [3.52, 5.04],
    [1.54, 4.65],
    [0.19, 4.03],
  ].map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
const length = route.getLength()
const point = (d: number) => route.getPointAt((((d % length) + length) % length) / length)
const direction = (d: number) =>
  point(d + 0.28)
    .sub(point(d - 0.28))
    .normalize()
const ground = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y
const step = 0.29
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// Link vectors in the fox mesh, measured to the centre of the paw pad.
// The elbow and stifle fold in opposite directions.
export function foxLeg(front: boolean, x: number, y: number, z: number) {
  const knee = front ? -0.035 : 0.048
  const shin = front ? 0.037 : -0.036
  const a = Math.hypot(knee, 0.156),
    b = Math.hypot(shin, 0.16)
  const span = Math.hypot(y, z)
  const bend =
    (front ? 1 : -1) * Math.acos(clamp((x * x + span * span - a * a - b * b) / (2 * a * b), -0.9999, 0.9999))
  const upper =
    Math.atan2(x, span) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend)) - Math.atan2(knee, 0.156)
  const lower = bend + Math.atan2(knee, 0.156) - Math.atan2(shin, 0.16)
  return { upper, lower, lean: Math.atan2(-z, -y) }
}

type Anchor = { x: number; y: number; z: number; yaw: number }
function contact(d: number, front: boolean, side: number): Anchor {
  const p = point(d),
    v = direction(d)
  const offset = front ? 0.19 : -0.206
  const x = p.x + v.x * offset - v.z * side * 0.063
  const z = p.z + v.z * offset + v.x * side * 0.063
  return { x, z, y: ground(x, z) + 0.014, yaw: Math.atan2(-v.x, -v.z) }
}
// A diagonal pair stays planted in world space while the other swings.
// Cache each landing. Turning the torso never rotates a planted paw.
export class FoxTrot {
  distance = 0
  speed = 0
  rest = 1.78
  yaw = Math.atan2(-direction(0).z, direction(0).x)
  pos = point(0)
  slope = 0
  phase = 0
  private last = -1
  private start = 0
  private stop = step * 15
  private alert = 0
  private hunt = new Hunt()
  private jumping = false
  private count = 0
  paws = [0, 1, 2, 3].map((i) => {
    const front = !!(i % 2),
      side = i < 2 ? -1 : 1
    const pair = Number(side < 0 === front)
    const from = contact(step * (pair ? 0.5 : -0.14), front, side)
    return { front, side, from, to: from, pair, ...from }
  })
  advance(
    dt: number,
    viewer: { x: number; z: number },
    rush: number,
    day: number,
    storm: number,
    mark?: MarkAnimal,
  ) {
    const dx = viewer.x - this.pos.x,
      dz = viewer.z - this.pos.z
    const range = Math.hypot(dx, dz)
    this.alert = Math.max(range < 2.5 + 2.33 * rush ? 2.84 : 0, this.alert - dt)
    this.rest = this.alert ? 0 : Math.max(0, this.rest - dt)
    // Give the opening a quiet listening beat. Save the pounce for a
    // later stop rather than jumping at the camera on the title screen.
    const dive =
      this.distance > 7 ? this.hunt.advance(dt, this.rest, this.speed, range, day, storm) : undefined
    const ahead = Math.hypot(dx - 0.77 * Math.cos(this.yaw), dz + 0.77 * Math.sin(this.yaw))
    const remaining = this.stop - this.distance
    const cruise = this.alert
      ? 1.95 + 0.3 * rush
      : 1.09 + 0.21 * storm + 0.09 * Math.sin(this.distance * 1.52)
    const desired =
      dive || this.rest
        ? 0
        : Math.min(cruise, Math.sqrt(5.3 * Math.max(0, remaining))) * smoothstep(ahead, 0.45, 1)
    const accel = desired > this.speed ? (this.alert ? 4.8 : 1.97) : ahead < 1 ? 6.5 : 3.2
    const old = this.speed
    this.speed += clamp(desired - old, -dt * accel, dt * accel)
    const moved = Math.min(remaining, 0.5 * (old + this.speed) * dt)
    this.distance += moved + (dive?.move ?? 0)
    if (dive?.move) {
      this.start += dive.move
      this.stop += dive.move
    }
    if (this.stop - this.distance < 1e-6 || (this.alert && this.stop - this.distance < 1.3)) {
      if (!this.alert) {
        this.speed = 0
        const lee = this.pos.z > 6.7
        this.rest = 3.72 + 1.9 * (1 + Math.sin(++this.count * 7.28)) + (lee ? storm * 17 + day * 6 : 0)
      }
      this.stop += step * (18 + Math.floor(8 * (1 + Math.sin(this.stop))))
    }
    // Listening, breathing and ear motion do not change ground contacts.
    if (!moved && !dive?.move && !this.jumping && this.last >= 0) return dive
    const p = (this.pos = point(this.distance))
    const v = direction(this.distance)
    this.yaw += wrap(Math.atan2(-v.z, v.x) - this.yaw)
    const a = ground(p.x + 0.221 * v.x, p.z + 0.221 * v.z),
      b = ground(p.x - 0.221 * v.x, p.z - 0.221 * v.z)
    p.y = (a + b) * 0.5
    this.slope = clamp(Math.atan2(a - b, 0.442), -0.31, 0.31)
    this.phase = (this.distance - this.start) / step
    const k = Math.floor(this.phase + 1e-7),
      f = clamp(this.phase - k, 0, 1)
    const airborne = !!dive?.move || (dive?.tuck ?? 0) > 1e-6
    const plant = k !== this.last || this.jumping || airborne
    for (const paw of this.paws) {
      const swing = k % 2 === paw.pair
      if (plant) {
        const anchor = (i: number) => contact(this.start + step * Math.max(-0.14, i), paw.front, paw.side)
        paw.from = anchor(k + (swing ? -0.5 : 0.5))
        paw.to = swing ? anchor(k + 1.5) : paw.from
        if (
          (!swing && this.last >= 0 && !this.jumping && !airborne && k !== this.last) ||
          (dive?.landed && paw.front)
        ) {
          const at = paw.from
          mark?.(at.x, at.z, at.yaw, 'fox')
        }
      }
      const u = swing ? smoothstep(f, 0.015, 0.985) : 0
      const arc = 4 * u * (1 - u)
      paw.x = mix(paw.from.x, paw.to.x, u)
      paw.z = mix(paw.from.z, paw.to.z, u)
      paw.y = mix(paw.from.y, paw.to.y, u) + arc * (paw.front ? 0.074 : 0.059)
    }
    this.last = k
    this.jumping = airborne
    return dive
  }
}
