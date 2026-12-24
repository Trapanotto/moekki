import assert from 'node:assert/strict'
import test from 'node:test'
import { act, arrive, encode, plan, prompt, restore, tick as advance } from '../game/evening.ts'
import { Fishing } from '../game/fishing.ts'
import { eye, floor, Grounds, seats, targets } from '../game/grounds.ts'
import { Stay } from '../game/life.ts'
import { deepSnow, Player } from '../game/player.ts'
import { forestCabin, landing } from '../game/region.ts'
import { fishBody } from '../game/world/fishing.ts'

function walker(mode = 'foot') {
  const steps = [],
    messages = [],
    events = []
  const p = new Player(
    arrive(),
    new Grounds(),
    (...step) => steps.push(step),
    () => {},
    (event) => events.push(event),
    (message) => messages.push(message),
  )
  p.travelMode = mode
  const place = (x, z, pitch = 0) => {
    Object.assign(p.view, { x, y: floor(x, z) + eye, z, yaw: 0, pitch })
    p.stop()
  }
  place(-6, 11)
  const tick = (frames) => {
    for (let i = 0; i < frames; i++) p.update(1 / 60, true)
  }
  return { p, tick, steps, messages, events, place }
}

test('snowshoes slow the stride, skis glide between longer pushes and slow under braking', () => {
  const foot = walker(),
    shoe = walker('shoe'),
    ski = walker('ski'),
    brake = walker('ski')
  const group = [foot, shoe, ski, brake]
  for (const { p, tick } of group) {
    p.keys.add('KeyW')
    tick(120)
    assert.ok(p.renderView(1).sprint < 0.01)
  }
  const cruise = foot.p.view.speed
  assert.ok(Math.abs(cruise - 2.42) < 0.01)
  assert.ok(Math.abs(shoe.p.view.speed / cruise - 0.88) < 0.01)
  assert.ok(Math.abs(ski.p.view.speed / cruise - 2) < 0.01)
  assert.ok(ski.steps.length < foot.steps.length)
  assert.ok(ski.steps.length >= 2)
  for (const { p, tick } of group) {
    p.keys.clear()
    if (p === brake.p) p.keys.add('KeyS')
    tick(15)
  }
  assert.equal(foot.p.view.speed, 0)
  assert.equal(shoe.p.view.speed, 0)
  assert.ok(ski.p.view.speed > 1.5)
  assert.ok(brake.p.renderView(1).vz > 0)
  ski.tick(90)
  assert.ok(ski.p.view.speed < 0.4)
  ski.tick(400)
  assert.equal(ski.p.view.speed, 0)
})

test('footing reverts to shoes on wood and resumes the selected equipment on snow', () => {
  for (const mode of ['ski', 'shoe']) {
    const { p, place } = walker(mode)
    for (const id of ['pier', 'jetty']) {
      const [x, , z] = seats[id]
      place(x, z + 1.1)
      assert.equal(p.travel, 'foot')
      place(0, 25)
      assert.equal(p.travel, mode)
    }
  }
})

test('skis slow up the fell and glide down it while keeping the eye above the slope', () => {
  for (const [z, yaw, ascent] of [
    [78, 0, true],
    [58, Math.PI, false],
  ]) {
    const { p, tick, place } = walker('ski')
    place(4, z)
    p.view.yaw = yaw
    p.keys.add('KeyW')
    p.keys.add('ShiftLeft')
    let fastest = 0,
      slowest = Infinity
    for (let i = 0; i < 141; i++) {
      tick(1)
      const v = p.view
      const gap = v.y - floor(v.x, v.z)
      assert.ok(Math.abs(gap - eye) < 0.27)
      if (i > 60) {
        slowest = Math.min(slowest, v.speed)
        fastest = Math.max(fastest, v.speed)
      }
    }
    assert.ok(ascent ? slowest < 8 : fastest > 9.5)
  }
})

