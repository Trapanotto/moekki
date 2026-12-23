import { clamp, homes, doors, type Point } from './grounds.ts'
import type { Door, Slot } from './evening.ts'

// Segment through a timber room in plan view. Only the front opening can
// pass the direct sound. Off-axis arrivals diffract around the nearest jamb.
export function propagation(x: number, z: number, source: Point, open: Record<Door, boolean>) {
  const dx = source[0] - x,
    dz = source[2] - z
  let amplitude = 1,
    band = 1,
    portal: Door | undefined,
    blend = 0
  for (const id of doors) {
    const h = homes[id],
      a = x - h.x,
      b = z - h.z,
      w = h.w / 2,
      d = h.d / 2
    const inside = Math.abs(a) < w && Math.abs(b) < d
    const other = Math.abs(a + dx) < w && Math.abs(b + dz) < d
    if (inside && other) continue
    if ((!dx && Math.abs(a) > w) || (!dz && Math.abs(b) > d)) continue
    const left = dx ? (-w - a) / dx : -Infinity,
      right = dx ? (w - a) / dx : Infinity
    const rear = dz ? (-d - b) / dz : -Infinity,
      front = dz ? (d - b) / dz : Infinity
    const enter = Math.max(0, Math.min(left, right), Math.min(rear, front))
    const exit = Math.min(1, Math.max(left, right), Math.max(rear, front))
    if (exit <= enter) continue
    const through = inside !== other
    const outsideZ = inside ? b + dz : b
    const facing = outsideZ > d
    const crossX = Math.abs(a + front * dx - h.door)
    const doorPath = open[id] && through && facing
    const line = doorPath ? clamp((0.72 - crossX) / 0.36, 0, 1) : 0
    const bend = doorPath ? 0.42 / (1 + 0.29 * Math.max(0, crossX - 0.48) ** 1.45) : 0
    const direct = line + (1 - line) * bend
    if (bend > blend) {
      portal = id
      blend = bend * (1 - line)
    }
    const thickness = clamp(((exit - enter) * Math.hypot(dx, dz)) / 0.45, 0, 1)
    const leak = through ? 0.146 : 0.067
    amplitude *= 1 - (1 - leak) * (1 - direct) * (through ? 1 : thickness)
    band *= 1 - (through ? 0.92 : 0.96) * (1 - direct) * (through ? 1 : thickness)
  }
  return { amplitude, cutoff: 480 + 15520 * band, portal, blend }
}

// Resonant partials of enamel, steel, wooden staves and split birch. Fill
// lowers pitch and shortens the tail. Snow absorbs the high partials first.
const modes = {
  coffee: [1237, 2549, 3982],
  lamp: [713, 1461, 3281],
  water: [234, 485, 1210],
  wood: [186, 382, 670],
}
export function resonance(item: Slot, quantity: number, soft: boolean) {
  const fill = item === 'coffee' || item === 'water' ? clamp(quantity / 3, 0, 1) : 0
  const metal = item === 'lamp' || item === 'coffee'
  const damping = (soft ? 0.22 : 1) * (1 - 0.56 * fill)
  return modes[item].map((f, i) => ({
    pitch: f * (1 - (item === 'water' ? 0.24 : 0.135) * fill),
    seconds: ((metal ? 0.19 : 0.09) * damping) / (1 + 0.31 * i),
    gain: (soft ? 0.16 : 1) * (0.078 / (1 + 0.83 * i)),
  }))
}
