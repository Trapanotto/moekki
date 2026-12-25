import test from 'node:test'
import assert from 'node:assert/strict'
import { Course, freshRecords, gates, landed, lapped, leapt, lines, reply, restoreRecords, sign, summary } from '../game/records.ts'
import { chapters } from '../game/library.ts'
import { isBoardwalk, route } from '../game/region.ts'
import { Grounds, dockX, eye, floor } from '../game/grounds.ts'
import { Player } from '../game/player.ts'
import { arrive, encode, restore } from '../game/evening.ts'
import { Stay, idea } from '../game/life.ts'
import { until } from '../game/almanac.ts'

const visitor = () => new Player(arrive(), new Grounds(), () => {}, () => {})

test('the catch book speaks up for a new species and for a longer fish only', () => {
  const r = freshRecords()
  assert.equal(landed(r, 'trout', 36), 'Neu im Fangbuch · Forelle · 36 cm')
  assert.equal(landed(r, 'trout', 33), undefined)
  assert.equal(landed(r, 'trout', 41), 'Deine längste Forelle · 41 cm')
  assert.deepEqual(r.fish.trout, [3, 41])
  assert.equal(summary(r), 'Fangbuch   3 Forellen, bis 41 cm')
})

test('jumps and laps keep their best mark, and the guest book takes one line a day', () => {
  const r = freshRecords()
  assert.equal(leapt(r, 2.8), undefined)
  assert.equal(leapt(r, 11.2), 'Erster Sprung · 11 m')
  assert.equal(leapt(r, 9), undefined)
  assert.equal(leapt(r, 14.1), 'Weitester Sprung · 14 m')
  assert.match(lapped(r, 72.4), /1:12$/)
  assert.doesNotMatch(lapped(r, 80), /Bestzeit/)
  assert.match(lapped(r, 65), /^Am Westhang.*Bestzeit 1:05$/)
  assert.match(lapped(r, 90, false), /^Am Ostufer angekommen · 1:30$/)
  assert.ok(sign(r, 2, '21:40', -14, 'Nordlicht'))
  assert.equal(r.log[0], 'Tag 2 · 21:40 · −14 °C · Nordlicht')
  assert.ok(!sign(r, 2, '22:10', -15, 'Bedeckt'))
  for (let day = 3; day < 14; day++) sign(r, day, '20:00', -10, 'Bedeckt')
  assert.equal(r.log.length, 8)
  assert.deepEqual(restoreRecords(JSON.parse(JSON.stringify(r))), r)
})

test('damaged records fall back to an empty book', () => {
  for (const raw of [null, 7, [], { fish: { trout: ['x', 3] }, jump: -4, lap: 'fast', log: [3, 'x'.repeat(200)] }])
    assert.deepEqual(restoreRecords(raw), freshRecords())
})

test('the timed trail runs both ways, needs every gate and forgets a rider who gets off', () => {
  const ride = (points, course = new Course()) => {
    const marks = []
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const n = Math.ceil(Math.hypot(u - x, v - z) / 0.2)
      for (let j = 0; j < n; j++) {
        const m = course.update(x + ((u - x) * j) / n, z + ((v - z) * j) / n, 12, 1 / 60)
        if (m) marks.push(m)
      }
    }
    return marks
  }
  // The part of the round between the two ends of the clock.
  const nearest = (g) => route[0].reduce((best, p, i) => (Math.hypot(p[0] - g.x, p[1] - g.z) < Math.hypot(route[0][best][0] - g.x, route[0][best][1] - g.z) ? i : best), 0)
  const timed = route[0].slice(nearest(gates[0]), nearest(gates[3]) + 1)
  const there = ride(timed),
    back = ride([...timed].reverse())
  for (const marks of [there, back]) {
    assert.equal(marks[0], 'start')
    assert.ok(marks[1] > 20 && marks[1] < 60, String(marks))
  }
  // Riding on after the finish is not another start. Coming back is.
  const end = timed.at(-1)
  assert.equal(ride([...timed, [end[0] + 30, end[1]]]).length, 2)
  assert.equal(ride([...timed, [end[0] + 30, end[1]], end, timed.at(-7)]).length, 3)
  const [a, , , d] = gates
  assert.deepEqual(ride([[a.x, a.z], [d.x, d.z]]), ['start'])
  const c = new Course()
  ride(timed.slice(0, 6), c)
  c.reset()
  assert.deepEqual(ride(timed.slice(6), c).filter((m) => m !== 'start'), [])
})

test('six chapters of a comfortable length lie on the shelf', () => {
  assert.equal(new Set(chapters.map((c) => c.title)).size, 6)
  for (const { text } of chapters) {
    const words = text.split(/\s+/).length
    assert.ok(words >= 58 && words <= 92, String(words))
  }
})

