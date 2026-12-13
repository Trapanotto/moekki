import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from '../game/engine/math.ts'
import { alignGrip, approachGrip, elbowJoint, contactPhase, contactPoint } from '../game/world/grasp.ts'
import { restPose, restScale, restRotation, carryPose } from '../game/world/carry.ts'
import { PerspectiveCamera } from '../game/engine/index.ts'

test('the moving handle stays locked until release, with a separate finger lead and wrist return', () => {
  assert.equal(contactPhase(0).amount, 0)
  assert.equal(contactPhase(1).amount, 0)
  assert.ok(contactPhase(0.31).delay > 0)
  assert.ok(contactPhase(0.78).delay < 0)
  for (let j = 40; j <= 72; j++) {
    const phase = contactPhase(j / 100)
    assert.equal(phase.amount, 1)
    assert.equal(phase.spread, 0)
    const anchor = contactPoint([j, 2, 5], 'coffee', Math.PI / 2, 0.5)
    assert.ok(anchor.distanceTo(new Vector3(j + 0.0015, 2.001, 5 - 0.054)) < 1e-8)
  }
})

test('carried origins are transformed even on the first frame after turning', () => {
  const camera = new PerspectiveCamera(64, 1.56, 0.035, 420)
  camera.position.set(4, 2, 1)
  camera.rotation.set(-0.41, 0.82, 0.03, 'YXZ')
  const local = camera
    .worldToLocal(new Vector3(...restPose('coffee', camera)))
    .multiplyScalar(1 / restScale('coffee'))
  assert.ok(local.distanceTo(new Vector3(0.139, -0.177, -0.442)) < 1e-5)
  assert.equal(carryPose('walk', null), 'hidden')
})

test('a tipped pail and a rolled lamp move their handles with the body', () => {
  const pitch = contactPoint([2, 3, 4], 'water', 0, 1, 1, Math.PI / 2)
  assert.ok(pitch.distanceTo(new Vector3(2, 3, 4.3)) < 1e-8)
  const roll = contactPoint([2, 3, 4], 'lamp', 0, 0.5, -1, 0, Math.PI / 2)
  assert.ok(roll.distanceTo(new Vector3(2 - 0.263, 3, 4)) < 1e-8)
})

test('the mug handle arrives at the carry pose without changing tilt or contact at handoff', () => {
  const camera = new PerspectiveCamera(64, 1.56, 0.035, 420)
  camera.position.set(4.63, 2.19, 0.78)
  const offset = new Vector3(0.108, 0.002, 0.003).applyQuaternion(
    new Quaternion().fromEuler(new Euler(0.078, -0.12, -0.019)),
  )
  const expected = new Vector3(0.139, -0.177, -0.442).add(offset)
  for (const pitch of [-1.08, -0.66, 0, 0.32]) {
    for (const yaw of [-3.13, -1.12, 0.38, 3.14]) {
      camera.rotation.set(pitch, yaw, 0.094, 'YXZ')
      const target = restPose('coffee', camera)
      const scale = restScale('coffee')
      const rotation = restRotation('coffee', camera)
      const anchor = contactPoint(target, 'coffee', yaw, scale, 1, 0, 0, rotation)
      const local = camera.worldToLocal(anchor).multiplyScalar(1 / scale)
      const { point, depth } = approachGrip(local, 1, 1)
      assert.equal(depth, 1)
      assert.ok(point.distanceTo(expected) < 1e-5)
    }
  }
})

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
