import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SnowMarks,
  visibleFraction,
  atlasSize,
  snowPixel,
  snowDensity,
  snowTrail,
  retireLegacySteps,
} from '../game/world/snowprint.ts'
import { radius } from '../game/region.ts'
import { Scene } from '../game/engine/index.ts'
import { trackedSnow } from '../game/world/thaw.ts'
import { BootSnow } from '../game/thaw.ts'
import { spindrift } from '../game/world/spindrift.ts'

test('indoor melt starts at contact but becomes visible only on lift and stays visible when retracing', () => {
  const scene = new Scene()
  const render = trackedSnow(scene)
  const boots = new BootSnow()
  boots.step(4, 6, 0, true, false, 0.6)
  boots.step(4, 1.7, 0, true, true, 0)
  assert.equal(boots.prints.length, 1)
  render(boots, { x: 4, z: 1.7 })
  assert.ok(scene.children.every((p) => !p.visible))
  render(boots, { x: 4, z: 1.2 })
  assert.ok(scene.children.some((p) => p.visible))
  render(boots, { x: 4, z: 1.7 })
  assert.ok(scene.children.some((p) => p.visible))
  boots.advance(130, { hearth: 0, kiuas: 0, pit: 0 })
  render(boots, { x: 4, z: 1.7 })
  assert.ok(scene.children.every((p) => !p.visible))
})

test('a moving sled emits powder without ambient wind and its plume dissipates after braking', () => {
  const scene = new Scene()
  const update = spindrift(scene)
  assert.equal(scene.children.length, 1)
  const powder = scene.children[0]
  const weather = { wind: 0, density: 0.2, travel: 0 },
    cover = { loose: 0.5, load: 0.5 }
  const sled = { x: 6, y: 1, z: 3, speed: 0, pitch: 0, yaw: 0, brake: 0, throttle: 0 }
  update(weather, cover, 1, sled)
  assert.ok(!powder.visible)
  sled.speed = 6
  update(weather, cover, 1.08, sled)
  assert.ok(powder.visible)
  assert.ok(!powder.frustumCulled)
  sled.speed = 0
  update(weather, cover, 1.28, sled)
  assert.ok(powder.visible)
  update(weather, cover, 1.73)
  assert.ok(!powder.visible)
  assert.ok(powder.frustumCulled)
})

test('boot and snowshoe imprints appear behind the heel along the travelled path, even when strafing or reversing', () => {
  for (const mode of ['foot', 'shoe', 'ski']) {
    for (const [dx, dz] of [
      [0, -1],
      [0, 1],
      [1, 0],
      [-1, 0],
    ]) {
      const marks = new SnowMarks(() => {})
      const { stamp, trailStep } = snowTrail(marks, () => true)
      const yaw = 0.083
      stamp(0, 0, yaw, true, mode)
      for (let j = 0; j <= 10; j++) trailStep(dx * j * 0.014, dz * j * 0.014, (Math.PI * j) / 10, mode)
      assert.equal(marks.strokes.length, 0)
      for (let j = 15; j <= 145; j++) trailStep(dx * j * 0.01, dz * j * 0.01, Math.PI, mode)
      const contact = marks.strokes.find((p) => p.gear !== 'ski')
      assert.ok(contact)
      const side = mode === 'shoe' ? -0.162 : mode === 'ski' ? -0.377 : -0.107
      assert.equal(contact.gear, mode === 'shoe' ? 'shoe' : mode === 'ski' ? 'pole' : undefined)
      assert.ok(Math.abs(contact.x - Math.cos(yaw) * side) < 1e-7)
      assert.ok(Math.abs(contact.z + Math.sin(yaw) * side) < 1e-7)
      assert.ok(Math.abs(contact.yaw - yaw) < 1e-7)
    }
  }
})

