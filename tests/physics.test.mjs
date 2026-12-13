import assert from 'node:assert/strict'
import test from 'node:test'
import { arrive, slots, restore, encode } from '../game/evening.ts'
import { floor, eye, Grounds } from '../game/grounds.ts'
import { Player } from '../game/player.ts'
import { Stay } from '../game/life.ts'
import { weight, modelLift, modelOrigin, inertia, bounds } from '../game/physics.ts'
import { Scene } from '../game/engine/index.ts'
import { spills } from '../game/world/spills.ts'

function visit(x = -6, z = 8, yaw = 0, pitch = -0.76) {
  const p = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  Object.assign(p.view, { x, y: floor(x, z) + eye, z, yaw, pitch })
  const stay = new Stay()
  const sounds = []
  function frame(count = 1, s = stay, dt = 1 / 60) {
    for (let i = 0; i < count; i++) s.physics(p, dt, (...e) => sounds.push(e))
  }
  function equip(k, n = 1) {
    p.s.lamp = k === 'lamp'
    p.s.held = p.s.lamp ? null : k
    if (!p.s.lamp) p.s[k] = n
  }
  return { p, stay, frame, sounds, equip }
}
const save = (s) => JSON.parse(JSON.stringify(s.serialize()))

function strike(slot, force, contactHeight, quantity = 3, yaw = 0) {
  const { p, frame } = visit(4, 1.38)
  const s = Stay.restore({ placed: { [slot]: { pos: [4, 0.54, 0], quantity, yaw } } }, p.s)
  frame(2, s)
  const m = s.placed[slot]
  s.push(slot, [force, 0, 0], [4, 0.54 + contactHeight, 0])
  return { s, p, m, run: (n) => frame(n, s) }
}

test('an impulse at the rim has more leverage than a low impulse, with a fill-dependent inertia tensor', () => {
  const low = strike('coffee', 0.48, 0.018),
    high = strike('coffee', 0.48, 0.11)
  assert.ok(Math.abs(high.m.angular[2]) > 5 * Math.abs(low.m.angular[2]))
  assert.equal(high.m.velocity[0], low.m.velocity[0])
  assert.ok(inertia('water', 3)[0] > inertia('water', 1)[0])
  assert.ok(inertia('wood', 1)[0] < inertia('wood', 1)[2])
  low.run(220)
  high.run(220)
  assert.equal(low.m.roll, 0)
  assert.ok(Math.abs(high.m.roll + Math.PI / 2) < 0.003)
  assert.deepEqual(high.m.angular, [0, 0, 0])
  assert.equal(high.m.quantity, 0)
  assert.equal(high.s.spills.length, 3)
  assert.equal(low.m.quantity, 3)
  assert.equal(low.s.spills.length, 0)
})

test('a moderate tilt loses a single portion and a reload keeps exactly the remainder', () => {
  for (const [k, force, h] of [
    ['coffee', 0.31, 0.11],
    ['water', 4.35, 0.185],
  ]) {
    const { s, p, run, m } = strike(k, force, h)
    run(220)
    assert.equal(m.quantity, 2)
    assert.equal(s.spills.length, 1)
    assert.equal(s.spills[0].vessel, k)
    assert.ok(s.spills[0].origin[1] >= s.spills[0].floor)
    const copy = Stay.restore(save(s), p.s)
    assert.equal(copy.placed[k].quantity, 2)
    copy.pickup(k + '-placed', p)
    copy.pickup(k + '-placed', p)
    assert.equal(p.s[k], 2)
    assert.equal(p.s.held, k)
    assert.deepEqual(restore(encode(p.s)), p.s)
  }
})

