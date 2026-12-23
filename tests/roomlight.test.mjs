import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, PerspectiveCamera, Scene, Vector4 } from '../game/engine/index.ts'
import { factoryOptics } from '../game/camera.ts'
import { film } from '../game/world/film.ts'
import { meter } from '../game/world/optics.ts'
import { air } from '../game/world/air.ts'
import { lightRooms, roomShader } from '../game/world/lighting.ts'
import { propLights } from '../game/world/propLight.ts'
import { hatchPose, logTransfer, pailLevel } from '../game/world/steamroom.ts'
import { duration, contact } from '../game/gesture.ts'

test('both stove hatches are clear on contact, then close after the log handoff', () => {
  for (const id of ['hearth', 'kiuas']) {
    for (const variant of [undefined, 'ignite']) {
      const intent = { id, variant }
      const at = contact(intent) / duration(intent)
      assert.equal(hatchPose(0), 0)
      assert.equal(hatchPose(at), 1)
      assert.ok(at < logTransfer && hatchPose(logTransfer) > 0.95)
      assert.equal(hatchPose(1), 0)
    }
  }
})

test('water in the raised ladle is deducted exactly once as the pour commits', () => {
  const at = contact({ id: 'ladle' })
  for (let water = 3; water > 0; water--) {
    const before = pailLevel(water, at - 0.01)
    const after = pailLevel(water - 1, at, true)
    assert.equal(before, after)
    assert.equal(after, pailLevel(water - 1, 2))
    assert.ok(before < pailLevel(water, 0))
  }
})

test('meter retains its history across quality changes while manual EV bypasses adaptation', () => {
  let target, report, reduced
  const history = []
  const renderer = {
    device: { targets: { hdr: true, mipmaps: (t) => (reduced = t.texture) } },
    setRenderTarget: (t) => (target = t),
    getDrawingBufferSize: (size) => size.set(960, 540),
    render() {},
    photograph() {},
    getRenderTarget: () => target,
    screen({ material }) {
      const u = material.uniforms
      if (material.fragmentShader === meter) {
        assert.notEqual(target.texture, u.previous.value)
        assert.ok(u.source.value)
        if (u.glare.value) assert.equal(u.metering.value, reduced)
        else assert.equal(u.metering.value, u.source.value)
        if (report) assert.equal(u.previous.value, report)
        report = target.texture
        history.push([u.elapsed.value, u.glare.value, u.autoExposure.value])
      }
      if (!target) assert.equal(u.measurements.value, report)
    },
  }
  const screen = film(renderer, new PerspectiveCamera())
  function frame(high, autoExposure, dt) {
    screen.resize(high)
    screen.render(new Scene(), 0, 0, 0, 0, { ...factoryOptics, autoExposure }, false, 1, dt)
  }
  frame(true, true, 0.01)
  frame(false, true, 0.02)
  frame(false, false, 0.03)
  frame(true, true, 0.04)
  frame(true, true, 0)
  assert.deepEqual(history, [
    [-1, true, true],
    [0.02, false, true],
    [-1, false, false],
    [-1, true, true],
    [0, true, true],
  ])
})

test('moving lanterns illuminate from their displayed pose and shadow anchors stay below cup and log', () => {
  const scene = new Scene()
  const update = propLights(scene)
  const { objects, anyObjects } = scene.lighting.uniforms
  const item = (x) => ({ pos: [x, 0.54, 0.1], yaw: 0.73 })
  const stay = { placed: { lamp: item(1), coffee: item(2), wood: item(3) } }
  update(stay)
  assert.equal(anyObjects.value, true)
  assert.equal(objects.value[12], 1)
  assert.equal(objects.value[5], -100)
  const shown = { lamp: new Group(), coffee: new Group(), wood: new Group() }
  shown.coffee.position.set(3, 1.455, 0.21)
  shown.lamp.position.set(4, 1.39, 0.19)
  shown.wood.position.set(5, 1.457, 0.13)
  update(stay, shown)
  assert.equal(objects.value[12], 4)
  for (const i of [1, 9]) assert.ok(Math.abs(objects.value[i] - 1.4) < 1e-6)
  assert.equal(stay.placed.lamp.pos[0], 1)
  update({ placed: {} }, shown)
  assert.equal(anyObjects.value, false)
  for (const i of [1, 5, 9, 13]) assert.equal(objects.value[i], -100)
})

test('prop shadows rotate with the rendered body, including a scaled handoff and a fallen pail', () => {
  const scene = new Scene()
  const upload = propLights(scene)
  const { bodyAxes } = scene.lighting.uniforms
  const item = { pos: [1, 0.54, 0.1], yaw: 0 }
  const stay = { placed: { wood: item, water: item, coffee: item, lamp: item } }
  const shown = { wood: new Group(), water: new Group(), coffee: new Group(), lamp: new Group() }
  shown.wood.rotation.set(0, Math.PI / 2, 0)
  shown.water.rotation.set(Math.PI / 2, 0, 0)
  shown.coffee.scale.setScalar(0.375)
  shown.lamp.quaternion.set(0, 0, -Math.SQRT1_2, Math.SQRT1_2)
  upload(stay, shown)
  const want = [0, 0, -1, 1, 0, 0, 1, 1, 0, 1, 0, 0.375, 1, 0, 0, 1]
  for (const [i, component] of want.entries()) assert.ok(Math.abs(bodyAxes.value[i] - component) < 1e-6)
  upload({ placed: {} }, shown)
  for (const scale of [3, 7, 11, 15]) assert.equal(bodyAxes.value[scale], 0)
})

test('volumetric and opaque lighting share the door and candle channels', () => {
  const scene = new Scene()
  const cabin = { base: new Group(), hinge: new Group() }
  const sauna = { base: new Group(), hinge: new Group() }
  const illuminate = lightRooms(scene, cabin, sauna, new Group())
  const { doorLight: door, fireLight: fire, mistFilm: film } = scene.lighting.uniforms
  assert.ok(door.value instanceof Vector4)
  for (const source of [roomShader.functions, air])
    assert.match(source, /uniform\s+vec4\s+[^;]*\bdoorLight\b/)
  cabin.hinge.rotation.y = Math.PI * 0.5
  illuminate(0, 0, 0, 0, true, true, 0, true, false)
  assert.deepEqual([door.value.x, door.value.y, door.value.z, door.value.w], [1, 0, 1, 0])
  assert.deepEqual([fire.value.x, fire.value.y, fire.value.z], [0, 0, 0])
  sauna.hinge.rotation.y = -Math.PI * 0.25
  illuminate(0.1, 0, 25, 0, true, true, 8, false, true)
  assert.ok(Math.abs(door.value.y - Math.SQRT1_2) < 1e-6)
  assert.ok(door.value.z > 0 && door.value.z < 1)
  assert.ok(door.value.w > 0.9)
  assert.ok(fire.value.y > 0 && fire.value.z === 0)
  const wet = film.value
  const halfOpen = door.value.z
  assert.ok(wet > 0 && wet < 1)
  illuminate(0.1, 0, 0, 20, true, true, 0, false, false)
  assert.equal(film.value, wet)
  assert.equal(door.value.z, halfOpen)
  assert.equal(door.value.w, 0)
  illuminate(0.2, 0, 0, 20, true, true, 0, false, false)
  assert.ok(fire.value.z > 0 && fire.value.y === 0)
  assert.ok(film.value < wet && film.value > wet * 0.96)
  assert.ok(door.value.z < halfOpen)
})
