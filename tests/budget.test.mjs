import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Resolution } from '../game/budget.ts'

test('adaptive resolution ignores single stalls and sustained changes stay bounded', () => {
  const b = new Resolution()
  const feed = (n, dt) => {
    for (let k = 0; k < n; k++) b.sample(dt)
  }
  feed(450, 1 / 60)
  b.sample(1.2)
  feed(1, 0.07)
  feed(160, 1 / 60)
  assert.equal(b.scale, 1)
  feed(750, 0.035)
  assert.equal(b.scale, 0.55)
  feed(190, 1 / 60)
  assert.equal(b.scale, 0.55)
  feed(600, 1 / 60)
  assert.ok(b.scale > 0.55)
  b.reset()
  assert.equal(b.scale, 1)
})
