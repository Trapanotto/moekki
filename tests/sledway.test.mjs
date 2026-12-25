import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrive } from '../game/evening.ts'
import { Grounds, snow } from '../game/grounds.ts'
import { houses, wallDistance } from '../game/village.ts'
import { ramps, within } from '../game/region.ts'
import { half, home, lengths, sledway, sledways, ways } from '../game/sledway.ts'
import { parking, Snowmobile } from '../game/snowmobile.ts'

test('the trails join: yard, saddle and café hang on one round', () => {
  assert.ok(Math.hypot(parking.x - home[0], parking.z - home[1]) < 9)
  const [round, ...links] = sledways
  assert.deepEqual(round[0], round.at(-1))
  const near = ([x, z]) => Math.min(...round.map(([u, v]) => Math.hypot(u - x, v - z)))
  assert.ok(near(links[0][0]) < 1 && near(links[0].at(-1)) < 1 && near(links[1][0]) < 1)
  const cafe = houses.find((h) => h.id === 'cafe')
  assert.ok(Math.hypot(links[1].at(-1)[0] - cafe.x, links[1].at(-1)[1] - cafe.z) < 9)
  assert.ok(lengths.reduce((a, b) => a + b) > 650)
})
test('the drag leaves an even, gentle surface with room on both sides', () => {
  const g = new Grounds(),
    s = arrive()
  sledways.forEach((line, way) => {
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i],
        [u, v] = line[i - 1],
        l = Math.hypot(x - u, z - v)
      const nx = -(z - v) / l,
        nz = (x - u) / l,
        where = ways[way].name + ' ' + [x, z]
      assert.ok(within(x, z, 1.56), where)
      assert.ok(Math.abs(snow(x, z) - snow(u, v)) / l < 0.33, 'steep ' + where)
      for (const side of [-half, 0, half]) assert.ok(!g.sledBlocked(x + nx * side * 0.6, z + nz * side * 0.6, Math.atan2(u - x, v - z), s), 'blocked ' + where)
      assert.ok(wallDistance(x, z) > half, 'house ' + where)
      const across = Math.abs(snow(x + nx * 1.5, z + nz * 1.5) - snow(x - nx * 1.5, z - nz * 1.5)) / 3
      if (sledways.every((o, k) => k === way || o.every(([a, b]) => Math.hypot(a - x, b - z) > 9))) assert.ok(across < 0.12, 'leans ' + where)
    }
  })
  for (const r of ramps) assert.ok(sledway(r.x, r.z) > 3.4, 'jumps are optional')
})
test('a rider at full throttle holds the round, faster than in loose snow', () => {
  const s = arrive(),
    g = new Grounds(),
    m = new Snowmobile(g, s)
  const line = sledways[0],
    n = line.length - 1
  const [x, z] = line[4]
  assert.ok(m.restore({ x, z, yaw: Math.atan2(x - line[5][0], z - line[5][1]) }))
  let i = 4,
    far = 0,
    top = 0,
    time = 0
  while (i < n - 4 && time < 90) {
    const p = m.pose
    while (i < n && Math.hypot(line[i][0] - p.x, line[i][1] - p.z) < 5 + 0.35 * p.speed) i++
    const [u, v] = line[Math.min(n, i)]
    let turn = Math.atan2(p.x - u, p.z - v) - p.yaw
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    m.advance(1 / 60, Math.abs(turn) > 0.35 ? 0 : 1, Math.max(-1, Math.min(1, turn * 4)), false, true)
    far = Math.max(far, sledway(p.x, p.z))
    top = Math.max(top, p.speed)
    time += 1 / 60
  }
  assert.ok(time < 45, 'lap ' + time)
  assert.ok(far < 2.4, 'left the trail by ' + far)
  assert.ok(top > 16.4 && top < 19.6, 'top ' + top)
})
