import test from 'node:test'
import assert from 'node:assert/strict'
import { Course, freshRecords, gates, landed, lapped, leapt, restoreRecords, sign, summary } from '../game/records.ts'
import { chapters } from '../game/library.ts'
import { route } from '../game/region.ts'
import { Grounds, dockX, eye, floor } from '../game/grounds.ts'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { Stay, idea } from '../game/life.ts'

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
  assert.equal(leapt(r, 11.2), 'Sprung · 11 m')
  assert.equal(leapt(r, 9), 'Sprung · 9 m')
  assert.equal(leapt(r, 14.1), 'Weitester Sprung · 14 m')
  assert.match(lapped(r, 72.4), /1:12$/)
  assert.doesNotMatch(lapped(r, 80), /Bestzeit/)
  assert.match(lapped(r, 65), /^Bestzeit.*1:05$/)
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
  const there = ride(route[0]),
    back = ride([...route[0]].reverse())
  for (const marks of [there, back]) {
    assert.equal(marks[0], 'start')
    assert.ok(marks[1] > 20 && marks[1] < 60, String(marks))
  }
  // Riding on after the finish is not another start. Coming back is.
  const end = route[0].at(-1)
  assert.equal(ride([...route[0], [end[0] + 30, end[1]]]).length, 2)
  assert.equal(ride([...route[0], [end[0] + 30, end[1]], end, route[0].at(-3)]).length, 3)
  const [a, , , d] = gates
  assert.deepEqual(ride([[a.x, a.z], [d.x, d.z]]), ['start'])
  const c = new Course()
  ride(route[0].slice(0, 6), c)
  c.reset()
  assert.deepEqual(ride(route[0].slice(6), c).filter((m) => m !== 'start'), [])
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
