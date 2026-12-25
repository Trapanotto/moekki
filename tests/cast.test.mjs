import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { plans, street } from '../game/interiors.ts'
import { castOf } from '../game/world/cast.ts'
import { bend, handTo, limbTo, turned } from '../game/world/people.ts'

const everybody = [...[...plans.values()].flatMap((p) => p.people), ...street]
const read = (name) => {
  const data = gunzipSync(readFileSync('public/people/' + name + '.bin'))
  const long = data.readUInt32LE(0)
  return { meta: JSON.parse(data.subarray(4, 4 + long).toString()), body: data.subarray(4 + long) }
}
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, a + ' is not ' + b)
const rotation = (r) => {
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) near(r[3 * i] * r[3 * k] + r[3 * i + 1] * r[3 * k + 1] + r[3 * i + 2] * r[3 * k + 2], i === k ? 1 : 0)
  near(r[0] * (r[4] * r[8] - r[5] * r[7]) - r[3] * (r[1] * r[8] - r[2] * r[7]) + r[6] * (r[1] * r[5] - r[2] * r[4]), 1)
}

test('everybody has a face, and every face has a file', () => {
  const used = new Set()
  for (const p of everybody) {
    const role = castOf(p.look)
    assert.ok(role, p.name)
    for (const name of [role.model, role.head]) if (name) {
      assert.ok(existsSync('public/people/' + name + '.bin'), name)
      used.add(name + '.bin')
    }
  }
  for (const file of readdirSync('public/people')) assert.ok(used.has(file), file + ' is not needed')
})
test('no two people in a room look the same', () => {
  for (const p of plans.values()) {
    const seen = p.people.map((q) => castOf(q.look)).map((r) => r.head ?? r.model)
    assert.equal(new Set(seen).size, seen.length, p.house.id)
  }
})
test('the files hold closed and well fastened skins', () => {
  for (const file of readdirSync('public/people')) {
    const { meta, body } = read(file.replace('.bin', ''))
    assert.equal(meta.joints.length, 18)
    const parts = Object.fromEntries(meta.parts.map((p) => [p.name, p]))
    for (const p of meta.parts) assert.ok(p.at + p.count * (p.kind === 'u32' ? 4 : 2) <= body.length, file + p.name)
    for (const key of ['body', 'head']) {
      const count = parts[key + '.position'].count / 3
      const index = parts[key + '.index']
      for (let i = 0; i < index.count; i++) assert.ok(body.readUInt32LE(index.at + 4 * i) < count)
      const { at } = parts[key + '.weights'],
        limbs = parts[key + '.limbs'].at
      for (let i = 0; i < count; i++) {
        let sum = 0
        for (let k = 0; k < 4; k++) {
          sum += body.readUInt16LE(at + 8 * i + 2 * k) / 65535
          assert.ok(body.readUInt16LE(limbs + 8 * i + 2 * k) < 18)
        }
        near(sum, 1, 1e-3)
      }
    }
    for (const [from, size] of Object.values(meta.pictures)) assert.ok(size < 260000 && from + size <= body.length, file)
  }
})
test('hands reach their goal and joints keep their length', () => {
  const from = [0.17, 1.4, 0]
  for (const goal of [[0.1, 1.1, 0.25], [0.2, 0.95, 0.1], [0.4, 3, 0.1]]) {
    const { mid, end } = bend(from, goal, 0.28, 0.25, [0.5, -1, -0.4])
    near(Math.hypot(mid[0] - from[0], mid[1] - from[1], mid[2] - from[2]), 0.28)
    near(Math.hypot(mid[0] - end[0], mid[1] - end[1], mid[2] - end[2]), 0.25)
    if (goal[1] < 2) goal.forEach((v, k) => near(v, end[k]))
  }
  rotation(limbTo([0.1, -1, 0.3], [0, 0.2, 1]))
  rotation(handTo([0.2, -0.4, 1], [0, -1, 0.1], 1))
  rotation(handTo([0.2, -0.4, 1], [0, -1, 0.1], -1))
  rotation(turned(0.3, -1.1, 0.4))
  // At rest nothing turns: fingers down, palms towards the thighs.
  for (const s of [-1, 1]) handTo([0, -1, 0], [-s, 0, 0], s).forEach((v, i) => near(v, i % 4 ? 0 : 1))
})
