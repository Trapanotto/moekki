import test from 'node:test'
import assert from 'node:assert/strict'
import { Grounds, eye, floor } from '../game/grounds.ts'
import { street, streetTargets } from '../game/interiors.ts'
import { Snowballs, refusal, reply } from '../game/snowball.ts'
import { arrive } from '../game/evening.ts'
import { layout } from '../game/thumbs.ts'

const s = arrive()
const made = () => {
  const b = new Snowballs()
  b.begin()
  for (let i = 0; i < 60; i++) b.step(1 / 60, new Grounds(), s, [], { x: 0, y: 0, z: 0 })
  return b
}
const fly = (b, grounds, people, player, seconds = 5) => {
  const hits = []
  for (let i = 0; i < seconds * 60; i++) hits.push(...b.step(1 / 60, grounds, s, people, player))
  return hits
}
test('a ball has to be pressed before it can be thrown', () => {
  const b = new Snowballs()
  assert.equal(b.toss([0, 2, 0], 0, 0), false)
  b.begin()
  b.step(0.2, new Grounds(), s, [], { x: 0, y: 0, z: 0 })
  assert.equal(b.toss([0, 2, 0], 0, 0), false)
  assert.equal(made().toss([0, 2, 0], 0, 0), true)
})
test('it lands in the snow some way ahead, under the line of sight', () => {
  const b = made(),
    x = -40,
    z = 45,
    y = floor(x, z) + eye
  b.toss([x, y, z], Math.PI, 0.1)
  const hits = fly(b, new Grounds(), [], { x, y, z })
  assert.equal(hits.length, 1)
  assert.ok(hits[0].pos[2] - z > 5 && hits[0].pos[2] - z < 22, String(hits[0].pos))
  assert.ok(Math.abs(hits[0].pos[0] - x) < 0.6)
  assert.equal(b.flying.length, 0)
})
test('it sticks to the outer face of a wall', () => {
  const g = new Grounds()
  g.scatter(-40, 52, 6, 0.3)
  const b = made(),
    y = floor(-40, 45) + eye
  b.toss([-40, y, 45], Math.PI, 0.05)
  const [hit] = fly(b, g, [], { x: -40, y, z: 45 })
  assert.equal(hit.kind, 'wall')
  assert.deepEqual(hit.normal, [0, -1])
  assert.ok(Math.abs(hit.pos[2] - 51.85) < 1e-6)
})
test('a low fence lets a high ball pass', () => {
  const g = new Grounds()
  g.scatter(-40, 48, 6, 0.3).tall = 0.8
  const b = made(),
    y = floor(-40, 45) + eye
  b.toss([-40, y, 45], Math.PI, 0.2)
  assert.equal(fly(b, g, [], { x: -40, y, z: 45 })[0].kind, 'snow')
})
test('Niilo throws back and finds his mark', () => {
  const i = street.findIndex((p) => p.name === 'Niilo'),
    who = streetTargets[i]
  const [x, y, z] = who.pos
  const player = { x: x - 6, z: z - 4 }
  player.y = floor(player.x, player.z) + eye
  const b = made()
  b.toss([player.x, player.y, player.z], Math.atan2(player.x - x, player.z - z), Math.atan2(y - player.y, Math.hypot(6, 4)) + 0.02)
  const hits = fly(b, new Grounds(), [who], player)
  assert.deepEqual(hits.map((h) => h.kind), ['person', 'player'])
  assert.match(b.answer(who.id), /Niilo/)
  assert.notEqual(reply('Matti', 0), reply('Matti', 1))
})
test('no snowballs indoors, on boards or between the graves', () => {
  assert.ok(refusal(4, 0) && refusal(243, 25) && refusal(195, 27))
  assert.equal(refusal(206, 44), undefined)
})
test('the thumb gets one button for making and throwing', () => {
  const base = { photo: false, mode: 'walk', busy: false, cancel: false, moving: false, action: '', held: null, coffee: false, loose: false, phase: 'idle', running: false, room: true, speed: 0, ashore: false }
  assert.equal(layout({ ...base, snow: 'loose' }).find((b) => b.id === 'ball').label, 'Schneeball')
  assert.equal(layout({ ...base, snow: 'ball' }).find((b) => b.id === 'ball').label, 'Werfen')
  assert.ok(!layout({ ...base, snow: 'loose', tool: 'axe' }).some((b) => b.id === 'ball'))
})
