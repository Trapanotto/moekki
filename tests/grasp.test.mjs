import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from '../game/engine/math.ts'
import { alignGrip, approachGrip, elbowJoint, contactPhase, contactPoint } from '../game/world/grasp.ts'
import { restPose, restScale, restRotation, carryPose } from '../game/world/carry.ts'
import { Mesh, PerspectiveCamera, Texture, Scene } from '../game/engine/index.ts'
import { source } from '../game/engine/glsl.ts'
import { reachingHand } from '../game/world/hands.ts'
import { Grasp } from '../game/grasp.ts'

test('a deliberate shove applies the stronger impulse just once at the release frame', () => {
  const run = (force) => {
    const calls = []
    const hand = new Grasp(
      () => {},
      () => {},
      () => {},
    )
    hand.active = { kind: 'move', slot: 'coffee', progress: 0.54 }
    const stay = {
      holding: 'coffee',
      placed: { coffee: { pos: [0, 1, 0], velocity: [0, 0, 0] } },
      release: (_, impulse) => calls.push(impulse),
    }
    const player = { view: { yaw: 0.34 } }
    hand.nudge(stay, player, force)
    hand.nudge(stay, player, force)
    assert.equal(calls.length, 1)
    assert.equal(hand.active.kind, 'withdraw')
    return Math.hypot(...calls[0])
  }
  assert.ok(Math.abs(run(true) / run(false) - 2.6) < 1e-8)
})

test('one compiled glove program covers both arms, with two real contact points on a full pail', () => {
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 420)
  const reach = reachingHand(camera, {
    leather: new Texture(),
    fingertip: new Texture(),
    yarn: new Texture(),
  })
  const scene = new Scene()
  scene.add(camera)
  const programs = new Set(),
    parts = []
  camera.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const shader = source(node, node.material, scene)
    programs.add(shader.vertexShader + shader.fragmentShader)
    parts.push(shader.uniforms.part.value)
  })
  assert.equal(programs.size, 1)
  assert.deepEqual(parts.sort(), [0, 0, 1, 1, 2, 2])
  const rig = camera.children[0]
  const [left, right] = rig.children.map((arm) => arm.children[0])
  const at = [0, -0.19, -1.4]
  reach(at, 0.56, 'water', 0, 1, 0, 0, undefined, 3)
  assert.equal(carryPose('walk', 'water', 3), 'both')
  assert.ok(left.visible && right.visible)
  assert.ok(left.getWorldPosition(new Vector3()).distanceTo(new Vector3(-0.126, 0.038, -1.397)) < 1e-5)
  assert.ok(right.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, 0.11, -1.4)) < 1e-5)
  reach(at, 0.56, 'water', 0, 1, 0, 0, undefined, 2)
  assert.equal(carryPose('walk', 'water', 2), 'right')
  assert.ok(!left.visible && right.visible)
  reach()
  assert.equal(rig.visible, false)
})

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

test('an empty, tipped vessel finishes below the frame before entering the pack', () => {
  for (const lens of [54, 64, 82]) {
    const camera = new PerspectiveCamera(lens, 1.4, 0.035, 420)
    camera.rotation.set(-0.72, 2.55, -0.067, 'YXZ')
    camera.position.set(3, 2, 1)
    for (const key of ['water', 'coffee']) {
      const at = restPose(key, camera, 0)
      const grip = contactPoint(at, key, 0, restScale(key), 1, 0, 0, restRotation(key, camera))
      const hand = camera.worldToLocal(grip)
      assert.ok(hand.y + 0.026 < hand.z * Math.tan((lens * Math.PI) / 360))
      const tipped = contactPoint([1, 2, 3], key, 0, 1, 1, 0, Math.PI * 0.5)
      assert.ok(
        tipped.distanceTo(key === 'water' ? new Vector3(0.7, 2, 3) : new Vector3(0.998, 2.108, 3.003)) < 1e-7,
      )
    }
  }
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
