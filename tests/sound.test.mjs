import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundscape } from '../game/sound.ts'
import { forestCabin } from '../game/region.ts'
import { arrive } from '../game/evening.ts'
import { recordings } from '../game/recordings.ts'

// Instrument only the graph and its automation. Audible playback is exercised
// separately in the browser by tests/play.mjs with a real AudioContext.
class Parameter {
  value = 0
  setValueAtTime(value, time) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time))
    this.value = value
  }
  setTargetAtTime(value, time, ramp) {
    assert.ok(Number.isFinite(ramp) && ramp > 0)
    this.setValueAtTime(value, time)
  }
  linearRampToValueAtTime(value, time) {
    this.setValueAtTime(value, time)
  }
}
class Node {
  constructor(...keys) {
    for (const key of keys) this[key] = new Parameter()
  }
  connect(next) {
    this.next = next
    return next
  }
  disconnect() {
    this.next = undefined
  }
  start(time, offset) {
    this.at = time
    this.offset = offset
  }
  stop(time = 0) {
    this.end = time
  }
}
class Audio {
  currentTime = 0
  sampleRate = 44100
  sources = []
  destination = new Node()
  createBuffer(channels, n, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(n))
    return { duration: n / rate, getChannelData: (i) => data[i] }
  }
  createBufferSource() {
    const source = new Node('playbackRate')
    this.sources.push(source)
    return source
  }
  createDynamicsCompressor() {
    return new Node('attack', 'threshold', 'knee', 'ratio', 'release')
  }
  createConvolver() {
    return new Node()
  }
  createGain() {
    return new Node('gain')
  }
  createBiquadFilter() {
    return new Node('Q', 'frequency')
  }
  createStereoPanner() {
    return new Node('pan')
  }
}
function setup() {
  const prior = globalThis.AudioContext
  globalThis.AudioContext = Audio
  try {
    const bank = { duration: 120 }
    const sound = new Soundscape(bank)
    const view = { x: 0, z: 20, yaw: 0, mode: 'walk', speed: 3 }
    sound.volume(0.65)
    return { sound, ctx: sound.ctx, view, bank, state: arrive() }
  } finally {
    if (prior) globalThis.AudioContext = prior
    else delete globalThis.AudioContext
  }
}

test('door openings, the sauna and Kaarna alter wind and reflections without leaking between channels', () => {
  const { sound, ctx, state, view } = setup()
  sound.mix(0.35, 0.71, 0.08)
  assert.deepEqual(
    [sound.surroundings, sound.effects, sound.music].map((b) => b.gain.value),
    [0.35, 0.71, 0.08],
  )
  function wind(x, z, open) {
    Object.assign(view, { x, z })
    ctx.currentTime += 0.1
    sound.ambience(21, 0.7, view, open)
    sound.update(view, state, 0, 0.7)
    return sound.breeze.level.gain.value
  }
  const outside = wind(0, 22)
  const closed = wind(4, 2.5)
  assert.ok(sound.rooms.cabin.send.gain.value > 0)
  state.door.cabin = true
  const open = wind(4, 2.5)
  assert.ok(closed < open && open < outside)
  wind(-12.8, -2.4)
  assert.ok(sound.rooms.sauna.send.gain.value > 0)
  assert.equal(sound.rooms.cabin.send.gain.value, 0)
  const { x, z } = forestCabin
  assert.ok(wind(x, z, true) > wind(x, z, false))
  assert.ok(sound.rooms.cabin.send.gain.value > 0)
  assert.equal(sound.rooms.sauna.send.gain.value, 0)
  ctx.currentTime++
  sound.update(view, state, 1, -0.02)
})

test('footfalls, ski pushes, simmering and material cues fit inside their source clips', () => {
  const { sound, ctx, view, bank } = setup()
  const clips = () => ctx.sources.filter((s) => !s.loop)
  for (const mode of ['foot', 'shoe', 'ski']) {
    const n = clips().length
    sound.step(false, 0.82, true, mode, 2, 12, 0.45)
    assert.ok(clips().length >= n + 3)
    if (mode === 'ski')
      assert.ok(clips().some((s) => s.offset >= recordings.hiss[0] && s.offset < recordings.puff[0]))
  }
  sound.step(true, 1, false, 'foot', -8.2, -10)
  const cues = [
    'sleep',
    'wake',
    'refuge',
    'drawer',
    'cupboard',
    'door',
    'shovel',
    'cook',
    'eat',
    'ski',
    'shoe',
    'foot',
    'water-placed',
    'coffee-placed',
    'wood-placed',
    'lamp-placed',
    'pickup',
    'drop',
  ]
  for (const id of cues) {
    const n = clips().length
    sound.detail(id, false)
    assert.ok(clips().length > n, id)
  }
  sound.ambience(12, 0.45, view, false, false, 'ski')
  assert.ok(sound.runners.level.gain.value > 0)
  assert.equal(sound.runners.pan.next, sound.effects)
  ctx.currentTime = 0.11
  Object.assign(view, { x: 2, z: -1.6 })
  const volume = clips().length
  sound.ambience(12, 0.45, view, false, true, 'foot')
  assert.equal(sound.runners.level.gain.value, 0)
  assert.ok(clips().length > volume)
  for (const s of clips()) {
    assert.equal(s.buffer, bank)
    assert.equal(s.next.next.next.next, sound.effects)
    const end = s.offset + (s.end - s.at) * s.playbackRate.value
    assert.ok(s.end > s.at)
    assert.ok(
      Object.values(recordings).some(
        ([start, duration]) => s.offset >= start && end <= start + duration + 1e-8,
      ),
    )
  }
})

test('ambient calls follow the audio clock, differ by daylight and stop for storm, mute and reset', () => {
  const { sound, ctx, view, bank } = setup()
  const calls = () => ctx.sources.filter((s) => s.buffer !== bank)
  sound.ambience(1, 0.35, view)
  ctx.currentTime = 50
  sound.ambience(1, 0.35, view)
  assert.equal(calls().length, 2)
  const owl = calls()[0].buffer
  assert.equal(calls()[1].buffer, owl)
  sound.ambience(1, 0.35, view)
  assert.equal(calls().length, 2)
  ctx.currentTime += 70
  sound.ambience(12, 3, view)
  assert.equal(calls().length, 2)
  ctx.currentTime += 70
  sound.ambience(12, 0.35, view)
  const finch = calls().at(-1).buffer
  assert.notEqual(finch, owl)
  for (const source of ctx.sources)
    assert.equal(
      source.next.next.next.next,
      source.next.next.next === sound.runners.pan ? sound.effects : sound.surroundings,
    )
  for (const clip of [owl, finch]) {
    const samples = clip.getChannelData(0)
    assert.ok(samples.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
    assert.ok(samples.some((v) => Math.abs(v) > 0.35))
  }
  const n = ctx.sources.length
  sound.volume(0)
  ctx.currentTime += 120
  sound.ambience(12, 0.35, view)
  sound.step(false, 1, true)
  sound.detail('drawer')
  assert.equal(ctx.sources.length, n)
  sound.reset()
  assert.equal(sound.pending.size, 0)
  assert.ok(ctx.sources.every((s) => s.loop || s.end === 0))
  ctx.currentTime++
  sound.volume(0.8)
  sound.ambience(12, 0.35, view)
  assert.equal(ctx.sources.length, n)
})
