import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rimmed } from '../game/minimap.ts'
test('what is near stays in place, what is far sits on the rim', () => {
  assert.deepEqual(rimmed(3, 4, 10), [3, 4, false])
  const [x, y, beyond] = rimmed(30, -40, 10)
  assert.ok(beyond)
  assert.ok(Math.abs(x - 6) < 1e-9 && Math.abs(y + 8) < 1e-9)
  assert.deepEqual(rimmed(0, 0, 10), [0, 0, false])
})
