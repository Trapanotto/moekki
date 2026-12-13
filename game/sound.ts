import { Radio } from './radio.ts'
import { inHome, shore, targets, clamp, type Point } from './grounds.ts'
import type { Evening, Target, Door, Held, Variant } from './evening.ts'
import type { View } from './world/scene.ts'
import { gust } from './weather.ts'
import { recordings } from './recordings.ts'

type Cue = keyof typeof recordings
type Channel = { level: GainNode; eq: BiquadFilterNode; pan: StereoPannerNode }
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
export class Soundscape {
  ctx = new AudioContext({ latencyHint: 'interactive' })
  main = this.ctx.createGain()
  private bus = this.ctx.createGain()
  private effects=this.ctx.createGain()
  private surroundings=this.ctx.createGain()
  private music=this.ctx.createGain()
  private radio = new Radio(this.ctx, this.music)
  private rooms = {
    cabin: room(this.ctx, 0.66, [0.013, 0.024, 0.031, 0.052]),
    sauna: room(this.ctx, 0.42, [0.006, 0.009, 0.018, 0.023]),
  }
  private bank: AudioBuffer
  private breeze: Channel
  private waves: Channel
  private fires: Record<'pit' | 'kiuas' | 'hearth', Channel>
  private lastMix = -1
  private stroke = -1
  private heel = 0
  private plank = 0
  private pending = new Set<AudioBufferSourceNode>()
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
    for(const channel of [this.effects,this.surroundings,this.music])channel.connect(this.bus)
    this.bus.connect(limiter).connect(this.main)
    for (const { send, reverb } of Object.values(this.rooms)) {
      this.bus.connect(send)
      reverb.connect(limiter)
    }
    this.breeze = this.layer('air', 0.93)
    this.waves = this.layer('waves', 0.83)
    this.fires = {
      pit: this.layer('embers', 1.01),
      hearth: this.layer('embers', 0.81),
      kiuas: this.layer('embers', 1.16),
    }
  }
  private layer(key: Cue, rate: number) {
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
    source.connect(eq).connect(level).connect(pan).connect(this.surroundings)
    source.start(0, start + Math.random() * duration)
    return { level, eq, pan }
  }
  mix(nature:number,effects:number,music:number){
    const t=this.ctx.currentTime
    adjust(this.surroundings.gain,nature,t,.027)
    adjust(this.effects.gain,effects,t,.027)
    adjust(this.music.gain,music,t,.027)
  }
  volume(gain: number) {
    adjust(this.main.gain, gain, this.ctx.currentTime, 0.031)
  }
  reset() {
    for (const s of this.pending) s.stop()
    this.pending.clear()
    this.radio.reset()
    this.stroke = -1
    this.lastMix = -1
  }
  private play(key: Cue, gain: number, rate = 1, delay = 0, side = 0, cutoff = 17000, part = 1) {
    const c = this.ctx,
      when = c.currentTime + delay
    const [start, length] = recordings[key],
      end = when + (length * part) / rate
    const source = c.createBufferSource(),
      pan = c.createStereoPanner(),
      eq = c.createBiquadFilter(),
      env = c.createGain()
    source.buffer = this.bank
    source.playbackRate.value = rate
    pan.pan.value = side
    eq.frequency.value = cutoff
    eq.Q.value = -3
    env.gain.setValueAtTime(0, when)
    env.gain.linearRampToValueAtTime(gain, when + 0.003)
    env.gain.setValueAtTime(gain, end - Math.min(0.08, (end - when) * 0.24))
    env.gain.linearRampToValueAtTime(0, end)
    source.connect(eq).connect(env).connect(pan).connect(this.effects)
    this.pending.add(source)
    source.onended = () => {
      this.pending.delete(source)
      pan.disconnect()
    }
    source.start(when, start)
    source.stop(end)
  }
  step(wood: boolean, effort: number, left: boolean) {
    const weight = (0.42 + effort * 0.64) * variation(0.115)
    const pan = left ? -0.115 : 0.115
    const rate = (0.84 + 0.135 * effort) * variation(0.09)
    this.heel = (this.heel + 1 + Math.floor(Math.random() * 5)) % 6
    this.play(
      `heel${this.heel}` as Cue,
      weight * (wood ? 0.44 : 0.18),
      rate * 0.94,
      0,
      pan,
      wood ? 4600 : 240,
    )
    if (wood) {
      this.plank = (this.plank + 1 + Math.floor(Math.random() * 3)) % 4
      this.play(`plank${this.plank + 1}` as Cue, weight * 0.26, rate, 0.025, pan, 7200)
      if (Math.random() < 0.12) this.play('creak', 0.094, rate * 0.84, 0.064, pan * 3, 3200)
    } else {
      const soft = Math.random() < 0.5
      this.play(
        soft ? 'snow1' : 'snow2',
        weight * (soft ? 0.356 : 0.254),
        rate,
        0.006,
        pan,
        7450,
        soft ? 0.61 : 0.72,
      )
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
        play('chop', 0.645, 0.478)
        play('split', 0.52, 0.515, 0.92)
        play('logs', 0.3, 0.748, 0.95)
        break
      case 'ladle':
        play('wet', 0.26)
        play('pour', 0.47, 0.41, 1.22)
        this.play('hiss', 0.354, 0.84, 0.8, side(v, targets.kiuas!) * 0.75, 13800)
        play('hiss', 0.13, 0.82, 0.67, 4500)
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
    const cues = [...this.pending].filter(source => !playing.has(source))
    return () => {
      for (const source of cues) if (this.pending.has(source)) source.stop()
    }
  }
  update(v: View, s: Evening, time: number, windSpeed = gust(time)) {
    const c = this.ctx.currentTime
    if (c - this.lastMix < 1 / 45) return
    this.lastMix = c
    this.radio.update(s.radio, v, s.door.cabin)
    const { x, z, yaw } = v
    const room: Door | undefined = inHome(x, z, 'sauna')
      ? 'sauna'
      : inHome(x, z, 'cabin')
        ? 'cabin'
        : undefined
    const opening = room && s.door[room]
    const leak = room ? (opening ? 0.48 : 0.135) : 1
    const water = v.mode === 'dip'
    const pan = room && opening ? side(v, targets[room]!) * 0.46 : 0
    const move = ({ level, eq, pan }: Channel, volume: number, cutoff: number, angle: number) => {
      adjust(level.gain, volume, c, 0.17)
      adjust(eq.frequency, cutoff, c, 0.14)
      adjust(pan.pan, angle, c, 0.05)
    }
    adjust(this.rooms.cabin.send.gain, room === 'cabin' ? 0.28 : 0, c)
    adjust(this.rooms.sauna.send.gain, room === 'sauna' ? 0.235 : 0, c)
    const wind = 0.37 + 0.61 * Math.sqrt(windSpeed)
    move(this.breeze, 0.437 * wind * leak, room ? (opening ? 3200 : 720) : 10800, pan + 0.09 * Math.cos(yaw))
    move(
      this.waves,
      ((water ? 0.46 : 0.219) * leak) / (1 + 0.13 * Math.max(0, z - shore(x))),
      water ? 1100 : room ? (opening ? 2400 : 550) : 9400,
      room ? pan : Math.sin(yaw) * 0.31,
    )
    for (const key of ['pit', 'hearth', 'kiuas'] as const) {
      const point = targets[key]!,
        dist = Math.hypot(x - point[0], z - point[2])
      const building = key === 'pit' ? undefined : key === 'hearth' ? 'cabin' : 'sauna'
      const same = room === building
      const clarity = same ? 1 : leak * (building ? (s.door[building] ? 0.45 : 0.11) : 1)
      const gain = (Math.min(1, s.fuel[key] / 10) * clarity) / (1 + 0.14 * dist ** 1.64)
      move(
        this.fires[key],
        gain * (key === 'pit' ? 1.54 : 1.21),
        clamp((16000 * clarity) / (1 + 0.16 * dist), 540, 16000),
        side(v, point) * 0.79,
      )
    }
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
