import { CylinderGeometry, SurfaceMaterial, PlaneGeometry, TorusGeometry } from '../engine/index.ts'
import { Batch, half, painted, plain, sequence, tau, type Palette } from './kit.ts'

// Form one continuous drift around the edge instead of stacking snowballs.
export function drift(
  b: Batch,
  p: Palette,
  x: number,
  y: number,
  z: number,
  length: number,
  r: number,
  height: number,
  yaw = 0,
  roll = 0,
  seed = 1,
) {
  const n = Math.ceil(length * 19)
  const g = new CylinderGeometry(1, 1, length, 14, n)
  g.rotateZ(-half)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i),
      u = a + seed * 31
    const edge = Math.min(1, (length * 0.5 - Math.abs(a)) / Math.min(length * 0.4, Math.max(r * 1.4, 0.42)))
    const fade = Math.sqrt(Math.max(0, edge * (2 - edge)))
    const mound = 0.896 + 0.12 * Math.sin(2.7 * u) + 0.09 * Math.sin(5.9 * u + 1.3 * Math.sin(1.7 * u)) + 0.03 * Math.cos(12.1 * u)
    const depth = 1 + 0.16 * Math.cos(3.4 * u) + 0.09 * Math.sin(7.7 * u + Math.cos(2.3 * u)) + 0.05 * Math.sin(23 * u + 2 * Math.sin(5.1 * u))
    // Wind and boots flatten the crest.
    const round = position.getY(i),
      h = Math.min(round, 0.6) + 0.25 * Math.max(0, round - 0.6)
    position.setXYZ(
      i,
      a,
      height * fade * (mound * h + 0.134 * Math.sin(7 * u) * h * h),
      r * depth * position.getZ(i) * fade,
    )
    uv.setXY(i, a * 0.56, Math.atan2(position.getZ(i), h * height / r) * r * 0.56)
  }
  g.computeVertexNormals()
  b.add(g, p.snow, x, y, z, 0, yaw, roll)
}
export function entry(door: Batch, b: Batch, p: Palette, sauna: boolean, f: number, h: number, ridge = 0) {
  // Frame, wrought straps and fasteners follow the rotating door.
  for (const y of [0.227, 1.88]) {
    door.board(p.graphite, 0.234, y, 0.101, 0.468, 0.049, 0.021, 0.01)
    door.pole(p.graphite, 0.013, y, 0.101, 0.027, 0.147)
    for (const x of [0.073, 0.147, 0.405]) door.oval(p.nickel, x, y, 0.117, 0.012, 0.012, 0.008, 8)
  }
  for (const y of [0.951, 1.14]) door.oval(p.nickel, 1.01, y, 0.109, 0.009, 0.009, 0.004, 8)
  door.pole(p.graphite, 1.01, 1.001, 0.109, 0.015, 0.005, half)
  door.box(p.graphite, 1.01, 0.981, 0.109, 0.014, 0.021, 0.005)
  door.board(p.smoked, 0.582, 0.066, 0.073, 1.147, 0.083, 0.029)
  // Hinged ventilation louvers on the gable.
  const size = sauna ? 0.18 : 0.237
  const cy = h + (sauna ? 0.342 : 0.92)
  b.pole(p.black, ridge, cy, f + 0.111, size, 0.035, half, 0, size, 48)
  for (let i = -4; i <= 4; i++) {
    const w = Math.sqrt(1 - (i / 5) ** 2) * size * 1.97
    b.board(p.rail, ridge, cy + (i * size) / 5, f + 0.133, w, 0.018, 0.041, 0.005, 0, 0.32)
  }
  b.add(new TorusGeometry(size, 0.027, 8, 48), p.smoked, ridge, cy, f + 0.147)
  if (sauna) {
    const label = painted(512, 174, (c) => {
      c.font = 'bold 94px Georgia'
      c.fillStyle = '#dcc49e'
      c.textAlign = 'center'
      c.fillText('S A U N A', 256, 121)
    })
    b.board(p.smoked, -0.989, 1.563, f + 0.148, 0.507, 0.173, 0.058, 0.009)
    b.add(
      new PlaneGeometry(0.479, 0.155),
      new SurfaceMaterial({ map: label, alphaTest: 0.39 }),
      -0.989,
      1.563,
      f + 0.18,
    )
    for (const s of [-1, 1]) b.oval(p.brass, -0.989 + s * 0.227, 1.563, f + 0.181, 0.007, 0.007, 0.004)
    return
  }
  const green = ['#345237', '#293d2e', '#5c7245', '#506141'].map(plain)
  const red = plain('#9d2620')
  red.roughness = 0.28
  const rand = sequence(9485)
  const center = 1.459
  door.add(new TorusGeometry(0.203, 0.043, 8, 48), green[1], 0.586, center, 0.125)
  door.board(p.fabric, 0.586, 1.879, 0.123, 0.053, 0.477, 0.012)
  for (let i = 0; i < 92; i++) {
    const a = (tau * i) / 92
    const r = 0.203 + (rand() - 0.5) * 0.078
    const x = 0.586 + r * Math.cos(a),
      y = center + r * Math.sin(a),
      z = 0.121 + rand() * 0.045
    for (let j = 0; j < 14; j++) {
      const phi = a + half + rand() * 1.74 - 0.87
      const k = 0.053 + rand() * 0.059
      const dx = x + k * Math.cos(phi),
        dy = y + k * Math.sin(phi)
      door.stick(green[(i + j) % 4], [x, y, z], [dx, dy, z + 0.089 * rand()], 0.005, 0.0007, 3)
    }
    if (i % 11 === 0)
      for (let j = 0; j < 5; j++) {
        door.oval(red, x + rand() * 0.049, y + rand() * 0.051, 0.213 + rand() * 0.01, 0.013, 0.014, 0.012, 7)
      }
  }
  for (const s of [-1, 1]) {
    door.board(p.fabric, 0.586 + s * 0.047, 1.512, 0.229, 0.047, 0.266, 0.009, 0.002, 0, 0.043, s * 0.32)
    door.add(
      new TorusGeometry(0.043, 0.011, 6, 24).scale(1.26, 0.75, 1),
      p.fabric,
      0.586 + s * 0.06,
      1.66,
      0.245,
    )
  }
  door.oval(p.fabric, 0.586, 1.66, 0.248, 0.034, 0.031, 0.019)
  b.board(p.linenDark, 0, 0.014, f + 0.518, 1.209, 0.026, 0.591, 0.008)
  for (let i = 0; i < 24; i++) b.box(p.moss, 0, 0.031, f + 0.247 + i * 0.023, 1.15, 0.014, 0.012)
}
