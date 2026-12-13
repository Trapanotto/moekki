import assert from 'node:assert/strict'
import test from 'node:test'
import { Fishing } from '../game/fishing.ts'

function outing() {
  const events = []
  // The midpoint of the wait distribution is 4.4 seconds in calm weather.
  const game = new Fishing(
    (event) => events.push(event),
    () => 0.5,
  )
  const tick = (n) => {
    for (let i = 0; i < n; i++) game.update(1 / 60)
  }
  return { game, tick, events }
}

test('one press during a bite lands one fish and the hands release it automatically', () => {
  const { game, tick, events } = outing()
  assert.equal(game.active, false)
  assert.match(game.label(), /R · .*auswerfen/)
  game.press()
  game.press()
  tick(96)
  assert.equal(game.phase, 'wait')
  assert.equal(game.active, true)
  tick(264)
  assert.equal(game.phase, 'bite')
  assert.match(game.label(), /Biss/)
  tick(359)
  game.press()
  game.press()
  tick(131)
  assert.equal(game.phase, 'reel')
  assert.deepEqual(events, ['cast', 'bite'])
  tick(1)
  assert.equal(game.phase, 'catch')
  tick(228)
  assert.equal(game.phase, 'release')
  tick(53)
  assert.equal(events.at(-1), 'catch')
  tick(1)
  assert.equal(events.at(-1), 'release')
  tick(42)
  assert.equal(game.active, false)
  assert.deepEqual(events, ['cast', 'bite', 'catch', 'release'])
})

test('an unattended float attracts another bite without a new cast', () => {
  const { game, events } = outing()
  game.press()
  game.update(12)
  assert.equal(game.phase, 'wait')
  assert.equal(game.afloat, 10.4)
  game.update(5)
  assert.equal(game.phase, 'bite')
  game.press()
  game.update(2.4)
  assert.equal(game.phase, 'catch')
  game.press()
  assert.equal(game.phase, 'release')
  game.update(2)
  assert.equal(game.active, false)
  assert.deepEqual(events, ['cast', 'bite', 'miss', 'bite', 'catch', 'release'])
})

test('reeling in before a bite retrieves the empty line and allows an immediate recast', () => {
  const { game, events } = outing()
  game.press()
  game.update(4)
  game.press()
  assert.equal(game.phase, 'empty')
  game.update(1.5)
  assert.equal(game.active, false)
  game.press()
  game.update(6)
  assert.deepEqual(events, ['cast', 'miss', 'cast', 'bite'])
})

test('leaving the pier cancels the gesture and all pending events at every stage', () => {
  for (const seconds of [0, 3, 6, 6.2, 8.5, 12.3]) {
    const { game, events } = outing()
    game.press()
    game.update(Math.min(seconds, 6))
    if (seconds > 6) {
      game.press()
      game.update(seconds - 6)
    }
    const recorded = events.slice()
    game.reset()
    game.update(20)
    assert.deepEqual(events, recorded)
    assert.equal(game.active, false)
    assert.equal(game.progress, 0)
    assert.equal(game.afloat, 0)
  }
})
