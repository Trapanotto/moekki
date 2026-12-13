import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SnowMarks, visibleFraction, atlasSize, snowPixel, snowDensity } from '../game/world/snowprint.ts'
import { radius } from '../game/region.ts'

test('ski tracks follow turns without stamping stationary frames or drawing across a teleport', () => {
  const marks = new SnowMarks(() => {})
  marks.add(0.5, 1, 0, 0, undefined, 'shoe')
  marks.add(0.4, 1, 0, 0, undefined, 'pole')
  for (let i = 0; i < 90; i++) marks.ski(0, 0, 0)
  assert.equal(marks.strokes.length, 3)
  marks.ski(1, 0, 0)
  assert.equal(marks.strokes.at(-1).yaw, -Math.PI / 2)
  marks.ski(1, -1, 0)
  assert.ok(Math.abs(marks.strokes.at(-1).yaw) < 1e-8)
  const n = marks.strokes.length
  marks.ski(0, 48, 0)
  assert.equal(marks.strokes.length, n + 1)
  for (let j = 0; j < 900; j++) marks.ski(-50 + j * 0.1, 0, 0)
  assert.equal(marks.strokes.length, 130)
  const rows = marks.export()
  const restored = new SnowMarks(() => {})
  assert.ok(restored.restore(rows))
  assert.deepEqual(restored.export(), rows)
  assert.deepEqual(
    restored.strokes.slice(0, 3).map((m) => m.gear),
    ['shoe', 'pole', 'ski'],
  )
})

test('a single snow atlas preserves brush size and stays in bounds across the entire forest', () => {
  assert.equal(snowPixel(0), atlasSize / 2)
  assert.ok(snowDensity(0) > 48)
  for (let x = -radius - 0.26; x < radius + 0.26; x += 0.007) {
    const px = snowPixel(x),
      slope = snowDensity(x)
    assert.ok(slope > 14)
    const half = Math.ceil(1.23 * slope) + 2
    assert.ok(Math.floor(px) - half >= 0 && Math.floor(px) + half <= atlasSize)
    assert.ok(Math.abs((snowPixel(x + 0.0001) - snowPixel(x - 0.0001)) / 0.0002 - slope) < 0.001)
  }
})

test('hoof and paw imprints survive a save, and fresh snow covers them first', () => {
  const marks = new SnowMarks(() => {})
  marks.add(0.2, 0, 0)
  const kinds = ['deer', 'calf', 'fox', 'hare']
  kinds.forEach((name, i) => marks.add(i, 2, 0.4, 0, name))
  const rows = marks.export()
  assert.ok(marks.restore(rows))
  assert.deepEqual(
    marks.strokes.slice(1).map((m) => m.animal),
    kinds,
  )
  assert.ok(!marks.restore([[0, 0, 0, 0, 0, 99]]))
  marks.advance(0.55)
  assert.deepEqual(marks.export(), [[0.2, 0, 0, 0, 0.55]])
})

test('tracks age with snowfall and survive a relative depth reset', () => {
  const marks = new SnowMarks(() => {})
  marks.add(1, 2, 0.3)
  marks.add(4, 5, -0.1, 0.5)
  marks.advance(0.25)
  const data = marks.export()
  const copy = new SnowMarks(() => {})
  assert.equal(copy.restore(data, 2.5), true)
  assert.deepEqual(copy.export(), data)
  assert.equal(visibleFraction(copy.strokes[0], 2.5), 0.75)
  copy.advance(3.5)
  copy.advance(3.5)
  assert.equal(copy.strokes.length, 1)
  assert.equal(copy.strokes[0].radius, 0.5)
  copy.advance(4.65)
  assert.deepEqual(copy.export(), [])
})

test('a long walk retains a shovelled path without unbounded history', () => {
  const marks = new SnowMarks(() => {})
  assert.ok(marks.add(1, 2, 0.3, 0.5))
  assert.ok(marks.add(1.08, 2, 0.3, 0.5))
  for (let j = 0; j < 475; j++) marks.add(4, 3, j)
  assert.equal(marks.strokes.length, 257)
  assert.equal(marks.strokes[0].radius, 0.5)
  assert.equal(marks.strokes[0].x, 1.08)
  const data = marks.export()
  assert.ok(marks.restore(data, 5))
  assert.deepEqual(marks.export(), data)
})

test('invalid or out-of-bounds snow marks leave the old tracks unchanged', () => {
  const marks = new SnowMarks(() => {})
  assert.ok(marks.add(1, 2, 0))
  const data = marks.export()
  for (const value of [
    null,
    {},
    [1],
    [[1, 2, 3, 4, 5]],
    [[radius + 1, 0, 1, 0.5, 0]],
    [[1, 2, NaN, 0, 0]],
    [[1, 2, 0.1, 0, -0.1]],
  ]) {
    assert.equal(marks.restore(value), false)
    assert.deepEqual(marks.export(), data)
  }
  assert.equal(marks.add(radius + 1, 0, 0, 0.5), false)
  assert.equal(marks.add(2, 0, 0, 0.74), false)
})
