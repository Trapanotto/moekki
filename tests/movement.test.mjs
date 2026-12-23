import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrive, encode, restore } from '../game/evening.ts'
import { Grounds, homes, inHome, start, floor, eye } from '../game/grounds.ts'
import { Player } from '../game/player.ts'

const dt = 1 / 60
function fixture() {
  const steps = []
  const p = new Player(
    arrive(),
    new Grounds(),
    (x, z, yaw, left, wood) => steps.push({ x, z, yaw, left, wood }),
    () => {},
  )
  Object.assign(p.view, { x: -6, z: 10, yaw: 0, pitch: 0 })
  p.stop()
  return { p, steps }
}
function advance(p, frames, sway = true) {
  for (let i = 0; i < frames; i++) p.update(dt, sway)
}
test('loading a cabin or sauna save starts in the yard with progress intact', () => {
  const { p } = fixture()
  p.s.wood = 3
  p.s.memories.push('wood')
  for (const id of ['cabin', 'sauna']) {
    const { z, door } = homes[id],
      x = homes[id].x + door
    assert.ok(!p.world.blocked(x, z, p.s))
    const raw = JSON.stringify({ ...JSON.parse(encode(p.s)), anchor: { x, z, yaw: 1, pitch: -0.1 } })
    const saved = restore(raw)
    const restored = new Player(
      saved,
      p.world,
      () => {},
      () => {},
    )
    assert.deepEqual(restored.anchor(), start)
    assert.deepEqual(restored.s, p.s)
    assert.equal(restored.renderView(0).y, floor(start.x, start.z) + eye)
    assert.equal(inHome(start.x, start.z, id), false)
  }
})
test('holding W along the porch path reaches the door and walks through once open', () => {
  const { p } = fixture()
  Object.assign(p.view, { x: 2.72, z: 10.25, yaw: -0.176, pitch: 0.061 })
  p.keys.add('KeyW')
  advance(p, 210)
  assert.equal(p.focus(), 'cabin')
  assert.equal(p.view.speed, 0)
  p.interact()
  assert.ok(p.s.door.cabin)
  advance(p, 50)
  assert.ok(inHome(p.view.x, p.view.z, 'cabin'))
})
for (const sprint of [false, true]) {
  test(
    sprint
      ? 'running lengthens the stride without double beats'
      : 'walking has long even alternating footfalls',
    () => {
      const { p, steps } = fixture()
      p.keys.add('KeyW')
      if (sprint) p.keys.add('ShiftLeft')
      advance(p, 1)
      assert.ok(p.view.speed > 0 && p.view.speed < 1.2)
      advance(p, 179)
      assert.equal(steps.length, sprint ? 9 : 6)
      for (let i = 1; i < steps.length; i++) {
        const dist = steps[i - 1].z - steps[i].z
        assert.notEqual(steps[i - 1].left, steps[i].left)
        assert.ok(Math.abs(dist - (sprint ? 1.56 : 1.11)) < 0.08)
      }
      const z = p.view.z
      p.keys.clear()
      advance(p, 20)
      assert.equal(p.view.speed, 0)
      assert.ok(z - p.view.z < (sprint ? 0.13 : 0.08))
      const still = p.anchor()
      advance(p, 30)
      assert.deepEqual(p.anchor(), still)
    },
  )
}
test('head motion is optional, interpolated and independent of collisions and footprints', () => {
  const a = fixture(),
    b = fixture()
  for (const { p } of [a, b]) p.keys.add('KeyW')
  let lift = 0
  for (let i = 0; i < 120; i++) {
    const prev = b.p.view.z
    a.p.update(dt, true)
    b.p.update(dt, false)
    const frame = b.p.renderView(0.5)
    assert.ok(Math.abs(frame.z - (prev + b.p.view.z) * 0.5) < 1e-8)
    assert.equal(frame.x, -6)
    lift = Math.max(lift, Math.abs(a.p.renderView(0.5).y - frame.y))
  }
  assert.ok(lift > 0.008 && lift < 0.016)
  assert.deepEqual(a.p.anchor(), b.p.anchor())
  assert.deepEqual(a.steps, b.steps)
  a.p.stop()
  const stopped = a.p.anchor()
  advance(a.p, 10)
  assert.deepEqual(a.p.anchor(), stopped)
})

