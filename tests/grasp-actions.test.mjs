import assert from 'node:assert/strict'
import test from 'node:test'
import { arrive } from '../game/evening.ts'
import { Grasp } from '../game/grasp.ts'
import { eye, floor, Grounds } from '../game/grounds.ts'
import { Stay } from '../game/life.ts'
import { Player } from '../game/player.ts'

function game(table = false) {
  const world = new Grounds(),
    stay = new Stay()
  world.focusExtra = () => stay.targets
  const p = new Player(
    arrive(),
    world,
    () => {},
    () => {},
  )
  const [x, z, yaw, pitch] = table ? [4.63, 0.78, -1.12, -0.66] : [-6, 8, 0, -0.77]
  Object.assign(p.view, { x, z, y: floor(x, z) + eye, yaw, pitch })
  Object.assign(p.s, { coffee: 3, held: 'coffee' })
  const messages = [],
    sounds = [],
    saves = []
  const grasp = new Grasp(
    (msg) => messages.push(msg),
    () => saves.push(JSON.parse(JSON.stringify({ state: p.s, stay: stay.serialize() }))),
    (...args) => sounds.push(args),
  )
  function tick(frames = 1) {
    for (let i = 0; i < frames; i++) {
      grasp.tick(stay, p, 1 / 60)
      stay.physics(p, 1 / 60)
      assert.equal(p.s.coffee + (stay.placed.coffee?.quantity ?? 0), 3)
    }
  }
  function aim() {
    const [tx, ty, tz] = stay.targets[0].pos
    p.view.yaw = Math.atan2(x - tx, z - tz)
    p.view.pitch = Math.atan2(ty - p.view.y, Math.hypot(x - tx, z - tz))
    assert.equal(p.extraFocus(), 'coffee-placed')
  }
  return { p, stay, grasp, saves, sounds, messages, tick, aim }
}

test('tapping G at the cabin table reaches an open patch, releases once, then E returns all three sips', () => {
  const { p, stay, grasp, saves, sounds, tick, aim } = game(true)
  const destination = stay.destination(p, 'coffee')
  grasp.begin(stay, p, 'keyboard')
  assert.equal(grasp.active.kind, 'set')
  assert.equal(stay.holding, 'coffee')
  assert.equal(p.equipped, null)
  assert.equal(saves.length, 0)
  tick(4)
  grasp.up('keyboard')
  tick(28)
  assert.equal(stay.holding, 'coffee')
  assert.equal(stay.targets.length, 0)
  tick(1)
  assert.equal(grasp.active.kind, 'withdraw')
  assert.equal(stay.holding, null)
  assert.equal(saves.length, 1)
  grasp.cancel(stay, p)
  tick(145)
  assert.equal(grasp.active, undefined)
  const [x, y, z] = stay.placed.coffee.pos
  assert.equal(y, 1.417)
  assert.ok(Math.hypot(x - destination[0], z - destination[2]) < 0.01)
  const placed = Stay.restore(saves[0].stay, saves[0].state)
  for (let i = 0; i < 180; i++) placed.physics(p, 1 / 60)
  assert.equal(placed.placed.coffee.pos[1], 1.417)
  assert.equal(placed.placed.coffee.quantity, 3)
  aim()
  grasp.take(p.extraFocus(), p)
  tick(16)
  assert.equal(stay.targets.length, 1)
  assert.deepEqual(sounds, [])
  tick(1)
  assert.equal(stay.holding, 'coffee')
  assert.deepEqual(sounds, [['coffee-placed']])
  tick(23)
  assert.equal(p.s.coffee, 0)
  tick(1)
  assert.equal(p.s.coffee, 3)
  assert.equal(p.equipped, 'coffee')
  assert.equal(grasp.active, undefined)
  assert.equal(stay.placed.coffee, undefined)
  assert.equal(saves.length, 2)
  tick(45)
  assert.equal(saves.length, 2)
})

test('holding G switches to free movement, scroll moves and rotates the cup, and Q restores the pack', () => {
  const { grasp, p, stay, tick, saves } = game()
  grasp.begin(stay, p, 'keyboard')
  tick(12)
  assert.equal(grasp.active.kind, 'set')
  tick(1)
  assert.equal(grasp.active.kind, 'move')
  const reach = grasp.active.reach
  grasp.wheel(170, false)
  grasp.wheel(-25, true)
  assert.ok(grasp.active.reach > reach)
  assert.ok(grasp.active.yaw > 0)
  grasp.up('mouse')
  tick(56)
  assert.equal(stay.holding, 'coffee')
  assert.ok(Math.abs(stay.placed.coffee.yaw - Math.PI / 12) < 0.002)
  grasp.cancel(stay, p)
  tick(18)
  assert.equal(stay.placed.coffee, undefined)
  assert.equal(p.equipped, 'coffee')
  assert.equal(saves.length, 0)
})

