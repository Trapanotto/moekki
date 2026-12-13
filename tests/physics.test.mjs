import assert from 'node:assert/strict'
import test from 'node:test'
import { arrive, slots } from '../game/evening.ts'
import { floor, eye, Grounds } from '../game/grounds.ts'
import { Player } from '../game/player.ts'
import { Stay } from '../game/life.ts'
import { weight } from '../game/physics.ts'

function visit(x = -6, z = 8, yaw = 0, pitch = -0.76) {
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  Object.assign(p.view, { x, y: floor(x, z) + eye, z, yaw, pitch })
  const stay = new Stay()
  const sounds = []
  function frame(count = 1, s = stay, dt = 1 / 60) {
    for (let i = 0; i < count; i++) s.physics(p, dt, (...e) => sounds.push(e))
  }
  function equip(k, n = 1) {
    p.s.lamp = k === 'lamp'
    p.s.held = p.s.lamp ? null : k
    if (!p.s.lamp) p.s[k] = n
  }
  return { p, stay, frame, sounds, equip }
}
const save = (s) => JSON.parse(JSON.stringify(s.serialize()))

test('all four objects can be held, dropped, settled, saved and retrieved without changing their contents', () => {
  for (const k of slots) {
    const { p, stay, frame, sounds, equip } = visit()
    equip(k, 2)
    assert.equal(stay.startHold(p), undefined)
    assert.equal(stay.holding, k)
    assert.equal(stay.targets.length, 0)
    assert.equal(p.equipped, null)
    assert.equal(stay.placed[k].quantity, k === 'wood' || k === 'lamp' ? 1 : 2)
    const obj = stay.placed[k],
      y = obj.pos[1]
    stay.release(p)
    frame(8)
    assert.ok(obj.pos[1] < y && obj.velocity[1] < -1)
    assert.equal(stay.targets.length, 1)
    frame(180)
    assert.equal(obj.pos[1], floor(obj.pos[0], obj.pos[2]))
    assert.deepEqual(obj.velocity, [0, 0, 0])
    assert.equal(obj.pitch, 0)
    assert.equal(obj.roll, 0)
    assert.ok(sounds.some(([slot, material, speed]) => slot === k && material === 'snow' && speed > 1))
    assert.ok(sounds.length <= 2)
    const next = Stay.restore(save(stay), p.s)
    frame(3, next)
    assert.deepEqual(next.placed, stay.placed)
    if (k === 'wood')
      assert.equal(next.locate(k, p), '') // another log is still in the pack
    else assert.match(next.locate(k, p), /Nähe/)
    next.pickup(k + '-placed', p)
    next.pickup(k + '-placed', p)
    assert.equal(p.equipped, k)
    if (k !== 'lamp') assert.equal(p.s[k], 2)
    assert.equal(next.targets.length, 0)
  }
})

test('cancelling a grip restores either inventory or the previous resting place', () => {
  const { p, stay, equip, frame } = visit()
  equip('water', 3)
  stay.startHold(p)
  assert.ok(stay.cancelHold(p))
  assert.equal(p.s.water, 3)
  assert.equal(stay.placed.water, undefined)
  stay.put(p)
  const where = [...stay.placed.water.pos]
  assert.equal(stay.startHold(p, 'water-placed'), undefined)
  stay.drag(p, [-5, 1.5, 7.66], 0.85)
  frame(50)
  assert.ok(Math.abs(stay.placed.water.yaw - 0.85) < 0.01)
  assert.ok(stay.cancelHold(p))
  frame(2)
  assert.deepEqual(stay.placed.water.pos, where)
  assert.equal(p.s.water, 0)
  assert.equal(stay.cancelHold(p), false)
  assert.equal(stay.holding, null)
})

test('a full bucket reacts less to the same impulse; the log rocks then rests without drifting', () => {
  const speed = (k, n) => {
    const { p, stay, equip, frame } = visit()
    equip(k, n)
    stay.put(p)
    assert.ok(stay.push(k + '-placed', [0, 0, -0.93]))
    const obj = stay.placed[k],
      v = -obj.velocity[2]
    assert.ok(Math.abs(v * weight(k, n) - 0.93) < 1e-8)
    frame(6)
    if (k === 'wood') assert.ok(Math.abs(obj.pitch) > 0.01)
    frame(250)
    const settled = save(stay)
    frame(90)
    assert.deepEqual(save(stay), settled)
    return v
  }
  assert.ok(speed('coffee', 2) > speed('wood', 1))
  assert.ok(speed('water', 1) > speed('water', 3))
})

