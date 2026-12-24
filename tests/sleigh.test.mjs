import test from 'node:test'
import assert from 'node:assert/strict'
import { arrive } from '../game/evening.ts'
import { Player } from '../game/player.ts'
import { Grounds, eye, floor } from '../game/grounds.ts'
import { mireEdge, rampHeight, roadDistance } from '../game/region.ts'
import { Sleigh, course, lap, trot } from '../game/sleigh.ts'

function visitor() {
  const p = new Player(arrive(), new Grounds(), () => {}, () => {})
  const { x, z } = p.sleigh.body()
  Object.assign(p.view, { x: x + 0.4, z: z - 1.4, y: floor(x, z) + eye })
  p.stop()
  return p
}
const run = (p, seconds) => {
  for (let i = 0; i < seconds * 60; i++) p.update(1 / 60, false)
}
test('the round stays on the open mire and never bends sharply', () => {
  for (let d = 0; d < lap; d += 0.25) {
    const a = course(d),
      b = course(d + 0.25)
    assert.ok(mireEdge(a.x, a.z) < 0.9)
    assert.equal(rampHeight(a.x, a.z), 0)
    assert.ok(roadDistance(a.x, a.z) > 2)
    assert.ok(Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))) / 0.25 < 0.25)
  }
  const a = course(0),
    b = course(lap)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6)
})
test('a passenger is taken once around and back to the sign', () => {
  const p = visitor()
  assert.match(p.board(), /Hopp/)
  run(p, 2)
  assert.equal(p.sleigh.speed, 0, 'she waits for a word')
  p.keys.add('KeyW')
  run(p, 0.2)
  p.keys.clear()
  run(p, 6)
  assert.ok(Math.abs(p.sleigh.speed - trot) < 0.01)
  assert.match(p.interact(), /anzuhalten/)
  assert.equal(p.view.mode, 'sleigh')
  run(p, 45)
  assert.ok(p.arrived && p.sleigh.home && p.sleigh.speed === 0)
  p.interact()
  run(p, 1)
  assert.equal(p.view.mode, 'walk')
  assert.ok(!p.world.blocked(p.view.x, p.view.z, p.s))
})
test('left alone on the way she walks home by herself', () => {
  const p = visitor()
  p.board()
  run(p, 1)
  p.keys.add('KeyW')
  run(p, 8)
  p.keys.clear()
  p.keys.add('KeyS')
  run(p, 3)
  p.keys.clear()
  p.interact()
  run(p, 1)
  assert.equal(p.view.mode, 'walk')
  assert.ok(!p.sleigh.home)
  Object.assign(p.view, { x: 0, z: 30 })
  run(p, 130)
  assert.ok(p.sleigh.home && !p.arrived)
})
test('she never walks into somebody on her track', () => {
  const s = new Sleigh()
  s.board()
  const man = course(20)
  for (let i = 0; i < 1200; i++) s.update(1 / 60, 1, (x, z) => Math.hypot(x - man.x, z - man.z) < 1.1)
  assert.equal(s.speed, 0)
  assert.ok(s.distance > 14 && s.distance < 19)
})
test('a handful of lichen makes the next round a quicker one', () => {
  const s = new Sleigh()
  assert.ok(s.muzzle.pos[1] > 0)
  assert.equal(s.feed(), true)
  assert.equal(s.feed(), false)
  s.board()
  let fastest = 0,
    out = false
  for (let i = 0; i < 60 * 60 && s.update(1 / 60, 1, () => false) !== 'home'; i++) {
    fastest = Math.max(fastest, s.speed)
    out ||= s.muzzle.pos[1] < 0
  }
  assert.ok(fastest > trot + 0.8)
  assert.ok(out && s.home && !s.fed)
  s.update(1 / 60, undefined, () => false)
  assert.ok(s.muzzle.pos[1] > 0, 'she can be fed again at the sign')
})
