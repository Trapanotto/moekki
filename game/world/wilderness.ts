import { roofSnow } from './roofsnow.ts'
import { cushion, drape } from './textiles.ts'
import { survey } from '../survey.ts'
import {
  DoubleSide,
  Float32BufferAttribute,
  Group,
  PlaneGeometry,
  SurfaceMaterial,
  TorusGeometry,
  type Scene,
  within,
} from '../engine/index.ts'
import { snow, type Grounds, type Point } from '../grounds.ts'
import { ease, forestCabin } from '../region.ts'
import { Batch, half, light, luminous, painted, sequence, type Palette } from './kit.ts'
import { lantern } from './hearth.ts'
import { enamelMug } from './cottage.ts'
import { drift } from './porch.ts'

const { x, z, floor: y, w, d } = forestCabin
const hinge = 0.65,
  front = -d / 2 - 0.043
export const cabinBedTarget: Point = [x - 1.807, y + 0.531, z + 0.35]
export const cabinBookTarget: Point = [x + 0.17, y + 0.83, z + 1.454]
export const cabinPotTarget: Point = [x + 1.629, y + 1.0, z + 1.026]
export function cabinDoorTarget(open: boolean): Point {
  const a = open ? -1.54 : 0
  return [x + hinge * (1 - Math.cos(a)), y + 1.067, z + front + hinge * Math.sin(a)]
}

// The leaf and its collision follow the same hinge. Subdividing the collider
// keeps the walkable triangle clear while the door is still swinging.
export function refugeWalls(grounds: Grounds) {
  grounds.add(x, z + d / 2, w, 0.2)
  for (const sign of [-1, 1]) {
    grounds.add(x + (sign * w) / 2, z, 0.2, d)
    grounds.add(x + (sign * (w / 2 + hinge)) / 2, z - d / 2, w / 2 - hinge, 0.2)
    grounds.add(x + sign * 2.278, z - 3.283, 0.158, 0.158)
  }
  grounds.add(x - 1.807, z + 0.35, 1.012, 2.27)
  grounds.add(x + 1.834, z + 1.16, 0.799, 0.8)
  grounds.add(x + 0.131, z + 1.474, 1.774, 0.649)
  const segments = Array.from({ length: 5 }, () => {
    grounds.add(x, z + front, 0.26, 0.076)
    return grounds.solids[grounds.solids.length - 1]
  })
  let progress = -1
  const swing = (dt: number, open: boolean) => {
    const goal = Number(open)
    if (progress === goal) return -1.54 * progress
    progress =
      progress < 0 || Math.abs(goal - progress) < 0.0001
        ? goal
        : progress + (goal - progress) * -Math.expm1(-8 * dt)
    const a = -1.54 * progress,
      c = Math.cos(a),
      s = Math.sin(a)
    for (const [j, box] of segments.entries()) {
      const l = (j + 0.5) * 0.26
      box.x = x + hinge - l * c
      box.z = z + front + l * s
      box.w = 0.26 * c - 0.076 * s
      box.d = 0.076 * c - 0.26 * s
    }
    return a
  }
  swing(0, false)
  return swing
}

