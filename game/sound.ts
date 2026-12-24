import { houseAt, outward, visiting } from './interiors.ts'
import { grasp } from './gesture.ts'
import { propagation, resonance } from './acoustics.ts'
import { motor } from './motor.ts'
import { Radio } from './radio.ts'
import { homes, inHome, shore, targets, clamp, type Point } from './grounds.ts'
import { forestCabin, mireEdge, summit } from './region.ts'
import type { Evening, Target, Held, Variant, Slot } from './evening.ts'
import type { TravelMode } from './player.ts'
import type { View } from './world/scene.ts'
import { gust } from './weather.ts'
import { recordings } from './recordings.ts'

type Recording = keyof typeof recordings
type Cue = Recording | 'owl' | 'finch'
type Channel = { level: GainNode; eq: BiquadFilterNode; pan: StereoPannerNode }
type Clip = { nature?: boolean; offset?: number; onset?: number }
const shelterDoor: Point = [forestCabin.x, forestCabin.floor + 1.2, forestCabin.z - forestCabin.d / 2]
export function roomAt(x: number, z: number) {
  if (Math.abs(x - forestCabin.x) < forestCabin.w / 2 && Math.abs(z - forestCabin.z) < forestCabin.d / 2)
    return 'refuge'
  if (houseAt(x, z)) return 'guest'
  if (inHome(x, z, 'sauna')) return 'sauna'
  if (inHome(x, z, 'cabin')) return 'cabin'
}
const variation = (range = 0.07) => 1 + range * (2 * Math.random() - 1)
const side = (v: View, [x, , z]: Point) =>
  ((x - v.x) * Math.cos(v.yaw) - (z - v.z) * Math.sin(v.yaw)) / (0.32 + Math.hypot(x - v.x, z - v.z))
const adjust = (parameter: AudioParam, value: number, now: number, smoothing = 0.09) =>
  parameter.setTargetAtTime(value, now, smoothing)

export async function loadRecordings() {
  const embedded = document.getElementById('embedded-sound')?.textContent
  const response = await fetch(embedded || import.meta.env.BASE_URL + 'aani.mp3')
  if (!response.ok) throw Error('Sound bank ' + response.status)
  // Decode once during loading. Playback remains locked until the player's click.
  return new OfflineAudioContext(2, 1, 44100).decodeAudioData(await response.arrayBuffer())
}

// Soft phrase contours instead of an oscillator left running on the mixer.
// The two hand-scored calls have different breath, harmonics and pitch falls.
function birds(ctx: AudioContext, owl: boolean) {
  const rate = 24000
  const notes = owl
    ? [
        [0, 0.45, 385, -48, 1],
        [0.89, 0.14, 377, 31, 0.5],
        [1.17, 0.75, 411, -57, 0.92],
      ]
    : [
        [0, 0.09, 2710, 591, 0.64],
        [0.114, 0.091, 3400, -1170, 0.85],
        [0.26, 0.14, 2900, -836, 0.96],
        [0.465, 0.076, 2807, 340, 0.65],
        [0.559, 0.16, 3005, -849, 0.79],
      ]
  const buffer = ctx.createBuffer(1, rate * (owl ? 2 : 0.76), rate)
  const samples = buffer.getChannelData(0)
  for (const [start, length, freq, sweep, volume] of notes) {
    let phase = 0,
      breath = 0
    const first = Math.round(start * rate),
      count = Math.round(length * rate)
    for (let i = 0; i < count; i++) {
      const t = i / count,
        seconds = i / rate
      const rise = (owl ? 18 : 230) * Math.sin(Math.PI * t)
      const wobble = (owl ? 3.1 : 43) * Math.sin(seconds * (owl ? 31 : 125))
      phase += (Math.PI * 2 * (freq + sweep * t + rise + wobble)) / rate
      const envelope = Math.sin(Math.PI * t) ** 1.36 * volume
      breath = breath * 0.83 + (Math.random() - 0.5) * 0.17
      samples[first + i] =
        envelope *
        ((0.63 + breath * 0.25) * Math.sin(phase) +
          (owl ? 0.098 : 0.044) * Math.sin(phase * 2) +
          breath * 0.041)
    }
  }
  return buffer
}

