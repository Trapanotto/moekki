import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrive, tick, restore, encode } from '../game/evening.ts'
import { Grounds, targets } from '../game/grounds.ts'
import { durations, contact } from '../game/gesture.ts'
import { Player } from '../game/player.ts'
import { Weather } from '../game/weather.ts'

const dt = 1 / 60
function face(id, x, y, z) {
  const effects = [],
    notices = []
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    (key) => effects.push(key),
    undefined,
    (message) => notices.push(message),
  )
  const [a, b, c] = targets[id]
  Object.assign(p.view, {
    x,
    y,
    z,
    yaw: Math.atan2(x - a, z - c),
    pitch: Math.atan2(b - y, Math.hypot(x - a, z - c)),
  })
  p.stop()
  assert.equal(p.focus(), id)
  return { p, effects, notices }
}
function advance(p) {
  tick(p.s, dt)
  p.update(dt, false)
}

test('a rejected pour stays silent and the sip hint only appears when drinking is possible', () => {
  const { p, effects, notices } = face('coffee', -2.7, 1.94, 3.1)
  p.s.kettle = 'coffee'
  p.interact()
  assert.equal(p.gesture(), undefined)
  assert.deepEqual(effects, [])
  for (let i = 0; i < 20; i++) advance(p)
  p.s.brew = 14
  p.interact()
  assert.deepEqual(p.gesture(), { id: 'coffee', progress: 0, committed: false })
  assert.equal(p.s.coffee, 0)
  for (let i = 1; i * dt < durations.coffee; i++) {
    advance(p)
    p.interact('sip')
    assert.equal(p.gesture().id, 'coffee')
    assert.equal(p.s.coffee, i * dt + 1e-9 >= contact(p.gesture()) ? 3 : 0)
    assert.equal(notices.filter(Boolean).length, 0)
    assert.ok(Math.abs(p.gesture(0.5).progress - ((i - 0.5) * dt) / durations.coffee) < 1e-7)
  }
  advance(p)
  assert.equal(p.gesture(), undefined)
  assert.equal(p.s.coffee, 3)
  assert.match(notices.at(-1), /F zum Trinken/)
  p.interact()
  assert.deepEqual(effects, ['coffee', 'sip'])
  assert.equal(p.gesture().id, 'sip')
  assert.equal(p.s.coffee, 3)
  for (let i = 0; i < 41; i++) advance(p)
  assert.equal(p.s.coffee, 2)
})

test('water and steam only change on contact with the stones', () => {
  const { p, effects } = face('ladle', -2.4, 2.09, -5.89)
  p.s.water = 3
  p.s.heat = 79
  p.interact()
  for (let i = 0; i < 63; i++) advance(p)
  assert.deepEqual(effects, ['ladle'])
  assert.equal(p.s.water, 3)
  assert.equal(p.s.steam, 0)
  for (let i = 0; i < 3; i++) advance(p)
  assert.equal(p.s.water, 2)
  assert.equal(p.s.steam, 9)
  for (let i = 0; i < 70; i++) advance(p)
  p.interact()
  assert.equal(p.gesture(), undefined)
  assert.equal(p.s.water, 2)
  assert.ok(p.s.steam > 6)
})

test('boat entry, turning, rowing and the return to the pier use interpolated poses', () => {
  const { p } = face('boat', -8.2, 2.01, -11.92)
  const here = p.renderView(1)
  p.interact()
  assert.equal(p.view.mode, 'float')
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) assert.ok(Math.abs(here[k] - p.renderView(1)[k]) < 1e-7)
  const ready = () => {
    for (let i = 0; i < 60; i++) advance(p)
  }
  ready()
  p.keys.add('KeyW')
  p.keys.add('KeyA')
  for (let i = 0; i < 18; i++) {
    const prior = p.renderView(1)
    advance(p)
    const a = p.renderView(0),
      b = p.renderView(0.5),
      c = p.renderView(1)
    for (const k of ['x', 'y', 'z', 'yaw']) assert.ok(Math.abs(prior[k] - a[k]) < 1e-7)
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(b.boat[j] - (a.boat[j] + c.boat[j]) * 0.5) < 1e-7)
  }
  const prior = p.renderView(1)
  p.interact()
  assert.equal(p.view.mode, 'walk')
  for (const k of ['x', 'y', 'z', 'yaw']) assert.ok(Math.abs(prior[k] - p.renderView(1)[k]) < 1e-7)
  ready()
  assert.equal(p.view.x, here.x)
  assert.equal(p.view.z, here.z)
})

test('weather changes continuously, air travel is monotonic and snow depth pauses with precipitation', () => {
  const sky = new Weather()
  sky.advance(0, dt, 'clear', 1)
  assert.equal(sky.density, 0)
  for (let i = 1; i <= 480; i++) {
    const { travel, depth, cover } = sky
    sky.advance(i * dt, dt, 'squall', 1)
    assert.ok(sky.cover > cover && sky.cover - cover < 0.012)
    assert.ok(sky.travel > travel && sky.travel - travel < 0.068)
    assert.ok(sky.depth > depth)
  }
  assert.ok(sky.cover > 0.99)
  const { depth, travel } = sky
  sky.advance(8, 0, 'clear', 1)
  assert.equal(sky.depth, depth)
  assert.equal(sky.travel, travel)
  sky.advance(8 + dt, dt, 'squall', 0)
  assert.equal(sky.depth, depth)
  assert.equal(sky.density, 0)
})

