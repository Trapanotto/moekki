import test from 'node:test'
import assert from 'node:assert/strict'
import { Player, ladderFoot } from '../game/player.ts'
import { Grounds, deckHeight, eye, floor } from '../game/grounds.ts'
import { arrive } from '../game/evening.ts'
import { openWater } from '../game/region.ts'

function guest(gear = 'foot') {
  const cues = [],
    steps = []
  const p = new Player(arrive(), new Grounds(), (...a) => steps.push(a), () => {})
  p.travelMode = gear
  p.cue = (kind, power) => cues.push([kind, power])
  const place = (x, z, yaw = 0) => {
    Object.assign(p.view, { x, z, yaw, y: floor(x, z) + eye })
    p.stop()
  }
  const tick = (n) => {
    for (let i = 0; i < n; i++) p.update(1 / 60, 1)
  }
  return { p, cues, steps, place, tick }
}

test('a jump leaves the ground once, prints no steps in the air and lands on both feet', () => {
  for (const gear of ['foot', 'ski', 'shoe']) {
    const { p, cues, steps, tick } = guest(gear)
    const y = p.view.y
    assert.equal(p.jump(), true)
    assert.equal(p.jump(), false)
    let top = 0
    while (p.aloft) {
      assert.equal(steps.length, 0)
      tick(1)
      top = Math.max(top, p.view.y - y)
    }
    assert.ok(top > 0.28 && top < 0.6, gear + ' ' + top)
    assert.equal(steps.length, 2)
    assert.deepEqual(
      cues.map(([k]) => k),
      ['jump', 'land'],
    )
    tick(90)
    assert.ok(Math.abs(p.view.y - y) < 0.06, String(p.view.y - y))
  }
})

function plunge() {
  const g = guest()
  g.place(-8.2, -12.6, Math.PI / 2)
  g.p.keys.add('KeyW').add('ShiftLeft')
  g.tick(12)
  g.p.jump()
  let low = Infinity
  for (let i = 0; i < 130; i++) {
    g.tick(1)
    low = Math.min(low, g.p.view.y)
  }
  return { ...g, low }
}

test('running off the pier ends in a splash, a short dive and free swimming', () => {
  const { p, cues, low } = plunge()
  assert.equal(p.view.mode, 'dip')
  assert.ok(low < 0 && low > -1.4, String(low))
  assert.ok(cues.some(([k, v]) => k === 'splash' && v > 3))
  assert.ok(p.s.memories.includes('swim'))
  assert.ok(p.view.x < -9.5)
})

test('swimming stays in open water and leaves by the ladder or a low bank', () => {
  const { p, place, tick } = guest()
  for (let k = 0; k < 24; k++) {
    place(-22, -20, (k * Math.PI) / 12)
    p.view.mode = 'dip'
    p.view.y = 0.37
    p.chill = 0
    p.keys.clear()
    p.keys.add('KeyW')
    for (let i = 0; i < 1500; i++) {
      tick(1)
      assert.ok(openWater(p.view.x, p.view.z), p.view.x + ' ' + p.view.z)
      assert.ok(p.view.speed < 2.4)
    }
  }
  place(ladderFoot.x - 1, ladderFoot.z)
  p.view.mode = 'dip'
  p.keys.clear()
  assert.match(p.label(), /Aus dem See/)
  p.interact()
  assert.equal(p.view.mode, 'walk')
  tick(60)
  place(-22, -34)
  p.view.mode = 'dip'
  assert.equal(p.label(), '')
  assert.match(p.interact(), /Leiter/)
  assert.equal(p.view.mode, 'dip')
})

test('the cold brings a swimmer back to the pier, and a fire warms them up again', () => {
  const { p, cues, tick } = plunge()
  p.keys.clear()
  let seconds = 0
  while (p.view.mode === 'dip' && seconds < 120) {
    tick(60)
    seconds++
  }
  assert.ok(seconds > 45 && seconds < 100, String(seconds))
  assert.ok(cues.some(([k]) => k === 'numb'))
  assert.ok(deckHeight(p.view.x, p.view.z) !== undefined)
  p.s.fuel.pit = 100
  Object.assign(p.view, { x: -2.7, z: 3.6 })
  tick(60 * 15)
  assert.equal(p.chill, 0)
})

test('nobody climbs onto the snowmobile in mid-air', () => {
  const { p, tick } = guest()
  const m = p.sled.pose
  Object.assign(p.view, { x: m.x + 0.95 * Math.cos(m.yaw), z: m.z - 0.95 * Math.sin(m.yaw) })
  p.view.y = floor(p.view.x, p.view.z) + eye
  p.view.yaw = Math.atan2(p.view.x - m.x, p.view.z - m.z)
  p.view.pitch = -0.75
  p.stop()
  assert.equal(p.extraFocus(), 'snowmobile')
  p.jump()
  tick(3)
  p.mount()
  assert.equal(p.view.mode, 'walk')
  while (p.aloft) tick(1)
  tick(20)
  p.mount()
  assert.equal(p.view.mode, 'ride')
})

test('standing up keeps the eyes where they were', () => {
  const { p, tick } = guest()
  p.view.mode = 'log'
  p.view.yaw = 0.8
  p.view.pitch = -0.1
  p.leave()
  tick(60)
  assert.equal(p.view.mode, 'walk')
  assert.equal(p.view.yaw, 0.8)
  assert.ok(Math.abs(p.renderView(1).yaw - 0.8) < 1e-9)
})
