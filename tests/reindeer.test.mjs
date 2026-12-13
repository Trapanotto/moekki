import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from '../game/engine/index.ts'
import { Grounds } from '../game/grounds.ts'
import { herd, reindeerPosition } from '../game/reindeer.ts'
import { trail } from '../game/world/grove.ts'
import { reindeer } from '../game/world/reindeer.ts'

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
  for (let i = 0; i < 300; i++) {
    const animals = update(i / 10, 0.1, observer, 0.7)
    assert.equal(animals.length, 2)
    for (const matrices of uniforms) assert.ok(matrices.every(Number.isFinite))
  }
})
