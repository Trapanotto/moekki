import test from 'node:test'
import assert from 'node:assert/strict'
import { shapes, skinned, traits } from '../game/world/anatomy.ts'
import { head, eye } from '../game/world/head.ts'
import { plans, street } from '../game/interiors.ts'

const everybody = [...street, ...[...plans.values()].flatMap((p) => p.people)]
const run = (work) => {
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

test('everybody looks out of open eyes', () => {
  for (const { name, look } of everybody) {
    const f = head(traits(look))
    for (const s of [-1, 1]) {
      // In front of the pupil there is air, and the ball fills the socket.
      assert.ok(f(s * eye.x, eye.y, eye.z + eye.r + 0.0005) > 0, name + ' has lids over the pupil')
      assert.ok(f(s * eye.x, eye.y + 0.02, eye.z) < 0, name + ' has no lid above the eye')
    }
    assert.ok(f(0, 0.066, 0.08) < 0, name + ' has no nose')
  }
})

test('neighbours do not share one face', () => {
  const keys = new Set(everybody.map((q) => traits(q.look).key))
  assert.ok(keys.size >= 12, `${keys.size} different faces`)
})

test('hair grows on the head and leaves the face free', () => {
  for (const name of ['Pekka', 'Lumi', 'Onni', 'Irma']) {
    const { look } = everybody.find((q) => q.name === name)
    const all = shapes(look, 'stand')
    const locks = run(skinned(all.locks))
    const n = locks.position.length / 3
    assert.ok(n > 3000 && n < 40000, `${name}: ${n} corners`)
    assert.equal(locks.uv.length, 2 * n)
    assert.ok(locks.position.every(Number.isFinite), name)
    // Nothing hangs in front of the pupils, which are 2.3 mm wide at the radius.
    let hidden = 0
    for (let i = 0; i < n; i++) {
      const [x, y, z] = locks.position.subarray(3 * i, 3 * i + 3)
      if (z > 0.076 && Math.hypot(Math.abs(x) - eye.x, y - eye.y) < 0.0028) hidden++
    }
    assert.equal(hidden, 0, name + ' cannot see through the hair')
  }
})

test('a face costs little enough to be counted out on the way to the village', () => {
  const { face } = shapes(street[0].look, 'stand')
  const skin = run(skinned(face))
  assert.ok(skin.position.length / 3 < 42000)
  assert.ok(skin.shade.every((v) => v > 0.3 && v <= 1.01))
})
