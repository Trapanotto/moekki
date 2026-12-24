import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../game/player.ts'
import { Grounds, eye, floor, shore, snow, start } from '../game/grounds.ts'
import { arrive } from '../game/evening.ts'
import { paths, ramps } from '../game/region.ts'
import { parking } from '../game/snowmobile.ts'

function route() {
  const g = new Grounds(),
    steps = []
  const p = new Player(
    arrive(),
    g,
    (...args) => steps.push(args),
    () => {},
  )
  const m = p.sled.pose
  function face() {
    const x = m.x + Math.cos(m.yaw) * 1.18,
      z = m.z - Math.sin(m.yaw) * 1.18,
      y = floor(x, z) + eye
    Object.assign(p.view, {
      x,
      z,
      y,
      yaw: Math.atan2(x - m.x, z - m.z),
      pitch: Math.atan2(m.y + 0.68 - y, 1.18),
    })
    p.stop()
  }
  function drive(n, ...keys) {
    p.keys.clear()
    for (const key of keys) p.keys.add(key)
    while (n-- > 0) p.update(1 / 60, true)
  }
  function mount() {
    face()
    assert.equal(p.extraFocus(), 'snowmobile')
    p.interact()
    assert.equal(p.view.mode, 'ride')
    drive(40)
  }
  return { p, m, g, steps, drive, mount, face }
}

test('the parking place is reachable to the right of the player, clear of trails and solid on foot', () => {
  const { p, g, m, face, drive } = route()
  assert.deepEqual(m, parking)
  assert.ok(Math.hypot(start.x - m.x, start.z - m.z) < 8)
  assert.ok(g.blocked(m.x, m.z, p.s))
  assert.ok(!g.sledBlocked(m.x, m.z, m.yaw, p.s))
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i]
      for (let j = 0; j <= 20; j++)
        assert.ok(!p.sled.contains(x + ((u - x) * j) / 20, z + ((v - z) * j) / 20))
    }
  face()
  drive(80, 'KeyW')
  assert.ok(!p.sled.contains(p.view.x, p.view.z))
  assert.equal(p.extraFocus(), 'snowmobile')
})

test('mounting transfers the camera into the saddle and stows occupied hands without losing contents', () => {
  const { p, m, steps, drive, face } = route()
  p.s.water = 2
  p.s.held = 'water'
  p.travelMode = 'ski'
  face()
  const before = p.renderView(1)
  p.mount()
  assert.equal(p.s.water, 2)
  assert.equal(p.equipped, null)
  assert.match(p.equip('water'), /Schneemobil/)
  assert.match(p.interact('lamp') ?? '', /^$/)
  assert.ok(Math.abs(before.x - p.renderView(1).x) < 0.001)
  drive(32, 'KeyW')
  assert.equal(m.distance, 0)
  drive(8)
  const at = p.sled.eye()
  assert.equal(p.view.y, at.y)
  assert.ok(p.view.pitch < 0)
  assert.match(p.interact('lamp'), /Schneemobil/)
  assert.equal(p.s.lamp, false)
  drive(70, 'KeyW')
  assert.ok(m.speed > 2)
  assert.match(p.interact(), /anhalten|Halte/)
  assert.equal(p.view.mode, 'ride')
  drive(65, 'Space')
  assert.equal(m.speed, 0)
  const anchor = p.anchor()
  p.interact()
  assert.equal(p.view.mode, 'walk')
  assert.deepEqual(anchor, p.anchor())
  assert.ok(!p.world.blocked(p.view.x, p.view.z, p.s))
  drive(40)
  assert.equal(p.extraFocus(), 'snowmobile')
  assert.equal(p.travel, 'ski')
  assert.equal(steps.length, 0)
})

test('acceleration, overrun, braking, reverse and directional steering respond progressively', () => {
  const { m, mount, drive } = route()
  mount()
  drive(1, 'KeyW')
  assert.ok(m.speed > 0 && m.speed < 0.08)
  drive(100, 'KeyW', 'ShiftLeft')
  assert.ok(m.speed > 5)
  const cruise = m.speed
  drive(8)
  assert.ok(m.speed > cruise * 0.85 && m.speed < cruise)
  drive(12, 'KeyS')
  assert.ok(m.speed > 0 && m.brake > 0.7)
  drive(120, 'KeyS')
  assert.ok(m.speed < -0.7)
  const yaw = m.yaw
  drive(18, 'KeyS', 'KeyA')
  assert.ok(m.yaw < yaw && m.steer > 0)
  drive(40, 'Space')
  const stop = m.yaw
  drive(60, 'KeyD')
  assert.equal(m.yaw, stop)
  drive(25, 'KeyA', 'KeyW')
  assert.ok(m.yaw > stop)
})

