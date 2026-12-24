import {
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  SurfaceMaterial,
  Node3D,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from '../engine/index.ts'
import { durations, envelope, grasp, smooth, type Gesture } from '../gesture.ts'
import type { Evening } from '../evening.ts'
import { chopX, chopZ, homes, pitX, pitZ, targets, clamp, type Point } from '../grounds.ts'
import { Batch, glow, tau, type Palette } from './kit.ts'
import { helping, mealTime } from '../life.ts'
import { hands } from './hands.ts'
import { alignGrip, approachGrip, contactPhase, lampRotation } from './grasp.ts'
import { coffeeKit } from './coffeeKit.ts'
import { coffee, firewood, handGesture, handoff, lampScale, lampWrist } from './carry.ts'
import { stormlight } from './stormlight.ts'
import { logTransfer } from './steamroom.ts'
import { supper } from './supper.ts'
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

// Leaves that come off the birch whisk, tumble down and stay on the floor.
function fallingLeaves(room: Node3D) {
  const shape = new PlaneGeometry(1, 1, 2, 4)
  const { position } = shape.attributes
  for (let i = 0; i < position.count; i++) {
    const v = position.getY(i) + 0.5,
      u = position.getX(i)
    position.setXYZ(i, u * 0.034 * Math.sin(v * Math.PI) ** 0.77, (v - 0.5) * 0.052, (v * v + Math.abs(u)) * 0.006)
  }
  const material = new SurfaceMaterial({ color: '#76843f', roughness: 0.8 })
  material.side = DoubleSide
  const mesh = new InstancedMesh(shape.computeVertexNormals(), material, 12)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.layers.set(1)
  room.add(mesh)
  const leaves = Array.from({ length: 12 }, (_, i) => ({ x: 0, y: 0, z: 0, age: -1, seed: i * 2.4 }))
  const ground = homes.sauna.floor + 0.012
  const m = new Matrix4(),
    turn = new Euler(0, 0, 0, 'YXZ'),
    shrink = new Vector3()
  let next = 0,
    strokes = 0
  const settle = (dt: number) => {
    mesh.visible = false
    const floor = ground - room.position.y
    for (const [i, leaf] of leaves.entries()) {
      if (leaf.age >= 0) leaf.age += dt
      const { age, seed } = leaf
      const landed = (leaf.y - floor) / 0.62
      const t = Math.min(age, landed)
      const size = age < 0 ? 0 : 1 - smooth(70, 80, age)
      if (size) mesh.visible = true
      else leaf.age = -1
      const lie = smooth(landed - 0.25, landed, t)
      turn.set(-1.57 * lie + (1 - lie) * 1.2 * Math.sin(t * 5.3 + seed), seed + 1.4 * Math.sin(t * 2.6), 0)
      m.makeRotationFromEuler(turn).scale(shrink.set(size, size, size))
      mesh.setMatrixAt(
        i,
        m.setPosition(
          leaf.x + 0.11 * Math.sin(t * 4.1 + seed) + 0.09 * t * Math.cos(seed),
          Math.max(floor, leaf.y - 0.62 * t),
          leaf.z + 0.08 * Math.cos(t * 3.4 + seed) + 0.09 * t * Math.sin(seed),
        ),
      )
    }
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
  }
  return {
    settle,
    shake(dt: number, beat: number, whisk: Node3D) {
      const before = strokes
      strokes = beat
      // Two leaves let go at the end of every stroke.
      if (before < 0.8 && beat >= 0.8)
        for (let i = 0; i < 2; i++) {
          const leaf = leaves[next++ % leaves.length]
          const { x, y, z } = whisk.position
          Object.assign(leaf, { x: x + 0.05 * i, y: y - 0.25, z: z + 0.04 * i, age: 0 })
        }
      settle(dt)
    },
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
  rig.scale.setScalar(lampScale)
  camera.add(rig)
  const pair = hands(rig, p)
  const { left, right } = pair
  const dine = supper(rig, p, pair)
  const { cup, surface, steam, hold } = coffee(rig, p)
  const pour = coffeeJet(rig)
  const brewer = coffeeKit(rig, p)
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
  const shed = fallingLeaves(sauna.vihta.parent!)
  const tuningDial = new Node3D()
  tuningDial.position.set(4.245, 1.65, -2.107)
  const candleTip = new Node3D()
  candleTip.position.set(5.84, 1.65, 0.15)
  const kettle = yard.kettle,
    home = new Vector3(pitX, 1, pitZ)
  const rest = new Quaternion(),
    initialLog = new Quaternion(),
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
  let returning = false
  function reach(
    which: typeof right,
    prop: Node3D,
    offset: Point,
    amount: number,
    twist: number,
    sign = 1,
    axis: Point = [1, 0, 0],
  ) {
    if (!amount) return
    const target = rig.worldToLocal(prop.localToWorld(point.set(...offset)))
    if (target.z > -0.11 || Math.abs(target.x / target.z) > 1.26 || Math.abs(target.y / target.z) > 0.95)
      return
    const along = rig
      .worldToLocal(prop.localToWorld(back.set(...axis).add(destination.set(...offset))))
      .sub(target)
    const { point: palm, depth } = approachGrip(target, sign, amount, returning)
    const grip = alignGrip(along, twist)
    const open = 1 - smooth(returning ? 0.66 : 0.59, 0.995, amount)
    const spread = (0.39 + 0.438 * smooth(0.024, 0.57, amount)) * open
    const pose = new Quaternion().slerpQuaternions(rest, grip, smooth(0.06, 0.86, amount))
    which.hold(
      palm.toArray(),
      pose,
      spread,
      0.54 * open + 0.064,
      (returning ? -0.27 : 0.35) * open * (1 - open),
      depth,
    )
  }
  let settle = 0
  let leaf = { face: 1, side: 1 }
  return (
    s: Evening,
    t: number,
    dt: number,
    v?: View,
    action?: Gesture,
    photo = false,
    meal?: { time: number; dish: number },
  ) => {
    action = handGesture(action)
    const a = action?.id,
      u = action?.progress ?? 0
    const variant = action?.variant
    returning = u > 0.665
    const prep = variant === 'boil' || variant === 'grind'
    const grinding = variant === 'grind'
    const pouring = a === 'coffee' && !prep ? u : 0,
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
    left.elbowOffset.set(0, 0, 0)
    right.elbowOffset.set(0, 0, 0)
    yard.handle.rotation.y = 0
    yard.bucket.rotation.y = 0
    yard.bow.rotation.z = 0
    yard.lid.rotation.x = 0
    yard.liquid.visible = false
    const { flask, grinder, crank, knob, grounds, spout, water, grains } = brewer
    flask.visible = grinder.visible = grounds.visible = grains.visible = water.visible = false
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
    const tea = meal?.dish === 2 && !a
    dine(t, meal && !a && !tea ? meal.time : 0, meal?.dish ?? 0, sway)
    if (tea && rig.visible) {
      // Three sips from the enamel mug, held like the coffee.
      const { count, share } = helping(meal.time)
      const up = envelope(meal.time / mealTime, 0.13, 0.88),
        sip = envelope(share, 0.42, 0.62)
      const wide = Math.max(1, 0.85 / camera.aspect)
      cup.visible = true
      cup.position.set(
        0.139 * clamp(camera.aspect / 1.56, 0.44, 1.23) * (1 - sip) + 0.018 * sip,
        -0.177 * wide + 0.071 * sip + sway - 0.4 * (1 - up),
        -0.442 * wide + 0.216 * sip,
      )
      cup.rotation.set(0.078 + 0.5 * sip, -0.12 * (1 - sip), 0.013 * Math.sin(t * 2.7))
      const left = 1 - (Math.max(0, count - 1) + smooth(0.35, 0.6, share)) / 3
      surface.visible = left > 0.02
      surface.rotation.x = -cup.rotation.x * 0.68
      surface.rotation.z = -cup.rotation.z
      surface.scale.z = 1.013 / Math.cos(surface.rotation.x)
      surface.position.y = Math.min(-0.039 + 0.078 * left, 0.053 - 0.056 * Math.abs(Math.tan(surface.rotation.x)))
      steam(t, 0.3 * left)
      hold(right, t, sip)
    }
    if (!rig.visible || !v || (meal && !a)) return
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
    const holding = !!pouring || a === 'sip'
    const busy = prep || (!!a && a !== 'sip' && a !== 'coffee' && a !== 'lamp')
    cup.visible = holding
    if (holding) {
      const reach = Math.max(1, 0.85 / camera.aspect)
      const drain =
        s.coffee + (a === 'sip' ? Number(action?.committed !== false) - smooth(0.37, 0.69, drinking) : 0)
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
      steam(t, s.stale ? 0 : 0.51 * fullness)
      hold(right, t, lift)
    }
    if (pouring) {
      const on = envelope(pouring, 0.16, 0.888) * smooth(handoff, 0.155, pouring)
      // Take the near shoulder of the wire bail, leaving clearance for
      // the cuff and the front rivet as the heavy kettle tips forward.
      const grip = rig.worldToLocal(yard.bow.localToWorld(point.set(0, 0.19, 0.111)))
      const pose = approachGrip(grip, -1, on)
      const loop = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI * 0.5)
      loop.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -1.75 - 0.21 * tilt))
      left.elbowOffset.set(-0.416 * on, 0.143 * on, 0.077)
      left.hold(
        pose.point.toArray(),
        new Quaternion().slerpQuaternions(rest, loop, on),
        0.71 * (1 - on),
        0.25 * (1 - on),
        0,
        pose.depth,
      )
      rig.worldToLocal(yard.spoutTip.getWorldPosition(tip))
      rig.worldToLocal(surface.getWorldPosition(level))
    }
    pour(t, pouring, tip, level)

    if (prep) {
      // The free hand lifts the kettle and tilts the bail away from the
      // lid. Both pouring paths end on the moving liquid, in rig space.
      const lift =
        envelope(u, grinding ? 0.622 : 0.316, 0.815) *
        smooth(grinding ? 0.49 : handoff, grinding ? 0.615 : 0.303, u)
      const open = envelope((u - (grinding ? 0.51 : 0.236)) / (grinding ? 0.417 : 0.7), 0.3, 0.811)
      kettle.position.lerp(rig.localToWorld(destination.set(-0.091, -0.286, -0.625)), lift)
      kettle.quaternion.slerpQuaternions(rest, camera.quaternion, lift)
      kettle.scale.setScalar(1 + (0.578 * rig.scale.x - 1) * lift)
      yard.bow.rotation.z = 1.23 * lift
      yard.lid.rotation.x = -1.94 * open
      yard.liquid.visible = true
      const coffee = smooth(0.64, 0.772, u) * Number(grinding)
      yard.liquid.material.color.set(grinding && coffee > 0.47 ? '#351903' : '#566b76')
      yard.liquid.position.y = grinding ? 0.235 : 0.068 + 0.167 * smooth(0.347, 0.775, u)
      yard.liquid.scale.setScalar(grinding ? 1.07 : 1.31 - 0.24 * smooth(0.347, 0.775, u))
      rig.worldToLocal(yard.liquid.getWorldPosition(level))
      const taking = grinding ? smooth(0.488, 0.588, u) : smooth(handoff, 0.22, u)
      const raise = taking * (1 - smooth(0.869, 0.997, u))
      if (raise > 0) {
        const hand = approachGrip(rig.worldToLocal(yard.bail.getWorldPosition(point)), -1, raise)
        const loop = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI * 0.5)
        loop.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -1.75))
        left.hold(
          hand.point.toArray(),
          new Quaternion().slerpQuaternions(rest, loop, raise),
          0.66 * (1 - raise),
          0.12,
          0,
          hand.depth,
        )
      }
      if (!grinding) {
        flask.visible = true
        const raised = envelope(u, 0.308, 0.802) * smooth(handoff, 0.284, u)
        const tipOver = envelope((u - 0.246) / 0.597, 0.228, 0.817)
        flask.position.set(
          0.213 - 0.129 * tipOver,
          0.092 * raised - 0.014 + 0.66 * (raised - 1) + sway,
          -0.571,
        )
        flask.rotation.set(0.13, -0.083, 0.159 + 1.691 * tipOver)
        rig.worldToLocal(spout.getWorldPosition(tip))
        brewer.stream(tip, level, smooth(0.318, 0.396, u) * (1 - smooth(0.708, 0.776, u)), false, t)
        point.set(0.026, -0.011, 0).applyQuaternion(flask.quaternion).add(flask.position)
        right.hold(point.toArray(), flask.quaternion, 0.228, 0.31)
      } else {
        // A full rotation moves the knob in 3D. Use that very point for
        // the hand so a change of crank speed cannot make the grip slip.
        const work = smooth(handoff, 0.198, u) * (1 - smooth(0.415, 0.524, u))
        if (work > 0) {
          grinder.visible = true
          const spin = smooth(0.168, 0.44, u) * tau * 1.82
          grinder.position.set(-0.054 + 0.006 * Math.sin(spin), -0.135 - 0.486 * (1 - work) + sway, -0.483)
          grinder.rotation.set(0.162, 0.24, 0.015 * Math.cos(spin))
          crank.rotation.y = spin
          point.set(-0.019, 0.002, 0).applyQuaternion(grinder.quaternion).add(grinder.position)
          left.hold(point.toArray(), [0.12, 0.4, -0.09], 0.148, 0.3)
          rig.worldToLocal(knob.getWorldPosition(point))
          point.y += 0.024
          right.hold(point.toArray(), [0.12 + 0.09 * Math.sin(spin), -0.62, 0.79], 0.158, 0.31)
        }
        const serving = smooth(0.491, 0.638, u) * (1 - smooth(0.819, 0.954, u))
        if (serving > 0) {
          grounds.visible = true
          const tipOver = smooth(0.599, 0.695, u) * (1 - smooth(0.794, 0.893, u))
          grounds.position.set(
            0.126 - 0.152 * tipOver,
            0.023 + 0.028 * tipOver - 0.584 * (1 - serving),
            -0.558,
          )
          grounds.rotation.set(0.151, 0, 1.914 * tipOver)
          point.set(0.034, -0.004, 0.005).add(grounds.position)
          right.elbowOffset.x = 0.177
          right.hold(point.toArray(), [0.12, -0.21, 0.59 * tipOver], 0.173, 0.146)
          tip.set(-0.02, 0.026, 0).applyQuaternion(grounds.quaternion).add(grounds.position)
          brewer.stream(tip, level, smooth(0.638, 0.681, u) * (1 - smooth(0.747, 0.795, u)), true, t)
        }
      }
    }

    if ((free || a === 'lamp') && (a === 'lamp' || s.lamp) && !pouring && !busy) {
      const light = a === 'lamp' ? (s.lamp ? u : 1 - u) : 1
      oil.burn(t)
      lamp.visible = true
      const pendulum = settle * Math.cos(stride - 0.41)
      lamp.position.set(...lampWrist(camera.aspect))
      lamp.position.x -= 0.01 * pendulum
      lamp.position.y += sway - 0.46 * (1 - smooth(0.06, 1, light))
      lamp.position.z -= 0.023 * pendulum
      lamp.rotation.set(
        0.023 * Math.sin(t * 2.4),
        -0.37,
        0.056 * Math.sin(1.6 * t) + settle * 0.084 * Math.cos(stride - 0.35),
      )
      point.copy(lamp.position)
      left.hold(
        point.toArray(),
        lampRotation(lamp.quaternion),
        0.021 + 0.009 * Math.cos(t * 1.79),
        0.087,
        0.011 * pendulum,
        1,
        'lamp',
      )
    }
    const start = smooth(handoff, 0.174, u)
    const amount = envelope(u, 0.237, 0.74) * start
    if (a === 'ladle') {
      const pour = (u * durations.ladle - grasp) / (durations.ladle - grasp)
      const scoop = envelope(pour, 0.31, 0.6)
      const amount = smooth(handoff, 0.18, u) * (1 - smooth(0.87, 1, pour))
      right.elbowOffset.set(0.073 * scoop, -0.085 * scoop, 0.047 * scoop)
      reach(right, sauna.ladle, [0.301, 0.349, 0.045], amount, -0.26, 1, [0.197, 0.308, 0.043])
    }
    if (a === 'vihta') {
      // Taken off its peg only once the hand has closed around it, then
      // brought into view and beaten against the own shoulder.
      const taken = smooth(0.2, 0.36, u) * (1 - smooth(0.76, 0.93, u))
      const beat = envelope((u - 0.34) / 0.42, 0.12, 0.88) * Math.sin((u * durations.vihta - 1.02) * 14.61)
      const whisk = sauna.vihta
      whisk.parent!.updateWorldMatrix(true, false)
      point.set(0.24 - 0.06 * beat, 0.1 + 0.06 * beat, -0.98 + 0.13 * beat)
      whisk.parent!.worldToLocal(rig.localToWorld(point))
      whisk.position.lerp(point, taken)
      rotation.setFromAxisAngle(back.set(0, 0, 1), -0.62 - 0.4 * beat)
      rotation.premultiply(new Quaternion().setFromAxisAngle(back.set(1, 0, 0), 0.5 + 0.85 * beat))
      rotation.premultiply(camera.quaternion)
      whisk.quaternion.slerpQuaternions(rest, rotation, taken)
      shed.shake(dt, beat * taken, whisk)
      reach(right, whisk, [0, 0, 0], envelope(u, 0.2, 0.86) * start, -0.36, 1, [0, 1, 0])
    } else shed.settle(dt)
    if (a === 'water') {
      const dip = envelope((u - 0.208) / 0.556, 0.39, 0.64)
      left.elbowOffset.set(-0.211, 0.092, 0.071)
      // Turn the bail away from the edge of the dock. Keep the low lip
      // below the lake surface while leaving space for the moving sleeve.
      yard.bucket.rotation.y = 1.047 * dip
      yard.bucket.position.y += 0.029 * dip
      yard.bucket.position.z -= 0.26 * envelope(u, 0.28, 0.7)
      reach(left, yard.bucket, [0, 0.584, 0], amount, -1.29, -1)
    }
    if (a === 'sauna' || a === 'cabin') {
      const house = a === 'sauna' ? sauna : cabin
      // Take the handle on the near side of the leaf, wherever it stands,
      // with the hand closest to it. Both stay the same while it swings.
      const before = house.hinge.worldToLocal(rig.localToWorld(point.set(0, 0, 0))).z
      if (u < 0.25) {
        const near = before > 0
        const across = rig.worldToLocal(house.hinge.localToWorld(point.set(0.947, 1.101, near ? 0.144 : -0.144))).x
        leaf = { face: near ? 1 : -1, side: across > 0 ? 1 : -1 }
      }
      const { face, side } = leaf
      // Let go as soon as the leaf swings past and shows its other face.
      const free = u < 0.25 ? 1 : smooth(0.15, 0.5, before * face)
      const hold = free * smooth(0, 0.25, u) * (1 - smooth(0.36, 0.66, u))
      reach(side > 0 ? right : left, house.hinge, [0.947, 1.101, face * 0.144], hold, side * -1.37, side)
    }
    if (a === 'chop') {
      const angle = Math.atan2(chopZ - v.z, v.x - chopX) + 0.54
      const time = u * durations.chop
      const twist = Math.atan2(Math.sin(angle), Math.cos(angle))
      yard.handle.rotation.y = twist * envelope(u, 0.26, 0.84)
      yard.halves.rotation.y = twist
      yard.handle.rotation.z *= 0.74
      yard.handle.position.y -= 0.195 * Math.sin(Math.min(1, time) * Math.PI)
      const aside = Number(yard.round.visible && time > 1) * smooth(1.42, 1.66, time) * (1 - smooth(2.05, 2.28, time))
      yard.handle.position.x += 0.42 * aside * Math.cos(twist)
      yard.handle.position.z -= 0.42 * aside * Math.sin(twist)
      // The next round comes up from beside the left boot.
      const carried = yard.round.visible && time > 1.5
      if (carried) {
        const f = smooth(1.5, 2.02, time),
          sin = Math.sin(v.yaw),
          cos = Math.cos(v.yaw)
        const fromX = v.x - 0.42 * sin - 0.5 * cos,
          fromZ = v.z - 0.42 * cos + 0.5 * sin
        const { position } = yard.round
        position.x = fromX + (position.x - fromX) * f
        position.z = fromZ + (position.z - fromZ) * f
        position.y += (f - 1) * 0.75 + 0.2 * Math.sin(Math.PI * f)
      }
      left.elbowOffset.set(-0.087, -0.025, 0)
      right.elbowOffset.set(0.062, 0.027, 0)
      reach(
        right,
        yard.handle,
        [0.723, 0.167, 0],
        start * (1 - smooth(0.92, 1, u)),
        1.41,
        1,
        [0.789, 0.09, 0],
      )
      if (time < 1.46)
        reach(
          left,
          yard.handle,
          [0.474, 0.138, 0],
          start * (1 - smooth(1.2, 1.45, time)),
          -1.48,
          -1,
          [0.789, 0.09, 0],
        )
      else if (carried) {
        const dx = v.x - yard.round.position.x,
          dz = v.z - yard.round.position.z,
          d = Math.max(0.2, Math.hypot(dx, dz))
        reach(
          left,
          yard.round,
          [(dx / d) * 0.15, 0.27, (dz / d) * 0.15],
          smooth(1.5, 1.66, time) * (1 - smooth(2.04, 2.3, time)),
          -0.4,
          -1,
          [0, 1, 0],
        )
      }
    }
    if (variant === 'ignite') {
      const [x, y, z] = targets[a!]!
      const center = rig.worldToLocal(
        a === 'pit'
          ? point.set(x, y, z)
          : (a === 'hearth' ? cabin : sauna).split.localToWorld(point.set(0.074, 0.019, 0.085)),
      )
      const brush = Math.sin(Math.PI * smooth(0.17, 0.295, u))
      const press = smooth(0.314, 0.699, u) * (1 - smooth(0.74, 0.965, u))
      center.multiplyScalar(0.826 / Math.max(0.1, center.length()))
      match.visible = true
      match.position.set(0.123 - 0.116 * brush, -0.149 - 0.54 * (1 - amount) - 0.074 * brush, -0.47)
      match.position.lerp(center, press)
      flare.visible = u > 0.234 && u < 0.75
      flare.scale.y = 0.92 + 0.114 * Math.sin(t * 48)
      const grip = back.copy(match.position).add(destination.set(0.091, -0.013, 0.068))
      right.hold(grip.toArray(), [0.72, -0.73, -0.637], 0.173, 0.21)
    } else if (a === 'pit' || a === 'kiuas' || a === 'hearth') {
      const indoor = a !== 'pit'
      wood.visible = !indoor || u < logTransfer
      const add = smooth(0.237, 0.72, u),
        drop = indoor ? smooth(0.471, 0.773, u) : smooth(0.56, 0.82, u)
      const [x, y, z] = targets[a]!
      const focus = rig.worldToLocal(
        a === 'pit' ? point.set(x, y, z) : (a === 'kiuas' ? sauna : cabin).split.getWorldPosition(point),
      )
      wood.position.set(0.117 - 0.111 * add, -0.136 - 0.379 * (1 - amount), -0.403 - 0.186 * add)
      wood.position.lerp(focus, drop)
      wood.rotation.set(0.253 * add, -0.79 + 1.04 * drop, 0.31 - 0.65 * add)
      if (indoor) {
        const q = camera.quaternion
        rotation.set(-q.x, -q.y, -q.z, q.w)
        initialLog.fromEuler(wood.rotation)
        wood.quaternion.slerpQuaternions(initialLog, rotation, drop)
        wood.scale.setScalar(1 + (1 / lampScale - 1) * drop)
      } else wood.scale.setScalar((1 + 0.86 * drop) * (1 - smooth(0.793, 0.881, u)))
      for (const sign of [-1, 1]) {
        if (a !== 'pit' && sign < 0) continue
        const release = indoor
          ? smooth(0.712, 0.949, u)
          : smooth(sign < 0 ? 0.42 : 0.53, sign < 0 ? 0.71 : 0.83, u)
        const hand = sign < 0 ? left : right
        const anchor = rig.worldToLocal(wood.localToWorld(back.set(sign * 0.11, -0.028, 0.044)))
        const pose = approachGrip(anchor, sign, 1 - release, true)
        hand.hold(
          pose.point.toArray(),
          [0.26, wood.rotation.y + 0.18 * sign, wood.rotation.z - sign * 1.36],
          0.48 + 0.34 * smooth(0, 0.64, release),
          0.17,
          -0.2 * release * (1 - release),
          pose.depth,
        )
      }
    }
    if (a === 'hearth' || a === 'kiuas') {
      const hatch = a === 'hearth' ? cabin.hatch : sauna.hatch
      const contact = smooth(handoff, 0.192, u) * (1 - smooth(0.942, 1, u))
      left.elbowOffset.set(-0.181, -0.029, 0.082)
      reach(left, hatch, [0.668, 0, 0.119], contact, -0.87, -1, [0, 1, 0])
    }
    if (a === 'radio') {
      const twist = smooth(0.405, 0.694, u)
      const phase = contactPhase(u)
      const grip = rig.worldToLocal(tuningDial.getWorldPosition(point))
      const pose = approachGrip(grip, 1, phase.amount, returning)
      right.elbowOffset.set(0.025 + 0.035 * twist, 0.035 * twist, -0.047 * phase.amount)
      right.hold(
        pose.point.toArray(),
        [0.18, -0.33, 0.64 - 0.855 * twist],
        phase.spread + 0.108 * phase.close,
        0.29 - 0.16 * phase.close,
        phase.delay,
        pose.depth,
        'knob',
      )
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
        right.hold(hand.toArray(), [0.72, -0.73, -0.67], 0.23)
      } else {
        // Thumb and index finger close over the wick from above.
        hand.add(back.set(0.005, 0.01, 0.05))
        right.hold(hand.toArray(), [1.1, -0.2, -0.3], 0.14 + 0.5 * (1 - light), 0, 0, 1, 'knob')
      }
    }
    if (a === 'boat') {
      right.hold(
        [0.24 - 0.2 * amount, -0.47 + 0.43 * amount, -0.311 - 0.276 * amount],
        [0.25, 0.148, -0.72],
        amount,
      )
    }
    if (v.mode === 'float') {
      for (const i of [0, 1]) {
        const sign = i ? 1 : -1
        if ((i && drinking) || (!i && a === 'lamp')) continue
        reach(
          i ? right : left,
          yard.boat.oars[i],
          [-sign * 0.378, 0, 0],
          clamp((v.speed - 0.02) * 7, 0, 1),
          -sign * 1.47,
          sign,
        )
      }
    }
  }
}