test('an empty overturned vessel remains movable and cannot create contents on Q, save or pickup', () => {
  const { p, run, s } = strike('coffee', 0.48, 0.11)
  run(220)
  const copy = Stay.restore(save(s), p.s)
  assert.equal(copy.placed.coffee.quantity, 0)
  assert.match(copy.label('coffee-placed'), /leer/)
  assert.equal(copy.startHold(p, 'coffee-placed'), undefined)
  copy.drag(p, [4, 1.3, 0.8])
  copy.physics(p, 0.2)
  copy.cancelHold(p)
  assert.equal(copy.placed.coffee.quantity, 0)
  assert.match(copy.pickup('coffee-placed', p), /Leere Tasse/)
  assert.equal(copy.placed.coffee, undefined)
  assert.equal(p.s.coffee, 0)
  assert.equal(p.s.held, null)
  assert.deepEqual(restore(encode(p.s)), p.s)
  for (const slot of ['wood', 'lamp']) {
    const invalid = { placed: { [slot]: { pos: [4, 0.54, 0], quantity: 0, yaw: 0 } } }
    assert.equal(Stay.restore(invalid, p.s).placed[slot], undefined)
  }
})

test('rotational velocity survives a mid-air save and releases drain only after the vessel tilts', () => {
  const { stay, p, equip, frame } = visit()
  equip('water', 3)
  stay.startHold(p)
  stay.release(p, [4.8, 0.4, 0])
  assert.ok(stay.placed.water.angular[2] < -6)
  assert.equal(stay.placed.water.quantity, 3)
  const copy = Stay.restore(save(stay), p.s)
  assert.deepEqual(copy.placed.water.angular, stay.placed.water.angular)
  frame(220, copy)
  assert.equal(copy.placed.water.quantity, 0)
  assert.equal(copy.spills.length, 3)
  const m = copy.placed.water
  const origin = modelOrigin('water', m)
  assert.ok(Math.hypot(origin[0] - m.pos[0], origin[2] - m.pos[2]) > 0.07)
  assert.ok(modelLift('water', m) > 0.08)
  assert.ok(bounds('water', m)[1] < 0.15)
})

test('a wet patch and its droplets use bounded batches and decay even after the empty cup has been removed', () => {
  const { p, s, run } = strike('coffee', 0.48, 0.11)
  const scene = new Scene(),
    draw = spills(scene)
  draw(s, 1)
  assert.equal(scene.children.filter((mesh) => mesh.visible).length, 0)
  run(26)
  draw(s, 1)
  const wet = scene.children.find((mesh) => mesh.visible)
  assert.ok(wet.count > 0 && wet.count <= 54)
  assert.ok(wet.instanceMatrix.array.every(Number.isFinite))
  const initial = wet.instanceMatrix.array.slice()
  run(66)
  draw(s, 1)
  assert.ok(wet.instanceMatrix.array.some((v, i) => initial[i] !== v))
  s.pickup('coffee-placed', p)
  run(60 * 28)
  draw(s, 1)
  assert.equal(s.spills.length, 0)
  assert.equal(
    scene.children.some((mesh) => mesh.visible),
    false,
  )
})

test('120 Hz contact substeps give consistent trajectories and spilled quantities at 30 and 60 Hz', () => {
  const a = strike('coffee', 0.41, 0.11),
    b = strike('coffee', 0.41, 0.11)
  for (let i = 0; i < 65; i++) {
    a.s.physics(a.p, 1 / 30)
    b.run(2)
    assert.deepEqual(a.m, b.m)
    assert.equal(a.s.spills.length, b.s.spills.length)
  }
})