test('skis run down a slope after one push, stay put without it and stop on the flat', () => {
  const { p, tick, place } = walker('ski')
  place(4, 58)
  p.view.yaw = Math.PI
  tick(120)
  assert.equal(p.view.speed, 0)
  p.keys.add('KeyW')
  tick(20)
  p.keys.clear()
  const from = p.view.z,
    top = floor(p.view.x, p.view.z)
  tick(240)
  assert.ok(Math.abs(p.view.z - from) > 9, 'ran ' + (p.view.z - from))
  assert.ok(floor(p.view.x, p.view.z) < top - 1)
  p.keys.add('KeyS')
  tick(60)
  p.keys.clear()
  assert.ok(p.view.speed < 2)
  tick(150)
  assert.ok(p.view.speed < 0.05, 'started again after braking')
  // Holding the key never brakes a run, a photograph ends it.
  place(4, 58)
  p.view.yaw = Math.PI
  p.keys.add('KeyW')
  let fastest = 0
  for (let i = 0; i < 200; i++) {
    tick(1)
    fastest = Math.max(fastest, p.view.speed)
  }
  assert.ok(fastest > 6, 'only ' + fastest)
  p.keys.clear()
  p.photo = true
  tick(260)
  assert.ok(p.view.speed < 0.05)
})

test('boots sink in off the paths, snowshoes carry and the yard is trodden', () => {
  assert.equal(deepSnow(0, 6), 0)
  let spot
  for (let x = -40; x < 60 && !spot; x += 2)
    for (let z = 26; z < 60 && !spot; z += 2)
      if ([0, 1, 2, 3, 4].every((d) => deepSnow(x, z - d) === 1)) spot = [x, z]
  assert.ok(spot)
  const speed = {}
  for (const mode of ['foot', 'shoe']) {
    const { p, tick, place } = walker(mode)
    place(...spot)
    p.keys.add('KeyW')
    tick(60)
    speed[mode] = p.view.speed
  }
  assert.ok(speed.foot < 1.9 && speed.shoe > 2.2, JSON.stringify(speed))
})

test('a saved evening wakes up on the island with the boat, the axe and a free place to stand', () => {
  const { p, place } = walker()
  const stay = new Stay()
  stay.tool = 'axe'
  stay.boat = 'isle'
  stay.anchor = { x: landing.x, z: landing.z - 1.1, yaw: 0, pitch: 0 }
  const loaded = Stay.restore(JSON.parse(JSON.stringify(stay.serialize())), p.s)
  assert.equal(loaded.tool, 'axe')
  assert.ok(loaded.resume(p))
  assert.ok(p.view.z < -40)
  assert.equal(p.tiedAt, 'isle')
  // Turning back on the water ends at the jetty near the cabin.
  p.view.mode = 'float'
  p.view.boat = [0, -40, 0]
  assert.match(p.leave(), /Noch einmal E/)
  p.leave()
  assert.ok(p.view.z > -40)
  assert.equal(p.tiedAt, 'home')
  assert.ok(!p.world.blocked(p.view.x, p.view.z, p.s))
  // Without a boat the island is no place to wake up.
  loaded.boat = 'home'
  assert.equal(loaded.resume(p), false)
  // Something stands on the saved spot now.
  place(-6, 11)
  loaded.anchor = { x: -6, z: 11, yaw: 0, pitch: 0 }
  p.world.add(-6, 11, 1, 1)
  assert.ok(loaded.resume(p))
  assert.ok(!p.world.blocked(p.view.x, p.view.z, p.s))
})

test('gliding on to the pier does not trigger a sprint zoom', () => {
  const { p, tick, place } = walker('ski')
  place(targets.pier[0], -0.1)
  p.keys.add('KeyW')
  for (let i = 0; i < 120; i++) {
    tick(1)
    assert.equal(p.renderView(0.5).sprint, 0)
  }
  assert.equal(p.travel, 'foot')
})

test('placing the poles before reaching for a tool stops a free glide', () => {
  const { p, tick, place } = walker('ski')
  const [x, y, z] = targets.chop
  place(x, z + 5.2)
  p.keys.add('KeyW')
  tick(63)
  p.keys.clear()
  p.view.pitch = Math.atan2(y - p.view.y, p.view.z - z)
  assert.equal(p.focus(), 'chop')
  assert.ok(p.view.speed > 4.5)
  const start = p.view.z
  p.interact()
  tick(66)
  assert.ok(start - p.view.z < 0.4)
  assert.equal(p.s.wood, 2)
})