test('a boat is offered only where it lies, and comes home overnight', () => {
  const p = visitor()
  const [x, , z] = [dockX - 0.7, 0, -12.6]
  Object.assign(p.view, { x, z, y: floor(x, z) + eye, yaw: Math.PI / 2, pitch: -0.75 })
  assert.equal(p.focus(), 'boat')
  assert.match(p.label(), /Ins Boot/)
  const home = p.view.boat
  p.view.boat = [-6, -48, Math.PI]
  assert.match(p.label(), /noch an der Insel/)
  assert.match(p.interact(), /Nachbar/)
  assert.equal(p.view.mode, 'walk')
  p.returnBoat()
  assert.deepEqual(p.view.boat, home)
  assert.equal(p.label(), 'Ins Boot steigen')
})

test('the boat may land at the eastern jetty and wait there', () => {
  const p = visitor()
  Object.assign(p.view, { x: dockX - 0.7, z: -12.6, y: floor(dockX - 0.7, -12.6) + eye, yaw: Math.PI / 2, pitch: -0.75 })
  p.interact()
  for (let i = 0; i < 90; i++) p.update(1 / 60, false)
  assert.equal(p.view.mode, 'float')
  p.view.boat = [46.4, -11.8, 0]
  p.update(1 / 60, false)
  assert.equal(p.label(), 'Am Oststeg anlegen')
  p.interact()
  for (let i = 0; i < 90; i++) p.update(1 / 60, false)
  assert.equal(p.view.mode, 'walk')
  assert.ok(isBoardwalk(p.view.x, p.view.z))
  const [x, z] = p.view.boat
  p.view.yaw = Math.atan2(p.view.x - x, p.view.z - z)
  p.view.pitch = Math.atan2(0.52 - p.view.y, Math.hypot(p.view.x - x, p.view.z - z))
  assert.equal(p.label(), 'Ins Boot steigen')
  const berth = p.view.boat
  p.view.boat = [-10.25, -12.74, 0]
  assert.equal(p.focus(), undefined, 'no prompt over empty water')
  p.view.boat = berth
  p.interact()
  for (let i = 0; i < 90; i++) p.update(1 / 60, false)
  assert.equal(p.view.mode, 'float')
  // The direct way back ends at the home jetty, where the evening began.
  assert.match(p.label(), /Hüttensteg/)
  assert.match(p.interact(), /Noch einmal E/)
  p.interact()
  for (let i = 0; i < 90; i++) p.update(1 / 60, false)
  assert.ok(Math.hypot(p.view.x - dockX, p.view.z + 12.6) < 2)
  assert.equal(p.boatHere, true)
})

test('the trail calls out split times and the hosts answer the guest book twice', () => {
  const c = new Course(),
    splits = []
  const there = gates.map((g) => [g.x, g.z])
  c.update(...there[0], 9, 0.1)
  for (let i = 1; i < there.length; i++)
    for (let k = 1; k <= 200; k++) {
      const t = k / 200
      c.update(there[i - 1][0] * (1 - t) + there[i][0] * t, there[i - 1][1] * (1 - t) + there[i][1] * t, 9, 0.05)
      if (c.split) splits.push(c.split)
    }
  assert.deepEqual(splits, ['Moor', 'Hinter Kaarna'])
  const r = freshRecords()
  for (const day of [1, 2, 3]) sign(r, day, '18:00', -12, 'Bedeckt')
  assert.match(reply(r, 4)[0], /Kaffee/)
  sign(r, 4, '18:00', -12, 'Bedeckt')
  assert.deepEqual(reply(r, 5), [])
})

test('a running jump clears the bench at the end of the pier, a walk does not', () => {
  for (const jump of [false, true]) {
    const p = visitor()
    Object.assign(p.view, { x: dockX, z: -9.6, y: floor(dockX, -9.6) + eye, yaw: 0, pitch: 0 })
    p.keys.add('KeyW')
    p.keys.add('ShiftLeft')
    for (let i = 0; i < 240 && p.view.mode === 'walk'; i++) {
      if (jump && p.view.z < -11.9) p.jump()
      p.update(1 / 60, false)
    }
    assert.equal(p.view.mode, jump ? 'dip' : 'walk')
  }
})

test('coffee and a warm meal help against the cold water', () => {
  const swim = (meal) => {
    const p = visitor()
    if (meal) p.eat(0.4)
    Object.assign(p.view, { mode: 'dip', x: dockX + 6, z: -18 })
    for (let i = 0; i < 1200; i++) p.update(1 / 60, false)
    return p.chill
  }
  assert.ok(Math.abs(swim(true) / swim(false) - 0.6) < 0.02)
  const p = visitor()
  p.s.coffee = 2
  p.chill = 0.6
  p.interact('sip')
  for (let i = 0; i < 240; i++) p.update(1 / 60, false)
  assert.ok(p.chill < 0.35)
})

