import type { Door, Evening, Target, Seat } from './evening.ts'
import {
  within,
  coast,
  hills,
  ease,
  headland,
  summit,
  cove,
  forestCabin,
  isBoardwalk,
  isleRadius,
  isleSnow,
  docked,
  eastBerth,
} from './region.ts'
import { boards } from './interiors.ts'
import { groomed } from './sledway.ts'
export type Point = [number, number, number]
export const homes = {
  // The entrance lies off the middle of the lake cabin. Its door is also the
  // origin of everything built and furnished inside.
  cabin: { x: 5.4, z: 0, w: 9.2, d: 5.6, h: 2.88, floor: 0.54, door: -1.4 },
  sauna: { x: -12.8, z: -2.4, w: 4.4, d: 3.6, h: 2.43, floor: 0.44, door: 0 },
}
// The hook in the beam of the lake cabin, where a himmeli may hang.
export const himmeliTarget: FocusTarget = { id: 'himmeli', pos: [5.2, 2.5, 0.5], half: [0.24, 0.32, 0.24] }
// Middle of the parlour windows, east of the cabin door.
export const parlourX = 4.45
// Trees leave a gap between the parlour window and the lake.
export const lakeView = (x: number, z: number) =>
  z < -2.8 && z > -13 && Math.abs(x - 8.45) < 0.9 - 0.24 * z
// Stones and saplings scattered where the parlour stands move past its wall.
// The plot without it was always clear.
export const aside = (x: number, z: number, pad: number, reach = pad) =>
  x > 7.2 && (x >= 7.2 + pad || Math.abs(z) >= 2.8 + pad) && inHome(x, z, 'cabin', reach) ? x + 3.9 : x
export const doors: Door[] = ['cabin', 'sauna']
export const dockX = -8.2
// Opening view across the fire: the sauna by the lake on the left, the
// house on the right.
export const start = { x: -3.75, z: 10.35, yaw: 0.19, pitch: -0.035 }
export const eye = 1.65
export const chopX = 0.25,
  chopZ = 5.25
// Uncut rounds wait beside the chopping block.
export const yardX = 1.24,
  yardZ = 5.56
export const pitX = -2.7,
  pitZ = 1.2