test('interacting objects reach finite rest poses after several simultaneous off-centre impacts', () => {
  let seed = 333
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 9; i++) {
    const { p, frame } = visit(3, 1)
    const s = Stay.restore(
      {
        placed: {
          water: { pos: [3.23, 0.54, -0.6], yaw: 0, quantity: 1 },
          lamp: { pos: [3.23, 0.54, 0.33], yaw: 0, quantity: 1 },
          coffee: { pos: [4.37, 0.54, 0.03], yaw: 0, quantity: 1 },
          wood: { pos: [3.8, 0.54, -0.6], yaw: 0, quantity: 1 },
        },
      },
      p.s,
    )
    frame(1, s)
    for (const [k, m] of Object.entries(s.placed)) {
      const impulse = [random() * 3 - 1.5, random() * 2, random() * 3 - 1.5]
      s.push(k, impulse, [m.pos[0] + (random() - 0.5) * 0.1, m.pos[1] + 0.1, m.pos[2]])
    }
    frame(330, s)
    for (const [k, m] of Object.entries(s.placed)) {
      assert.ok([...m.pos, m.yaw, m.pitch, m.roll].every(Number.isFinite), k)
      assert.ok(Math.hypot(...m.velocity) < 0.001, k)
      assert.ok(Math.hypot(...m.angular) < 0.01, k)
      assert.ok(m.quantity >= 0 && m.quantity <= 1)
    }
    assert.equal(s.placed.water.quantity + s.placed.coffee.quantity + s.spills.length, 2)
  }
})

test('a high-refresh display interpolates the pose without changing contact, inventory or saves', () => {
  const { p, stay, frame, equip } = visit()
  equip('coffee', 2)
  stay.startHold(p)
  stay.drag(p, [-4.6, 1.65, 7.45], 1.57)
  frame(5)
  const start = save(stay).placed.coffee
  frame()
  const finish = save(stay)
  const q = stay.renderPose('coffee', 0.25)
  for (let i = 0; i < 3; i++)
    assert.ok(Math.abs(q.pos[i] - 0.75 * start.pos[i] - 0.25 * stay.placed.coffee.pos[i]) < 1e-6)
  assert.ok(Math.abs(q.yaw - 0.75 * start.yaw - 0.25 * stay.placed.coffee.yaw) < 1e-6)
  assert.deepEqual(save(stay), finish)
  stay.cancelHold(p)
  assert.equal(stay.renderPose('coffee', 0.25), undefined)
})
test('free release follows the moving hand while a careful set or loss of reach imparts no throw', () => {
  for (const mode of ['free', 'set', 'out-of-reach']) {
    const { p, stay, frame, equip } = visit()
    equip('coffee', 2)
    stay.startHold(p)
    stay.drag(p, [-4.6, 1.65, 7.45])
    frame(5)
    const obj = stay.placed.coffee
    assert.ok(obj.velocity[0] > 3)
    if (mode === 'out-of-reach') {
      p.view.z += 11
      frame()
    } else stay.release(p, undefined, mode)
    assert.equal(stay.holding, null)
    if (mode === 'free') assert.ok(obj.velocity[0] > 2.5 && obj.velocity[0] < 5)
    else assert.equal(obj.velocity[0], 0)
  }
})

test('a steep downward gaze does not block a grip near the centre of the screen', () => {
  const { p, stay, equip } = visit()
  equip('lamp')
  assert.equal(stay.startHold(p, undefined, [-6, 1, 7.92]), undefined)
  assert.equal(stay.holding, 'lamp')
  assert.ok(stay.placed.lamp.pos[2] < 7.84)
})

test('the table holds a mug over its centre of mass, but an unsupported overhang falls off', () => {
  for (const [x, y] of [
    [5.173, 1.417],
    [5.112, 0.54],
  ]) {
    const { p, frame } = visit(4.61, 0.1)
    const s = Stay.restore({ placed: { coffee: { pos: [x, 1.45, 0.17], yaw: 0, quantity: 2 } } }, p.s)
    frame(200, s)
    assert.equal(s.placed.coffee.pos[1], y)
    assert.deepEqual(s.placed.coffee.velocity, [0, 0, 0])
    if (y < 1) assert.ok(s.placed.coffee.pos[0] < 5.04)
  }
})

