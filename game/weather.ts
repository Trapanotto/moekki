import { hour, winter } from './almanac.ts'
import { ease } from './region.ts'
// The same gust drives powder, branches, smoke and audio.
export function gust(t: number) {
  return 0.66 + 0.32 * Math.sin(0.47 * t) + 0.17 * Math.sin(1.13 * t) + 0.12 * Math.sin(0.204 * t)
}

export const skies = ['cycle', 'clear', 'flurries', 'squall'] as const
export type Sky = (typeof skies)[number]

export function cloudCover(t: number, sky: Sky) {
  if (sky === 'clear') return 0
  if (sky === 'flurries') return 0.34
  if (sky === 'squall') return 1
  // Broad, asymmetric fronts on the calendar clock. The slow modulation
  // varies the duration and severity of each passage across several days.
  // A new game opens under a clearing sky, before the first snow band.
  const phase = t / 822 + 0.093 * Math.sin(t / 592) + 0.038 * Math.sin(t / 267)
  const f = phase - Math.floor(phase)
  const front = ease((f - 0.18) / 0.287) * (1 - ease((f - 0.61) / 0.213))
  const trailing = ease((f - 0.74) / 0.133) * (1 - ease((f - 0.873) / 0.127))
  const severity = 0.79 + 0.12 * Math.cos(t / 335) + 0.072 * Math.sin(t / 183)
  const broken = 0.112 + 0.051 * Math.cos(t / 54) + 0.033 * Math.cos(t / 17)
  return Math.min(1, broken + front * severity + 0.212 * trailing)
}

// Once in most nights the quiet arc breaks up. The show runs in the clearest
// quarter of an hour between nine and two, or not at all under closed clouds.
const nights = new Map<string, number | undefined>()
export const span = 88
export function breakup(night: number, sky: Sky) {
  const key = night + sky
  if (nights.has(key)) return nights.get(key)
  let start: number | undefined,
    clearest = 0.3
  for (let i = 0; i <= 20; i++) {
    // Starts near eleven are preferred where the sky leaves a choice.
    const local = 23 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.25
    const at = (night * 24 + local - 18) * hour
    let worst = 0
    for (let k = -6; k <= span; k += 8) worst = Math.max(worst, cloudCover(at + k, sky))
    if (worst < clearest - 0.02) {
      clearest = worst
      start = at
    }
  }
  nights.set(key, start)
  return start
}
// From 0, the quiet arc, to 1, curtains across the whole sky.
export function outburst(seconds: number, sky: Sky) {
  const start = breakup(Math.floor(seconds / hour / 24 + 0.25), sky)
  if (start === undefined) return 0
  const t = seconds - start
  return ease(t / 9) * (1 - ease((t - span + 26) / 26)) * (0.86 + 0.14 * Math.sin(t * 0.31))
}

// Advection is integrated, never recomputed from time times the current
// wind. A mode change cannot jump flakes across the landscape.
export class Weather {
  light = winter(0)
  cover = 0
  wind = 0
  travel = 0
  density = 0
  depth = 0
  front = 0
  // The aurora breaking up, and how far its curtains have run ahead.
  storm = 0
  surge = 0
  // Fraction of the shallow bays bound by shore-fast ice. The lake
  // responds slowly to sustained cold, quickly to breaking waves.
  ice = 0.48
  private calendar = 0
  private first = true
  restore(raw: unknown, seconds = 0, sky: Sky = 'cycle') {
    this.depth = 0
    this.travel = 0
    this.first = true
    if (!raw || typeof raw !== 'object') return
    const { ice, depth, travel } = raw as Record<string, unknown>
    if (typeof depth === 'number' && depth >= 0 && depth < 1e8) this.depth = depth
    if (typeof travel === 'number' && Math.abs(travel) < 1e9) this.travel = travel
    if (typeof ice === 'number' && ice >= 0 && ice <= 1) {
      this.ice = ice
      // Rebuild the front immediately from the calendar without erasing
      // ice accumulated during earlier weather.
      this.calendar = seconds
      this.first = false
      this.cover = cloudCover(seconds, sky)
    }
  }
  snapshot() {
    return { ice: this.ice, depth: this.depth, travel: this.travel }
  }
  advance(t: number, dt: number, sky: Sky, snow: number, seconds = t) {
    this.light = winter(seconds)
    const goal = cloudCover(seconds, sky)
    const reset = this.first || seconds < this.calendar
    const elapsed = reset ? 0 : Math.max(0, seconds - this.calendar)
    this.calendar = seconds
    const response = reset || elapsed > 30 ? 1 : -Math.expm1(-dt * 0.66)
    this.cover += (goal - this.cover) * response
    const slope = sky === 'cycle' ? cloudCover(seconds + 44, sky) - cloudCover(seconds - 44, sky) : 0
    this.front += (slope - this.front) * response
    this.first = false
    this.storm = outburst(seconds, sky)
    this.surge += dt * 3.4 * this.storm
    const c = this.cover
    this.density = snow * Math.min(2.28, Math.pow(c, 0.84) * 3.58)
    this.wind = gust(t) * (0.72 + c * 1.28) + 1.28 * c * c
    this.travel += this.wind * dt
    this.depth += dt * this.density * (0.00195 + c * 0.0034)
    const cold = ease((-this.light.frost - 5) / 14)
    const waves = ease((this.wind - 1.24) / 2.21)
    const target = (0.17 + 0.83 * cold) * (1 - 0.81 * waves)
    if (reset) this.ice = target
    else if (dt > 0) this.ice += (target - this.ice) * -Math.expm1(-elapsed * (0.006 + 0.027 * waves))
  }
}
