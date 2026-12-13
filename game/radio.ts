import type { View } from './world/scene.ts'
import { homes, inHome, targets } from './grounds.ts'

// Each bar starts with the three strings of the accompaniment. The remaining
// pitches are the tune in eighth notes, with zeroes for space to let it ring.
// "Huurre" – a rocking 6/8 in D, with the natural seventh in the middle strain.
const huurre = [
  [50, 57, 62, 69, 0, 66, 64, 0, 62],
  [43, 50, 59, 64, 0, 0, 62, 0, 59],
  [50, 57, 62, 57, 0, 62, 66, 69, 0],
  [45, 52, 57, 64, 0, 0, 0, 0, 66],
  [47, 54, 62, 69, 0, 66, 71, 0, 69],
  [43, 50, 59, 67, 0, 64, 62, 0, 59],
  [45, 52, 57, 62, 64, 0, 69, 0, 64],
  [50, 57, 66, 62, 0, 0, 0, 0, 0],
  [48, 55, 64, 67, 0, 69, 72, 0, 74],
  [43, 50, 59, 71, 0, 67, 0, 0, 62],
  [50, 57, 62, 66, 0, 69, 74, 0, 76],
  [50, 57, 66, 74, 0, 0, 69, 0, 0],
  [48, 55, 60, 72, 0, 67, 64, 0, 67],
  [43, 50, 59, 71, 0, 69, 67, 0, 62],
  [45, 52, 57, 64, 0, 62, 64, 66, 67],
  [45, 52, 57, 69, 0, 0, 0, 0, 0],
]

// "Iltahämärä" – a slow piano waltz in E flat. The left hand walks down
// against the rising phrase, then holds the B flat through the turnaround.
const ilta = [
  [39, 55, 62, 67, 0, 70, 0, 0, 72],
  [38, 53, 58, 65, 0, 0, 0, 62, 0],
  [36, 55, 63, 0, 0, 67, 70, 72, 0],
  [34, 55, 63, 74, 0, 70, 0, 0, 0],
  [32, 55, 60, 75, 0, 0, 74, 72, 0],
  [31, 51, 58, 70, 0, 67, 0, 0, 63],
  [34, 53, 60, 65, 0, 0, 0, 67, 65],
  [39, 55, 58, 63, 0, 0, 0, 0, 0],
  [41, 56, 63, 60, 0, 0, 63, 65, 0],
  [43, 55, 62, 70, 0, 0, 0, 0, 67],
  [44, 55, 60, 72, 0, 70, 0, 68, 0],
  [36, 55, 63, 67, 0, 0, 0, 0, 0],
  [41, 56, 60, 0, 0, 65, 67, 68, 0],
  [39, 55, 58, 70, 0, 75, 0, 0, 74],
  [34, 53, 60, 72, 0, 0, 70, 65, 0],
  [34, 53, 62, 0, 0, 0, 0, 0, 0],
]
type Note = { at: number; pitch: number; velocity: number }
function arrange(strings: boolean) {
  const notes: Note[] = []
  let time = 0
  const music = strings ? huurre : ilta
  for (let bar = 0; bar < 24; bar++) {
    const reprise = bar >= 16
    const [bass, fifth, top, ...line] = music[bar % 16]
    const cadence = bar % 8 === 7
    const eighth = (strings ? 0.341 : 0.508) * (cadence ? 1.12 : 1 + 0.027 * Math.cos(bar * 1.82))
    const swell = (reprise ? 0.85 : 1) * (0.92 + 0.12 * Math.sin(bar * 1.01))
    const play = (beat: number, pitch: number, velocity: number) =>
      notes.push({ at: time + eighth * beat, pitch, velocity: velocity * swell })
    play(0, bass, strings ? 0.65 : 0.81)
    if (strings) {
      play(reprise ? 0.095 : 1.01, fifth, 0.42)
      play(reprise ? 0.197 : 3.07, top, 0.51)
      if (!cadence) play(bar % 2 ? 4.06 : 4.95, fifth, 0.29)
    } else {
      play(2.03, fifth, 0.44)
      play(2.09, top, 0.42)
      if (!cadence) play(4.01, reprise ? fifth : top, 0.33)
    }
    for (const [i, pitch] of line.entries()) {
      if (pitch) play(i + 0.045 + 0.03 * Math.sin(bar * 3 + i), pitch, i ? 0.85 : 1)
    }
    if (reprise && !cadence && !line[4]) play(4.53, top + 12, 0.39)
    time += eighth * 6
  }
  return { notes: notes.sort((a, b) => a.at - b.at), duration: time }
}

