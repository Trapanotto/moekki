import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../game/engine/glsl.ts'
import { Device } from '../game/engine/gpu.ts'
import { ShaderMaterial, DataTexture } from '../game/engine/scene.ts'
import { PlaneGeometry, Mesh, Scene, SurfaceMaterial, InstancedMesh, Texture } from '../game/engine/index.ts'

const scene = new Scene()
const plane = new PlaneGeometry(1, 1)
const basic = new SurfaceMaterial()
const grain = new Texture()
const mapped = new SurfaceMaterial({ map: grain, bumpMap: grain, roughnessMap: grain })
const plain = new Mesh(plane, basic)

test('snow updates coalesce rows into independent rectangles and restore unpack state', () => {
  const calls = [],
    states = []
  const noop = () => {}
  const device = new Device({
    TEXTURE_2D: 3553,
    TEXTURE_3D: 32879,
    getExtension: () => null,
    getInternalformatParameter: () => new Int32Array([4, 2]),
    createTexture: () => ({}),
    bindTexture: noop,
    pixelStorei: (name, value) => {
      if (name === 'row') states.push(value)
    },
    UNPACK_ROW_LENGTH: 'row',
    texImage2D: noop,
    texParameteri: noop,
    generateMipmap: noop,
    texSubImage2D: (_t, _level, x, y, w, h, _f, _s, _data, offset) => calls.push([x, y, w, h, offset]),
  })
  const texture = new DataTexture(new Uint8Array(256), 8, 8)
  device.bindTexture(texture)
  for (const y of [1, 2, 3]) texture.addUpdateRange(y * 32 + 4, 16)
  for (const y of [4, 5]) texture.addUpdateRange(y * 32 + 12, 12)
  texture.needsUpdate = true
  device.bindTexture(texture)
  device.bindTexture(texture)
  assert.deepEqual(states, [8, 0])
  assert.deepEqual(calls, [
    [1, 1, 4, 3, 36],
    [3, 4, 3, 2, 140],
  ])
  assert.equal(texture.ranges.length, 0)
})

test('screen programs can queue before the world exists and outdoor models skip the room branch', () => {
  const screen = new ShaderMaterial({
    vertexShader: 'void main(){}',
    fragmentShader: 'void main(){}',
    uniforms: {},
  })
  assert.doesNotThrow(() => source(new Mesh(plane, screen), screen, undefined, false, true))
  const forest = new Scene()
  forest.lighting.shade = 'ROOM_PATH'
  forest.lighting.exterior = 'SNOW_PATH'
  const material = new SurfaceMaterial()
  assert.match(source(plain, material, forest).fragmentShader, /ROOM_PATH/)
  material.outdoor = true
  const { fragmentShader } = source(plain, material, forest)
  assert.match(fragmentShader, /SNOW_PATH/)
  assert.doesNotMatch(fragmentShader, /ROOM_PATH/)
})
test('mapped, flat and instanced planks share one lighting fragment stage', () => {
  const a = source(plain, basic, scene)
  const b = source(new InstancedMesh(plane, mapped, 2), mapped, scene)
  assert.equal(a.fragmentShader, b.fragmentShader)
  assert.equal(a.vertexShader,b.vertexShader)
  assert.equal(a.uniforms.drawInstances.value,false)
  assert.equal(b.uniforms.drawInstances.value,true)
  assert.match(b.vertexShader,/if\(drawInstances\)model\*=instanceMatrix/)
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
