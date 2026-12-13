import { ease, sat } from '../region.ts'

// A red fox listens for movement beneath the snow, gathers its hind
// legs, then dives. Integrate the horizontal displacement by differences
// of the flight curve so a skipped frame cannot shorten the jump.
const launch = 1.57,
  flight = 0.55,
  touch = launch + flight,
  end = touch + 0.84
const travel = (t: number) => sat((t - launch) / flight)
export class Hunt {
  private time = 0
  private ready = true
  private active = false
  advance(dt: number, rest: number, speed: number, distance: number, day: number, storm: number) {
    if (rest <= 0) this.ready = true
    if (
      !this.active &&
      this.ready &&
      rest > 3.2 &&
      speed < 0.025 &&
      distance > 4 &&
      day < 0.6 &&
      storm < 0.66
    ) {
      this.ready = false
      this.active = true
      this.time = 0
    }
    if (!this.active) return
    const previous = this.time
    if (previous < launch && (rest <= 0 || distance < 3.2)) {
      this.active = false
      return
    }
    this.time = Math.min(end, this.time + dt)
    const t = this.time
    const air = travel(t)
    const strike = ease((t - launch) / flight)
    const recovery = ease((t - touch - 0.32) / 0.52)
    const raise = ease(t / 0.39)
    const tuck = Math.sin(air * Math.PI)
    const crouch = ease((t - launch + 0.38) / 0.29) * (1 - ease((t - launch + 0.08) / 0.16))
    const impact = ease((t - touch + 0.06) / 0.09) * (1 - ease((t - touch - 0.04) / 0.24))
    if (t >= end) this.active = false
    return {
      listen: raise * (1 - ease((t - 0.97) / 0.42)),
      lift: 0.5 * 9.81 * flight * flight * air * (1 - air) - 0.061 * crouch - 0.043 * impact,
      pitch: 0.43 * tuck * (1 - 2 * strike) - 0.17 * strike * (1 - recovery),
      move: 0.79 * (air - travel(previous)),
      weight: raise * (1 - recovery),
      probe: strike * (1 - recovery),
      crouch: crouch + impact,
      tuck,
      landed: previous < touch && t >= touch,
    }
  }
}
