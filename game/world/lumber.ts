import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  SurfaceMaterial,
  Vector3,
  type Scene,
} from '../engine/index.ts'
import { snow } from '../grounds.ts'
import { boltAt, stumpHeight, strokes, type Cut, type Timber } from '../timber.ts'
import { cut as sawn } from './hearth.ts'
import { half, type Palette } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { paperBark } from './woods.ts'

const limit = 420
const up = new Vector3(0, 1, 0)

// Stumps, fresh notches and split lengths of the trees that were cut.
export function lumber(scene: Scene, p: Palette, timber: Timber) {
  // Cut birch keeps the white paper bark of the standing tree.
  const pale = new SurfaceMaterial({ map: paperBark(), color: '#b9bcc0', roughness: 0.83 })
  pale.outdoor = true
  const fresh = p.light.clone()
  fresh.color.set('#f0c890')
  const rod = new CylinderGeometry(0.93, 1, 1, 14, 1, true)
  const disc = new CircleGeometry(0.965, 18)
  disc.applyMatrix4(new Matrix4().makeRotationY(Math.PI)).rotateX(half).translate(0, 0.5, 0)
  const bark = new InstancedMesh(rod, p.bark, limit),
    birch = new InstancedMesh(rod, pale, limit),
    ends = new InstancedMesh(disc, sawn(), limit * 2),
    wounds = new InstancedMesh(new SphereGeometry(1, 12, 8), fresh, 64)
  const splinter = new SurfaceMaterial({ color: '#e2bd8b', roughness: 0.8 })
  splinter.outdoor = true
  const chips = new InstancedMesh(new BoxGeometry(0.058, 0.008, 0.029), splinter, 1200)
  const all = [bark, birch, ends, wounds, chips]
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
    dir = new Vector3()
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
      q.identity()
      if (wounds.count < 64) {
        m.rotation(q)
          .scale(size.set(t.r * 0.92, 0.035 + 0.11 * deep, t.r * 0.92))
          .setPosition(t.x + sin * t.r * (0.4 - 0.22 * deep), ground + 0.56, t.z + cos * t.r * (0.4 - 0.22 * deep))
        wounds.setMatrixAt(wounds.count++, m)
      }
      return
    }
    // The stump tilts slightly where the hinge tore out.
    turn.setFromAxisAngle(axis.set(0, 1, 0), yaw)
    q.product(turn, new Quaternion().setFromAxisAngle(axis.set(1, 0, 0), -0.03))
    place(shell, t.x, ground + stumpHeight / 2 - 0.12, t.z, t.r * 1.12, stumpHeight + 0.24)
    place(ends, t.x, ground + stumpHeight / 2 - 0.12, t.z, t.r * 1.08, stumpHeight + 0.245)
    if (c.stage !== 'bolts') return
    for (let i = 0; i < c.bolts; i++) {
      const d = boltAt(i),
        r = Math.max(0.075, t.r * (1 - 0.11 * i))
      const wiggle = 0.11 * Math.sin(i * 2.7 + t.x)
      const a = [d - 0.48, d + 0.48].map((k) => {
        const x = t.x - sin * k + cos * wiggle * (k - d),
          z = t.z - cos * k - sin * wiggle * (k - d)
        return new Vector3(x, snow(x, z) + r * 0.55, z)
      })
      dir.copy(a[1]).sub(a[0])
      const length = dir.length()
      q.setFromUnitVectors(up, dir.multiplyScalar(1 / length))
      const mid = a[0].lerp(a[1], 0.5)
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
    lean.rotation(q).setPosition(t.x, hinge - 0.12 * down, t.z)
    offset.makeTranslation(0, (t.y - hinge) * (1 - down), 0)
    t.pose(placed.multiply(lean, offset))
  }
  let key = '',
    active = new Set<Cut>()
  return {
    // Returns true while a tree in the yard's shadow map is moving.
    update(time: number) {
      const now = timber.cuts.map((c) => c.stage[0] + c.hits + c.bolts).join()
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
