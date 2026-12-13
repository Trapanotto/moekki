import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  SphereGeometry,
  SurfaceMaterial,
  TorusGeometry,
  type Vector3,
} from '../engine/index.ts'
import { Batch, half, plain, sequence, tau, type Palette } from './kit.ts'

// Personal drinking water stays separate from the sauna pail. The neck,
// crank and wooden handle are pivots shared with the hand solver.
export function coffeeKit(rig: Group, p: Palette) {
  const b = new Batch()
  const green = new SurfaceMaterial({ color: '#315855', roughness: 0.32, metalness: 0.19 })
  const coffee = plain('#412417')
  const dark = plain('#1c100c')
  const rand = sequence(836)
  const band = (y: number, r: number, d: number) =>
    b.add(new TorusGeometry(r, d, 7, 40), p.nickel, 0, y, 0, half)
  b.turn(green, 0, 0, 0, [
    [0, -0.116],
    [0.035, -0.116],
    [0.04, -0.109],
    [0.04, 0.074],
    [0.039, 0.083],
    [0.036, 0.09],
    [0.023, 0.097],
    [0.018, 0.103],
    [0.018, 0.112],
    [0.016, 0.112],
  ])
  b.pole(p.nickel, 0, -0.109, 0, 0.04, 0.014, 0, 0, 0.0408, 40)
  b.pole(p.nickel, 0, 0.111, 0, 0.019, 0.022, 0, 0, 0.021, 32)
  for (const y of [0.106, 0.11, 0.114]) band(y, 0.02, 0.0014)
  b.pole(p.graphite, 0, 0.121, 0, 0.0216, 0.009, 0, 0, 0.0216, 40)
  b.stick(p.nickel, [0, 0.12, 0], [0.031, 0.13, 0], 0.011, 0.007, 20)
  b.stick(p.black, [0.031, 0.13, 0], [0.0315, 0.1302, 0], 0.0055, 0.0055, 20)
  band(0.077, 0.0395, 0.0014)
  // Inlaid pine emblem on both sides of the enamel.
  for (const sign of [1, -1]) {
    b.stick(p.enamel, [0, 0.028, 0.04 * sign], [0, 0.062, 0.04 * sign], 0.00075)
    for (let i = 0; i < 4; i++) {
      const y = 0.044 + i * 0.005
      const w = 0.011 - i * 0.0017
      for (const x of [-w, w]) b.stick(p.enamel, [0, y, 0.04 * sign], [x, y - 0.01, 0.039 * sign], 0.00087)
    }
  }
  const flask = b.finish(rig, false)
  const spout = new Group()
  spout.position.set(0.031, 0.13, 0)
  flask.add(spout)

  b.turn(p.dark, 0, 0, 0, [
    [0, -0.075],
    [0.03, -0.075],
    [0.035, -0.07],
    [0.035, -0.033],
    [0.033, -0.026],
    [0.033, 0.047],
    [0.035, 0.055],
    [0.035, 0.071],
    [0.032, 0.075],
  ])
  for (const y of [-0.068, -0.03, 0.058]) {
    b.pole(p.brass, 0, y, 0, 0.0355, 0.007, 0, 0, 0.0355, 40)
    band(y, 0.0355, 0.0006)
  }
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    b.pole(p.rail, Math.sin(a) * 0.033, 0.011, Math.cos(a) * 0.033, 0.0013, 0.064, 0, 0, 0.0013, 6)
  }
  b.pole(p.nickel, 0, 0.074, 0, 0.0355, 0.006, 0, 0, 0.033, 40)
  b.pole(p.graphite, 0, 0.089, 0, 0.006, 0.028)
  b.pole(p.brass, 0, 0.082, 0, 0.012, 0.008, 0, 0, 0.009, 28)
  const grinder = b.finish(rig, false)
  b.board(p.nickel, 0.042, 0, 0, 0.092, 0.005, 0.012, 0.002)
  b.pole(p.brass, 0, 0, 0, 0.008, 0.012)
  b.pole(p.brass, 0.084, 0.01, 0, 0.0038, 0.025)
  const crank = b.finish(grinder, false)
  crank.position.y = 0.105
  b.oval(p.dark, 0, 0, 0, 0.0125, 0.017, 0.0125, 16)
  b.pole(p.brass, 0, 0.017, 0, 0.003, 0.002)
  const knob = b.finish(crank, false)
  knob.position.set(0.084, 0.022, 0)
  b.turn(p.brass, 0, 0, 0, [
    [0, -0.023],
    [0.03, -0.023],
    [0.032, -0.02],
    [0.032, 0.022],
    [0.03, 0.022],
    [0.03, -0.019],
    [0, -0.019],
  ])
  band(0.022, 0.031, 0.0012)
  const grounds = b.finish(rig, false)
  b.pole(coffee, 0, 0, 0, 0.0298, 0.032, 0, 0, 0.0298, 32)
  for (let i = 0; i < 115; i++) {
    const a = i * 2.39996
    const r = 0.028 * Math.sqrt(rand())
    b.oval(
      i % 3 ? dark : coffee,
      r * Math.sin(a),
      0.018 - r * 0.09,
      r * Math.cos(a),
      0.0017,
      0.0019,
      0.0016,
      5,
    )
  }
  const bed = b.finish(grounds, false)
  const water = new Mesh(
    new CylinderGeometry(1, 1, 1, 8, 17, true),
    new SurfaceMaterial({
      color: '#b6d1dd',
      metalness: 0.47,
      roughness: 0.12,
      transparent: true,
      opacity: 0.66,
    }),
  )
  const grains = new InstancedMesh(new SphereGeometry(0.00185, 5, 4), coffee, 96)
  const matrix = new Matrix4()
  rig.add(water, grains)
  flask.visible = grinder.visible = grounds.visible = grains.visible = water.visible = false
  water.frustumCulled = grains.frustumCulled = false
  function stream(from: Vector3, to: Vector3, amount: number, powder: boolean, t: number) {
    water.visible = !powder && amount > 0.002
    grains.visible = powder && amount > 0.002
    bed.position.y = -0.033 * amount
    if (grains.visible) {
      for (let i = 0; i < grains.count; i++) {
        const f = (t * 5.5 + i * 0.618034) % 1
        const r = (0.003 + 0.011 * f) * Math.sin(i * 71) * amount
        grains.setMatrixAt(
          i,
          matrix
            .makeScale(amount, amount, amount)
            .setPosition(
              from.x + (to.x - from.x) * f + r * Math.cos(i * 2.4),
              from.y + (to.y - from.y) * f * f,
              from.z + (to.z - from.z) * f + r * Math.sin(i * 2.4),
            ),
        )
      }
      grains.instanceMatrix.needsUpdate = true
    }
    if (!water.visible) return
    const pos = water.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const f = Math.floor(i / 9) / 17
      const a = ((i % 9) * tau) / 8
      const r = 0.0055 * amount * (1 - 0.35 * f + 0.11 * Math.sin(t * 44 - f * 24))
      pos.setXYZ(
        i,
        from.x + (to.x - from.x) * f + r * Math.sin(a),
        from.y + (to.y - from.y) * f * f,
        from.z + (to.z - from.z) * f + r * Math.cos(a),
      )
    }
    pos.needsUpdate = true
    water.geometry.computeVertexNormals()
  }
  return { flask, grinder, crank, knob, grounds, spout, stream, water, grains }
}
