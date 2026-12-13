// One complete day per hour of active play. During polar night the sun
// lights the southern sky from just below the horizon, even at noon.
import { ease } from './region.ts'
export const hour = 150
const dusk = 18
export function winter(seconds: number) {
  const time = seconds / hour + dusk
  const local = time % 24
  const day = 1 + Math.floor(time / 24)
  const distance = Math.abs(local - 12)
  const blue = 1 - ease((distance - 1.3) / 4.25)
  const peach = blue * (1 - blue) * 3.45 + blue * 0.21
  const midnight = ease((distance - 6) / 4.2)
  const bearing = (local - 12) * 0.37
  const frost = Math.round(-14 - 5 * midnight + 6 * blue + 1.9 * Math.sin(seconds / 261))
  const hours = String(Math.floor(local)).padStart(2, '0')
  const minutes = String(Math.floor(local * 60) % 60).padStart(2, '0')
  return { local, day, blue, peach, midnight, bearing, frost, clock: hours + ':' + minutes }
}
export function until(seconds: number, target: number) {
  const span = (target - winter(seconds).local + 24) % 24
  return (span < 0.1 ? span + 24 : span) * hour
}