// Behind the hut: split birch under the eaves, a pair of old skis against
// the logs and snow blown up along the foot of the walls.
function lee(b: Batch, p: Palette) {
  const rand = sequence(5127)
  const ground = (px: number, pz: number) => snow(x + px, z + pz) - y
  const cut = p.light.clone()
  cut.color.set('#ffe9c6')
  for (let row = 0; row < 6; row++)
    for (let j = 0; j < 13; j++) {
      const r = 0.062 + rand() * 0.017
      const px = -1.62 + (j + 0.5 * (row % 2)) * 0.152 + rand() * 0.012,
        py = ground(-0.8, 2.4) + 0.12 + row * 0.129,
        pz = 2.32 + rand() * 0.03
      b.shaft(p.bark, px, py, pz, r, 0.42, half, 0, r * 0.95, 9)
      b.pole(cut, px, py, pz + 0.212, r * 0.9, 0.004, half, 0, r * 0.9, 9)
    }
  for (const px of [-1.78, 0.42]) b.pole(p.rail, px, ground(px, 2.35) + 0.42, 2.36, 0.04, 1.1, 0, 0, 0.036, 9)
  drift(b, p, -0.7, ground(-0.8, 2.4) + 0.83, 2.33, 1.9, 0.2, 0.08, 0, 0, 3)
  for (const [px, lean] of [
    [1.31, 0.05],
    [1.47, -0.03],
  ]) {
    b.board(p.smokedLight, px, ground(px, 2.3) + 0.9, 2.19, 0.082, 1.95, 0.018, 0.006, 0, -0.09, lean)
    b.board(p.black, px, ground(px, 2.3) + 0.86, 2.21, 0.086, 0.07, 0.03, 0.004, 0, -0.09, lean)
  }
  for (const [px, pz, long, yaw] of [
    // Clear of the inner face of the logs, or the snow lies in the room.
    [-1.2, 2.46, 2.9, 0],
    [1.35, 2.47, 2.6, 0],
    [2.95, 0.7, 2.7, half],
    [2.94, -0.9, 1.7, half],
    [-2.95, 0.6, 2.9, half],
    [-2.94, -1, 1.6, half],
  ])
    drift(b, p, px, ground(px, pz) - 0.06, pz, long, 0.4, 0.27, yaw, 0, px + pz)
}

export function wilderness(scene: Scene, p: Palette, grounds: Grounds) {
  wayfinding(scene, p, grounds)
  const root = new Group()
  root.position.set(x, y, z)
  scene.add(root)
  const b = new Batch()
  const swing = refugeWalls(grounds)
  const porch = shell(root, b, p)
  const fire = fittings(root, b, p)
  lee(b, p)
  within(b.finish(root), 110)
  // A continuous tongue behind the slats and a rebated frame prevent
  // a line of sky from opening between the door planks at grazing angles.
  b.box(p.carbon, -0.65, 1.059, 0, 1.301, 2.116, 0.068)
  for (let i = 0; i < 8; i++)
    b.box(i % 3 ? p.rail : p.dark, -0.08125 - i * 0.1625, 1.063, 0, 0.159, 2.112, 0.072)
  for (const sign of [-1, 1]) {
    for (const h of [0.274, 1.849]) {
      b.board(p.iron, -0.474, h, sign * 0.044, 0.937, 0.06, 0.024)
      for (const u of [-0.888, -0.674, -0.352, -0.125])
        b.pole(p.graphite, u, h, sign * 0.058, 0.014, 0.009, half, 0, 0.013, 6)
    }
    b.board(p.brass, -1.178, 1.023, sign * 0.046, 0.069, 0.194, 0.021)
    b.pole(p.brass, -1.178, 1.069, sign * 0.087, 0.018, 0.078, half)
    b.board(p.brass, -1.123, 1.069, sign * 0.119, 0.143, 0.032, 0.031, 0.011)
  }
  const door = b.finish(root)
  door.position.set(hinge, 0, front)
  let t = 0
  return {
    update(dt: number, open: boolean) {
      door.rotation.y = swing(dt, open)
      t += dt
      porch.intensity = 4.31 + 0.137 * Math.sin(7.26 * t) + 0.079 * Math.sin(11.83 * t)
      fire(t)
      return door.rotation.y
    },
  }
}

