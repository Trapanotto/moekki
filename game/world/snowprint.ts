import { radius, village, within } from '../region.ts'
import type { Weather } from '../weather.ts'
import type { TravelMode } from '../player.ts'
import type { Sled } from '../snowmobile.ts'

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
export const atlasSize = 4608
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
// Koskela lies beyond the disc around the lake and has a sheet of its own.
// Both overlap for a few metres, so a trail crosses the seam unbroken.
export const townSheet = { width: 2304, height: 1792, x: village.x0 - 9, z: village.z0 - 1, density: 19.5, seam: village.x0 - 5 }
export const tracked = (x: number, z: number, pad = 0) => Math.hypot(x, z) <= radius + pad || within(x, z, -pad)
export const snowProjection = `
vec2 printUV(vec2 p){
  vec2 t=clamp(p/${reach.toFixed(1)},-1.,1.);
  return .5+${step.toFixed(10)}*p+${extra.toFixed(4)}*t*(1.5-.5*t*t);
}
bool townPrint(vec2 p){return p.x>${townSheet.seam.toFixed(1)};}
vec2 townUV(vec2 p){return (p-vec2(${townSheet.x.toFixed(1)},${townSheet.z.toFixed(1)}))*${townSheet.density.toFixed(1)}/vec2(${townSheet.width}.,${townSheet.height}.);}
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
// Tags are persisted by index. Always append new brushes.
const tools = ['shoe', 'ski', 'pole', 'runner', 'tread', 'steel', 'sleigh'] as const
type Gear = (typeof tools)[number]
export type TrackKind = (typeof species)[number]
export type MarkAnimal = (x: number, z: number, yaw: number, kind: TrackKind) => void
const bootLimit = 256
const shovelLimit = 260
const animalLimit = 184
const skiLimit = 128
const sledLimit = 272
const slides = (g?: Gear) => g === 'ski' || g === 'steel' || g === 'sleigh'
const motor = (g?: Gear) => g === 'runner' || g === 'tread'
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
  ski(x: number, z: number, yaw: number, gear: 'ski' | 'steel' | 'sleigh' = 'ski') {
    if (!Number.isFinite(x + z + yaw) || !tracked(x, z, 0.25)) return
    const start = this.tip
    const length = start ? Math.hypot(x - start.x, z - start.z) : 0
    if (!start || length > 2.2) {
      this.tip = { x, z }
      this.add(x, z, yaw, 0, undefined, gear)
      return
    }
    if (length < 0.362) return
    const dx = x - start.x,
      dz = z - start.z
    const bearing = Math.atan2(-dx, -dz)
    const n = Math.ceil(length / 0.51)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      this.add(start.x + dx * t, start.z + dz * t, bearing, 0, undefined, gear)
    }
    this.tip = { x, z }
  }
  add(x: number, z: number, yaw: number, width = 0, animal?: TrackKind, gear?: Gear) {
    if (
      ![x, z, yaw, width].every(Number.isFinite) ||
      !tracked(x, z, 0.25) ||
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
      !!m.radius === !!width &&
      !!m.animal === !!animal &&
      slides(m.gear) === slides(gear) &&
      motor(m.gear) === motor(gear)
    // Re-shovelling the same spot should neither stack the banks
    // indefinitely nor erase an older path at the other end of the lake.
    let replace = width
      ? strokes.findIndex(
          (m) => m.radius === width && Math.hypot(m.x - x, m.z - z) < 0.14 && Math.cos(m.yaw - yaw) > 0.92,
        )
      : animal
        ? strokes.findIndex((m) => m.animal === animal && Math.hypot(m.x - x, m.z - z) < 0.081)
        : -1
    if (replace < 0) {
      const limit = width
        ? shovelLimit
        : animal
          ? animalLimit
          : slides(gear)
            ? skiLimit
            : motor(gear)
              ? sledLimit
              : bootLimit
      let count = 0,
        first = -1
      for (let i = 0; i < strokes.length; i++) {
        if (!same(strokes[i])) continue
        if (first < 0) first = i
        if (++count >= limit) {
          replace = first
          break
        }
      }
    }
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
      raw.length > bootLimit + shovelLimit + animalLimit + skiLimit + sledLimit
    )
      return false
    let steps = 0,
      cleared = 0,
      skis = 0,
      motorTracks = 0,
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
        !tracked(x, z, 0.26) ||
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
            : slides(gear)
              ? ++skis > skiLimit
              : motor(gear)
                ? ++motorTracks > sledLimit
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

type Contact = { x: number; z: number; yaw: number }
type Plant = Contact & { mode: TravelMode }
// Record a footfall at the instant the sole lands. Only reveal it when
// the body has cleared that contact, including one interpolation frame.
// Using actual displacement also covers sidesteps, backing up and free look.
export function snowTrail(marks: SnowMarks, free: (x: number, z: number) => boolean) {
  const pending: Plant[] = []
  const glide: Contact[] = []
  let last: Contact | undefined
  let remaining = 0
  function resetTrail() {
    pending.length = glide.length = 0
    last = undefined
    marks.endSki()
  }
  function stamp(x: number, z: number, yaw: number, left: boolean, mode: TravelMode = 'foot') {
    const side = (left ? -1 : 1) * (mode === 'shoe' ? 0.162 : mode === 'ski' ? 0.377 : 0.107)
    x += Math.cos(yaw) * side
    z -= Math.sin(yaw) * side
    if (!free(x, z)) return
    if (pending.length === 4) pending.shift()
    pending.push({ x, z, yaw, mode })
  }
  function trailStep(x: number, z: number, yaw: number, mode?: TravelMode | 'sleigh') {
    for (let i = 0; i < pending.length;) {
      const p = pending[i]
      const clearance = p.mode === 'shoe' ? 0.53 : p.mode === 'ski' ? 0.63 : 0.36
      if (Math.hypot(x - p.x, z - p.z) < clearance) {
        i++
        continue
      }
      marks.add(
        p.x,
        p.z,
        p.yaw,
        0,
        undefined,
        p.mode === 'ski' ? 'pole' : p.mode === 'shoe' ? 'shoe' : undefined,
      )
      pending.splice(i, 1)
    }
    if ((mode !== 'ski' && mode !== 'kick' && mode !== 'sleigh') || !free(x, z)) {
      glide.length = 0
      marks.endSki()
      return
    }
    const previous = glide.at(-1)
    const dist = previous ? Math.hypot(x - previous.x, z - previous.z) : Infinity
    if (dist < 0.065) return
    if (dist > 1.2) {
      marks.endSki()
      glide.length = 0
    }
    glide.push({ x, z, yaw })
    while (glide.length && Math.hypot(x - glide[0].x, z - glide[0].z) > 0.63) {
      const p = glide.shift()!
      marks.ski(p.x, p.z, p.yaw, mode === 'kick' ? 'steel' : mode)
    }
    if (glide.length > 28) glide.shift()
  }
  // Five links per impression. Keep a distance remainder between frames
  // so the tread ribs stay aligned through stops, reverse and low frame rates.
  function ride(sled?: Pick<Sled, 'x' | 'z' | 'yaw'>) {
    if (!sled) {
      last = undefined
      return
    }
    const { x, z, yaw } = sled
    const dx = last ? x - last.x : 0,
      dz = last ? z - last.z : 0
    const length = Math.hypot(dx, dz)
    const pitch = 0.079 * 5
    if (!last || length > 4) {
      remaining = pitch / 2
      last = { x, z, yaw }
      return
    }
    if (length === 0) return
    const turn = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw))
    while (remaining <= length) {
      const f = remaining / length
      const a = last.yaw + turn * f
      const cx = last.x + dx * f,
        cz = last.z + dz * f
      for (const offset of [-0.73, 0.555]) {
        const px = cx + Math.sin(a) * offset,
          pz = cz + Math.cos(a) * offset
        if (free(px, pz)) marks.add(px, pz, a, 0, undefined, offset < 0 ? 'runner' : 'tread')
      }
      remaining += pitch
    }
    remaining -= length
    last.x = x
    last.z = z
    last.yaw = yaw
  }
  return { stamp, trailStep, ride, resetTrail }
}

// Earlier saves included three decorative approach trails. Match the
// old mark position AND toe angle at the exact precision of the save.
// Leave all overlapping player, animal and shovel marks untouched.
export function retireLegacySteps(marks: SnowMarks, lakesidePath: (z: number) => number) {
  const legacy = new Set<string>()
  const key = (x: number, z: number, yaw: number) => [mm(x), mm(z), mm(yaw)].join(',')
  function seed(x: number, z: number, yaw: number, left: boolean) {
    const side = left ? -1 : 1
    legacy.add(key(x + Math.cos(yaw) * side * 0.107, z - Math.sin(yaw) * side * 0.107, yaw - side * 0.088))
  }
  for (let j = 0; j < 12; j++) seed(3.5 - 0.677 * j, 4.4 + 0.754 * j, -0.72, j % 2 === 0)
  for (let j = 0; j < 19; j++) {
    const z = 7.41 - j * 0.648 + 0.034 * Math.sin(j * 4.17)
    const x = lakesidePath(z)
    seed(x + 0.05 * Math.sin(j * 0.87), z, Math.atan2(x - lakesidePath(z - 0.34), 0.34), j % 2 === 0)
  }
  for (let j = 0; j < 5; j++) seed(-2.58 - 0.49 * j, 3.31 + 0.768 * j, -0.57, j % 2 !== 0)
  marks.strokes = marks.strokes.filter(
    (p) => p.radius || p.gear || p.animal || !legacy.has(key(p.x, p.z, p.yaw)),
  )
}