test('a stacked mug sleeps on a flat split log, falls when it is removed, and slips off an unsupported side', () => {
  for (const offset of [0, 0.177]) {
    const { p, frame, sounds } = visit(4, 1)
    const s = Stay.restore(
      {
        placed: {
          wood: { pos: [4, 0.54, 0], quantity: 1, yaw: 0 },
          coffee: { pos: [4, 1.6, offset], quantity: 2, yaw: 0 },
        },
      },
      p.s,
    )
    frame(200, s)
    assert.ok(sounds.some((e) => e[1] === 'item'))
    assert.equal(s.placed.coffee.pos[1], offset ? 0.54 : 0.626)
    const copy = Stay.restore(save(s), p.s)
    frame(60, copy)
    assert.deepEqual(copy.placed, s.placed)
    copy.pickup('wood-placed', p)
    frame(180, copy)
    assert.equal(copy.placed.coffee.pos[1], 0.54)
  }
})

test('a sideways shove rolls the log, an axial shove slides it and opposite contact points turn it oppositely', () => {
  const trial = (impulse, contact) => {
    const { p, frame } = visit(3, 1)
    const s = Stay.restore({ placed: { wood: { pos: [3, 0.54, 0.5], quantity: 1, yaw: 0 } } }, p.s)
    frame(2, s)
    s.push('wood', impulse, contact)
    frame(10, s)
    const { pitch, yaw } = s.placed.wood
    frame(250, s)
    const [x, , z] = s.placed.wood.pos
    return { pitch, yaw, d: Math.hypot(x - 3, z - 0.5) }
  }
  const forward = trial([0, 0, -1.3]),
    reverse = trial([0, 0, 1.3]),
    axial = trial([1.3, 0, 0])
  assert.ok(forward.pitch < -2 && reverse.pitch > 2)
  assert.ok(Math.abs(axial.pitch) < 0.001)
  assert.ok(forward.d > 1.25 * axial.d)
  assert.equal(forward.yaw, 0)
  assert.ok(trial([0, 0, -1.3], [3.1, 0.57, 0.5]).yaw > 0)
  assert.ok(trial([0, 0, -1.3], [2.9, 0.57, 0.5]).yaw < 0)
  assert.ok(modelLift('wood', { pitch: Math.PI }) < -0.03)
})

test('the base matches a hillside and a heavy resting pail sleeps without repeatedly querying collisions', () => {
  const { p, frame } = visit(54, 31)
  const s = Stay.restore({ placed: { water: { pos: [54, floor(54, 30), 30], yaw: 0, quantity: 3 } } }, p.s)
  frame(200, s)
  const m = s.placed.water
  assert.ok(m.pitch < -0.25 && m.pitch > -0.41)
  assert.equal(m.pos[1], floor(m.pos[0], m.pos[2]))
  const before = save(s)
  let calls = 0
  const check = p.world.blocked.bind(p.world)
  p.world.blocked = (...args) => {
    calls++
    return check(...args)
  }
  frame(120, s)
  assert.deepEqual(save(s), before)
  assert.ok(calls > 0 && calls < 20)
})

test('a moving wall corrects a few millimetres of penetration without dropping a held prop to the ground', () => {
  const { p, stay, frame, equip } = visit()
  equip('water', 2)
  stay.startHold(p)
  const m = stay.placed.water
  const [x, y, z] = m.pos
  p.world.add(x, z - 0.317, 2, 0.2)
  frame()
  assert.equal(stay.holding, 'water')
  assert.ok(Math.abs(m.pos[1] - y) < 0.01)
  assert.ok(m.pos[2] > z && m.pos[2] < z + 0.01)
})

test('moving a support gently transfers momentum through contact friction', () => {
  const { p, frame } = visit(4, 1)
  const s = Stay.restore(
    {
      placed: {
        wood: { pos: [4, 0.54, 0], quantity: 1, yaw: 0 },
        coffee: { pos: [4, 0.626, 0], quantity: 2, yaw: 0 },
      },
    },
    p.s,
  )
  frame(30, s)
  s.push('wood', [0.275, 0, 0])
  frame(4, s)
  assert.ok(s.placed.coffee.velocity[0] > 0.04)
  frame(180, s)
  assert.ok(s.placed.coffee.pos[0] > 4)
  assert.equal(s.placed.coffee.pos[1], 0.626)
  assert.deepEqual(s.placed.coffee.velocity, [0, 0, 0])
})

