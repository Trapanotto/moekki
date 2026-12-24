// A reindeer called Tähti pulls a sleigh once around the open mire. She knows
// the way. The passenger only asks for a trot or for a rest.
import { floor, type FocusTarget } from './grounds.ts'
import { mire } from './region.ts'

const along = [-0.5657, 0.8246] as const
// Metres along and across the long axis of the mire, anticlockwise from the
// stop beside the road. The ramp of the snowmobile stays outside.
const bends: [number, number][] = [
  [-42, 1],
  [-39, 6.6],
  [-31, 10.4],
  [-20, 9],
  [-9, 11.4],
  [2, 9.6],
  [9.6, 4],
  [9.8, -4],
  [2, -9.4],
  [-9, -9.2],
  [-19, -11.2],
  [-30, -9.6],
  [-38.6, -6],
]
const corner = (i: number) => {
  const [a, b] = bends[((i % bends.length) + bends.length) % bends.length]
  return [mire.x + a * along[0] + b * along[1], mire.z + a * along[1] - b * along[0]]
}
export type Pose = { x: number; z: number; yaw: number }
// Even steps along a closed spline.
const grain = 0.25
const trail: [number, number][] = []
{
  const fine: [number, number][] = []
  for (let i = 0; i < bends.length; i++) {
    const [p, q, r, s] = [-1, 0, 1, 2].map((k) => corner(i + k))
    for (let j = 0; j < 80; j++) {
      const t = j / 80
      const mix = (k: number) =>
        0.5 * (2 * q[k] + (r[k] - p[k]) * t + (2 * p[k] - 5 * q[k] + 4 * r[k] - s[k]) * t * t + (3 * q[k] - p[k] - 3 * r[k] + s[k]) * t ** 3)
      fine.push([mix(0), mix(1)])
    }
  }
  let left = 0
  fine.forEach((a, i) => {
    const b = fine[(i + 1) % fine.length]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    while (left < d) {
      trail.push([a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d])
      left += grain
    }
    left -= d
  })
}
export const lap = trail.length * grain
const spot = (i: number) => trail[((i % trail.length) + trail.length) % trail.length]
// Yaw follows the reindeer: she looks along (cos, -sin).
export function course(distance: number): Pose {
  const t = distance / grain,
    i = Math.floor(t),
    f = t - i
  const [[x0, z0], [x1, z1], [x2, z2], [x3, z3]] = [spot(i - 1), spot(i), spot(i + 1), spot(i + 2)]
  const dx = (x2 - x0) * (1 - f) + (x3 - x1) * f,
    dz = (z2 - z0) * (1 - f) + (z3 - z1) * f
  return { x: x1 + (x2 - x1) * f, z: z1 + (z2 - z1) * f, yaw: Math.atan2(-dz, dx) }
}
export function trailDistance(x: number, z: number) {
  let best = Infinity
  for (let i = 0; i < trail.length; i += 2) best = Math.min(best, Math.hypot(trail[i][0] - x, trail[i][1] - z))
  return best
}
// From her shoulders back to the middle of the sleigh.
export const hitch = 2.75
export const trot = 3.7
// With a handful of lichen inside she is in a hurry to be back for more.
export const brisk = 4.7
const amble = 1.15
export const seatHeight = 1.13
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Sleigh {
  distance = 0
  speed = 0
  // Asked to trot, or standing.
  going = false
  // Metres covered since somebody got in.
  ridden = 0
  private before = 0
  private idle = 0
  // Fed for this round, and the seconds she still chews.
  fed = false
  treat = 0
  readonly target: FocusTarget = { id: 'sleigh', pos: [0, 0, 0], half: [0.62, 0.45, 0.62], range: 3 }
  readonly muzzle: FocusTarget = { id: 'tahti', pos: [0, 0, 0], half: [0.3, 0.42, 0.3], range: 2.4 }
  constructor() {
    this.place()
  }
  private place() {
    const { x, z } = this.body()
    Object.assign(this.target.pos, [x, floor(x, z) + 0.5, z])
    const head = course(this.distance),
      hx = head.x + 0.95 * Math.cos(head.yaw),
      hz = head.z - 0.95 * Math.sin(head.yaw)
    // Nobody pats a reindeer at a trot.
    Object.assign(this.muzzle.pos, [hx, this.speed ? -50 : floor(hx, hz) + 1.22, hz])
  }
  snapshot() {
    this.before = this.distance
  }
  at(alpha = 1) {
    return this.before + (this.distance - this.before) * alpha
  }
  body(distance = this.distance): Pose {
    return course(distance - hitch)
  }
  // Where the eyes of the passenger are. The camera looks along (-sin, -cos).
  eye(distance = this.distance) {
    const { x, z, yaw } = this.body(distance)
    const back = 0.3
    return {
      x: x - back * Math.cos(yaw),
      z: z + back * Math.sin(yaw),
      y: floor(x, z) + seatHeight + 0.012 * Math.sin(distance * 2.1) * Math.min(1, this.speed),
      yaw: yaw - Math.PI / 2,
    }
  }
  get home() {
    const d = ((this.distance % lap) + lap) % lap
    return d < 0.5 || d > lap - 0.05
  }
  // Returns whether she was still hungry.
  feed() {
    if (this.fed) return false
    this.fed = true
    this.treat = 6
    return true
  }
  board() {
    this.ridden = 0
    this.going = false
    this.idle = 0
  }
  // wish: 1 asks for a trot, -1 for a rest, undefined means nobody sits there.
  // Returns 'home' when a round with a passenger is over.
  update(dt: number, wish: number | undefined, blocked: (x: number, z: number) => boolean): 'home' | undefined {
    this.snapshot()
    this.treat = Math.max(0, this.treat - dt)
    if (wish === undefined) {
      // Left alone somewhere out there, she walks back to her sign.
      this.idle += dt
      this.going = !this.home && this.idle > 4
    } else if (wish) this.going = wish > 0
    const pace = wish === undefined ? amble : this.fed ? brisk : trot
    const rest = lap - (((this.distance % lap) + lap) % lap)
    const arriving = (wish === undefined || this.ridden > lap * 0.5) && rest < 9
    let goal = this.going ? pace : 0
    if (this.going && arriving) goal = Math.min(goal, 0.35 + rest * 0.55)
    if (goal || this.speed > 0.05)
      for (const ahead of [1.3, 2.2, 3.2]) {
        const p = course(this.distance + ahead)
        if (blocked(p.x, p.z)) goal = 0
      }
    const rate = goal < this.speed ? 2.6 : 1.5
    this.speed = goal > this.speed ? Math.min(goal, this.speed + rate * dt) : Math.max(goal, this.speed - rate * dt)
    const step = this.speed * dt
    if (this.going && arriving && step >= rest) {
      this.distance += rest
      this.before = this.distance
      this.speed = 0
      this.going = false
      const full = wish !== undefined
      if (full) this.fed = false
      this.ridden = 0
      this.place()
      return full ? 'home' : undefined
    }
    if (!step) {
      if (this.muzzle.pos[1] < 0) this.place()
      return
    }
    this.distance += step
    if (wish !== undefined) this.ridden += step
    this.place()
  }
  // Snow beside the sleigh to step out on, first on the side one looks to.
  exit(look: number, blocked: (x: number, z: number) => boolean) {
    const { x, z, yaw } = this.body()
    const first = turned(look - (yaw - Math.PI / 2)) > 0 ? 1 : -1
    for (const [side, back] of [[first, 0.1], [-first, 0.1], [first, 1], [-first, 1], [0, 1.9]]) {
      const px = x - 1.15 * side * Math.sin(yaw) - back * Math.cos(yaw),
        pz = z - 1.15 * side * Math.cos(yaw) + back * Math.sin(yaw)
      if (!blocked(px, pz)) return { x: px, z: pz, yaw: look, pitch: 0 }
    }
  }
}