test('ski runners wait for real travel and never bridge a deck or a reset', () => {
  const marks = new SnowMarks(() => {})
  const { stamp, trailStep, resetTrail } = snowTrail(marks, (x, z) => z > 1 || z < 0)
  for (let i = 0; i < 60; i++) trailStep(0, 3, i * 0.05, 'ski')
  assert.deepEqual(marks.export(), [])
  for (let i = 0; i < 100; i++) {
    const z = 3 - i * 0.05
    trailStep(0, z, 0, 'ski')
    for (const p of marks.strokes) {
      assert.ok(p.z > 1 || p.z < 0)
      assert.ok(p.z > z + 0.6)
    }
  }
  assert.ok(marks.strokes.some((p) => p.z < 0))
  stamp(0, 2, 0, true)
  resetTrail()
  stamp(0, 0.5, 0, true)
  trailStep(0, -1, 0, 'foot')
  assert.ok(marks.strokes.every((p) => p.gear === 'ski'))
})

test('only the old decorative human marks are retired from saved tracks', () => {
  const marks = new SnowMarks(() => {})
  const x = 3.5 - 0.107 * Math.cos(-0.72),
    z = 4.4 + 0.107 * Math.sin(-0.72),
    yaw = -0.72 + 0.088
  marks.add(x, z, yaw)
  marks.add(x, z, yaw + 0.005)
  marks.add(x, z, yaw, 0, 'deer')
  marks.add(x, z, yaw, 0.5)
  marks.add(x, z, yaw, 0, undefined, 'shoe')
  const rows = marks.export()
  assert.ok(marks.restore(rows))
  retireLegacySteps(marks, () => -6)
  assert.deepEqual(marks.export(), rows.slice(1))
})

test('snowmobile front skis and rear cleats follow chassis contacts at a fixed pitch independent of frame rate', () => {
  function drive(frames) {
    const marks = new SnowMarks(() => {})
    const { ride } = snowTrail(marks, () => true)
    const pose = { x: 0, z: 0, yaw: 0 }
    ride(pose)
    ride(pose)
    assert.equal(marks.strokes.length, 0)
    for (let j = 1; j <= frames; j++) {
      pose.z = (-8 * j) / frames
      ride(pose)
    }
    const [runner, track, , next] = marks.strokes
    assert.equal(runner.gear, 'runner')
    assert.equal(track.gear, 'tread')
    assert.ok(Math.abs(track.z - runner.z - 1.285) < 1e-7)
    assert.ok(Math.abs(next.z - track.z + 0.395) < 1e-7)
    ride({ x: 70, z: 0, yaw: 0 })
    ride(undefined)
    ride({ x: 70, z: 2, yaw: 0 })
    assert.equal(marks.strokes.length, 40)
    const rows = marks.export()
    assert.ok(marks.restore(rows))
    assert.deepEqual(marks.export(), rows)
    return marks.strokes
  }
  const smooth = drive(240)
  const slow = drive(6)
  for (let i = 0; i < smooth.length; i++) assert.ok(Math.abs(smooth[i].z - slow[i].z) < 0.0011)
})

test('reversing the sled, steering through a wrapped angle and long rides preserve other prints', () => {
  const marks = new SnowMarks(() => {})
  const { ride } = snowTrail(marks, () => true)
  marks.add(1.2, 2.1, 0)
  marks.add(0, 2, 1, 0, 'calf')
  ride({ x: 0, z: 0, yaw: Math.PI - 0.1 })
  ride({ x: 0, z: -0.4, yaw: -Math.PI + 0.1 })
  assert.ok(Math.abs(marks.strokes[2].yaw) > 3.1)
  assert.ok(marks.strokes[2].z > marks.strokes[3].z)
  for (let j = 0; j < 750; j++) ride({ x: 0, z: -j * 0.12, yaw: Math.PI })
  assert.equal(marks.strokes.length, 274)
  assert.equal(marks.strokes[0].x, 1.2)
  assert.equal(marks.strokes[1].animal, 'calf')
  assert.ok(marks.restore(marks.export()))
})

