import test from 'node:test'
import assert from 'node:assert/strict'
import { farms, laneOffset, lanes, radius, road, routeDistance, village, within } from '../game/region.ts'
import { Grounds, snow } from '../game/grounds.ts'
import { calls, doorstep, facing, houses, visits } from '../game/village.ts'
import { memories, Stay } from '../game/life.ts'
import { farHeight } from '../game/world/horizon.ts'
import { arrive } from '../game/evening.ts'

const along = (line) =>
  line.slice(1).flatMap(([x, z], i) => {
    const [u, v] = line[i]
    return Array.from({ length: 20 }, (_, k) => [u + ((x - u) * k) / 20, v + ((z - v) * k) / 20])
  })

test('the road and the lanes stay inside the walkable country and climb gently', () => {
  const g = new Grounds(),
    s = arrive()
  for (const line of [...road, ...lanes]) {
    let last
    for (const [x, z] of along(line)) {
      assert.ok(within(x, z, 1.56), `${x} ${z}`)
      assert.ok(!g.blocked(x, z, s), `${x} ${z}`)
      assert.ok(!g.sledBlocked(x, z, 0, s), `${x} ${z}`)
      const y = snow(x, z)
      if (last) assert.ok(Math.abs(y - last[0]) < 0.45 * Math.hypot(x - last[1], z - last[2]) + 0.02, `step at ${x} ${z}`)
      last = [y, x, z]
    }
  }
})

test('nobody walks out of the village into the painted forest', () => {
  assert.ok(within(0, radius - 1))
  assert.ok(!within(0, radius + 1))
  assert.ok(!within(140, 70))
  assert.ok(!within(village.x1, 40))
  assert.ok(!within(200, 1))
  assert.ok(within(230, 40))
})

test('the distant hills never rise through the village', () => {
  for (let x = 153; x < 252; x += 3)
    for (let z = 6; z < 84; z += 3) assert.ok(farHeight(x, z) < snow(x, z) - 0.1, `${x} ${z}`)
})

test('houses keep clear of each other, of the road and of the route', () => {
  const size = (h) => (h.turn % 2 ? [h.d, h.w] : [h.w, h.d])
  for (const [i, a] of houses.entries()) {
    const [w, d] = size(a)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) assert.ok(laneOffset(a.x + (sx * w) / 2, a.z + (sz * d) / 2) > 2.6, a.id)
    for (const b of houses.slice(i + 1)) {
      const [u, v] = size(b)
      assert.ok(Math.abs(a.x - b.x) > (w + u) / 2 + 0.6 || Math.abs(a.z - b.z) > (d + v) / 2 + 0.6, a.id + ' ' + b.id)
    }
    const heights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => snow(a.x + (sx * w) / 2, a.z + (sz * d) / 2)))
    assert.ok(Math.max(...heights) - Math.min(...heights) < 1.1, a.id)
    // No trunk grows where a house stands.
    assert.ok(routeDistance(a.x, a.z) < 2.7)
  }
})

test('every door in reach has an answer, and the neighbours are remembered', () => {
  const stay = new Stay()
  assert.equal(visits.length, Object.keys(calls).length)
  for (const { id } of visits) {
    assert.ok(stay.label(id))
    const first = stay.visit(id)
    assert.ok(first.line.length > 20)
    if (first.lines.length > 1) assert.notEqual(stay.visit(id).line, first.line)
  }
  for (const call of Object.values(calls)) if (call.note) assert.ok(memories[call.note], call.note)
  assert.ok(stay.notes.includes('neighbours'))
  const again = Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), arrive())
  assert.deepEqual(again.notes, stay.notes)
  for (const h of houses) {
    const [x, z] = doorstep(h, 2.4),
      [s, c] = facing(h.turn)
    assert.ok((x - h.x) * s + (z - h.z) * c > h.d / 2)
    assert.ok(within(x, z), h.id)
  }
  assert.equal(farms.length, 3)
})

test('an evening ends in Koskela and begins there again', () => {
  const s = arrive(),
    stay = new Stay()
  stay.anchor = { x: 206, z: 41, yaw: 1, pitch: 0 }
  assert.deepEqual(Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), s).anchor, stay.anchor)
  stay.anchor = { x: 180, z: -90, yaw: 1, pitch: 0 }
  assert.equal(Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), s).anchor, undefined)
})

test('more lamps than the shader holds never stop the picture', async () => {
  const { LightRig } = await import('../game/engine/light.ts')
  const { Node3D, PointLight } = await import('../game/engine/scene.ts')
  const rig = Object.create(LightRig.prototype)
  rig.points = Array.from({ length: 50 }, (_, i) => {
    const l = new PointLight(0xffffff, i % 5 ? 1 : 0, 5, 2)
    l.position.set(i, 0, 0)
    l.updateWorldMatrix(false, true)
    return l
  })
  const eye = new Node3D()
  eye.updateWorldMatrix(false, true)
  rig.nearest(eye)
  assert.equal(rig.points.length, 32)
  assert.ok(rig.points.every((l) => l.intensity > 0 && l.position.x < 41))
})