// The refuge is outside the lake's shadow atlas. Integrate short-range
// occlusion into each floorboard once, in the same local frame as the
// furniture. Light and window reflections can still move across the boards.
function floorboards(b: Batch, p: Palette) {
  const timber = p.smoked.clone()
  timber.vertexColors = true
  const rng = sequence(1472)
  b.box(p.carbon, 0, -0.128, -0.74, 5.064, 0.222, 5.478)
  for (let i = 0; i < 33; i++) {
    const row = -3.397 + i * 0.166
    const board = new PlaneGeometry(5.068, 0.163, 96, 3)
    const { position, uv } = board.attributes
    const colors = new Float32Array(position.count * 3)
    const a = rng(),
      bark = rng(),
      grain = 0.923 + 0.131 * rng()
    for (let j = 0; j < position.count; j++) {
      const u = position.getX(j),
        v = row - position.getY(j)
      const edge = Math.abs(position.getY(j)) > 0.077
      const underBed = Math.max(Math.abs(u + 1.807) - 0.487, Math.abs(v - 0.35) - 1.105)
      const underTable = Math.max(Math.abs(u - 0.131) - 0.819, Math.abs(v - 1.474) - 0.332)
      const hearth = Math.max(Math.abs(u - 1.834) - 0.442, Math.abs(v - 1.16) - 0.566)
      const perimeter = Math.min(
        1.89 - v,
        Math.max(0.66 - Math.abs(u), Math.abs(v + 2) - 0.102),
        v < -2.17 ? 1 : 2.42 - Math.abs(u),
      )
      const leg = Math.max(Math.abs(Math.abs(u - 0.131) - 0.777), Math.abs(Math.abs(v - 1.474) - 0.242))
      const post = Math.max(Math.abs(Math.abs(u) - 2.278), Math.abs(v + 3.283))
      const storage = Math.max(Math.abs(u - 0.387) - 0.298, Math.abs(v - 1.486) - 0.206)
      const shadow =
        grain *
        (edge ? 0.827 : 1) *
        (0.28 + 0.72 * ease((underBed + 0.19) / 0.454)) *
        (0.49 + 0.51 * ease((underTable + 0.06) / 0.468)) *
        (0.36 + 0.64 * ease(hearth / 0.205)) *
        (0.48 + 0.52 * ease(perimeter / 0.436)) *
        (0.22 + 0.78 * ease((Math.min(leg, post, storage) - 0.034) / 0.151))
      colors[3 * j] = shadow
      colors[3 * j + 1] = shadow * 0.981
      colors[3 * j + 2] = shadow * 0.966
      uv.setXY(j, a + u * 0.362, bark + position.getY(j) * 0.525)
      if (edge) position.setZ(j, -0.003)
    }
    board.setAttribute('color', new Float32BufferAttribute(colors, 3))
    board.computeVertexNormals()
    b.add(board, timber, 0, 0, row, -half)
  }
}

function frozenGlass() {
  const map = painted(384, 384, (c) => {
    const rng = sequence(72463)
    c.fillStyle = '#b9cde01c'
    c.fillRect(0, 0, 384, 384)
    // Feathering is most pronounced along the sill and the cold perimeter.
    for (let edge = 0; edge < 4; edge++) {
      const depth = edge ? 20 : 46
      const fade = c.createLinearGradient(0, 384 - depth, 0, 384)
      fade.addColorStop(0, '#b8ddff00')
      fade.addColorStop(0.66, '#b8ddff42')
      fade.addColorStop(1, '#d1ebffa5')
      c.fillStyle = fade
      c.fillRect(0, 384 - depth, 384, depth)
      c.strokeStyle = '#e7fbff91'
      c.lineWidth = 0.71
      for (let i = 0; i < 136; i++) {
        const h = depth * (0.18 + 1.49 * rng() ** 2)
        c.save()
        c.translate(rng() * 384, 384)
        c.rotate((rng() - 0.5) * 1.75)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(0, -h)
        for (let j = 0; j < 8; j++) {
          const point = h * 0.1 * j,
            r = (0.26 - 0.025 * j) * h
          c.moveTo(0, -point)
          c.lineTo(r, -point - r)
          c.moveTo(0, -point)
          c.lineTo(-r, -point - r)
        }
        c.stroke()
        c.restore()
      }
      c.translate(384, 0)
      c.rotate(half)
    }
  })
  return new SurfaceMaterial({
    map,
    opacity: 0.68,
    roughness: 0.39,
    metalness: 0.085,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  })
}

