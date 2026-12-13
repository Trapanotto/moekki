import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpackFields } from '../game/engine/staticFields.ts'
import { ShadowArray } from '../game/engine/targets.ts'
import { glints } from '../game/world/glints.ts'
import { Device } from '../game/engine/gpu.ts'
import { Texture } from '../game/engine/scene.ts'

test('precomputed occlusion volumes keep all three layers with one bit per voxel', () => {
  const bytes = gunzipSync(readFileSync(new URL('../public/varjo.bin', import.meta.url)))
  const fields = unpackFields(bytes)
  assert.deepEqual(
    fields.map((t) => [t.width, t.height, t.depth]),
    [
      [192, 96, 224],
      [192, 96, 224],
      [224, 48, 240],
    ],
  )
  let offset = 0
  for (const field of fields) {
    assert.ok(field.data.includes(0) && field.data.includes(255))
    for (let k = 0; k < field.data.length; k += 8) {
      let word = 0
      for (let i = 0; i < 8; i++) if (field.data[k + i] === 255) word |= 1 << i
      if (bytes[offset++] !== word) assert.fail('occupancy bit order changed')
    }
  }
  assert.equal(offset, bytes.length)
  assert.throws(() => unpackFields(bytes.subarray(1)), /atlas size/)
})
test('immutable shadow layers are validated once before use, with no queries during construction', () => {
  let checks = 0,
    created = 0,
    bound
  const calls = []
  const noop = () => {}
  const gl = {
    createTexture: () => ({}),
    bindTexture: noop,
    texStorage3D: noop,
    texParameteri: noop,
    createFramebuffer: () => ++created,
    bindFramebuffer: (_, n) => (bound = n),
    framebufferTextureLayer: (_fb, _target, _image, _mip, i) => calls.push([bound, i]),
    drawBuffers: noop,
    readBuffer: noop,
    FRAMEBUFFER_COMPLETE: 1,
    checkFramebufferStatus: () => {
      checks++
      return 1
    },
    viewport: noop,
    depthMask: noop,
    clear: noop,
  }
  const map = new ShadowArray(gl, 512, 5)
  assert.equal(checks, 0)
  map.validate()
  assert.equal(checks, 5)
  map.validate()
  for (let i = 0; i < 120; i++) {
    map.begin(i % 5)
    assert.equal(bound, (i % 5) + 1)
  }
  assert.equal(checks, 5)
  assert.deepEqual(calls, [
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 3],
    [5, 4],
  ])
  assert.throws(
    () => new ShadowArray({ ...gl, checkFramebufferStatus: () => 0 }, 512, 1).validate(),
    /Shadow target/,
  )
})
test('glossy finishes share shader code and keep distinct clocks and material selectors', () => {
  const shaders = ['coffee', 'water', 'chimney', 'scales', 'fin', 'dorsal'].map((kind, i) => {
    const s = { uniforms: {}, fragmentShader: '/*pigment*/ /*finish*/ float extinction=' }
    glints(kind, { value: i })(s)
    assert.equal(s.uniforms.filmClock.value, i)
    return s
  })
  assert.equal(new Set(shaders.map((s) => s.fragmentShader)).size, 1)
  assert.equal(new Set(shaders.map((s) => s.uniforms.filmKind.value)).size, 6)
})
test('sampler cache survives program switches and invalidates on update and next render pass', () => {
  let writes = 0,
    binds = 0
  const d = new Device({
    getExtension: () => null,
    getInternalformatParameter: () => [],
    activeTexture() {},
    useProgram() {},
    uniform1i() {
      writes++
    },
  })
  d.bindTexture = () => {
    binds++
  }
  const material = () => ({ bindings: new Map([['tex', { loc: {}, type: 2, unit: 0 }]]) })
  const a = material(),
    b = material(),
    one = new Texture(),
    two = new Texture()
  d.use(a)
  d.uniform('tex', one)
  d.uniform('tex', one)
  d.use(b)
  d.uniform('tex', two)
  d.use(a)
  d.uniform('tex', one)
  one.needsUpdate = true
  d.uniform('tex', one)
  d.beginPass()
  d.uniform('tex', one)
  assert.equal(writes, 2)
  assert.equal(binds, 5)
})

test('outdoor draws can start before the interior program links, then all material references advance together', async () => {
  const deleted = []
  let done = false,
    next = 0
  const gl = {
    getExtension: (name) => (name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 10 } : null),
    getInternalformatParameter: () => [],
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    LINK_STATUS: 3,
    ACTIVE_UNIFORMS: 4,
    FLOAT: 5,
    createProgram: () => ++next,
    createShader: () => ({}),
    attachShader() {},
    linkProgram() {},
    compileShader() {},
    shaderSource() {},
    useProgram() {},
    getActiveUniform: (id) => ({ name: id === 1 ? 'door' : 'fire', type: 5 }),
    getUniformLocation: () => ({}),
    getProgramParameter(id, field) {
      if (field === 10) return id === 1 || done
      if (field === 3) return true
      if (field === 4) return 1
      throw Error('Unexpected program query')
    },
    deleteProgram: (id) => deleted.push(id),
  }
  const d = new Device(gl)
  const first = d.stageProgram('vertex', 'interior', 'yard')
  const same = d.program('vertex', 'interior')
  assert.equal(first, same)
  await d.prepare()
  assert.equal(first.id, 1)
  assert.ok(first.bindings.has('door'))
  d.use(first)
  first.pass = 16
  d.resolveProgram()
  assert.equal(same.id, 1)
  done = true
  d.resolveProgram()
  assert.equal(same.id, 2)
  assert.equal(same.pass, -1)
  assert.ok(same.bindings.has('fire'))
  assert.equal(d.use(same), true)
  d.resolveProgram()
  assert.deepEqual(deleted, [1])
  const serial = new Device({ ...gl, getExtension: () => null })
  serial.stageProgram('vertex', 'interior', 'yard')
  assert.equal(next, 3)
})
