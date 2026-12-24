import {
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  SurfaceMaterial,
  PlaneGeometry,
  TorusGeometry,
} from '../engine/index.ts'
import { Batch, glow, half, light, sequence, tau, type Palette, plain, luminous } from './kit.ts'
import { drape, folded } from './textiles.ts'
import { downlight } from './lighting.ts'
import { mineral } from './mineral.ts'
import { billet } from './hearth.ts'
import { firewood } from './carry.ts'
import { durations, envelope, grasp, smooth, type Gesture } from '../gesture.ts'
import type { Evening } from '../evening.ts'

function vihta(b: Batch, p: Palette, x: number, y: number, z: number) {
  const rand = sequence(13329)
  const leaves = ['#71804c', '#9c9142', '#666f3d', '#4b5e35', '#596639'].map((c) => {
    const m = plain(c)
    m.side = DoubleSide
    return m
  })
  b.add(new TorusGeometry(0.063, 0.006, 6, 18), p.pine, x, y + 0.08, z)
  for (let i = 0; i < 34; i++) {
    const phi = i * 2.399
    const d = Math.sqrt(i / 34)
    const a = x + 0.18 * d * Math.sin(phi),
      c = z + 0.092 * d * Math.cos(phi) + 0.064
    const h = y - 0.43 - rand() * 0.16 + d * 0.075
    const root: [number, number, number] = [x + rand() * 0.04 - 0.02, y + 0.035, z + rand() * 0.035]
    b.stick(p.end, root, [x, y - 0.127, z + 0.017], 0.005, 0.004, 5)
    b.stick(p.end, [x, y - 0.125, z + 0.017], [a, h, c], 0.004, 0.002, 4)
    for (let j = 0; j < 12; j++) {
      const k = j / 14 + 0.21
      const panel = new PlaneGeometry(1, 1, 2, 5)
      const pos = panel.attributes.position
      const size = 0.034 + 0.038 * rand()
      for (let l = 0; l < pos.count; l++) {
        const v = pos.getY(l) + 0.5,
          u = pos.getX(l)
        const shape = Math.sin(v * Math.PI) ** 0.77 * (0.5 + 0.4 * v)
        pos.setXYZ(l, u * size * shape, (v - 1) * size * 1.5, (v * v + Math.abs(u)) * 0.017)
      }
      panel.computeVertexNormals()
      b.add(
        panel,
        leaves[(j + i) % 5],
        x + (a - x) * k,
        y - 0.126 + (h - y + 0.126) * k,
        z + 0.014 + (c - z - 0.014) * k,
        rand() * 0.91 - 0.1,
        phi + j * 2.7,
        rand() * 2 - 1,
      )
    }
  }
  for (let j = 0; j < 6; j++) b.pole(p.ash, x, y - 0.016 - j * 0.018, z + 0.014, 0.0205, 0.01, 0, 0, 0.02)
}

function candles(b: Batch, p: Palette, root: Group, x: number, y: number, z: number) {
  const wax = plain('#ecd7ac')
  for (const [dx, dz, h] of [
    [0, 0, 0.153],
    [0.075, -0.12, 0.21],
    [-0.081, -0.126, 0.095],
  ]) {
    b.pole(p.graphite, x + dx, y + 0.007, z + dz, 0.063, 0.014, 0, 0, 0.063, 36)
    b.pole(wax, x + dx, y + h / 2 + 0.012, z + dz, 0.052, h, 0, 0, 0.052, 36)
    b.add(new TorusGeometry(0.046, 0.005, 6, 32), wax, x + dx, y + h + 0.012, z + dz, half)
    b.pole(p.black, x + dx, y + h + 0.023, z + dz, 0.002, 0.025)
    b.oval(p.filament, x + dx, y + h + 0.047, z + dz, 0.009, 0.025, 0.01)
    glow(root, x + dx, y + h + 0.05, z + dz, 0.25, 0.57)
  }
  light(root, x - 0.03, y + 0.252, z, 0.24, 1.28, 0xff9a3e)
}

