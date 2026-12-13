import { test } from 'node:test'
import assert from 'node:assert/strict'
import { propagation, resonance } from '../game/acoustics.ts'
const closed = { cabin: false, sauna: false },
  open = { ...closed, cabin: true }
test('hearing follows the doorway and does not leak through the rear wall', () => {
  const inside = [4, 1.3, 0]
  const front = propagation(4, 6, inside, open)
  const around = propagation(7, 6, inside, open)
  const locked = propagation(4, 6, inside, closed)
  assert.equal(front.amplitude, 1)
  assert.ok(front.cutoff > around.cutoff && around.cutoff > locked.cutoff)
  assert.equal(around.portal, 'cabin')
  assert.equal(propagation(4, -6, inside, open).amplitude, locked.amplitude)
  assert.equal(propagation(5, 0.4, inside, closed).amplitude, 1)
  assert.ok(propagation(4, 6, [4, 1, -6], open).amplitude < locked.amplitude)
  assert.equal(propagation(-12, 5, [-12, 1, -10], closed).amplitude, 1)
})
test('a full cup rings lower and a soft landing damps the tail', () => {
  for (const k of ['coffee', 'water']) {
    const [dry] = resonance(k, 0, false),
      [full] = resonance(k, 3, false),
      [snow] = resonance(k, 3, true)
    assert.ok(dry.pitch > full.pitch && dry.seconds > full.seconds && full.seconds > snow.seconds)
    assert.ok(snow.gain < full.gain)
  }
})
