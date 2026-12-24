import { smoothstep } from './engine/math.ts'
import type { Weather } from './weather.ts'

export const pasture = { x: 4.5, z: 11.7 }

type Spot = { x: number; z: number; yaw: number }
// The contour on which an undisturbed evening begins.
export function reindeerPosition(distance: number): Spot {
  const a = distance / 1.475
  return {
    x: pasture.x - 1.61 * Math.sin(a) + 0.061 * (Math.cos(2 * a) - 1),
    z: pasture.z - 1.32 * Math.cos(a) + 0.066 * (1 - Math.cos(2 * a)),
    yaw: Math.atan2(
      -1.32 * Math.sin(a) - 0.132 * Math.sin(2 * a),
      -1.61 * Math.cos(a) - 0.122 * Math.sin(2 * a),
    ),
  }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const gap = 2.16
const grain = 0.06
// How far ahead of the cow the way is settled. Her next hoofprint lies there.
const lead = 1.5

// The cow finds a way, the calf treads in it. A hoof can stay where it was
// set because every point of the way remains where it is.
class Way {
  private spots: Spot[] = []
  private first = 0
  constructor() {
    this.first = -Math.ceil((gap + 2) / grain)
    for (let i = this.first; i <= 0; i++) this.spots.push(reindeerPosition(i * grain))
    for (let i = 1; i < this.spots.length; i++)
      this.spots[i].yaw = this.spots[i - 1].yaw + wrap(this.spots[i].yaw - this.spots[i - 1].yaw)
  }
  at(distance: number): Spot {
    const t = Math.min(this.spots.length - 1.001, Math.max(0, distance / grain - this.first))
    const i = Math.floor(t),
      f = t - i,
      a = this.spots[i],
      b = this.spots[i + 1]
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw: a.yaw + (b.yaw - a.yaw) * f }
  }
  extend(distance: number, heading: (from: Spot) => number, bend: number) {
    while ((this.first + this.spots.length - 1) * grain < distance) {
      const last = this.spots.at(-1)!
      const turn = Math.max(-grain * bend, Math.min(grain * bend, wrap(heading(last) - last.yaw)))
      const yaw = last.yaw + turn,
        mid = last.yaw + turn / 2
      this.spots.push({ x: last.x + Math.cos(mid) * grain, z: last.z - Math.sin(mid) * grain, yaw })
    }
    const spare = this.spots.length - 200
    if (spare > 60) {
      this.spots.splice(0, spare)
      this.first += spare
    }
  }
  // A fright changes the way right in front of the hooves.
  forget(distance: number) {
    this.spots.length = Math.min(this.spots.length, Math.max(2, Math.ceil(distance / grain - this.first) + 1))
  }
}

