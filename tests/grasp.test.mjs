import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '../game/engine/math.ts'
import { alignGrip, approachGrip, elbowJoint } from '../game/world/grasp.ts'

test('the wrist follows the tool axis and closes at its true depth', () => {
  for (const sign of [1, -1]) {
    for (const tool of [
      [0.197, 0.308, 0.043],
      [1, 0, 0],
      [0.02, 0.02, 1],
      [0.789, 0.09, 0],
    ]) {
      const direction = new Vector3(...tool).normalize()
      const q = alignGrip(direction, sign * 1.29)
      const knuckles = new Vector3(0, 1, 0).applyQuaternion(q)
      assert.ok(Math.abs(knuckles.dot(direction)) > 0.99999)
    }
    for (const depth of [0.31, 0.92, 1.43, 3.52, 5.1]) {
      const target = new Vector3(sign * 0.124, -0.251, -depth)
      const touched = approachGrip(target, sign, 1)
      assert.ok(touched.point.clone().multiplyScalar(touched.depth).distanceTo(target) < 1e-8)
      const back = approachGrip(target, sign, 0)
      assert.ok(back.point.y < -0.44)
      assert.equal(back.depth, 1)
    }
  }
})

test('elbows stay below the picture through a cross-body reach and mirror with the shoulder', () => {
  const offset = new Vector3()
  let last
  for (let step = 0; step <= 100; step++) {
    const { point } = approachGrip(new Vector3(2.8, -0.31, -3.2), -1, step / 100)
    const left = elbowJoint(point, -1, offset)
    point.x *= -1
    const right = elbowJoint(point, 1, offset)
    assert.ok(left.y < left.z * 0.79 - 0.1)
    assert.ok(Math.abs(left.x + right.x) < 1e-8)
    assert.ok(Math.abs(left.y - right.y) < 1e-8)
    if (last) assert.ok(left.distanceTo(last) < 0.07)
    last = left
  }
})