function wayfinding(scene: Scene, p: Palette, grounds: Grounds) {
  const signs = new Batch()
  for (const [u, v, turn, title] of [
    [6.376, 55.16, Math.PI, 'KAARNA   ‹'],
    [-41.71, 29.37, Math.PI, 'KAARNA   ›'],
    [-27.94, 81.45, Math.PI, 'KAARNA'],
    [-24.264, 80.982, 0, 'VAARA   ›'],
    [-28.74, 80.083, 0, '‹   LAAVU'],
  ] as const) {
    const h = snow(u, v)
    const map = painted(512, 104, (c) => {
      c.fillStyle = '#403023'
      c.fillRect(0, 0, 512, 104)
      c.fillStyle = '#ffd696'
      c.textAlign = 'center'
      c.font = 'bold 76px Georgia'
      c.fillText(title, 256, 80, 468)
      c.fillRect(0, 1, 512, 4)
    })
    map.anisotropy = 4
    signs.pole(p.rail, 0, 0.684, 0, 0.074, 1.57, 0, 0, 0.064, 10)
    signs.board(p.smoked, 0, 1.252, 0.067, 1.271, 0.251, 0.079, 0.011)
    signs.add(
      new PlaneGeometry(1.211, 0.237),
      new SurfaceMaterial({ map, emissive: '#271a11' }),
      0,
      1.252,
      0.109,
    )
    for (const t of [-1, 1]) signs.oval(p.brass, t * 0.574, 1.261, 0.112, 0.013, 0.013, 0.009)
    signs.board(p.snow, 0, 1.389, 0.069, 1.286, 0.056, 0.123, 0.024)
    signs.oval(p.snow, 0, 1.478, 0, 0.083, 0.047, 0.081)
    const pole = signs.finish(scene, false)
    pole.position.set(u, h, v)
    pole.rotation.y = turn
    grounds.scatter(u, v, 0.164)
  }
}