test('ski tracks follow turns without stamping stationary frames or drawing across a teleport', () => {
  const marks = new SnowMarks(() => {})
  marks.add(0.5, 1, 0, 0, undefined, 'shoe')
  marks.add(0.4, 1, 0, 0, undefined, 'pole')
  for (let i = 0; i < 90; i++) marks.ski(0, 0, 0)
  assert.equal(marks.strokes.length, 3)
  marks.ski(1, 0, 0)
  assert.equal(marks.strokes.at(-1).yaw, -Math.PI / 2)
  marks.ski(1, -1, 0)
  assert.ok(Math.abs(marks.strokes.at(-1).yaw) < 1e-8)
  const n = marks.strokes.length
  marks.ski(0, 48, 0)
  assert.equal(marks.strokes.length, n + 1)
  for (let j = 0; j < 900; j++) marks.ski(-50 + j * 0.1, 0, 0)
  assert.equal(marks.strokes.length, 130)
  const rows = marks.export()
  const restored = new SnowMarks(() => {})
  assert.ok(restored.restore(rows))
  assert.deepEqual(restored.export(), rows)
  assert.deepEqual(
    restored.strokes.slice(0, 3).map((m) => m.gear),
    ['shoe', 'pole', 'ski'],
  )
})

test('a single snow atlas preserves brush size and stays in bounds across the entire forest', () => {
  assert.equal(snowPixel(0), atlasSize / 2)
  assert.ok(snowDensity(0) > 48)
  for (let x = -radius - 0.26; x < radius + 0.26; x += 0.007) {
    const px = snowPixel(x),
      slope = snowDensity(x)
    assert.ok(slope > 14)
    const half = Math.ceil(1.23 * slope) + 2
    assert.ok(Math.floor(px) - half >= 0 && Math.floor(px) + half <= atlasSize)
    assert.ok(Math.abs((snowPixel(x + 0.0001) - snowPixel(x - 0.0001)) / 0.0002 - slope) < 0.001)
  }
})

test('hoof and paw imprints survive a save, and fresh snow covers them first', () => {
  const marks = new SnowMarks(() => {})
  marks.add(0.2, 0, 0)
  const kinds = ['deer', 'calf', 'fox', 'hare']
  kinds.forEach((name, i) => marks.add(i, 2, 0.4, 0, name))
  const rows = marks.export()
  assert.ok(marks.restore(rows))
  assert.deepEqual(
    marks.strokes.slice(1).map((m) => m.animal),
    kinds,
  )
  assert.ok(!marks.restore([[0, 0, 0, 0, 0, 99]]))
  marks.advance(0.55)
  assert.deepEqual(marks.export(), [[0.2, 0, 0, 0, 0.55]])
})

test('tracks age with snowfall and survive a relative depth reset', () => {
  const marks = new SnowMarks(() => {})
  marks.add(1, 2, 0.3)
  marks.add(4, 5, -0.1, 0.5)
  marks.advance(0.25)
  const data = marks.export()
  const copy = new SnowMarks(() => {})
  assert.equal(copy.restore(data, 2.5), true)
  assert.deepEqual(copy.export(), data)
  assert.equal(visibleFraction(copy.strokes[0], 2.5), 0.75)
  copy.advance(3.5)
  copy.advance(3.5)
  assert.equal(copy.strokes.length, 1)
  assert.equal(copy.strokes[0].radius, 0.5)
  copy.advance(4.65)
  assert.deepEqual(copy.export(), [])
})

test('a long walk retains a shovelled path without unbounded history', () => {
  const marks = new SnowMarks(() => {})
  assert.ok(marks.add(1, 2, 0.3, 0.5))
  assert.ok(marks.add(1.08, 2, 0.3, 0.5))
  for (let j = 0; j < 475; j++) marks.add(4, 3, j)
  assert.equal(marks.strokes.length, 257)
  assert.equal(marks.strokes[0].radius, 0.5)
  assert.equal(marks.strokes[0].x, 1.08)
  const data = marks.export()
  assert.ok(marks.restore(data, 5))
  assert.deepEqual(marks.export(), data)
})

test('invalid or out-of-bounds snow marks leave the old tracks unchanged', () => {
  const marks = new SnowMarks(() => {})
  assert.ok(marks.add(1, 2, 0))
  const data = marks.export()
  for (const value of [
    null,
    {},
    [1],
    [[1, 2, 3, 4, 5]],
    [[radius + 1, 0, 1, 0.5, 0]],
    [[1, 2, NaN, 0, 0]],
    [[1, 2, 0.1, 0, -0.1]],
  ]) {
    assert.equal(marks.restore(value), false)
    assert.deepEqual(marks.export(), data)
  }
  assert.equal(marks.add(radius + 1, 0, 0, 0.5), false)
  assert.equal(marks.add(2, 0, 0, 0.74), false)
})
