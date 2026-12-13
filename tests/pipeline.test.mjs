import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry,
  Geometry,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  PlaneGeometry,
  RoundedBoxGeometry,
  Scene,
  SphereGeometry,
  SurfaceMaterial,
  Texture,
  Vector2,
} from '../game/engine/index.ts'
import { source } from '../game/engine/glsl.ts'
import { sway } from '../game/world/sway.ts'
import { fibreLight } from '../game/world/fibreLight.ts'

test('board rounding and unit spheres never expose shared mutable streams', () => {
  // A narrow first cut is deliberately rounded all the way to its centre.
  const first = new RoundedBoxGeometry(2, 0.05, 0.54, 2, 0.075)
  const unit = new SphereGeometry(1, 24, 16)
  for (const g of [first, unit]) {
    for (const k of ['position', 'normal', 'uv']) g.attributes[k].array.fill(99)
    g.index.array.fill(9999)
  }
  const second = new RoundedBoxGeometry(2, 0.8, 0.6, 2, 0.02)
  for (const g of [second, new SphereGeometry(1, 24, 16)]) {
    const { position, uv, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-6)
      assert.ok(Math.abs(position.getX(i)) <= 1)
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1)
    }
    assert.ok(g.index.array.every((i) => i < position.count))
  }
  assert.ok(
    Math.abs(Math.max(...second.attributes.position.array.filter((_, i) => i % 3 === 1)) - 0.4) < 1e-6,
  )
})

test('generated surfaces use exact stream sizes and widen indices before crossing the short limit', () => {
  const big = new PlaneGeometry(5, 6, 256, 256)
  assert.ok(big.index.array instanceof Uint32Array)
  assert.equal(big.index.count, 256 * 256 * 6)
  assert.equal(big.index.array.at(-1), 257 * 257 - 1)
  const cube = new BoxGeometry(1, 1, 1, 2, 3, 4)
  assert.equal(cube.index.count, 12 * (2 * 3 + 3 * 4 + 2 * 4))
  assert.equal(cube.attributes.position.count, 2 * (3 * 4 + 4 * 5 + 3 * 5))
  assert.equal(new IcosahedronGeometry(1, 3).attributes.position.count, 60 * 16)
})
test('instanced reeds, yard sedges and the grass patch share colour stages and specialize just the instanced shadow transform', () => {
  const scene = new Scene(),
    geo = new Geometry(),
    wind = { value: new Vector2() },
    tex = new Texture()
  for (const shadow of [false, true]) {
    const shaders = ['patch', 'bank', 'reed'].map((kind, i) => {
      const mat = new SurfaceMaterial()
      mat.lightingModel = fibreLight
      mat.customize = sway(kind, wind, tex)
      const mesh = i === 2 ? new InstancedMesh(geo, mat, 2) : new Mesh(geo, mat)
      return source(mesh, mat, scene, shadow)
    })
    assert.deepEqual(
      shaders.map((s) => s.uniforms.vegetation.value),
      [0, 1, 2],
    )
    assert.equal(new Set(shaders.map((s) => s.vertexShader)).size, shadow ? 2 : 1)
    assert.equal(new Set(shaders.map((s) => s.fragmentShader)).size, 1)
  }
})