test('lake water stays available for the sauna while coffee uses its own drinking water', () => {
  const state = arrive()
  act(state, 'water')
  assert.match(prompt(state, 'water'), /voll/)
  act(state, 'coffee')
  const heat = () => {
    for (let i = 0; i < 420; i++) advance(state, 1 / 60)
  }
  heat()
  assert.equal(plan(state, 'coffee').variant, 'grind')
  act(state, 'coffee')
  heat()
  act(state, 'coffee')
  assert.equal(state.coffee, 3)
  assert.equal(state.water, 3)
  state.heat = 59.9
  state.fuel.kiuas = 1
  assert.match(prompt(state, 'ladle'), /59 \/ 60/)
  assert.equal(typeof plan(state, 'ladle'), 'string')
  act(state, 'sip')
  state.heat = 60
  act(state, 'ladle')
  assert.equal(state.water, 2)
  assert.equal(state.coffee, 2)
  assert.equal(state.held, 'coffee')
  assert.deepEqual(restore(encode(state)), state)
})

test('both jetties allow an unobstructed aurora observation before fishing', () => {
  for (const id of ['pier', 'jetty']) {
    const { p, place } = walker()
    const [x, , z] = targets[id]
    place(x, z + 1.45, 0.26)
    assert.equal(p.observeSky(0.82, 2), false)
    assert.equal(p.observeSky(0.19, 1.26), true)
    assert.equal(p.observeSky(0.19, 1.26), false)
  }
})

test('Kaarna floor and north veranda share a level deck with wooden footsteps', () => {
  const { p, place, tick, steps } = walker('ski')
  const { x, z, d, floor: height } = forestCabin
  place(x, z)
  assert.equal(p.travel, 'foot')
  p.keys.add('KeyW')
  tick(72)
  assert.ok(p.view.z < z - d / 2)
  assert.equal(floor(x, p.view.z), height)
  assert.equal(p.travel, 'foot')
  assert.ok(steps.length > 1 && steps.every((step) => step[4]))
  place(x, z - d / 2 - 1.55)
  assert.equal(p.travel, 'ski')
})

function lake(site, hour, cloud, wind, draw) {
  const game = new Fishing(
    () => {},
    () => draw,
  )
  game.conditions(hour, cloud, wind)
  game.press(site)
  game.update(1.6)
  assert.equal(game.phase, 'wait')
  return game
}

test('fish have different silhouettes and watertight meshes with outward normals', () => {
  const heights = {}
  for (const kind of ['perch', 'whitefish', 'trout']) {
    const body = fishBody(kind)
    const { position, normal, uv } = body.attributes
    const triangles = body.index.array
    const edges = new Map()
    for (let i = 0; i < triangles.length; i++) {
      const a = triangles[i],
        b = triangles[i % 3 === 2 ? i - 2 : i + 1]
      assert.ok(a !== b && a < position.count)
      const pair = Math.min(a, b) * position.count + Math.max(a, b)
      const sides = edges.get(pair) ?? []
      sides.push(a < b ? 1 : -1)
      edges.set(pair, sides)
    }
    assert.ok([...edges.values()].every(([a, b, c]) => a === -b && c === undefined))
    assert.ok(uv.array.every((n) => n >= 0 && n <= 1))
    let height = 0
    for (let i = 0; i < position.count; i++) {
      const nx = normal.getX(i),
        ny = normal.getY(i),
        nz = normal.getZ(i)
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5)
      if (Math.abs(position.getX(i)) < 0.07) assert.ok(position.getY(i) * ny + position.getZ(i) * nz > 0)
      height = Math.max(height, position.getY(i))
    }
    heights[kind] = height
  }
  assert.ok(heights.perch > heights.whitefish && heights.whitefish > heights.trout)
})