function shell(root: Group, b: Batch, p: Palette) {
  const rand = sequence(274)
  const boards = [p.rail, p.dark, p.rail, p.rail, p.dark]
  const bark = (i: number) => boards[i % boards.length]
  const pane = frozenGlass()
  const frost = new SurfaceMaterial({
    color: '#dcebf6',
    transparent: true,
    opacity: 0.34,
    metalness: 0.08,
    roughness: 0.41,
  })
  // The porch, wall and roof share a 20 cm log course. Leave the light
  // openings physically empty so they read from both sides of the glass.
  floorboards(b, p)
  for (let i = 0; i < 13; i++) {
    const h = 0.1 + i * 0.2
    const cut = i >= 5 && i < 10
    for (const sign of [-1, 1]) {
      const stop = cut ? 0.63 : 0
      const length = 2.32 - stop
      if (!cut) b.board(bark(i), sign * 2.5, h, 0, 0.204, 0.204, 4.64, 0.017)
      else
        for (const end of [-1, 1])
          b.board(bark(i), sign * 2.5, h, end * (stop + length * 0.5), 0.204, 0.204, length + 0.01, 0.017)
      if (cut) {
        b.board(bark(i), sign * 0.874, h, -2, 0.432, 0.204, 0.2, 0.018)
        b.board(bark(i), sign * 2.39, h, -2, 0.814, 0.204, 0.2, 0.018)
      } else b.board(bark(i), sign * 1.728, h, -2, 2.14, 0.204, 0.2, 0.018)
    }
    b.board(bark(i), 0, h, 2, 5.58, 0.204, 0.2, 0.018)
  }
  b.board(p.rail, 0, 2.366, -2, 1.303, 0.48, 0.203)
  // Wind drives powder onto the outer boards. The way to the door is swept.
  const fallen = { ...p, snow: p.snow.clone() }
  fallen.snow.color.set('#c9d5e6')
  for (const s of [-1, 1]) {
    drift(b, fallen, 2.2 * s, -0.12, -3.6, 2.5, 0.62, 0.19, -0.13 * s, 0, 3 + s)
    drift(b, fallen, 2.72 * s, -0.09, -2.8, 2.3, 0.42, 0.24, half, 0, 6 + s)
  }
  const trim = p.ash.clone()
  trim.color.set('#9f7c61')
  b.board(trim, 0, 2.151, -2.009, 1.506, 0.08, 0.249)
  b.board(p.carbon, 0, 0.016, -1.971, 1.314, 0.037, 0.139)
  b.board(p.dark, 0, 2.113, -1.953, 1.304, 0.058, 0.094)
  for (const s of [-1, 1]) {
    b.box(p.dark, 0.635 * s, 1.066, -1.951, 0.065, 2.134, 0.093)
    b.board(trim, 0.693 * s, 1.064, -2.01, 0.097, 2.135, 0.246)
    // Profiled side-window jambs, inner sill and drifted snow outside.
    for (const e of [-1, 1]) {
      b.board(trim, 2.5 * s, 1.5, 0.652 * e, 0.249, 1.156, 0.103)
      b.board(trim, 2.5 * s, 1.5 + e * 0.523, 0, 0.267, 0.081, 1.405)
      b.board(trim, 1.542 * s + e * 0.476, 1.5, -2, 0.112, 1.166, 0.247)
      b.board(trim, 1.542 * s, 1.5 + 0.523 * e, -2, 1.053, 0.081, 0.246)
    }
    b.add(new PlaneGeometry(1.261, 1), pane, 2.5 * s, 1.5, 0, 0, half * s)
    b.box(p.pine, 2.5 * s, 1.5, 0, 0.136, 1, 0.045)
    b.box(p.pine, 2.5 * s, 1.54, 0, 0.136, 0.047, 1.278)
    b.board(p.dark, 2.56 * s, 0.931, 0, 0.418, 0.071, 1.52)
    b.oval(p.snow, 2.697 * s, 0.985, 0, 0.114, 0.053, 0.742, 16)
    b.add(new PlaneGeometry(0.91, 1), pane, 1.542 * s, 1.5, -2, 0, Math.PI)
    b.box(p.pine, 1.542 * s, 1.5, -2, 0.045, 1, 0.092)
    b.box(p.pine, 1.542 * s, 1.54, -2, 0.935, 0.043, 0.092)
    b.board(p.rail, s * 2.278, 1.258, -3.283, 0.163, 2.515, 0.163, 0.009)
    b.board(p.rail, s * 1.974, 2.189, -3.283, 0.112, 0.866, 0.136, 0.009, 0, 0, s * 0.77)
    for (const h of [0.15, 0.212, 1.89]) b.box(p.iron, s * 2.278, h, -3.283, 0.166, 0.041, 0.166)
  }
  for (const v of [-3.282, -1.852, -0.451, 0.933, 1.882]) b.box(p.smoked, 0, 2.513, v, 5.491, 0.183, 0.159)
  const slope = 0.523,
    pitch = Math.atan(slope)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      b.box(bark(i), 0, 2.61 + 0.181 * i, s * 2, Math.max(0.05, 5.21 - 0.68 * i), 0.184, 0.17)
    const mid = 3.93 - 1.511 * slope
    b.board(p.smoked, s * 1.511, mid, -0.65, 3.484, 0.164, 6.28, 0.017, 0, 0, -s * pitch)
    b.add(roofSnow(3.7, 0.4, 6.5, s, s * 2.3), p.snow, s * 1.53, mid + 0.262, -0.65, 0, 0, -s * pitch)
    b.board(trim, s * 1.505, mid, -3.799, 3.392, 0.214, 0.081, 0.015, 0, 0, -s * pitch)
    for (let i = 0; i < 42; i++) {
      const u = 0.086 + 2.942 * rand(),
        length = 0.038 + 0.29 * rand() ** 3
      b.pole(
        frost,
        s * u,
        4.016 - u * slope - length * 0.45,
        -3.839,
        0.002,
        length,
        0,
        0,
        0.009 + 0.022 * rand(),
        6,
      )
    }
  }
  const sign = painted(640, 150, (c) => {
    c.fillStyle = '#392319'
    c.fillRect(0, 0, 640, 150)
    c.lineWidth = 3
    c.strokeStyle = c.fillStyle = '#efc894'
    c.strokeRect(12, 12, 616, 126)
    c.textAlign = 'center'
    c.font = 'bold 96px Georgia'
    c.fillText('K A A R N A', 320, 111)
  })
  b.board(p.dark, 0, 2.697, -3.321, 1.419, 0.343, 0.053)
  b.add(
    new PlaneGeometry(1.367, 0.318),
    new SurfaceMaterial({ map: sign, emissive: '#20160c' }),
    0,
    2.697,
    -3.35,
    0,
    Math.PI,
  )
  lantern(b, p, root, -1.702, 0.944, -2.273)
  b.board(p.pine, -1.702, 0.903, -2.267, 0.37, 0.081, 0.358)
  const porch = light(root, -1.465, 1.249, -2.614, 4.31, 4.69)
  porch.radius = 0.215
  return porch
}
function embers() {
  const coals = luminous(8.2, 2.56, 0.41)
  coals.map = painted(384, 224, (c) => {
    const rng = sequence(5831)
    const back = c.createLinearGradient(0, 0, 0, 224)
    back.addColorStop(0, '#2c1711')
    back.addColorStop(0.44, '#d79269')
    back.addColorStop(0.72, '#fff2bb')
    back.addColorStop(1, '#6e2a17')
    c.fillStyle = back
    c.fillRect(0, 0, 384, 224)
    for (let j = 0; j < 16; j++) {
      const x = rng() * 384,
        h = 28 + 136 * rng()
      const lick = c.createLinearGradient(0, 156 - h, 0, 165)
      lick.addColorStop(0, '#ef4f0017')
      lick.addColorStop(0.91, '#fff6bfe8')
      c.fillStyle = lick
      c.beginPath()
      c.moveTo(x - 24, 165)
      c.bezierCurveTo(x - 18, 109, x + 31, 85, x + 14, 156 - h)
      c.bezierCurveTo(x + 27, 131, x + 3, 114, x + 24, 162)
      c.fill()
    }
    for (let i = 0; i < 39; i++) {
      c.fillStyle = i % 6 ? '#200800c7' : '#c56130dc'
      c.beginPath()
      c.ellipse(rng() * 384, 164 + rng() * 59, 8 + 27 * rng(), 6 + 8 * rng(), rng() - 0.4, 0, Math.PI * 2)
      c.fill()
    }
    for (let i = 0; i < 364; i++) {
      c.fillStyle = i % 5 ? '#ff862784' : '#efcf85de'
      c.fillRect(rng() * 384, rng() * 224, rng() * 2, 1 + 4 * rng())
    }
  })
  return coals
}

