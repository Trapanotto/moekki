import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FoxTrot } from '../game/world/fox.ts'
import { fox } from '../game/world/wildlife.ts'
import { Scene, Vector3, Vector4 } from '../game/engine/index.ts'
import { start, deckHeight, pitX, pitZ, chopX, chopZ } from '../game/grounds.ts'

test('the title fox listens, trots, then plants all four paws without an opening jump', () => {
  const scene = new Scene()
  const shadow = new Vector4()
  const animate = fox(scene, shadow)
  const motion = new FoxTrot()
  const body = scene.children[0].children[0]
  const legs = body.children.slice(-4).map((g) => g.children[0])
  const marks = []
  const dt = 1 / 60
  let peak = 0,
    peakTurn = 0
  for (let j = 0; j < 600; j++) {
    const prev = motion.paws.map((p) => ({ ...p }))
    const yaw = motion.yaw
    const dive = motion.advance(dt, start, 0, 0.1, 0)
    animate(j * dt, dt, start, { light: { blue: 0.1 }, cover: 0 }, (...m) => marks.push(m))
    assert.equal(dive, undefined)
    assert.ok(Math.abs(shadow.x - motion.pos.x) < 1e-6)
    peak = Math.max(motion.speed, peak)
    peakTurn = Math.max(peakTurn, Math.abs(motion.yaw - yaw) / dt)
    if (j < 75) assert.equal(motion.distance, 0)
    let planted = 0
    for (let i = 0; i < 4; i++) {
      const p = motion.paws[i]
      // Resolve the actual shin and paw transform through the entire
      // hierarchy. This catches slipping caused by chest pitch or bob.
      const foot = legs[i].localToWorld(new Vector3(p.front ? 0.037 : -0.036, -0.16, 0))
      assert.ok(foot.distanceTo(p) < 0.001)
      if (foot.distanceTo(prev[i]) < 0.001) planted++
    }
    assert.ok(planted >= 2)
    if (j > 430) assert.equal(planted, 4)
  }
  assert.ok(peak > 1 && peak < 1.3)
  assert.ok(peakTurn < 1.8)
  assert.ok(motion.distance > 4 && motion.rest > 0)
  assert.ok(marks.length >= 28 && marks.every((m) => m[3] === 'fox'))
})

test('player proximity breaks the listening pause at a bounded acceleration', () => {
  const fox = new FoxTrot()
  const close = { x: fox.pos.x + 1, z: fox.pos.z }
  for (let i = 0; i < 20; i++) {
    const speed = fox.speed
    fox.advance(0.025, close, 1, 0, 0)
    assert.ok(fox.speed - speed < 0.122)
  }
  assert.ok(fox.speed > 1.9)
  assert.equal(fox.rest, 0)
})

test('route stays on snow through turns and across its seam, with hunting reserved for later stops', () => {
  for (const fps of [24, 90]) {
    const fox = new FoxTrot()
    let landings = 0
    for (let j = 0; j < fps * 65; j++) {
      const old = fox.pos,
        yaw = fox.yaw
      const dive = fox.advance(1 / fps, start, 0, 0.15, 0)
      if (dive?.landed) landings++
      const { x, z } = fox.pos
      assert.ok(Math.hypot(x - old.x, z - old.z) < 1.5 / fps)
      assert.ok(Math.abs(fox.yaw - yaw) < 2.8 / fps)
      assert.ok(Math.hypot(x - pitX, z - pitZ) > 1.6)
      assert.ok(Math.hypot(x - chopX, z - chopZ) > 0.75)
      assert.equal(deckHeight(x, z), undefined)
    }
    assert.ok(landings > 0)
    assert.ok(fox.distance > 24)
  }
})
