import test from 'node:test'
import assert from 'node:assert/strict'
import { arrive } from '../game/evening.ts'
import { Player } from '../game/player.ts'
import { Stay } from '../game/life.ts'
import { roadDistance } from '../game/region.ts'
import { Grounds, floor, eye } from '../game/grounds.ts'

function rider(x, z, yaw, mode = 'kick') {
  const p = new Player(arrive(), new Grounds(), () => {}, () => {})
  p.travelMode = mode
  Object.assign(p.view, { x, z, yaw, pitch: 0, y: floor(x, z) + eye })
  p.stop()
  return p
}
const run = (p, seconds, each) => {
  for (let i = 0; i < seconds * 60; i++) {
    each?.(i / 60)
    p.update(1 / 60, false)
  }
}
test('the kick sled is quick on the ploughed road and slow in deep snow', () => {
  const pace = (x, z, yaw, mode) => {
    const p = rider(x, z, yaw, mode)
    p.keys.add('KeyW')
    run(p, 3)
    return p.view.speed
  }
  assert.ok(roadDistance(180, 40) === 0)
  const road = pace(180, 40, -Math.PI / 2)
  assert.ok(road > 4.8 && road < 6, 'road ' + road)
  const boots = pace(180, 40, -Math.PI / 2, 'foot')
  assert.ok(road > 2 * boots)
  const powder = pace(-60, 40, 0)
  assert.ok(powder < 0.75 * road, 'powder ' + powder)
})
test('it coasts a good way after the last kick and follows the bar', () => {
  const p = rider(176, 40, -Math.PI / 2)
  p.keys.add('KeyW')
  run(p, 3)
  p.keys.delete('KeyW')
  const from = p.view.x,
    stride = p.phase + Number(p.left)
  run(p, 0.8)
  p.view.yaw -= 0.4
  run(p, 0.8)
  const bearing = Math.atan2(-p.vx, -p.vz)
  assert.ok(p.view.speed > 0.8)
  assert.ok(Math.abs(Math.atan2(Math.sin(bearing - p.view.yaw), Math.cos(bearing - p.view.yaw))) < 0.12)
  run(p, 9)
  const way = p.view.x - from
  assert.ok(way > 5 && way < 25, 'coasted ' + way)
  assert.ok(p.view.speed < 0.02)
  assert.equal(p.phase + Number(p.left), stride, 'nobody kicks while coasting')
})
test('A and D turn the bar once the sled runs', () => {
  const p = rider(176, 40, -Math.PI / 2)
  p.keys.add('KeyW')
  run(p, 2)
  const before = p.view.yaw
  p.keys.add('KeyD')
  run(p, 0.6)
  const turned = before - p.view.yaw
  assert.ok(turned > 0.35 && turned < 1.1, 'turned ' + turned)
  const course = Math.atan2(-p.vx, -p.vz)
  assert.ok(Math.abs(Math.atan2(Math.sin(course - p.view.yaw), Math.cos(course - p.view.yaw))) < 0.3)
  p.keys.delete('KeyD')
  run(p, 1)
  const still = p.view.yaw
  run(p, 0.5)
  assert.ok(Math.abs(p.view.yaw - still) < 0.01, 'it runs straight again')
})
test('the choice of the kick sled survives the night', () => {
  const stay = new Stay()
  stay.gear = 'kick'
  assert.equal(Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), arrive()).gear, 'kick')
})
