import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Group,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  PointLight,
  Scene,
  SurfaceMaterial,
  Texture,
} from '../game/engine/index.ts'
import { snowmobile, treadPoint } from '../game/world/snowmobile.ts'
import { parking } from '../game/snowmobile.ts'

test('track displacement is signed with continuous position and tangent around both axles', () => {
  const start = treadPoint(0)
  assert.ok(treadPoint(0.1).z > start.z)
  assert.ok(treadPoint(-0.1).z < start.z)
  const step = 0.0001
  for (let j = -720; j < 720; j++) {
    const s = j * 0.01
    const a = treadPoint(s),
      b = treadPoint(s + step)
    assert.ok(Math.abs((b.z - a.z) / step - Math.cos(a.a)) < 0.0003)
    assert.ok(Math.abs((b.y - a.y) / step - Math.sin(a.a)) < 0.0003)
    assert.ok(a.y > 0.025 && a.y < 0.393)
    assert.ok(a.z > -0.184 && a.z < 1.292)
  }
})

test('sled uses moving shadows, keeps hands out of photos and only illuminates the trail during a ride', () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const palette = {
    leather: new Texture(),
    fingertip: new Texture(),
    yarn: new Texture(),
    graphite: new SurfaceMaterial(),
    nickel: new SurfaceMaterial(),
    enamel: new SurfaceMaterial(),
  }
  // Drawing commands do not need a DOM in a geometry test.
  const ctx = new Proxy({}, { get: () => () => ctx })
  const document = globalThis.document
  let update
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    update = snowmobile(scene, palette, camera)
  } finally {
    if (document) globalThis.document = document
    else delete globalThis.document
  }
  let light,
    belt,
    handRig,
    batchCount = 0
  scene.traverse((m) => {
    if (m instanceof PointLight) light = m
    if (m instanceof InstancedMesh) belt = m
    if (m instanceof Group && m.layers.mask === 2 && m.parent?.layers.mask === 1) handRig = m
    if (m instanceof Mesh) {
      assert.equal(m.castShadow, false)
      batchCount++
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
    }
  })
  assert.ok(batchCount <= 64)
  let now = 1
  const frame = (ride, photo, distance = 0) => {
    // The hands close around the bars within a second of mounting.
    for (let i = 0; i < 12; i++)
      update({ ...parking, distance, steer: 0.4, throttle: 1, speed: 18 }, (now += 0.1), 1 / 60, ride, photo)
    scene.updateWorldMatrix(false, true)
    scene.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
  }
  frame(false, false)
  assert.equal(light.visible, false)
  assert.equal(handRig.visible, false)
  const before = belt.instanceMatrix.array.slice()
  frame(true, false, 1.1)
  assert.equal(light.visible, true)
  assert.equal(handRig.visible, true)
  assert.notDeepEqual(belt.instanceMatrix.array, before)
  frame(true, true, 1.2)
  assert.equal(handRig.visible, false)
  assert.equal(light.visible, true)
  frame(false, false)
  assert.equal(light.visible, false)
  assert.equal(handRig.visible, false)
  assert.deepEqual(belt.instanceMatrix.array, before)
})
