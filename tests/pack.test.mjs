import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, arrive, brewingTime, encode, restore, slots } from '../game/evening.ts'
import { Grounds } from '../game/grounds.ts'
import { Player } from '../game/player.ts'
import { slotKey, carried } from '../game/pack.ts'

const player = () =>
  new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
const advance = (p, count = 75) => {
  for (let i = 0; i < count; i++) p.update(1 / 60, false)
}

test('the four quick slots map to distinct items without granting supplies', () => {
  const p = player()
  assert.deepEqual(
    slots.map((_, i) => slotKey('Digit' + (i + 1))),
    slots,
  )
  for (const key of ['KeyE', 'Digit0', 'Digit5', 'Digit11', 'ArrowRight'])
    assert.equal(slotKey(key), undefined)
  for (const item of slots.slice(0, 3)) {
    assert.ok(p.equip(item))
    assert.equal(p.equipped, null)
    assert.equal(p.s[item], 0)
  }
})

test('picking up, switching and stowing do not spend materials', () => {
  const p = player()
  act(p.s, 'chop')
  assert.equal(p.equipped, 'wood')
  assert.equal(carried(p), 'Brennholz × 2')
  act(p.s, 'water')
  assert.equal(p.equipped, 'water')
  p.equip('wood')
  assert.equal(p.s.water, 3)
  p.equip('wood')
  assert.equal(p.held, null)
  assert.equal(p.s.wood, 2)
  act(p.s, 'hearth')
  assert.equal(p.s.wood, 1)
  p.equip('wood')
  act(p.s, 'kiuas')
  assert.equal(p.equipped, null)
  assert.equal(p.s.wood, 0)
  assert.deepEqual(restore(encode(p.s)), p.s)
})

test('sips and sauna ladles exhaust only the relevant supply', () => {
  const p = player()
  act(p.s, 'water')
  p.s.brew = brewingTime
  act(p.s, 'coffee')
  assert.equal(p.equipped, 'coffee')
  for (let n = 0; n < 3; n++) act(p.s, 'sip')
  assert.equal(p.equipped, null)
  p.equip('water')
  assert.ok(act(p.s, 'ladle').message)
  assert.equal(p.s.water, 3)
  for (let n = 0; n < 3; n++) {
    p.s.heat = 75
    p.s.steam = 0
    act(p.s, 'ladle')
  }
  assert.equal(p.s.water, 0)
  assert.equal(p.equipped, null)
})

test('the lamp temporarily takes the selected hand and cannot duplicate items', () => {
  const p = player()
  act(p.s, 'chop')
  p.equip('lamp')
  assert.equal(p.held, null)
  assert.equal(p.equipped, 'lamp')
  assert.equal(p.s.lamp, true)
  assert.ok(p.equip('wood'))
  advance(p)
  act(p.s, 'water')
  assert.equal(p.equipped, 'lamp')
  assert.deepEqual(restore(encode(p.s)), p.s)
  p.interact('lamp')
  assert.equal(p.held, 'wood')
  advance(p)
  p.equip('lamp')
  advance(p)
  p.equip('water')
  assert.equal(p.s.lamp, false)
  assert.equal(p.held, 'water')
  assert.equal(p.s.water, 3)
})

test('photo mode, fishing, swimming and rowing reserve the hands', () => {
  const p = player()
  act(p.s, 'chop')
  p.photo = true
  assert.ok(p.equip('lamp'))
  p.photo = false
  for (const mode of ['dip', 'float', 'pier']) {
    p.view.mode = mode
    if (mode === 'pier') p.fish()
    assert.ok(p.equip('lamp'))
    assert.equal(p.s.lamp, false)
    assert.equal(carried(p), '')
  }
})

test('existing version 1 saves keep a filled cup and invalid selections are rejected', () => {
  const s = arrive()
  delete s.held
  assert.equal(restore(encode(s)).held, null)
  s.coffee = 2
  assert.equal(restore(encode(s)).held, 'coffee')
  for (const held of ['lamp', 'wood', 'seconds', '__proto__', 2, {}])
    assert.equal(restore(encode({ ...s, held })), null)
})

test('arm swing follows the interpolated step angle even across both foot changes', () => {
  const p = player()
  Object.assign(p.view, { x: -6, z: 10, yaw: 0, pitch: 0 })
  p.stop()
  p.keys.add('KeyW')
  let prev = p.renderView(1).stride,
    cycle = 0
  for (let i = 0; i < 120; i++) {
    advance(p, 1)
    for (const a of [0, 0.25, 0.5, 0.75, 1]) {
      const phase = p.renderView(a).stride
      const step = Math.atan2(Math.sin(phase - prev), Math.cos(phase - prev))
      assert.ok(step >= -1e-7 && step < 0.05)
      cycle += step
      prev = phase
    }
  }
  assert.ok(cycle > Math.PI * 3)
  p.stop()
  advance(p, 30)
  assert.equal(p.renderView(1).stride, prev)
})
