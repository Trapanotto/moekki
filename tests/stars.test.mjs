import test from 'node:test'
import assert from 'node:assert/strict'
import { celestial, figures, gazed, skyTurn, turned } from '../game/stars.ts'
import { allStars, charted, freshRecords, restoreRecords, summary } from '../game/records.ts'

test('the pole star stands in the north at the latitude of Inari all night', () => {
  for (const hour of [18, 23, 5]) {
    const [x, y, z] = turned(skyTurn(hour), celestial(figures[1].stars[0]))
    assert.ok(Math.abs((Math.asin(y) * 180) / Math.PI - 69) < 1)
    assert.ok(z < -0.33 && Math.abs(x) < 0.03)
  }
})

test('Orion culminates in the south around midnight and rises in the east', () => {
  const belt = celestial(figures.find((f) => f.id === 'orion').stars[3])
  const high = turned(skyTurn(23.6), belt)
  assert.ok(high[2] > 0.9 && high[1] > 0.3)
  assert.ok(turned(skyTurn(19), belt)[0] > 0.8)
  assert.ok(turned(skyTurn(12), belt)[1] < 0)
})

test('every constellation can be found on a winter night, once each', () => {
  const r = freshRecords()
  for (let hour = 18; hour < 32; hour += 0.5)
    for (let yaw = -Math.PI; yaw < Math.PI; yaw += 0.1)
      for (let pitch = 0.2; pitch < 1.4; pitch += 0.1) {
        const i = gazed(hour % 24, yaw, pitch)
        if (i >= 0) charted(r, i)
      }
  assert.ok(allStars(r))
  assert.equal(charted(r, 0), false)
  assert.match(summary(r), /Sternbilder 8 \/ 8/)
  assert.deepEqual(restoreRecords(JSON.parse(JSON.stringify(r))).stars, figures.map((f) => f.id))
  assert.deepEqual(restoreRecords({ stars: ['otava', 'otava', 7, 'x'] }).stars, ['otava'])
})