test('a trunk in front of the bonnet throws the sled back and never lets it through', () => {
  const { p, m, g } = route()
  const bumps = []
  p.sled.cue = (kind, power) => bumps.push([kind, power])
  assert.equal(p.sled.restore({ x: 0, z: 44, yaw: 0 }), true)
  g.scatter(0, 31, 0.04)
  let back = 0
  for (let i = 0; i < 24; i++) {
    p.sled.advance(0.2, 1, 0, false, true)
    back = Math.min(back, m.speed)
    assert.ok(!g.sledBlocked(m.x, m.z, m.yaw, p.s))
    assert.ok(m.z >= 32.49)
  }
  assert.ok(back < -0.5 && back > -4)
  assert.ok(bumps.some(([kind, power]) => kind === 'bump' && power > 4))
  for (let i = 0; i < 10; i++) p.sled.advance(0.2, -1, 0, false, false)
  assert.ok(m.z > 34)
})

test('a trail post never stops the sled dead', () => {
  const { p, m, g } = route()
  assert.equal(p.sled.restore({ x: 0, z: 44, yaw: 0 }), true)
  g.scatter(0, 31, 0.21).post = true
  let slowest = Infinity
  for (let i = 0; i < 60 * 5 && m.z > 27; i++) {
    p.sled.advance(1 / 60, 1, 0, false, true)
    assert.ok(!g.sledBlocked(m.x, m.z, m.yaw, p.s))
    if (m.z < 33.5) slowest = Math.min(slowest, m.speed)
  }
  assert.ok(m.z <= 27, 'passed the post')
  assert.ok(slowest > 1.5, String(slowest))
})

test('a trunk at the tip of one ski deflects the sled, which keeps moving', () => {
  for (const x of [-0.55, 0.55]) {
    const { p, m, g } = route()
    assert.equal(p.sled.restore({ x: 0, z: 44, yaw: 0 }), true)
    g.scatter(x, 31, 0.04)
    let slowest = Infinity
    for (let i = 0; i < 60 * 4 && m.z > 27; i++) {
      p.sled.advance(1 / 60, 1, 0, false, true)
      assert.ok(!g.sledBlocked(m.x, m.z, m.yaw, p.s))
      if (m.z < 33.5) slowest = Math.min(slowest, m.speed)
    }
    assert.ok(m.z <= 27, 'passed the trunk')
    assert.ok(slowest > 2, String(slowest))
    assert.equal(Math.sign(m.x), -Math.sign(x))
  }
})

test('every packed ramp throws the sled into the air and lands it on the snow', () => {
  for (const r of ramps) {
    const { p, m } = route()
    const landings = []
    p.sled.cue = (kind, power) => kind === 'touchdown' && landings.push(power)
    const run = 16
    assert.ok(p.sled.restore({ x: r.x + Math.sin(r.yaw) * run, z: r.z + Math.cos(r.yaw) * run, yaw: r.yaw }))
    let high = 0,
      flown = 0
    for (let i = 0; i < 60 * 5; i++) {
      // Coast after the first landing.
      p.sled.advance(1 / 60, landings.length ? 0 : 1, 0, landings.length > 0, true)
      const over = m.y - snow(m.x, m.z)
      assert.ok(over > -0.35 && Number.isFinite(m.pitch + m.roll))
      if (p.sled.aloft) flown++
      high = Math.max(high, over)
    }
    assert.ok(high > 0.5 && high < 4, String(high))
    assert.ok(flown > 20)
    assert.ok(landings.length && landings.every((v) => v < 13))
    assert.equal(p.sled.aloft, false)
  }
})

