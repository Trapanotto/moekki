import type { Door, Evening, Target, Seat } from './evening.ts'
import {
  radius,
  coast,
  hills,
  ease,
  headland,
  summit,
  cove,
  isBoardwalk,
  isleRadius,
  isleSnow,
  docked,
} from './region.ts'
export type Point = [number, number, number]
export const homes = {
  cabin: { x: 4, z: 0, w: 6.4, d: 5.6, h: 2.88, floor: 0.54 },
  sauna: { x: -2.2, z: -6.1, w: 4.4, d: 3.6, h: 2.43, floor: 0.44 },
}
export const doors: Door[] = ['cabin', 'sauna']
export const dockX = -8.2
// Opening view from the snow path, facing the sauna and the lakeshore.
export const start = { x: -7.253, z: 7.812, yaw: -0.488, pitch: -0.035 }
export const eye = 1.65
export const chopX = 0.25,
  chopZ = 5.25
export const pitX = -2.7,
  pitZ = 1.2
export const targets: Partial<Record<Target, Point>> = {
  shelter: [headland.x, snow(headland.x, headland.z) + 0.52, headland.z],
  ridge: [summit.x, snow(summit.x, summit.z) + 0.52, summit.z],
  jetty: [cove.x, 0.77, -9.19],
  cabin: [4, 1.69, 2.83],
  sauna: [-2.2, 1.52, -4.28],
  chop: [chopX, 1.02, chopZ],
  pit: [pitX, 0.54, pitZ],
  coffee: [pitX, 1.08, pitZ],
  log: [-4.35, 0.67, 1.3],
  hearth: [1.96, 1.37, -1.66],
  candle: [5.84, 1.56, 0.15],
  radio: [4, 1.74, -2.14],
  chair: [2.05, 1.05, 1.2],
  kiuas: [-3.54, 1.04, -6.98],
  ladle: [-2.48, 1.28, -7.22],
  bench: [-0.81, 1.12, -6.55],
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
  bench: [-0.81, 1.98, -6.55],
  pier: [dockX, 1.37, -13.45],
  log: [-4.35, 1.34, 1.3],
}
export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}
export function shore(x: number) {
  return coast(x)
}
export function snow(x: number, z: number, relief = 1) {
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
  const mix = ease((Math.hypot(x, z) - 13) / 11)
  if (!mix) return base
  const outer =
    hills(x, z, dist) +
    relief * (0.039 * Math.sin(1.21 * x + 0.42 * z) * Math.cos(z * 1.12) + 0.019 * Math.sin(x * 3 + z * 2.4))
  return base + (outer - base) * mix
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
  for (const id of doors) {
    const h = homes[id]
    const depth = z - h.z - h.d / 2
    if (Math.abs(x - h.x) < h.w / 2 && depth > -h.d && depth < 1.24) return h.floor
    // Match the two wooden treads on both porches.
    if (depth >= 1.24 && depth < 1.735 && Math.abs(x - h.x) < 1.115) {
      return h.floor - (depth < 1.47 ? 0.035 : 0.114)
    }
  }
}
type Box = { x: number; z: number; w: number; d: number; door?: Door }
export class Grounds {
  solids: Box[] = []
  private trees = new Map<number, Box[]>()
  // Partition distant trunks and boulders. The cottage tests stay local.
  scatter(x: number, z: number, w: number, d = w) {
    const item = { x, z, w, d }
    for (let i = Math.floor((x - w / 2 - 0.22) / 5); i <= Math.floor((x + w / 2 + 0.22) / 5); i++)
      for (let j = Math.floor((z - d / 2 - 0.22) / 5); j <= Math.floor((z + d / 2 + 0.22) / 5); j++) {
        const k = i + j * 64,
          bin = this.trees.get(k) ?? []
        bin.push(item)
        this.trees.set(k, bin)
      }
  }
  add(x: number, z: number, w: number, d: number, door?: Door) {
    this.solids.push({ x, z, w, d, door })
  }
  constructor() {
    for (const id of doors) {
      const { x, z, w, d } = homes[id]
      this.add(x, z - d / 2, w, 0.2)
      for (const sign of [-1, 1]) {
        this.add(x + (sign * w) / 2, z, 0.2, d)
        this.add(x + (sign * (w + 1.24)) / 4, z + d / 2, (w - 1.24) / 2, 0.2)
        this.add(x + sign * (w / 2 - 0.18), z + d / 2 + 1.1, 0.18, 0.18)
        if (id === 'cabin') this.add(x + sign * 2.05, z + d / 2 + 1.13, 2.06, 0.12)
      }
      this.add(x, z + d / 2, 1.24, 0.14, id)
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
    this.add(-3.54, -7, 0.83, 0.78)
    this.add(-0.81, -6.55, 1, 2.28)
    this.add(-2.48, -7.36, 0.61, 0.57)
    this.add(2.71, -1.78, 0.62, 0.47)
    this.add(dockX - 0.72, -10.48, 0.42, 0.42)
    this.add(dockX, -13.28, 1.36, 0.38)
    this.add(7.9, 1.18, 1.15, 3.6)
  }
  blocked(x: number, z: number, s: Evening) {
    if (Math.hypot(x, z) > radius) return true
    if (z < shore(x) + 0.58 && !onPier(x, z) && !isBoardwalk(x, z) && (z > -40 || isleRadius(x, z) > 0.88))
      return true
    const bin = this.trees.get(Math.floor(x / 5) + Math.floor(z / 5) * 64)
    if (bin?.some((b) => Math.abs(x - b.x) < b.w * 0.5 + 0.22 && Math.abs(z - b.z) < b.d * 0.5 + 0.22))
      return true
    for (const id of doors) {
      const h = homes[id]
      if (s.door[id] && Math.abs(x - h.x + 0.636) < 0.27 && Math.abs(z - h.z - h.d / 2 - 0.69) < 0.78)
        return true
    }
    return this.solids.some(
      (b) =>
        (!b.door || !s.door[b.door]) &&
        Math.abs(x - b.x) < b.w / 2 + 0.22 &&
        Math.abs(z - b.z) < b.d / 2 + 0.22,
    )
  }
  // Test the line of sight against the same walls and doors that block walking.
  visible(x: number, z: number, tx: number, tz: number, s: Evening, id: Target | 'reindeer') {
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
    let best = Infinity,
      selected: Target | undefined
    const vx = -Math.sin(yaw) * Math.cos(pitch),
      vy = Math.sin(pitch),
      vz = -Math.cos(yaw) * Math.cos(pitch)
    // At arm's length the handle can be well below eye level. Aiming at
    // the closed door itself must still work right up to the threshold.
    for (const id of doors) {
      if (s.door[id] || Math.abs(vz) < 0.001) continue
      const h = homes[id]
      const distance = (h.z + h.d / 2 - z) / vz
      if (distance <= 0 || distance > 2.68) continue
      const hitY = y + distance * vy - h.floor
      if (hitY >= 0 && hitY <= 2.126 && Math.abs(x + distance * vx - h.x) < 0.585) return id
    }
    for (const id of Object.keys(targets) as Target[]) {
      const [a, b, c] = id === 'boat' && z < -40 ? [docked.x, 0.56, docked.z] : targets[id]!
      const dx = a - x,
        dy = b - y,
        dz = c - z
      const dist = Math.hypot(dx, dy, dz)
      if (dist > (id === 'boat' ? 3.4 : 2.68)) continue
      const alignment = (vx * dx + vy * dy + vz * dz) / dist
      const score = 1 - alignment + dist * 0.009
      if (alignment < 0.79 || score >= best) continue
      if (!this.visible(x, z, a, c, s, id)) continue
      best = score
      selected = id
    }
    return selected
  }
}
