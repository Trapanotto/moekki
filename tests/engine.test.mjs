import assert from 'node:assert/strict'
import test from 'node:test'
import { occupancy } from '../game/engine/volume.ts'
import {
  BoxGeometry,
  CatmullRomCurve3,
  Group,
  IcosahedronGeometry,
  LakeMirror,
  Matrix4,
  Mesh,
  SurfaceMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RoundedBoxGeometry,
  SphereGeometry,
  Vector3,
  mergeGeometries,
  mirrorRows,
} from '../game/engine/index.ts'

test('a moving or resized reflection is never served from the idle cache', () => {
  const lake = new LakeMirror(new PlaneGeometry(1, 1), {
    textureWidth: 1024,
    textureHeight: 512,
    shader: { uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null } } },
  })
  const pose = new Matrix4()
  assert.equal(lake.updateReflection(pose, 0), true)
  assert.equal(lake.updateReflection(pose.clone(), 11), false)
  assert.equal(lake.updateReflection(pose.setPosition(0, 0.001, 0), 12), true)
  lake.target.setSize(512, 256)
  assert.equal(lake.updateReflection(pose, 13), true)
  assert.equal(lake.updateReflection(pose, 43), true)
  lake.reflections.value = false
  lake.updateReflection(pose, 44)
  lake.reflections.value = true
  assert.equal(lake.updateReflection(pose, 45), true)
  // The light mode keeps it for one more frame, but never longer.
  assert.equal(lake.updateReflection(pose.setPosition(0, 0.002, 0), 80, true), false)
  assert.equal(lake.updateReflection(pose, 91, true), true)
})

test('resting matrices are kept and follow every move, turn, scale and new parent', () => {
  const root = new Group(),
    arm = new Group(),
    hand = new Group(),
    other = new Group()
  root.add(arm, other)
  arm.add(hand)
  hand.position.set(1, 0, 0)
  other.position.set(0, 0, 9)
  const at = () => {
    root.updateWorldMatrix(false, true)
    const m = hand.matrixWorld.elements
    return [m[12], m[13], m[14]].map((n) => Math.round(n * 1e4) / 1e4 + 0)
  }
  assert.deepEqual(at(), [1, 0, 0])
  assert.deepEqual(at(), [1, 0, 0])
  root.position.set(0, 2, 0)
  assert.deepEqual(at(), [1, 2, 0])
  arm.rotation.set(0, 0, Math.PI / 2)
  assert.deepEqual(at(), [0, 3, 0])
  arm.scale.set(2, 2, 2)
  assert.deepEqual(at(), [0, 4, 0])
  // A move seen first through the child alone still reaches the whole tree.
  root.position.set(0, 0, 0)
  hand.updateWorldMatrix(true, false)
  assert.deepEqual(at(), [0, 2, 0])
  other.add(hand)
  assert.deepEqual(at(), [1, 0, 9])
})

test('reflection culling retains a wave margin and follows the camera pitch', () => {
  const camera = new PerspectiveCamera(60, 1.6, 0.035, 420)
  const rows = (tilt, roll = 0) => {
    camera.rotation.set(tilt, -0.488, roll, 'YXZ')
    camera.updateWorldMatrix(false, false)
    return mirrorRows(camera.matrixWorld.clone().invert(), camera.projectionMatrix, 720, 0.105)
  }
  assert.equal(rows(0), 456)
  assert.equal(rows(-0.9), 720)
  assert.ok(rows(-0.2) > rows(0))
  assert.equal(rows(1.35), 0)
  assert.ok(rows(0, 0.014) > rows(0))
  assert.ok(rows(0, 0.014) < 480)
  assert.equal(rows(0, 0.014), rows(0, -0.014))
  assert.equal(rows(0.2, 0.1), 720)
})

test('baked light blockers follow parent transforms and skip moving doors', () => {
  const room = new Group()
  room.position.set(-7, 5, -3)
  const frame = new Group()
  frame.position.set(1, 1, 1)
  frame.rotation.y = Math.PI / 2
  room.add(frame)
  const plane = new Mesh(new PlaneGeometry(1.25, 1.25), new SurfaceMaterial())
  plane.castShadow = true
  frame.add(plane)
  const door = new Group(),
    leaf = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new SurfaceMaterial())
  leaf.castShadow = true
  door.add(leaf)
  door.position.set(0.5, 1, 1)
  room.add(door)
  const field = occupancy(room, room.position, 32, 32, 32, 16, door)
  const data = field.data
  const at = (x, y, z) => data[x + 32 * (y + 32 * z)]
  for (let y = 8; y <= 24; y++)
    for (let z = 8; z <= 24; z++) {
      assert.equal(at(16, y, z) || at(15, y, z), 255)
      assert.equal(at(8, y, z), 0)
    }
  assert.equal(data.slice(0, 32 * 32).some(Boolean), false)
  assert.ok(data.some(Boolean))
  assert.equal(
    data.filter(Boolean).length,
    data.filter((value, i) => value && [15, 16].includes(i % 32)).length,
  )
})

