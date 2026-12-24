import test from 'node:test'
import assert from 'node:assert/strict'
import { hour, winter } from '../game/almanac.ts'
import { Weather, breakup, cloudCover, outburst, span } from '../game/weather.ts'

test('the arc breaks up once in the first night, late and under a clear sky', () => {
  const start = breakup(0, 'cycle')
  const { local } = winter(start)
  assert.ok(local > 20.4 || local < 1.6, 'at ' + local)
  let minutes = 0,
    rises = 0,
    before = 0
  for (let s = 0; s < 18 * hour; s++) {
    const k = outburst(s, 'cycle')
    if (k > 0.5) minutes++
    if (k > 0.5 && before <= 0.5) rises++
    if (k > 0.3) assert.ok(cloudCover(s, 'cycle') < 0.36)
    assert.ok(Math.abs(k - before) < 0.25, 'it never jumps')
    before = k
  }
  assert.equal(rises, 1)
  assert.ok(minutes > 50 && minutes < 90)
})
test('closed clouds hide it for the whole night', () => {
  assert.equal(breakup(0, 'squall'), undefined)
  assert.equal(outburst(5.5 * hour, 'squall'), 0)
  assert.ok(breakup(3, 'clear') > 3 * 24 * hour)
})
test('the curtains only ever run ahead', () => {
  const w = new Weather()
  const start = breakup(0, 'clear')
  let last = 0
  for (let s = start - 5; s < start + span + 5; s += 0.5) {
    w.advance(s, 0.5, 'clear', 1)
    assert.ok(w.surge >= last && w.surge - last < 2.5)
    last = w.surge
  }
  assert.ok(last > 100)
  assert.equal(w.storm, 0)
})
