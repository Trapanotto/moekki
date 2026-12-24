import assert from 'node:assert/strict'
import test from 'node:test'
import { Stay } from '../game/life.ts'
import { arrive, tick } from '../game/evening.ts'
import { winter } from '../game/almanac.ts'
import { BootSnow, printLimit } from '../game/thaw.ts'

test('Calendar speed leaves cooking, fuel, and hand actions in real time, including after reload', () => {
  const a = new Stay(),
    s = arrive()
  s.fuel.hearth = 90
  a.glovesOff = true
  a.cook(s, 0)
  a.advance(s, 12, 0.25)
  tick(s, 12)
  assert.equal(a.time(s), 3)
  assert.equal(a.simmer, 12)
  const b = Stay.restore(JSON.parse(JSON.stringify(a.serialize())), s)
  assert.equal(b.time(s), 3)
  assert.equal(b.glovesOff, true)
  b.advance(s, 10)
  tick(s, 10)
  assert.equal(b.time(s), 13)
  assert.equal(b.simmer, 22)
  b.sleep(s, 'sleep', 9)
  assert.equal(winter(b.time(s)).clock, '09:00')
  assert.equal(winter(b.time(s)).day, 2)
  assert.equal(Stay.restore({ lag: 9e8, glovesOff: 'no' }, s).time(s), s.seconds)
})
test('Stirring needs heat and ingredients, one fish serves one supper', () => {
  const a = new Stay(),
    s = arrive()
  s.fish = 1
  s.fuel.hearth = 60
  a.cook(s, 1)
  a.cook(s, 1)
  assert.equal(s.fish, 0)
  a.advance(s, 19.75)
  s.fuel.hearth = 0
  a.stir(s)
  assert.equal(a.simmer, 19.75)
  s.fuel.hearth = 2
  a.stir(s)
  assert.equal(a.simmer, 22)
  a.eat(s)
  a.stir(s)
  assert.equal(a.simmer, 0)
  assert.equal(a.dish, -1)
  assert.deepEqual(a.notes, ['stir', 'dinner'])
})
test('Each boot carries powder separately and loses it on the porch, floor warmth speeds drying', () => {
  const b = new BootSnow()
  assert.equal(b.step(4, 2, 0, true, true, 1), 0)
  b.step(4, 6, 0, true, false, 0.6)
  b.step(4, 3, 0, true, true, 0.6)
  assert.equal(b.prints.length, 0)
  assert.equal(b.step(4, 2, 0, false, true, 0), 0)
  const mass = b.step(4, 1.7, 0, true, true, 0)
  assert.ok(mass > 0 && mass < 0.8)
  assert.ok(b.step(4, 1.3, 0, true, true, 0) < mass)
  for (let i = 0; i < 35; i++) {
    b.step(4, 6, 0, true, false, 0.6)
    b.step(4, 1.7, 0, true, true, 0)
  }
  assert.equal(b.prints.length, printLimit)
  b.step(-12.6, -2.3, 0, true, true, 0)
  b.advance(40, { hearth: 70, kiuas: 0, pit: 0 })
  assert.equal(b.prints.length, 1)
  assert.equal(b.prints[0].room, 'sauna')
  b.advance(90, { hearth: 0, kiuas: 0, pit: 0 })
  assert.equal(b.prints.length, 0)
})
