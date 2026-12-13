import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Scene, Vector4 } from '../game/engine/index.ts'
import { air } from '../game/world/air.ts'
import { lightRooms, roomShader } from '../game/world/lighting.ts'
import { propLights } from '../game/world/propLight.ts'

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
