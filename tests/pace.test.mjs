import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameClock } from '../game/budget.ts'
test('Stalls are smoothed without losing travel time or adding latency at steady rates', () => {
  for (const hz of [30, 60, 75, 90, 120, 144, 240]) {
    const c = new FrameClock()
    const step = 1 / hz
    for (let i = 0; i < 60; i++) assert.equal(c.advance(step), step)
    const pause = 0.075
    let total = c.advance(pause)
    assert.ok(total <= 1 / 30 + 1e-8)
    for (let i = 0; i < hz; i++) {
      const h = c.advance(step)
      assert.ok(h <= step * 1.161)
      total += h
    }
    assert.ok(Math.abs(total - 1 - pause) < 1e-8)
    c.advance(0.12)
    c.reset()
    assert.equal(c.advance(step), step)
  }
})
test('A slow graphics device keeps real time after at most 48 ms of buffering', () => {
  const c = new FrameClock()
  let total = 0
  for (let i = 1; i <= 200; i++) {
    const dt = c.advance(0.05)
    total += dt
    assert.ok(0.05 * i - total < 0.04801)
    if (i >= 4) assert.ok(Math.abs(dt - 0.05) < 1e-10)
  }
})
