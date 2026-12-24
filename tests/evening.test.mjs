import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrive, act, tick, encode, restore, brewingTime, boilTime, prompt } from '../game/evening.ts'
import { Grounds, homes, targets, start, floor, dockX } from '../game/grounds.ts'
import { Player } from '../game/player.ts'

test('fire needs a log, a full stove rejects extra wood, fuel runs out', () => {
  const s = arrive()
  for (const id of ['hearth', 'kiuas', 'pit']) {
    const before = s.fuel[id]
    assert.ok(act(s, id).message)
    assert.equal(before, s.fuel[id])
  }
  for (let i = 0; i < 4; i++) act(s, 'chop')
  assert.equal(s.wood, 4)
  act(s, 'hearth')
  assert.equal(s.fuel.hearth, 0)
  assert.equal(s.laid.hearth, true)
  assert.equal(s.wood, 3)
  assert.deepEqual(restore(encode(s)), s)
  assert.match(prompt(s, 'hearth'), /anzünden/)
  act(s, 'hearth')
  assert.equal(s.laid.hearth, false)
  assert.equal(s.wood, 3)
  act(s, 'hearth')
  act(s, 'hearth')
  assert.equal(s.wood, 2)
  assert.equal(s.fuel.hearth, 300)
  tick(s, 310)
  assert.deepEqual(s.fuel, { pit: 0, kiuas: 0, hearth: 0 })
  assert.deepEqual(s.memories, ['wood', 'fire'])
})
test('sauna needs water, hot stones and recovery between pours', () => {
  const s = arrive()
  act(s, 'sauna')
  act(s, 'water')
  act(s, 'ladle')
  assert.equal(s.water, 3)
  assert.equal(s.steam, 0)
  act(s, 'chop')
  act(s, 'kiuas')
  act(s, 'kiuas')
  const open = structuredClone(s)
  act(open, 'sauna')
  const gust = structuredClone(open)
  tick(s, 34)
  tick(open, 34)
  tick(gust, 34, 2.2)
  assert.ok(gust.heat < open.heat)
  assert.ok(s.heat >= 60 && open.heat < 60)
  act(s, 'ladle')
  act(s, 'ladle')
  assert.equal(s.water, 2)
  assert.equal(s.steam, 9)
  tick(s, 20)
  act(s, 'ladle')
  tick(s, 20)
  act(s, 'ladle')
  assert.equal(s.water, 0)
  tick(s, 15)
  act(s, 'ladle')
  assert.equal(s.steam, 0)
  tick(s, 5000)
  assert.ok(Math.abs(s.heat - 12) < 0.0001)
})
test('the heat model integrates over a fire going out', () => {
  const s = arrive()
  s.fuel.kiuas = 5.6
  const t = structuredClone(s)
  tick(s, 11)
  for (let i = 0; i < 660; i++) tick(t, 1 / 60)
  assert.ok(Math.abs(s.heat - t.heat) < 1e-7)
})
test('one brew gives three sips and cannot be poured twice', () => {
  const s = arrive()
  tick(s, 20)
  assert.equal(s.brew, 0)
  act(s, 'coffee')
  assert.equal(s.coffee, 0)
  assert.equal(s.kettle, 'water')
  tick(s, brewingTime * 2)
  assert.equal(s.brew, boilTime)
  assert.match(prompt(s, 'coffee'), /mahlen/)
  act(s, 'coffee')
  assert.equal(s.kettle, 'coffee')
  assert.equal(s.coffee, 0)
  tick(s, brewingTime)
  act(s, 'coffee')
  assert.equal(s.coffee, 3)
  for (let i = 0; i < 4; i++) act(s, 'sip')
  assert.equal(s.coffee, 0)
  assert.equal(s.brew, 0)
  assert.deepEqual(s.memories, ['coffee'])
  s.fuel.pit = 0
  tick(s, 60)
  assert.equal(s.brew, 0)
})
test('save schema round trip and damaged or foreign records', () => {
  const s = arrive()
  act(s, 'chop')
  act(s, 'sauna')
  tick(s, 2)
  assert.deepEqual(restore(encode(s)), s)
  for (const text of [
    null,
    '',
    ']',
    '{}',
    JSON.stringify({ version: 0, state: s }),
    ...[
      { heat: 94 },
      { door: null },
      { wood: 0.5 },
      { water: -1 },
      { coffee: 4 },
      { lamp: 1 },
      { memories: ['wood', 'wood'] },
      { memories: ['toString'] },
      { memories: ['bad'] },
      { brew: 16 },
      { fuel: { pit: 0 } },
    ].map((x) => encode({ ...s, ...x })),
  ])
    assert.equal(restore(text), null)
})
test('legacy position fields never override the opening view', () => {
  for (const anchor of [
    { x: 4, z: 2.8, yaw: 0, pitch: 0 },
    { x: 0, z: 0, yaw: 0, pitch: 'bad' },
    { x: -2.2, z: -1, yaw: -0.3, pitch: 0.3 },
  ]) {
    const s = restore(JSON.stringify({ version: 1, state: arrive(), anchor }))
    const p = new Player(
      s,
      new Grounds(),
      () => {},
      () => {},
    )
    assert.deepEqual(p.anchor(), start)
  }
})
test('walls prevent interaction and movement, an open door allows passing', () => {
  const world = new Grounds(),
    s = arrive()
  assert.ok(!world.blocked(start.x, start.z, s))
  for (const id of ['cabin', 'sauna']) {
    const { z, d, door } = homes[id],
      x = homes[id].x + door
    s.door[id] = false
    assert.ok(world.blocked(x, z + d / 2, s))
    assert.ok(!world.visible(x, z + d / 2 + 0.6, x, z, s, 'ladle'))
    act(s, id)
    assert.ok(world.visible(x, z + d / 2 + 0.6, x, z, s, 'ladle'))
    assert.ok(!world.blocked(x, z + d / 2, s))
    assert.ok(world.blocked(x - 0.6, z + d / 2 + 0.64, s))
  }
  const [x, , z] = targets.hearth
  assert.ok(!world.visible(0.29, z, x, z, s, 'hearth'))
  assert.notEqual(world.focus(s, 0.29, 2, z, -Math.PI / 2, -0.41), 'hearth')
})
function walker(x, z, id) {
  const player = new Player(
    arrive(),
    new Grounds(),
    () => {},
    () => {},
  )
  const [a, b, c] = targets[id]
  if (id === 'sauna') player.s.door.sauna = false
  const y = floor(x, z) + 1.65
  Object.assign(player.view, {
    x,
    y,
    z,
    yaw: Math.atan2(x - a, z - c),
    pitch: Math.atan2(b - y, Math.hypot(x - a, z - c)),
  })
  assert.ok(!player.world.blocked(x, z, player.s), id + ' approach blocked')
  assert.equal(player.focus(), id)
  return player
}
test('all stations can be targeted, including kettle and fire beneath it', () => {
  for (const [id, x, z] of [
    ['cabin', 4, 4.2],
    ['sauna', -12.8, 1.2],
    ['pit', -2.7, 3],
    ['coffee', -2.7, 3],
    ['log', -4.35, 2.95],
    ['chop', 0.25, 6.6],
    ['candle', 4.2, 0.2],
    ['chair', 3.4, 1.4],
    ['sofa', 7.1, -0.9],
    ['hearth', 3.54, -0.66],
    ['kiuas', -13.15, -2.01],
    ['bench', -12.7, -1.92],
    ['ladle', -12.93, -2.24],
    ['vihta', -12.4, -2.25],
    ['boat', -8.75, -12],
    ['ladder', -8.2, -12],
    ['water', -8.2, -9.2],
    ['pier', -8.2, -11.71],
  ])
    walker(x, z, id)
})
test('rowing follows the hull and disembark returns to the exact boarding point', () => {
  const p = walker(dockX, -11.95, 'boat')
  p.interact()
  assert.equal(p.view.mode, 'float')
  p.keys.add('KeyW')
  for (let i = 0; i < 120; i++) p.update(1 / 60, false)
  assert.ok(p.view.z < -16)
  p.interact()
  assert.equal(p.view.mode, 'walk')
  assert.equal(p.view.x, dockX)
  assert.equal(p.view.z, -11.95)
  assert.equal(p.keys.size, 0)
})
test('photo mode prevents accidentally using a station and action delay prevents double taps', () => {
  const p = walker(0.25, 6.62, 'chop')
  p.photo = true
  p.interact()
  assert.equal(p.s.wood, 0)
  p.photo = false
  p.interact()
  p.interact()
  assert.equal(p.s.wood, 0)
  for (let i = 0; i < 70; i++) p.update(1 / 60, false)
  assert.equal(p.s.wood, 2)
})

