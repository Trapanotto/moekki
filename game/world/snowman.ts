import { Group, IcosahedronGeometry, Mesh, Quaternion, SurfaceMaterial, TorusGeometry, Vector3, ConeGeometry, type Scene } from '../engine/index.ts'
import type { Grounds } from '../grounds.ts'
import { Man, heights, lifting, sizes, type Snowman } from '../snowman.ts'
import { Batch, type Palette } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

// Rolled snow: layers picked up one over the other, with torn edges.
function lump(seed: number) {
  const g = new IcosahedronGeometry(1, 5)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i),
      b = position.getY(i),
      c = position.getZ(i)
    const turn = Math.atan2(b, c),
      wrap = turn * 1.5 + 2.1 * a + seed
    const layer = wrap / 2.2 - Math.floor(wrap / 2.2)
    const r =
      0.985 +
      0.03 * Math.sin(a * 3.1 + b * 2.2 + seed) * Math.cos(c * 2.7 - a) +
      0.022 * layer * (1 - Math.abs(a)) +
      0.012 * Math.sin(9 * a - 7 * c + 8 * b + seed) +
      0.007 * Math.sin(21 * b + 17 * c - 13 * a)
    position.setXYZ(i, a * r, b * r, c * r)
    uv.setXY(i, 0.35 * a, 0.35 * (c + b))
  }
  g.computeVertexNormals()
  return g
}
const height = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y

export function snowman(scene: Scene, p: Palette, grounds: Grounds, knitted: SurfaceMaterial) {
  const wool = knitted.clone()
  wool.map = null
  wool.color.set('#8c2a22')
  const balls = sizes.map((_, i) => {
    const m = new Mesh(lump(i * 2.7), p.snow)
    m.castShadow = m.receiveShadow = true
    m.rotation.set(0.4 * i, 1.3 * i, 0.2)
    scene.add(m)
    return m
  })
  const face = new Batch(),
    dress = new Batch()
  // Everything looks along +z, measured from his foot.
  const [, belly, head] = heights,
    out = sizes[2]
  for (const s of [-1, 1]) face.oval(p.black, s * 0.072, head + 0.055, out - 0.021, 0.021, 0.024, 0.014, 8)
  for (let i = 0; i < 6; i++) {
    const a = (i / 5 - 0.5) * 1.5
    face.oval(p.black, 0.1 * Math.sin(a), head - 0.05 - 0.035 * Math.cos(a), out - 0.022 - 0.022 * Math.abs(a), 0.0125, 0.012, 0.01, 7)
  }
  const nose = new ConeGeometry(0.024, 0.2, 14)
  nose.rotateX(Math.PI / 2 + 0.07)
  face.add(nose, new SurfaceMaterial({ color: '#c85f1e', roughness: 0.7 }), 0, head + 0.008, out + 0.075)
  for (const [i, h] of [0.13, 0.01, -0.12].entries()) face.oval(p.black, 0.008 * (i - 1), belly + h, Math.sqrt(sizes[1] ** 2 - h * h) - 0.004, 0.021, 0.021, 0.014, 8)
  for (const s of [-1, 1]) {
    const tip: [number, number, number] = [s * 0.7, belly + 0.27 + 0.05 * s, 0.13]
    dress.stick(p.bark, [s * 0.25, belly + 0.08, 0.02], tip, 0.0145, 0.008, 7)
    for (const [dx, dy, dz] of [[0.05, 0.16, 0.03], [0.14, 0.09, 0.05], [0.15, -0.01, 0.04]]) dress.stick(p.bark, tip, [tip[0] + s * dx, tip[1] + dy, tip[2] + dz], 0.007, 0.003, 5)
  }
  // A cap pulled over one ear.
  const cap = new Batch()
  cap.turn(wool, 0, 0, 0, [[0.19, 0.0], [0.212, 0.012], [0.215, 0.05], [0.203, 0.066], [0.198, 0.07], [0.19, 0.115], [0.155, 0.168], [0.095, 0.205], [0.03, 0.22], [0, 0.222]], 40)
  const bobble = new IcosahedronGeometry(0.045, 3)
  cap.add(bobble, wool, 0, 0.25, 0)
  const hat = cap.finish(new Group())
  hat.position.set(0, head + 0.085, -0.02)
  hat.rotation.set(-0.12, 0, 0.13)
  const wrap = new TorusGeometry(0.178, 0.037, 14, 48)
  wrap.rotateX(Math.PI / 2 + 0.09)
  dress.add(wrap, wool, 0, head - 0.175, 0.004)
  // The loose end follows the curve of the belly.
  for (let i = 0; i < 22; i++) {
    const h = 0.258 - i * 0.0135,
      reach = Math.sqrt(sizes[1] ** 2 - h * h) + 0.012,
      lean = Math.asin(h / sizes[1])
    dress.box(wool, 0.085 + 0.0013 * i, belly + h, Math.sqrt(Math.max(0, reach * reach - 0.0095)), 0.092, 0.03, 0.02, -lean, 0.3, 0)
  }
  const looks = face.finish(new Group()),
    clothes = dress.finish(new Group())
  clothes.add(hat)
  const base = new Group()
  base.add(looks, clothes)
  scene.add(base)
  const roll = new Quaternion(),
    axis = new Vector3()
  let last: { x: number; z: number } | undefined
  return (man: Snowman) => {
    if (!grounds.solids.includes(man.box as (typeof grounds.solids)[0])) {
      // Another evening brings another snowman.
      const old = grounds.solids.findIndex((b) => (b as { man?: boolean }).man)
      if (old >= 0) grounds.solids.splice(old, 1)
      grounds.solids.push(Object.assign(man.box, { man: true }) as (typeof grounds.solids)[0])
    }
    const y = man.level ? height(man.x, man.z) : 0
    for (const [i, m] of balls.entries()) {
      const stands = i < man.level,
        loose = i === man.level && man.ball
      m.visible = stands || !!loose
      if (loose) {
        const { x, z, r } = loose
        if (last && man.rolling) {
          const dx = x - last.x,
            dz = z - last.z,
            d = Math.hypot(dx, dz)
          if (d > 1e-5 && d < 0.5) m.quaternion.premultiply(roll.setFromAxisAngle(axis.set(dz / d, 0, -dx / d), d / r))
        }
        last = { x, z }
        m.scale.setScalar(r)
        m.position.set(x, height(x, z) + r * 0.84, z)
      } else if (stands) {
        // Weight presses the lower ones flat.
        const flat = i === 2 ? 1 : 0.94
        m.scale.set(sizes[i] * (2 - flat), sizes[i] * flat, sizes[i] * (2 - flat))
        const u = i === man.level - 1 && man.lift ? 1 - man.lift / lifting : 1,
          e = u * u * (3 - 2 * u)
        const from = man.from
        const low = u < 1 ? height(from.x, from.z) + from.r * 0.84 : 0
        const sway = i === 1 ? 0.012 : i === 2 ? -0.01 : 0
        m.position.set(from.x + (man.x + sway - from.x) * e, low + (y + heights[i] - low) * Math.min(1, e * 1.25) + 0.1 * Math.sin(Math.PI * e), from.z + (man.z - from.z) * e)
        if (u >= 1) m.position.set(man.x + sway, y + heights[i], man.z)
      }
    }
    if (!man.ball) last = undefined
    base.visible = man.level >= Man.face
    base.position.set(man.x, y, man.z)
    base.rotation.y = man.yaw
    clothes.visible = man.level >= Man.done
  }
}
