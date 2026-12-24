import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from '../game/engine/index.ts'
import { Grounds, floor, eye } from '../game/grounds.ts'
import { reindeer } from '../game/world/reindeer.ts'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { Stay } from '../game/life.ts'

const visitor = (g = new Grounds()) => new Player(arrive(), g, () => {}, () => {})

test('nobody gets locked in by a reindeer that turns its head', () => {
  for (let run = 0; run < 24; run++) {
    const g = new Grounds()
    const up = reindeer(new Scene(), { linen: {} }, g)
    const p = visitor(g),
      v = p.view,
      a = run * 2.4,
      dt = 1 / 30
    Object.assign(v, { x: 4.5 + 5 * Math.cos(a), z: 11.7 + 5 * Math.sin(a) })
    v.y = floor(v.x, v.z) + eye
    p.stop()
    let animals = up(0, dt, new Vector3(v.x, v.y, v.z), 0, undefined, undefined, 0),
      shut = 0
    for (let i = 0; i < 1200; i++) {
      const c = animals[run % 2]
      const x = c.x + (1.3 + (run % 5) * 0.2) * Math.cos(c.yaw),
        z = c.z - (1.3 + (run % 5) * 0.2) * Math.sin(c.yaw)
      p.keys.clear()
      if (Math.hypot(x - v.x, z - v.z) > 0.25) {
        v.yaw = Math.atan2(v.x - x, v.z - z)
        p.keys.add('KeyW')
      }
      p.update(dt, true)
      animals = up(i * dt, dt, new Vector3(v.x, v.y, v.z), 0, undefined, undefined, v.speed)
      shut = g.blocked(v.x, v.z, p.s) ? shut + dt : 0
      assert.ok(shut < 0.5, 'visit ' + run + ' ends inside an animal')
    }
  }
})
test('a sleeper stays in bed until the camera has risen', () => {
  const p = visitor()
  const { x, z } = p.view
  p.wake([x + 1, 1.8, z], 0, 1)
  p.keys.add('KeyW')
  for (let i = 0; i < 30; i++) p.update(1 / 60, true)
  assert.ok(p.rising)
  assert.equal(p.view.x, x)
  assert.equal(p.view.z, z)
})
test('tea after soup never shortens the warmth, and a night cools the skin', () => {
  const p = visitor()
  p.eat(0.4)
  p.eat(0.2)
  assert.equal(p.comfort, 0.4)
  p.fed = 0
  p.eat(0.2)
  assert.equal(p.comfort, 0.2)
  const stay = new Stay()
  stay.glow = 0.8
  stay.sleep(arrive(), 'sleep', 9)
  assert.equal(stay.glow, 0)
})