// Two independent decays with distinct wall reflections for the wooden rooms.
function room(c: AudioContext, seconds: number, early: number[]) {
  const impulse = c.createBuffer(2, Math.round(seconds * c.sampleRate), c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    for (let i = Math.round(0.012 * c.sampleRate); i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / data.length)
    }
    early.forEach((t, i) => {
      data[Math.round(c.sampleRate * (t + ch * 0.0013 * (i % 2 ? 1 : -1)))] = 8 / (1 + i * 0.5)
    })
  }
  const send = c.createGain(),
    reverb = c.createConvolver(),
    walls = c.createBiquadFilter()
  reverb.buffer = impulse
  send.gain.value = 0
  walls.frequency.value = 4500
  send.connect(walls).connect(reverb)
  return { send, reverb }
}
// Franz Xaver Gruber, 1818, in B flat: the tune over plain chords
// and a bass. Beats are eighths of a slow six-eight.
export function stillNight(eighth = 0.36) {
  const tune: [number, number][] = [
    [65, 3], [67, 1], [65, 2], [62, 6],
    [65, 3], [67, 1], [65, 2], [62, 6],
    [72, 4], [72, 2], [69, 6],
    [70, 4], [70, 2], [65, 6],
    [67, 4], [67, 2], [70, 3], [69, 1], [67, 2],
    [65, 3], [67, 1], [65, 2], [62, 6],
    [67, 4], [67, 2], [70, 3], [69, 1], [67, 2],
    [65, 3], [67, 1], [65, 2], [62, 6],
    [72, 4], [72, 2], [75, 3], [72, 1], [69, 2],
    [70, 6], [74, 6],
    [70, 2], [65, 2], [62, 2], [65, 3], [63, 1], [60, 2],
    [58, 10],
  ]
  // One chord for each bar: root of the bass and the two inner voices.
  const tonic = [46, 53, 62],
    fifth = [41, 51, 57],
    fourth = [51, 55, 58]
  const bars = [
    tonic, tonic, tonic, tonic, fifth, fifth, tonic, tonic, fourth, fourth, tonic, tonic,
    fourth, fourth, tonic, tonic, fifth, fifth, tonic, tonic, tonic, fifth, tonic,
  ]
  const notes: { at: number; long: number; pitch: number; level: number }[] = []
  let beat = 0
  for (const [pitch, n] of tune) {
    notes.push({ at: beat * eighth, long: n * eighth - 0.05, pitch, level: 0.34 })
    beat += n
  }
  bars.forEach((chord, i) => {
    const last = i === bars.length - 1
    chord.forEach((pitch, k) => notes.push({ at: i * 6 * eighth, long: (last ? 10 : 6) * eighth - 0.05, pitch, level: k ? 0.13 : 0.24 }))
  })
  return notes
}
// „Ihr Kinderlein, kommet“, Johann Abraham Peter Schulz, 1794. Pitches over
// eighths of a quick two-four, with the second voice below the tune.
export function littleOnes(eighth = 0.29) {
  const tune: [number, number][] = [
    [67, 1], [67, 2], [64, 1], [67, 1], [67, 2], [64, 1], [67, 1], [65, 2], [62, 1], [65, 1], [64, 3],
    [67, 1], [67, 2], [64, 1], [67, 1], [67, 2], [64, 1], [67, 1], [65, 2], [62, 1], [65, 1], [64, 3],
    [64, 1], [62, 2], [62, 1], [62, 1], [65, 2], [65, 1], [65, 1], [64, 2], [64, 1], [64, 1], [69, 3],
    [69, 1], [67, 2], [67, 1], [67, 1], [72, 2], [67, 1], [64, 1], [67, 2], [65, 1], [62, 1], [60, 3],
  ]
  const under: Record<number, number> = { 60: 60, 62: 59, 64: 60, 65: 62, 67: 64, 69: 65, 72: 67 }
  const notes: { at: number; long: number; pitch: number; low: number }[] = []
  let beat = 0
  for (const [pitch, n] of tune) {
    notes.push({ at: beat * eighth, long: n * eighth, pitch: pitch + 3, low: under[pitch] + 3 })
    beat += n
  }
  return notes
}
// The bell of Koskela, some 300 kg of bronze. Its partials follow the usual
// tuning of a minor-third bell: hum, prime, tierce, quint and nominal. Two
// slightly detuned modes per partial make it beat, the high ones die first.
export function bronze(rate: number, strike = 466) {
  const seconds = 6.5
  const data = new Float32Array(Math.round(seconds * rate))
  const partials = [
    [0.5, 0.34, 6.2],
    [1, 0.3, 4.1],
    [1.189, 0.36, 3.3],
    [1.5, 0.14, 2.2],
    [2, 0.4, 2],
    [2.52, 0.13, 1.2],
    [2.67, 0.12, 1],
    [3.01, 0.17, 0.9],
    [4.17, 0.1, 0.5],
    [5.43, 0.06, 0.3],
  ]
  partials.forEach(([ratio, level, t60], k) => {
    for (const [side, share] of [
      [-1, 0.58],
      [1, 0.42],
    ]) {
      const w = (Math.PI * 2 * (strike * ratio + side * (0.22 + 0.09 * k))) / rate
      const decay = Math.exp(-6.9 / (t60 * rate))
      let a = level * share
      for (let i = 0; i < data.length; i++) {
        data[i] += a * Math.sin(w * i + k)
        a *= decay
      }
    }
  })
  // The clapper itself, and a soft onset and end without clicks.
  let low = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    if (t < 0.03) low += (Math.random() * 2 - 1 - low) * 0.35
    data[i] += t < 0.03 ? low * 0.5 * Math.exp(-t * 160) : 0
    data[i] *= 0.42 * Math.min(1, t / 0.0025) * Math.min(1, (seconds - t) / 0.4)
  }
  return data
}
// The answer of the landscape. Trunks scatter a thin, dark tail, and the far
// shore returns two separate slaps. Fresh snow swallows everything above.
function valley(c: AudioContext) {
  const seconds = 2.3
  const impulse = c.createBuffer(2, Math.round(seconds * c.sampleRate), c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    let low = 0
    for (let i = Math.round(0.07 * c.sampleRate); i < data.length; i++) {
      const t = i / c.sampleRate
      const slaps =
        1.7 * Math.exp(-(((t - 0.41 - 0.05 * ch) / 0.035) ** 2)) + 1.1 * Math.exp(-(((t - 0.83 + 0.07 * ch) / 0.06) ** 2))
      low += (Math.random() * 2 - 1 - low) * 0.3
      data[i] = low * (Math.min(1, (t - 0.07) * 9) * Math.exp(-3.1 * t) + slaps * 0.6)
    }
  }
  const send = c.createGain(),
    reverb = c.createConvolver(),
    distance = c.createBiquadFilter()
  reverb.buffer = impulse
  send.gain.value = 0
  distance.frequency.value = 2300
  send.connect(distance).connect(reverb)
  return { send, reverb }
}
// Wind has a free run over the lake, the mire and the bare summit. Between
// the trunks it drops to a murmur overhead.
export function exposure(x: number, z: number) {
  const lake = clamp(1 - (z - shore(x)) / 16, 0, 1)
  const bog = clamp((1.15 - mireEdge(x, z)) / 0.4, 0, 1)
  const height = clamp(1.4 - Math.hypot(x - summit.x, z - summit.z) / 14, 0, 1)
  return 0.74 + 0.44 * Math.max(0.8 * lake, 0.9 * bog, height)
}
export class Soundscape {
  ctx = new AudioContext({ latencyHint: 'interactive' })
  main = this.ctx.createGain()
  private bus = this.ctx.createGain()
  private effects = this.ctx.createGain()
  private surroundings = this.ctx.createGain()
  private music = this.ctx.createGain()
  private radio = new Radio(this.ctx, this.music)
  private rooms = {
    cabin: room(this.ctx, 0.66, [0.013, 0.024, 0.031, 0.052]),
    sauna: room(this.ctx, 0.42, [0.006, 0.009, 0.018, 0.023]),
    church: room(this.ctx, 1.9, [0.019, 0.031, 0.044, 0.068]),
  }
  private echo = valley(this.ctx)
  private bank: AudioBuffer
  private calls = new Map<'owl' | 'finch', AudioBuffer>()
  private muted = true
  private breeze: Channel
  private canopy: Channel
  private engine?: ReturnType<typeof motor>
  private track?: Channel
  private runners: Channel
  private flue: Channel
  private waves: Channel
  private fires: Record<'pit' | 'kiuas' | 'hearth', Channel>
  private oven: Channel
  private lastMix = -1
  private stroke = -1
  private heel = 0
  private plank = 0
  private lastAir = -1
  private nextForest = 0
  private nextBird = 0
  private nextBubble = 0
  private nextBell = 0
  private hoof = 0
  private refugeOpen = false
  private drift = 0
  private pending = new Set<AudioScheduledSourceNode>()
  constructor(bank: AudioBuffer) {
    this.bank = bank
    const c = this.ctx
    this.main.gain.value = 0
    this.main.connect(c.destination)
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -7
    limiter.knee.value = 9
    limiter.ratio.value = 6
    limiter.attack.value = 0.004
    limiter.release.value = 0.18
    for (const channel of [this.effects, this.music]) channel.connect(this.bus)
    // The wind recording is mostly rumble below the range of small speakers.
    const rumble = c.createBiquadFilter()
    rumble.type = 'highpass'
    rumble.frequency.value = 135
    this.surroundings.connect(rumble).connect(this.bus)
    this.bus.connect(limiter).connect(this.main)
    for (const { send, reverb } of Object.values(this.rooms)) {
      this.bus.connect(send)
      reverb.connect(limiter)
    }
    this.effects.connect(this.echo.send)
    this.echo.reverb.connect(limiter)
    this.breeze = this.layer('air', 0.93)
    this.canopy = this.layer('air', 1.47)
    this.canopy.eq.type = 'bandpass'
    this.canopy.eq.Q.value = 0.72
    this.runners = this.layer('air', 1.84, this.effects)
    this.runners.eq.type = 'bandpass'
    this.runners.eq.Q.value = 0.75
    // Gusts across the chimney top hum in the flue.
    this.flue = this.layer('air', 0.71)
    this.flue.eq.type = 'bandpass'
    this.flue.eq.Q.value = 13
    this.waves = this.layer('waves', 0.83)
    this.oven = this.layer('embers', 0.89)
    this.fires = {
      pit: this.layer('embers', 1.01),
      hearth: this.layer('embers', 0.81),
      kiuas: this.layer('embers', 1.16),
    }
  }
  private layer(key: Recording, rate: number, output = this.surroundings) {
    const c = this.ctx,
      source = c.createBufferSource(),
      eq = c.createBiquadFilter(),
      level = c.createGain(),
      pan = c.createStereoPanner()
    const [start, duration] = recordings[key]
    level.gain.value = 0
    eq.Q.value = -3
    source.buffer = this.bank
    source.loop = true
    source.loopStart = start
    source.loopEnd = start + duration
    source.playbackRate.value = rate
    source.connect(eq).connect(level).connect(pan).connect(output)
    source.start(0, start + Math.random() * duration)
    return { level, eq, pan }
  }
  mix(nature: number, effects: number, music: number) {
    const t = this.ctx.currentTime
    adjust(this.surroundings.gain, nature, t, 0.027)
    adjust(this.effects.gain, effects, t, 0.027)
    adjust(this.music.gain, music, t, 0.027)
  }
  volume(gain: number) {
    this.muted = gain <= 0
    adjust(this.main.gain, gain, this.ctx.currentTime, 0.031)
  }
  private stopEngine() {
    this.engine?.stop()
    this.engine = undefined
    if (this.track) adjust(this.track.level.gain, 0, this.ctx.currentTime, 0.082)
  }
  reset() {
    this.stopEngine()
    for (const s of this.pending) s.stop()
    this.pending.clear()
    this.radio.reset()
    this.stroke = -1
    this.lastMix = this.lastAir = -1
    this.nextForest = this.nextBird = this.nextBubble = 0
    this.refugeOpen = false
    this.drift = 0
    for (const layer of [this.breeze, this.canopy, this.flue, this.runners, this.waves, ...Object.values(this.fires)]) {
      adjust(layer.level.gain, 0, this.ctx.currentTime, 0.028)
    }
    for (const { send } of [this.echo, ...Object.values(this.rooms)]) adjust(send.gain, 0, this.ctx.currentTime, 0.028)
  }
  private play(
    key: Cue,
    gain: number,
    rate = 1,
    delay = 0,
    side = 0,
    cutoff = 17000,
    part = 1,
    clip: Clip = {},
  ) {
    if (this.muted || gain <= 0.0001) return
    const c = this.ctx,
      when = c.currentTime + delay
    let buffer = this.bank,
      start = 0,
      length: number
    if (key === 'owl' || key === 'finch') {
      buffer = this.calls.get(key) ?? birds(c, key === 'owl')
      this.calls.set(key, buffer)
      length = buffer.duration
    } else {
      ;[start, length] = recordings[key]
    }
    // Offsets sample different portions of a recording, never its neighbours.
    const portion = clamp(part, 0.01, 1)
    const offset = clamp(clip.offset ?? 0, 0, 1 - portion)
    const end = when + (length * portion) / rate
    const source = c.createBufferSource(),
      pan = c.createStereoPanner(),
      eq = c.createBiquadFilter(),
      env = c.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    pan.pan.value = side
    eq.frequency.value = cutoff
    eq.Q.value = -3
    env.gain.setValueAtTime(0, when)
    env.gain.linearRampToValueAtTime(gain, when + Math.min(clip.onset ?? 0.003, (end - when) * 0.42))
    env.gain.setValueAtTime(gain, end - Math.min(0.08, (end - when) * 0.24))
    env.gain.linearRampToValueAtTime(0, end)
    source
      .connect(eq)
      .connect(env)
      .connect(pan)
      .connect(clip.nature ? this.surroundings : this.effects)
    this.pending.add(source)
    source.onended = () => {
      this.pending.delete(source)
      pan.disconnect()
    }
    source.start(when, start + length * offset)
    source.stop(end)
  }
  step(
    wood: boolean,
    effort: number,
    left: boolean,
    mode: TravelMode = 'foot',
    x = 0,
    z = 0,
    depth = 0,
    wet = 0,
  ) {
    if (this.muted) return
    const weight = (0.42 + effort * 0.64) * variation(0.115)
    const pan = left ? -0.115 : 0.115
    const rate = (0.84 + 0.135 * effort) * variation(0.09)
    if (wet > 0.07) this.play('wet', 0.084 * wet * weight, 1.26 * rate, 0.048, pan, 3300, 0.32)
    // Wet shore crust, packed paths and open powder all react differently.
    const bank = clamp((z - shore(x)) / 6, 0, 1)
    const patch = Math.sin(x * 1.76 + z * 0.74) * Math.cos(0.84 * z - 0.26 * x)
    const soft = clamp(0.23 + 0.32 * bank + 0.21 * patch + 0.36 * clamp(depth, 0, 1), 0, 1)
    if (!wood && mode === 'ski') {
      this.play('snow2', 0.155 * weight, rate * 1.23, 0, pan * 1.87, 6100 - soft * 1200, 0.29)
      this.play('hiss', 0.104 * weight, rate * 0.81, 0.04, pan, 3900 - soft * 950, 0.184, {
        offset: 0.2 + Math.random() * 0.4,
        onset: 0.065,
      })
      this.play('creak', 0.042 * weight, rate * 1.45, 0.073, -pan, 2100, 0.42)
      return
    }
    const inside = wood ? roomAt(x, z) : undefined
    this.heel = (this.heel + 1 + Math.floor(Math.random() * 5)) % 6
    this.play(
      `heel${this.heel}` as Recording,
      weight * (wood ? (inside ? 0.41 : 0.34) : 0.2 - 0.069 * soft),
      rate * (inside === 'sauna' ? 1.09 : 0.94),
      0,
      pan,
      wood ? (inside ? 4600 : 3300) : 340 - 145 * soft,
    )
    if (wood) {
      this.plank = (this.plank + 1 + Math.floor(Math.random() * 3)) % 4
      const pitch = inside === 'sauna' ? 1.12 : inside === 'cabin' ? 1 : inside === 'refuge' ? 0.89 : 0.78
      this.play(
        `plank${this.plank + 1}` as Recording,
        weight * (inside ? 0.24 : 0.32),
        rate * pitch,
        0.026,
        pan,
        inside ? 6800 : 4100,
      )
      if (Math.random() < (inside ? 0.1 : 0.19)) this.play('creak', 0.089, rate * pitch, 0.064, pan * 3, 3200)
    } else {
      const snowshoe = mode === 'shoe'
      const press = Math.random() < 0.29 + 0.4 * soft
      this.play(
        press ? 'snow1' : 'snow2',
        weight * (press ? 0.34 : 0.25),
        rate * (1.12 - 0.2 * soft) * (snowshoe ? 0.85 : 1),
        0.006,
        pan,
        9400 - 3700 * soft,
        press ? 0.57 : 0.67,
      )
      // Shift weight onto the toe and shear off a separate layer of snow.
      this.play(
        press ? 'snow2' : 'snow1',
        weight * (snowshoe ? 0.127 : 0.046 + 0.039 * soft),
        rate * variation(0.16),
        0.208 - 0.067 * effort,
        pan * 1.54,
        5100 + 2600 * soft,
        snowshoe ? 0.46 : 0.29,
        { offset: 0.25 + Math.random() * 0.2, onset: 0.036 },
      )
      if (snowshoe) this.play('creak', weight * 0.063, rate * 1.32, 0.055, pan * 1.5, 4850, 0.62)
    }
  }

