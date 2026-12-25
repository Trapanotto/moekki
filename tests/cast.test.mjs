import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { plans, street } from '../game/interiors.ts'
import { castOf } from '../game/world/cast.ts'
import { blank, blend, gesture, matrix, midway, parsed, place, quaternion, sample } from '../game/world/moves.ts'
import { bend, handTo, limbTo, turned } from '../game/world/people.ts'

const faces = readdirSync('public/people').filter((f) => !f.startsWith('moves'))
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
    if (role.model.startsWith('wear-')) assert.ok(role.head && !role.head.startsWith('wear-'), p.name)
    for (const name of [role.model, role.head]) if (name) {
      assert.ok(existsSync('public/people/' + name + '.bin'), name)
      used.add(name + '.bin')
    }
  }
  for (const file of faces) assert.ok(used.has(file), file + ' is not needed')
})
test('no two people in a room look the same', () => {
  for (const p of plans.values()) {
    const seen = p.people.map((q) => castOf(q.look)).map((r) => r.head ?? r.model)
    assert.equal(new Set(seen).size, seen.length, p.house.id)
  }
})
test('the files hold closed and well fastened skins', () => {
  for (const file of faces) {
    const { meta, body } = read(file.replace('.bin', ''))
    assert.equal(meta.joints.length, 18)
    const parts = Object.fromEntries(meta.parts.map((p) => [p.name, p]))
    for (const p of meta.parts) assert.ok(p.at + p.count * (p.kind === 'u32' ? 4 : 2) <= body.length, file + p.name)
    // Winter clothes come without a head and are never worn without one.
    const clothes = file.startsWith('wear-')
    assert.equal(!parts['head.position'], clothes, file)
    for (const key of clothes ? ['body'] : ['body', 'head']) {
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
    for (const [from, size] of Object.values(meta.pictures)) assert.ok(size < 400000 && from + size <= body.length, file)
  }
})
test('nobody goes outside without winter clothes', () => {
  for (const p of street) assert.match(castOf(p.look).model, /^wear-/, p.name)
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
test('recorded motions join without a jump and keep the feet on the ground', () => {
  for (const file of ['moves-female', 'moves-male']) {
    const raw = gunzipSync(readFileSync('public/people/' + file + '.bin'))
    const all = parsed(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
    const start = sample(all.idle_neutral_01, 0, blank())
    for (const clip of Object.values(all)) {
      const a = sample(clip, 0, blank()),
        b = sample(clip, clip.long, blank())
      for (let l = 0; l < 16; l++) rotation(matrix(a, l))
      if (clip.name.startsWith('sit') || clip.name.startsWith('walk')) continue
      for (const end of [a, b]) for (let l = 0; l < 16; l++) matrix(end, l).forEach((v, i) => near(v, matrix(start, l)[i], 0.12))
      for (let t = 0; t < clip.long; t += 0.2) {
        const now = sample(clip, t, blank())
        near(Math.min(place(now, 1)[1], place(now, 2)[1]), place(start, 1)[1], 0.03)
      }
    }
    for (const name of ['gestic_talk_neutral_01', 'gestic_talk_relaxed_01']) for (const chance of [0, 0.5, 0.99]) assert.ok(gesture(all[name], chance) > 0)
    assert.ok(all.walk_neutral.travel > 1.2 && all.walk_neutral.travel < 1.9)
  }
})
test('rotations survive the way there and back', () => {
  for (const r of [turned(0.3, -1.1, 0.4), turned(3, 0.2, 0.1), turned(0.1, 3.1, 0), turned(0, 0.1, -3)]) {
    matrix(quaternion(r), 0).forEach((v, i) => near(v, r[i], 1e-6))
    midway(r, turned(0, 0, 0), 0).forEach((v, i) => near(v, r[i], 1e-6))
    rotation(midway(r, turned(0.2, 0.3, 0), 0.4))
  }
  const a = blank(),
    b = blank()
  a[3] = 1
  b[3] = -1
  blend(a, b, () => 0.5)
  near(Math.abs(a[3]), 1)
})
