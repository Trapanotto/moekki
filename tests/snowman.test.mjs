import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds, deckHeight } from '../game/grounds.ts'
import { Stay } from '../game/life.ts'
import { arrive } from '../game/evening.ts'
import { Man, Snowman, handful, sizes } from '../game/snowman.ts'

const grounds = new Grounds(),
  s = arrive()
const walk = (man, view, seconds, turn = 0) => {
  let way = 0
  for (let i = 0; i < seconds * 60; i++) {
    view.yaw += turn / 60
    view.x -= (Math.sin(view.yaw) * 2.4 * man.load) / 60
    view.z -= (Math.cos(view.yaw) * 2.4 * man.load) / 60
    way += man.step(1 / 60, grounds, s, view)?.way ?? 0
  }
  return way
}
const begun = () => {
  const man = new Snowman()
  Object.assign(man.ball, { x: -5, z: 19 })
  const view = { x: -5, z: 20.4, yaw: 0 }
  man.press(grounds, s, view)
  return { man, view }
}
test('the first ball lies in free snow within reach', () => {
  const { ball, target } = new Snowman()
  assert.equal(deckHeight(ball.x, ball.z), undefined)
  assert.ok(!grounds.blocked(ball.x, ball.z, s))
  assert.ok(target.range > 2.2)
})
test('a ball grows with the way it is rolled, and only then', () => {
  const { man, view } = begun()
  assert.ok(man.rolling)
  for (let i = 0; i < 120; i++) man.step(1 / 60, grounds, s, view)
  assert.equal(man.ball.r, handful)
  const way = walk(man, view, 3, 0.5)
  assert.ok(way > 3)
  assert.ok(Math.abs(man.ball.r - handful - way * 0.026) < 1e-6)
  assert.ok(man.load < 0.9)
  // Pushed, not pulled.
  const { x, z } = man.ball
  for (let i = 0; i < 30; i++) {
    view.x += Math.sin(view.yaw) / 60
    view.z += Math.cos(view.yaw) / 60
    man.step(1 / 60, grounds, s, view)
  }
  assert.ok(Math.hypot(man.ball.x - x, man.ball.z - z) < 0.12)
})
test('who runs away leaves the ball behind', () => {
  const { man, view } = begun()
  view.z += 4
  man.step(1 / 60, grounds, s, view)
  assert.equal(man.rolling, false)
  assert.equal(man.load, 1)
})
test('a small ball cannot be set down as a foot', () => {
  const { man, view } = begun()
  assert.equal(man.label(), 'Kugel loslassen')
  man.press(grounds, s, view)
  assert.deepEqual([man.level, man.rolling], [0, false])
  assert.equal(man.label(), 'Schneekugel rollen')
})
test('three balls, a face and a scarf make a snowman', () => {
  const stay = new Stay(),
    man = stay.snowman
  Object.assign(man.ball, { x: -5, z: 19, r: sizes[0] })
  const view = { x: -5, z: 20.4, yaw: 0 }
  assert.match(stay.label('snowman'), /Fuß/)
  stay.build(grounds, s, view)
  assert.equal(man.level, Man.base)
  assert.ok(man.box.w > 0)
  for (const r of [sizes[1], sizes[2]]) {
    const before = man.level
    stay.build(grounds, s, view)
    assert.ok(man.rolling && man.ball.r === handful)
    // The next ball never rolls into the ones that stand.
    walk(man, view, 0.5, 6)
    assert.ok(Math.hypot(man.ball.x - man.x, man.ball.z - man.z) >= sizes[0] + man.ball.r)
    Object.assign(man.ball, { x: man.x + 1.9, z: man.z, r })
    assert.equal(man.beside, false)
    Object.assign(man.ball, { x: man.x + 1.1 })
    assert.match(man.label(), /heben/)
    stay.build(grounds, s, view)
    assert.equal(man.level, before + 1)
    // Nothing else happens while it is lifted.
    assert.equal(man.label(), '')
    man.step(2, grounds, s, view)
  }
  assert.ok(!stay.notes.includes('snowman'))
  stay.build(grounds, s, view)
  assert.match(stay.build(grounds, s, view), /lumiukko/)
  assert.ok(stay.notes.includes('snowman'))
  assert.equal(stay.label('snowman'), '')
  assert.equal(stay.build(grounds, s, view), undefined)
  const again = Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), s).snowman
  assert.deepEqual([again.level, again.x, again.z, again.yaw], [man.level, man.x, man.z, man.yaw])
})
test('he does not block the way into the hut', () => {
  const man = new Snowman()
  Object.assign(man.ball, { x: 0.9, z: 5.4, r: sizes[0] })
  assert.match(man.press(grounds, s, { x: 0.9, z: 6.8, yaw: 0 }), /im Weg/)
  assert.equal(man.level, 0)
})
test('broken saves start over', () => {
  for (const raw of [undefined, 3, { level: 9 }, { level: 1.5 }, { level: 2, x: 900, z: 0, yaw: 0 }, { level: 1, x: 'a', z: 1, yaw: 0 }, { level: 0, ball: { x: 1, z: NaN, r: 0.2 } }]) {
    const man = Snowman.restore(raw)
    assert.equal(man.level, 0)
    assert.equal(man.ball.r, handful)
  }
})