export function saunaFurniture(root: Group, p: Palette) {
  const b = new Batch()
  // Narrow aspen slats, shadow gaps and a two-step bench.
  for (const end of [-1.41, -0.35, 0.68, 1.23]) {
    b.board(p.smoked, 1.415, 0.67, end, 1.013, 0.104, 0.058)
    b.board(p.smoked, 0.99, 0.32, end, 0.074, 0.64, 0.073)
    b.board(p.smoked, 1.827, 0.32, end, 0.074, 0.64, 0.073)
    b.board(p.ash, 0.716, 0.278, end, 0.42, 0.073, 0.057)
    b.board(p.ash, 0.581, 0.15, end, 0.06, 0.3, 0.06)
  }
  for (let i = 0; i < 11; i++)
    b.board(i % 3 ? p.aspen : p.ash, 0.945 + 0.097 * i, 0.759, -0.1, 0.089, 0.057, 2.84, 0.008)
  for (let i = 0; i < 4; i++) b.board(p.ash, 0.566 + 0.097 * i, 0.344, -0.1, 0.088, 0.054, 2.84, 0.007)
  for (let i = 0; i < 3; i++) {
    b.board(p.ash, 0.924, 0.68 - i * 0.076, -0.1, 0.058, 0.067, 2.84, 0.006)
    b.board(p.ash, 0.548, 0.27 - i * 0.069, -0.1, 0.044, 0.062, 2.84, 0.005)
    b.board(p.smoked, 2.052, 1.166, -1.42 + i * 1.3, 0.052, 0.503, 0.059)
  }
  for (let i = 0; i < 5; i++)
    b.board(
      i % 2 ? p.aspen : p.ash,
      1.946 + i * 0.013,
      0.977 + i * 0.099,
      -0.1,
      0.038,
      0.084,
      2.84,
      0.009,
      0,
      0,
      -0.13,
    )
  for (let i = 0; i < 5; i++)
    for (const z of [-1.42, -0.12, 1.18])
      b.pole(p.smoked, 1.927 + 0.013 * i, 0.977 + 0.099 * i, z, 0.007, 0.004, 0, half, 0.007, 7)
  const strip = luminous(2.6, 0.971, 0.181)
  for (const y of [0.961, 1.381]) b.box(strip, 2.039, y, -0.1, 0.009, 0.009, 2.63)
  // Curved detachable headrest.
  for (let i = 0; i < 11; i++) {
    const u = i / 10
    b.board(
      p.aspen,
      1.371,
      0.875 + 0.048 * Math.cos(u * tau) + 0.037 * u,
      -1.375 + u * 0.489,
      0.59,
      0.042,
      0.039,
      0.009,
      0,
      0.49 * Math.sin(u * tau),
    )
  }
  for (const xx of [1.12, 1.628]) {
    for (let i = 0; i < 11; i++) {
      const h = 0.071 + 0.047 * Math.cos((i * tau) / 10) + (0.036 * i) / 10
      b.board(p.ash, xx, 0.786 + h / 2, -1.376 + i * 0.049, 0.036, h, 0.049, 0.002)
    }
  }
  drape(p, b, 0.886, 0.803, 0.577, 0.52, 0.86, 1.275, p.linen, p.moss, 0.042)
  for (let i = 0; i < 3; i++) folded(p, root, 1.396, 0.81 + i * 0.079, 0.58, i)
  // An oval bath brush, linen hand strap and a slatted soap dish.
  for (let row = -2; row <= 2; row++) {
    const span = 4 - Math.abs(row)
    for (let col = -span; col <= span; col++)
      b.pole(p.ash, 1.396 + col * 0.021, 1.059, 0.58 + row * 0.021, 0.0095, 0.043, 0, 0, 0.008, 5)
  }
  b.oval(p.aspen, 1.396, 1.088, 0.58, 0.116, 0.021, 0.065, 14)
  const strap = new PlaneGeometry(0.052, 1, 1, 13)
  const { position, uv } = strap.attributes
  for (let i = 0; i < position.count; i++) {
    const a = uv.getY(i) * Math.PI
    position.setXYZ(i, position.getX(i), 0.071 * Math.sin(a), 0.06 * Math.cos(a))
  }
  strap.computeVertexNormals()
  b.add(strap, p.moss, 1.393, 1.088, 0.58)
  for (const x of [1.09, 1.2]) b.board(p.smoked, x, 0.795, 1.137, 0.014, 0.015, 0.149)
  for (let i = 0; i < 4; i++) b.board(p.ash, 1.145, 0.81, 1.077 + i * 0.04, 0.18, 0.016, 0.032)
  b.board(p.white, 1.15, 0.837, 1.137, 0.117, 0.039, 0.079, 0.014, 0.17)
  candles(b, p, root, 1.635, 0.792, 1.154)
  b.pole(p.brass, 1.912, 1.929, -1.58, 0.017, 0.17, half)
  const twigs = new Batch()
  vihta(twigs, p, 0, 0.05, 0)
  const whisk = twigs.finish(root, false)
  whisk.position.set(1.912, 1.749, -1.518)
  // Soapstone surround, timber bucket stand, steam vents and slate floor.
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 2; i++) {
      b.board(p.slate, -1.686 + i * 0.693, 0.187 + j * 0.369, -1.647, 0.688, 0.366, 0.064, 0.004)
    }
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 6; j++)
      b.board(p.slate, -1.923 + i * 0.55, -0.024, -1.489 + 0.596 * j, 0.544, 0.052, 0.591, 0.004)
  for (let i = 0; i < 5; i++) b.board(p.ash, -0.583 + i * 0.125, 0.957, -1.202, 0.119, 0.059, 0.598)
  for (const dx of [-0.228, 0.228])
    for (const dz of [-0.211, 0.211]) {
      b.board(p.smoked, -0.331 + dx, 0.465, -1.204 + dz, 0.059, 0.93, 0.061)
    }
  b.board(p.smoked, -0.333, 0.246, -1.202, 0.546, 0.055, 0.52)
  for (const dz of [-0.215, 0.215]) b.board(p.ash, -0.333, 0.897, -1.202 + dz, 0.602, 0.079, 0.064)
  // Open bucket, curved steel bands, stave joints and bail.
  for (let j = 0; j < 21; j++) {
    const a = (j * tau) / 21
    b.board(
      j % 3 ? p.ash : p.aspen,
      -0.33 + 0.201 * Math.sin(a),
      1.147,
      -1.21 + 0.201 * Math.cos(a),
      0.059,
      0.318,
      0.025,
      0.003,
      a,
    )
  }
  for (const level of [1.039, 1.25]) {
    b.add(new CylinderGeometry(0.219, 0.219, 0.033, 64, 1, true), p.graphite, -0.33, level, -1.21)
    for (let a = 0; a < tau; a += tau / 10)
      b.oval(
        p.nickel,
        -0.33 + 0.219 * Math.sin(a),
        level,
        -1.21 + 0.219 * Math.cos(a),
        0.005,
        0.005,
        0.005,
        7,
      )
  }
  b.add(new TorusGeometry(0.227, 0.006, 6, 42, Math.PI), p.graphite, -0.33, 1.246, -1.21, -0.89)
  b.pole(p.smoked, -0.33, 1.006, -1.21, 0.192, 0.023, 0, 0, 0.192, 40)
  const pail = new Mesh(
    new CylinderGeometry(0.19, 0.19, 0.012, 52),
    new SurfaceMaterial({ color: '#364c4f', roughness: 0.09, metalness: 0.53 }),
  )
  pail.position.set(-0.33, 1.259, -1.21)
  root.add(pail)
  b.board(p.graphite, -1.904, 0.014, 0.25, 0.233, 0.019, 1.36)
  for (let j = 0; j < 46; j++) b.box(p.nickel, -1.904, 0.027, -0.405 + j * 0.029, 0.222, 0.007, 0.014)
  // Hidden downlights create local pools of light, with a much cooler window side.
  downlight(root, b, p, 1.198, 2.314, 0.355, 3.8, 0.92, 1.228, 0.146)
  downlight(root, b, p, -0.68, 2.314, -0.346, 4.6, 1.03, -1.21, -1.55)
  light(root, 1.459, 1.93, -1.35, 0.65, 1.69, 0xffb265)
  light(root, 0.084, 1.68, 0.29, 1.7, 3.88, 0xffc290)
  light(root, 0.996, 0.461, 0.4, 0.36, 1.66, 0xffad51)
  b.finish(root)
  return { whisk, pail }
}
export function stove(b: Batch, p: Palette, sx: number, sz: number, sauna: boolean) {
  b.board(p.slate, sx, 0.031, sz, 1.167, 0.074, 1.12, 0.018)
  // The iron shell must stay hollow when the door swings outwards.
  b.board(p.graphite, sx, 0.529, sz - 0.23, 0.804, 0.874, 0.265, 0.038)
  b.board(p.graphite, sx, 0.159, sz + 0.122, 0.804, 0.152, 0.499, 0.018)
  b.board(p.graphite, sx, 0.849, sz + 0.122, 0.804, 0.194, 0.499, 0.018)
  b.box(p.black, sx, 0.495, sz - 0.088, 0.64, 0.53, 0.024)
  for (const dir of [-1, 1]) {
    b.board(p.graphite, sx + dir * 0.351, 0.494, sz + 0.129, 0.102, 0.566, 0.504, 0.012)
    for (let j = 0; j < 10; j++)
      b.board(p.iron, sx + dir * 0.401, 0.203 + 0.077 * j, sz, 0.035, 0.037, 0.564, 0.008)
    b.board(p.iron, sx + dir * 0.377, 0.517, sz + 0.344, 0.064, 0.794, 0.082, 0.018)
  }
  b.board(p.graphite, sx, 0.161, sz + 0.38, 0.682, 0.099, 0.135, 0.015)
  for (let i = 0; i < 13; i++)
    b.board(p.black, sx - 0.173 + i * 0.029, 0.161, sz + 0.449, 0.014, 0.045, 0.006, 0.003)
  for (const dir of [-1, 1]) {
    b.pole(p.graphite, sx - 0.347, 0.518 + 0.189 * dir, sz + 0.428, 0.028, 0.097)
  }
  for (let j = 0; j < 7; j++) b.pole(p.iron, sx - 0.245 + j * 0.082, 0.311, sz + 0.353, 0.012, 0.182)
  b.board(p.iron, sx, 0.281, sz + 0.353, 0.612, 0.023, 0.026, 0.006)
  b.board(p.graphite, sx, 0.963, sz, 0.873, 0.082, 0.782, 0.025)
  const stones = [p.rock.clone(), p.fieldstone.clone()]
  if (sauna) {
    const rand = sequence(4855)
    for (let j = 0; j < 68; j++) {
      const a = j * 2.399,
        r = Math.sqrt(j / 68) * 0.38
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r * 0.89 + 0.04
      if (Math.hypot(x, z + 0.148) < 0.139) continue
      mineral(
        b,
        stones[j % 3 ? 1 : 0],
        sx + x,
        1.172 - 0.152 * (j / 68) + rand() * 0.052,
        sz + z,
        0.064 + rand() * 0.051,
        0.058 + rand() * 0.04,
        0.083,
        false,
        2,
      )
    }
    for (let j = 0; j < 3; j++)
      b.add(new TorusGeometry(0.422, 0.009, 6, 44).scale(1, 0.89, 1), p.graphite, sx, 1 + j * 0.041, sz, half)
  }
  const dry = stones.map((m) => ({ tint: m.color.clone(), roughness: m.roughness }))
  return (wet: number) => {
    for (let i = 0; i < stones.length; i++) {
      const rock = stones[i]
      const weight = wet * (i ? 0.88 : 1)
      rock.color.set(dry[i].tint).multiplyScalar(1 - weight * 0.49)
      rock.roughness = dry[i].roughness * (1 - weight * 0.705)
    }
  }
}

