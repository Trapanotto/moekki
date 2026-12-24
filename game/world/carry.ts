import { glassLight } from './contactLight.ts'
import { glints } from './glints.ts'
import {
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Geometry,
  Group,
  LatheGeometry,
  PlaneGeometry,
  RepeatWrapping,
  RoundedBoxGeometry,
  SurfaceMaterial,
  TorusGeometry,
  TubeGeometry,
  Quaternion,
  Vector2,
  Vector3,
  type PerspectiveCamera,
} from '../engine/index.ts'
import type { Evening, Held, Mode, Slot } from '../evening.ts'
import { clamp, type Point } from '../grounds.ts'
import { smooth, type Gesture } from '../gesture.ts'
import { hands } from './hands.ts'
import { alignGrip, grips, mugGrip, brace, braceRotation, loaded, handLoad } from './grasp.ts'
import { CameraSpring } from '../camera.ts'
import { cut, vapor } from './hearth.ts'
import { Batch, half, painted, sequence, tau, type Palette } from './kit.ts'
import type { View } from './scene.ts'

// Fired cobalt transfer on the outer wall. The glaze and rolled lip continue
// over the rim, leaving the inside of the enamel mug unprinted.
function enamel() {
  const rnd = sequence(431)
  const map = painted(1024, 320, (c) => {
    c.fillStyle = '#afcdd5'
    c.fillRect(0, 0, 1024, 320)
    for (const center of [512, 40, 1064]) {
      c.save()
      c.translate(center, 148)
      c.fillStyle = '#374e68'
      for (const [x, y, h] of [
        [-36, 34, 59],
        [18, 34, 83],
        [49, 36, 46],
      ]) {
        c.fillRect(x - 1, y - h, 3, h)
        for (let j = 0; j < 5; j++) {
          const tip = y - h + j * h * 0.133
          const r = (0.115 + j * 0.048) * h
          c.beginPath()
          c.moveTo(x, tip)
          c.lineTo(x - r, tip + h * 0.34)
          c.quadraticCurveTo(x, tip + h * 0.23, x + r, tip + h * 0.34)
          c.closePath()
          c.fill()
        }
      }
      c.beginPath()
      c.moveTo(-75, 39)
      c.quadraticCurveTo(0, 23, 75, 41)
      c.quadraticCurveTo(0, 34, -75, 39)
      c.fill()
      c.beginPath()
      c.arc(-17, -31, 12, 0, tau)
      c.fill()
      c.fillStyle = '#afcdd5'
      c.beginPath()
      c.arc(-12, -36, 11, 0, tau)
      c.fill()
      c.restore()
    }
    for (let i = 0; i < 1200; i++) {
      c.fillStyle = rnd() < 0.5 ? '#34536728' : '#ffffff32'
      c.fillRect(1024 * rnd(), 320 * rnd(), rnd() * 2, 1.5)
    }
  })
  map.wrapS = RepeatWrapping
  map.anisotropy = 8
  return new SurfaceMaterial({ map, roughness: 0.22, metalness: 0.08 })
}

