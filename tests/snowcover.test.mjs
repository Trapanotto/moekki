import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Weather } from '../game/weather.ts'
import { SnowCover, SnowMarks } from '../game/world/snowprint.ts'

test('snow and ice survive reload without restarting the fire or filling the last footprints', () => {
  const w = new Weather()
  w.advance(0, 0.1, 'clear', 1, 0)
  w.advance(165, 165, 'flurries', 1, 165)
  const a = new SnowCover()
  a.advance(w, 120, 35)
  const resumed = new Weather()
  resumed.restore(JSON.parse(JSON.stringify(w.snapshot())), 165, 'flurries')
  resumed.advance(165, 0, 'flurries', 1, 165)
  assert.deepEqual(resumed.snapshot(), w.snapshot())
  const b = new SnowCover()
  b.restore(JSON.parse(JSON.stringify(a)), resumed.depth)
  assert.deepEqual(a, b)
  b.overnight(w, 50, 1200)
  assert.ok(b.water < 0.01)
  const c = new SnowCover()
  c.restore({ load: Infinity, drift: 1.2, basin: -1, water: '1' })
  assert.deepEqual(c, new SnowCover())
  resumed.restore({ ice: 2, travel: NaN, depth: -1 })
  assert.equal(resumed.depth, 0)
  assert.equal(resumed.travel, 0)
})
test('the first fresh footprint after a storm on an empty atlas does not age retroactively', () => {
  let redraws = 0
  const marks = new SnowMarks(() => redraws++)
  marks.snowfall(12)
  marks.add(1, 2, 0)
  marks.snowfall(12.1)
  assert.deepEqual(marks.export(), [[1, 2, 0, 0, 0.1]])
  for (let i = 0; i < 90; i++) marks.snowfall(12.1)
  assert.equal(redraws, 2)
  marks.snowfall(14)
  assert.equal(marks.strokes.length, 0)
  marks.snowfall(17)
  marks.add(1, 3, 0)
  assert.deepEqual(marks.export(), [[1, 3, 0, 0, 0]])
})

const calm = { wind: 0.4, cover: 0, density: 0, light: { frost: -16 } }
const snow = { ...calm, density: 2.28, cover: 1 }
const gale = { ...calm, wind: 3.5 }

test('an uninterrupted dry gust can only redistribute the available powder once', () => {
  const coarse = new SnowCover(),
    stepped = new SnowCover()
  coarse.advance(gale, 0, 180)
  for (let i = 0; i < 180; i++) stepped.advance(gale, 0, 1)
  assert.ok(Math.abs(stepped.drift - coarse.drift) < 1e-10)
  assert.ok(coarse.loose < 0.001 && coarse.drift < 0.42)
  const bank = coarse.drift
  coarse.advance(gale, 0, 180)
  assert.ok(coarse.drift - bank < 0.001)
})

test('a fire thaws the crust, the puddle freezes, and only new snowfall fills in the hollow', () => {
  const c = new SnowCover()
  c.advance(calm, 120, 10)
  assert.ok(c.water > c.basin && c.water < 0.7)
  c.advance(calm, 110, 60)
  assert.ok(c.water > 0.97 && c.basin > 0.95)
  const depth = c.basin
  c.advance(calm, 0, 150)
  assert.ok(c.water < 0.01)
  assert.equal(c.basin, depth)
  c.advance(snow, 0, 120)
  assert.ok(c.basin < 0.04)
})

test('wind strips laden spruce tips and moves loose powder, even after the sky clears', () => {
  const c = new SnowCover()
  c.advance(snow, 0, 60)
  assert.ok(c.load > 0.94 && c.loose > 0.94)
  const initial = c.drift
  for (let i = 0; i < 600; i++) c.advance(gale, 0, 1 / 10)
  assert.ok(c.drift > initial + 0.35)
  assert.ok(c.load < 0.04 && c.loose < 0.07)
  c.advance(snow, 0, 25)
  assert.ok(c.load > 0.65 && c.loose > 0.65)
})

test('snow and melt are stable at different frame rates, freeze during pause, and reset at reload', () => {
  function run(rate) {
    const c = new SnowCover()
    for (const w of [calm, snow, gale]) {
      for (let i = 0; i < rate * 25; i++) c.advance(w, w === gale ? 0 : 120, 1 / rate)
    }
    return c
  }
  const low = run(24),
    high = run(165)
  for (const key in low) {
    assert.ok(Math.abs(low[key] - high[key]) < 0.001)
    assert.ok(low[key] >= 0 && low[key] <= 1)
  }
  const last = { ...high }
  high.advance(gale, 120, 0)
  assert.deepEqual({ ...high }, last)
  high.reset()
  assert.deepEqual(high, new SnowCover())
  high.reset(4)
  assert.equal(high.load, 1)
  assert.equal(high.loose, 1)
})
