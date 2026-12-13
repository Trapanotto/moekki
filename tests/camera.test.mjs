import test from 'node:test'
import assert from 'node:assert/strict'
import { sensorFov, shoulderCamera } from '../game/camera.ts'
import { carryPose } from '../game/world/carry.ts'

test('the lens keeps the same central scale from wide angle to photo zoom', () => {
  for (const fov of [24, 54, 64, 84]) {
    assert.equal(sensorFov(fov, 0), fov)
    for (const k of [0.3, 0.68, 1]) {
      const tangent = Math.tan((sensorFov(fov, k) * Math.PI) / 360)
      assert.ok(Math.abs(tangent * (1 - 0.103 * k) - Math.tan((fov * Math.PI) / 360)) < 1e-9)
    }
  }
})

const stride = {
  mode: 'walk',
  speed: 3.5,
  yaw: 0,
  sprint: 0.51,
  stride: 0.86,
  vx: 1,
  vz: -3.35,
  turnRate: -1.2,
}
test('camera damping is frame-rate independent and uses no input at rest', () => {
  const pose = (n) => {
    const follow = shoulderCamera()
    let result
    for (let i = 0; i < n; i++) result = follow(stride, 0.2 / n, 1)
    assert.deepEqual(follow({ ...stride, speed: 0, sprint: 0 }, 0, 1), result)
    return result
  }
  const a = pose(6),
    b = pose(48)
  assert.ok(a.widen > 0 && a.widen < 2.6)
  assert.ok(a.roll < 0 && Math.abs(a.roll) < 0.03)
  for (const k of ['roll', 'pitch', 'widen']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9)
})
test('zero movement, still photos and seated views carry no roll, pitch or zoom', () => {
  const rig = shoulderCamera(),
    level = { roll: 0, pitch: 0, widen: 0 }
  for (const [v, weight] of [
    [stride, 0],
    [undefined, 1],
    [{ ...stride, mode: 'pier' }, 1],
  ]) {
    rig(stride, 0.15, 1)
    assert.deepEqual(rig(v, 0.001, weight), level)
    assert.deepEqual(rig({ ...stride, speed: 0, sprint: 0, vx: 0, vz: 0, turnRate: 0 }, 0.02, 1), level)
  }
})

test('pitch follows acceleration and release, with a level horizon at walking speed', () => {
  const follow = shoulderCamera()
  const walk = { mode: 'walk', speed: 2.42, yaw: 0, stride: 0, vx: 0, vz: -2.42 }
  const still = { ...walk, speed: 0, vz: 0, turnRate: 8 }
  const level = { roll: 0, pitch: 0, widen: 0 }
  assert.deepEqual(follow(still, 0.1, 1), level)
  const start = follow(walk, 0.1, 1)
  assert.ok(start.pitch < -0.002 && start.pitch > -0.009)
  for (let i = 0; i < 120; i++) {
    walk.stride += 0.114
    const pose = follow(walk, 1 / 60, 1)
    assert.ok(Math.abs(pose.roll) < 0.01)
    assert.equal(pose.widen, 0)
    if (i > 90) assert.ok(Math.abs(pose.pitch) < 0.000001)
  }
  const braking = follow(still, 0.1, 1)
  assert.ok(braking.pitch > 0.002 && braking.pitch < 0.009)
  for (let i = 0; i < 120; i++) follow(still, 1 / 60, 1)
  assert.deepEqual(follow(still, 1 / 60, 1), level)
})

test('standing, walking and sprinting reserve the frame for active grips and gestures', () => {
  assert.equal(carryPose('walk', null), 'hidden')
  assert.equal(carryPose('walk', 'water'), 'right')
  assert.equal(carryPose('walk', 'coffee'), 'right')
  assert.equal(carryPose('walk', 'wood'), 'both')
  assert.equal(carryPose('bench', null), 'seated')
  assert.equal(carryPose('float', 'wood'), 'hidden')
  assert.equal(carryPose('dip', 'coffee'), 'hidden')
})