let glaze: SurfaceMaterial
export function coffee(parent: Group, p: Palette) {
  const b = new Batch()
  const body = new LatheGeometry(
    [
      [0, -0.054],
      [0.044, -0.054],
      [0.055, -0.051],
      [0.059, -0.042],
      [0.061, 0.054],
      [0.061, 0.056],
      [0.056, 0.056],
      [0.055, 0.051],
      [0.053, -0.037],
      [0.05, -0.042],
      [0, -0.043],
    ].map(([r, h]) => new Vector2(r, h)),
    72,
  )
  const { position, uv } = body.attributes
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) < 0.55 ? (y + 0.054) / 0.11 : 0.97)
  }
  glaze ??= enamel()
  b.add(body, glaze, 0, 0, 0)
  const handle = p.enamel.clone()
  handle.color.set('#afcdd5')
  b.add(new TorusGeometry(0.035, 0.0074, 14, 42, Math.PI), handle, 0.056, 0.003, 0, 0, 0, -half)
  for (const y of [0.038, -0.032]) b.oval(handle, 0.06, y, 0, 0.006, 0.01, 0.012, 16)
  b.add(new TorusGeometry(0.059, 0.0038, 12, 72), p.graphite, 0, 0.056, 0, half)
  b.add(new TorusGeometry(0.056, 0.0012, 8, 72), p.nickel, 0, 0.055, 0, half)
  for (const y of [-0.034, -0.029, 0.04])
    b.add(new TorusGeometry(0.0599 + 0.02 * y, 0.00098, 8, 72), p.blue, 0, y, 0, half)
  const cup = b.finish(parent, false)
  const brown = new SurfaceMaterial({ color: '#36190a', roughness: 0.155 })
  // Thin ripples move the glint of the sky. The meniscus climbs up the rim.
  const ripple = { value: 0 }
  brown.lightingModel = glassLight
  brown.customize = glints('coffee', ripple)
  b.pole(brown, 0, 0, 0, 0.055, 0.0015, 0, 0, 0.055, 64)
  b.add(new TorusGeometry(0.054, 0.0014, 6, 64), brown, 0, 0.001, 0, half)
  const foam = new SurfaceMaterial({ color: '#c79052', roughness: 0.38 })
  const rnd = sequence(1084)
  for (let i = 0; i < 90; i++) {
    const a = i * 2.399,
      r = 0.0518 - 0.006 * rnd() ** 3
    const d = 0.00046 + 0.00162 * rnd() ** 2
    b.oval(foam, Math.cos(a) * r, 0.00085, Math.sin(a) * r, d, 0.62 * d, d, 6)
  }
  const surface = b.finish(cup, false)
  const swirl = vapor(cup, [0, 0.054, 0], 0.139, 0.31, 0xf5ead5)
  function steam(t: number, amount: number) {
    ripple.value = t
    swirl(t, amount)
  }
  // Bind the palm and thumb to the enamel loop in cup coordinates.
  const knuckles = new Vector3()
  const pose = new Quaternion()
  function hold(hand: ReturnType<typeof hands>['right'], t = 0, tension = 0) {
    knuckles
      .set(...grips.coffee)
      .applyQuaternion(cup.quaternion)
      .add(cup.position)
    pose.product(cup.quaternion, mugGrip)
    hand.hold(
      knuckles.toArray(),
      pose,
      0.047 + 0.008 * Math.sin(t * 1.78) - 0.009 * tension,
      0.174 - 0.047 * tension,
      0.012 * Math.sin(t * 1.36),
      1,
      'coffee',
    )
  }
  return { cup, surface, steam, hold }
}

