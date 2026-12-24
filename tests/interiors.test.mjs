import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds, floor } from '../game/grounds.ts'
import { houseAt, inward, obstruct, outward, personAt, plans, street, swing, visiting, within } from '../game/interiors.ts'
import { arrive } from '../game/evening.ts'
import { Stay } from '../game/life.ts'
import { callAt, houses, sill, wallDistance, firs, visits } from '../game/village.ts'

const s = arrive()
const grounds = new Grounds()
for (const plan of plans.values()) obstruct(grounds, plan)
// Everything a visitor can walk to, starting on the doorstep.
function reach(plan) {
  const step = 0.1,
    { house: h, door } = plan
  const key = (i, j) => i + ',' + j
  const start = [0, 12]
  const at = ([i, j]) => [door.u + i * step, door.v + j * step]
  const seen = new Map([[key(...start), at(start)]])
  const queue = [start]
  while (queue.length) {
    const [i, j] = queue.pop()
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [i + a, j + b],
        k = key(...next)
      if (seen.has(k)) continue
      const [u, v] = at(next)
      if (v > door.v + 1.4 || Math.abs(u - door.u) > 12) continue
      if (grounds.blocked(...outward(h, u, v), s)) continue
      seen.set(k, [u, v])
      queue.push(next)
    }
  }
  return [...seen.values()]
}
const homes = houses.filter((h) => h.kind !== 'barn')
test('every house but the barns has rooms, people or a purpose', () => {
  assert.equal(plans.size, homes.length)
  for (const h of homes) assert.ok(plans.has(h.id), h.id)
})
test('a closed door keeps everybody out and an open one leads to all residents', () => {
  for (const plan of plans.values()) {
    const { id } = plan.house
    const inside = (list) => list.filter(([u, v]) => plan.rooms.some((r) => u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1))
    swing(undefined)
    assert.equal(inside(reach(plan)).length, 0, id + ' leaks')
    swing(id)
    const free = inside(reach(plan))
    assert.ok(free.length > 100, id + ' ' + free.length)
    const [x, z] = outward(plan.house, ...free[0])
    assert.equal(houseAt(x, z)?.house.id, id)
    assert.ok(Math.abs(floor(x, z) - plan.house.y - sill) < 0.03, id + ' floor')
    for (const target of within(id)) {
      const [u, v] = inward(plan.house, target.pos[0], target.pos[2])
      const near = Math.min(...free.map(([a, b]) => Math.hypot(a - u, b - v)))
      assert.ok(near < target.range - 0.5, `${id} ${target.id} ${near.toFixed(2)}`)
    }
  }
  swing(undefined)
})
test('one can leave again with the door closed behind', () => {
  const stay = new Stay()
  for (const v of visits.filter((v) => v.id !== 'visit-post')) {
    const id = v.id === 'visit-posti' ? 'post' : v.id.slice(6)
    const plan = plans.get(id)
    const inn = outward(plan.house, plan.door.u, plan.door.v - 1.2)
    stay.doors(...inn, 0.016)
    assert.equal(stay.inside, id)
    assert.equal(stay.label(v.id), 'Tür öffnen')
    stay.enter(v.id, ...inn)
    assert.equal(visiting.open, id)
    assert.equal(stay.label(v.id), 'Tür schließen')
    // Nobody shuts the door on their own shoulder.
    const frame = outward(plan.house, plan.door.u, plan.door.v - 0.08)
    stay.enter(v.id, ...frame)
    assert.equal(visiting.open, id)
    const out = outward(plan.house, plan.door.u, plan.door.v + 9)
    assert.equal(stay.doors(...out, 0.016), 'shut')
    assert.equal(visiting.open, undefined)
  }
})
test('a knock is answered before the door opens', () => {
  const stay = new Stay(),
    plan = plans.get('maki')
  const at = outward(plan.house, plan.door.u, plan.door.v + 1)
  const said = stay.enter('visit-maki', ...at)
  assert.equal(said.sound, 'knock')
  assert.ok(said.line)
  assert.equal(visiting.open, undefined)
  let opened
  for (let i = 0; i < 90; i++) opened ??= stay.doors(...at, 1 / 60)
  assert.equal(opened, 'open')
  assert.equal(visiting.open, 'maki')
  swing(undefined)
})
test('everybody has something to say, and the first talk is remembered', () => {
  const stay = new Stay()
  for (const id of plans.keys())
    for (const t of within(id).filter((t) => t.id.startsWith('guest-'))) {
      assert.ok(personAt(t.id)?.person.name, t.id)
      assert.ok(stay.label(t.id).startsWith('Mit '))
      assert.ok(stay.talkTo(t.id)?.line, t.id)
    }
  street.forEach((_, i) => assert.ok(stay.talkTo('guest-street-' + i).line))
  for (const n of ['niemela', 'aho', 'rantala', 'neighbours']) assert.ok(stay.notes.includes(n), n)
  assert.ok(callAt('visit-posti'))
})
test('no fir grows into a house', () => {
  for (const [x, z, h] of firs) assert.ok(wallDistance(x, z) > 0.24 * h, `${x},${z}`)
})
