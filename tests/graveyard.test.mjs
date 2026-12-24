import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds, floor } from '../game/grounds.ts'
import { graves, lights, memorial, offerings, places, vigilTarget } from '../game/graveyard.ts'
import { lychgate, ploughed, yard } from '../game/region.ts'
import { wallDistance, firs } from '../game/village.ts'
import { deepSnow } from '../game/player.ts'
import { Stay, points } from '../game/life.ts'
import { arrive } from '../game/evening.ts'
import { settleGraves } from '../game/graveyard.ts'

test('graves keep to the churchyard and leave the path free', () => {
  assert.ok(graves.length >= 14)
  for (const g of graves) {
    assert.ok(g.x > yard.x0 + 1 && g.x < yard.x1 - 1 && g.z - g.w / 2 > yard.z0 + 0.4 && g.z + g.w / 2 < yard.z1 - 0.4)
    assert.ok(Math.abs(g.z - yard.aisle) - g.w / 2 > 1)
    assert.ok(g.candles.length)
    for (const c of g.candles) assert.ok(c.x < g.x - 0.3 && Math.abs(c.z - yard.aisle) > 0.8)
  }
  for (const [x, z] of [[yard.x0, yard.z0], [yard.x1, yard.z1], [yard.x0, yard.z1]]) assert.ok(wallDistance(x, z) > 1)
  for (const [x, z] of firs) assert.ok(x < yard.x0 - 1 || x > yard.x1 || z < yard.z0 || z > yard.z1)
  assert.equal(lights, offerings.length + graves.reduce((n, g) => n + g.candles.length, 0))
})
test('one walks from the church through the gate to the memorial', () => {
  const grounds = new Grounds(),
    s = arrive()
  settleGraves(grounds)
  for (const line of [[[232.2, 31], [233, 26.8], [234.4, 25.6], [lychgate.x, lychgate.z], [245, yard.aisle]]])
    for (let i = 1; i < line.length; i++)
      for (let t = 0; t <= 1; t += 0.05) {
        const x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t,
          z = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t
        assert.ok(!grounds.blocked(x, z, s), `${x} ${z}`)
        assert.ok(ploughed(x, z) < 1.2)
      }
  assert.ok(grounds.blocked(yard.x0, 29, s) && grounds.blocked(memorial.x, memorial.z, s))
  assert.ok(grounds.blocked(graves[0].x, graves[0].z, s))
  assert.ok(Math.hypot(245 - vigilTarget.pos[0], vigilTarget.pos[1] - floor(245, yard.aisle) - 1.6) < vigilTarget.range)
  assert.ok(points.includes(vigilTarget))
})
test('six candles can be lit, and they still burn the next evening', () => {
  const stay = new Stay()
  assert.equal(stay.label('vigil', arrive()), 'Eine Kerze anzünden')
  assert.match(stay.remind(), /anderswo/)
  assert.ok(stay.notes.includes('vigil'))
  assert.match(stay.remind(), new RegExp(String(lights + 2)))
  for (let i = 0; i < 6; i++) stay.remind()
  assert.equal(stay.vigil, places.length)
  assert.equal(Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), arrive()).vigil, 6)
  assert.equal(Stay.restore({ ...stay.serialize(), vigil: 40 }, arrive()).vigil, 0)
})
test('snow is packed on the village street and deep beside it', () => {
  assert.equal(deepSnow(200, 40), 0)
  assert.equal(deepSnow(206, 47), 0)
  assert.equal(deepSnow(170, 70), 1)
})