export function hatchPose(u: number) {
  return envelope((u - 0.17) / 0.793, 0.285, 0.744)
}

// The view rig owns the split until its orientation, position and scale
// agree with the full-size log. Both renderers use the same boundary.
export const logTransfer = 0.782
export function pailLevel(water: number, elapsed: number, committed = false) {
  const dip = elapsed <= durations.ladle && !committed ? smooth(0.12, 0.37, elapsed - grasp) : 0
  return 1.016 + 0.079 * Math.max(0, water - dip)
}

export function firebox(root: Group, p: Palette, sx: number, sz: number, sauna: boolean) {
  const door = new Batch()
  for (const side of [-1, 1]) {
    door.board(p.iron, 0.347, side * 0.256, 0, 0.704, 0.063, 0.065, 0.012)
    door.board(p.iron, 0.347 + side * 0.317, 0, 0, 0.072, 0.474, 0.065, 0.013)
    door.board(p.nickel, 0.668, side * 0.121, 0.066, 0.022, 0.021, 0.119)
    door.pole(p.nickel, 0.668, side * 0.128, 0.119, 0.027, 0.019)
    door.pole(p.graphite, 0, side * 0.174, 0, 0.032, 0.042)
  }
  door.pole(p.ash, 0.668, 0, 0.119, 0.025, 0.25, 0, 0, 0.025, 20)
  const pane = new SurfaceMaterial({
    color: '#4b4142',
    roughness: 0.19,
    metalness: 0.46,
    transparent: true,
    depthWrite: false,
    opacity: 0.153,
    side: DoubleSide,
  })
  door.add(new PlaneGeometry(0.572, 0.462), pane, 0.347, 0, 0)
  const hinge = door.finish(root, false)
  hinge.position.set(sx - 0.347, 0.498, sz + 0.428)
  const rack = new Batch()
  for (const dir of [-1, 1]) billet(rack, p, dir * 0.139, 0.307, 0.131, 0.071, 0.347)
  billet(rack, p, 0, 0.335, 0.158, 0.073, 0.352)
  const logs = rack.finish(root, false)
  logs.position.set(sx, 0, sz)
  const landing = new Group()
  landing.position.set(sx, 0.464, sz + 0.216)
  root.add(landing)
  const split = firewood(landing, p)
  const timber: SurfaceMaterial[] = []
  for (const part of [logs, split])
    part.traverse((node) => {
      if (node instanceof Mesh && node.material instanceof SurfaceMaterial) {
        const mat = node.material.clone()
        mat.emissive.set(mat.map === p.bark.map ? '#572e16' : '#e39a59')
        node.material = mat
        timber.push(mat)
      }
    })
  const source = sauna ? 'kiuas' : 'hearth'
  let angle = 0
  function update(s: Evening, dt: number, action?: Gesture) {
    const u = action?.id === source ? action.progress : 0
    // Dampen a cancelled motion. Normal opening and closure follow the
    // same contact phase as the hand reaching for the ash handle.
    angle = u ? hatchPose(u) : angle * Math.exp(-dt * 15)
    hinge.rotation.y = -1.49 * angle
    const heat = Math.min(1, s.fuel[source] / 11)
    logs.visible = s.laid[source] || heat > 0
    const burn = s.laid[source] ? 1 : smooth(0, 36, s.fuel[source])
    split.visible =
      logs.visible &&
      burn > 0.02 &&
      !(u > 0 && u < logTransfer && action?.variant !== 'ignite' && action?.committed)
    split.position.y = 0.229 * (burn - 1)
    split.scale.set(1, burn, 1)
    logs.scale.y = 0.44 + 0.56 * burn
    logs.position.y = 0.235 * (1 - logs.scale.y)
    pane.opacity = 0.17 - 0.082 * heat
    const lit = action?.id === source && action.variant === 'ignite' ? smooth(0.696, 0.97, u) : 1
    const match = action?.id === source && action.variant === 'ignite' ? smooth(0.33, 0.72, u) : 0
    for (const m of timber) m.emissiveIntensity = 0.018 + 0.026 * angle + 0.18 * match + 0.145 * heat * lit
    return heat * lit * (1 + 0.23 * angle)
  }
  return { hinge, update, split: landing }
}
