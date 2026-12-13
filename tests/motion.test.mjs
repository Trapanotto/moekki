import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { Grounds } from '../game/grounds.ts'
import { Ripples } from '../game/world/ripples.ts'
import { Group } from '../game/engine/index.ts'

function walker() {
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  Object.assign(p.view, { x: -6, z: 10, yaw: 0, pitch: 0 })
  p.stop()
  return p
}
const tick = (p, n = 1) => {
  for (let i = 0; i < n; i++) p.update(1 / 60, false)
}

test('walk and sprint start with gradual weight transfer and continuous render velocities', () => {
  for (const fast of [false, true]) {
    const p = walker()
    p.keys.add('KeyW')
    if (fast) p.keys.add('ShiftLeft')
    tick(p)
    const launch = p.view.speed
    assert.ok(launch > 0 && launch < (fast ? 0.31 : 0.21))
    assert.ok(Math.abs(p.renderView(0.25).speed - launch * 0.25) < 1e-9)
    tick(p)
    assert.ok(p.view.speed - launch > launch)
    for (let i = 0; i < 40; i++) {
      const v = p.renderView(1)
      tick(p)
      const next = p.renderView(0)
      assert.equal(next.vz, v.vz)
      assert.equal(next.speed, v.speed)
      assert.equal(next.turnRate, v.turnRate)
    }
    p.keys.clear()
    tick(p, 15)
    assert.equal(p.renderView(1).speed, 0)
  }
})

test('aim follows the mouse immediately while glove inertia settles after a turn', () => {
  const p = walker()
  p.look(-0.45, 0.12)
  assert.equal(p.renderView(0.4).yaw, 0.45)
  tick(p)
  const speed = p.renderView(1).turnRate
  assert.ok(speed > 0 && speed < 9)
  tick(p, 50)
  assert.ok(p.renderView(1).turnRate < 0.001)
  assert.equal(p.renderView(1).yaw, 0.45)
  p.keys.add('KeyD')
  tick(p, 24)
  const v = p.renderView(0.8)
  assert.ok(v.vx > 0 && v.vz < 0)
  assert.ok(Math.abs(v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw)) < 1e-6)
  p.stop()
  assert.equal(p.renderView(0).vx, 0)
})

test('an oar creates a wake on entry and exit without dragging earlier rings along', () => {
  const r = new Ripples(),
    oar = new Group()
  oar.position.set(-8, 0.5, -17)
  r.update(1, [oar], 1, false, false)
  assert.equal(r.values[3], 0)
  oar.position.y = 0
  r.update(1.2, [oar], 1, false, false)
  const first = r.values.slice(0, 4)
  assert.ok(first[3] > 0)
  oar.position.z -= 0.65
  r.update(1.3, [oar], 1, false, false)
  assert.equal(r.values[7], 0)
  oar.position.y = 0.5
  r.update(1.5, [oar], 1, false, false)
  assert.deepEqual(r.values.slice(0, 4), first)
  assert.ok(r.values[7] > 0 && r.values[5] < first[1])
})

test('swimming and the pail emit finite, bounded ring packets on the simulation clock', () => {
  const r = new Ripples()
  r.update(1, [], 0, true, false)
  const paused = r.values.slice()
  for (let i = 0; i < 70; i++) r.update(1, [], 0, true, false)
  assert.deepEqual(r.values, paused)
  r.update(3, [], 0, true, true)
  assert.ok(r.values[7] > 0 && r.values[11] > 0)
  for (let i = 0; i < 22; i++) r.update(4 + i, [], 0, i % 2 === 0, i % 2 === 1)
  assert.equal(r.values.length, 32)
  assert.ok(r.values.every(Number.isFinite))
})