test('the lake, jetties, porches, open doors and cabin interiors never accept a vehicle', () => {
  const { p, g, m } = route()
  const before = { ...m }
  p.s.door.cabin = p.s.door.sauna = true
  for (const [x, z] of [
    [4, 0],
    [4, 4.91],
    [-12.8, -2.3],
    [-8.2, -11],
    [49, -4],
    [-8, -128],
    [-26, 91],
    [65, -40],
    [110, 110],
  ]) {
    assert.equal(p.sled.restore({ x, z, yaw: 0.1 }), false)
    assert.deepEqual(m, before)
  }
  assert.ok(p.sled.restore({ x: 26, z: 11, yaw: 0 }))
  for (let i = 0; i < 500; i++) {
    p.sled.advance(1 / 60, 1, 0, false, true)
    assert.ok(!g.sledBlocked(m.x, m.z, m.yaw, p.s))
    assert.ok(m.z > shore(m.x) + 1.44)
  }
  assert.equal(m.speed, 0)
})

test('steering and suspension interpolate with the driver, free look never steers and photo mode freezes movement', () => {
  const { m, p, mount, drive } = route()
  mount()
  const yaw = m.yaw
  p.look(0.64, 0.07)
  drive(60, 'KeyW')
  assert.equal(m.yaw, yaw)
  assert.ok(Math.abs(p.view.yaw - yaw + 0.64) < 1e-7)
  drive(9, 'KeyW', 'KeyD')
  const old = { ...m }
  drive(1, 'KeyW', 'KeyD')
  const half = p.renderView(0.5)
  assert.ok(Math.abs(half.sled.x - (old.x + m.x) * 0.5) < 1e-7)
  assert.equal(p.sled.eye(half.sled).z, half.z)
  assert.ok(Math.abs(half.yaw - half.sled.yaw + 0.64) < 1e-7)
  assert.ok(Math.abs(m.pitch) + Math.abs(m.roll) > 0.01)
  const frozen = { ...m }
  p.photo = true
  drive(70, 'KeyW')
  assert.deepEqual(m, frozen)
})

test('saved vehicles restart parked, with a clear exit even if parked on the original spawn point', () => {
  const { p, m, mount, drive } = route()
  mount()
  drive(80, 'KeyW')
  const other = route(),
    saved = p.sled.serialize()
  assert.ok(other.p.sled.restore(JSON.parse(JSON.stringify(saved))))
  assert.equal(other.m.speed, 0)
  assert.equal(other.m.x, m.x)
  assert.equal(other.m.z, m.z)
  const a = p.anchor()
  assert.ok(!other.g.blocked(a.x, a.z, other.p.s))
  assert.ok(other.p.sled.restore({ ...start, yaw: 0 }))
  assert.ok(!other.g.blocked(other.p.view.x, other.p.view.z, other.p.s))
  for (const saved of [null, {}, { x: 0, z: 0, yaw: Infinity }, { x: NaN, z: 0, yaw: 3 }]) {
    assert.equal(other.p.sled.restore(saved), false)
  }
})

test('starting scenery cannot seal the departure corridor, while a deliberate parking spot still reloads', () => {
  const g = new Grounds()
  g.scatter(parking.x - 2.4 * Math.sin(parking.yaw), parking.z - 2.4 * Math.cos(parking.yaw), 0.3)
  const p = new Player(
    arrive(),
    g,
    () => {},
    () => {},
  )
  const m = p.sled.pose
  assert.notDeepEqual(m, parking)
  for (let d = 0; d < 6; d += 0.06)
    assert.ok(!g.sledBlocked(m.x - Math.sin(m.yaw) * d, m.z - Math.cos(m.yaw) * d, m.yaw, p.s))
  assert.equal(p.sled.restore(parking), true)
  assert.deepEqual(m, parking)
})

test('a parked driver uses the other side when a trunk blocks the first step, and stays seated when boxed in', () => {
  const { p, m, g, mount } = route()
  mount()
  const right = p.anchor()
  g.scatter(right.x, right.z, 0.28)
  const left = p.anchor()
  assert.ok(Math.hypot(right.x - left.x, right.z - left.z) > 1.8)
  for (let i = 0; i < 7; i++) {
    const next = p.sled.exit()
    if (!next) break
    g.scatter(next.x, next.z, 0.27)
  }
  const old = { ...m }
  assert.match(p.interact(), /Platz/)
  assert.equal(p.view.mode, 'ride')
  assert.deepEqual(m, old)
})