test('aim follows an open door and rejects the empty frame and nearby air', () => {
  const g = new Grounds(),
    s = arrive()
  assert.equal(g.focus(s, -12.8, 2.09, 1.05, 0, 0), undefined)
  assert.equal(g.focus(s, -12.8, 2.09, -2.05, Math.PI, 0), undefined)
  assert.equal(g.focus(s, -12.8, 2.09, -2.05, Math.atan2(0.64, -2.34), -0.23), 'sauna')
  assert.equal(g.focus(s, -2.7, 1.94, 3.1, 0, 0), undefined)
  assert.equal(g.focus(s, -2.7, 1.94, 3.1, 0, -0.42), 'coffee')
  assert.equal(g.focus(s, -2.7, 1.94, 3.1, 0, -0.68), 'pit')
})
test('extra targets respect occlusion and compete on distance with built-in objects', () => {
  const g = new Grounds(),
    s = arrive()
  g.focusExtra = () => [{ id: 'note', pos: [4, 1.73, 2], half: [0.1, 0.1, 0.1] }]
  assert.equal(g.aim(s, 4, 1.73, 4, 0, 0), 'cabin')
  s.door.cabin = true
  assert.equal(g.aim(s, 4, 1.73, 4, 0, 0), 'note')
  assert.equal(g.focus(s, 4, 1.73, 4, 0, 0), undefined)
  assert.equal(g.aim(s, 4, 1.73, 4.9, 0, 0), undefined)
})

