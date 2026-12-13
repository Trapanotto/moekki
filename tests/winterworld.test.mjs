import test from 'node:test'
import assert from 'node:assert/strict'
import { Weather, cloudCover } from '../game/weather.ts'
import { Hunt } from '../game/world/hunt.ts'
import { icePlates, iceGeometry } from '../game/world/floes.ts'
import { cove, island, navigable, isBoardwalk } from '../game/region.ts'
import { onPier } from '../game/grounds.ts'

test('calendar fronts take minutes to cross the lake and preserve manually selected weather', () => {
  let longest = 0,
    length = 0
  for (let t = 0; t < 3600; t++) {
    const c = cloudCover(t, 'cycle')
    assert.ok(c >= 0 && c <= 1)
    assert.ok(Math.abs(cloudCover(t + 1, 'cycle') - c) < 0.013)
    if (c > 0.75) length++
    else length = 0
    longest = Math.max(longest, length)
  }
  assert.ok(longest > 120)
  assert.ok(cloudCover(0, 'cycle') < 0.24)
  assert.deepEqual(
    ['clear', 'flurries', 'squall'].map((mode) => cloudCover(318, mode)),
    [0, 0.34, 1],
  )
  const sky = new Weather()
  sky.advance(200, 0.1, 'cycle', 1, 200)
  const { cover, travel } = sky
  assert.ok(sky.front > 0.3)
  sky.advance(400, 1, 'cycle', 1, 200)
  assert.equal(sky.cover, cover)
  assert.ok(sky.travel > travel)
  sky.advance(401, 1, 'cycle', 1, 500)
  assert.ok(sky.front < -0.3)
})

test('shore ice responds gradually to wave breakup, recovers in calm cold and resets on rewind', () => {
  const w = new Weather()
  w.advance(0, 0, 'clear', 1, 800)
  const frozen = w.ice
  assert.ok(frozen > 0.9)
  for (let t = 1; t <= 150; t++) {
    const last = w.ice
    w.advance(t, 1, 'squall', 1, 800 + t)
    assert.ok(Math.abs(last - w.ice) < 0.04)
  }
  assert.ok(w.ice < frozen - 0.25)
  const broken = w.ice
  w.advance(150, 0, 'clear', 1, 950)
  assert.equal(w.ice, broken)
  for (let t = 151; t <= 290; t++) w.advance(t, 1, 'clear', 1, 800 + t)
  assert.ok(w.ice > broken + 0.14)
  w.advance(290, 1, 'clear', 1, 800)
  assert.equal(w.ice, frozen)
})

test('solid ice stays off rowable water, swimming area, both landings and fishing routes', () => {
  const plates = icePlates()
  assert.deepEqual(plates, icePlates())
  assert.ok(plates.some((p) => Math.abs(p.x - cove.x) < 6))
  assert.ok(plates.some((p) => Math.abs(p.z - island.z) < 5))
  assert.ok(plates.some((p) => Math.abs(p.x + 3) < 2))
  const g = iceGeometry(),
    { position: p } = g.attributes
  assert.ok(g.index.count < 24000)
  assert.ok(g.index.array.every((i) => i < p.count))
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    assert.ok(Number.isFinite(x + p.getY(i) + z))
    assert.ok(!navigable(x, z) && !isBoardwalk(x, z) && !onPier(x, z))
    assert.ok(Math.hypot(x + 6.21, z + 12.68) > 1.1)
  }
})

test('fox launches once per stop with a ballistic airborne gap and a single landing event', () => {
  for (const rate of [15, 60, 144]) {
    const hunt = new Hunt()
    let height = 0,
      distance = 0,
      hits = 0
    for (let i = 0; i < rate * 9; i++) {
      const p = hunt.advance(1 / rate, 10 - i / rate, 0, 6, 0, 0)
      if (!p) continue
      distance += p.move
      height = Math.max(height, p.lift)
      if (p.landed) hits++
    }
    assert.ok(height > 0.36 && height < 0.38)
    assert.ok(Math.abs(distance - 0.79) < 1e-10)
    assert.equal(hits, 1)
  }
})

test('a nearby runner interrupts the listening fox, never a jump already in progress', () => {
  const h = new Hunt()
  assert.equal(h.advance(0.1, 7, 0, 7, 1, 0), undefined)
  assert.equal(h.advance(0.1, 7, 0, 7, 0, 1), undefined)
  assert.ok(h.advance(0.8, 7, 0, 7, 0, 0).listen > 0.9)
  assert.equal(h.advance(0.1, 0, 0, 1, 0, 0), undefined)
  assert.ok(h.advance(1.8, 7, 0, 7, 0, 0).lift > 0.25)
  assert.ok(h.advance(0.41, 0, 0, 1, 0, 0).landed)
})
