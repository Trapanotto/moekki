import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Grasp } from '../game/grasp.ts'
import { Stay } from '../game/life.ts'
import { arrive } from '../game/evening.ts'
import { Scene, Texture, Mesh, Group } from '../game/engine/index.ts'
import { source } from '../game/engine/glsl.ts'
import { dressHands, hands, fingerShape, prepareBareHands } from '../game/world/hands.ts'
import { approachGrip, handLoad } from '../game/world/grasp.ts'
import { Vector3 } from '../game/engine/math.ts'

test('each digit preserves its phalanx lengths as the finger closes, with a shorter little finger', () => {
  const length = (index, open, bare) => {
    const geometry = fingerShape(index, open, bare)
    const pos = geometry.attributes.position
    const center = new Vector3(),
      prev = new Vector3()
    let total = 0
    for (let j = 0; j < 41; j++) {
      const k = j * 23
      center.set(
        (pos.getX(k) + pos.getX(k + 11)) * 0.5,
        (pos.getY(k) + pos.getY(k + 11)) * 0.5,
        (pos.getZ(k) + pos.getZ(k + 11)) * 0.5,
      )
      if (j > 0) total += center.distanceTo(prev)
      prev.copy(center)
    }
    return total
  }
  for (const bare of [false, true]) {
    for (let i = 0; i < 5; i++) {
      const span = length(i, 0, bare)
      for (const u of [0.25, 0.5, 0.75, 1]) assert.ok(Math.abs(span - length(i, u, bare)) < 0.0001)
    }
    assert.ok(length(3, 1, bare) < length(1, 1, bare) - 0.018)
  }
})

test('a loaded pail takes a wider arc while preserving the original handle and wrist endpoints', () => {
  const target = new Vector3(0.17, -0.22, -1.52)
  const light = handLoad('coffee', 1),
    heavy = handLoad('water', 3)
  assert.ok(heavy > light)
  for (const side of [-1, 1]) {
    const arc = (amount, load) => approachGrip(target, side, amount, false, load).point
    assert.ok(side * (arc(0.51, heavy).x - arc(0.51, light).x) > 0.01)
    for (const t of [0, 1]) assert.deepEqual(arc(t, light), arc(t, heavy))
  }
})

test('the glove position survives a cabin save, older saves start with gloves on', () => {
  const stay = new Stay(),
    s = arrive()
  assert.equal(Stay.restore({}, s).glovesOff, false)
  assert.equal(Stay.restore({ glovesOff: 'true' }, s).glovesOff, false)
  stay.glovesOff = true
  const saved = JSON.parse(JSON.stringify(stay.serialize()))
  assert.equal(Stay.restore(saved, s).glovesOff, true)
})

test('glove and stirring fixtures wait for contact, can cancel before it and commit exactly once', () => {
  const sounds = []
  let saves = 0,
    stirs = 0
  const grasp = new Grasp(
    () => {},
    () => saves++,
    (id, on) => sounds.push([id, on]),
  )
  const stay = {
    glovesOff: false,
    stir: () => {
      stirs++
      return 'ok'
    },
  }
  const p = { s: {}, world: {}, view: { x: 0, y: 1, z: 0 } }
  const tick = (frames) => {
    for (let j = 0; j < frames; j++) grasp.tick(stay, p, 1 / 60)
  }
  grasp.fixture('gloves')
  tick(36)
  assert.equal(stay.glovesOff, false)
  grasp.cancel(stay, p)
  assert.equal(saves, 0)
  for (const off of [true, false]) {
    grasp.fixture('gloves')
    tick(37)
    assert.equal(stay.glovesOff, off)
    assert.ok(grasp.sample(0.01).progress >= 0.4)
    tick(57)
    assert.equal(grasp.active, undefined)
  }
  p.world.focusExtra = () => [{ id: 'cook', pos: [0, 1, -4] }]
  grasp.fixture('stir')
  tick(128)
  assert.equal(stirs, 0)
  p.view.z = -3
  grasp.fixture('stir')
  tick(128)
  assert.equal(stirs, 1)
  assert.equal(saves, 3)
  assert.deepEqual(sounds, [
    ['gloves', true],
    ['gloves', false],
    ['stir', undefined],
  ])
})

test('bare hands change finger and palm geometry across every rig without changing the linked shader or cuffs', () => {
  const palette = { leather: new Texture(), fingertip: new Texture(), yarn: new Texture() }
  const scene = new Scene()
  const maps = { palm: new Texture(), fingers: new Texture() }
  const programs = new Set()
  for (let i = 0; i < 3; i++) {
    const rig = new Group()
    scene.add(rig)
    hands(rig, palette)
  }
  const snapshot = () => {
    const meshes = []
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const shader = source(o, o.material, scene)
      programs.add(shader.vertexShader + shader.fragmentShader)
      meshes.push({ g: o.geometry, kind: shader.uniforms.part.value, map: o.material.map })
    })
    return meshes
  }
  const before = snapshot()
  const prep = prepareBareHands(palette, maps)
  for (let i = 0; i < 3; i++) {
    assert.equal(prep.next().done, false)
    assert.deepEqual(snapshot(), before)
  }
  assert.equal(prep.next().done, true)
  assert.deepEqual(snapshot(), before)
  dressHands(palette, maps)
  const after = snapshot()
  assert.equal(after.length, 18)
  for (const [i, m] of after.entries()) {
    assert.equal(m.map, [maps.fingers, maps.palm, palette.yarn][m.kind])
    assert.equal(m.g === before[i].g, m.kind === 2)
    assert.equal(m.g.index.count, before[i].g.index.count)
    assert.ok(m.g.attributes.position.array.every(Number.isFinite))
  }
  dressHands(palette)
  assert.deepEqual(snapshot(), before)
  assert.equal(programs.size, 1)
})
