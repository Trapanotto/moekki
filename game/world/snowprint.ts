import { radius } from '../region.ts'
import type { Weather } from '../weather.ts'

// Normalised reservoirs, independent of render rate. Loose crystals can be
// blown off even after snowfall stops. A frozen puddle remains a depression
// until new snow fills it, rather than puffing up when the fire goes out.
export class SnowCover {
  water = 0
  basin = 0
  load = 0.38
  drift = 0.12
  loose = 0.42
  reset(depth = 0) {
    this.water = this.basin = 0
    this.load = Math.min(1, 0.38 + depth)
    this.drift = Math.min(1, 0.12 + depth * 0.63)
    this.loose = Math.min(1, 0.42 + depth)
  }
  restore(raw: unknown, depth = 0) {
    this.reset(depth)
    if (!raw || typeof raw !== 'object') return
    for (const k of ['water', 'basin', 'load', 'drift', 'loose'] as const) {
      const v = (raw as Record<string, unknown>)[k]
      if (typeof v === 'number' && v >= 0 && v <= 1) this[k] = v
    }
  }
  overnight(w: Weather, fuel: number, elapsed: number) {
    const hot = Math.min(fuel, elapsed)
    this.advance(w, fuel, hot)
    this.advance(w, 0, elapsed - hot)
  }
  advance(w: Weather, fuel: number, dt: number) {
    if (!(dt > 0)) return
    const snowfall = w.density * (0.00195 + w.cover * 0.0034)
    const shear = Math.max(0, w.wind - 1.26)
    const fire = Math.max(0, Math.min(1, fuel / 12))
    const freeze = Math.max(0, -w.light.frost) * 0.0022
    // Exact solution for dM/dt = feed*(1-M) - loss*M.
    const fill = (m: number, feed: number, loss: number) => {
      const k = feed + loss
      return k ? m + (feed / k - m) * -Math.expm1(-dt * k) : m
    }
    this.water = fill(this.water, fire * 0.099, (1 - fire) * freeze + snowfall)
    this.basin = fill(this.basin, fire * 0.048, snowfall * 2.45)
    this.load = fill(this.load, snowfall * 4.3, shear * shear * 0.019)
    // Feed the leeward bank from the mean available powder over this
    // interval. During a long dry gust the supply can run out mid-step.
    const feed = snowfall * 4.1
    const loss = shear * 0.023
    const k = feed + loss
    const mean = k > 0 ? feed / k + (this.loose - feed / k) * (-Math.expm1(-k * dt) / (k * dt)) : this.loose
    this.drift = fill(this.drift, shear * mean * 0.019, snowfall * 0.21)
    this.loose = fill(this.loose, feed, loss)
  }
}

// Concentrate the terrain print atlas around the two lodges. The cubic
// meets the linear map with continuous slope at 17 m. Use that slope to
// preserve the shape of the brush in world metres on each axis.
export const atlasSize = 4096
const reach = 17,
  share = 0.19,
  extra = 0.5 * share,
  step = (1 - share) / (2 * (radius + 2))
export function snowPixel(x: number) {
  const t = Math.max(-1, Math.min(1, x / reach))
  return atlasSize * (0.5 + step * x + extra * t * (1.5 - 0.5 * t * t))
}
export function snowDensity(x: number) {
  return atlasSize * (step + ((1.5 * extra) / reach) * Math.max(0, 1 - (x * x) / (reach * reach)))
}
export const snowProjection = `
vec2 printUV(vec2 p){
  vec2 t=clamp(p/${reach.toFixed(1)},-1.,1.);
  return .5+${step.toFixed(10)}*p+${extra.toFixed(4)}*t*(1.5-.5*t*t);
}
`

// Save strokes in metres rather than serializing a 64 MiB snow texture.
// Ages are accumulated snowfall, not wall-clock time. A clear evening
// preserves the path regardless of pauses, travel or browser restarts.
export type SnowPrint = {
  x: number
  z: number
  yaw: number
  radius: number
  depth: number
  animal?: TrackKind
  gear?: Gear
}
const species = ['fox', 'hare', 'deer', 'calf'] as const
const tools = ['shoe', 'ski', 'pole'] as const
type Gear = (typeof tools)[number]
export type TrackKind = (typeof species)[number]
export type MarkAnimal = (x: number, z: number, yaw: number, kind: TrackKind) => void
const bootLimit = 256
const shovelLimit = 96
const animalLimit = 184
const skiLimit = 128
const mm = (n: number) => Math.round(n * 1000) / 1000
export function visibleFraction(mark: SnowPrint, depth: number) {
  const cover = mark.radius ? 2.1 : mark.animal ? 0.52 : 1
  return Math.min(1, Math.max(0, 1 - (depth - mark.depth) / cover))
}