test('free placement follows the aim between plates and a journal and clears the tabletop during dragging', () => {
  for (const k of ['coffee', 'water', 'lamp']) {
    const { p, stay, equip, frame } = visit(4.63, 0.78, -1.12, -0.66)
    equip(k, 3)
    const dest = stay.destination(p, k)
    assert.ok(Array.isArray(dest), k)
    assert.equal(dest[1], 1.417)
    assert.ok(Math.hypot(dest[0] - 5.84, dest[2] - 0.15) > 0.199)
    assert.ok(Math.hypot(dest[0] - 5.419, dest[2] - 0.002) > 0.246)
    assert.equal(stay.startHold(p), undefined)
    stay.drag(p, dest)
    frame(36)
    stay.release(p)
    frame(160)
    const [a, y, b] = stay.placed[k].pos
    assert.ok(Math.hypot(a - dest[0], b - dest[2]) < 0.01, k)
    assert.equal(y, 1.417)
  }
})

test('an item beneath the table cannot rise through the top or pass through its legs', () => {
  const { p, frame } = visit(4.61, 0.1)
  const s = Stay.restore({ placed: { coffee: { pos: [5.84, 0.54, 0.15], yaw: 0, quantity: 3 } } }, p.s)
  frame(1, s)
  s.startHold(p, 'coffee-placed')
  s.drag(p, [5.84, 1.9, 0.15])
  frame(30, s)
  assert.ok(s.placed.coffee.pos[1] + 0.116 <= 1.333001)
  s.drag(p, [5.84, 0.54, 0.15])
  frame(36, s)
  s.drag(p, [5.284, 0.54, 0.47])
  frame(36, s)
  const [x, , z] = s.placed.coffee.pos
  assert.ok(Math.abs(x - 5.284) > 0.14 || Math.abs(z - 0.47) > 0.14)
})

test('walls stop a drag and a fast throw; the hands let go when out of reach', () => {
  const { p, stay, equip, frame, sounds } = visit()
  p.world.add(-6, 6.86, 5, 0.2)
  equip('coffee', 2)
  assert.equal(stay.startHold(p), undefined)
  stay.drag(p, [-6, 1.12, 5.95])
  frame(65)
  assert.ok(stay.placed.coffee.pos[2] > 7.16)
  assert.equal(sounds.filter((e) => e[1] === 'wall').length, 1)
  stay.release(p, [0, 0, -90])
  frame(1)
  assert.ok(stay.placed.coffee.pos[2] > 7.16)
  assert.equal(stay.startHold(p, 'coffee-placed'), undefined)
  p.view.z = 16
  frame(180)
  assert.equal(stay.holding, null)
  assert.equal(stay.targets.length, 1)
  assert.equal(p.s.coffee, 0)
})

test('impacts transfer motion between a log and a mug without overlapping them', () => {
  const { p, frame, sounds } = visit(4, 0.1)
  const s = Stay.restore(
    {
      placed: {
        coffee: { pos: [4, 0.54, -0.5], quantity: 2, yaw: 0 },
        wood: { pos: [4, 0.54, 0.1], quantity: 1, yaw: 0 },
      },
    },
    p.s,
  )
  assert.ok(s.push('wood', [0, 0, -1.34]))
  for (let i = 0; i < 150; i++) {
    frame(1, s)
    assert.ok(s.placed.wood.pos[2] - s.placed.coffee.pos[2] > 0.305)
  }
  assert.ok(sounds.some((e) => e[1] === 'item'))
  assert.ok(s.placed.coffee.pos[2] < -0.6)
})

test('a saved drag drops on load, invalid vectors are ignored and recovery from inside walls preserves inventory', () => {
  const { p, stay, frame, equip } = visit()
  equip('coffee', 3)
  stay.startHold(p)
  const copy = save(stay)
  copy.placed.coffee.velocity = [0, Infinity, '!']
  const old = Stay.restore(copy, p.s)
  assert.equal(old.holding, null)
  assert.deepEqual(old.placed.coffee.velocity, [0, 0, 0])
  assert.equal(old.push('coffee', [0, NaN, 0]), false)
  frame(180, old)
  const [x, y, z] = old.placed.coffee.pos
  assert.equal(y, floor(x, z))
  p.world.add(x, z, 0.2, 0.2)
  frame(2, old)
  const q = old.placed.coffee.pos
  assert.equal(p.world.blocked(q[0], q[2], p.s), false)
  old.pickup('coffee-placed', p)
  assert.equal(p.s.coffee, 3)
})