// The origin is on the bottom of the pail. Taper the staves before turning
// them about that origin so even the gaps between boards taper to the foot.
export function bucket(parent: Group, p: Palette) {
  const b = new Batch(),
    rnd = sequence(3618)
  const stave = [p.ash, p.pine, p.aspen].map((m) => {
    const o = m.clone()
    o.bumpScale = 0.00074
    return o
  })
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20
    const g = new RoundedBoxGeometry(0.0356, 0.19 + 0.0018 * rnd(), 0.012, 2, 0.0015)
    const { position, uv } = g.attributes
    const offset = rnd() * 2
    for (let j = 0; j < position.count; j++) {
      const x = position.getX(j),
        y = position.getY(j),
        z = position.getZ(j)
      const taper = 0.93 + 0.69 * y
      position.setXYZ(j, x * taper, y, 0.112 * taper + z)
      uv.setXY(j, offset + y / 0.426, offset + (x + z) / 0.38)
    }
    b.add(g, stave[i % 7 === 0 ? 2 : i % 4 === 0 ? 1 : 0], 0, 0.095, 0, 0, a)
  }
  b.pole(p.dark, 0, 0.009, 0, 0.095, 0.012, 0, 0, 0.095, 48)
  for (const h of [0.025, 0.155]) {
    const r = 0.114 * (0.93 + 0.69 * (h - 0.095)) + 0.006
    b.add(new CylinderGeometry(r + 0.0008, r - 0.0008, 0.018, 60, 1, true), p.graphite, 0, h, 0)
    for (const edge of [-1, 1])
      b.add(new TorusGeometry(r + edge * 0.0008, 0.00115, 6, 60), p.nickel, 0, h + edge * 0.0087, 0, half)
    for (let i = 0; i < 10; i++) {
      const angle = ((i + 0.25) * tau) / 10
      b.oval(p.brass, r * Math.sin(angle), h, r * Math.cos(angle), 0.0026, 0.0026, 0.0026, 10)
    }
  }
  for (const sign of [-1, 1]) {
    b.board(p.iron, sign * 0.118, 0.156, 0, 0.008, 0.047, 0.024, 0.003)
    b.stick(p.nickel, [sign * 0.111, 0.169, 0], [sign * 0.132, 0.169, 0], 0.006, 0.006, 16)
    b.oval(p.brass, sign * 0.132, 0.169, 0, 0.003, 0.008, 0.008, 18)
    const bail = new CatmullRomCurve3([
      new Vector3(sign * 0.125, 0.166, 0),
      new Vector3(sign * 0.126, 0.229, 0),
      new Vector3(sign * 0.091, 0.287, 0),
      new Vector3(sign * 0.062, 0.3, 0),
      new Vector3(sign * 0.029, 0.3, 0),
    ])
    b.add(new TubeGeometry(bail, 24, 0.004, 10), p.nickel, 0, 0, 0)
    b.pole(p.brass, sign * 0.061, 0.3, 0, 0.013, 0.008, 0, half, 0.013, 24)
    b.pole(p.iron, sign * 0.054, 0.3, 0, 0.014, 0.003, 0, half, 0.014, 24)
  }
  b.pole(p.ash, 0, 0.3, 0, 0.014, 0.122, 0, half, 0.014, 40)
  for (let i = -7; i <= 7; i++) {
    b.add(new TorusGeometry(0.0139, 0.0005, 6, 28), p.dark, i * 0.0065, 0.3, 0, 0, half)
  }
  const body = b.finish(parent, false)
  const water = new SurfaceMaterial({ color: '#416e84', roughness: 0.18, metalness: 0.47 })
  const clock = { value: 0 }
  water.lightingModel = glassLight
  water.customize = glints('water', clock)
  b.add(new CircleGeometry(0.106, 72), water, 0, 0, 0, -half)
  const surface = b.finish(body, false)
  surface.position.y = 0.17
  return { body, surface, clock }
}

let grain: SurfaceMaterial
export function cleavedPine() {
  const rnd = sequence(7423)
  const map = painted(768, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256)
    gradient.addColorStop(0, '#b47439')
    gradient.addColorStop(0.07, '#ebbf8a')
    gradient.addColorStop(0.46, '#dca268')
    gradient.addColorStop(0.8, '#f2c48a')
    gradient.addColorStop(1, '#c5793c')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 768, 256)
    // The fibres turn around a single dark knot near the unsplit edge.
    for (let j = 0; j < 1120; j++) {
      const y = rnd() * 266 - 5,
        a = rnd() * 960 - 192,
        b = a + 4 + rnd() ** 3 * 519
      ctx.strokeStyle = rnd() > 0.5 ? '#64331235' : '#ffefc457'
      ctx.lineWidth = 0.35 + 2 * rnd() ** 3
      ctx.beginPath()
      for (let x = a; x < b; x += 5) {
        const arc = 25 * Math.exp(-(((x - 449) / 76) ** 2 + ((y - 98) / 53) ** 2))
        ctx.lineTo(x, y + 2 * Math.sin(x * 0.019 + y * 0.024) + Math.sign(y - 98) * arc + 0.88 * rnd())
      }
      ctx.stroke()
    }
    ctx.translate(449, 98)
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i % 2 ? '#6d351b' : '#b67943'
      ctx.beginPath()
      ctx.ellipse(0.4 * i, 0, 40 - i * 1.9, 19 - i * 0.92, 0.081, 0, tau)
      ctx.fill()
    }
  })
  map.anisotropy = 8
  return new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.00083, roughness: 0.84 })
}