test('the diary leads on to the new pages once the wood is in', () => {
  const s = arrive(),
    stay = new Stay()
  assert.match(idea(s, stay), /Sauna/)
  s.memories.push('steam')
  for (const k of ['stocked', 'warmnight', 'haul']) stay.remember(k)
  assert.match(idea(s, stay), /Drei Arten/)
  stay.records.fish = { perch: [1, 30], trout: [1, 30], whitefish: [1, 30] }
  assert.match(idea(s, stay), /Sofa/)
  stay.remember('chapter')
  assert.match(idea(s, stay), /Leuchtturm/)
  stay.remember('logbook')
  assert.match(idea(s, stay), /Uhr/)
  const again = Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), s)
  assert.deepEqual(again.records, stay.records)
})

test('a stop at the far end opens the gate for the way back', () => {
  const course = new Course()
  const pass = (points, speed) => {
    const marks = []
    for (let i = 1; i < points.length; i++)
      for (let j = 0; j < 150; j++) {
        const at = (k) => points[i - 1][k] + ((points[i][k] - points[i - 1][k]) * j) / 150
        const m = course.update(at(0), at(1), speed, 1 / 60)
        if (m) marks.push(typeof m)
      }
    return marks
  }
  const there = gates.map((g) => [g.x, g.z])
  assert.deepEqual(pass([...there, there[3]], 9), ['string', 'number'])
  assert.deepEqual(pass([there[3], there[3]], 0), [])
  assert.deepEqual(pass([...there].reverse(), 9), ['string', 'number'])
})

test('an answer appears below the first line in the guest book', () => {
  const r = freshRecords()
  sign(r, 1, '19:00', -12, 'Schneefall', lines[1])
  assert.equal(r.log[0], 'Tag 1 · 19:00 · −12 °C · Schneefall · Der Kaffee war noch warm.')
  assert.deepEqual(reply(r, 1), [])
  assert.equal(reply(r, 2).length, 1)
  sign(r, 3, '19:00', -12, 'Klarer Himmel')
  assert.equal(r.log.length, 3)
  assert.match(r.log[1], /A\.$/)
  assert.deepEqual(reply(r, 4), [])
  for (const line of lines) assert.ok(('Tag 1000 · 19:00 · −30 °C · Klarer Himmel · ' + line).length < 90)
})

test('standing up never loses the fish on the hook', () => {
  const p = visitor()
  p.view.mode = 'pier'
  for (const phase of ['fight', 'reel']) {
    p.fishing.phase = phase
    assert.match(p.interact(), /Erst den Fisch/)
    assert.equal(p.label(), '')
    assert.equal(p.view.mode, 'pier')
  }
  p.fishing.phase = 'catch'
  p.interact()
  assert.equal(p.fishing.phase, 'release')
  assert.equal(p.view.mode, 'pier')
})

test('coffee from the evening before is cold and warms nobody', () => {
  const p = visitor()
  p.s.coffee = 2
  p.s.held = 'coffee'
  new Stay().sleep(p.s, 'sleep', 9)
  p.chill = 0.6
  p.interact('sip')
  for (let i = 0; i < 90; i++) p.update(1 / 60, false)
  assert.ok(p.chill > 0.5)
  assert.ok(!p.s.memories.includes('coffee'))
  assert.ok(restore(encode(p.s)))
})

test('a night in Kaarna leaves the firewood by the lake alone', () => {
  const s = arrive(),
    stay = new Stay()
  Object.assign(s, { rack: 9 })
  s.fuel.hearth = 100
  stay.sleep(s, 'refuge', 9)
  assert.equal(s.rack, 9)
  // A rest from the evening until the next evening includes a night, a nap
  // from noon does not.
  for (const [hour, counts] of [
    [20, true],
    [12, false],
  ]) {
    const v = arrive(),
      rest = new Stay()
    v.seconds += until(rest.time(v), hour)
    rest.sleep(v, 'refuge', 18)
    assert.equal(rest.notes.includes('refuge'), counts, String(hour))
  }
  const evening = new Stay()
  evening.sleep(arrive(), 'sleep', 18)
  assert.ok(!evening.notes.includes('sleep'))
})

test('the visitor can pour water from the sauna bench', () => {
  const p = visitor()
  Object.assign(p.s, { heat: 70, water: 2 })
  p.view.mode = 'bench'
  for (let i = 0; i < 120; i++) p.update(1 / 60, false)
  p.interact('ladle')
  for (let i = 0; i < 150; i++) p.update(1 / 60, false)
  assert.equal(p.s.water, 1)
  assert.equal(p.view.mode, 'bench')
  assert.ok(p.s.memories.includes('steam'))
})
