import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds, deckHeight, eye, floor, homes } from '../game/grounds.ts'
import { Stay, idea, points } from '../game/life.ts'
import { arrive } from '../game/evening.ts'
import { Visit, elf, patience, shy, step, steps, tonttuTarget } from '../game/tonttu.ts'

const cooked = (dish) => {
  const stay = new Stay(),
    s = arrive()
  stay.dish = dish
  stay.simmer = 22
  return { stay, s, said: stay.eat(s) }
}
test('a second bowl of porridge is kept for the elf, but no soup', () => {
  assert.equal(new Stay().label('tonttu'), '')
  assert.equal(cooked(1).stay.tonttu, Visit.none)
  const { stay, s, said } = cooked(0)
  assert.equal(stay.tonttu, Visit.saved)
  assert.match(said, /Saunatonttu/)
  assert.match(stay.label('tonttu'), /hinstellen/)
  s.warmth = 20
  s.fuel.hearth = 100
  s.wood = 4
  assert.match(idea(s, stay), /Schwelle der Sauna/)
})
test('he comes only after a while and when nobody is near', () => {
  const { stay, s } = cooked(0)
  assert.match(stay.elfin(s), /Butter/)
  assert.equal(stay.tonttu, Visit.out)
  assert.deepEqual([stay.pass.thing, stay.pass.give], ['bowl', true])
  const far = step.x + shy + 1
  assert.equal(stay.haunt(s, far, step.z), false)
  s.seconds += patience + 1
  assert.equal(stay.haunt(s, step.x + 2, step.z), false)
  assert.match(stay.elfin(s), /unberührt/)
  assert.equal(stay.haunt(s, far, step.z), true)
  assert.equal(elf.now, Visit.been)
  assert.equal(stay.haunt(s, far, step.z), false)
  assert.ok(!stay.notes.includes('tonttu'))
  assert.match(stay.elfin(s), /Rentier/)
  assert.ok(stay.notes.includes('tonttu'))
  assert.equal(stay.elfin(s), undefined)
  assert.equal(stay.label('tonttu'), '')
  // The next porridge is for the guest alone.
  stay.dish = 0
  stay.simmer = 22
  assert.doesNotMatch(stay.eat(s), /tonttu/)
  assert.equal(stay.tonttu, Visit.thanked)
})
test('a night in the cabin is long enough', () => {
  const { stay, s } = cooked(0)
  stay.elfin(s)
  stay.sleep(s, 'sleep', 9)
  assert.ok(stay.haunt(s, 5.8, -1.2))
})
test('the bowl survives a saved evening, nonsense does not', () => {
  const { stay, s } = cooked(0)
  stay.elfin(s)
  const saved = JSON.parse(JSON.stringify(stay.serialize()))
  s.seconds += patience + 1
  const again = Stay.restore(saved, s)
  assert.equal(again.tonttu, Visit.out)
  assert.ok(again.haunt(s, step.x + shy + 1, step.z))
  for (const tonttu of [7, -1, 1.5, 'x', null]) assert.equal(Stay.restore({ ...saved, tonttu }, s).tonttu, Visit.none)
})
test('the doorstep is in reach and clear of the way in, the trail leaves the porch', () => {
  assert.ok(points.includes(tonttuTarget))
  assert.equal(deckHeight(step.x, step.z), homes.sauna.floor)
  assert.ok(Math.abs(step.x - homes.sauna.x - homes.sauna.door) > 0.6)
  const z = step.z + 1.4
  assert.ok(!new Grounds().blocked(step.x, z, arrive()))
  assert.ok(Math.hypot(1.4, floor(step.x, z) + eye - step.y) < tonttuTarget.range)
  for (const p of steps) assert.equal(deckHeight(p.x, p.z), undefined, `${p.x} ${p.z}`)
  assert.ok(Math.hypot(steps.at(-1).x - step.x, steps.at(-1).z - step.z) > 6)
})
