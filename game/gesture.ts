import type { Intent, Target } from './evening.ts'
import { clamp } from './grounds.ts'

// The world, player, and mix share the same clock for a successful interaction.
// The ladle lies still until the hand has closed around it.
export const grasp = 0.3
export const durations = {
  coffee: 2.34,
  sip: 1.24,
  ladle: 1.68 + grasp,
  vihta: 2.8,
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
  sofa: 0.4,
  log: 0.4,
  shelter: 0.4,
  ridge: 0.4,
  jetty: 0.4,
  bench: 0.4,
  pier: 0.4,
} satisfies Record<Target, number>
// When the physical interaction has taken place. Before this point the
// player may walk away without spending supplies or receiving a reward.
const contacts: Partial<Record<Target, number>> = {
  chop: 0.493,
  water: 1,
  ladle: 0.8 + grasp,
  vihta: 1.25,
  coffee: 1.8,
  sip: 0.64,
  radio: 0.42,
  hearth: 0.72,
  kiuas: 0.72,
  pit: 0.72,
}
export const duration = (a: Intent) => (a.variant === 'ignite' ? 1.7 : durations[a.id])
export const contact = (a: Intent) => (a.variant === 'ignite' ? 1.2 : (contacts[a.id] ?? 0))
export type Gesture = Intent & { progress: number; committed?: boolean }
export const smooth = (start: number, end: number, t: number) => {
  const x = clamp((t - start) / (end - start), 0, 1)
  return x * x * (3 - 2 * x)
}
export function envelope(t: number, rise = 0.24, fall = 0.76) {
  return smooth(0, rise, t) * (1 - smooth(fall, 1, t))
}