test('location, hour, wind and cloud cover affect the shoal and waiting time', () => {
  const lakeSide = lake('pier', 12, 0, 0, 0.42)
  const east = lake('jetty', 12, 0, 0, 0.42)
  const storm = lake('pier', 0, 1, 4, 0.42)
  const night = lake('pier', 0, 0, 0, 0.42)
  const cloud = lake('pier', 12, 1, 0, 0.42)
  assert.equal(lakeSide.kind, 'perch')
  assert.equal(east.kind, 'trout')
  assert.equal(lake('pier', 0, 0, 0, 0.9).kind, 'whitefish')
  assert.ok(east.waitTime < lakeSide.waitTime)
  assert.ok(storm.waitTime > night.waitTime)
  assert.ok(night.waitTime > lakeSide.waitTime)
  assert.ok(cloud.waitTime < lakeSide.waitTime)
  assert.ok(lake('jetty', 12, 0, 0, 0.55).length > east.length)
  const wait = lakeSide.waitTime
  lakeSide.conditions(0, 1, 4)
  lakeSide.update(wait - 0.1)
  assert.equal(lakeSide.waitTime, wait)
  assert.equal(lakeSide.phase, 'wait')
  lakeSide.update(0.1)
  assert.equal(lakeSide.phase, 'bite')
  lakeSide.update(6)
  assert.equal(lakeSide.waitTime, storm.waitTime)
})

function landFish(site, stock = 0) {
  const outing = walker('ski')
  const { p, tick, place } = outing
  const [x, y, z] = targets[site]
  place(x, z + 1.5, Math.atan2(y - floor(x, z + 1.5) - eye, 1.5))
  p.s.fish = stock
  assert.equal(p.focus(), site)
  p.fish()
  assert.equal(p.fishing.active, false)
  p.interact()
  tick(75)
  assert.equal(p.view.mode, site)
  assert.equal(p.travel, 'foot')
  p.fish()
  tick(96)
  const v = p.renderView(1)
  assert.equal(p.fishing.site, site)
  assert.equal(p.fishing.phase, 'wait')
  assert.ok(Math.abs(v.yaw) < 1e-6 && Math.abs(v.pitch + 0.24) < 1e-6)
  assert.ok(Math.hypot(v.x - seats[site][0], v.z - seats[site][2]) < 0.01)
  assert.equal(p.keepFish(), false)
  p.fishing.update(p.fishing.waitTime)
  p.fish()
  for (let i = 0; i < 1800 && p.fishing.phase === 'fight'; i++) {
    if (p.fishing.running) p.keys.delete('KeyR')
    else p.keys.add('KeyR')
    tick(1)
  }
  p.keys.clear()
  outing.events.splice(0, outing.events.length, ...outing.events.filter((e) => e !== 'run'))
  tick(132)
  assert.equal(p.fishing.phase, 'catch')
  return outing
}

test('the rod aligns over the water at both seats and F keeps one catch even on repeated input', () => {
  for (const site of ['pier', 'jetty']) {
    const { p, tick, events, messages } = landFish(site)
    assert.match(p.fishing.caption, site === 'pier' ? /am Hüttensteg/ : /am Oststeg/)
    assert.match(p.fishing.label(), /F Mitnehmen/)
    p.photo = true
    tick(300)
    assert.equal(p.keepFish(), false)
    p.photo = false
    assert.equal(p.keepFish(), true)
    assert.equal(p.keepFish(), false)
    assert.equal(p.fishing.phase, 'keep')
    assert.equal(p.s.fish, 1)
    assert.ok(p.s.memories.includes('fish'))
    assert.equal(messages.length, 1)
    assert.equal(restore(encode(p.s)).fish, 1)
    tick(60)
    assert.equal(p.fishing.active, false)
    assert.deepEqual(events, ['cast', 'bite', 'catch'])
    p.interact()
    assert.equal(p.view.mode, 'walk')
  }
})

test('a full basket has no misleading F prompt and the catch can be released', () => {
  const { p, tick, events } = landFish('jetty', 3)
  assert.match(p.fishing.label(), /Vorrat voll/)
  assert.doesNotMatch(p.fishing.label(), /F Mitnehmen/)
  assert.equal(p.keepFish(), false)
  p.fish()
  tick(100)
  assert.equal(p.s.fish, 3)
  assert.deepEqual(events, ['cast', 'bite', 'catch', 'release'])
  assert.ok(p.s.memories.includes('fish'))
})

test('legacy saves start with an empty basket and impossible stocks are rejected', () => {
  const state = arrive()
  delete state.fish
  assert.equal(restore(encode(state)).fish, 0)
  for (const fish of [4, -1, 1.2, '2', null]) {
    assert.equal(restore(encode({ ...state, fish })), null)
  }
})
