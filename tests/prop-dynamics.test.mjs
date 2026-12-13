import test from 'node:test'
import assert from 'node:assert/strict'
import { Stay } from '../game/life.ts'
import { Player } from '../game/player.ts'
import { arrive } from '../game/evening.ts'
import { Grounds } from '../game/grounds.ts'
import { centerHeight, dropContact, orientVessel, body } from '../game/physics.ts'
import { Euler, Quaternion, Vector3 } from '../game/engine/math.ts'
import { Liquid } from '../game/liquid.ts'

function setup(placed) {
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  Object.assign(p.view, { x: 4, y: 2.18, z: 1, yaw: 0 })
  const s = Stay.restore({ placed }, p.s)
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) s.physics(p, 1 / 60)
  }
  return { s, p, frame }
}
const coffee = (x, y, z, yaw = 0) => ({ pos: [x, y, z], yaw, quantity: 3 })
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, String(a) + ' vs ' + b)
const orient = (m) => orientVessel(new Quaternion(), m)

test('a diagonal knock puts the rim flat on the same side and pours in the same direction at any yaw', () => {
  let first
  for (const yaw of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, 2.15]) {
    const { s, frame } = setup({ coffee: coffee(4, 0.54, 0, yaw) })
    frame()
    s.push('coffee', [0.48, 0, 0], [4, 0.65, 0])
    frame(220)
    const m = s.placed.coffee
    const up = new Vector3(0, 1, 0).applyQuaternion(orient(m))
    near(up.x, 1)
    near(up.y, 0)
    near(up.z, 0)
    assert.equal(m.quantity, 0)
    assert.equal(s.spills.length, 3)
    first ??= s.spills
    s.spills.forEach((drop, i) => {
      for (let j = 0; j < 3; j++) {
        near(drop.origin[j], first[i].origin[j])
        near(drop.velocity[j], first[i].velocity[j])
      }
    })
  }
})

test('restoring pre-swing YXZ saves preserves the model orientation, and converts only once', () => {
  const angles = [0.66, -0.81, 0.53]
  const { s, p } = setup({ coffee: { ...coffee(4, 0.54, 0, angles[1]), pitch: angles[0], roll: angles[2] } })
  const old = new Quaternion().fromEuler(new Euler(...angles, 'YXZ'))
  const q = orient(s.placed.coffee)
  for (const key of ['x', 'y', 'z', 'w']) near(old[key], q[key])
  const copy = Stay.restore(JSON.parse(JSON.stringify(s.serialize())), p.s)
  assert.deepEqual(copy.placed, s.placed)
})

test('lifting the support keeps the mug on it without a sudden lateral separation at the end of the stroke', () => {
  const { s, p, frame } = setup({
    wood: { pos: [4, 0.54, 0], yaw: 0, quantity: 1 },
    coffee: coffee(4, 0.626, 0),
  })
  frame(8)
  assert.equal(s.startHold(p, 'wood-placed'), undefined)
  for (let i = 0; i < 160; i++) {
    s.drag(p, [4, 0.54 + 0.3 * Math.min(1, i / 65), 0])
    frame()
    const [x, y, z] = s.placed.coffee.pos
    near(x, 4)
    near(z, 0)
    near(y, s.placed.wood.pos[1] + 0.086)
  }
  near(s.placed.coffee.pos[1], 0.926)
  s.release(p, undefined, 'set')
  frame(180)
  near(s.placed.coffee.pos[1], 0.626)
  assert.equal(s.placed.coffee.quantity, 3)
})

test('a glancing contact transmits tangential momentum and reversing its offset reverses spin', () => {
  function spin(offset) {
    const { s, frame } = setup({
      wood: { pos: [4, 0.54, 0.52], yaw: 0, quantity: 1 },
      coffee: coffee(4 + offset, 0.54, 0),
    })
    frame()
    s.push('wood', [0, 0, -1.34])
    frame(9)
    return s.placed.coffee.angular[1]
  }
  near(spin(0), 0)
  assert.ok(spin(-0.096) > 1)
  near(spin(-0.096), -spin(0.096))
})

test('a released wrist turn carries yaw in flight while careful placement stops the spin', () => {
  for (const mode of ['free', 'set']) {
    const { s, p, frame } = setup({})
    p.s.coffee = 3
    p.s.held = 'coffee'
    s.startHold(p)
    const m = s.placed.coffee
    s.drag(p, [...m.pos], 0.9)
    frame(3)
    assert.ok(m.yaw > 0.13 && m.yaw < 0.5)
    const yaw = m.yaw
    s.release(p, undefined, mode)
    frame(2)
    if (mode === 'set') near(m.yaw, yaw)
    else assert.ok(m.yaw > yaw + 0.16)
  }
})

test('a tumbling pail follows a ballistic centre before impact and never snaps across the half-turn seam', () => {
  const { s, p } = setup({ water: { pos: [4, 2.2, 0], quantity: 2, yaw: 0.44, angular: [7, 0, -7] } })
  const m = s.placed.water
  let q = orient(m)
  let previous = m.pos[1] + centerHeight('water', m)
  for (let i = 1; i <= 90; i++) {
    s.physics(p, 1 / 120)
    const y = m.pos[1] + centerHeight('water', m)
    if (i < 60) near(y, previous - (9.81 * i) / 120 ** 2)
    previous = y
    for (const sample of [s.renderPose('water', 0.5), m]) {
      const a = orient(sample)
      const dot = Math.abs(q.x * a.x + q.y * a.y + q.z * a.z + q.w * a.w)
      assert.ok(dot > 0.998)
      q = a
    }
  }
})

test('a sheet of liquid reaches the actual tabletop first or clears its edge entirely', () => {
  const inside = dropContact([5.21, 1.77, 0], 1, 0.12, 0)
  const outside = dropContact([5.21, 1.77, 0], -1, 0.12, 0)
  near(inside.ground, 1.417)
  near(outside.ground, 0.54)
  for (const { flight, ground } of [inside, outside])
    near(1.77 + 0.12 * flight - 4.905 * flight * flight, ground)
})

test('the free surface follows a single physical identity through interpolation and drains over time', () => {
  const m = body([4, 0.54, 0], 0, 3)
  const wave = new Liquid('water')
  wave.update(m, 0)
  m.velocity[0] = 0.48
  wave.update({ ...m }, 1 / 60, m)
  assert.ok(wave.zAngle < -0.04)
  m.quantity = 2
  wave.update(m, 1 / 60, m)
  assert.ok(wave.level > 2 && wave.level < 3)
  wave.update(m, 1, m)
  near(wave.level, 2)
  wave.update({ ...m, quantity: 1 }, 0)
  near(wave.level, 1)
  near(wave.zAngle, 0)
})