// Render a handful of sampled strings on demand. A damped oscillator per
// partial keeps the bright attack short while the fundamental sustains.
const rate = 24000
function stringSound(ctx: AudioContext, pitch: number, pluck: boolean) {
  const sound = ctx.createBuffer(1, rate * (pluck ? 3 : 5), rate)
  const data = sound.getChannelData(0)
  const base = 440 * 2 ** ((pitch - 69) / 12)
  for (let n = 1; n <= 16; n++) {
    const frequency = base * n * Math.sqrt(1 + (pluck ? 0.000045 : 0.00018) * (n * n - 1))
    if (frequency > 8100) break
    const amplitude = pluck
      ? (0.68 * Math.sin(n * 0.86)) / n ** 1.45
      : (1.28 * Math.sin(n * 0.37)) / n ** (pitch < 48 ? 1.32 : 1.76)
    const loss = (pluck ? 1.74 + n * 0.55 : 0.63 + n * 0.37) + frequency * 0.0007
    const r = Math.exp(-loss / rate)
    // Slightly mistuned unison strings beat against one another on the piano.
    for (const detune of pluck ? [1] : [0.9991, 1.0009]) {
      const step = (Math.PI * 2 * frequency * detune) / rate
      const a = 2 * r * Math.cos(step),
        b = r * r
      let prev = 0,
        sample = amplitude * Math.sin(step) * (pluck ? 1 : 0.5)
      const end = Math.min(data.length, (rate * Math.log(Math.abs(amplitude) * 100000)) / loss)
      for (let i = 0; i < end; i++) {
        data[i] += sample
        const next = a * sample - b * prev
        prev = sample
        sample = next
      }
    }
  }
  let felt = 0
  for (let i = 0; i < data.length; i++) {
    if (i < 960) {
      felt += (Math.random() - 0.5 - felt) * (pluck ? 0.52 : 0.12)
      data[i] += felt * (pluck ? 0.11 : 0.25) * (1 - i / 960) ** 3
    }
    // Bake in the studio's early reflections once per sample. The live
    // cabin response is applied later, after the speaker and listener mix.
    if (i >= 2887) data[i] += 0.12 * data[i - 2887]
    if (i >= 1789) data[i] -= 0.16 * data[i - 1789]
    if (i >= 967) data[i] += 0.19 * data[i - 967]
    const fade = Math.min(1, i / (pluck ? 43 : 311), (data.length - i) / 2000)
    data[i] *= fade
  }
  return sound
}

// The switch's spring snaps twice, followed by a short sweep through static.
function tuning(ctx: AudioContext, on: boolean) {
  const buffer = ctx.createBuffer(1, rate * (on ? 0.3 : 0.06), rate)
  const data = buffer.getChannelData(0)
  let phase = 0,
    noise = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      white = Math.random() * 2 - 1
    noise += (white - noise) * 0.21
    const click = Math.exp(-270 * t) + 0.6 * Math.exp(-285 * Math.abs(t - 0.022))
    data[i] = click * (0.31 * white + 0.43 * Math.sin(t * 3380))
    if (on) {
      phase += (2 * Math.PI * (1620 - 4220 * t)) / rate
      data[i] += Math.sin((Math.PI * t) / 0.3) ** 2 * (0.21 * noise + 0.028 * Math.sin(phase))
    }
  }
  return buffer
}

export class Radio {
  private ctx: AudioContext
  private level: GainNode
  private filter: BiquadFilterNode
  private pan: StereoPannerNode
  private samples = new Map<number, AudioBuffer>()
  private active = new Map<AudioBufferSourceNode, GainNode>()
  private station = 0
  private next = 0
  private start = 0
  private score?: ReturnType<typeof arrange>

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx
    this.level = ctx.createGain()
    this.level.gain.value = 0
    this.filter = ctx.createBiquadFilter()
    this.filter.Q.value = -3
    this.pan = ctx.createStereoPanner()
    this.filter.connect(this.level).connect(this.pan).connect(output)
  }

  private play(buffer: AudioBuffer, at: number, velocity: number, rate = 1) {
    const source = this.ctx.createBufferSource(),
      voice = this.ctx.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    voice.gain.value = velocity
    source.connect(voice).connect(this.filter)
    this.active.set(source, voice)
    source.onended = () => {
      voice.disconnect()
      this.active.delete(source)
    }
    source.start(at)
  }

  private silence(at: number) {
    for (const [source, voice] of this.active) {
      voice.gain.setTargetAtTime(0, at, 0.014)
      source.stop(at + 0.09)
    }
  }

  reset() {
    this.silence(this.ctx.currentTime)
    this.station = 0
    this.score = undefined
  }

  update(station: number, v: View, open: boolean) {
    if (!station && !this.station) return
    const now = this.ctx.currentTime
    if (this.station !== station) {
      const turn = now + 0.24
      this.silence(turn)
      this.station = station
      this.play(tuning(this.ctx, !!station), turn, 0.55)
      this.score = station ? arrange(station === 1) : undefined
      this.start = turn + 0.235
      this.next = 0
    }
    const [x, , z] = targets.radio!
    const distance = Math.hypot(x - v.x, z - v.z)
    const inside = inHome(v.x, v.z, 'cabin')
    const throughDoor = open && !inside && v.z >= homes.cabin.d / 2
    const [a, , b] = throughDoor ? targets.cabin! : targets.radio!
    const side =
      ((a - v.x) * Math.cos(v.yaw) - (b - v.z) * Math.sin(v.yaw)) / (0.53 + Math.hypot(a - v.x, b - v.z))
    const leak = inside ? 1 : throughDoor ? 0.48 : 0.067
    const volume = (0.19 * leak) / (1 + 0.16 * distance ** 1.64)
    this.level.gain.setTargetAtTime(volume, now, 0.12)
    this.filter.frequency.setTargetAtTime(inside ? 5900 : throughDoor ? 2270 : 455, now, 0.13)
    this.pan.pan.setTargetAtTime(side * 0.73, now, 0.055)
    if (!this.score) return
    // Schedule by the audio clock, independent of frame rate. A suspended tab
    // can skip ahead without emitting a burst of overdue notes.
    const { notes, duration } = this.score
    if (now - this.start >= duration) {
      this.start += duration * Math.floor((now - this.start) / duration)
      this.next = 0
    }
    while (this.start + notes[this.next].at < now + 0.48) {
      const { at, pitch, velocity } = notes[this.next++]
      if (this.start + at >= now - 0.03 && volume > 0.001) {
        const root = Math.round(pitch / 6) * 6
        const key = station * 100 + root
        if (!this.samples.has(key)) this.samples.set(key, stringSound(this.ctx, root, station === 1))
        this.play(this.samples.get(key)!, this.start + at, velocity, 2 ** ((pitch - root) / 12))
      }
      if (this.next === notes.length) {
        this.next = 0
        this.start += duration
      }
    }
  }
}
