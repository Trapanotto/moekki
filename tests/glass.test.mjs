import assert from 'node:assert/strict'
import test from 'node:test'
import { arrive } from '../game/evening.ts'
import { paneClimate } from '../game/world/glass.ts'

test('a simmering pot fogs cold glass before it thaws, and an open door vents it', () => {
  const s = arrive()
  const update = paneClimate('cabin')
  const cold = update(s, 0, -18).frost
  assert.ok(cold > 0.9)
  assert.equal(update(s, 2, -18, 12).moisture, 0)
  s.fuel.hearth = 90
  const first = { ...update(s, 2, -18, 12) }
  assert.ok(first.frost < cold && first.frost > 0.6)
  assert.ok(first.moisture > 0.3 && first.runoff > 0)
  assert.deepEqual(update(s, 0, -7, 0), first)
  const cooking = { ...update(s, 18, -18, 22) }
  assert.ok(cooking.frost < first.frost && cooking.moisture > first.moisture)
  s.door.cabin = true
  const aired = update(s, 4, -18, 22)
  assert.ok(aired.moisture < 0.55 * cooking.moisture)
  s.fuel.hearth = 0
  const dry = update(s, 90, -18)
  assert.ok(dry.frost > 0.91 && dry.moisture < 0.001)
})

test('sauna steam condenses after the ladle reaches the rocks and cools independently of cooking', () => {
  const s = arrive()
  s.heat = 85
  s.door.sauna = false
  s.steam = 9
  const update = paneClimate('sauna')
  assert.equal(update(s, 0, -14, 22).moisture, 0)
  s.steam = 8.4
  assert.equal(update(s, 0.6, -14).moisture, 0)
  s.steam = 6.5
  assert.ok(update(s, 1.9, -14).moisture > 0.84)
  s.steam = 0
  const lingering = update(s, 6.5, -14).moisture
  assert.ok(lingering > 0.2 && lingering < 0.45)
  assert.ok(update(s, 31, -14).moisture < 0.01)
})