// One ragged perimeter is shared by the bark, the split face and both saw
// cuts. The growth rings stay centred on the heartwood, even at the chips.
export function firewood(parent: Group, p: Palette) {
  const b = new Batch(),
    rnd = sequence(127)
  const bark = p.bark.clone(),
    wood = (grain ??= cleavedPine()),
    rings = cut().clone()
  bark.bumpScale = 0.0018

  rings.bumpScale = 0.00027
  const n = 44,
    around = 44,
    top = 28
  const furrow = Array.from({ length: around + top }, () => 0.004 * (rnd() - 0.5))
  function contour(u: number, i: number): Point {
    const j = i % (around + top)
    const x = (2 * u - 1) * 0.19
    const noise = furrow[j] + 0.0012 * Math.sin(j * 2.3 + u * 4)
    const r = 0.062 + 0.002 * Math.sin(8 * u) + 0.001 * Math.cos(14 * u)
    const a = (1 - (2 * j) / around) * 1.78
    const f = (j - around) / top
    const y = j <= around ? -Math.cos(a) * (r + noise) : -Math.cos(1.78) * r + noise * 0.57
    const z = j <= around ? Math.sin(a) * (r + noise) : Math.sin(1.78) * r * (2 * f - 1)
    return [x + noise * 0.73, y + 0.009, z]
  }
  for (const flat of [false, true]) {
    const g = new PlaneGeometry(1, 1, n, flat ? top : around)
    const { position, uv } = g.attributes
    for (let k = 0; k < position.count; k++) {
      const i = Math.floor(k / (n + 1)),
        u = (k % (n + 1)) / n
      const point = contour(u, flat ? around + i : i)
      position.setXYZ(k, ...point)
      uv.setXY(k, flat ? u : 0.28 + (i / around) * 0.46, flat ? i / top : 0.29 + u * 0.74)
    }
    b.add(g.computeVertexNormals(), flat ? wood : bark, 0, 0, 0)
  }
  for (const sign of [-1, 1]) {
    const pos = [sign * 0.19, 0.009, 0],
      uv = [0.5, 0.5],
      tri: number[] = []
    for (let k = 0; k <= around + top; k++) {
      const point = contour((sign + 1) / 2, k)
      pos.push(...point)
      uv.push(0.5 + point[2] * 6.9, 0.5 + (point[1] - 0.009) * 6.9)
      if (k) tri.push(0, sign > 0 ? k : k + 1, sign > 0 ? k + 1 : k)
    }
    const cap = new Geometry()
      .setAttribute('position', new Float32BufferAttribute(pos, 3))
      .setAttribute('uv', new Float32BufferAttribute(uv, 2))
      .setIndex(tri)
      .computeVertexNormals()
    b.add(cap, rings, 0, 0, 0)
  }
  for (let i = 0; i < 9; i++) {
    const u = rnd() * 0.85
    const j = around + 1 + Math.floor(rnd() * (top - 2))
    const v = contour(u + 0.02 + 0.1 * rnd(), j)
    v[1] += 0.001 + 0.004 * rnd() ** 4
    b.stick(p.ash, contour(u, j), v, 0.0009, 0.00016, 5)
  }
  const woodGroup = new Group()
  parent.add(woodGroup)
  b.finish(woodGroup, false).rotation.x = 0.029
  return woodGroup
}

// The carry and action rigs exchange the working hands below the picture
// edge. Sitting down leaves both hands free to keep holding an object.
export function handGesture(action?: Gesture) {
  switch (action?.id) {
    case 'bench':
    case 'log':
    case 'shelter':
    case 'ridge':
    case 'jetty':
    case 'chair':
    case 'sofa':
    case 'pier':
      return
    default:
      return action
  }
}
export const handoff = 0.094