test('a child grip survives a round trip through a scaled and rotated camera rig', () => {
  const parent = new Group(),
    camera = new PerspectiveCamera(64, 1.5, 0.035, 420),
    hand = new Group()
  parent.add(camera)
  camera.add(hand)
  parent.position.set(-4.82, 0.42, 5.53)
  camera.rotation.set(-0.23, -0.488, 0, 'YXZ')
  hand.scale.set(0.46, 0.69, 0.27)
  hand.position.set(0.08, -0.18, -0.55)
  const point = new Vector3(0.041, 0.032, 0.015)
  const world = hand.localToWorld(point.clone())
  assert.ok(world.distanceTo(point) > 5)
  assert.ok(hand.worldToLocal(world).distanceTo(point) < 1e-5)
  const before = hand.getWorldPosition(new Vector3())
  parent.position.x += 0.65
  assert.ok(Math.abs(hand.getWorldPosition(new Vector3()).x - before.x - 0.65) < 1e-6)
})

test('perspective uses WebGL clip depth and the inverse recovers surface points', () => {
  const camera = new PerspectiveCamera(64, 16 / 9, 0.035, 420)
  for (const [z, expected] of [
    [-0.035, -1],
    [-420, 1],
  ]) {
    const p = new Vector3(0, 0, z).applyMatrix4(camera.projectionMatrix)
    assert.ok(Math.abs(p.z - expected) < 1e-5)
  }
  const m = new Matrix4().multiply(camera.projectionMatrixInverse, camera.projectionMatrix)
  const p = new Vector3(1.235, -0.86, -5.51)
  assert.ok(p.distanceTo(p.clone().applyMatrix4(m)) < 0.0001)
})

test('solid primitives face outward and provide finite normals', () => {
  for (const g of [
    new BoxGeometry(2, 3, 4),
    new RoundedBoxGeometry(3, 2, 1, 3, 0.1),
    new SphereGeometry(1, 20, 11),
    new IcosahedronGeometry(1, 3),
  ]) {
    const a = g.attributes.position
    assert.ok(g.attributes.normal.array.every(Number.isFinite))
    const vertex = (i) => new Vector3().fromBufferAttribute(a, g.index?.getX(i) ?? i)
    const n = g.index?.count ?? a.count
    for (let i = 0; i < n; i += 3) {
      const p = vertex(i)
      const normal = vertex(i + 1)
        .sub(p)
        .cross(vertex(i + 2).sub(p))
      if (normal.length() > 1e-7) assert.ok(normal.dot(p) > 0, g.constructor.name)
    }
  }
})
test('batched terrain promotes indices before crossing 65535 vertices', () => {
  const a = new PlaneGeometry(3, 1, 180, 200),
    b = new PlaneGeometry(2, 3, 180, 200)
  const merged = mergeGeometries([a, b])
  assert.ok(merged.index.array instanceof Uint32Array)
  assert.equal(merged.index.getX(a.index.count), a.attributes.position.count)
  assert.equal(merged.index.array.at(-1), merged.attributes.position.count - 1)
})
test('distance along a closed wildlife route is continuous at the seam', () => {
  const path = new CatmullRomCurve3(
    [
      [0, 0],
      [1, -4],
      [4, -5],
      [6, -2],
      [6, 0],
      [3, 1],
    ].map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  assert.ok(path.getPointAt(0).distanceTo(path.getPointAt(1)) < 1e-6)
  assert.ok(path.getTangentAt(0).dot(path.getTangentAt(1)) > 0.999)
  const stride = path.getLength() / 100
  for (let j = 0; j < 100; j++) {
    const len = path.getPointAt(j / 100).distanceTo(path.getPointAt((j + 1) / 100))
    assert.ok(Math.abs(stride - len) < stride * 0.04)
  }
})