test('every walking pace keeps the lens steady until a sprint', () => {
  for (const pace of [0.65, 1, 1.35]) {
    const { p } = fixture()
    p.pace = pace
    p.keys.add('KeyW')
    advance(p, 73)
    assert.ok(p.renderView(0.5).speed > 1.5)
    assert.equal(p.renderView(0.5).sprint, 0)
    p.keys.add('ShiftLeft')
    advance(p, 20)
    assert.ok(p.renderView(0.5).sprint > 0.95)
  }
})

test('walking offsets stay continuous through turns and settle completely after a stop', () => {
  const { p } = fixture()
  p.keys.add('KeyW')
  let peak = 0
  for (let i = 0; i < 120; i++) {
    if (i === 24) p.keys.add('ArrowRight')
    if (i === 45) p.keys.delete('ArrowRight')
    const prev = p.renderView(1)
    advance(p, 1)
    const frame = p.renderView(0)
    for (const key of ['x', 'y', 'z', 'yaw']) assert.ok(Math.abs(prev[key] - frame[key]) < 1e-8)
    const end = p.renderView(1)
    const side = Math.hypot(end.x - p.view.x, end.z - p.view.z)
    peak = Math.max(peak, side)
    assert.ok(Math.abs(end.y - p.view.y) < 0.016)
  }
  assert.ok(peak > 0.009 && peak < 0.018)
  p.keys.clear()
  advance(p, 90)
  for (const key of ['x', 'y', 'z']) assert.equal(p.renderView(1)[key], p.view[key])
})

test('photo mode or setting body movement to zero clears even the interpolated half-step', () => {
  const { p } = fixture()
  p.keys.add('KeyW')
  for (const photo of [false, true]) {
    p.photo = false
    advance(p, 24)
    const prev = { ...p.view }
    p.photo = photo
    advance(p, 1, photo ? 1 : 0)
    const half = p.renderView(0.5)
    for (const key of ['x', 'y', 'z']) assert.ok(Math.abs(half[key] - (prev[key] + p.view[key]) * 0.5) < 1e-9)
  }
})

test('a closed door generates no steps while pushing against it', () => {
  const { p, steps } = fixture()
  Object.assign(p.view, { x: 4, z: 4.5, yaw: 0, pitch: 0 })
  p.keys.add('KeyW')
  advance(p, 90)
  const count = steps.length
  assert.ok(count > 0 && steps.every((s) => s.wood))
  advance(p, 100)
  assert.equal(steps.length, count)
  assert.equal(p.view.speed, 0)
})

test('walking pace changes smoothly and leaves the sprint speed independent', () => {
  const a = fixture().p,
    b = fixture().p
  a.pace = 0.65
  b.pace = 1.35
  for (const p of [a, b]) {
    p.keys.add('KeyW')
    advance(p, 60, false)
    assert.ok(Math.abs(p.view.speed - 2.42 * p.pace) < 0.001)
    p.keys.add('ShiftLeft')
    advance(p, 60, false)
  }
  assert.ok(Math.abs(a.view.speed - b.view.speed) < 0.001)
})
test('the first porch step produces no vertical camera jump', () => {
  const { p } = fixture()
  const x = 4,
    z = 5.05
  Object.assign(p.view, { x, z, y: floor(x, z) + eye })
  p.stop()
  p.keys.add('KeyW')
  let delta = 0
  for (let i = 0; i < 55; i++) {
    const before = p.view.y
    p.update(dt, false)
    delta = Math.max(delta, Math.abs(p.view.y - before))
  }
  assert.ok(delta < 0.018)
  assert.ok(Math.abs(p.view.y - homes.cabin.floor - eye) < 0.05)
})

test('a glancing approach slides past the sauna lantern at the end of the pier path', () => {
  const { p } = fixture()
  p.world.add(-4.97, -1.67, 0.265, 0.265)
  Object.assign(p.view, { x: -8.2, z: -1.01 })
  p.keys.add('KeyW')
  for (let i = 0; i < 230 && p.view.x < -2.27; i++) {
    p.view.yaw = Math.atan2(p.view.x + 2.2, p.view.z + 2.58)
    p.update(dt, false)
    assert.ok(!p.world.blocked(p.view.x, p.view.z, p.s))
  }
  assert.ok(Math.hypot(p.view.x + 2.2, p.view.z + 2.58) < 0.09)
})
