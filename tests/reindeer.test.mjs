import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from '../game/engine/index.ts'
import { Grounds } from '../game/grounds.ts'
import { herd, reindeerPosition } from '../game/reindeer.ts'
import { trail } from '../game/world/grove.ts'
import { reindeer } from '../game/world/reindeer.ts'
import { Weather } from '../game/weather.ts'

test('a passing runner alerts the animals sooner, midnight snow keeps them under cover', () => {
  const weather = new Weather()
  weather.advance(0, 0, 'squall', 1, 900)
  const still = herd(),
    running = herd()
  const p = reindeerPosition(0)
  const nearby = { x: p.x, z: p.z - 2.77 }
  assert.equal(still(0.1, nearby, weather, 0).speed, 0)
  assert.ok(running(0.1, nearby, weather, 4).speed > 0)
  const observer = { x: 0, z: 1 }
  let resting = false
  for (let i = 0; i < 500; i++) {
    const state = still(0.1, observer, weather)
    if (state.resting > 0.95 && state.animals[0].z > 11.7) resting = true
  }
  assert.ok(resting)
})

test('the calf follows the cow off the paths and the pair stop to feed', () => {
  const move = herd()
  const observer = { x: 4.5, z: 5 }
  let pauses = 0,
    moving = false
  for (let i = 0; i < 4500; i++) {
    const { animals, speed } = move(1 / 60, observer)
    const [cow, calf] = animals
    if (speed < 0.01 && moving) pauses++
    moving = speed >= 0.01
    const gap = Math.hypot(cow.x - calf.x, cow.z - calf.z)
    assert.ok(gap > 1.65 && gap < 2.25)
    for (const { x, z } of animals) {
      assert.ok(trail(x, z) > 2)
      assert.ok(Math.hypot(x, z) < 16)
    }
  }
  assert.ok(pauses >= 3)
})

test('the herd moves on when approached and yields to a person ahead', () => {
  const move = herd()
  const p = reindeerPosition(0)
  const beside = { x: p.x, z: p.z - 1.25 }
  const ahead = { x: p.x - 1.25, z: p.z }
  assert.equal(move(0.1, ahead).speed, 0)
  assert.ok(move(0.1, beside).speed > 0)
})

test('animated joints retain finite transforms while walking and grazing', () => {
  const scene = new Scene(),
    grounds = new Grounds()
  const update = reindeer(scene, { linen: {} }, grounds)
  const observer = new Vector3(4, 2, 5)
  const uniforms = []
  for (const mesh of scene.children) {
    if (!Array.isArray(mesh.material)) continue
    const shader = { vertexShader: '', uniforms: {} }
    mesh.material[0].customize(shader)
    uniforms.push(shader.uniforms.pose.value)
  }
  assert.equal(uniforms.length, 2)
  const tracks = []
  for (let i = 0; i < 300; i++) {
    const animals = update(i / 10, 0.1, observer, 0.7, undefined, (...mark) => tracks.push(mark))
    assert.equal(animals.length, 2)
    if (i < 95) assert.equal(tracks.length, 0)
    for (const matrices of uniforms) assert.ok(matrices.every(Number.isFinite))
  }
  assert.ok(tracks.length > 18 && tracks.length < 80)
  assert.deepEqual(new Set(tracks.map((mark) => mark[3])), new Set(['deer', 'calf']))
  assert.ok(tracks.every(([x, z, yaw]) => Number.isFinite(x + z + yaw) && trail(x, z) > 1))
})