export function herd(free: (x: number, z: number) => boolean = () => true) {
  let distance = 0,
    speed = 0,
    pause = 10,
    next = 2.48,
    alert = 0,
    flight = 0,
    stuck = 0,
    stray = 0
  const way = new Way()
  const threat = { x: 0, z: 0 }
  const animals = [reindeerPosition(0), reindeerPosition(-gap)]
  // Around the lichen in the pasture, or back to it from further away.
  const grazing = ({ x, z }: Spot) => {
    const dx = (x - pasture.x) * 0.92,
      dz = (z - pasture.z) * 1.12
    const r = Math.max(0.01, Math.hypot(dx, dz))
    const inward = Math.max(-1, Math.min(1, (r - 1.475) * 0.9))
    // The tangent of the starting contour, plus a pull towards it.
    const vx = dz / r - (dx / r) * inward * 1.6,
      vz = -dx / r - (dz / r) * inward * 1.6
    return Math.atan2(-vz, vx)
  }
  const escape = ({ x, z }: Spot) => Math.atan2(-(z - threat.z), x - threat.x)
  const steer = (wish: (from: Spot) => number) => (from: Spot) => {
    const want = wish(from)
    let best = want,
      cost = Infinity
    for (let i = 0; i < 16; i++) {
      const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39
      const a = want + off
      let price = Math.abs(off) + 0.12 * Math.abs(wrap(a - from.yaw))
      for (const d of [0.9, 1.8, 3])
        if (!free(from.x + Math.cos(a) * d, from.z - Math.sin(a) * d)) price += 6 / d
      if (price < cost) {
        cost = price
        best = a
      }
    }
    return best
  }
  return (dt: number, viewer: { x: number; z: number }, weather?: Weather, viewerSpeed = 0) => {
    const storm = smoothstep(weather?.cover ?? 0, 0.53, 0.91)
    const night = weather?.light.midnight ?? 0
    const pace = Math.abs(viewerSpeed)
    const rush = smoothstep(pace, 1.25, 4.0)
    let near = Infinity,
      ahead = Infinity
    for (const { x, z, yaw } of animals) {
      const dx = viewer.x - x,
        dz = viewer.z - z
      near = Math.min(near, Math.hypot(dx, dz))
      ahead = Math.min(ahead, Math.hypot(dx - Math.cos(yaw), dz + Math.sin(yaw)))
    }
    // They let a quiet walker come close. Somebody running, skiing down or
    // arriving with an engine sends them off early.
    const scare = 1.6 + 1.9 * rush + Math.min(9, Math.max(0, pace - 3.6) * 1.3)
    alert = near < scare ? 2.6 : Math.max(0, alert - dt)
    if (near < scare && (rush > 0.35 || near < 1.45)) {
      if (!flight || Math.hypot(viewer.x - threat.x, viewer.z - threat.z) > 1.5) {
        threat.x = viewer.x
        threat.z = viewer.z
        way.forget(distance + 0.12)
      }
      flight = 1.5 + 1.6 * rush
      stray = 14
    } else flight = Math.max(0, flight - dt)
    pause = alert ? 0 : Math.max(0, pause - dt)
    if (!flight && !alert && stray > 0) {
      // Catch breath and feed where they are before turning back.
      if (stray === 14) {
        pause = 9.5
        way.forget(distance + 0.12)
      }
      stray = pause ? 13.9 : 0
      next = distance + 6
    }
    way.extend(distance + lead, steer(flight ? escape : grazing), flight ? 2.1 : 1 / 1.05)
    // Leave a gap at the muzzle if someone is standing across the route.
    stuck = near < 1.7 && speed < 0.05 ? stuck + dt : 0
    const room = flight && stuck > 0.7 ? 1 : smoothstep(ahead, 0.86, 1.48)
    const hurry = flight ? 1.5 + 1.2 * rush + Math.min(1.9, Math.max(0, pace - 4) * 0.3) : 1.05 + 0.28 * rush
    const target = (alert || flight ? hurry : pause ? 0 : 0.51 - 0.103 * storm) * room
    speed += (target - speed) * (1 - Math.exp(-dt * (ahead < 1.3 ? 9 : 4)))
    const proposed = Math.min(distance + speed * dt, distance + lead)
    // Never move a collision box over the viewer when rounding a bend.
    const blocked = animals.some((_, i) => {
      const scale = i ? 0.716 : 1
      const { x, z, yaw } = way.at(proposed - i * gap)
      const dx = viewer.x - (x + 0.12 * scale * Math.cos(yaw))
      const dz = viewer.z - (z - 0.12 * scale * Math.sin(yaw))
      // The head reaches well past the shoulders and has a box of its own.
      const hx = viewer.x - (x + 0.98 * scale * Math.cos(yaw))
      const hz = viewer.z - (z - 0.98 * scale * Math.sin(yaw))
      return (
        Math.max(Math.abs(dx), Math.abs(dz)) < 0.38 * scale + 0.22 ||
        Math.max(Math.abs(hx), Math.abs(hz)) < 0.25 * scale + 0.24
      )
    })
    if (blocked) speed = 0
    else distance = proposed
    if (distance >= next) {
      next += 2.6 + 0.54 * Math.sin(next * 1.2)
      const besideBrush = animals[0].z > pasture.z + 0.12
      if (!alert) pause = besideBrush ? 10 + night * 12 + storm * 15 : 9.8 + 2.4 * Math.sin(next) - storm * 3
    }
    for (let i = 0; i < animals.length; i++) {
      const q = way.at(distance - gap * i)
      q.yaw = animals[i].yaw + wrap(q.yaw - animals[i].yaw)
      animals[i] = q
    }
    const attention = 1 - smoothstep(near, 2.35 + 0.78 * rush, 5 + 1.52 * rush)
    const resting = smoothstep(pause, 9.5, 14) * (1 - attention) * Math.max(storm, night)
    const run = smoothstep(speed, 1.2, 2.6)
    return { animals, distance, speed, pause, attention, resting, run, at: (d: number) => way.at(d) }
  }
}
