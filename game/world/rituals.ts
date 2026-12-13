import {
  CylinderGeometry,
  Group,
  Mesh,
  SurfaceMaterial,
  Node3D,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from '../engine/index.ts'
import { envelope, smooth, type Gesture } from '../gesture.ts'
import type { Evening } from '../evening.ts'
import { pitX, pitZ, targets, clamp, type Point } from '../grounds.ts'
import { Batch, glow, tau, type Palette } from './kit.ts'
import { hands } from './hands.ts'
import { coffee, firewood, handGesture, handoff } from './carry.ts'
import { stormlight } from './stormlight.ts'
import type { lodge } from './lodge.ts'
import type { shoreLife } from './shore.ts'
import type { View } from './scene.ts'

// A short stream in the view rig. Its two attachment points follow the actual
// spout and the changing coffee level. Drop height grows with flight time squared.
function coffeeJet(parent: Group) {
  const geo = new CylinderGeometry(1, 1, 1, 10, 22, true)
  const pos = geo.attributes.position
  const jet = new Mesh(geo, new SurfaceMaterial({ color: '#572307', roughness: 0.15 }))
  jet.frustumCulled = false
  parent.add(jet)
  return (t: number, u: number, top: Vector3, bottom: Vector3) => {
    jet.visible = u > 0.266 && u < 0.748
    if (!jet.visible) return
    const start = smooth(0.66, 0.748, u),
      end = smooth(0.266, 0.354, u)
    for (let i = 0; i < pos.count; i++) {
      const a = ((i % 11) * tau) / 10,
        f = start + ((end - start) * Math.floor(i / 11)) / 22
      const r = 0.0058 * (0.8 + 0.2 * Math.sin(f * 18 - t * 42)) * (1 - 0.32 * f)
      pos.setXYZ(
        i,
        top.x + (bottom.x - top.x) * f + Math.cos(a) * r,
        top.y + (bottom.y - top.y) * f * f,
        top.z + (bottom.z - top.z) * f + Math.sin(a) * r,
      )
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}

export function rituals(
  camera: PerspectiveCamera,
  p: Palette,
  yard: ReturnType<typeof shoreLife>,
  cabin: ReturnType<typeof lodge>,
  sauna: ReturnType<typeof lodge>,
) {
  const rig = new Group()
  // Keep close-up props within the collision radius even when facing a wall.
  rig.scale.setScalar(0.46)
  camera.add(rig)
  const { left, right } = hands(rig, p)
  const { cup, surface, steam } = coffee(rig, p)
  const pour = coffeeJet(rig)
  const wood = firewood(rig, p)
  const lamp = new Group()
  const oil = stormlight(lamp, p)
  oil.body.position.y = -0.526
  lamp.scale.setScalar(0.57)
  rig.add(lamp)
  const stem = new Batch()
  stem.stick(p.ash, [0.094, -0.008, 0.067], [0, 0, 0], 0.0024, 0.0022, 8)
  stem.oval(p.smoked, 0, 0, 0, 0.0048, 0.0048, 0.0058)
  const match = stem.finish(rig, false)
  const spark = new Batch()
  spark.oval(p.glow, 0, 0.009, 0, 0.0054, 0.012, 0.0054)
  spark.oval(p.filament, 0, 0.006, 0, 0.0045, 0.009, 0.0045)
  const flare = spark.finish(match, false)
  glow(flare, 0, 0.009, 0, 0.152, 0.59)
  rig.traverse((n) => n.layers.set(1))
  const tuningDial = new Node3D()
  tuningDial.position.set(4.245, 1.65, -2.107)
  const candleTip = new Node3D()
  candleTip.position.set(5.84, 1.65, 0.15)
  const kettle = yard.kettle,
    home = new Vector3(pitX, 1, pitZ)
  const rest = new Quaternion(),
    rotation = new Quaternion(),
    point = new Vector3()
  const tip = new Vector3(),
    level = new Vector3()
  const back = new Vector3(),
    destination = new Vector3()
  const worldToGrip = (prop: Node3D, offset: Point) => {
    const a = rig.worldToLocal(prop.localToWorld(point.set(...offset)))
    a.multiplyScalar(0.769 / Math.max(0.25, a.length()))
    return a
  }
  // Project the wrist onto the line of sight to the moving tool. Interpolate
  // from below the frame to avoid snapping on when a hand first reaches out.
  function reach(which: typeof right, prop: Node3D, offset: Point, amount: number, twist: number, sign = 1) {
    if (!amount) return
    const target = worldToGrip(prop, offset)
    if (target.z > -0.11 || Math.abs(target.x / target.z) > 1.26 || Math.abs(target.y / target.z) > 0.95)
      return
    target.lerp(back.set(0.32 * sign, -0.48, -0.24), 1 - amount)
    which.hold(target.toArray(), [0.12, -0.1 * sign, twist], 1 - amount)
  }
  let settle = 0
  return (s: Evening, t: number, dt: number, v?: View, action?: Gesture, photo = false) => {
    action = handGesture(action)
    const a = action?.id,
      u = action?.progress ?? 0
    const pouring = a === 'coffee' ? u : 0,
      drinking = a === 'sip' ? u : 0
    const pickup = envelope(pouring, 0.217, 0.789) * smooth(handoff, 0.184, pouring)
    const tilt = envelope((pouring - 0.1) / 0.78, 0.213, 0.752)
    const lift = envelope(drinking, 0.424, 0.59)
    const moving = v?.mode === 'walk' ? v.speed : 0
    settle += (Math.min(1, moving / 2.4) - settle) * (1 - Math.exp(-dt * 8))
    const stride = v?.stride ?? 0
    const sway =
      0.0036 * Math.sin(t * 1.58 + 0.17 * Math.sin(t * 0.67)) - settle * 0.0051 * Math.cos(stride * 2 - 0.34)
    left.hide()
    right.hide()
    cup.visible = wood.visible = lamp.visible = match.visible = false
    rig.visible = !!v && !photo
    rig.updateWorldMatrix(true, false)
    kettle.position.copy(home)
    kettle.scale.setScalar(1)
    kettle.quaternion.identity()
    if (pickup > 0 && rig.visible) {
      destination.set(-0.211, -0.115 + 0.14 * tilt, -0.521)
      rig.localToWorld(destination)
      kettle.position.lerp(destination, pickup)
      kettle.position.y += 0.139 * Math.sin(Math.PI * pickup)
      rotation.setFromAxisAngle(point.set(0, 0, 1), -0.962 * tilt)
      rotation.premultiply(camera.quaternion)
      kettle.quaternion.slerpQuaternions(rest, rotation, pickup)
      kettle.scale.setScalar(1 + (0.573 * rig.scale.x - 1) * pickup)
    }
    if (!rig.visible || !v) return
    // Until the previous object has cleared the frame, its rig still owns
    // the hands. An already lit lamp or a raised mug stays in the grip.
    if (
      a &&
      a !== 'sip' &&
      !(a === 'lamp' && !s.lamp) &&
      u < handoff &&
      v.mode !== 'dip' &&
      v.mode !== 'float'
    ) {
      rig.visible = false
      return
    }
    const free = v.mode !== 'float' && v.mode !== 'dip'
    const holding = a === 'coffee' || a === 'sip'
    const busy = !!a && a !== 'sip' && a !== 'coffee' && a !== 'lamp'
    cup.visible = holding
    if (holding) {
      const reach = Math.max(1, 0.85 / camera.aspect)
      const drain = s.coffee + (a === 'sip' ? 1 - smooth(0.37, 0.69, drinking) : 0)
      const fill = smooth(0.333, 0.755, pouring)
      const fullness = a === 'coffee' ? fill : drain / 3
      const stowed = s.held !== 'coffee' || s.lamp
      const leave =
        a === 'sip' && (!s.coffee || stowed)
          ? smooth(0.65, 1, drinking)
          : pouring && stowed
            ? smooth(0.78, 1, pouring)
            : 0
      const height = -0.039 + 0.078 * fullness
      cup.position.set(
        0.139 * clamp(camera.aspect / 1.56, 0.44, 1.23) * (1 - lift) + 0.018 * lift - 0.083 * pickup,
        -0.177 * reach +
          0.071 * lift +
          0.018 * pickup +
          sway -
          0.34 * (leave + (a === 'coffee' ? 1 - smooth(handoff, 0.202, u) : 0)),
        -0.442 * reach + 0.216 * lift - 0.079 * pickup,
      )
      cup.rotation.set(
        0.078 + 0.577 * lift + 0.016 * settle * Math.cos(stride * 2),
        -0.12 * (1 - lift),
        -0.019 + 0.013 * Math.sin(t * 2.7),
      )
      surface.visible = fullness > 0.006
      surface.rotation.x = -cup.rotation.x * 0.68
      surface.rotation.z = -cup.rotation.z + 0.019 * Math.sin(t * 5)
      // The horizontal cut through a tilted cup is an ellipse. Keep the
      // meniscus just below the lip even during the first, fullest sip.
      surface.scale.z = 1.013 / Math.cos(surface.rotation.x)
      surface.position.y = Math.min(height, 0.053 - 0.056 * Math.abs(Math.tan(surface.rotation.x)))
      steam(t, 0.51 * fullness)
      point
        .set(0.112 + 0.006 * lift, 0.003, 0.014)
        .applyQuaternion(cup.quaternion)
        .add(cup.position)
      right.hold(point.toArray(), [cup.rotation.x - 0.08, -0.4, -0.133])
    }
    if (pouring) {
      const on = envelope(pouring, 0.16, 0.888) * smooth(handoff, 0.155, pouring)
      const grip = rig.worldToLocal(yard.bail.getWorldPosition(point))
      if (pickup < 1) grip.lerp(back.set(-0.31, -0.43, -0.34), 1 - on)
      left.hold(grip.toArray(), [-0.57, 0.036, 0.42 - 0.17 * tilt], 1 - on)
      rig.worldToLocal(yard.spoutTip.getWorldPosition(tip))
      rig.worldToLocal(surface.getWorldPosition(level))
    }
    pour(t, pouring, tip, level)

    if ((free || a === 'lamp') && (a === 'lamp' || s.lamp) && !pouring && !busy) {
      const light = a === 'lamp' ? (s.lamp ? u : 1 - u) : 1
      oil.burn(t)
      lamp.visible = true
      const pendulum = settle * Math.cos(stride - 0.41)
      lamp.position.set(
        -0.264 * clamp(camera.aspect / 1.56, 0.51, 1.16) - 0.01 * pendulum,
        -0.003 + sway - 0.46 * (1 - smooth(0.06, 1, light)),
        -0.536 - 0.023 * pendulum,
      )
      lamp.rotation.set(
        0.023 * Math.sin(t * 2.4),
        -0.37,
        0.056 * Math.sin(1.6 * t) + settle * 0.084 * Math.cos(stride - 0.35),
      )
      point.copy(lamp.position)
      point.y -= 0.007
      point.z += 0.006
      left.hold(point.toArray(), [0.14, lamp.rotation.y - 0.018, -1.54 + 0.65 * lamp.rotation.z])
    }
    const start = smooth(handoff, 0.174, u)
    const amount = envelope(u, 0.237, 0.74) * start
    if (a === 'ladle') reach(right, sauna.ladle, [0.301, 0.349, 0.045], amount, -0.26)
    if (a === 'water') reach(left, yard.bucket, [0, 0.584, 0], amount, 1.29, -1)
    if (a === 'sauna' || a === 'cabin') {
      const house = a === 'sauna' ? sauna : cabin
      reach(left, house.hinge, [0.947, 1.101, v.z > targets[a]![2] ? 0.144 : -0.144], amount, 1.37, -1)
    }
    if (a === 'chop') {
      reach(right, yard.handle, [0.723, 0.165, 0], start * envelope(u, 0.115, 0.731), -1.41)
      reach(left, yard.handle, [0.492, 0.141, 0], start * envelope(u, 0.161, 0.707), 1.48, -1)
    }
    if (a === 'pit' || a === 'kiuas' || a === 'hearth') {
      wood.visible = true
      const add = smooth(0.237, 0.72, u),
        drop = smooth(0.56, 0.82, u)
      const [x, y, z] = targets[a]!
      const focus = rig.worldToLocal(point.set(x, y, z))
      wood.position.set(0.117 - 0.111 * add, -0.136 - 0.379 * (1 - amount), -0.403 - 0.186 * add)
      wood.position.lerp(focus, drop)
      wood.rotation.set(0.253 * add, -0.79 + 1.04 * drop, 0.31 - 0.65 * add)
      wood.scale.setScalar((1 + 0.86 * drop) * (1 - smooth(0.793, 0.881, u)))
      const hand = back.set(0.189 - 0.11 * add, -0.138 - 0.382 * (1 - amount), -0.36 - 0.189 * add)
      right.hold(hand.toArray(), [-1.12, 0.25, -0.38], smooth(0.54, 0.74, u))
    }
    if (a === 'radio') {
      const twist = smooth(0.274, 0.68, u)
      const grip = worldToGrip(tuningDial, [0, 0, 0])
      grip.x += 0.021
      grip.lerp(back.set(0.24, -0.46, -0.28), 1 - amount)
      right.hold(grip.toArray(), [0.34, -0.7, 0.2 - 0.72 * twist], 1 - amount * 0.8)
    }
    if (a === 'candle') {
      const hand = worldToGrip(candleTip, [0, 0, 0])
      const light = envelope(u, 0.46, 0.56)
      hand.lerp(back.set(0.163, -0.512, -0.348), 1 - light)
      if (s.candle) {
        match.visible = true
        match.position.copy(hand)
        flare.visible = u > 0.17 && u < 0.796
        flare.scale.y = 0.93 + 0.135 * Math.sin(46 * t)
        hand.add(back.set(0.091, -0.021, 0.07))
      } else hand.add(back.set(0.054, 0.029, 0.03))
      right.hold(hand.toArray(), [0.72, -0.73, -0.67], s.candle ? 0.23 : light)
    }
    if (a === 'ladder' || a === 'boat') {
      right.hold(
        [0.24 - 0.2 * amount, -0.47 + 0.43 * amount, -0.311 - 0.276 * amount],
        [0.25, 0.148, -0.72],
        amount,
      )
      if (a === 'ladder') left.hold([-0.26, -0.471 + 0.29 * amount, -0.44], [0.36, -0.18, 0.67], amount)
    }
    if (v.mode === 'float') {
      for (const i of [0, 1]) {
        const sign = i ? 1 : -1
        if ((i && drinking) || (!i && a === 'lamp')) continue
        reach(
          i ? right : left,
          yard.boat.oars[i],
          [-sign * 0.378, 0, 0],
          clamp(0.38 + v.speed * 1.44, 0, 1),
          -sign * 1.47,
          sign,
        )
      }
    }
  }
}
