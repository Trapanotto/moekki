import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  PlaneGeometry,
  type Texture,
  Euler,
  Geometry,
  mergeGeometries,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  SurfaceMaterial,
  Vector3,
  type Scene,
} from '../engine/index.ts'
import { snow } from '../grounds.ts'
import { boltAt, carried, lifting, notchHeight, stumpHeight, strokes, type Cut, type Lift, type Timber, type Trunk } from '../timber.ts'
import { cut as sawn } from './hearth.ts'
import { half, type Palette } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { paperBark } from './woods.ts'

const limit = 420
const up = new Vector3(0, 1, 0)

// A cut branch: a sagging fan of needles with shoots leaving the rib, laid
// out along +z. It uses the same painted sprays as the standing trees.
function bough() {
  const parts: Geometry[] = []
  const fan = (at: number, length: number, turn: number, roll: number) => {
    const g = new PlaneGeometry(1, 1, 6, 4),
      pos = g.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const u = pos.getX(k) + 0.5,
        v = pos.getY(k)
      const wide = length * v * (0.75 - 0.39 * u)
      pos.setXYZ(
        k,
        Math.sin(turn) * length * u + Math.cos(turn) * wide * Math.cos(roll),
        0.05 + 0.09 * Math.sin(u * Math.PI) * length - 0.3 * v * v * length + wide * Math.sin(roll),
        at + Math.cos(turn) * length * u - Math.sin(turn) * wide * Math.cos(roll),
      )
    }
    g.computeVertexNormals()
    const n = g.attributes.normal
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0.3 * n.getX(k), 0.94, 0.3 * n.getZ(k))
    parts.push(g)
  }
  fan(0, 1, 0, 0)
  for (let k = 0; k < 6; k++) fan(0.14 + 0.11 * k, 0.52 - 0.045 * k, (k % 2 ? -1 : 1) * (0.75 - 0.05 * k), (k % 2 ? -1 : 1) * 0.3)
  return mergeGeometries(parts)
}
// Stumps, fresh notches and split lengths of the trees that were cut.
export function lumber(scene: Scene, p: Palette, timber: Timber, needles: Texture) {
  // Cut birch keeps the white paper bark of the standing tree.
  const pale = new SurfaceMaterial({ map: paperBark(), color: '#b9bcc0', roughness: 0.83 })
  pale.outdoor = true
  const splinter = new SurfaceMaterial({ color: '#e2bd8b', roughness: 0.8 })
  splinter.outdoor = true
  const rod = new CylinderGeometry(0.93, 1, 1, 14, 1, true)
  const disc = new CircleGeometry(0.965, 18)
  disc.applyMatrix4(new Matrix4().makeRotationY(Math.PI)).rotateX(half).translate(0, 0.5, 0)
  const bark = new InstancedMesh(rod, p.bark, limit),
    birch = new InstancedMesh(rod, pale, limit),
    ends = new InstancedMesh(disc, sawn(), limit * 2),
    wounds = new InstancedMesh(new SphereGeometry(1, 20, 12), splinter, 64)
  const chips = new InstancedMesh(new BoxGeometry(0.058, 0.008, 0.029), splinter, 1200)
  const needle = new SurfaceMaterial({ map: needles, roughness: 0.95, side: DoubleSide, alphaTest: 0.43 })
  needle.outdoor = true
  const boughs = new InstancedMesh(bough(), needle, 260)
  const all = [bark, birch, ends, wounds, chips, boughs]
  for (const mesh of all) {
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    scene.add(mesh)
  }
  const m = new Matrix4(),
    size = new Vector3(),
    q = new Quaternion(),
    turn = new Quaternion(),
    axis = new Vector3(),
    dir = new Vector3(),
    aim = new Vector3(),
    across = new Vector3()
  function place(mesh: InstancedMesh, x: number, y: number, z: number, w: number, h: number, flip = 1) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    m.rotation(q)
      .scale(size.set(w, h * flip, w * flip))
      .setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count++, m)
  }
  function stage(c: Cut) {
    const { trunk: t, yaw } = c
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const shell = t.wood === 'birch' ? birch : bark
    const ground = snow(t.x, t.z)
    // Every stroke throws a few chips onto the snow around the foot.
    const thrown = c.stage === 'notch' ? c.hits * 5 : 34
    for (let i = 0; i < thrown && chips.count < 1200; i++) {
      const spread = Math.sin(i * 78.23 + t.x * 9.1) * 43758.5,
        k = spread - Math.floor(spread)
      const a = i * 2.4 + t.z,
        d = t.r + 0.1 + 0.95 * k * k
      const cx = t.x + Math.sin(a) * d,
        cz = t.z + Math.cos(a) * d
      turn.setFromAxisAngle(axis.set(Math.sin(i), 0.4, Math.cos(i)).normalize(), i * 1.7)
      m.rotation(turn).scale(size.set(0.5 + k, 1, 0.6 + 0.7 * k)).setPosition(cx, settledSnow(cx, cz, 9, 0.5).y + 0.02 + 0.015 * k, cz)
      chips.setMatrixAt(chips.count++, m)
    }
    if (c.stage === 'notch') {
      // The bite opens on the side of the woodcutter.
      const deep = c.hits / strokes(t)
      q.setFromAxisAngle(axis.set(0, 1, 0), yaw)
      if (wounds.count < 64) {
        m.rotation(q)
          .scale(size.set(t.r * (0.62 + 0.18 * deep), 0.018 + 0.05 * deep, t.r * 0.45))
          .setPosition(t.x + sin * t.r * 0.49, ground + notchHeight, t.z + cos * t.r * 0.49)
        wounds.setMatrixAt(wounds.count++, m)
      }
      return
    }
    // The stump tilts slightly where the hinge tore out.
    turn.setFromAxisAngle(axis.set(0, 1, 0), yaw)
    q.product(turn, new Quaternion().setFromAxisAngle(axis.set(1, 0, 0), -0.03))
    place(shell, t.x, ground + stumpHeight / 2 - 0.12, t.z, t.r * 1.12, stumpHeight + 0.24)
    place(ends, t.x, ground + stumpHeight / 2 - 0.12, t.z, t.r * 1.08, stumpHeight + 0.245)
    if (c.stage === 'down') {
      // The pale cut at the lower end of the lying stem.
      const slide = 1.12 * t.r + 0.14
      q.setFromAxisAngle(axis.set(-cos, 0, sin), c.angle)
      place(ends, t.x - sin * slide, ground + stumpHeight - 0.32, t.z - cos * slide, t.r * 1.02, 0.03, -1)
    }
    if (t.wood !== 'birch' && c.stage !== 'fall') {
      // The boughs that came off the stem lie where the crown was.
      const lying = c.stage === 'down' ? 0 : 13
      for (let i = 0; i < lying && boughs.count < 260; i++) {
        const k = Math.sin(i * 12.9 + t.x * 7.1 + t.z) * 43.7,
          odd = k - Math.floor(k)
        const d = t.h * (0.24 + 0.05 * i),
          side = (i % 2 ? 1 : -1) * (0.42 + 0.7 * odd)
        const bx = t.x - sin * d + cos * side,
          bz = t.z - cos * d - sin * side
        q.fromEuler(new Euler(0.1 * (odd - 0.5), yaw + Math.PI + (i % 2 ? -1 : 1) * (0.5 + 1.1 * odd), 0.3 * (odd - 0.5)))
        m.rotation(q)
          .scale(size.set(0.85 + 0.5 * odd, 1, 0.75 + 0.6 * odd))
          .setPosition(bx, settledSnow(bx, bz, 9, 0.5).y + 0.045, bz)
        boughs.setMatrixAt(boughs.count++, m)
      }
    }
    if (c.stage !== 'bolts') return
    for (const i of c.lying) length(t, yaw, i)
  }
  // One sawn length, in the snow or on its way to the snowmobile.
  function length(t: Trunk, yaw: number, i: number, lift?: Lift) {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const shell = t.wood === 'birch' ? birch : bark
    {
      const d = boltAt(i)
      let r = Math.max(0.075, t.r * (1 - 0.11 * i))
      const wiggle = 0.11 * Math.sin(i * 2.7 + t.x)
      const a = [d - 0.48, d + 0.48].map((k) => {
        const x = t.x - sin * k + cos * wiggle * (k - d),
          z = t.z - cos * k - sin * wiggle * (k - d)
        return new Vector3(x, snow(x, z) + r * 0.55, z)
      })
      dir.copy(a[1]).sub(a[0])
      let length = dir.length()
      const mid = a[0].lerp(a[1], 0.5)
      dir.multiplyScalar(1 / length)
      if (lift) {
        // Picked up into both arms, then swung over onto the load.
        const { up: rise, over } = lifting(lift.age)
        const right = across.set(1, 0, 0)
        if (timber.eyes) {
          timber.eyes.localToWorld(aim.set(...carried))
          timber.eyes.localToWorld(right.set(1, 0, 0)).sub(timber.eyes.position)
        } else aim.copy(mid)
        if (dir.dot(right) < 0) right.multiplyScalar(-1)
        mid.lerp(aim, rise)
        dir.lerp(right, rise).normalize()
        const [x, y, z] = lift.goal
        const span = Math.hypot(x - mid.x, z - mid.z)
        mid.lerp(aim.set(x, y, z), over)
        mid.y += (0.25 + 0.1 * span) * Math.sin(Math.PI * over)
        r += (0.105 - r) * rise
        length += (0.56 - length) * rise
      }
      q.setFromUnitVectors(up, dir)
      place(shell, mid.x, mid.y, mid.z, r, length)
      place(ends, mid.x, mid.y, mid.z, r, length + 0.004)
      place(ends, mid.x, mid.y, mid.z, r * 1.05, length + 0.004, -1)
    }
  }
  const lean = new Matrix4(),
    offset = new Matrix4(),
    placed = new Matrix4()
  // Pivot on the hinge above the snow. The butt slides off the stump while
  // the crown sinks, and its branches keep the stem clear of the ground.
  function tilt(c: Cut, tremble: number) {
    const { trunk: t, yaw } = c
    const angle = c.angle + tremble
    const hinge = snow(t.x, t.z) + stumpHeight
    const down = Math.min(1, Math.max(0, Math.sin(Math.min(angle, half))))
    q.setFromAxisAngle(axis.set(-Math.cos(yaw), 0, Math.sin(yaw)), angle)
    // The butt kicks back over the edge of the stump and settles in front.
    const slide = (1.12 * t.r + 0.14) * down ** 3
    lean.rotation(q).setPosition(t.x - Math.sin(yaw) * slide, hinge - (0.12 + 0.2 * down ** 3) * down, t.z - Math.cos(yaw) * slide)
    offset.makeTranslation(0, (t.y - hinge) * (1 - down), 0)
    t.pose(placed.multiply(lean, offset))
  }
  const logs = [bark, birch, ends]
  let resting = [0, 0, 0],
    flying = false
  let key = '',
    active = new Set<Cut>()
  return {
    // Returns true while a tree in the yard's shadow map is moving.
    update(time: number) {
      const now = timber.cuts.map((c) => c.stage[0] + c.hits + c.lying.join('')).join()
      const changed = now !== key
      let shadow = false
      const next = new Set<Cut>()
      for (const c of timber.cuts) {
        const posed = c.stage === 'fall' || c.stage === 'down' || c.stage === 'notch'
        const lively = c.stage === 'fall' || (posed && c.shake > 0)
        if (posed && (lively || changed || active.has(c))) {
          tilt(c, c.shake * c.shake * 0.0075 * Math.sin(time * 41))
          if (Math.hypot(c.trunk.x, c.trunk.z) < 38) shadow = true
        } else if (!posed && changed) {
          c.trunk.pose(null)
          shadow = true
        }
        if (lively) next.add(c)
      }
      active = next
      if (changed) {
        key = now
        for (const mesh of all) mesh.count = 0
        for (const c of timber.cuts) stage(c)
        for (const mesh of all) mesh.instanceMatrix.needsUpdate = true
        resting = logs.map((mesh) => mesh.count)
      }
      // Only the round in the air is placed anew in every frame.
      if (timber.lifts.length || flying) {
        logs.forEach((mesh, i) => (mesh.count = resting[i]))
        for (const l of timber.lifts) length(l.trunk, l.yaw, l.piece, l)
        for (const mesh of logs) mesh.instanceMatrix.needsUpdate = true
        flying = timber.lifts.length > 0
      }
      return shadow
    },
    reset() {
      for (const t of timber.reset()) {
        placed.makeTranslation(t.x, t.y, t.z)
        t.pose(placed)
      }
      key = '-'
    },
  }
}
