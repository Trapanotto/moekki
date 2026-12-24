import test from 'node:test'
import assert from 'node:assert/strict'
import { Stay } from '../game/life.ts'
import { arrive } from '../game/evening.ts'
import { balls, heap, lumiFull, lumiLit, lumiSpot, rings } from '../game/lumi.ts'
import { snow, deckHeight } from '../game/grounds.ts'

test('snowballs touch their neighbours and rest on the ring below', () => {
  for (const [i, a] of balls.entries()) {
    const near = balls.filter((b, j) => j !== i).map((b) => Math.hypot(...a.pos.map((v, k) => v - b.pos[k])) - a.r - b.r)
    assert.ok(Math.min(...near) < 0.03, 'ball ' + i + ' floats by ' + Math.min(...near))
    assert.ok(Math.min(...near) > -0.075, 'ball ' + i + ' sinks in by ' + Math.min(...near))
  }
  assert.equal(deckHeight(lumiSpot.x, lumiSpot.z), undefined)
  assert.ok(Number.isFinite(snow(lumiSpot.x, lumiSpot.z)))
})
test('the lantern grows ring by ring, lights up and survives a save', () => {
  const stay = new Stay()
  assert.equal(heap(stay.lumi), rings[0])
  for (let i = 1; i < lumiFull; i++) stay.stackSnow()
  assert.equal(heap(stay.lumi), balls.length)
  assert.match(stay.label('lumi'), /anzünden/)
  assert.match(stay.stackSnow(), /joulua/)
  assert.equal(stay.lumi, lumiLit)
  const again = Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), arrive())
  assert.equal(again.lumi, lumiLit)
  assert.ok(again.notes.includes('lumi'))
  assert.equal(Stay.restore({}, arrive()).lumi, 1)
  assert.equal(Stay.restore({ lumi: 99 }, arrive()).lumi, 1)
  again.stackSnow()
  assert.equal(again.lumi, lumiFull)
})
test('balls appear one after another under the hand', () => {
  assert.equal(heap(2, 0.4), rings[0])
  assert.equal(heap(2, 1), rings[0] + rings[1])
  let last = 0
  for (let p = 0.4; p < 1; p += 0.01) {
    assert.ok(heap(3, p) >= last)
    last = heap(3, p)
  }
})