function stove(root: Group, b: Batch, p: Palette) {
  const coals = embers()
  b.board(p.slate, 1.834, 0.036, 1.16, 0.885, 0.072, 1.132)
  b.board(p.graphite, 1.834, 0.454, 1.16, 0.692, 0.771, 0.601, 0.039)
  b.board(p.iron, 1.834, 0.848, 1.16, 0.776, 0.063, 0.665, 0.011)
  b.board(p.iron, 1.834, 0.544, 0.854, 0.583, 0.421, 0.057, 0.021)
  b.add(new PlaneGeometry(0.49, 0.285), coals, 1.834, 0.544, 0.824, 0, Math.PI)
  for (const s of [-1, 1]) {
    const u = 1.834 + s * 0.258
    b.board(p.graphite, u, 0.544, 0.814, 0.032, 0.314, 0.029, 0.009)
    b.board(p.graphite, 1.834, 0.544 + s * 0.157, 0.814, 0.531, 0.031, 0.032, 0.009)
    for (const h of [0.23, 0.426, 0.661]) {
      b.pole(p.brass, u, h, 0.795, 0.013, 0.012, half, 0, 0.014, 6)
    }
    b.pole(p.iron, 1.529, 0.544 + s * 0.153, 0.818, 0.026, 0.084)
    b.pole(p.brass, 1.529, 0.544 + s * 0.153, 0.818, 0.027, 0.013)
  }
  for (let i = -3; i <= 3; i++) b.pole(p.iron, 1.834 + i * 0.071, 0.544, 0.811, 0.011, 0.307)
  b.board(p.iron, 1.834, 0.214, 0.829, 0.576, 0.153, 0.121)
  b.board(p.brass, 1.834, 0.208, 0.752, 0.207, 0.026, 0.044)
  b.pole(p.nickel, 2.118, 0.522, 0.786, 0.018, 0.136, half)
  b.pole(p.smoked, 2.118, 0.522, 0.72, 0.022, 0.171)
  for (let i = -4; i <= 4; i++) b.board(p.black, 1.834 + i * 0.052, 0.257, 0.767, 0.032, 0.01, 0.006)
  b.pole(p.iron, 1.834, 2.548, 1.22, 0.137, 3.389, 0, 0, 0.119, 20)
  for (const h of [0.904, 1.568, 2.284, 3.337, 4.192]) b.pole(p.graphite, 1.834, h, 1.22, 0.153, 0.06)
  b.pole(p.iron, 1.834, 4.349, 1.22, 0.242, 0.124, 0, 0, 0.053, 16)
  b.oval(p.snow, 1.834, 4.398, 1.22, 0.23, 0.091, 0.223)
  // Cast iron hotplate with an enamel water vessel and a blackened rim.
  b.pole(p.graphite, 1.629, 0.885, 1.026, 0.165, 0.016, 0, 0, 0.159, 31)
  b.turn(
    p.blue,
    1.629,
    0.891,
    1.026,
    [
      [0, 0],
      [0.106, 0],
      [0.119, 0.007],
      [0.125, 0.014],
      [0.125, 0.139],
      [0.119, 0.149],
      [0, 0.152],
    ],
    32,
  )
  b.turn(
    p.enamel,
    1.629,
    1.04,
    1.026,
    [
      [0.128, 0],
      [0.129, 0.008],
      [0.121, 0.013],
      [0.108, 0.014],
      [0.097, 0.021],
      [0.082, 0.033],
      [0.029, 0.043],
      [0, 0.044],
    ],
    32,
  )
  b.add(new TorusGeometry(0.126, 0.005, 6, 30), p.iron, 1.629, 1.046, 1.026, half)
  for (const e of [-1, 1])
    b.add(
      new TorusGeometry(0.036, 0.006, 6, 22, Math.PI),
      p.graphite,
      1.629 + e * 0.123,
      0.995,
      1.026,
      0,
      0,
      -e * half,
    )
  b.pole(p.graphite, 1.629, 1.096, 1.026, 0.016, 0.037, 0, 0, 0.022, 14)
  b.oval(p.graphite, 1.629, 1.117, 1.026, 0.034, 0.016, 0.034, 16)
  const bulb = light(root, 1.71, 0.585, 0.61, 1.83, 2.86, 0xff762e)
  bulb.radius = 0.273
  return (t: number) => {
    const pulse =
      0.42 * Math.sin(t * 7.172) + 0.19 * Math.sin(t * 14.746) + 0.16 * Math.sin(t * 3.41 + Math.sin(t * 1.7))
    coals.color.r = 8.42 + 1.42 * pulse
    coals.color.g = 2.61 + 0.91 * pulse
    coals.color.b = 0.48 + 0.13 * pulse
    bulb.intensity = 1.83 + 0.47 * pulse
  }
}

