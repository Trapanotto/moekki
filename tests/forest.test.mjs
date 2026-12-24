import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, UnlitMaterial, Scene, Vector3 } from '../game/engine/index.ts'
import { Batch } from '../game/world/kit.ts'
import { boughs, clearance } from '../game/world/branches.ts'
import { homes, dockX, start } from '../game/grounds.ts'
import { willows } from '../game/world/understory.ts'

test('the sauna spruce grows out to the open side', () => {
  const forest = new Scene()
  const factory = boughs({ branch: null }, { bark: new UnlitMaterial() }, new Batch())
  const x = homes.sauna.x - homes.sauna.w / 2 - 1.79,
    z = homes.sauna.z + 1.3
  assert.ok(factory.plant(x, 0.3, z, 7.5, 2.24))
  factory.finish(forest)
  const matrix = new Matrix4(),
    point = new Vector3()
  let widest = 0
  for (const mesh of forest.children) {
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      for (let j = 0; j < pos.count; j++) {
        point.fromBufferAttribute(pos, j).applyMatrix4(matrix)
        assert.ok(clearance(point.x, point.z) > 0)
        widest = Math.max(widest, point.z - z)
      }
    }
  }
  assert.ok(widest > clearance(x, z))
})

test('willow stands keep clear of the arrival point and the buildings', () => {
  for (const [x, z] of willows) {
    assert.ok(clearance(x, z) > 0.9)
    assert.ok(Math.hypot(start.x - x, start.z - z) > 1.5)
  }
})

test('all spruce vertices stay outside the eaves, even for the two old intersecting trunk sites', () => {
  const scene = new Scene()
  const factory = boughs({ branch: null }, { bark: new UnlitMaterial() }, new Batch())
  for (const [x, z] of [
    [homes.sauna.x + 2.85, homes.sauna.z + 0.4],
    [homes.sauna.x - 3.03, homes.sauna.z + 1.3],
  ])
    assert.equal(factory.plant(x, 0, z, 6, 1.4), false)
  for (const h of Object.values(homes))
    for (const s of [-1, 1]) {
      for (const gap of [0.49, 0.92, 1.24, 1.68, 2.6]) {
        factory.plant(h.x + s * (h.w * 0.5 + 0.72 + gap), 0, h.z, 6, 2.5)
        factory.plant(h.x, 0, h.z + 0.51 + s * (h.d * 0.5 + 1.23 + gap), 6, 2.5)
      }
    }
  factory.finish(scene)
  const m = new Matrix4(),
    v = new Vector3()
  let count = 0
  for (const mesh of scene.children) {
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      for (let j = 0; j < vertices.count; j++) {
        v.fromBufferAttribute(vertices, j).applyMatrix4(m)
        assert.ok(clearance(v.x, v.z) > 0)
        count++
      }
    }
  }
  assert.ok(count > 10000)
})

test('spruce needles stay on low branches near the yard and share the wind of their host spray', () => {
  const forest = new Scene()
  const factory = boughs({ branch: null }, { bark: new UnlitMaterial() }, new Batch())
  assert.ok(factory.plant(-9.3, 0.3, 4.8, 7, 1.55))
  assert.ok(factory.plant(15, 0.3, 5, 7, 1.55))
  factory.finish(forest)
  const tips = forest.children.filter((o) => o.geometry.attributes.color)
  assert.equal(tips.length, 1)
  const m = new Matrix4()
  for (let i = 0; i < tips[0].count; i++) {
    tips[0].getMatrixAt(i, m)
    assert.ok(m.elements[13] < 3.47)
    assert.ok(m.elements[12] < 0)
  }
  const shaders = forest.children.map((o) => {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
    o.material.customize(shader)
    return shader
  })
  factory.animate(12.5, 0.9)
  for (const shader of shaders) {
    assert.equal(shader.uniforms.wind, shaders[0].uniforms.wind)
    assert.equal(shader.uniforms.wind.value.x, 12.5)
    assert.equal(shader.uniforms.wind.value.y, 0.9)
  }
})
