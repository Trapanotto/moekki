import test from 'node:test'
import assert from 'node:assert/strict'
import { act, arrive, bank, cosy, encode, prompt, rackSize, restore, stack, tick, unload, yardSize } from '../game/evening.ts'
import { Stay, bedside, idea } from '../game/life.ts'
import { hour } from '../game/almanac.ts'
import { Grounds, homes } from '../game/grounds.ts'
import { points } from '../game/life.ts'

test('the chopping block runs dry until rounds are hauled home', () => {
  const s = arrive()
  s.rounds = 1
  act(s, 'chop')
  assert.equal(s.wood, 2)
  assert.equal(s.rounds, 0)
  assert.match(act(s, 'chop').message, /Axt/)
  assert.equal(s.wood, 2)
  assert.doesNotMatch(prompt(s, 'chop'), /spalten/)
  s.load = 6
  s.rounds = yardSize - 2
  assert.equal(unload(s), 2)
  assert.equal(s.load, 4)
  assert.equal(unload(s), 0)
})
test('billets move between arms and rack without being lost or doubled', () => {
  const s = arrive()
  s.rack = rackSize - 3
  s.wood = 4
  s.held = 'wood'
  stack(s)
  assert.deepEqual([s.rack, s.wood, s.held], [rackSize, 1, 'wood'])
  assert.match(stack(s), /voll/)
  s.wood = 0
  s.held = null
  stack(s)
  assert.deepEqual([s.rack, s.wood, s.held], [rackSize - 4, 4, 'wood'])
  s.rack = s.wood = 0
  assert.match(stack(s), /leer/)
})
test('the cabin warms by the fire, cools without it, and an open door is colder', () => {
  const s = arrive()
  s.fuel.hearth = 150
  tick(s, 150)
  assert.ok(s.warmth > 20)
  const open = structuredClone(s)
  open.door.cabin = true
  tick(s, 200)
  tick(open, 200)
  assert.ok(s.warmth > 13 && open.warmth < 5)
  // Large steps give the same result as many small ones.
  const a = arrive()
  a.fuel.hearth = 5.6
  const b = structuredClone(a)
  tick(a, 11)
  for (let i = 0; i < 660; i++) tick(b, 1 / 60)
  assert.ok(Math.abs(a.warmth - b.warmth) < 1e-7)
})
test('a full rack lasts the night, an empty one leaves a cold morning', () => {
  const night = (rack, fuel) => {
    const s = arrive(),
      stay = new Stay()
    Object.assign(s, { rack, warmth: 22 })
    s.fuel.hearth = fuel
    const promise = bedside(s, stay.time(s))
    stay.sleep(s, 'sleep', 9)
    return { s, stay, promise }
  }
  const good = night(10, 150)
  assert.equal(good.stay.woke, 'warm')
  assert.ok(good.s.warmth >= cosy && good.s.fuel.hearth <= 330 && good.s.rack === 0)
  assert.ok(good.stay.notes.includes('warmnight'))
  assert.match(good.promise, /bis zum Morgen/)
  assert.equal(night(14, 150).s.rack, 4)
  const bad = night(2, 150)
  assert.equal(bad.stay.woke, 'cold')
  assert.match(bad.promise, /22:00/)
  // Billets in the rack do not light themselves.
  const unlit = night(14, 0)
  assert.equal(unlit.s.rack, 14)
  assert.equal(unlit.stay.woke, 'unlit')
  const s = arrive()
  s.fuel.hearth = 100
  assert.equal(bank(s, 50), 0)
  assert.ok(15 * hour <= 150 + 10 * 225)
})
test('older saves receive a small store and damaged ones are refused', () => {
  const s = arrive()
  Object.assign(s, { rack: 7, rounds: 3, load: 2, warmth: 17.5 })
  assert.deepEqual(restore(encode(s)), s)
  const old = structuredClone(s)
  for (const k of ['rack', 'rounds', 'load', 'warmth']) delete old[k]
  assert.equal(restore(encode(old)).rounds, 5)
  for (const bad of [{ rack: 15 }, { rounds: -1 }, { load: 2.5 }, { warmth: 90 }])
    assert.equal(restore(encode({ ...s, ...bad })), null)
})
test('the rack is reachable from inside and the diary names the next need', () => {
  const world = new Grounds(),
    s = arrive()
  world.focusExtra = () => points
  const { pos } = points.find((p) => p.id === 'rack')
  const x = 3.4,
    z = -0.4,
    y = homes.cabin.floor + 1.65
  const yaw = Math.atan2(x - pos[0], z - pos[2]),
    pitch = Math.atan2(pos[1] - y, Math.hypot(x - pos[0], z - pos[2]))
  assert.equal(world.aim(s, x, y, z, yaw, pitch), 'rack')
  const stay = new Stay()
  s.memories.push('steam')
  assert.match(idea(s, stay), /Holzkorb/)
  s.load = 3
  assert.match(idea(s, stay), /Hackklotz/)
  Object.assign(s, { load: 0, rounds: 0 })
  assert.match(idea(s, stay), /Wald/)
})