test('all four objects can be held, dropped, settled, saved and retrieved without changing their contents', () => {
  for (const k of slots) {
    const { p, stay, frame, sounds, equip } = visit()
    equip(k, 2)
    assert.equal(stay.startHold(p), undefined)
    assert.equal(stay.holding, k)
    assert.equal(stay.targets.length, 0)
    assert.equal(p.equipped, null)
    assert.equal(stay.placed[k].quantity, k === 'wood' || k === 'lamp' ? 1 : 2)
    const obj = stay.placed[k],
      y = obj.pos[1]
    stay.release(p)
    frame(8)
    assert.ok(obj.pos[1] < y && obj.velocity[1] < -1)
    assert.equal(stay.targets.length, 1)
    frame(180)
    assert.equal(obj.pos[1], floor(obj.pos[0], obj.pos[2]))
    assert.deepEqual(obj.velocity, [0, 0, 0])
    assert.equal(obj.pitch, 0)
    assert.equal(obj.roll, 0)
    assert.ok(sounds.some(([slot, material, speed]) => slot === k && material === 'snow' && speed > 1))
    assert.ok(sounds.length <= 2)
    const next = Stay.restore(save(stay), p.s)
    frame(3, next)
    assert.deepEqual(next.placed, stay.placed)
    if (k === 'wood')
      assert.equal(next.locate(k, p), '') // another log is still in the pack
    else assert.match(next.locate(k, p), /Nähe/)
    next.pickup(k + '-placed', p)
    next.pickup(k + '-placed', p)
    assert.equal(p.equipped, k)
    if (k !== 'lamp') assert.equal(p.s[k], 2)
    assert.equal(next.targets.length, 0)
  }
})

test('cancelling a grip restores either inventory or the previous resting place', () => {
  const { p, stay, equip, frame } = visit()
  equip('water', 3)
  stay.startHold(p)
  assert.ok(stay.cancelHold(p))
  assert.equal(p.s.water, 3)
  assert.equal(stay.placed.water, undefined)
  stay.put(p)
  const where = [...stay.placed.water.pos]
  assert.equal(stay.startHold(p, 'water-placed'), undefined)
  stay.drag(p, [-5, 1.5, 7.66], 0.85)
  frame(50)
  assert.ok(Math.abs(stay.placed.water.yaw - 0.85) < 0.01)
  assert.ok(stay.cancelHold(p))
  frame(2)
  assert.deepEqual(stay.placed.water.pos, where)
  assert.equal(p.s.water, 0)
  assert.equal(stay.cancelHold(p), false)
  assert.equal(stay.holding, null)
})

test('a full bucket reacts less to the same impulse; the log rocks then rests without drifting', () => {
  const speed = (k, n) => {
    const { p, stay, equip, frame } = visit()
    equip(k, n)
    stay.put(p)
    assert.ok(stay.push(k + '-placed', [0, 0, -0.93]))
    const obj = stay.placed[k],
      v = -obj.velocity[2]
    assert.ok(Math.abs(v * weight(k, n) - 0.93) < 1e-8)
    frame(6)
    if (k === 'wood') assert.ok(Math.abs(obj.pitch) > 0.01)
    frame(250)
    const settled = save(stay)
    frame(90)
    assert.deepEqual(save(stay), settled)
    return v
  }
  assert.ok(speed('coffee', 2) > speed('wood', 1))
  assert.ok(speed('water', 1) > speed('water', 3))
})

test('free placement follows the aim between plates and a journal and clears the tabletop during dragging', () => {
  for (const k of ['coffee', 'water', 'lamp']) {
    const { p, stay, equip, frame } = visit(4.63, 0.78, -1.12, -0.66)
    equip(k, 3)
    const dest = stay.destination(p, k)
    assert.ok(Array.isArray(dest), k)
    assert.equal(dest[1], 1.417)
    assert.ok(Math.hypot(dest[0] - 5.84, dest[2] - 0.15) > 0.199)
    assert.ok(Math.hypot(dest[0] - 5.419, dest[2] - 0.002) > 0.246)
    assert.equal(stay.startHold(p), undefined)
    stay.drag(p, dest)
    frame(36)
    stay.release(p)
    frame(160)
    const [a, y, b] = stay.placed[k].pos
    assert.ok(Math.hypot(a - dest[0], b - dest[2]) < 0.01, k)
    assert.equal(y, 1.417)
  }
})

