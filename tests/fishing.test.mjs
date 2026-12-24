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
  // Give line whenever the fish runs, as the prompt asks.
  const land = () => {
    for (let i = 0; i < 1800 && game.phase === 'fight'; i++) {
      game.reeling = !game.running
      tick(1)
    }
    game.reeling = false
  }
  return { game, tick, land, events }
}

test('a patient fight lands one fish and the hands release it automatically', () => {
  const { game, tick, land, events } = outing()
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
  tick(239)
  game.press()
  game.press()
  assert.equal(game.phase, 'fight')
  assert.deepEqual(events, ['cast', 'bite'])
  land()
  events.splice(0, events.length, ...events.filter((e) => e !== 'run'))
  tick(131)
  assert.equal(game.phase, 'reel')
  assert.deepEqual(events, ['cast', 'bite'])
  tick(1)
  assert.equal(game.phase, 'catch')
  tick(18 * 60)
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
  const { game, land, events } = outing()
  game.press()
  game.update(10)
  assert.equal(game.phase, 'wait')
  assert.equal(game.afloat, 8.4)
  game.update(5)
  assert.equal(game.phase, 'bite')
  game.press()
  land()
  game.update(2.4)
  assert.equal(game.phase, 'catch')
  game.press()
  assert.equal(game.phase, 'release')
  game.update(2)
  assert.equal(game.active, false)
  assert.deepEqual(
    events.filter((e) => e !== 'run'),
    ['cast', 'bite', 'miss', 'bite', 'catch', 'release'],
  )
})

test('cranking against every run snaps the line and a slack line lets the fish go', () => {
  for (const [reeling, lost] of [
    [true, 'snap'],
    [false, 'slip'],
  ]) {
    const { game, tick, events } = outing()
    game.press()
    game.update(6)
    assert.equal(game.phase, 'bite')
    game.press()
    game.reeling = reeling
    for (let i = 0; i < 1200 && game.phase === 'fight'; i++) {
      tick(1)
      assert.ok(game.tension >= 0 && game.tension < 1.05 && game.line <= 1)
    }
    assert.equal(game.phase, 'lost')
    assert.equal(events.at(-1), lost)
    tick(120)
    assert.equal(game.active, false)
    assert.ok(!events.includes('catch'))
  }
})

test('every species and size can be landed by giving line during its runs', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const times = []
  for (let n = 0; n < 60; n++) {
    const game = new Fishing(() => {}, random)
    game.conditions(n % 24, (n % 5) / 4, n % 4)
    game.press(n % 2 ? 'jetty' : 'pier')
    for (let i = 0; i < 1800 && game.phase !== 'bite'; i++) game.update(1 / 60)
    game.press()
    let seconds = 0,
      wait = 0
    while (game.phase === 'fight' && seconds < 60) {
      // A human needs a quarter of a second to answer a run.
      wait = game.running ? wait + 1 / 60 : 0
      game.reeling = wait < 0.25 && !game.running ? game.tension < 0.9 : wait > 0 && wait < 0.25
      game.update(1 / 60)
      seconds += 1 / 60
    }
    assert.equal(game.phase, 'reel', game.kind + ' ' + game.length)
    times.push(seconds)
  }
  assert.ok(Math.min(...times) > 3 && Math.max(...times) < 25, String([Math.min(...times), Math.max(...times)]))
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
