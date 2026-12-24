import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds } from '../game/grounds.ts'
import { arrive } from '../game/evening.ts'
import { Timber, strokes, boltCount, limbing } from '../game/timber.ts'

function forest(places = [[24, 24]]) {
  const world = new Grounds()
  const timber = new Timber(world)
  const poses = []
  const events = []
  timber.onEvent = (kind) => events.push(kind)
  for (const [x, z, h = 8] of places)
    timber.add({ x, z, y: 0, h, r: 0.0174 * h, wood: 'spruce', box: world.scatter(x, z, 0.038 * h), pose: (m) => poses.push(m) })
  const settle = () => {
    for (let i = 0; i < 900 && timber.moving; i++) timber.update(1 / 60)
    assert.equal(timber.moving, false)
  }
  return { world, timber, poses, events, settle, s: arrive() }
}
// Facing north, just south of the trunk.
const aimAt = (timber, x = 24, z = 24) => timber.aim(x, z + 1.2, 0)

test('blows bring a tree down away from the axe, then it yields firewood and leaves a stump', () => {
  const { world, timber, events, settle, s } = forest()
  assert.equal(timber.aim(24, 25.2, Math.PI), undefined)
  assert.equal(timber.aim(24, 28, 0), undefined)
  const [trunk] = timber.trunks
  assert.match(timber.label(aimAt(timber)), /Fichte fällen/)
  for (let i = 1; i < strokes(trunk); i++) assert.equal(timber.strike(aimAt(timber), 0), 'chop')
  assert.equal(timber.strike(aimAt(timber), 0), 'fall')
  assert.equal(aimAt(timber), undefined)
  settle()
  const [cut] = timber.cuts
  assert.equal(cut.stage, 'down')
  assert.ok(Math.abs(cut.yaw) < 1.6)
  assert.equal(events.filter((e) => e === 'thud').length > 0, true)
  // The log blocks a walker, but not a jump.
  const x = 24 - Math.sin(cut.yaw) * 2.2,
    z = 24 - Math.cos(cut.yaw) * 2.2
  assert.equal(world.blocked(x, z, s), true)
  assert.equal(world.blocked(x, z, s, false, true), false)
  assert.equal(world.onLog(x, z), true)
  const log = () => timber.aim(x, z + 0.9, 0)
  for (let i = 1; i < limbing; i++) assert.equal(timber.strike(log(), 0), 'chop')
  assert.equal(timber.strike(log(), 0), 'limb')
  assert.equal(timber.strike(log(), 0, false), 'full')
  assert.equal(cut.bolts, boltCount(trunk))
  const near = () => timber.aim(24 - Math.sin(cut.yaw) * 0.9, 24 - Math.cos(cut.yaw) * 0.9 + 0.8, 0)
  for (let i = boltCount(trunk); i > 0; i--) assert.equal(timber.strike(near(), 0), 'wood')
  assert.equal(cut.stage, 'gone')
  assert.equal(near(), undefined)
  assert.equal(world.blocked(x, z, s), false)
  assert.equal(world.blocked(24, 24, s), true)
  assert.equal(world.blocked(24, 24, s, false, true), false)
})

test('a tree never falls on the parked snowmobile', () => {
  for (const [dx, dz] of [
    [0, -3],
    [0.6, -4],
    [-2, -4],
  ]) {
    const { world, timber, settle } = forest()
    const contains = (x, z) => Math.hypot(x - 24 - dx, z - 24 - dz) < 1.2
    world.vehicle = { contains }
    while (!timber.moving) timber.strike(aimAt(timber), 0)
    settle()
    const { yaw } = timber.cuts[0]
    for (let d = 0; d < 8; d += 0.25)
      assert.ok(!contains(24 - Math.sin(yaw) * d, 24 - Math.cos(yaw) * d))
  }
})

test('stumps and logs survive a save, while damaged entries are ignored', () => {
  const places = [
    [24, 24],
    [30, 30],
    [36, 24, 6],
  ]
  const a = forest(places)
  while (!a.timber.moving) a.timber.strike(aimAt(a.timber), 0)
  a.timber.strike(aimAt(a.timber, 30, 30), 0)
  // Saved in mid-fall. The tree lies on the ground after loading.
  const rows = JSON.parse(JSON.stringify(a.timber.serialize()))
  const b = forest(places)
  b.timber.restore(rows)
  assert.deepEqual(
    b.timber.cuts.map((c) => c.stage),
    ['down', 'notch'],
  )
  assert.equal(b.timber.moving, false)
  a.settle()
  assert.deepEqual(b.timber.serialize(), a.timber.serialize())
  for (const raw of [
    null,
    'x',
    [null, [1, 2], [24, 24, -1, 0, 'down', 0], [24, 24, 4, 0, 'burnt', 0], [24, 24, NaN, 0, 'down', 0]],
    [[24.5, 24, 4, 0, 'down', 0]],
    [[24, 24, 99, 0, 'gone', 0]],
  ]) {
    const c = forest(places)
    c.timber.restore(raw)
    assert.deepEqual(c.timber.cuts, [])
    assert.equal(c.world.blocked(24, 24, c.s), true)
  }
  assert.equal(b.timber.reset().length, 2)
  assert.deepEqual(b.timber.serialize(), [])
  assert.equal(b.world.blocked(24, 24, b.s, false, true), true)
})

test('the length under the eyes is lifted, and the others stay', () => {
  const { timber, settle } = forest()
  while (!timber.moving) timber.strike(aimAt(timber), 0)
  settle()
  const [cut] = timber.cuts
  const at = (d) => timber.aim(24 - Math.sin(cut.yaw) * d, 24 - Math.cos(cut.yaw) * d + 0.9, 0)
  for (let i = 0; i < limbing; i++) timber.strike(at(2.2), 0)
  const { piece } = at(1.84)
  assert.equal(piece, 1)
  timber.strike(at(1.84), 0, true, [20, 1, 20])
  assert.ok(!cut.lying.includes(1) && cut.lying.includes(0))
  assert.equal(cut.lying.length, cut.bolts)
  assert.equal(timber.lifts.length, 1)
  for (let i = 0; i < 40; i++) timber.update(0.05)
  assert.equal(timber.lifts.length, 0)
  // A save keeps the same lengths in their places.
  const saved = JSON.parse(JSON.stringify(timber.serialize()))
  timber.restore(saved)
  assert.ok(!timber.cuts[0].lying.includes(1) && timber.cuts[0].lying.includes(0))
  // Looking at the gap picks the closest one that is left.
  assert.notEqual(at(1.84).piece, 1)
})