export const carryScale = 0.43
export const lampScale = 0.46
export function restRotation(slot: Slot, camera: PerspectiveCamera): Quaternion {
  const rotation =
    slot === 'coffee'
      ? new Euler(0.078, -0.12, -0.019)
      : slot === 'wood'
        ? new Euler(0.058, 0.72, -0.049, 'YXZ')
        : slot === 'lamp'
          ? new Euler(0, -0.37, 0)
          : new Euler(0.16, -0.25, 0.015, 'YXZ')
  return new Quaternion().product(camera.quaternion, new Quaternion().fromEuler(rotation))
}
export const restScale = (slot: Slot) => (slot === 'lamp' ? lampScale * 0.57 : carryScale)
// Lowered wrist with the lantern kept just outside the centre of vision.
export function lampWrist(aspect: number): Point {
  return [-0.283 * clamp(aspect / 1.56, 0.51, 1.16), -0.071, -0.616]
}
function pailWrist(frame: number, reach: number, braced: boolean): Point {
  return braced
    ? [0.061 * frame, -0.081 * reach, -0.682 * reach]
    : [0.291 * frame, -0.126 * reach, -0.648 * reach]
}
export function restPose(slot: Slot, camera: PerspectiveCamera, quantity = 1): Point {
  const reach = Math.max(1, 0.85 / camera.aspect)
  const frame = clamp(camera.aspect / 1.56, 0.44, 1.23)
  const local = new Vector3()
  if (slot === 'lamp') {
    local.set(...lampWrist(camera.aspect))
    local.y -= grips.lamp[1] * 0.57
    local.multiplyScalar(lampScale)
  } else {
    if (slot === 'wood') local.set(0.046, -0.178 * reach, -0.568 * reach)
    if (slot === 'coffee') local.set(0.139 * frame, -0.177 * reach, -0.442 * reach)
    if (slot === 'water') {
      local.set(...pailWrist(frame, reach, loaded(quantity)))
      const rot = new Quaternion().fromEuler(new Euler(0.16, -0.25, 0.015, 'YXZ'))
      local.sub(new Vector3(...grips.water).applyQuaternion(rot))
    }
    local.z += carryLens(camera, reach)
    // The inventory packs an empty container instead of equipping it.
    // Clear the lower edge with the handle, even on wide lenses.
    if (!quantity && (slot === 'coffee' || slot === 'water')) {
      local.y = Math.min(
        local.y,
        local.z * Math.tan((camera.fov * Math.PI) / 360) - (slot === 'coffee' ? 0.17 : 0.46),
      )
    }
    local.multiplyScalar(carryScale)
  }
  return camera.localToWorld(local).toArray()
}
function carryLens(camera: PerspectiveCamera, reach: number) {
  return 0.45 * reach * (1 - Math.tan((32 * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360))
}

// Empty hands are below the camera while on foot, even when looking down.
// Only show the grip(s) that support a prop. Lamp and tool gestures use
// their own rig, and resting hands are reserved for the seated poses.
export function carryPose(mode: Mode | 'ride', item: Held, quantity = 0) {
  if (mode === 'float' || mode === 'dip' || mode === 'ride' || mode === 'sleigh') return 'hidden'
  if (mode !== 'walk') return 'seated'
  return !item ? 'hidden' : item === 'wood' || (item === 'water' && loaded(quantity)) ? 'both' : 'right'
}

export function carryHands(camera: PerspectiveCamera, p: Palette) {
  const rig = new Group()
  // Same near-field scale as the action rig, inside the walker's collision radius.
  rig.scale.setScalar(carryScale)
  camera.add(rig)
  const { left, right } = hands(rig, p)
  const mug = coffee(rig, p)
  const log = firewood(rig, p)
  // Every further log lies behind or on top of the first.
  const armful = (
    [
      [0.016, -0.004, -0.121, 0.05, 0.4],
      [-0.02, 0.083, -0.058, -0.09, -0.2],
      [0.03, 0.078, -0.172, 0.11, 0.7],
    ] as const
  ).map(([x, y, z, yaw, roll]) => {
    const extra = firewood(log, p)
    extra.position.set(x, y, z)
    extra.rotation.set(roll, yaw, 0, 'YXZ')
    return extra
  })
  const pail = bucket(rig, p)
  rig.traverse((node) => node.layers.set(1))
  rig.visible = false
  const grip = new Vector3(),
    offset = new Vector3()
  const swaySpring = new CameraSpring(19)
  const liftSpring = new CameraSpring(27)
  const lungeSpring = new CameraSpring(22)
  function releaseLoad() {
    swaySpring.reset()
    liftSpring.reset()
    lungeSpring.reset()
  }
  let velocity = 0,
    lateral = 0,
    forward = 0,
    turn = 0,
    wrist = 0,
    fingertips = 0,
    sit = 0,
    resumed = 1,
    leftRaised = 1,
    resume = true,
    equipped: Held = null,
    raised = 1
  return (
    view: View | undefined,
    t: number,
    dt: number,
    s: Evening,
    held: Held,
    hide: boolean,
    action?: Gesture,
  ) => {
    if (!view || hide || view.mode === 'ride' || view.mode === 'sleigh') {
      releaseLoad()
      rig.visible = false
      resume = true
      velocity = lateral = forward = turn = wrist = fingertips = 0
      return
    }
    if (resume) {
      resume = false
      resumed = 0
      equipped = held
      raised = leftRaised = 1
    }
    action = handGesture(action)
    const drinking = action?.id === 'sip'
    const lamp = action?.id === 'lamp'
    const progress = action?.progress ?? 0
    const working = action && !lamp && (drinking || action.progress >= handoff)
    const offHand = drinking
    const leftBusy = lamp ? !s.lamp || progress >= handoff : s.lamp
    if (leftBusy || (working && !offHand)) leftRaised = 0
    else leftRaised = Math.min(1, leftRaised + dt / 0.23)
    // The action rig owns the working hands until the object is released.
    // Don't bring the previous prop back between sipping and carrying.
    if (working) {
      rig.visible = true
      equipped = held
      raised = (action?.id === 'coffee' || drinking) && held === 'coffee' ? 1 : 0
      mug.cup.visible = log.visible = pail.body.visible = false
      right.hide()
      left.hide()
      if (!offHand || leftBusy) return
    } else if (action && !lamp) {
      raised = Math.min(raised, 1 - action.progress / handoff)
    } else if (lamp) {
      if (progress < handoff && s.lamp) {
        raised = Math.min(raised, 1 - progress / handoff)
      } else {
        equipped = null
        raised = s.lamp ? Math.min(1, raised + dt / 0.25) : 1
      }
    }
    // Change props below the picture edge. Holding a number key or switching
    // back before the hand has settled simply reverses the current reach.
    if (!action && equipped !== held) {
      raised = Math.max(0, raised - dt / 0.195)
      if (raised === 0) equipped = held
    } else if (!action) raised = Math.min(1, raised + dt / 0.29)
    const pose = carryPose(view.mode, equipped, s.water)
    if (pose === 'hidden' || (!equipped && !offHand)) {
      // Keep the next pickup below the frame so it eases up from the pack.
      // Do not treat this idle state like a return from photo mode.
      rig.visible = false
      raised = sit = 0
      velocity = lateral = forward = turn = wrist = fingertips = 0
      releaseLoad()
      return
    }
    rig.visible = true
    const reach = Math.max(1, 0.85 / camera.aspect)
    const lower = 1 - smooth(0, 1, raised)
    const drop = 0.49 * lower * reach
    const walking = view.mode === 'walk'
    const settle = 1 - Math.exp(-dt * 8)
    velocity += ((walking ? view.speed : 0) - velocity) * settle
    sit += (Number(!walking) - sit) * settle
    // Resolve velocity in the rib cage frame; the arms balance the body
    // across the planted foot and trail a sudden change of direction.
    const c = Math.cos(view.yaw),
      sn = Math.sin(view.yaw)
    const vx = walking ? (view.vx ?? 0) : 0,
      vz = walking ? (view.vz ?? 0) : 0
    const side = clamp((c * vx - sn * vz) / 2.42, -1, 1)
    const ahead = clamp(-(sn * vx + c * vz) / 2.42, -1, 1)
    const mass = handLoad(equipped, equipped === 'water' ? s.water : s.coffee)
    lateral += (side - lateral) * settle
    forward += (ahead - forward) * settle
    turn += (clamp((view.turnRate ?? 0) / 2.2, -1, 1) - turn) * settle
    const walk = Math.min(1, velocity / 2.42),
      run = clamp((velocity - 2.42) / 2.1, 0, 1)
    const phase = view.stride ?? 0
    const gait = walk + 0.31 * run
    // A right heel strike coincides with the left arm reaching forward.
    // The wrist and finger pads follow the shoulder at different rates.
    const shoulder = -gait * Math.cos(phase + 0.21)
    const cross = 1 - 0.43 * lateral * lateral + 0.21 * Math.min(0, forward)
    const swing = -gait * Math.cos(phase - 0.13) * cross,
      bounce = gait * Math.cos(phase * 2 - 0.34)
    wrist += (swing - wrist) * (1 - Math.exp(-dt * (15 - 5 * mass)))
    fingertips += (wrist - fingertips) * (1 - Math.exp(-dt * (11 - 3 * mass)))
    const weight = 0.009 * gait * Math.sin(phase - 0.29) - 0.016 * lateral
    // During a turn the elbows lead. The object and finger pads follow
    // them, with the extra inertia most apparent when braking with water.
    const drag = swaySpring.track(
      (0.028 + 0.019 * mass) * turn - (0.022 + 0.017 * mass) * (side - lateral),
      dt,
    )
    const press = lungeSpring.track((0.018 + 0.026 * mass) * (ahead - forward), dt)
    // The first frame after the world rig releases the mug must be its
    // exact rest pose, even in the middle of a breath or footfall.
    const motion = smooth(0, 0.18, resumed)
    resumed = Math.min(1, resumed + dt)
    const breath = motion * Math.sin(t * 1.58 + 0.17 * Math.sin(t * 0.67))
    const drift = liftSpring.track(
      0.0036 * breath - (0.006 + 0.003 * mass) * bounce - 0.012 * mass * Math.abs(ahead - forward),
      dt,
    )
    const frame = clamp(camera.aspect / 1.56, 0.44, 1.23)
    // Hands have a constant apparent reach across changes of lens.
    rig.position.z = rig.scale.z * carryLens(camera, reach)
    const elbows = (sign: number, loaded: boolean) => {
      const drive = sign * shoulder * (loaded ? 0.44 - 0.21 * mass : 1)
      const hand = sign < 0 ? left : right
      hand.elbowOffset.set(
        weight + 0.33 * drag + sign * (0.032 - 0.027 * drive + 0.034 * run),
        0.038 * drive - 0.01 * bounce + 0.036 * run - drop * 0.65 - (loaded ? 0.018 * mass : 0),
        -0.092 * drive + press,
      )
    }
    elbows(-1, equipped === 'wood' || (equipped === 'water' && loaded(s.water)))
    elbows(1, !!equipped)
    // When seated, let the hands settle in the lap as the body lowers.
    const glance = clamp(-view.pitch - 0.035, -0.6, 0.88)
    function rest(sign: number, fall = drop) {
      const hand = sign < 0 ? left : right
      if (pose !== 'seated') {
        hand.hide()
        return
      }
      const ease = Math.sin(t * 1.14 + sign * 1.19)
      const lead = 0.65 * sign + 0.35 * Math.sin(0.91 * t + sign)
      hand.hold(
        [
          sign * (0.317 - 0.103 * sit + 0.011 * lead) * frame + weight + drag,
          (-0.349 - 0.004 * sign + 0.029 * sit) * reach +
            drift * 0.69 -
            0.28 * (1 - sit) -
            fall +
            0.002 * ease +
            glance * (glance < 0 ? 0.27 : 0.099),
          (-0.483 + 0.009 * sign - 0.014 * sit) * reach -
            0.002 * breath +
            press +
            0.018 * sign * turn +
            0.008 * lead,
        ],
        [
          -0.39 + 0.017 * ease - 0.21 * lower + 0.054 * lead + 0.32 * glance,
          sign * (0.13 + 0.095 * sit - 0.079 * lead) - 0.11 * turn,
          sign * (0.94 + 0.14 * sit + 0.062 * ease - 0.16 * lead) + 0.049 * lateral,
        ],
        0.611 + 0.047 * sit + 0.012 * ease - 0.039 * lead,
        0.57 + 0.043 * Math.sin(1.96 * t + sign),
        sign * (0.042 * (wrist - fingertips) + 0.012 * Math.sin(2.84 * t + sign)),
      )
    }

    const leftDrop = 0.36 * reach * (1 - smooth(0, 1, leftRaised))
    if (offHand) {
      rest(-1, leftDrop)
      return
    }
    mug.cup.visible = equipped === 'coffee'
    log.visible = equipped === 'wood'
    for (const [i, extra] of armful.entries()) extra.visible = s.wood > i + 1
    pail.body.visible = equipped === 'water'
    if (leftBusy || pose === 'right') left.hide()
    else if (equipped !== 'wood' && !(equipped === 'water' && loaded(s.water)))
      rest(-1, Math.max(leftDrop, drop))
    if (equipped === 'wood') {
      const yaw = 0.72 + 0.019 * swing,
        roll = -0.049 + 0.008 * breath + 0.01 * bounce
      log.position.set(
        0.046 + weight + 0.8 * drag,
        -0.178 * reach + drift - drop - 0.016 * Math.max(0, s.wood - 2),
        -0.568 * reach - 0.008 * bounce + press,
      )
      log.rotation.set(0.058 + 0.014 * bounce, yaw - 0.082 * turn, roll + 0.021 * wrist, 'YXZ')
      for (const sign of [-1, 1]) {
        grip
          .set(sign * 0.11, -0.028, 0.044)
          .applyQuaternion(log.quaternion)
          .add(log.position)
        const hand = sign < 0 ? left : right
        const load = 0.014 * Math.sin(t * 1.72 + sign * 0.7) - 0.023 * run
        hand.hold(
          grip.toArray(),
          [0.26, log.rotation.y + 0.18 * sign, log.rotation.z - sign * 1.36],
          0.478 + load,
          0.17,
          0.018 * (wrist - fingertips) + load * 0.41,
        )
      }
    } else if (equipped === 'water') {
      const { body, surface, clock } = pail
      const braced = loaded(s.water) && !leftBusy
      const freedom = motion * (braced ? 0.62 : 1)
      const tilt = 0.16 + freedom * 0.024 * gait * Math.cos(phase - 0.58)
      const yaw = -0.25 + freedom * 0.018 * swing
      grip.set(...pailWrist(frame, reach, braced))
      grip.x += freedom * (weight + drag)
      grip.y += freedom * drift - drop
      grip.z += freedom * (press - 0.023 * wrist)
      body.rotation.set(tilt, yaw, 0.015 + freedom * (0.055 * fingertips + 0.08 * turn), 'YXZ')
      offset.set(...grips.water).applyQuaternion(body.quaternion)
      body.position.copy(grip).sub(offset)
      const along = offset.set(1, 0, 0).applyQuaternion(body.quaternion)
      right.hold(
        grip.toArray(),
        alignGrip(along, 1.47),
        0.026 + 0.008 * Math.cos(1.4 * t),
        0.119,
        0.022 * (wrist - fingertips),
        1,
        'water',
      )
      if (braced) {
        const support = offset
          .set(...brace)
          .applyQuaternion(body.quaternion)
          .add(body.position)
        left.hold(
          support.toArray(),
          braceRotation(body.quaternion),
          0.026 + 0.006 * Math.sin(1.9 * t),
          0.172,
          0.015 * (wrist - fingertips),
          1,
          'water',
        )
      }
      clock.value = t
      surface.visible = s.water > 0
      surface.position.y = 0.095 + 0.025 * s.water
      surface.scale.setScalar(0.94 + 0.018 * s.water)
      surface.rotation.set(
        0.012 * Math.cos(2.2 * t) - 0.036 * gait * Math.cos(phase - 0.88),
        0,
        -0.06 * swing - 0.073 * turn,
      )
    } else if (equipped === 'coffee') {
      const { cup, surface, steam } = mug
      cup.position.set(
        0.139 * frame + 0.7 * motion * (weight + drag),
        -0.177 * reach + motion * drift - drop,
        -0.442 * reach + motion * (-0.009 * wrist + press * 0.5),
      )
      cup.rotation.set(
        0.078 + 0.013 * motion * bounce,
        -0.12 + 0.011 * motion * swing,
        -0.019 + 0.013 * motion * Math.sin(t * 2.7),
      )
      const fullness = s.coffee / 3
      surface.visible = fullness > 0
      surface.position.y = -0.039 + 0.078 * fullness
      surface.rotation.set(-0.053 - 0.024 * bounce, 0, -cup.rotation.z + 0.027 * swing)
      surface.scale.z = 1.013 / Math.cos(surface.rotation.x)
      steam(t, s.stale ? 0 : 0.51 * fullness)
      mug.hold(right, t, walk * 0.5 + run * 0.5)
    } else rest(1)
  }
}
