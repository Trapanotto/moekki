import { radius } from '../region.ts'

// Save strokes in metres rather than serializing a 64 MiB snow texture.
// Ages are accumulated snowfall, not wall-clock time. A clear evening
// preserves the path regardless of pauses, travel or browser restarts.
export type SnowPrint = {
  x: number
  z: number
  yaw: number
  radius: number
  depth: number
}
const bootLimit = 256
const shovelLimit = 96
const mm = (n: number) => Math.round(n * 1000) / 1000
export function visibleFraction(mark: SnowPrint, depth: number) {
  return Math.min(1, Math.max(0, 1 - (depth - mark.depth) / (mark.radius ? 2.1 : 1)))
}

export class SnowMarks {
  strokes: SnowPrint[] = []
  depth = 0
  cursor = 0
  private render: (stroke: SnowPrint) => void
  constructor(render: (stroke: SnowPrint) => void) {
    this.render = render
  }
  clear(depth = 0) {
    this.depth = Math.max(0, depth)
    this.strokes.length = 0
    this.cursor = 0
  }
  add(x: number, z: number, yaw: number, width = 0) {
    if (
      ![x, z, yaw, width].every(Number.isFinite) ||
      Math.hypot(x, z) > radius + 0.25 ||
      (width !== 0 && (width < 0.25 || width > 0.68))
    )
      return false
    const stroke = { x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), radius: width, depth: this.depth }
    const strokes = this.strokes
    const same = (m: SnowPrint) => !!m.radius === !!width
    // Re-shovelling the same spot should neither stack the banks
    // indefinitely nor erase an older path at the other end of the lake.
    let replace = width
      ? strokes.findIndex(
          (m) => m.radius === width && Math.hypot(m.x - x, m.z - z) < 0.14 && Math.cos(m.yaw - yaw) > 0.92,
        )
      : -1
    if (replace < 0 && strokes.filter(same).length >= (width ? shovelLimit : bootLimit))
      replace = strokes.findIndex(same)
    if (replace >= 0) {
      const [expired] = strokes.splice(replace, 1)
      this.render(expired)
    }
    strokes.push(stroke)
    this.render(stroke)
    return true
  }
  advance(depth: number) {
    this.depth = depth
    const list = this.strokes
    if (!list.length) return
    this.cursor %= list.length
    const stroke = list[this.cursor]
    if (visibleFraction(stroke, depth) === 0) list.splice(this.cursor, 1)
    else this.cursor++
    this.render(stroke)
  }
  export() {
    return this.strokes
      .filter((m) => visibleFraction(m, this.depth) > 0)
      .map((m) => [mm(m.x), mm(m.z), mm(m.yaw), mm(m.radius), mm(Math.max(0, this.depth - m.depth))])
  }
  restore(raw: unknown, depth = 0) {
    if (!Number.isFinite(depth) || depth < 0 || !Array.isArray(raw) || raw.length > bootLimit + shovelLimit)
      return false
    let steps = 0,
      cleared = 0
    const restored: SnowPrint[] = []
    for (const row of raw) {
      if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isFinite)) return false
      const [x, z, yaw, r, age] = row
      if (
        Math.hypot(x, z) > radius + 0.26 ||
        Math.abs(yaw) > 3.143 ||
        age < 0 ||
        age > 2.101 ||
        (r !== 0 && (r < 0.25 || r > 0.68))
      )
        return false
      if (r ? ++cleared > shovelLimit : ++steps > bootLimit) return false
      const m = { x, z, yaw, radius: r, depth: depth - age }
      if (visibleFraction(m, depth) > 0) restored.push(m)
    }
    this.clear(depth)
    this.strokes = restored
    return true
  }
}
