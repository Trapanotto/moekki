import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../game/engine/glsl.ts'
import { PlaneGeometry, Mesh, Scene, SurfaceMaterial, InstancedMesh, Texture } from '../game/engine/index.ts'

const scene = new Scene()
const plane = new PlaneGeometry(1, 1)
const basic = new SurfaceMaterial()
const grain = new Texture()
const mapped = new SurfaceMaterial({ map: grain, bumpMap: grain, roughnessMap: grain })
const plain = new Mesh(plane, basic)

test('mapped, flat and instanced planks share one lighting fragment stage', () => {
  const a = source(plain, basic, scene)
  const b = source(new InstancedMesh(plane, mapped, 2), mapped, scene)
  assert.equal(a.fragmentShader, b.fragmentShader)
  assert.notEqual(a.vertexShader, b.vertexShader)
  assert.match(b.vertexShader, /#define INSTANCED/)
})

test('shadow specialization preserves cutouts and wind, omitting surface-only inputs', () => {
  const solid = source(plain, basic, scene, true)
  assert.equal(source(plain, mapped, scene, true).fragmentShader, solid.fragmentShader)
  const needle = new SurfaceMaterial({ map: grain, alphaTest: 0.42 })
  needle.customize = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('/*deform*/', 'transformed.x+=.01;')
  }
  const cutout = source(plain, needle, scene, true)
  assert.match(cutout.vertexShader, /transformed.x\+=.01/)
  assert.match(cutout.fragmentShader, /#define ALBEDO/)
  assert.doesNotMatch(solid.fragmentShader, /#define ALBEDO/)
})