test('right mouse reaches a placed cup, follows the new view and settles at the new location', () => {
  const { grasp, p, stay, tick, sounds, saves, aim } = game()
  stay.put(p)
  const previous = [...stay.placed.coffee.pos]
  aim()
  grasp.begin(stay, p, 'mouse')
  tick(16)
  assert.equal(stay.holding, null)
  tick(1)
  assert.equal(stay.holding, 'coffee')
  assert.deepEqual(sounds, [['coffee-placed']])
  p.look(0.74, -0.5)
  tick(50)
  assert.ok(stay.placed.coffee.pos[0] > previous[0] + 0.4)
  grasp.up('mouse')
  tick(180)
  assert.equal(grasp.active, undefined)
  assert.equal(saves.length, 1)
  assert.equal(stay.holding, null)
  assert.equal(stay.targets.length, 1)
  const [x, y, z] = stay.placed.coffee.pos
  assert.ok(x > previous[0] + 0.4)
  assert.equal(y, floor(x, z))
  aim()
})

test('Q on either side of a reach restores the exact previous location and a nudge cannot duplicate a cup', () => {
  const { grasp, p, stay, tick, saves, aim } = game()
  stay.put(p)
  const origin = [...stay.placed.coffee.pos]
  for (const delay of [12, 28]) {
    aim()
    grasp.begin(stay, p, 'mouse')
    tick(delay)
    grasp.cancel(stay, p)
    tick(15)
    assert.deepEqual(stay.placed.coffee.pos, origin)
    assert.equal(stay.holding, null)
    assert.equal(saves.length, 0)
  }
  aim()
  grasp.begin(stay, p, 'mouse')
  tick(30)
  grasp.nudge(stay, p)
  grasp.nudge(stay, p)
  assert.equal(saves.length, 1)
  assert.ok(stay.placed.coffee.velocity[2] < -0.5)
  tick(120)
  assert.equal(stay.targets.length, 1)
})

test('grip interpolation is continuous and release keeps the wrist independent from the falling prop', () => {
  const { grasp, p, stay, tick } = game()
  grasp.begin(stay, p, 'mouse')
  tick(7)
  const close = grasp.active.near
  tick(1)
  assert.equal(grasp.sample(0).near, close)
  assert.ok(Math.abs(grasp.sample(0.5).near - (close + grasp.active.near) / 2) < 1e-6)
  tick(35)
  grasp.nudge(stay, p)
  const at = [...grasp.active.released.pos]
  const velocity = [...stay.placed.coffee.velocity]
  assert.deepEqual(grasp.active.released.velocity, velocity)
  assert.notEqual(grasp.active.released.velocity, stay.placed.coffee.velocity)
  tick(7)
  assert.deepEqual(grasp.active.released.pos, at)
  assert.deepEqual(grasp.active.released.velocity, velocity)
  assert.ok(stay.placed.coffee.pos[2] < at[2] - 0.05)
})

test('a competing input cannot replace a reach or create a second transfer', () => {
  const { p, stay, grasp, tick, saves } = game(true)
  grasp.begin(stay, p, 'keyboard')
  const first = grasp.active
  tick(3)
  grasp.fixture('drawer')
  grasp.take('coffee-placed', p)
  grasp.begin(stay, p, 'mouse')
  assert.equal(grasp.active, first)
  grasp.up('keyboard')
  tick(65)
  assert.equal(stay.drawer, false)
  assert.equal(stay.holding, null)
  assert.equal(saves.length, 1)
})
test('stepping out of reach before contact leaves a handle unchanged', () => {
  const { p, stay, grasp, tick, sounds, saves } = game()
  p.world.focusExtra = () => [{ id: 'drawer', pos: [p.view.x, p.view.y, 7], half: [0.3, 0.1, 0.1] }]
  grasp.fixture('drawer')
  tick(8)
  p.view.z = 12
  tick(35)
  assert.equal(stay.drawer, false)
  assert.equal(grasp.active, undefined)
  assert.deepEqual(sounds, [])
  assert.deepEqual(saves, [])
})
test('drawer, cupboard and Kaarna door change only at hand contact and stay put through withdrawal', () => {
  for (const [id, seconds] of [
    ['drawer', 0.77],
    ['cupboard', 0.88],
    ['door', 1.035],
  ]) {
    const { p, stay, grasp, tick, sounds, saves } = game()
    const before = Math.ceil(seconds * 0.4 * 60) - 1
    grasp.fixture(id)
    tick(before)
    assert.equal(stay[id], false)
    grasp.cancel(stay, p)
    tick(72)
    assert.equal(stay[id], false)
    assert.equal(saves.length, 0)
    assert.deepEqual(sounds, [])
    for (const open of [true, false]) {
      grasp.fixture(id)
      tick(before)
      assert.equal(stay[id], !open)
      tick(1)
      assert.equal(stay[id], open)
      grasp.cancel(stay, p)
      tick(80)
      assert.equal(stay[id], open)
      assert.equal(grasp.active, undefined)
    }
    assert.deepEqual(sounds, [
      [id, true],
      [id, false],
    ])
    assert.equal(saves.length, 2)
    assert.deepEqual(stay.notes, id === 'drawer' ? ['drawer'] : [])
  }
})