export const targets: Partial<Record<Target, Point>> = {
  shelter: [headland.x, snow(headland.x, headland.z) + 0.52, headland.z],
  ridge: [summit.x, snow(summit.x, summit.z) + 0.52, summit.z],
  jetty: [cove.x, 0.77, -9.19],
  cabin: [4, 1.69, 2.83],
  sauna: [-12.8, 1.52, -0.58],
  chop: [chopX, 1.02, chopZ],
  pit: [pitX, 0.54, pitZ],
  coffee: [pitX, 1.08, pitZ],
  log: [-4.35, 0.67, 1.3],
  hearth: [1.96, 1.37, -1.66],
  candle: [5.84, 1.56, 0.15],
  radio: [4, 1.74, -2.14],
  chair: [2.05, 1.05, 1.2],
  sofa: [8.45, 1.04, 0.02],
  kiuas: [-14.14, 1.04, -3.28],
  ladle: [-13.08, 1.28, -3.52],
  vihta: [-10.888, 2, -3.918],
  bench: [-11.41, 1.12, -2.85],
  water: [dockX - 0.72, 0.76, -10.48],
  pier: [dockX, 0.56, -13.28],
  ladder: [dockX + 0.88, 0.64, -12.65],
  boat: [dockX - 2.05, 0.48, -12.74],
}
export const seats: Record<Seat, Point> = {
  shelter: [headland.x, snow(headland.x, headland.z) + 1.21, headland.z],
  ridge: [summit.x, snow(summit.x, summit.z) + 1.21, summit.z],
  jetty: [cove.x, 1.55, -9.19],
  chair: [2.05, 1.72, 1.2],
  sofa: [8.45, 1.71, -0.06],
  bench: [-11.41, 1.98, -2.85],
  pier: [dockX, 1.37, -13.45],
  log: [-4.35, 1.34, 1.3],
}
export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}
export function shore(x: number) {
  return coast(x)
}
function level(x: number, z: number) {
  return natural(x, z, 0)
}
// The drag levels the trails of the snowmobile, whatever lies below.
export function snow(x: number, z: number, relief = 1): number {
  const y = natural(x, z, relief)
  return z < 8 ? y : groomed(x, z, y, level)
}
function natural(x: number, z: number, relief: number) {
  if (z < -40) return isleSnow(x, z)
  const dist = z - shore(x)
  const bank = clamp(dist / 2.4, 0, 1)
  const hill = clamp((Math.hypot(x, z) - 9) / 15, 0, 1)
  const surface =
    -0.16 +
    0.46 * bank +
    bank * hill * (1.9 + 0.6 * Math.sin(0.51 * x + 0.3 * z) + 0.37 * Math.sin(z * 0.8)) +
    relief *
      (0.053 * Math.sin(x * 1.72 + z * 0.46) * Math.cos(z * 1.4) +
        0.036 * Math.sin(z * 2.45 - x * 0.64) +
        0.019 * Math.sin(3.9 * x + z * 4.3))
  const base = Math.min(surface, 0.3 + Math.max(0, Math.abs(x - dockX) - 1.06, z + 5.3) * 0.44)
  // Level ground for the sauna, dug a little into the slope.
  const bath = homes.sauna
  const plot =
    0.28 +
    0.4 * Math.max(0, Math.hypot(Math.max(0, Math.abs(x - bath.x) - bath.w / 2 - 0.5), Math.max(0, Math.abs(z - bath.z - 0.9) - bath.d / 2 - 1.7)))
  const mix = ease((Math.hypot(x, z) - 13) / 11)
  if (!mix) return Math.min(base, plot)
  // The ground drops away below Kaarna's floor, or fresh snow would rise
  // through the boards.
  const pit = ease(
    (Math.min(forestCabin.w / 2 - Math.abs(x - forestCabin.x), forestCabin.d / 2 - Math.abs(z - forestCabin.z)) + 0.06) / 0.3,
  )
  const outer =
    hills(x, z, dist) -
    0.42 * pit +
    relief * (0.039 * Math.sin(1.21 * x + 0.42 * z) * Math.cos(z * 1.12) + 0.019 * Math.sin(x * 3 + z * 2.4))
  return Math.min(base + (outer - base) * mix, plot)
}
export function inHome(x: number, z: number, id: Door, pad = 0) {
  const h = homes[id]
  return Math.abs(x - h.x) < h.w / 2 + pad && Math.abs(z - h.z) < h.d / 2 + pad
}
export function onPier(x: number, z: number) {
  return Math.abs(x - dockX) < 1.08 && z > -14.05 && z < -5.25
}
export function floor(x: number, z: number) {
  const deck = deckHeight(x, z)
  return deck ?? snow(x, z)
}
// Feet compress loose powder, while the eye follows the underlying slope.
export function support(x: number, z: number) {
  return deckHeight(x, z) ?? snow(x, z, 0.26)
}
export function deckHeight(x: number, z: number) {
  if (isBoardwalk(x, z)) return 0.395
  if (onPier(x, z)) return 0.36
  // Kaarna's veranda faces north, towards the lake.
  if (x > 60 || x < -90) return boards(x, z)
  const cabin = forestCabin
  if (Math.abs(x - cabin.x) < cabin.w / 2 && z >= cabin.z - cabin.d / 2 - 1.48 && z <= cabin.z + cabin.d / 2)
    return cabin.floor
  for (const id of doors) {
    const h = homes[id]
    const depth = z - h.z - h.d / 2
    if (Math.abs(x - h.x) < h.w / 2 && depth > -h.d && depth < 1.24) return h.floor
    // Match the two wooden treads on both porches.
    if (depth >= 1.24 && depth < 1.735 && Math.abs(x - h.x - h.door) < 1.115) {
      return h.floor - (depth < 1.47 ? 0.035 : 0.114)
    }
  }
}
export type Box = { x: number; z: number; w: number; d: number; door?: Door; low?: boolean; post?: boolean; tall?: number }
export type FocusTarget = { id: string; pos: Point; half: Point; range?: number }
const deckBoxes: Box[] = [
  ...doors.map((id) => {
    const h = homes[id]
    return { x: h.x, z: h.z + 0.87, w: h.w, d: h.d + 1.74 }
  }),
  { x: forestCabin.x, z: forestCabin.z - 0.74, w: forestCabin.w, d: forestCabin.d + 1.48 },
  { x: dockX, z: -9.65, w: 2.16, d: 8.8 },
  { x: cove.x, z: -3.4, w: 2.08, d: 13 },
]
// These dimensions describe the part that can actually be touched, not
// the floor collision footprint. A small allowance helps at arm's length.
const grip: Partial<Record<Target, Point>> = {
  boat: [0.74, 0.35, 1.61],
  ladder: [0.3, 0.56, 0.48],
  pier: [0.72, 0.34, 0.24],
  shelter: [1.17, 0.36, 0.27],
  ridge: [1.17, 0.39, 0.27],
  jetty: [0.91, 0.35, 0.26],
  log: [0.24, 0.24, 0.97],
  coffee: [0.2, 0.21, 0.21],
  pit: [0.55, 0.23, 0.55],
  cabin: [0.585, 1.064, 0.077],
  sauna: [0.585, 1.064, 0.077],
  chop: [0.38, 0.38, 0.34],
  hearth: [0.45, 0.17, 0.4],
  kiuas: [0.45, 0.61, 0.45],
  ladle: [0.27, 0.53, 0.27],
  vihta: [0.18, 0.32, 0.14],
  bench: [0.54, 0.38, 1.12],
  water: [0.24, 0.38, 0.24],
  radio: [0.44, 0.28, 0.23],
  chair: [0.36, 0.45, 0.4],
  sofa: [0.93, 0.36, 0.4],
  candle: [0.12, 0.23, 0.11],
}
const stations: FocusTarget[] = (Object.keys(targets) as Target[]).map((id) => ({
  id,
  pos: targets[id]!,
  half: grip[id]!,
  range: id === 'boat' ? 3.4 : 2.68,
}))
const openDoors = {
  cabin: [3.356, 1.603, 3.492],
  sauna: [-13.444, 1.503, 0.092],
} satisfies Record<Door, Point>
const openHalf: Point = [0.14, 1.064, 0.585]
const dockedPoint: Point = [docked.x, 0.56, docked.z]
const eastPoint: Point = [eastBerth.x, 0.56, eastBerth.z]

