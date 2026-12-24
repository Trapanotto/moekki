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
  forestCabin,
} from '../game/region.ts'
import { cabinBedTarget, cabinDoorTarget, refugeWalls } from '../game/world/wilderness.ts'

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
  assert.ok(length > 310)
})

test('Kaarna can be reached by either trail, entered through the door and slept in', () => {
  const g = new Grounds(),
    s = arrive()
  const { x, z, w, d, floor: height } = forestCabin
  const swing = refugeWalls(g)
  assert.equal(pathDistance(x, z - 3.52), 0)
  assert.equal(floor(x, z - 3.45), height)
  assert.equal(floor(x, z), height)
  assert.ok(g.blocked(x, z - d / 2, s))
  const closed = cabinDoorTarget(false)
  const open = cabinDoorTarget(true)
  const view = (u, v, target) => {
    const [a, b, c] = target,
      h = height + eye
    return g.aim(s, u, h, v, Math.atan2(u - a, v - c), Math.atan2(b - h, Math.hypot(u - a, v - c)))
  }
  const bed = { id: 'refuge', pos: cabinBedTarget, half: [0.51, 0.242, 1.13] }
  g.focusExtra = () => [bed, { id: 'door', pos: closed, half: [0.65, 1.06, 0.06] }]
  assert.equal(view(x, z - 3.5, closed), 'door')
  swing(1, true)
  g.focusExtra = () => [bed, { id: 'door', pos: open, half: [0.069, 1.06, 0.65] }]
  for (let v = z - 3.6; v <= z; v += 0.041)
    assert.equal(g.blocked(x, v, s), false, 'entrance obstructed at ' + v)
  assert.equal(g.blocked(open[0], open[2], s), true)
  assert.equal(view(x, z - 1.44, open), 'door')
  assert.equal(view(x, z, cabinBedTarget), 'refuge')
  for (const side of [-1, 1]) {
    assert.ok(g.blocked(x + (side * w) / 2, z, s))
    assert.equal(view(x + side * (w / 2 + 0.44), z, cabinBedTarget), undefined)
  }
  swing(1, false)
  assert.ok(g.blocked(x, z - d / 2, s))
})
test('the island and outer beaches separate deep water from walkable ground', () => {
  const g = new Grounds(),
    s = arrive()
  assert.ok(g.blocked(0, radius + 1, s))
  assert.ok(g.blocked(island.x, -36, s))
  assert.ok(!g.blocked(island.x, island.z, s))
  assert.ok(!navigable(island.x, island.z))
  assert.ok(!navigable(49, -7))
  assert.ok(navigable(61, -76))
  assert.ok(!navigable(56, -157))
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
  time(1900)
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
  assert.ok(v.z < landing.z - 9)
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
  time(1300)
  player.keys.clear()
  assert.ok(v.z > -37)
  // Rowing hides the way back, and a single key press does not end the trip.
  assert.equal(player.label(), '')
  assert.match(player.interact(), /Noch einmal E/)
  assert.equal(v.mode, 'float')
  player.interact()
  time(50)
  assert.deepEqual(player.anchor(), pos)
  assert.deepEqual(v.boat, [targets.boat[0], targets.boat[2], 0])
})