function fittings(root: Group, b: Batch, p: Palette) {
  // The framed print comes from the same contour survey as the journal.
  const chart = painted(640, 640, (c) => {
    survey(c.canvas, { x, z, yaw: 0 })
    c.resetTransform()
    c.fillStyle = '#bd823325'
    c.fillRect(0, 0, 640, 640)
  })
  chart.anisotropy = 4
  b.board(p.smoked, 0.281, 1.625, 1.855, 0.924, 0.924, 0.091, 0.018)
  b.board(p.linen, 0.281, 1.625, 1.801, 0.856, 0.856, 0.024, 0.001)
  b.add(
    new PlaneGeometry(0.779, 0.779),
    new SurfaceMaterial({ map: chart, roughness: 0.72 }),
    0.281,
    1.625,
    1.786,
    0,
    Math.PI,
  )
  // Firewood and a pair of felt mittens drying on a rack over the table.
  b.board(p.dark, -1.189, 1.66, 1.811, 1.127, 0.109, 0.135)
  for (let j = 0; j < 4; j++) b.pole(p.brass, -1.571 + 0.254 * j, 1.682, 1.689, 0.016, 0.152, half)
  for (const i of [0, 1]) {
    const u = -1.571 + i * 0.254
    b.stick(p.linen, [u, 1.68, 1.644], [u - 0.041, 1.616, 1.669], 0.005)
    b.stick(p.linen, [u, 1.68, 1.644], [u + 0.041, 1.616, 1.669], 0.005)
    b.oval(p.fabric, u, 1.484, 1.673, 0.073, 0.129, 0.052, 14)
    b.pole(p.linen, u, 1.597, 1.673, 0.062, 0.052, 0, 0, 0.057, 16)
    b.oval(p.fabric, u + (i ? -0.061 : 0.061), 1.499, 1.64, 0.03, 0.058, 0.035)
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4 - i; j++) {
      const u = 0.173 + (i * 0.5 + j) * 0.146,
        h = 0.069 + i * 0.129
      const v = 1.279 + 0.041 * Math.sin(i * 5 + j * 17)
      b.pole(p.bark, u, h, v + 0.203, 0.076, 0.407, half, 0, 0.07, 11)
      b.pole(p.end, u, h, v, 0.064, 0.012, half, 0, 0.064, 11)
      for (let k = 1; k < 4; k++)
        b.add(new TorusGeometry(0.015 * k, 0.0014, 4, 14), p.dark, u + 0.007, h - 0.004, v - 0.006)
      b.stick(p.rail, [u - 0.048, h + 0.023, v - 0.007], [u - 0.011, h, v - 0.007], 0.002, 0.0005, 4)
    }
  b.board(p.fabric, 0, 0.015, -0.297, 1.594, 0.029, 2.413)
  for (let j = -2; j <= 2; j++) {
    const u = 0.28 * j
    for (const s of [-1, 1])
      for (const e of [-1, 1]) {
        b.box(p.linen, u + s * 0.057, 0.031, -0.297 + e * 0.057, 0.17, 0.003, 0.024, 0, e * s * 0.785)
        b.box(p.moss, u + s * 0.031, 0.031, -0.297 + e * 0.031, 0.093, 0.003, 0.017, 0, e * s * 0.785)
      }
  }
  for (const s of [-1, 1]) {
    for (const i of [0, 1, 3, 4]) {
      b.box(i % 2 ? p.moss : p.linen, 0, 0.031, -0.297 + s * (1.126 - 0.038 * i), 1.593, 0.002, 0.025)
    }
    for (let i = 0; i < 48; i++)
      b.box(p.linen, -0.781 + i * 0.0332, 0.011, -0.297 + s * 1.25, 0.009, 0.012, 0.109)
    for (const e of [-1, 1]) {
      b.board(p.smoked, -1.807 + 0.446 * s, 0.327, 0.35 + 1.091 * e, 0.082, 0.654, 0.084)
      b.board(p.rail, 0.131 + 0.777 * s, 0.361, 1.474 + e * 0.242, 0.088, 0.722, 0.088)
    }
    b.board(p.ash, -1.807 + 0.447 * s, 0.343, 0.35, 0.069, 0.156, 2.112)
    b.board(p.ash, -1.807, 0.387, 0.35 + s * 1.095, 0.841, 0.26, 0.069)
    b.board(p.ash, -1.807, 0.603, 0.35 + s * 1.095, 0.841, 0.101, 0.069)
  }
  b.board(p.linen, -1.805, 0.452, 0.35, 0.82, 0.158, 2.057, 0.063)
  b.board(p.moss, -1.808, 0.541, 0.568, 0.869, 0.102, 1.678, 0.044)
  cushion(b, p, -1.805, 0.579, -0.457, 0.774, 0.461, 0.109)
  const cloth = new Batch()
  drape(p, cloth, 0, 0, 0, 0.493, 0.871, 1.308, p.fabric, p.linen, 0.042)
  const blanket = cloth.finish(root)
  blanket.position.set(-1.336, 0.606, 1.057)
  blanket.rotation.y = Math.PI - 0.041
  b.board(p.smokedLight, 0.131, 0.745, 1.474, 1.774, 0.069, 0.649)
  b.board(p.linen, 0.17, 0.793, 1.454, 0.36, 0.026, 0.285, 0.006, -0.16)
  b.board(p.blue, 0.17, 0.814, 1.454, 0.37, 0.015, 0.3, 0.005, -0.16)
  b.stick(p.ash, [0.062, 0.828, 1.446], [0.221, 0.828, 1.523], 0.006, 0.005)
  enamelMug(b, p, 0.605, 0.782, 1.353, p.fabric, false)
  lantern(b, p, root, -0.411, 0.779, 1.56)
  const tableLamp = light(root, -0.377, 1.198, 1.171, 6.91, 5.31)
  tableLamp.radius = 0.298
  const heat = stove(root, b, p)
  return (t: number) => {
    heat(t)
    tableLamp.intensity = 6.91 + 0.184 * Math.sin(5.43 * t) + 0.139 * Math.sin(10.13 * t + 0.54)
  }
}
