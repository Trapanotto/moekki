import { clamp } from './grounds.ts'
import type { Sled } from './snowmobile.ts'

// A pair of uneven exhaust pulses per turn, followed by a short resonant
// tail. Band-limit harmonics with PeriodicWave as the crankshaft speeds up.
export function motor(ctx: AudioContext, output: AudioNode) {
  const ignition = ctx.createOscillator(),
    belt = ctx.createOscillator()
  const cylinder = ctx.createBiquadFilter(),
    exhaust = ctx.createBiquadFilter()
  const level = ctx.createGain(),
    transmission = ctx.createGain(),
    mix = ctx.createGain()
  const size = 72,
    real = new Float32Array(size),
    imag = new Float32Array(size)
  for (let k = 1; k < size; k++) {
    const pressure = 1 / (1 + 0.077 * k * k),
      angle = 3.22 * k
    real[k] = pressure * (1 + 0.64 * Math.cos(angle))
    imag[k] = pressure * 0.64 * Math.sin(angle)
  }
  ignition.setPeriodicWave(ctx.createPeriodicWave(real, imag))
  cylinder.type = 'peaking'
  cylinder.frequency.value = 143
  cylinder.Q.value = 1.94
  cylinder.gain.value = 5
  exhaust.frequency.value = 369
  belt.type = 'triangle'
  mix.gain.value = 0
  level.gain.value = transmission.gain.value = 0
  ignition.connect(cylinder).connect(exhaust).connect(level).connect(mix)
  belt.connect(transmission).connect(mix)
  mix.connect(output)
  const now = ctx.currentTime
  ignition.frequency.value = 13
  ignition.start()
  belt.start()
  mix.gain.setTargetAtTime(1, now, 0.089)
  return {
    tick(s: Sled) {
      const t = ctx.currentTime
      const road = clamp(Math.abs(s.speed) / 13, 0, 1)
      const pull = clamp(Math.abs(s.throttle), 0, 1)
      const load = 0.56 * pull + 0.44 * road
      const wobble = 1 + (0.037 - 0.024 * load) * (Math.sin(t * 10.31) + 0.53 * Math.sin(t * 17.79))
      const rate = (24 + 41 * pull + 34 * road) * wobble
      ignition.frequency.setTargetAtTime(rate, t, pull > 0.1 ? 0.105 : 0.21)
      exhaust.frequency.setTargetAtTime(348 + 1120 * load, t, 0.128)
      level.gain.setTargetAtTime(0.107 + 0.106 * load, t, 0.071)
      belt.frequency.setTargetAtTime(64 + 379 * road, t, 0.06)
      transmission.gain.setTargetAtTime(0.016 * road * (1 + 0.41 * Math.sin(3.2 * s.distance)), t, 0.064)
    },
    stop() {
      const t = ctx.currentTime
      mix.gain.setTargetAtTime(0, t, 0.061)
      ignition.frequency.setTargetAtTime(9, t, 0.086)
      ignition.stop(t + 0.45)
      belt.stop(t + 0.45)
      belt.onended = () => mix.disconnect()
    },
  }
}
