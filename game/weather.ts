import { winter } from './almanac.ts'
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
  const peak = 0.5 - 0.5 * Math.cos(t * 0.0253)
  const gusts = 0.5 + 0.5 * Math.sin(t * 0.057 + 1.16)
  return 0.06 + 0.16 * gusts + 0.78 * peak * peak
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
  private first = true
  advance(t: number, dt: number, sky: Sky, snow: number, seconds = 0) {
    this.light = winter(seconds)
    const goal = cloudCover(t, sky)
    this.cover += (goal - this.cover) * (this.first ? 1 : 1 - Math.exp(-dt * 0.66))
    this.first = false
    const c = this.cover
    this.density = snow * Math.min(2.28, Math.pow(c, 0.84) * 3.58)
    this.wind = gust(t) * (0.72 + c * 1.28) + 1.28 * c * c
    this.travel += this.wind * dt
    this.depth += dt * this.density * (0.00195 + c * 0.0034)
  }
}
