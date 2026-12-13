import { test } from 'node:test'
import assert from 'node:assert/strict'
import { body } from '../game/physics.ts'
import { Liquid } from '../game/liquid.ts'

test('A change in velocity tilts a filled cup against the acceleration, then settles', () => {
  const m = body([0, 0, 0], 0, 3)
  const wave = new Liquid('coffee')
  wave.update(m, 1 / 60)
  m.velocity[0] = 0.78
  wave.update(m, 1 / 60)
  assert.ok(wave.zAngle < -0.06)
  assert.equal(wave.xAngle, 0)
  m.velocity[0] = 0
  let rebound = false
  for (let i = 0; i < 180; i++) {
    wave.update(m, 1 / 60)
    if (wave.zAngle > 0.006) rebound = true
  }
  assert.ok(rebound)
  assert.ok(Math.abs(wave.zAngle) < 0.0001)
})

test('fractional refresh, pause and resuming a landing preserve the same damped wave', () => {
  const a = new Liquid('water'),
    b = new Liquid('water')
  const p = body([0, 0, 0], 0.31, 3)
  p.velocity[1] = -4
  a.update(p, 0)
  b.update(p, 0)
  p.velocity[1] = 0
  a.update(p, 0)
  a.update(p, Infinity)
  assert.equal(a.xAngle, 0)
  assert.equal(a.zAngle, 0)
  a.update(p, 0.113)
  for (let i = 0; i < 23; i++) b.update(p, 0.113 / 23)
  assert.ok(Math.hypot(a.xAngle, a.zAngle) > 0.012)
  assert.ok(Math.abs(a.xAngle - b.xAngle) < 1e-10)
  assert.ok(Math.abs(a.zAngle - b.zAngle) < 1e-10)
  a.update(p, 300)
  assert.ok(Math.hypot(a.xAngle, a.zAngle) < 1e-9)
})

test('fill level affects resonance and a full pail never lifts water past the stave tips', () => {
  const wave = (n) => {
    const p = body([0, 0, 0], 0, n),
      liquid = new Liquid('water')
    liquid.update(p, 0)
    p.velocity = [0.16, 0, -0.1]
    liquid.update(p, 0.062)
    return liquid.xAngle
  }
  assert.ok(Math.abs(wave(3) - wave(1)) > 0.003)
  const p = body([0, 0, 0], 0, 3),
    full = new Liquid('water')
  full.update(p, 0)
  for (let i = 0; i < 48; i++) {
    p.velocity = [i % 2 ? 10 : -10, -3, 2]
    full.update(p, 1 / 60)
    assert.ok(0.17 + 0.11 * Math.tan(Math.hypot(full.xAngle, full.zAngle)) < 0.19)
  }
})
test('Liquid normal stays finite, below the rim, independent of frame subdivision', () => {
  for (const key of ['coffee', 'water']) {
    const m = body([0, 1, 0], 0.079, 3)
    const a = new Liquid(key),
      b = new Liquid(key)
    a.update(m, 0)
    b.update(m, 0)
    m.velocity = [10, -2, 5]
    m.pitch = -0.077
    for (let i = 0; i < 80; i++) {
      a.update(m, 1 / 30)
      for (let j = 0; j < 4; j++) b.update(m, 1 / 120)
      assert.ok(Math.abs(a.zAngle - b.zAngle) < 0.000001)
      assert.ok(Math.hypot(a.xAngle, a.zAngle) < (key === 'water' ? 0.231 : 0.171))
    }
    const fresh = body([1, 1, 0], 1.57, 2)
    a.update(fresh, 1 / 60)
    assert.equal(a.xAngle, 0)
    assert.ok(Math.abs(a.zAngle) < 1e-6)
  }
})