export class SnowMarks {
  strokes: SnowPrint[] = []
  depth = 0
  cursor = 0
  private tip?: { x: number; z: number }
  private lastFade = 0
  private render: (stroke: SnowPrint) => void
  constructor(render: (stroke: SnowPrint) => void) {
    this.render = render
  }
  clear(depth = 0) {
    this.depth = Math.max(0, depth)
    this.lastFade = this.depth
    this.strokes.length = 0
    this.cursor = 0
    this.tip = undefined
  }
  // Follow the actual curve of travel, even when side-slipping. Discard
  // discontinuities at teleports, blocked decks and changes of footwear.
  endSki() {
    this.tip = undefined
  }
  ski(x: number, z: number, yaw: number) {
    if (!Number.isFinite(x + z + yaw) || Math.hypot(x, z) > radius + 0.25) return
    const start = this.tip
    const length = start ? Math.hypot(x - start.x, z - start.z) : 0
    if (!start || length > 2.2) {
      this.tip = { x, z }
      this.add(x, z, yaw, 0, undefined, 'ski')
      return
    }
    if (length < 0.362) return
    const dx = x - start.x,
      dz = z - start.z
    const bearing = Math.atan2(-dx, -dz)
    const n = Math.ceil(length / 0.51)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      this.add(start.x + dx * t, start.z + dz * t, bearing, 0, undefined, 'ski')
    }
    this.tip = { x, z }
  }
  add(x: number, z: number, yaw: number, width = 0, animal?: TrackKind, gear?: Gear) {
    if (
      ![x, z, yaw, width].every(Number.isFinite) ||
      Math.hypot(x, z) > radius + 0.25 ||
      (width !== 0 && (width < 0.25 || width > 0.68))
    )
      return false
    const stroke = {
      x,
      z,
      yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
      radius: width,
      depth: this.depth,
      animal,
      gear,
    }
    const strokes = this.strokes
    const same = (m: SnowPrint) =>
      !!m.radius === !!width && !!m.animal === !!animal && (m.gear === 'ski') === (gear === 'ski')
    // Re-shovelling the same spot should neither stack the banks
    // indefinitely nor erase an older path at the other end of the lake.
    let replace = width
      ? strokes.findIndex(
          (m) => m.radius === width && Math.hypot(m.x - x, m.z - z) < 0.14 && Math.cos(m.yaw - yaw) > 0.92,
        )
      : animal
        ? strokes.findIndex((m) => m.animal === animal && Math.hypot(m.x - x, m.z - z) < 0.081)
        : -1
    if (
      replace < 0 &&
      strokes.filter(same).length >=
        (width ? shovelLimit : animal ? animalLimit : gear === 'ski' ? skiLimit : bootLimit)
    )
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
  // Even an empty atlas must follow the weather clock. Otherwise the
  // first step after a long storm is stamped at the previous snow level.
  snowfall(depth: number) {
    this.depth = depth
    if (!this.strokes.length || depth - this.lastFade < 0.00017) return
    this.lastFade = depth
    this.advance(depth)
  }
  export() {
    return this.strokes
      .filter((m) => visibleFraction(m, this.depth) > 0)
      .map((m) => {
        const row = [mm(m.x), mm(m.z), mm(m.yaw), mm(m.radius), mm(Math.max(0, this.depth - m.depth))]
        if (m.animal) row.push(species.indexOf(m.animal))
        if (m.gear) row.push(species.length + tools.indexOf(m.gear))
        return row
      })
  }
  restore(raw: unknown, depth = 0) {
    if (
      !Number.isFinite(depth) ||
      depth < 0 ||
      !Array.isArray(raw) ||
      raw.length > bootLimit + shovelLimit + animalLimit + skiLimit
    )
      return false
    let steps = 0,
      cleared = 0,
      skis = 0,
      animals = 0
    const restored: SnowPrint[] = []
    for (const row of raw) {
      if (!Array.isArray(row) || (row.length !== 5 && row.length !== 6) || !row.every(Number.isFinite))
        return false
      const [x, z, yaw, r, age, index] = row
      const animal: TrackKind | undefined = species[index]
      const gear: Gear | undefined = tools[index - species.length]
      if (row.length === 6 && ((!animal && !gear) || r || !Number.isInteger(index))) return false
      if (
        Math.hypot(x, z) > radius + 0.26 ||
        Math.abs(yaw) > 3.143 ||
        age < 0 ||
        age > 2.101 ||
        (r !== 0 && (r < 0.25 || r > 0.68))
      )
        return false
      if (
        r
          ? ++cleared > shovelLimit
          : animal
            ? ++animals > animalLimit
            : gear === 'ski'
              ? ++skis > skiLimit
              : ++steps > bootLimit
      )
        return false
      const m = { x, z, yaw, radius: r, depth: depth - age, animal, gear }
      if (visibleFraction(m, depth) > 0) restored.push(m)
    }
    this.clear(depth)
    this.strokes = restored
    return true
  }
}
