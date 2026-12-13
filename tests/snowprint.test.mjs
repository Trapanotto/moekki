import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SnowMarks, visibleFraction } from '../game/world/snowprint.ts'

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
    [[127, 45, 1, 0.5, 0]],
    [[1, 2, NaN, 0, 0]],
    [[1, 2, 0.1, 0, -0.1]],
  ]) {
    assert.equal(marks.restore(value), false)
    assert.deepEqual(marks.export(), data)
  }
  assert.equal(marks.add(89, 0, 0, 0.5), false)
  assert.equal(marks.add(2, 0, 0, 0.74), false)
})