test('a long return from open water cuts only when completely faded out', () => {
  const { p } = face('boat', -8.2, 2.01, -11.92)
  p.interact()
  p.keys.add('KeyW')
  for (let i = 0; i < 300; i++) advance(p)
  const wayOut = p.renderView(1)
  assert.ok(wayOut.z < -20)
  p.keys.clear()
  assert.match(p.interact(), /Noch einmal E/)
  p.interact()
  let previous = wayOut
  for (let i = 0; i < 40; i++) {
    advance(p)
    const next = p.renderView(1)
    if (Math.abs(previous.z - next.z) > 1) {
      assert.equal(previous.fade, 1)
      assert.equal(next.fade, 1)
    }
    previous = next
  }
  assert.equal(previous.z, -11.92)
  assert.equal(previous.fade, undefined)
})

test('radio presets are persistent, old evenings load muted and invalid stations are rejected', async () => {
  const { encode, restore, act } = await import('../game/evening.ts')
  const old = arrive()
  delete old.radio
  const s = restore(encode(old))
  assert.equal(s.radio, 0)
  for (const expected of [1, 2, 0, 1]) {
    act(s, 'radio')
    assert.equal(restore(encode(s)).radio, expected)
  }
  assert.deepEqual(s.memories, ['radio'])
  for (const radio of [-1, 3, false, 1.6, null]) assert.equal(restore(encode({ ...s, radio })), null)
})

test('the pier can be left during a cast without creating a false diary entry', () => {
  const { p } = face('pier', -8.2, 2.01, -11.92)
  p.fish()
  assert.equal(p.fishing.active, false)
  p.interact()
  for (let i = 0; i < 40; i++) advance(p)
  p.fish()
  for (let i = 0; i < 60; i++) advance(p)
  assert.ok(Math.abs(p.renderView(1).pitch + 0.24) < 0.001)
  p.interact()
  assert.equal(p.fishing.active, false)
  assert.equal(p.view.mode, 'walk')
  assert.deepEqual(p.s.memories, [])
})

test('looking north at the open sky is required for a memory even when seated at the pier', () => {
  const { p } = face('pier', -8.2, 2.01, -11.92)
  p.interact()
  for (let i = 0; i < 60; i++) advance(p)
  assert.equal(p.observeSky(1, 2), false)
  assert.equal(p.observeSky(0, 0.95), false)
  p.view.yaw = Math.PI
  assert.equal(p.observeSky(0, 2), false)
  p.view.yaw = 0
  assert.equal(p.observeSky(0, 0.95), false)
  assert.equal(p.observeSky(0, 0.31), true)
  assert.equal(p.observeSky(0, 0.5), false)
  assert.deepEqual(p.s.memories, ['sky'])
})
test('actions can be cancelled before contact and make exactly one persistent change after contact', () => {
  const { p, notices } = face('chop', 0.25, 1.95, 6.75)
  p.interact()
  for (let i = 0; i < 24; i++) advance(p)
  assert.equal(restore(encode(p.s)).wood, 0)
  p.stop()
  assert.equal(p.gesture().committed, false)
  assert.equal(p.cancel(), true)
  for (let i = 0; i < 60; i++) advance(p)
  assert.deepEqual(notices, [])
  p.interact()
  for (let i = 0; i < 62; i++) advance(p)
  assert.equal(p.cancel(), false)
  assert.equal(restore(encode(p.s)).wood, 2)
  for (let i = 0; i < 100; i++) advance(p)
  assert.equal(notices.length, 2)
  assert.match(notices[1], /2 Scheite/)
  assert.equal(p.s.wood, 2)
})
test('walking away from a bucket or looking away from the fire aborts before contact', () => {
  const { p } = face('water', -8.2, 2.01, -9.2)
  p.interact()
  p.keys.add('KeyS')
  for (let i = 0; i < 80; i++) advance(p)
  assert.equal(p.gesture(), undefined)
  assert.equal(p.s.water, 0)
  const other = face('coffee', -2.7, 1.94, 3.1).p
  other.interact()
  other.look(1.2, 0)
  advance(other)
  assert.equal(other.gesture(), undefined)
  assert.equal(other.s.kettle, 'empty')
})

test('birch whisk is only active once warm and records a memory at first contact', () => {
  const { p } = face('vihta', -1.8, 2.09, -5.95)
  assert.match(p.interact(), /60/)
  p.s.heat = 68
  p.interact()
  for (let i = 0; i < 70; i++) advance(p)
  assert.deepEqual(p.s.memories, [])
  for (let i = 0; i < 5; i++) advance(p)
  assert.deepEqual(p.s.memories, ['vihta'])
  assert.deepEqual(restore(encode(p.s)), p.s)
})

test('the reindeer entry requires a sustained unobstructed look', () => {
  const { p } = face('coffee', -2.7, 1.94, 3.1)
  const animals = [{ x: 4.5, z: 10.48 }]
  const glance = (n) => {
    let events = 0
    for (let i = 0; i < n; i++) if (p.observe(animals, dt)) events++
    return events
  }
  Object.assign(p.view, { x: 4.5, z: 7.41, yaw: 0, pitch: -0.17 })
  assert.equal(glance(120), 0)
  p.view.yaw = Math.PI
  assert.equal(glance(57), 0)
  p.world.add(4.5, 9, 3, 0.2)
  assert.equal(glance(120), 0)
  p.world.solids.pop()
  assert.equal(glance(30), 0)
  assert.equal(glance(230), 1)
  assert.deepEqual(p.s.memories, ['reindeer'])
})