test('an item beneath the table cannot rise through the top or pass through its legs', () => {
  const { p, frame } = visit(4.61, 0.1)
  const s = Stay.restore({ placed: { coffee: { pos: [5.84, 0.54, 0.15], yaw: 0, quantity: 3 } } }, p.s)
  frame(1, s)
  s.startHold(p, 'coffee-placed')
  s.drag(p, [5.84, 1.9, 0.15])
  frame(30, s)
  assert.ok(s.placed.coffee.pos[1] + 0.116 <= 1.333001)
  s.drag(p, [5.84, 0.54, 0.15])
  frame(36, s)
  s.drag(p, [5.284, 0.54, 0.47])
  frame(36, s)
  const [x, , z] = s.placed.coffee.pos
  assert.ok(Math.abs(x - 5.284) > 0.14 || Math.abs(z - 0.47) > 0.14)
})

test('walls stop a drag and a fast throw; the hands let go when out of reach', () => {
  const { p, stay, equip, frame, sounds } = visit()
  p.world.add(-6, 6.86, 5, 0.2)
  equip('coffee', 2)
  assert.equal(stay.startHold(p), undefined)
  stay.drag(p, [-6, 1.12, 5.95])
  frame(65)
  assert.ok(stay.placed.coffee.pos[2] > 7.16)
  assert.equal(sounds.filter((e) => e[1] === 'wall').length, 1)
  stay.release(p, [0, 0, -90])
  frame(1)
  assert.ok(stay.placed.coffee.pos[2] > 7.16)
  assert.equal(stay.startHold(p, 'coffee-placed'), undefined)
  p.view.z = 16
  frame(180)
  assert.equal(stay.holding, null)
  assert.equal(stay.targets.length, 1)
  assert.equal(p.s.coffee, 0)
})

test('impacts transfer motion between a log and a mug without overlapping them', () => {
  const { p, frame, sounds } = visit(4, 0.1)
  const s = Stay.restore(
    {
      placed: {
        coffee: { pos: [4, 0.54, -0.5], quantity: 2, yaw: 0 },
        wood: { pos: [4, 0.54, 0.1], quantity: 1, yaw: 0 },
      },
    },
    p.s,
  )
  assert.ok(s.push('wood', [0, 0, -1.34]))
  for (let i = 0; i < 150; i++) {
    frame(1, s)
    assert.ok(s.placed.wood.pos[2] - s.placed.coffee.pos[2] > 0.305)
  }
  assert.ok(sounds.some((e) => e[1] === 'item'))
  assert.ok(s.placed.coffee.pos[2] < -0.6)
})

test('a saved drag drops on load, invalid vectors are ignored and recovery from inside walls preserves inventory', () => {
  const { p, stay, frame, equip } = visit()
  equip('coffee', 3)
  stay.startHold(p)
  const copy = save(stay)
  copy.placed.coffee.velocity = [0, Infinity, '!']
  const old = Stay.restore(copy, p.s)
  assert.equal(old.holding, null)
  assert.deepEqual(old.placed.coffee.velocity, [0, 0, 0])
  assert.equal(old.push('coffee', [0, NaN, 0]), false)
  frame(180, old)
  const [x, y, z] = old.placed.coffee.pos
  assert.equal(y, floor(x, z))
  p.world.add(x, z, 0.2, 0.2)
  frame(2, old)
  const q = old.placed.coffee.pos
  assert.equal(p.world.blocked(q[0], q[2], p.s), false)
  old.pickup('coffee-placed', p)
  assert.equal(p.s.coffee, 3)
})
