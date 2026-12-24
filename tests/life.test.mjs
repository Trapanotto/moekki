import test from 'node:test'
import assert from 'node:assert/strict'
import { arrive } from '../game/evening.ts'
import { Grounds, floor, eye } from '../game/grounds.ts'
import { winter, until } from '../game/almanac.ts'
import { Stay, helping, mealTime } from '../game/life.ts'
import { hutlines } from '../game/records.ts'
import { Player } from '../game/player.ts'

function visit(x = 0, z = 24) {
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  Object.assign(p.view, { x, y: floor(x, z) + eye, z, yaw: 0, pitch: -0.68 })
  return p
}

test('A complete polar day lasts an hour, with a morning and a midnight on day two', () => {
  assert.equal(winter(0).clock, '18:00')
  assert.equal(winter(900).day, 2)
  assert.equal(winter(900).midnight, 1)
  assert.equal(winter(2700).blue, 1)
  assert.equal(until(0, 9), 2250)
  assert.equal(until(0, 18), 3600)
  assert.equal(winter(3600).clock, '18:00')
})

test('Food simmers only on a lit hearth and each catch can only be used once', () => {
  const p = visit(),
    s = p.s
  const a = new Stay()
  a.cook(s, 1)
  assert.equal(a.dish, -1)
  s.fuel.hearth = 12
  a.cook(s, 1)
  assert.equal(a.dish, -1)
  s.fish = 2
  a.cook(s, 1)
  a.cook(s, 1)
  assert.equal(s.fish, 1)
  a.advance(s, 48)
  s.fuel.hearth = 0
  a.advance(s, 15)
  a.eat(s)
  assert.equal(a.dish, 1)
  assert.equal(a.simmer, 12)
  const restored = Stay.restore(a.serialize(), s)
  s.fuel.hearth = 10
  restored.advance(s, 10)
  restored.eat(s)
  assert.deepEqual(restored.notes, ['dinner'])
  assert.equal(restored.dish, -1)
})
test('A night in Kaarna advances heat, meals and daylight without losing belongings', () => {
  const a = new Stay(),
    s = arrive()
  s.fuel.hearth = 26
  s.lamp = true
  s.radio = 1
  s.heat = 68
  a.cook(s, 0)
  a.sleep(s, 'refuge', 9)
  a.eat(s)
  assert.deepEqual(a.notes, ['refuge', 'porridge'])
  assert.equal(winter(s.seconds).clock, '09:00')
  assert.equal(s.fuel.hearth, 0)
  assert.equal(s.heat, 12)
  assert.equal(s.radio, 0)
  assert.equal(s.lamp, false)
})
test('Setting down a half-full cup preserves its contents across a save and never duplicates coffee', () => {
  const a = new Stay(),
    p = visit(4.63, 0.78)
  Object.assign(p.view, { yaw: -1.12, pitch: -0.66 })
  Object.assign(p.s, { coffee: 2, held: 'coffee' })
  a.put(p)
  assert.equal(p.s.coffee, 0)
  assert.equal(a.placed.coffee.pos[1], 1.417)
  const b = Stay.restore(JSON.parse(JSON.stringify(a.serialize())), p.s)
  assert.equal(b.targets.length, 1)
  assert.match(b.locate('coffee', p), /Nähe/)
  p.view.z = 12
  assert.match(b.locate('coffee', p), /Norden/)
  b.pickup('coffee-placed', p)
  b.pickup('coffee-placed', p)
  assert.equal(p.s.coffee, 2)
  assert.equal(b.targets.length, 0)
  assert.equal(Stay.restore(a.serialize(), p.s).targets.length, 0)
})
test('A wood pile still fits the backpack capacity after another visit to the chopping block', () => {
  const a = new Stay(),
    p = visit()
  Object.assign(p.s, { wood: 3, held: 'wood' })
  a.put(p)
  assert.equal(p.s.wood, 2)
  p.s.wood = 4
  a.pickup('wood-placed', p)
  assert.ok(a.placed.wood)
  p.s.wood--
  a.pickup('wood-placed', p)
  assert.equal(p.s.wood, 4)
  assert.equal(a.targets.length, 0)
})
test('Invalid stay entries are skipped, valid gear and safe positions resume', () => {
  const p = visit(),
    a = Stay.restore(
      {
        anchor: { x: 3, z: 25, yaw: 0, pitch: 0.1 },
        gear: 'shoe',
        placed: {
          coffee: { pos: [1, 2, NaN], quantity: 1, yaw: 0 },
          wood: { quantity: 5, pos: [1, 2, 3], yaw: 0 },
        },
        notes: ['sleep', 'sleep', 'inherited', '__proto__'],
        dish: 5,
      },
      p.s,
    )
  assert.equal(a.targets.length, 0)
  assert.deepEqual(a.notes, ['sleep'])
  assert.equal(a.dish, -1)
  assert.ok(a.resume(p))
  assert.equal(p.travelMode, 'shoe')
  assert.equal(p.view.x, 3)
  a.anchor.z = -46
  assert.equal(a.resume(p), false)
  assert.equal(p.view.z, 25)
})

test('a meal is three spoonfuls, one after the other, within the time set aside for it', () => {
  assert.deepEqual(helping(0.3), { count: 0, share: 0 })
  const seen = new Set()
  let last = 0
  for (let t = 0.65; t < mealTime; t += 0.05) {
    const { count, share } = helping(t)
    assert.ok(share >= 0 && share <= 1)
    assert.ok(count + share >= last)
    last = count + share
    seen.add(count)
  }
  assert.deepEqual([...seen], [1, 2, 3])
  assert.equal(last, 4)
})

test('skin warmed in the sauna steams in the frost and cools down again', () => {
  const stay = new Stay()
  for (let i = 0; i < 60 * 30; i++) stay.bask(1 / 60, 1, false)
  assert.equal(stay.glow, 1)
  assert.ok(!stay.notes.includes('glow'))
  stay.bask(1 / 60, 0, true)
  assert.ok(stay.notes.includes('glow'))
  for (let i = 0; i < 60 * 80; i++) stay.bask(1 / 60, 0, true)
  assert.equal(stay.glow, 0)
})
test('tea in Kaarna keeps the hands busy, and the hut book remembers the winter', () => {
  const stay = new Stay()
  assert.match(stay.tea(), /Dose/)
  assert.equal(stay.meal, mealTime)
  assert.equal(stay.label('tea'), '')
  const before = hutlines(new Stay().records, []).length
  const lines = hutlines({ ...stay.records, lap: 150, stars: ['a', 'b'] }, ['refuge', 'tea'])
  assert.equal(lines.length, before + 4)
  assert.match(lines.at(-1), /2 Sternbilder/)
})
