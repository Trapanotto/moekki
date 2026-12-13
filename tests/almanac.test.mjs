import { test } from 'node:test'
import assert from 'node:assert/strict'
import { winter, until, hour } from '../game/almanac.ts'
test('the first evening is dark and sleeping reaches the next polar dawn', () => {
  assert.equal(winter(0).blue, 0)
  assert.equal(winter(0).clock, '18:00')
  assert.equal(winter(6 * hour).midnight, 1)
  assert.equal(winter(6 * hour).clock, '00:00')
  const at = 367 + until(367, 9)
  assert.equal(winter(at).day, 2)
  assert.ok(winter(at).blue > 0.3)
  assert.equal(winter(at).clock, '09:00')
  assert.equal(winter(at + 3 * hour).blue, 1)
})
