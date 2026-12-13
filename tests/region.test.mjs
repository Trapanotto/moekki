import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { Grounds, targets, snow, eye, floor, shore } from '../game/grounds.ts'
import {
  island,
  landing,
  docked,
  paths,
  pathDistance,
  coast,
  navigable,
  inReach,
  radius,
} from '../game/region.ts'

test('all trail segments stay on land and clear of the shelter, benches and cabin', () => {
  const g = new Grounds(),
    s = arrive()
  let length = 0
  for (const group of paths)
    for (let i = 1; i < group.length; i++) {
      const [x, z] = group[i - 1],
        [u, v] = group[i]
      length += Math.hypot(u - x, v - z)
      for (let j = 0; j <= 200; j++) {
        const a = x + ((u - x) * j) / 200,
          b = z + ((v - z) * j) / 200
        assert.ok(pathDistance(a, b) < 0.001)
        assert.ok(Math.hypot(a, b) < radius)
        assert.equal(g.blocked(a, b, s), false, 'path blocked at ' + [a, b])
        assert.ok(Number.isFinite(snow(a, b)))
      }
    }
  assert.ok(length > 220)
})
test('the island and outer beaches separate deep water from walkable ground', () => {
  const g = new Grounds(),
    s = arrive()
  assert.ok(g.blocked(0, 85, s))
  assert.ok(g.blocked(island.x, -36, s))
  assert.ok(!g.blocked(island.x, island.z, s))
  assert.ok(!navigable(island.x, island.z))
  assert.ok(!navigable(49, -7))
  assert.ok(navigable(61, -76))
  assert.ok(!navigable(56, -89))
  assert.ok(navigable(docked.x, docked.z))
  for (let x = -80; x <= 80; x += 0.25) {
    assert.equal(shore(x), coast(x))
    assert.ok(!navigable(x, coast(x) - 0.47))
    assert.ok(snow(x, coast(x)) < 0)
    assert.ok(snow(x, coast(x) + 3) > 0)
  }
})

test('row straight to the island, explore on foot, reboard and return to the original berth', () => {
  const player = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  const v = player.view,
    dt = 1 / 60
  const time = (n) => {
    for (let i = 0; i < n; i++) player.update(dt, false)
  }
  const face = (x, z) => {
    v.yaw = Math.atan2(v.x - x, v.z - z)
    v.pitch = Math.atan2(0.52 - v.y, Math.hypot(v.x - x, v.z - z))
  }
  Object.assign(v, { x: -8.2, z: -12.16, y: floor(-8.2, -12.16) + eye })
  face(targets.boat[0], targets.boat[2])
  player.stop()
  const pos = player.anchor()
  assert.equal(player.focus(), 'boat')
  player.interact()
  player.keys.add('KeyW')
  time(960)
  player.keys.clear()
  assert.ok(inReach(v.x, v.z))
  assert.match(player.label(), /Insel/)
  player.interact()
  time(55)
  assert.equal(v.mode, 'walk')
  assert.equal(v.x, landing.x)
  assert.deepEqual(v.boat, [docked.x, docked.z, Math.PI])
  player.keys.add('KeyW')
  time(234)
  player.keys.clear()
  time(35)
  assert.ok(v.z < -56)
  player.keys.add('KeyS')
  time(308)
  player.keys.clear()
  time(30)
  face(docked.x, docked.z)
  assert.equal(player.focus(), 'boat')
  player.interact()
  time(69)
  assert.equal(v.mode, 'float')
  assert.match(player.label(), /Hüttensteg/)
  player.keys.add('KeyW')
  time(340)
  player.keys.clear()
  assert.ok(v.z > -37)
  player.interact()
  time(50)
  assert.deepEqual(player.anchor(), pos)
  assert.deepEqual(v.boat, [targets.boat[0], targets.boat[2], 0])
})