test('older automatic brews continue after loading, staged logs and paused brewing persist', () => {
  const s = arrive()
  delete s.kettle
  delete s.laid
  s.brew = 8
  const migrated = restore(encode(s))
  assert.equal(migrated.kettle, 'coffee')
  assert.deepEqual(migrated.laid, { pit: false, kiuas: false, hearth: false })
  tick(migrated, 6)
  assert.equal(migrated.brew, brewingTime)
  assert.equal(restore(encode({ ...migrated, kettle: 'water' })), null)
  assert.equal(restore(encode({ ...migrated, laid: { ...migrated.laid, pit: true } })), null)
})

test('the parlour can be walked from the door to the sofa and rests a player facing the lake', () => {
  const world = new Grounds(),
    s = arrive()
  const path = [
    [4, 2.2],
    [4.75, 1.2],
    [7.1, 1.2],
    [7.1, -0.9],
    [8.4, -0.85],
  ]
  for (let i = 1; i < path.length; i++)
    for (let t = 0; t <= 1; t += 0.05) {
      const x = path[i - 1][0] + t * (path[i][0] - path[i - 1][0]),
        z = path[i - 1][1] + t * (path[i][1] - path[i - 1][1])
      assert.ok(!world.blocked(x, z, s), x.toFixed(2) + ', ' + z.toFixed(2))
      assert.equal(floor(x, z), homes.cabin.floor)
    }
  assert.ok(world.blocked(10, 0, s))
  const p = walker(7.1, -0.9, 'sofa')
  p.interact()
  for (let i = 0; i < 120; i++) p.update(1 / 60, false)
  assert.equal(p.view.mode, 'sofa')
  assert.ok(Math.abs(Math.sin(p.view.yaw)) < 0.05 && Math.cos(p.view.yaw) > 0.99)
  p.interact()
  assert.equal(p.view.mode, 'walk')
  assert.ok(!world.blocked(p.view.x, p.view.z, p.s))
})

test('two billets need two free places, and a cold kettle asks for its fire', () => {
  const s = arrive()
  act(s, 'chop')
  act(s, 'chop')
  act(s, 'pit')
  assert.equal(s.wood, 3)
  const { rounds } = s
  assert.match(act(s, 'chop').message, /Arme sind voll/)
  assert.match(prompt(s, 'chop'), /Arme voll/)
  assert.equal(s.rounds, rounds)
  s.fuel.pit = 0
  s.laid.pit = false
  assert.match(prompt(s, 'coffee'), /Holz unter die Kanne/)
  act(s, 'coffee')
  assert.equal(s.laid.pit, true)
  assert.match(prompt(s, 'coffee'), /anzünden/)
  act(s, 'coffee')
  assert.equal(s.fuel.pit, 150)
})