  // A sharp material transient and a quieter body resonance. The impulse
  // has already been resolved by physics, so the onset has no fixed delay.
  private lastContact: Partial<Record<Slot, number>> = {}
  contact(
    k: Slot,
    surface: 'wood' | 'snow' | 'wall' | 'item',
    speed: number,
    pos: Point,
    v: View,
    quantity = 1,
    open: Evening['door'] = { cabin: false, sauna: false },
  ) {
    if (this.muted || speed < 0.075 || this.ctx.currentTime - (this.lastContact[k] ?? -1) < 0.082) return
    this.lastContact[k] = this.ctx.currentTime
    const dx = pos[0] - v.x,
      dz = pos[2] - v.z
    const dist = Math.hypot(dx, pos[1] - v.y, dz)
    const pan = clamp((dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)) / Math.max(0.25, dist), -0.87, 0.87)
    const path = propagation(v.x, v.z, pos, open)
    const gain = (path.amplitude * Math.min(0.45, 0.13 + 0.18 * Math.sqrt(speed))) / (1 + dist * dist * 0.19)
    const dull = surface === 'snow'
    if (gain > 0.024 && speed > 0.135) {
      const c = this.ctx,
        start = c.currentTime + Math.min(0.045, dist / 338)
      const output = c.createStereoPanner()
      output.pan.value = pan
      output.connect(this.effects)
      const partials = resonance(k, quantity, dull)
      for (const { pitch, seconds, gain: level } of partials) {
        const osc = c.createOscillator()
        const envelope = c.createGain()
        osc.frequency.value = pitch * variation(0.009)
        envelope.gain.setValueAtTime(0, start)
        envelope.gain.linearRampToValueAtTime(gain * level * Math.min(1, path.cutoff / pitch), start + 0.0015)
        envelope.gain.exponentialRampToValueAtTime(0.00001, start + seconds + 0.004)
        osc.connect(envelope).connect(output)
        osc.start(start)
        osc.stop(start + seconds + 0.005)
        osc.onended = () => {
          osc.disconnect()
          envelope.disconnect()
        }
      }
    }
    const rate = variation(0.044)
    if (dull) this.play('snow2', gain * 0.86, 0.88 * rate, 0, pan, 3900, 0.66)
    else this.play(surface === 'wall' ? 'plank1' : 'logs', gain * 0.52, 1.16 * rate, 0, pan, 3700, 0.31)
    this.play(
      k === 'wood' ? 'logs' : k === 'coffee' ? 'cup' : 'clink',
      gain * (dull ? 0.17 : 0.91),
      rate * (k === 'lamp' ? 1.11 : k === 'water' ? 0.79 : k === 'wood' ? 0.89 : 1.05),
      0.002,
      pan,
      Math.min(path.cutoff, dull ? 1810 : 8500),
      k === 'wood' ? 0.56 : 0.92,
    )
    if (quantity > 0 && (k === 'water' || k === 'coffee'))
      this.play(
        'swirl',
        gain * (k === 'water' ? 0.57 : 0.23) * (0.34 + 0.22 * quantity),
        rate * 1.32,
        0.054,
        pan,
        Math.min(path.cutoff, 3700),
        0.43,
      )
    if (k === 'lamp') this.play('clink', gain * 0.29, 0.93 * rate, 0.084, pan, 6100, 0.47)
  }
  spill(vessel: 'water' | 'coffee', pos: Point, view: View) {
    const water = vessel === 'water',
      pan = clamp(side(view, pos), -1, 1)
    const d = Math.hypot(view.x - pos[0], view.y - pos[1], view.z - pos[2])
    const gain = (water ? 0.39 : 0.238) / (1 + 0.24 * d * d)
    this.play('pour', gain, variation() * (water ? 1.12 : 1.49), 0, pan, 6400, water ? 0.44 : 0.21)
    this.play('water', gain * 0.61, variation() * 1.44, 0.075, pan * 0.92, water ? 4800 : 3200, 0.34)
  }
  detail(id: string, item?: Slot | boolean | number) {
    if (this.muted) return
    const play = (
      key: Recording,
      gain: number,
      delay: number,
      pitch = 1,
      cutoff = 8200,
      part = 1,
      angle = 0.13,
    ) => this.play(key, gain, pitch * variation(), delay, angle, cutoff, part)
    if (id.endsWith('-placed')) {
      item = id.split('-')[0] as Slot
      id = 'pickup'
    }
    switch (id) {
      case 'drawer':
        play('creak', 0.185, 0, 1.23, 4600)
        play('logs', 0.124, 0.022, 0.91, 1670, 0.61)
        play('plank2', 0.22, 0.263, item === false ? 0.78 : 1.03, 3300)
        break
      case 'cupboard':
        play('latch', 0.135, 0, 1.2, 6200)
        play('hinge', 0.21, 0.048, 1.15, 4700)
        if (item === false) play('shut', 0.24, 0.269, 1.36)
        break
      case 'door':
        play('latch', 0.34, 0, 0.91)
        play('creak', 0.29, 0.048, 0.78)
        if (item === false) play('shut', 0.5, 0.315, 0.94)
        break
      case 'shovel':
        play('puff', 0.145, 0, 0.94, 5300, 1, -0.27)
        play('snow1', 0.35, 0.174, 0.79, 5700, 0.65, -0.1)
        play('grate', 0.115, 0.194, 1.26, 2500, 0.51)
        play('snow2', 0.27, 0.521, 1.15, 8500, 0.8, 0.46)
        break
      case 'gloves':
        play('puff', 0.16, 0, 0.73, 2250, 0.53, -0.16)
        play('puff', 0.125, 0.19, 1.03, 3550, 0.41, 0.2)
        if (item) play('plank2', 0.072, 0.23, 1.31, 1650, 0.27)
        break
      case 'locked':
        play('latch', 0.3, 0, 0.8)
        play('shut', 0.2, 0.1, 1.5, 2600, 0.3)
        play('latch', 0.22, 0.24, 0.86)
        break
      case 'knock':
        for (let i = 0; i < 3; i++) play('plank2', 0.3, i * 0.21, 1.5 + 0.05 * i, 2400, 0.5)
        play('latch', 0.16, 1.15, 0.9)
        break
      case 'candle':
        play('snow1', 0.3, 0, 2, 9200, 0.24)
        play('puff', 0.15, 0.12, 0.9, 2600, 0.5)
        break
      case 'post':
        play('latch', 0.3, 0, 1.4)
        play('puff', 0.27, 0.16, 1.4, 6200, 0.5)
        play('shut', 0.28, 0.32, 1.7, 2600, 0.3)
        break
      case 'peal':
        this.toll(0.1, 620)
        break
      case 'bell':
        this.toll()
        break
      case 'organ':
        if (item) this.carol()
        else this.hush()
        break
      case 'note':
        // Three short strokes of a pencil.
        for (let i = 0; i < 3; i++) play('snow1', 0.05, i * 0.17, 1.9 + 0.12 * i, 7600, 0.24, 0.08)
        break
      case 'page':
        play('puff', 0.1, 0, 1.6, 9200, 0.5, 0.1)
        play('snow2', 0.05, 0.09, 1.7, 8600, 0.4, -0.1)
        break
      case 'stir':
        play('swirl', 0.114, 0, 1.18, 3200, 0.58, -0.09)
        play('cup', 0.078, 0.225, 0.95, 4850, 0.5, 0.08)
        play('swirl', 0.112, 0.313, 0.91, 2400, 0.46, 0.12)
        play('clink', 0.062, 0.61, 1.32, 5600, 0.43, -0.04)
        break
      case 'cook':
        play('clink', 0.152, 0, 0.87, 7500)
        play('pour', 0.31, 0.133, 1.21, 5300, 0.73)
        play('cup', 0.101, 0.744, 0.76)
        break
      case 'straw':
        for (let i = 0; i < 7; i++) play('latch', 0.045 - 0.004 * i, i * 0.09 + 0.03 * Math.random(), 2.5 + Math.random(), 9000, 0.2, 0.1)
        break
      case 'ring':
        // A thumb bell strikes twice, once each way.
        for (const [i, start] of [0, 0.11, 0.42, 0.53].entries()) play('clink', 0.15 - 0.02 * i, start, 2.35 + 0.06 * (i % 2), 11000, 0.9, 0.12)
        break
      case 'press':
        for (const start of [0, 0.22, 0.45]) play('snow1', 0.13, start, 1.5 + start * 0.5, 4200, 0.4, 0.05)
        break
      // Snow that packs and creaks under the ball.
      case 'roll':
        play('snow1', 0.08 + 0.2 * Number(item), 0, 1.25 - Number(item), 2600, 0.5, 0.05)
        break
      case 'throw':
        play('puff', 0.11, 0, 1.9, 3800, 0.35, 0.18)
        break
      case 'splat': {
        const loud = typeof item === 'number' ? item : 1
        play('snow2', 0.42 * loud, 0, 1.3, 1500 + 5200 * loud, 0.3)
        play('puff', 0.3 * loud, 0.01, 0.72, 2300, 0.45)
        break
      }
      case 'lumi':
        if (item) play('clink', 0.04, 0, 1.5, 5200, 0.3)
        else for (const start of [0, 0.19, 0.36, 0.55]) play('puff', 0.085, start, 0.8 + start * 0.3, 2900, 0.5)
        break
      case 'tea':
        play('pour', 0.2, 0.05, 1.5, 6200, 0.5)
        for (const start of [0.95, 2.1, 3.25]) play('puff', 0.05, start, 1.2, 2600, 0.6)
        play('cup', 0.12, 4.35, 1.1, 6100)
        break
      case 'eat':
        play('cup', 0.12, 0.3, 1.21, 6100)
        for (const start of [0.65, 1.8, 2.95]) {
          play('cup', 0.07, start + 0.2, 1.62, 5200, 0.4)
          play('swirl', 0.1, start + 0.24, 1.36, 2450, 0.3)
          play('puff', 0.06, start + 0.72, 0.81, 2900)
        }
        break
      case 'drop':
      case 'pickup': {
        const lift = id === 'pickup'
        const delay = lift ? 0.035 : 0.178
        play('puff', 0.083, lift ? 0.134 : 0, 0.82, 2700, 0.88)
        if (item === 'water' || item === 'lamp')
          play('clink', 0.153, delay, item === 'lamp' ? 1.15 : 0.81, 6800)
        else if (item === 'coffee') play('cup', 0.14, delay, 1.05)
        else play(item === 'wood' ? 'logs' : 'plank1', 0.168, delay, lift ? 1.08 : 0.88, 3720, 0.78)
        if (item === 'water') play('swirl', 0.163, delay + 0.07, 1.11, 4850, 0.48)
        break
      }
      case 'ski':
      case 'kick':
      case 'foot':
      case 'shoe':
        play('puff', 0.123, 0, 0.74, 6200)
        for (const sign of [-1, 1]) {
          const at = sign === -1 ? 0.098 : 0.354
          play(
            id === 'shoe' ? 'creak' : 'latch',
            0.168,
            at,
            id === 'ski' ? 1.39 : 0.94,
            5480,
            0.64,
            sign * 0.25,
          )
          play('snow2', 0.153, at + 0.049, 0.88, 4700, 0.52, sign * 0.18)
        }
        break
      case 'refuge':
      case 'sleep':
      case 'wake':
        play('puff', 0.136, 0, 0.59, 1750)
        play('creak', 0.16, 0.171, id === 'wake' ? 1.11 : 0.69, 2700, 1, -0.39)
        if (id === 'wake') this.nextBird = this.ctx.currentTime + 2
        break
    }
  }

  // One verse on the old organ. Each pipe is a wave of few harmonics that
  // speaks softly; a second rank an octave higher beats against the first.
  private pipes?: { gain: GainNode; end: number }
  private carol() {
    const c = this.ctx
    this.hush()
    const out = c.createGain(),
      tone = c.createBiquadFilter()
    tone.frequency.value = 3400
    out.gain.value = 0.2
    tone.connect(out).connect(this.effects)
    const flute = c.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.42, 0.3, 0.12, 0.13, 0.04, 0.05, 0.02]))
    const start = c.currentTime + 0.35
    let end = start
    for (const { at, long, pitch, level } of stillNight()) {
      for (const [ratio, share] of [
        [1, 1],
        [2.003, 0.3],
      ]) {
        const pipe = c.createOscillator(),
          breath = c.createGain()
        pipe.setPeriodicWave(flute)
        pipe.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * ratio
        const from = start + at,
          to = from + long
        breath.gain.setValueAtTime(0, from)
        breath.gain.linearRampToValueAtTime(level * share, from + 0.07)
        breath.gain.setValueAtTime(level * share, to - 0.05)
        breath.gain.linearRampToValueAtTime(0, to + 0.12)
        pipe.connect(breath).connect(tone)
        pipe.start(from)
        pipe.stop(to + 0.15)
        pipe.onended = () => {
          pipe.disconnect()
          breath.disconnect()
          this.pending.delete(pipe)
        }
        this.pending.add(pipe)
        end = Math.max(end, to)
      }
    }
    this.pipes = { gain: out, end }
  }
  // Four children in the snow: a buzzing source for each throat, shaped by
  // the resonances of small mouths that move from vowel to vowel.
  private choir?: { gain: GainNode; pan: StereoPannerNode; dull: BiquadFilterNode; sources: OscillatorNode[] }
  carollers(on: boolean) {
    const c = this.ctx,
      now = c.currentTime
    if (this.choir) {
      const { gain, sources } = this.choir
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.2)
      for (const s of sources) s.stop(now + 1.2)
      this.choir = undefined
    }
    if (!on || this.muted) return
    const gain = c.createGain(),
      pan = c.createStereoPanner(),
      dull = c.createBiquadFilter(),
      throat = c.createGain()
    gain.gain.value = 0
    dull.frequency.value = 9000
    const vowels = [
      [370, 2700, 3500],
      [560, 2300, 3300],
      [950, 1500, 3200],
      [590, 1050, 3300],
    ]
    const mouths = [0, 1, 2].map((k) => {
      const f = c.createBiquadFilter(),
        g = c.createGain()
      f.type = 'bandpass'
      f.Q.value = [4, 7, 9][k]
      g.gain.value = [1, 0.42, 0.2][k]
      throat.connect(f).connect(g).connect(dull)
      return f
    })
    const chest = c.createBiquadFilter(),
      body = c.createGain()
    chest.frequency.value = 620
    body.gain.value = 0.4
    throat.connect(chest).connect(body).connect(dull)
    dull.connect(pan).connect(gain).connect(this.effects)
    const start = now + 1.1,
      song = littleOnes(),
      last = song[song.length - 1],
      verse = last.at + last.long
    const wave = c.createPeriodicWave(new Float32Array(25), Float32Array.from({ length: 25 }, (_, n) => (n ? n ** -1.15 : 0)))
    const sources: OscillatorNode[] = []
    for (const [i, off] of [-7, 5, 11, -3].entries()) {
      const voice = c.createOscillator(),
        breath = c.createGain(),
        sway = c.createOscillator(),
        deep = c.createGain()
      voice.setPeriodicWave(wave)
      voice.detune.value = off
      sway.frequency.value = 5.1 + 0.27 * i
      deep.gain.value = 11
      sway.connect(deep).connect(voice.detune)
      breath.gain.value = 0
      voice.connect(breath).connect(throat)
      for (const turn of [0, 1])
        song.forEach(({ at, long, pitch, low }, k) => {
          const from = start + turn * (verse + 0.29) + at + 0.012 * i,
            hz = 440 * 2 ** (((i === 3 ? low : pitch) - 69) / 12)
          voice.frequency.setTargetAtTime(hz, from - 0.02, 0.018)
          // Every syllable starts anew, the ends of the lines take a breath.
          breath.gain.setTargetAtTime(0.2, from, 0.035)
          breath.gain.setTargetAtTime(long > 0.7 ? 0 : 0.07, from + long - (long > 0.7 ? 0.2 : 0.05), 0.025)
          if (!i) mouths.forEach((f, m) => f.frequency.setTargetAtTime(vowels[(k * 5 + turn + (k >> 2)) % 4][m], from, 0.03))
        })
      const end = start + 2 * verse + 0.8
      for (const s of [voice, sway]) {
        s.start(now)
        s.stop(end)
        s.onended = () => {
          s.disconnect()
          this.pending.delete(s)
          if (s === voice && i === 3) for (const n of [gain, pan, dull, throat, ...mouths, chest, body]) n.disconnect()
        }
        this.pending.add(s)
        sources.push(s)
      }
    }
    this.choir = { gain, pan, dull, sources }
  }
  // Distance and walls between the singers and the ear.
  choirAt(far: number, side: number, indoors: boolean) {
    if (!this.choir) return
    const { gain, pan, dull } = this.choir,
      now = this.ctx.currentTime
    gain.gain.setTargetAtTime((0.55 * (indoors ? 0.22 : 1)) / (1 + (far / 6) ** 1.5), now, 0.12)
    pan.pan.setTargetAtTime(clamp(side, -1, 1) * Math.min(0.7, far / 5), now, 0.1)
    dull.frequency.setTargetAtTime(indoors ? 900 : 9000 / (1 + far / 18), now, 0.12)
  }
  // The wind runs out of the pipes.
  hush() {
    const { pipes } = this
    if (!pipes || pipes.end < this.ctx.currentTime) return
    pipes.end = 0
    pipes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25)
  }
  // Four strokes from the tower, heard through the boards of its floor.
  private bell?: AudioBuffer
  // From far away only the hum arrives.
  private toll(loud = 0.72, dark = 2600) {
    const c = this.ctx
    if (!this.bell) {
      const data = bronze(c.sampleRate)
      this.bell = c.createBuffer(1, data.length, c.sampleRate)
      this.bell.getChannelData(0).set(data)
    }
    for (let i = 0; i < 4; i++) {
      const source = c.createBufferSource(),
        gain = c.createGain(),
        floor = c.createBiquadFilter()
      source.buffer = this.bell
      floor.frequency.value = dark
      gain.gain.value = loud * (1 - 0.07 * i)
      source.connect(floor).connect(gain).connect(this.effects)
      source.onended = () => {
        this.pending.delete(source)
        gain.disconnect()
      }
      this.pending.add(source)
      source.start(c.currentTime + 0.35 + i * 1.9)
    }
  }
  handle(held: Held) {
    // A muted brush of cloth, then contact with the newly raised prop.
    this.play('puff', 0.062, 0.75 * variation(), 0, 0.11, 2400, 0.48)
    if (held === 'wood') this.play('logs', 0.157, 0.91 * variation(), 0.22, -0.07, 3700, 0.54)
    if (held === 'water') {
      this.play('clink', 0.074, 0.79 * variation(), 0.18, 0.23, 4200, 0.5)
      this.play('swirl', 0.128, 1.17 * variation(), 0.26, 0.18, 4100, 0.55)
    }
    if (held === 'coffee') this.play('cup', 0.112, 1.06 * variation(), 0.245, 0.23, 7200, 0.67)
  }

  // Short physical events with a known force: jumps, landings, water, wood.
  event(id: string, power = 1) {
    if (this.muted) return
    const play = (key: Recording, gain: number, delay = 0, pitch = 1, cutoff = 9000, part = 1, pan = 0) =>
      this.play(key, gain, pitch * variation(), delay, pan, cutoff, part)
    const force = clamp(power / 6, 0.2, 1)
    switch (id) {
      case 'jump':
        play('puff', 0.11, 0, 1.2, 4200, 0.4)
        break
      case 'land':
        play('puff', 0.3 * force, 0, 0.66, 2600, 0.7)
        break
      case 'splash':
        play('pour', 0.75 * force + 0.2, 0, 0.72, 9000)
        play('water', 0.8, 0.04, 0.66)
        play('swirl', 0.5, 0.16, 0.7, 2600)
        play('wet', 0.32, 0.5, 0.85)
        break
      case 'stroke':
        play('swirl', 0.2 * power, 0, 0.92, 3600, 0.7)
        play('water', 0.15 * power, 0.12, 1.12, 6200, 0.5)
        break
      case 'numb':
        play('pour', 0.4, 0, 0.8)
        play('puff', 0.2, 0.3, 0.7, 2400)
        break
      case 'bump':
        play('shut', 0.5 * force, 0, 0.72, 2100, 0.6)
        play('grate', 0.24 * force, 0.02, 0.8, 3600, 0.5)
        play('snow2', 0.4 * force, 0.05, 0.8)
        break
      case 'touchdown':
        play('snow1', 0.55 * clamp(power / 2.5, 0.3, 1), 0, 0.62, 5200)
        play('shut', 0.32 * clamp(power / 3, 0.2, 1), 0.01, 0.6, 1500, 0.7)
        play('puff', 0.3 * clamp(power / 3, 0.2, 1), 0.07, 0.7, 5200)
        break
      case 'tree-chop':
        play('chop', 0.62, 0, 0.94)
        play('puff', 0.1, 0.32, 0.9, 6200, 1, 0.2)
        break
      case 'tree-limb':
        play('chop', 0.42, 0, 1.24)
        play('snow2', 0.16, 0.05, 1.3)
        break
      case 'tree-split':
        play('chop', 0.56, 0, 1.02)
        play('split', 0.5, 0.03, 0.94)
        play('logs', 0.28, 0.24, 1)
        break
      case 'tree-crack':
        play('chop', 0.6, 0, 0.88)
        play('split', 0.46, 0.1, 0.62)
        play('creak', 0.42, 0.22, 0.55, 5200)
        play('creak', 0.34, 0.9, 0.46, 4200)
        play('air', 0.3, 1, 0.8, 3400)
        break
      case 'tree-thud':
        play('logs', 0.9 * force, 0, 0.5, 1700)
        play('snow1', 0.6 * force, 0.02, 0.55, 6200)
        play('puff', 0.55 * force, 0.06, 0.55, 4600)
        play('split', 0.24 * force, 0.03, 0.7, 5200)
    }
  }
  angling(key: import('./fishing.ts').FishingEvent) {
    switch (key) {
      case 'cast':
        this.play('puff', 0.145, 0.88, 0.14, 0.3, 7300)
        this.play('creak', 0.06, 1.8, 0.385, 0.23, 6800, 0.42)
        this.play('water', 0.235, 1.24, 1.3, 0.035, 6100, 0.52)
        break
      case 'bite':
        this.play('wet', 0.28, 1.21, 0, 0.09)
        this.play('water', 0.19, 1.39, 0.23, 0.08, 7100, 0.41)
        break
      case 'run':
        // The click of the drag as the fish takes line.
        for (let i = 0; i < 5; i++) this.play('latch', 0.07, 2.1, 0.02 + i * 0.075, 0.12, 7200, 0.22)
        this.play('water', 0.24, 1.2, 0.05, 0.05, 6800, 0.5)
        break
      case 'snap':
        this.play('split', 0.24, 1.9, 0, 0.1, 9000, 0.3)
        this.play('puff', 0.2, 1.4, 0.03, 0.1, 6800)
        this.play('water', 0.22, 1.1, 0.12)
        break
      case 'slip':
        this.play('wet', 0.24, 0.96, 0, 0.05)
        this.play('swirl', 0.2, 1.1, 0.1, 0.05, 5200, 0.6)
        break
      case 'catch':
        this.play('pour', 0.211, 1.39, 0.026, -0.23, 7900, 0.58)
        this.play('wet', 0.19, 0.92, 0.53, -0.19)
        break
      case 'miss':
        this.play('wet', 0.108, 1.14, 0.16, 0.05)
        break
      case 'release':
        this.play('swirl', 0.3, 1.26, 0, -0.128, 5700, 0.73)
        this.play('water', 0.37, 1.04, 0.078, -0.04)
    }
  }

  effect(key: Target, s: Evening, v: View, variant?: Variant) {
    const playing = new Set(this.pending)
    const pan = targets[key] ? side(v, targets[key]!) * 0.72 : 0
    const play = (cue: Cue, gain: number, delay = 0, rate = 1, cutoff = 15000, part = 1) =>
      this.play(cue, gain, rate * variation(), delay, pan, cutoff, part)
    switch (key) {
      case 'chop':
        play('chop', 0.645, 0.985)
        play('split', 0.52, 1.02, 0.92)
        play('logs', 0.3, 1.36, 0.95)
        // The next round comes down on the block, then the axe on top of it.
        if (s.rounds > 1) {
          play('logs', 0.24, 1.98, 0.8, 9000, 0.4)
          play('chop', 0.16, 2.28, 1.3)
        }
        break
      case 'ladle':
        play('wet', 0.26, grasp)
        play('pour', 0.47, 0.41 + grasp, 1.22)
        this.play('hiss', 0.354, 0.84 + grasp, 0.8, side(v, targets.kiuas!) * 0.75, 13800)
        play('hiss', 0.13, 0.82 + grasp, 0.67, 4500)
        break
      case 'vihta':
        play('creak', 0.07, 0.24, 1.19, 5100, 0.52)
        for (const delay of [1.09, 1.52, 1.95]) {
          play('puff', 0.166, delay, 1.39, 13600, 0.81)
          play('snow2', 0.073, delay + 0.096, 1.64, 12400, 0.59)
        }
        break
      case 'cabin':
      case 'sauna': {
        const open = s.door[key],
          timbre = key === 'sauna' ? 1.13 : 0.91
        play(open ? 'latch' : 'open', open ? 0.38 : 0.12, 0, timbre)
        play(key === 'sauna' ? 'creak' : 'hinge', 0.29, 0.046, timbre)
        if (!open) play('shut', 0.58, 0.276, timbre)
        break
      }
      case 'ladder':
        play('swirl', 0.45, 0, 0.86, 3700)
        play('pour', 0.74, 0.21, 0.77)
        play('water', 0.52, 0.62, 0.8)
        break
      case 'boat':
        play('logs', 0.26, 0, 0.78, 2300)
        play('creak', 0.31, 0.085, 0.74)
        play('water', 0.56, 0.12, 0.83)
        break
      case 'water':
        play('clink', 0.22)
        play('swirl', 0.31, 0.09, 0.96, 4700)
        play('water', 0.78, 0.64)
        break
      case 'sip':
        play('water', 0.24, 0.475, 1.28, 2100, 0.48)
        play('puff', 0.06, 0.83, 0.76, 3400)
        break
      case 'coffee':
        if (variant === 'boil') {
          play('clink', 0.204, 0.325)
          play('water', 0.56, 0.665, 0.91)
          play('swirl', 0.164, 0.95, 1.15, 4500, 0.52)
          break
        }
        if (variant === 'grind') {
          for (let i = 0; i < 5; i++) {
            const offset = 0.314 + i * 0.224
            play('snow1', 0.15, offset, 1.82, 9400, 0.49)
            play('creak', 0.058, offset + 0.067, 1.71, 4800, 0.38)
          }
          play('clink', 0.19, 1.56, 0.9)
          play('snow2', 0.14, 1.68, 1.56, 11600, 0.83)
          break
        }
        play('clink', 0.21)
        play('pour', 0.64, 0.648, 0.95, 7300)
        play('cup', 0.18, 1.938, 0.88)
        break
      case 'hearth':
      case 'kiuas':
      case 'pit':
        if (variant === 'ignite') {
          play('puff', 0.14, 0.397, 1.83, 14000)
          play('split', 0.1, 0.417, 2, 9500, 0.22)
          play('embers', 0.35, 1.18, 1.25, 6800, 0.045)
          break
        }
        if (key !== 'pit') play('grate', 0.32)
        play('logs', 0.63, 0.581, 0.84)
        play('puff', 0.21, 0.73, 0.69, 4600)
        break
      case 'candle':
      case 'lamp':
        if (s[key]) play('latch', 0.18, 0, 1.4, 9600, 0.5)
        play('puff', 0.14, 0.055, s[key] ? 1.09 : 0.71, 5200)
        break
      default:
        play('creak', 0.21, 0.02, 0.94)
    }
    // Only silence cues owned by this gesture when the player backs away.
    const cues = [...this.pending].filter((source) => !playing.has(source))
    return () => {
      for (const source of cues) if (this.pending.has(source)) source.stop()
    }
  }
  // Deadlines use the audio clock. Pausing the context also pauses calls
  // and gusts. Resuming after a long gap never emits missed events in bulk.
  ambience(
    hour: number,
    windSpeed: number,
    v: View,
    open = false,
    simmer = false,
    travel: TravelMode = 'foot',
  ) {
    this.refugeOpen = open
    const now = this.ctx.currentTime
    if (now - this.lastAir < 1 / 24) return
    this.lastAir = now
    const wind = clamp(windSpeed, 0, 4)
    const room = roomAt(v.x, v.z)
    const inWater = v.mode === 'dip' || v.mode === 'float'
    const drawn = v.mode === 'sleigh'
    if (drawn && v.speed > 0.3 && now >= this.nextBell && !this.muted) {
      // The collar rings with every other step, never twice the same.
      this.nextBell = now + 0.93 / Math.max(0.9, v.speed)
      this.hoof++
      const force = clamp(v.speed / 3.7, 0.3, 1)
      this.play('snow' + (1 + (this.hoof % 2)) as 'snow1', 0.085 * force, 1.25 * variation(), 0, 0.05, 1900, 0.35)
      for (let i = 0; i < 3; i++) this.play('clink', 0.026 * force * (0.5 + Math.random()), 2.7 + 0.32 * i + 0.1 * Math.random(), 0.02 + 0.05 * i + 0.03 * Math.random(), 0.08 * (i - 1), 12000, 0.9)
    }
    const glide = drawn ? clamp(v.speed / 5, 0, 1) : (travel === 'ski' || travel === 'kick') && v.mode === 'walk' ? clamp(v.speed / 6, 0, 1.3) : 0
    adjust(this.runners.level.gain, 0.171 * glide, now, 0.116)
    adjust(this.runners.eq.frequency, 1100 + 1900 * glide, now, 0.095)
    adjust(this.runners.pan.pan, 0.095 * Math.sin(v.stride ?? 0), now)
    if (this.muted) return
    if (!this.nextBird) this.nextBird = now + 7 + Math.random() * 13
    if (!this.nextForest) this.nextForest = now + 3 + Math.random() * 6
    if (simmer && now >= this.nextBubble) {
      this.nextBubble = now + 1.3 + Math.random() * 2.2
      const point = targets.hearth!
      const range = Math.hypot(v.x - point[0], v.z - point[2])
      if (range < 8) {
        const volume = (room === 'cabin' ? 0.146 : 0.022) / (1 + 0.23 * range ** 1.7)
        const pan = side(v, point) * 0.66
        this.play('swirl', volume, 1.6 * variation(), 0, pan, room ? 3200 : 1200, 0.38, {
          offset: 0.51 * Math.random(),
          onset: 0.1,
        })
        this.play('hiss', volume * 0.6, 0.93 * variation(), 0.14, pan, 6100, 0.54, {
          offset: 0.34 * Math.random(),
          onset: 0.26,
        })
      }
    }
    if (now < this.nextForest && now < this.nextBird) return
    const bearing = Math.cos(v.yaw + 2 * Math.PI * Math.random()) * 0.79
    const reach = room ? (room === 'refuge' && open ? 0.44 : 0.18) : inWater ? 0.57 : 1
    const ceiling = room && !(room === 'refuge' && open) ? 1260 : 8700
    const nature = { nature: true }
    if (now >= this.nextBird) {
      const night = hour < 8.5 || hour > 16.2
      this.nextBird = now + (night ? 24 : 16) + Math.random() * 31
      if (wind < 1.83) {
        const key = night ? 'owl' : 'finch'
        const gain = (night ? 0.052 : 0.024) * reach * (1 - wind * 0.31)
        const pitch = variation(0.085)
        this.play(key, gain, pitch, 0, bearing, ceiling, 1, nature)
        // A dim, distant return from the opposite bank.
        this.play(key, gain * 0.17, pitch, 0.196, -bearing * 0.81, Math.min(ceiling, 2910), 1, nature)
        if (!night && Math.random() < 0.53)
          this.play(key, gain * 0.67, pitch * 1.092, 1.12 + Math.random(), bearing * 0.6, ceiling, 1, nature)
      }
    }
    if (now >= this.nextForest) {
      this.nextForest = now + 5 + (13 * Math.random()) / (1 + 0.5 * wind)
      const pick = Math.random()
      if (room && pick < 0.55) {
        // Timber cooling in the rafters.
        this.play('creak', 0.076, 0.52 * variation(0.24), 0, bearing, 2950, 0.74, nature)
        this.play('plank3', 0.055, 0.61 * variation(), 0.49, bearing * 0.72, 1550, 0.74, nature)
      } else if (pick < 0.36 + wind * 0.14) {
        // A branch bends, followed a moment later by falling powder.
        this.play(
          'split',
          0.062 * reach,
          0.59 * variation(),
          0,
          bearing,
          Math.min(ceiling, 4300),
          0.53,
          nature,
        )
        this.play('snow1', 0.133 * reach, 0.64 * variation(), 0.35, bearing, ceiling, 0.91, {
          ...nature,
          onset: 0.18,
        })
        this.play('puff', 0.19 * reach, 0.43 * variation(), 0.64, bearing * 0.83, ceiling, 1, nature)
      } else {
        const nearLake = v.z - shore(v.x) < 7
        this.play(
          nearLake ? 'hinge' : 'creak',
          0.094 * reach,
          nearLake ? 0.34 : 0.71,
          0,
          bearing,
          1270,
          0.91,
          nature,
        )
        this.play(
          'split',
          0.058 * reach,
          0.57 * variation(0.27),
          0.43,
          bearing * 0.91,
          Math.min(ceiling, 3510),
          0.62,
          nature,
        )
      }
    }
  }
  update(v: View, s: Evening, time: number, windSpeed = gust(time)) {
    const c = this.ctx.currentTime
    if (c - this.lastMix < 1 / 45) return
    this.lastMix = c
    this.radio.update(s.radio, v, s.door.cabin)
    if (v.mode === 'ride' && v.sled) {
      if (!this.engine) {
        this.engine = motor(this.ctx, this.effects)
        this.play('latch', 0.29, 0.74)
        this.play('grate', 0.14, 0.68, 0.04)
      }
      this.engine.tick(v.sled)
      const track = (this.track ??= this.layer('air', 1.43, this.effects))
      track.eq.type = 'bandpass'
      const speed = clamp(Math.abs(v.sled.speed) / 12, 0, 1)
      adjust(track.eq.frequency, 1300 + speed * 2270, c)
      adjust(
        track.level.gain,
        Math.sqrt(speed) * (0.43 + 0.3 * Math.abs(v.sled.steer) + v.sled.brake * 0.39),
        c,
      )
      adjust(track.pan.pan, -v.sled.steer * 0.41, c)
    } else if (this.engine) this.stopEngine()
    const { x, z, yaw } = v
    const room = roomAt(x, z)
    const guest = room === 'guest' ? houseAt(x, z) : undefined
    const opening = guest ? visiting.open === guest.house.id : room === 'refuge' ? this.refugeOpen : room && room !== 'guest' && s.door[room]
    const [guestX, guestZ] = guest ? outward(guest.house, guest.door.u, guest.door.v) : [0, 0]
    const door: Point | undefined = guest ? [guestX, guest.house.y + 1.5, guestZ] : room === 'refuge' ? shelterDoor : room && room !== 'guest' ? targets[room] : undefined
    const doorway = door && opening ? 1 / (1 + 0.18 * Math.hypot(x - door[0], z - door[2]) ** 1.65) : 0
    const leak = room ? 0.129 + 0.58 * doorway : 1
    const water = v.mode === 'dip'
    const pan = door ? side(v, door) * 0.59 * doorway : 0
    const move = ({ level, eq, pan }: Channel, volume: number, cutoff: number, angle: number) => {
      adjust(level.gain, volume, c, 0.17)
      adjust(eq.frequency, cutoff, c, 0.14)
      adjust(pan.pan, angle, c, 0.05)
    }
    // Near the wall, more of the diffuse return arrives before absorption.
    const edge =
      room === 'sauna' || room === 'cabin'
        ? Math.min(homes[room].w / 2 - Math.abs(x - homes[room].x), homes[room].d / 2 - Math.abs(z - homes[room].z))
        : 2
    const reflection = (1 - 0.37 * doorway) * (1 + 0.26 * clamp(1 - edge, 0, 1))
    adjust(
      this.rooms.cabin.send.gain,
      room === 'cabin' ? 0.28 * reflection : guest?.style === 'church' ? 0 : room === 'guest' ? 0.25 * reflection : room === 'refuge' ? 0.226 * reflection : 0,
      c,
    )
    adjust(this.rooms.church.send.gain, guest?.style === 'church' ? 0.21 : 0, c)
    adjust(this.rooms.sauna.send.gain, room === 'sauna' ? 0.235 * reflection : 0, c)
    const speed = clamp(windSpeed, 0, 4)
    const open = exposure(x, z)
    // Driving snow and rushing air cover the echo.
    adjust(this.echo.send.gain, room || water ? 0.02 : 0.24 / (1 + 0.8 * speed ** 2), c)
    const wind = 0.37 + 0.61 * Math.sqrt(speed)
    const angle = Math.cos(yaw + 0.22 * Math.sin(time * 0.27))
    this.drift += (speed - this.drift) * 0.043
    const gusting = clamp(speed - this.drift, 0, 1)
    move(
      this.breeze,
      0.48 * wind * leak * (room ? 1 : open),
      room ? 720 + 3400 * doorway : water ? 1650 : 8200 + 650 * speed,
      pan + 0.13 * angle,
    )
    move(
      this.canopy,
      (0.09 + 0.34 * speed + 0.6 * gusting) * (room ? 1.5 : open) * leak * (water ? 0.13 : 1),
      room ? 390 + 90 * speed + 1100 * doorway : 430 + 210 * speed + 420 * gusting,
      pan - angle * 0.28,
    )
    const howl = clamp((speed - 1.1) / 1.6, 0, 1)
    move(
      this.flue,
      room === 'cabin' || room === 'refuge' || room === 'guest' ? 1.9 * howl * (0.45 + 0.55 * Math.min(1, gusting * 2.4)) : 0,
      212 + 34 * speed + 58 * gusting,
      0,
    )
    move(
      this.waves,
      ((water ? 0.46 : 0.219) * leak) / (1 + 0.13 * Math.max(0, z - shore(x))),
      water ? 1100 : room ? 550 + 2450 * doorway : 9400,
      room ? pan : Math.sin(yaw) * 0.31,
    )
    for (const key of ['pit', 'hearth', 'kiuas'] as const) {
      const point = targets[key]!,
        dist = Math.hypot(x - point[0], z - point[2])
      const path = propagation(x, z, point, s.door)
      const clarity = path.amplitude * (room === 'refuge' ? leak : 1)
      const direct = side(v, point)
      const indirect = path.portal ? side(v, targets[path.portal]!) : direct
      const gain = (Math.min(1, s.fuel[key] / 10) * clarity) / (1 + 0.14 * dist ** 1.64)
      move(
        this.fires[key],
        gain * (key === 'pit' ? 1.54 : 1.21),
        clamp(path.cutoff / (1 + 0.16 * dist), 480, 16000),
        (direct + (indirect - direct) * path.blend) * 0.79,
      )
    }
    // Every parlour of the village has a fire in its oven.
    const mouth = guest?.pieces.find((p) => p.kind === 'oven' || p.kind === 'kiuas')
    if (guest && mouth) {
      const [a, b] = outward(guest.house, mouth.u, mouth.v)
      const far = Math.hypot(x - a, z - b)
      move(this.oven, 0.95 / (1 + 0.14 * far ** 1.64), 9000 / (1 + 0.16 * far), side(v, [a, 0, b]) * 0.79)
    } else move(this.oven, 0, 900, 0)
    const phase = Math.floor((time * 3.7 - 0.81) / (Math.PI * 2))
    if (v.mode === 'float' && v.speed > 0.24 && this.stroke !== phase) {
      for (const sign of [-1, 1])
        this.play(
          sign === 1 ? 'water' : 'pour',
          v.speed * 0.55,
          0.92 * variation(),
          0.04 + 0.03 * sign,
          sign * 0.61,
        )
      this.play('hinge', v.speed * 0.16, 0.86, 0.095, 0.16, 3600)
    }
    this.stroke = phase
  }
}
