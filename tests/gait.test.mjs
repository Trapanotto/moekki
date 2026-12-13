import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraSpring, shoulderCamera } from '../game/camera.ts'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { eye, floor, Grounds } from '../game/grounds.ts'

function walker(key = 'KeyW') {
  const prints = []
  const player = new Player(
    arrive(),
    new Grounds(),
    (x, z, yaw, left) => prints.push({ x, z, yaw, left }),
    () => {},
  )
  Object.assign(player.view, { x: -6, z: 8, y: floor(-6, 8) + eye, yaw: 0, pitch: 0 })
  player.stop()
  player.keys.add(key)
  return { player, prints }
}

test('tracking a moving target uses the same damping at 15, 60 and 240 Hz', () => {
  function ramp(n) {
    const spring = new CameraSpring(19)
    spring.track(0, 1 / 60)
    let end
    for (let i = 1; i <= n; i++) end = spring.track(i / n, 0.4 / n)
    assert.equal(spring.track(0, 0), end)
    return [end, spring.speed]
  }
  const [x, v] = ramp(6)
  assert.ok(x > 0.7 && x < 0.8)
  for (const n of [24, 96, 1024]) {
    const [y, w] = ramp(n)
    assert.ok(Math.abs(x - y) < 1e-10)
    assert.ok(Math.abs(v - w) < 1e-10)
  }
})

test('sprint, reverse and sidesteps plant evenly spaced heels on the travelled segment', () => {
  for (const [key, sprint, expected] of [
    ['KeyW', false, 1.11],
    ['KeyW', true, 1.56],
    ['KeyS', false, 0.9163],
    ['KeyD', false, 0.9027],
  ]) {
    const { player, prints } = walker(key)
    // Test gait in clear space independently of the scenery.
    player.world.blocked = () => false
    if (sprint) player.keys.add('ShiftLeft')
    for (let i = 0; i < 145; i++) player.update(1 / 60, 0.68)
    assert.ok(prints.length >= 4)
    for (let i = 2; i < prints.length; i++) {
      const a = prints[i - 1],
        b = prints[i]
      const spacing = Math.hypot(b.x - a.x, b.z - a.z)
      assert.ok(Math.abs(spacing - expected) < 0.001, key + ' ' + spacing)
      assert.notEqual(a.left, b.left)
    }
  }
})

test('vertical lens velocity is continuous across simulation frames and independent of instant mouse aim', () => {
  const { player: p } = walker()
  const eps = 0.0001
  for (let i = 0; i < 96; i++) {
    p.update(1 / 60, 1)
    const a = p.renderView(1 - eps),
      b = p.renderView(1)
    if (i === 19) {
      p.look(-0.9, -0.24)
      const turned = p.renderView(1)
      assert.equal(turned.yaw, 0.9)
      for (const k of ['x', 'y', 'z']) assert.equal(turned[k], b[k])
    }
    p.update(1 / 60, 1)
    const c = p.renderView(0),
      d = p.renderView(eps)
    assert.ok(Math.abs(b.y - c.y) < 1e-10)
    assert.ok(Math.abs(b.y - a.y - (d.y - c.y)) / eps < 1e-6)
  }
})

test('holding a tool steadies the view without altering movement, timing or footprint positions', () => {
  const normal = walker(),
    precision = walker()
  const a = shoulderCamera(),
    b = shoulderCamera()
  let bob = 0,
    gripBob = 0,
    bank = 0,
    gripBank = 0
  for (let i = 0; i < 105; i++) {
    normal.player.update(1 / 60, 1)
    precision.player.update(1 / 60, 1, true)
    const v = normal.player.renderView(0.55),
      g = precision.player.renderView(0.55)
    const free = a(v, 1 / 60, 1),
      grip = b(g, 1 / 60, 1, true)
    if (i > 30) {
      bob = Math.max(bob, Math.abs(v.x + 6))
      gripBob = Math.max(gripBob, Math.abs(g.x + 6))
      bank = Math.max(bank, Math.abs(free.roll))
      gripBank = Math.max(gripBank, Math.abs(grip.roll))
    }
  }
  assert.ok(gripBank < bank * 0.22)
  assert.ok(gripBob < bob * 0.25)
  assert.deepEqual(normal.prints, precision.prints)
  assert.deepEqual(normal.player.anchor(), precision.player.anchor())
})

test('holding look up or down at the pitch limit cannot introduce 60 Hz judder', () => {
  for (const [key, limit] of [
    ['ArrowUp', 1.48],
    ['ArrowDown', -1.48],
  ]) {
    const { player: p } = walker(key)
    p.view.pitch = limit
    for (let i = 0; i < 4; i++) {
      p.update(1 / 60, 1)
      for (const a of [0, 0.25, 0.5, 0.75, 1]) assert.equal(p.renderView(a).pitch, limit)
    }
  }
})

test('high refresh samples never advance past a stop, a doorway or a reversing stride', () => {
  const { player: p } = walker()
  p.world.blocked = (_x, z) => z < 6.47
  for (let i = 0; i < 133; i++) {
    if (i === 63) {
      p.keys.clear()
      p.keys.add('KeyS')
    }
    if (i === 91) {
      p.keys.clear()
      p.keys.add('KeyW')
    }
    const start = p.view.z
    p.update(1 / 60, 1)
    const end = p.view.z
    let last = start
    for (let n = 1; n <= 8; n++) {
      const z = p.renderView(n / 8).z
      assert.ok(z >= Math.min(start, end) - 1e-10 && z <= Math.max(start, end) + 1e-10)
      assert.ok((z - last) * (end - start) >= -1e-12)
      last = z
    }
  }
})
