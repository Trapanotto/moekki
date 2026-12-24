import test from 'node:test'
import assert from 'node:assert/strict'
import { Step, agenda, carried, errands, restoreLedger } from '../game/errands.ts'
import { arrive } from '../game/evening.ts'
import { chat, personAt, plans, street, streetTargets } from '../game/interiors.ts'
import { Stay, memories, points } from '../game/life.ts'
import { littleOnes, stillNight } from '../game/sound.ts'
import { snow } from '../game/grounds.ts'
import { within } from '../game/region.ts'

const talk = (stay, id) => stay.favour(id) ?? stay.talkTo(id)
const reload = (stay) => Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), arrive())

test('every errand joins two places that exist and tells the way', () => {
  for (const e of errands) {
    assert.ok(personAt(e.from), e.id)
    if (e.to) assert.ok(personAt(e.to) || points.some((p) => p.id === e.to), e.id)
    assert.ok(within(...e.place, 0) || e.id === 'crate', e.id)
    assert.ok(memories[e.note], e.id)
    for (const id of e.after ?? []) assert.ok(errands.some((o) => o.id === id))
    for (const line of [e.ask, e.taken, e.later]) assert.ok(line.length < 150, line)
  }
})
test('a greeting comes first, then the favour, the walk and the thanks', () => {
  const stay = new Stay(),
    from = 'guest-post-0',
    to = 'guest-heikki-0'
  assert.equal(stay.label(from), 'Mit Timo sprechen')
  assert.match(talk(stay, from).line, /Karten/)
  assert.match(talk(stay, from).line, /Heikki/)
  assert.equal(stay.errands.parcel, Step.asked)
  assert.equal(stay.label(from), 'Das Paket für Heikki mitnehmen')
  assert.equal(stay.label(to), 'Mit Heikki sprechen')
  talk(stay, from)
  assert.deepEqual(carried(stay.errands).map((e) => e.id), ['parcel'])
  assert.equal(agenda(stay.errands).length, 1)
  assert.match(agenda(stay.errands)[0], /Paket für Heikki.*Koskela/)
  // Half way there the evening is saved and continued.
  const later = reload(stay)
  assert.equal(later.label(to), 'Heikki das Paket geben')
  const thanks = talk(later, to)
  assert.match(thanks.line, /Oulu/)
  assert.ok(thanks.warm)
  assert.ok(later.notes.includes('parcel'))
  assert.equal(carried(later.errands).length, 0)
  talk(later, from)
  assert.match(talk(later, from).line, /Leuchtturm/)
})
test('all favours done bring dry socks, and nothing can be handed in twice', () => {
  const stay = new Stay()
  assert.equal(stay.woollen, false)
  for (let round = 0; round < 40 && !stay.woollen; round++)
    for (const e of errands) {
      talk(stay, e.from)
      if (e.to) stay.favour(e.to)
    }
  assert.ok(stay.woollen)
  for (const e of errands) {
    assert.equal(stay.errands[e.id], Step.done, e.id)
    assert.ok(stay.notes.includes(e.note), e.id)
    assert.equal(stay.favour(e.from), undefined)
    if (e.to) assert.equal(stay.favour(e.to), undefined)
  }
  assert.ok(reload(stay).woollen)
})
test('a broken save loses the errand and not the evening', () => {
  assert.deepEqual(restoreLedger({ parcel: 9, bone: '2', socks: 2, other: 1 }), { socks: 2 })
  assert.deepEqual(restoreLedger(null), {})
})
test('the letterbox still takes postcards without a letter', () => {
  const stay = new Stay()
  assert.equal(stay.favour('visit-post'), undefined)
  assert.equal(stay.label('visit-post'), 'Eine Karte einwerfen')
})
test('the organ plays one verse of whole bars and stops outside the church', () => {
  const notes = stillNight(1)
  const tune = notes.slice(0, 46).filter((n) => n.level > 0.3)
  assert.ok(tune.length > 40)
  const end = Math.max(...notes.map((n) => n.at + n.long))
  assert.ok(Math.abs(end - 141.95) < 0.1, String(end))
  // Every bar begins with a note of the tune.
  for (let bar = 0; bar < 23; bar++) assert.ok(notes.some((n) => n.level > 0.3 && n.at === bar * 6), 'bar ' + bar)
  const stay = new Stay()
  stay.play()
  const { x, z } = plans.get('church').house
  stay.doors(x, z, 1)
  assert.equal(stay.hymn, 51)
  assert.equal(stay.label('thing-organ'), 'Das Spiel beenden')
  stay.doors(200, 40, 0.02)
  assert.equal(stay.hymn, 0)
})
test('the star singers sing two verses and stop when one walks away', () => {
  const song = littleOnes(1)
  // Sixteen bars of two-four, the upbeat included, within a child's range.
  assert.equal(song.at(-1).at + song.at(-1).long, 64)
  assert.ok(song.every((n) => n.low <= n.pitch && n.low >= 57 && n.pitch <= 76))
  const stay = new Stay()
  const child = 'guest-street-' + street.findIndex((p) => p.choir)
  assert.match(stay.label(child), /zuhören/)
  assert.match(stay.talkTo(child).line, /Kinderlein/)
  assert.ok(stay.notes.includes('carol') && stay.choir > 37)
  assert.equal(stay.label(child), '')
  assert.equal(stay.listen(1, 5), false)
  assert.equal(stay.listen(0.02, 60), true)
  assert.equal(stay.choir, 0)
  assert.equal(chat.choir, false)
  assert.match(stay.label(child), /zuhören/)
})
test('whoever walks the street keeps to open ground', () => {
  assert.equal(street.length, streetTargets.length)
  const santa = street.find((p) => p.name === 'Joulupukki')
  assert.ok(santa.hours[1] - santa.hours[0] > 4)
  for (const { path } of street) for (const [x, z] of path) assert.ok(within(x, z) && snow(x, z) > 0)
})
test('Joulupukki has a parcel for the hut, and it is seen changing hands', () => {
  const stay = new Stay()
  const him = 'guest-street-' + street.findIndex((s) => s.name === 'Joulupukki')
  talk(stay, him)
  assert.match(talk(stay, him).line, /Namen/)
  assert.equal(stay.label('himmeli'), '')
  stay.pass = undefined
  talk(stay, him)
  assert.deepEqual([stay.pass.thing, stay.pass.give], ['gift', false])
  assert.match(stay.label('himmeli'), /auspacken/)
  stay.favour('himmeli')
  assert.equal(stay.pass.give, true)
  assert.ok(stay.notes.includes('gift'))
  assert.match(stay.label('himmeli'), /anstoßen/)
})
