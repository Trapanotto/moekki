import test from 'node:test'
import assert from 'node:assert/strict'
import { sensorFov, shoulderCamera } from '../game/camera.ts'

test('the lens keeps the same central scale from wide angle to photo zoom', () => {
  for (const fov of [24, 54, 64, 84]) {
    assert.equal(sensorFov(fov, 0), fov)
    for (const k of [0.3, 0.68, 1]) {
      const tangent = Math.tan((sensorFov(fov, k) * Math.PI) / 360)
      assert.ok(Math.abs(tangent * (1 - 0.103 * k) - Math.tan((fov * Math.PI) / 360)) < 1e-9)
    }
  }
})

const stride = { mode: 'walk', speed: 3.5, yaw: 0, stride: 0.86, vx: 1, vz: -3.35, turnRate: -1.2 }
test('camera damping is frame-rate independent and uses no input at rest', () => {
  const pose = (n) => {
    const follow = shoulderCamera()
    let result
    for (let i = 0; i < n; i++) result = follow(stride, 0.2 / n, 1)
    assert.deepEqual(follow({ ...stride, speed: 0 }, 0, 1), result)
    return result
  }
  const a = pose(6),
    b = pose(48)
  assert.ok(a.widen > 0 && a.widen < 2.6)
  assert.ok(a.roll < 0 && Math.abs(a.roll) < 0.03)
  assert.ok(Math.abs(a.roll - b.roll) < 1e-9 && Math.abs(a.widen - b.widen) < 1e-9)
})
test('zero movement, still photos and seated views carry no roll or zoom', () => {
  const rig = shoulderCamera(),
    level = { roll: 0, widen: 0 }
  for (const [v, weight] of [
    [stride, 0],
    [undefined, 1],
    [{ ...stride, mode: 'pier' }, 1],
  ]) {
    rig(stride, 0.15, 1)
    assert.deepEqual(rig(v, 0.001, weight), level)
    assert.deepEqual(rig({ ...stride, speed: 0, vx: 0, vz: 0, turnRate: 0 }, 0.02, 1), level)
  }
})
