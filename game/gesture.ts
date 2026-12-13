import type { Target } from './evening.ts'
import { clamp } from './grounds.ts'

// The world, player, and mix share the same clock for a successful interaction.
export const durations = {
  coffee: 2.34,
  sip: 1.24,
  ladle: 1.68,
  water: 1.84,
  chop: 1.05,
  pit: 1.02,
  hearth: 1.02,
  kiuas: 1.02,
  cabin: 0.64,
  sauna: 0.64,
  candle: 0.85,
  radio: 0.84,
  lamp: 0.54,
  ladder: 0.94,
  boat: 0.78,
  chair: 0.4,
  log: 0.4,
  shelter: 0.4,
  ridge: 0.4,
  jetty: 0.4,
  bench: 0.4,
  pier: 0.4,
} satisfies Record<Target, number>
export type Gesture = { id: Target; progress: number }
export const smooth = (start: number, end: number, t: number) => {
  const x = clamp((t - start) / (end - start), 0, 1)
  return x * x * (3 - 2 * x)
}
export function envelope(t: number, rise = 0.24, fall = 0.76) {
  return smooth(0, rise, t) * (1 - smooth(fall, 1, t))
}
