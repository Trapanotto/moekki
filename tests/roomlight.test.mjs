import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Scene, Vector4 } from '../game/engine/index.ts'
import { air } from '../game/world/air.ts'
import { lightRooms, roomShader } from '../game/world/lighting.ts'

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