// Slab intersection in metres along the aim ray. Compare actual front
// faces so a prop behind the target cannot steal the interaction.
function firstHit(
  dx: number,
  dy: number,
  dz: number,
  vx: number,
  vy: number,
  vz: number,
  half: Point,
  margin: number,
) {
  const x = dx / vx,
    y = dy / vy,
    z = dz / vz
  const rx = (half[0] + margin) / Math.abs(vx)
  const ry = (half[1] + margin) / Math.abs(vy)
  const rz = (half[2] + margin) / Math.abs(vz)
  const near = Math.max(0, x - rx, y - ry, z - rz)
  return near <= Math.min(x + rx, y + ry, z + rz) ? near : Infinity
}
export class Grounds {
  solids: Box[] = []
  focusExtra?: (s: Evening) => readonly FocusTarget[]
  // Snow sticks where a ball hit a wall.
  splat?: (hit: { pos: Point; normal?: [number, number] }) => void
  timber?: { lifts: { age: number }[] }
  vehicle?: { target: FocusTarget; yaw: number; contains: (x: number, z: number) => boolean }
  // Where one gets into the sleigh. It moves with the reindeer.
  sleigh: FocusTarget[] = []
  private trees = new Map<number, Box[]>()
  // Partition distant trunks and boulders. The cottage tests stay local.
  scatter(x: number, z: number, w: number, d = w, low = false): Box {
    const item: Box = { x, z, w, d, low }
    for (let i = Math.floor((x - w / 2 - 0.22) / 5); i <= Math.floor((x + w / 2 + 0.22) / 5); i++)
      for (let j = Math.floor((z - d / 2 - 0.22) / 5); j <= Math.floor((z + d / 2 + 0.22) / 5); j++) {
        const k = i + j * 128,
          bin = this.trees.get(k) ?? []
        bin.push(item)
        this.trees.set(k, bin)
      }
    return item
  }
  stone(x: number, z: number) {
    const bin = this.trees.get(Math.floor(x / 5) + Math.floor(z / 5) * 128)
    return !!bin?.some((b) => !b.low && Math.abs(x - b.x) < b.w * 0.5 + 0.3 && Math.abs(z - b.z) < b.d * 0.5 + 0.3)
  }
  // Everything that might be in the way close to this point.
  near(x: number, z: number): Box[] {
    return [...(this.trees.get(Math.floor(x / 5) + Math.floor(z / 5) * 128) ?? []), ...this.solids]
  }
  // A felled trunk leaves its place in the forest.
  clear(item: Box) {
    for (const bin of this.trees.values()) {
      const i = bin.indexOf(item)
      if (i >= 0) bin.splice(i, 1)
    }
  }
  // Is there a fallen log at this point? A jump carries the player over it.
  onLog(x: number, z: number) {
    const bin = this.trees.get(Math.floor(x / 5) + Math.floor(z / 5) * 128)
    const over = (b: Box) =>
      b.low && Math.abs(x - b.x) < b.w * 0.5 + 0.22 && Math.abs(z - b.z) < b.d * 0.5 + 0.22
    return !!bin?.some(over) || this.solids.some(over)
  }
  add(x: number, z: number, w: number, d: number, door?: Door, low = false) {
    this.solids.push({ x, z, w, d, door, low })
  }
  constructor() {
    for (const id of doors) {
      const { x, z, w, d, door } = homes[id],
        entrance = x + door
      this.add(x, z - d / 2, w, 0.2)
      for (const sign of [-1, 1]) {
        this.add(x + (sign * w) / 2, z, 0.2, d)
        const side = w / 2 - sign * door
        this.add(entrance + (sign * (side + 0.62)) / 2, z + d / 2, side - 0.62, 0.2)
        this.add(x + sign * (w / 2 - 0.18), z + d / 2 + 1.1, 0.18, 0.18)
        if (id === 'cabin') this.add(entrance + (sign * (side + 0.9)) / 2, z + d / 2 + 1.13, side - 1.14, 0.12)
      }
      if (id === 'cabin') this.add(entrance + 3.02, z + d / 2 + 1.1, 0.18, 0.18)
      this.add(entrance, z + d / 2, 1.24, 0.14, id)
    }
    this.add(headland.x, headland.z, 2.38, 0.44)
    this.add(headland.x, headland.z + 1.04, 4.62, 0.24)
    for (const sign of [-1, 1]) {
      this.add(headland.x + sign * 2.08, headland.z - 0.55, 0.24, 3.46)
    }
    this.add(summit.x, summit.z, 2.36, 0.45)
    this.add(cove.x, -9.19, 1.79, 0.43)
    this.add(chopX, chopZ, 0.61, 0.61)
    this.add(pitX, pitZ, 1.23, 1.23)
    this.add(-4.35, 1.3, 0.42, 1.95)
    this.add(1.96, -1.78, 1.02, 0.95)
    this.add(5.84, 0.15, 1.39, 0.85)
    this.add(4, -2.27, 0.9, 0.38)
    this.add(5.77, -1.94, 2.25, 1.06)
    this.add(2.05, 1.2, 0.66, 0.72)
    this.add(-14.14, -3.3, 0.83, 0.78)
    this.add(-11.41, -2.85, 1, 2.28)
    this.add(-13.08, -3.66, 0.61, 0.57)
    this.add(2.71, -1.78, 0.62, 0.47)
    // A running jump clears the bucket and the bench at the end of the pier.
    this.add(dockX - 0.72, -10.48, 0.42, 0.42, undefined, true)
    this.add(dockX, -13.28, 1.36, 0.38, undefined, true)
    this.add(10.7, 2.32, 1.15, 3.6)
    // Parlour: partition, sofa, low table, lamp, bookcase and chest.
    this.add(7.09, -2.02, 0.1, 1.42)
    this.add(8.45, 0.03, 2.06, 0.86)
    this.add(8.45, -1.45, 1.12, 0.54)
    this.add(9.6, -2.34, 0.3, 0.3)
    this.add(9.77, 1.76, 0.38, 1.56)
    this.add(8.45, 2.42, 1.14, 0.5)
  }
  // A leg swings over a stone or a bush, but not through a wall.
  walled(x: number, z: number) {
    return this.solids.some((b) => !b.low && Math.abs(x - b.x) < b.w / 2 + 0.1 && Math.abs(z - b.z) < b.d / 2 + 0.1)
  }
  blocked(x: number, z: number, s: Evening, ignoreVehicle = false, aloft = false) {
    if (!ignoreVehicle && this.vehicle?.contains(x, z)) return true
    if (!within(x, z)) return true
    if (z < shore(x) + 0.58 && !onPier(x, z) && !isBoardwalk(x, z) && (z > -40 || isleRadius(x, z) > 0.88))
      return true
    const bin = this.trees.get(Math.floor(x / 5) + Math.floor(z / 5) * 128)
    if (bin?.some((b) => !(aloft && b.low) && Math.abs(x - b.x) < b.w * 0.5 + 0.22 && Math.abs(z - b.z) < b.d * 0.5 + 0.22))
      return true
    for (const id of doors) {
      const h = homes[id]
      if (s.door[id] && Math.abs(x - h.x - h.door + 0.636) < 0.27 && Math.abs(z - h.z - h.d / 2 - 0.69) < 0.78)
        return true
    }
    return this.solids.some(
      (b) =>
        (!b.door || !s.door[b.door]) &&
        !(aloft && b.low) &&
        Math.abs(x - b.x) < b.w / 2 + 0.22 &&
        Math.abs(z - b.z) < b.d / 2 + 0.22,
    )
  }
  // The sled occupies an oriented rectangle, not a point or a large
  // circle. Test all four separating axes against the same obstacle bins
  // used by walking. This catches narrow posts between the ski tips.
  sledBlocked(x: number, z: number, yaw: number, s: Evening, posts = true) {
    const c = Math.cos(yaw),
      sn = Math.sin(yaw)
    const width = 0.59,
      length = 1.42
    x -= sn * 0.06
    z -= c * 0.06
    const a = Math.abs(c),
      b = Math.abs(sn)
    const ex = a * width + b * length,
      ez = b * width + a * length
    if (!within(x, z, 1.56)) return true
    const hits = (o: Box) => {
      if (o.post && !posts) return false
      const dx = o.x - x,
        dz = o.z - z
      const w = o.w * 0.5,
        d = o.d * 0.5
      if (Math.abs(dx) >= ex + w || Math.abs(dz) >= ez + d) return false
      return (
        Math.abs(dx * c - dz * sn) < width + w * a + d * b &&
        Math.abs(dx * sn + dz * c) < length + w * b + d * a
      )
    }
    for (const o of deckBoxes) if (hits(o)) return true
    for (const o of this.solids) if ((!o.door || !s.door[o.door]) && hits(o)) return true
    for (let i = Math.floor((x - ex) / 5); i <= Math.floor((x + ex) / 5); i++)
      for (let j = Math.floor((z - ez) / 5); j <= Math.floor((z + ez) / 5); j++) {
        const bin = this.trees.get(i + j * 128)
        if (bin) for (const o of bin) if (hits(o)) return true
      }
    // Follow the actual shoreline, including the middle of a curving
    // bank. A continuous margin keeps both skis on the snow.
    if (z - ez < 4) {
      for (let j = -4; j <= 4; j++)
        for (const side of [-width, width]) {
          const v = j * length * 0.25
          if (z + v * c - side * sn < shore(x + v * sn + side * c) + 0.72) return true
        }
      for (const end of [-length, length]) {
        if (z + end * c < shore(x + end * sn) + 0.72) return true
      }
    }
    return false
  }
  // Test the line of sight against the same walls and doors that block walking.
  visible(x: number, z: number, tx: number, tz: number, s: Evening, id: string) {
    for (const b of this.solids) {
      if (b.door === id || (b.door && s.door[b.door])) continue
      if (!b.door && b.w !== 0.2 && b.d !== 0.2) continue
      const ax = (b.x - x - b.w / 2) / (tx - x || 1e-8),
        bx = (b.x - x + b.w / 2) / (tx - x || 1e-8)
      const az = (b.z - z - b.d / 2) / (tz - z || 1e-8),
        bz = (b.z - z + b.d / 2) / (tz - z || 1e-8)
      if (
        Math.max(0.01, Math.min(ax, bx), Math.min(az, bz)) <
        Math.min(0.97, Math.max(ax, bx), Math.max(az, bz))
      )
        return false
    }
    return true
  }
  focus(s: Evening, x: number, y: number, z: number, yaw: number, pitch: number): Target | undefined {
    const id = this.aim(s, x, y, z, yaw, pitch)
    return id && Object.hasOwn(targets, id) ? (id as Target) : undefined
  }
  aim(s: Evening, x: number, y: number, z: number, yaw: number, pitch: number): string | undefined {
    let best = Infinity,
      selected: string | undefined
    const vx = -Math.sin(yaw) * Math.cos(pitch) || 1e-9,
      vy = Math.sin(pitch) || 1e-9,
      vz = -Math.cos(yaw) * Math.cos(pitch) || 1e-9
    const extra = this.focusExtra?.(s)
    const movers = [this.vehicle?.target, ...this.sleigh].filter((m) => !!m)
    const near = stations.length + (extra?.length ?? 0)
    const count = near + movers.length
    for (let i = 0; i < count; i++) {
      const target = stations[i] ?? extra?.[i - stations.length] ?? movers[i - near]
      const { id, pos, half, range = 2.68 } = target
      const open = (id === 'cabin' || id === 'sauna') && s.door[id] ? id : null
      const [a, b, c] = open ? openDoors[open] : id === 'boat' && z < -40 ? dockedPoint : id === 'boat' && x > 30 ? eastPoint : pos
      const dx = a - x,
        dy = b - y,
        dz = c - z
      if (dx * dx + dy * dy + dz * dz > range * range) continue
      const extent = open ? openHalf : half
      let u = dx,
        w = dz,
        du = vx,
        dw = vz
      if (target === this.vehicle?.target) {
        const ca = Math.cos(this.vehicle.yaw),
          sa = Math.sin(this.vehicle.yaw)
        u = dx * ca - dz * sa
        w = dx * sa + dz * ca
        du = vx * ca - vz * sa || 1e-9
        dw = vx * sa + vz * ca || 1e-9
      }
      let score = firstHit(u, dy, w, du, vy, dw, extent, 0)
      if (!Number.isFinite(score)) {
        // Forgiveness only applies if the ray did not hit another object.
        score = 5 + firstHit(u, dy, w, du, vy, dw, extent, 0.08)
      }
      if (score >= best) continue
      if (!this.visible(x, z, a, c, s, id)) continue
      best = score
      selected = id
    }
    return selected
  }
}
