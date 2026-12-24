import { smooth } from '../gesture.ts'
import {
  AdditiveBlending,
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  RoundedBoxGeometry,
  SurfaceMaterial,
  TorusGeometry,
  TubeGeometry,
  UnlitMaterial,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from '../engine/index.ts'
import { clamp, floor, type Point } from '../grounds.ts'
import { drifts } from './snowbanks.ts'
import type { Sled } from '../snowmobile.ts'
import { Batch, glow, light, half, painted, sequence, tau, type Mat, type Palette } from './kit.ts'
import { hands } from './hands.ts'

// Welded tubing, hydraulic lines and the seat piping share a round sweep.
function pipe(b: Batch, m: Mat, r: number, points: Point[], steps = 18) {
  b.add(new TubeGeometry(new CatmullRomCurve3(points.map((v) => new Vector3(...v))), steps, r, 8), m, 0, 0, 0)
}

// Cross sections run from the nose (-Z) to the hitch (+Z). The body
// is pressed from a crowned sheet, with round shoulders and flatter sides.
type Rib = [z: number, w: number, base: number, top: number]
function cowl(ribs: Rib[], power = 0.44, pleats = false) {
  const g = new PlaneGeometry(1, 1, 40, ribs.length - 1)
  const { position, uv } = g.attributes
  const round = (u: number) => Math.sign(u) * Math.abs(u) ** power
  for (let i = 0; i < position.count; i++) {
    const a = uv.getX(i) * tau
    const [z, w, base, top] = ribs[Math.floor(i / 41)]
    const h = round(Math.cos(a))
    const tuck = pleats ? 0.007 * Math.max(0, h) * Math.sin(z * 82) : 0
    position.setXYZ(i, w * round(Math.sin(a)), base + (0.5 + 0.5 * h) * (top - base) + tuck, z)
    uv.setY(i, z)
  }
  return g.computeVertexNormals()
}

function shell(p: Palette) {
  const red = p.nickel.clone()
  red.color.set('#d12017')
  red.roughness = 0.218
  red.metalness = 0.21
  const black = p.graphite.clone()
  black.color.set('#202127')
  black.roughness = 0.75
  black.metalness = 0.08
  const vinyl = p.graphite.clone()
  vinyl.color.set('#312829')
  vinyl.roughness = 0.57
  vinyl.metalness = 0.04
  vinyl.bumpScale = 0.00067
  const cream = p.enamel.clone()
  cream.color.set('#f7e8ba')
  return { red, black, vinyl, cream }
}
type Trim = ReturnType<typeof shell>
const signs = [-1, 1]

function chassis(parent: Group, p: Palette, { red, black, vinyl, cream }: Trim) {
  const b = new Batch()
  b.add(
    cowl([
      [-1.17, 0, 0.48, 0.48],
      [-1.158, 0.21, 0.4, 0.54],
      [-1.084, 0.314, 0.32, 0.56],
      [-0.81, 0.397, 0.263, 0.56],
      [-0.21, 0.405, 0.221, 0.56],
      [0.057, 0.358, 0.27, 0.55],
      [0.188, 0.27, 0.347, 0.542],
      [0.195, 0, 0.4, 0.4],
    ]),
    black,
    0,
    0,
    0,
  )
  b.add(
    cowl(
      [
        [-1.163, 0, 0.58, 0.58],
        [-1.154, 0.223, 0.48, 0.66],
        [-1.113, 0.287, 0.478, 0.701],
        [-1.025, 0.352, 0.461, 0.738],
        [-0.846, 0.397, 0.457, 0.801],
        [-0.653, 0.418, 0.474, 0.864],
        [-0.426, 0.423, 0.459, 0.905],
        [-0.241, 0.409, 0.436, 0.893],
        [-0.11, 0.378, 0.421, 0.814],
        [-0.02, 0.344, 0.41, 0.701],
        [0.026, 0.291, 0.45, 0.619],
        [0.037, 0, 0.5, 0.51],
      ],
      0.395,
    ),
    red,
    0,
    0,
    0,
  )
  b.board(black, 0, 0.456, 0.588, 0.49, 0.149, 1.426, 0.031)
  b.board(red, 0, 0.532, 0.607, 0.504, 0.047, 1.394, 0.016)
  const seat: Rib[] = [
    [0.018, 0, 0.622, 0.622],
    [0.038, 0.137, 0.559, 0.72],
    [0.078, 0.178, 0.544, 0.764],
  ]
  for (let i = 0; i <= 50; i++) {
    const z = 0.12 + 0.017 * i
    const rise = 0.5 + 0.5 * Math.tanh((z - 0.616) * 23)
    seat.push([z, 0.198 + 0.026 * rise, 0.549, 0.773 + 0.096 * rise + 0.023 * Math.cos(z * 9.21)])
  }
  seat.push([1.014, 0.213, 0.55, 0.838], [1.04, 0.178, 0.562, 0.797], [1.054, 0, 0.643, 0.65])
  b.add(cowl(seat, 0.51, true), vinyl, 0, 0, 0)
  b.board(black, 0, 0.628, 0.616, 0.468, 0.065, 0.043, 0.014)
  for (const d of signs) {
    pipe(
      b,
      cream,
      0.0036,
      [
        [d * 0.12, 0.65, 0.034],
        [d * 0.198, 0.674, 0.21],
        [d * 0.198, 0.663, 0.478],
        [d * 0.223, 0.739, 0.714],
        [d * 0.217, 0.736, 0.998],
        [d * 0.151, 0.714, 1.04],
      ],
      36,
    )
    b.pole(p.nickel, 0.234 * d, 0.619, 0.615, 0.017, 0.007, 0, half)
    b.board(p.graphite, 0.297 * d, 0.326, 0.53, 0.194, 0.031, 1.247, 0.012)
    pipe(b, p.nickel, 0.015, [
      [0.361 * d, 0.496, -0.15],
      [0.392 * d, 0.337, 0.1],
      [0.392 * d, 0.337, 0.912],
      [0.263 * d, 0.449, 1.205],
    ])
    for (let j = 0; j < 12; j++)
      b.add(new BoxGeometry(0.128, 0.013, 0.023), black, 0.313 * d, 0.346, 0.032 + 0.083 * j)
    pipe(b, p.nickel, 0.016, [
      [0.216 * d, 0.507, 0.835],
      [0.262 * d, 0.601, 0.91],
      [0.267 * d, 0.665, 1.274],
      [0.184 * d, 0.674, 1.322],
      [0, 0.674, 1.322],
    ])
    b.stick(p.graphite, [d * 0.23, 0.49, 1.235], [d * 0.259, 0.657, 1.248], 0.013)
    b.stick(p.nickel, [d * 0.204, 0.56, 1.062], [d * 0.204, 0.553, 1.281], 0.008)
    // Front brush guard and replaceable brass runner fasteners.
    pipe(b, p.nickel, 0.018, [
      [0, 0.466, -1.212],
      [0.282 * d, 0.466, -1.194],
      [0.394 * d, 0.432, -0.981],
      [0.423 * d, 0.412, -0.581],
      [0.392 * d, 0.409, -0.351],
    ])
    b.stick(p.graphite, [0.28 * d, 0.476, -1.183], [0.25 * d, 0.361, -0.944], 0.022)
  }
  for (let i = 0; i < 5; i++)
    b.stick(p.nickel, [-0.216, 0.562, 1.069 + 0.051 * i], [0.216, 0.562, 1.069 + 0.051 * i], 0.009)
  b.board(black, 0, 0.321, 1.283, 0.418, 0.308, 0.023, 0.011, 0, -0.225)
  b.board(p.nickel, 0, 0.178, 1.316, 0.42, 0.035, 0.013, 0.006)
  // Stamped radiator slots and moulded headlamp bezel.
  b.board(black, 0, 0.573, -1.156, 0.416, 0.133, 0.047, 0.015)
  for (let i = 0; i < 5; i++)
    b.board(p.graphite, 0, 0.526 + i * 0.023, -1.183, 0.393, 0.008, 0.019, 0.003, 0, 0.24)
  b.board(cream, 0, 0.762, -0.945, 0.348, 0.182, 0.208, 0.057, 0, -0.17)
  b.board(black, 0, 0.75, -1.043, 0.313, 0.153, 0.056, 0.022, 0, -0.17)
  b.board(p.nickel, 0, 0.749, -1.063, 0.287, 0.132, 0.037, 0.015, 0, -0.17)
  b.board(black, 0, 0.474, 1.295, 0.242, 0.092, 0.039, 0.014)
  b.board(black, 0, 0.947, -0.413, 0.552, 0.168, 0.194, 0.049, 0, -0.38)
  // Recessed filler neck and knurled cap on the sloping tank shoulder.
  const cap = new Batch()
  cap.pole(black, 0, 0, 0, 0.066, 0.026, 0, 0, 0.061, 36)
  cap.pole(p.nickel, 0, 0.014, 0, 0.06, 0.006, 0, 0, 0.058, 36)
  cap.pole(black, 0, 0.029, 0, 0.048, 0.028, 0, 0, 0.046, 32)
  cap.board(p.graphite, 0, 0.048, 0, 0.077, 0.014, 0.019, 0.005)
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    cap.add(new BoxGeometry(0.008, 0.02, 0.005), black, 0.047 * Math.sin(a), 0.03, 0.047 * Math.cos(a), 0, a)
  }
  const filler = cap.finish(parent, false)
  filler.position.set(-0.175, 0.811, -0.137)
  filler.rotation.x = 0.56
  b.finish(parent)
}

function transfers(parent: Group, p: Palette, { black }: Trim) {
  const b = new Batch()
  const decal = painted(1024, 184, (c) => {
    c.fillStyle = '#efe4bc'
    c.fillRect(0, 0, 1024, 184)
    c.fillStyle = '#231c20'
    c.fillRect(0, 18, 1024, 142)
    c.fillStyle = '#f3dfb3'
    c.font = 'italic 900 130px Arial'
    c.fillText('HALLA', 244, 135)
    c.fillStyle = '#ffad3c'
    c.font = 'italic 900 108px Arial'
    c.fillText('440', 746, 134)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#cf2917', '#ed6b1c', '#ffba3d'][i]
      const x = i * 54
      c.beginPath()
      c.moveTo(x + 9, 160)
      c.lineTo(x + 58, 18)
      c.lineTo(x + 106, 18)
      c.lineTo(x + 58, 160)
      c.fill()
    }
    const rnd = sequence(128)
    for (let i = 0; i < 110; i++) {
      c.fillStyle = i % 2 ? '#93816877' : '#fff3cf4a'
      c.fillRect(rnd() * 1024, rnd() * 184, 1 + 14 * rnd() ** 3, 1.3)
    }
  })
  decal.anisotropy = 8
  const stripe = new SurfaceMaterial({ map: decal, roughness: 0.34 })
  for (const d of signs) {
    // Follow the actual side ribs, including the rolled shoulder above
    // the grille. A flat decal disappears into the cowling at the ends.
    const panels = [
      [-0.241, 0.409, 0.436, 0.893],
      [-0.426, 0.423, 0.459, 0.905],
      [-0.653, 0.418, 0.474, 0.864],
      [-0.846, 0.397, 0.457, 0.801],
    ]
    const g = new PlaneGeometry(1, 1, panels.length - 1, 4)
    const { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const [z, w, low, high] = panels[d > 0 ? i % 4 : 3 - (i % 4)]
      const s = (-0.241 - z) / 0.605
      const h = 0.574 + 0.114 * uv.getY(i) + 0.012 * s
      const curve = Math.abs((2 * (h - low)) / (high - low) - 1)
      const width = w * (1 - 0.0104 * curve) + 0.002
      position.setXYZ(i, d * width, h, z)
      uv.setXY(i, d > 0 ? s : 1 - s, uv.getY(i))
    }
    b.add(g.computeVertexNormals(), stripe, 0, 0, 0)
    for (let i = 0; i < 5; i++) {
      const z = -0.222 + 0.031 * i
      b.board(black, (0.411 - 0.008 * i) * d, 0.641, z, 0.018, 0.153, 0.013, 0.004, -d * 0.26, 0.262)
    }
    for (let i = 0; i < 6; i++) {
      const z = -0.819 + i * 0.044
      b.board(black, 0.245 * d, 0.788 + i * 0.015, z, 0.124, 0.017, 0.029, 0.006, 0, -0.29, d * -0.12)
    }
    for (let j = 0; j < 7; j++) {
      b.pole(p.nickel, d * 0.254, 0.51, 0.052 + 0.187 * j, 0.008, 0.012, 0, half, 0.008, 6)
    }
  }
  b.finish(parent, false)
}

// Each runner pivots on its kingpin. The return loop stays clear of the
// front bumper at full lock. The coil wraps the polished piston rod.
function suspension(parent: Group, p: Palette, { black, red }: Trim, d: number) {
  const b = new Batch()
  b.add(
    cowl(
      [
        [-0.789, 0, 0.288, 0.288],
        [-0.777, 0.056, 0.252, 0.303],
        [-0.746, 0.076, 0.209, 0.245],
        [-0.683, 0.08, 0.126, 0.166],
        [-0.601, 0.083, 0.071, 0.112],
        [-0.482, 0.084, 0.018, 0.059],
        [-0.36, 0.084, 0.001, 0.045],
        [0.352, 0.084, 0.001, 0.045],
        [0.471, 0.079, 0.042, 0.085],
        [0.494, 0, 0.067, 0.067],
      ],
      0.49,
    ),
    black,
    0,
    0,
    0,
  )
  pipe(b, red, 0.015, [
    [0, 0.039, -0.269],
    [0, 0.206, -0.362],
    [0, 0.307, -0.571],
    [0, 0.315, -0.734],
    [0, 0.241, -0.754],
  ])
  pipe(b, p.nickel, 0.008, [
    [0, 0.047, 0.412],
    [0, 0.004, 0.327],
    [0, 0.002, -0.346],
    [0, 0.046, -0.563],
    [0, 0.169, -0.708],
  ])
  b.board(p.graphite, 0, 0.076, 0, 0.089, 0.082, 0.315, 0.018)
  b.pole(p.nickel, 0, 0.104, 0, 0.022, 0.127, 0, half, 0.022, 10)
  b.stick(black, [0, 0.097, 0], [-0.046 * d, 0.357, 0.062], 0.041, 0.036)
  for (const sign of signs) {
    b.stick(p.graphite, [-0.023 * d, 0.161, 0], [-0.193 * d, 0.327, 0.196 * sign], 0.018)
    b.stick(p.nickel, [-0.043 * d, 0.258, 0.015], [-0.171 * d, 0.397, 0.161 * sign], 0.011)
    b.pole(p.nickel, 0, 0.05, sign * 0.219, 0.013, 0.015, 0, 0, 0.013, 6)
  }
  b.stick(p.nickel, [0, 0.118, -0.064], [-0.132 * d, 0.419, -0.029], 0.016)
  b.stick(black, [-0.092 * d, 0.325, -0.041], [-0.14 * d, 0.456, -0.026], 0.032)
  const spring = new PlaneGeometry(1, 1, 6, 80)
  const positions = spring.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const a = ((i % 7) * tau) / 6
    const t = Math.floor(i / 7) / 80
    const x = (0.041 + 0.007 * Math.sin(a)) * Math.cos(8 * tau * t)
    positions.setXYZ(
      i,
      x,
      0.245 * t + 0.007 * Math.cos(a),
      (0.041 + 0.007 * Math.sin(a)) * Math.sin(8 * tau * t),
    )
  }
  b.add(spring.computeVertexNormals(), red, -0.018 * d, 0.151, -0.061, 0.108, 0, d * 0.41)
  const runner = b.finish(parent)
  runner.position.set(d * 0.49, 0, -0.711)
  return runner
}

const axle = 0.183,
  wheelbase = 1.108,
  lap = 2 * wheelbase + tau * axle
const flights = 42
// A link travels at constant arc length, including around each wheel.
// Its lower run moves towards +Z as the sled advances towards -Z.
export function treadPoint(distance: number) {
  let s = ((distance % lap) + lap) % lap
  if (s < wheelbase) return { z: s, y: 0.026, a: 0 }
  s -= wheelbase
  if (s < Math.PI * axle) {
    const a = s / axle
    return { z: wheelbase + axle * Math.sin(a), y: 0.026 + axle * (1 - Math.cos(a)), a }
  }
  s -= Math.PI * axle
  if (s < wheelbase) return { z: wheelbase - s, y: 0.026 + 2 * axle, a: Math.PI }
  const a = (s - wheelbase) / axle + Math.PI
  return { z: axle * Math.sin(a), y: 0.026 + axle * (1 - Math.cos(a)), a }
}

function undercarriage(parent: Group, p: Palette, { black, red }: Trim) {
  const b = new Batch()
  for (const z of [0, wheelbase]) {
    b.pole(black, 0, 0.209, z, 0.169, 0.361, 0, half, 0.169, 28)
    b.pole(p.graphite, 0, 0.209, z, 0.136, 0.372, 0, half, 0.136, 24)
    b.pole(red, 0, 0.209, z, 0.104, 0.378, 0, half, 0.104, 24)
    b.pole(p.nickel, 0, 0.209, z, 0.034, 0.41, 0, half, 0.034, 10)
    for (let i = 0; i < 7; i++)
      b.pole(
        black,
        0,
        0.209 + 0.073 * Math.cos((tau * i) / 7),
        z + 0.073 * Math.sin((tau * i) / 7),
        0.022,
        0.383,
        0,
        half,
        0.022,
        10,
      )
  }
  for (let i = 0; i < 4; i++) {
    const z = 0.238 + 0.211 * i
    b.pole(black, 0, 0.131, z, 0.086, 0.346, 0, half, 0.086, 20)
    b.pole(p.nickel, 0, 0.131, z, 0.054, 0.362, 0, half, 0.054, 18)
    b.pole(p.graphite, 0, 0.131, z, 0.039, 0.382, 0, half, 0.039, 10)
    b.stick(p.graphite, [-0.124, 0.13, z], [0.018, 0.356, z - 0.157], 0.035)
  }
  for (const d of signs) {
    b.board(p.graphite, d * 0.188, 0.142, 0.56, 0.021, 0.048, 0.813, 0.011)
    b.stick(red, [d * 0.152, 0.127, 0.23], [d * 0.152, 0.356, 0.52], 0.021)
    b.stick(red, [d * 0.152, 0.127, 0.89], [d * 0.152, 0.356, 0.6], 0.021)
    b.stick(p.nickel, [d * 0.063, 0.289, 0.63], [d * 0.063, 0.345, 0.83], 0.021)
  }
  b.finish(parent, false)
  b.add(new BoxGeometry(0.406, 0.024, 0.0795), black, 0, 0, 0)
  for (const d of signs) {
    b.add(new BoxGeometry(0.18, 0.025, 0.021), black, d * 0.11, -0.014, 0, 0, -0.19 * d)
    b.add(new BoxGeometry(0.026, 0.017, 0.046), black, d * 0.128, 0.017, 0)
  }
  b.add(new BoxGeometry(0.044, 0.022, 0.034), black, 0, -0.013, 0)
  const link = b.finish(new Group(), false).children[0] as Mesh
  const shoes = new InstancedMesh(link.geometry, black, flights)
  shoes.bounds = { center: new Vector3(0, 0.209, wheelbase * 0.5), radius: 0.813 }
  shoes.receiveShadow = true
  parent.add(shoes)
  const matrix = new Matrix4()
  let travel = NaN
  return (s: number) => {
    if (s === travel) return
    travel = s
    const e = matrix.elements
    for (let i = 0; i < flights; i++) {
      const { z, y, a } = treadPoint(s + (i * lap) / flights)
      e[5] = e[10] = Math.cos(a)
      e[6] = -Math.sin(a)
      e[9] = -e[6]
      shoes.setMatrixAt(i, matrix.setPosition(0, y, z))
    }
    shoes.instanceMatrix.needsUpdate = true
  }
}

const sweep = 4.62
function dialMap(tach: boolean) {
  const map = painted(384, 384, (c) => {
    c.translate(192, 192)
    const fade = c.createRadialGradient(-37, -74, 12, 0, 0, 200)
    fade.addColorStop(0, '#343943')
    fade.addColorStop(0.84, '#12191c')
    fade.addColorStop(1, '#040707')
    c.fillStyle = fade
    c.fillRect(-192, -192, 384, 384)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const marks = tach ? 40 : 50
    for (let i = 0; i <= marks; i++) {
      const a = sweep * (i / marks - 0.5),
        long = i % 5 === 0
      c.save()
      c.rotate(a)
      c.fillStyle = tach && i >= 34 ? '#f45424' : '#fff4d6'
      c.fillRect(long ? -3 : -1.5, -175, long ? 6 : 3, long ? 27 : 13)
      c.translate(0, -127)
      c.rotate(-a)
      c.font = 'bold 25px Arial'
      if (long) c.fillText(String((i / 5) * (tach ? 1 : 10)), 0, 0)
      c.restore()
    }
    c.fillStyle = '#ffe5b5'
    c.font = 'bold italic 24px Arial'
    c.fillText(tach ? '× 1000' : 'km/h', 0, 63)
    c.font = 'bold 18px Arial'
    c.fillStyle = '#cbbba5'
    c.fillText(tach ? 'r/min' : 'HALLA', 0, tach ? 93 : -61)
    if (!tach) {
      c.fillStyle = '#050508'
      c.fillRect(-75, 91, 150, 41)
      c.font = 'bold 32px monospace'
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i < 5 ? '#fff2da' : '#ed7333'
        c.fillText('024836'[i], -60 + i * 24, 113)
      }
    } else {
      c.fillStyle = '#e04e2b'
      c.font = '900 italic 45px Arial'
      c.fillText('440', 0, -57)
    }
  })
  const face = new SurfaceMaterial({ map, roughness: 0.61, emissive: '#fff3cf' })
  face.emissiveMap = map
  return face
}

function instruments(parent: Group, p: Palette, { black, red }: Trim) {
  const b = new Batch(),
    dash = new Group()
  dash.position.set(0, 1.088, -0.371)
  dash.rotation.x = -0.537
  parent.add(dash)
  const lens = new SurfaceMaterial({
    color: '#9bc5d4',
    metalness: 0.28,
    roughness: 0.138,
    transparent: true,
    opacity: 0.097,
    depthWrite: false,
    side: DoubleSide,
  })
  const enamel = new SurfaceMaterial({ color: '#df501d', emissive: '#fe3907', roughness: 0.26 })
  const needles: Group[] = [],
    faces: SurfaceMaterial[] = []
  b.add(new RoundedBoxGeometry(0.48, 0.239, 0.092, 3, 0.041), black, 0, -0.013, -0.084)
  b.add(new RoundedBoxGeometry(0.461, 0.225, 0.018, 2, 0.009), p.graphite, 0, -0.013, -0.035)
  for (const d of signs) {
    const x = d * 0.108
    b.pole(black, x, 0, -0.012, 0.099, 0.049, half, 0, 0.097, 52)
    b.add(new TorusGeometry(0.091, 0.006, 8, 52), p.nickel, x, 0, 0.013)
    b.add(new TorusGeometry(0.084, 0.003, 7, 44), black, x, 0, 0.012)
    const face = dialMap(d > 0)
    faces.push(face)
    b.add(new CircleGeometry(0.087, 48), face, x, 0, 0.013)
    b.add(new CircleGeometry(0.086, 48), lens, x, 0, 0.021)
    const n = new Batch()
    n.board(enamel, 0, 0.024, 0, 0.005, 0.094, 0.002, 0.0006)
    n.board(p.enamel, 0, 0.059, 0.0011, 0.003, 0.027, 0.0004, 0.0001)
    n.pole(p.nickel, 0, 0, 0.0008, 0.009, 0.003, half, 0, 0.009, 20)
    n.pole(black, 0, 0, 0.0023, 0.006, 0.002, half, 0, 0.006, 18)
    const needle = n.finish(dash, false)
    needle.position.set(x, 0, 0.016)
    needles.push(needle)
    for (const y of [-0.087, 0.067]) {
      b.pole(p.nickel, d * 0.207, y, -0.024, 0.007, 0.007, half, 0, 0.007, 10)
      b.add(new BoxGeometry(0.009, 0.0016, 0.001), black, d * 0.207, y, -0.02, 0, 0, d * 0.46)
    }
  }
  const indicator = new SurfaceMaterial({ color: '#265b40', emissive: '#7fff96' })
  for (let j = 0; j < 2; j++) {
    const y = 0.043 + j * 0.027
    b.pole(p.nickel, 0, y, -0.023, 0.01, 0.007, half)
    b.pole(j === 0 ? indicator : red, 0, y, -0.018, 0.008, 0.008, half)
  }
  b.finish(dash, false)
  // A single bent smoked shield. Both edges return to the cowl instead
  // of ending in the rider's blind spots as the bars turn.
  const shield = new PlaneGeometry(1, 1, 32, 8)
  const points: Point[] = []
  const pos = shield.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const s = (i % 33) / 16 - 1,
      u = Math.floor(i / 33) / 8
    const h = 1 - u
    const x = s * (0.397 - 0.062 * h)
    const y = 0.828 + h * (0.494 - 0.137 * s ** 4)
    const z = -0.698 + 0.361 * h + 0.238 * s * s * (1 - 0.379 * h)
    pos.setXYZ(i, x, y, z)
    if (i <= 32 && i % 2 === 0) points.push([x, y, z])
  }
  const smoke = lens.clone()
  smoke.color.set('#395965')
  smoke.opacity = 0.202
  b.add(shield.computeVertexNormals(), smoke, 0, 0, 0)
  pipe(b, black, 0.006, points, 38)
  for (const d of signs) {
    pipe(b, black, 0.007, [
      [0.397 * d, 0.828, -0.46],
      [0.366 * d, 1.007, -0.325],
      [0.335 * d, 1.185, -0.189],
    ])
    for (let j = 0; j < 3; j++)
      b.pole(p.nickel, d * (0.377 - j * 0.003), 0.848 + 0.02 * j, -0.45 + 0.018 * j, 0.009, 0.009, half)
  }
  b.finish(parent, false)
  let revs = 0
  return (s: Sled, dt: number, t: number, running: boolean) => {
    const gas = Math.abs(s.throttle)
    const load = Math.min(1, Math.abs(s.speed) / 20)
    const idle = 1.29 + 0.076 * Math.sin(t * 17) + 0.041 * Math.sin(t * 27)
    const target = running ? Math.min(7.65, idle + gas * 4.1 + load * 2.03) : 0
    revs += (target - revs) * (1 - Math.exp(-dt * (target > revs ? 13 : 6)))
    needles[0].rotation.z = sweep * (0.5 - Math.min(1, Math.abs(s.speed) * 0.036))
    needles[1].rotation.z = sweep * (0.5 - revs * 0.125)
    for (const face of faces) face.emissiveIntensity = running ? 0.93 : 0
    indicator.emissiveIntensity = running ? 2.1 : 0
    enamel.emissiveIntensity = running ? 1.75 : 0
  }
}

function handlebar(parent: Group, p: Palette, { black, red }: Trim) {
  const b = new Batch()
  const y = 1.138,
    z = -0.184
  b.stick(p.graphite, [0, 0.846, z - 0.096], [0, 1.039, z], 0.038)
  b.finish(parent)
  for (const d of signs) {
    pipe(b, p.nickel, 0.016, [
      [0, -0.11, 0],
      [0.114 * d, -0.104, 0],
      [0.197 * d, -0.011, -0.021],
      [0.238 * d, 0, 0],
      [0.395 * d, 0, 0],
    ])
    b.board(black, d * 0.218, 0.002, 0, 0.055, 0.064, 0.07, 0.013)
    b.board(red, d * 0.214, 0.026, 0.033, 0.026, 0.023, 0.014, 0.005)
    b.board(p.nickel, d * 0.209, -0.003, 0.036, 0.021, 0.01, 0.006, 0.003)
    b.pole(black, d * 0.314, 0, 0, 0.017, 0.143, 0, half, 0.017, 18)
    for (let j = 0; j < 18; j++)
      b.pole(black, d * (0.251 + 0.0076 * j), 0, 0, 0.0187, 0.0024, 0, half, 0.0187, 12)
    b.pole(black, d * 0.247, 0, 0, 0.027, 0.005, 0, half, 0.027, 18)
    b.pole(p.nickel, d * 0.389, 0, 0, 0.02, 0.009, 0, half, 0.02, 16)
    b.pole(black, d * 0.395, 0, 0, 0.015, 0.007, 0, half, 0.015, 16)
    b.pole(p.graphite, d * 0.057, -0.112, 0, 0.024, 0.037, 0, half)
    b.pole(p.nickel, d * 0.057, -0.085, 0, 0.009, 0.011, 0, 0, 0.009, 6)
    pipe(b, black, 0.004, [
      [d * 0.21, -0.021, -0.006],
      [d * 0.143, -0.106, -0.044],
      [d * 0.061, -0.146, -0.046],
      [d * 0.031, -0.175, -0.025],
    ])
  }
  const bars = b.finish(parent)
  bars.position.set(0, y, z)
  pipe(b, p.nickel, 0.006, [
    [0, 0, 0],
    [-0.03, 0.002, -0.056],
    [-0.104, 0.003, -0.062],
    [-0.152, 0.004, -0.041],
  ])
  b.oval(p.nickel, -0.154, 0.004, -0.041, 0.011, 0.011, 0.011)
  const brake = b.finish(bars, false)
  brake.position.set(-0.221, 0.003, -0.004)
  b.board(black, 0.032, 0, 0.014, 0.073, 0.037, 0.013, 0.004)
  const lever = b.finish(bars, false)
  lever.position.set(0.22, -0.029, 0.003)
  const shoulders = new Group()
  // A bike-local skeleton lets the rider look around without dislodging
  // either grip, even at full steering lock or on a side slope.
  shoulders.position.set(0, 1.5, 0.37)
  shoulders.visible = false
  parent.add(shoulders)
  const { left, right } = hands(shoulders, p)
  shoulders.traverse((o) => o.layers.set(1))
  const arms = [left, right]
  let since = 0,
    last = 0
  return (s: Sled, riding: boolean, photo: boolean, t: number) => {
    // The hands reach for the bars once the rider is in the saddle.
    since = riding ? since + Math.min(0.1, Math.max(0, t - last)) : 0
    last = t
    const settled = smooth(0.35, 0.75, since)
    const turn = clamp(s.steer, -0.55, 0.55)
    bars.rotation.y = turn
    brake.rotation.y = 0.226 * s.brake
    lever.rotation.y = Math.abs(s.throttle) * 0.526
    shoulders.visible = settled > 0 && !photo
    if (!shoulders.visible) return
    for (let i = 0; i < 2; i++) {
      const d = signs[i],
        hand = arms[i]
      const effort = i ? Math.abs(s.throttle) : s.brake
      const pulse = 0.002 * Math.sin(36 * t) + 0.005 * effort
      hand.elbowOffset.set(
        0.034 * d - 0.036 * turn,
        -0.036 + 0.023 * s.brake,
        0.12 + 0.06 * d * turn - 0.053 * s.brake,
      )
      hand.hold(
        [
          d * 0.318 * Math.cos(turn),
          y - 1.5 - 0.35 * (1 - settled),
          z - 0.37 - d * 0.318 * Math.sin(turn) + 0.3 * (1 - settled),
        ],
        [i ? 0.14 - 0.262 * effort : 0.112 + 0.058 * effort, turn, d * half],
        0.082 - pulse,
        0.139 + 0.029 * effort,
        i ? -0.039 * effort : 0.052 * effort,
        1,
        'lever',
        0.955,
      )
    }
  }
}

function lamps(scene: Scene, parent: Group, p: Palette) {
  const b = new Batch()
  const front = new SurfaceMaterial({
    color: '#eef7f6',
    roughness: 0.15,
    metalness: 0.21,
    emissive: '#ffe9c0',
  })
  const tail = new SurfaceMaterial({ color: '#a00702', roughness: 0.21, emissive: '#ff2713' })
  b.board(front, 0, 0.748, -1.081, 0.269, 0.11, 0.027, 0.012, 0, -0.17)
  for (let i = -9; i <= 9; i++) {
    b.add(new CylinderGeometry(0.002, 0.002, 0.097, 5), front, i * 0.0135, 0.747, -1.095, -0.17)
  }
  b.board(tail, 0, 0.475, 1.317, 0.214, 0.063, 0.026, 0.011)
  for (const d of signs) b.pole(p.nickel, 0.097 * d, 0.475, 1.332, 0.004, 0.004, half, 0, 0.004, 8)
  b.finish(parent, false)
  const halo = glow(parent, 0, 0.748, -1.123, 1.13, 0.73, 0xffeac8)
  const rear = glow(parent, 0, 0.477, 1.361, 0.58, 0.33, 0xff310c)
  const bulb = light(parent, 0, 0.568, -2.47, 6, 5.8, 0xffe6be)
  bulb.radius = 0.79
  bulb.visible = halo.visible = rear.visible = false
  // A dipped beam with a stepped cutoff and a broad penumbra. Project
  // the mask down onto the snow mesh instead of drawing a cone in air.
  const map = painted(256, 256, (c) => {
    for (let row = 0; row < 256; row++) {
      const k = row / 255
      const fade = Math.min(1, k * 7) * (1 - k * k) ** 2
      const g = c.createLinearGradient(0, 0, 256, 0)
      for (const [stop, gain] of [
        [0, 0],
        [0.09, 0.07],
        [0.24, 0.42],
        [0.45, 0.69],
        [0.54, 0.97],
        [0.72, 0.58],
        [0.92, 0.08],
        [1, 0],
      ]) {
        g.addColorStop(stop, 'rgba(255,233,184,' + gain * fade + ')')
      }
      c.fillStyle = g
      c.fillRect(0, row, 256, 1)
    }
  })
  const spill = new UnlitMaterial({
    map,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    opacity: 0.64,
    blending: AdditiveBlending,
  })
  // Wind drifts are finer than this grid. Test the sheet a hand's width
  // nearer to the lens, so no crest of snow can cut a hole into the light.
  spill.customize = (s) => {
    s.vertexShader = s.vertexShader.replace(
      'gl_Position=projectionMatrix*view;',
      `vec4 near=projectionMatrix*vec4(view.xyz*(1.-min(.4,.55/length(view.xyz))),1.);
      gl_Position=projectionMatrix*view;
      gl_Position.z=near.z/near.w*gl_Position.w;`,
    )
  }
  const patch = new PlaneGeometry(1, 1, 16, 34)
  const beam = new Mesh(patch, spill)
  beam.visible = false
  beam.frustumCulled = false
  scene.add(beam)
  const { position, uv } = patch.attributes
  let px = NaN,
    pz = NaN,
    yaw = NaN
  return (s: Sled, running: boolean) => {
    front.emissiveIntensity = running ? 6 : 0.015
    tail.emissiveIntensity = running ? 0.85 + s.brake * 3.5 : 0
    halo.visible = rear.visible = beam.visible = bulb.visible = running
    if (!running) return
    rear.material.opacity = 0.27 + 0.41 * s.brake
    if (s.x === px && s.z === pz && s.yaw === yaw) return
    px = s.x
    pz = s.z
    yaw = s.yaw
    const sin = Math.sin(s.yaw),
      cos = Math.cos(s.yaw)
    for (let i = 0; i < position.count; i++) {
      const t = 1 - uv.getY(i)
      const forward = 1.71 + 12.5 * t
      const x = (uv.getX(i) - 0.5) * (0.94 + 0.81 * forward)
      const wx = s.x + cos * x - forward * sin
      const wz = s.z - sin * x - forward * cos
      position.setXYZ(i, wx, floor(wx, wz) + drifts(wx, wz) + 0.03, wz)
    }
    position.needsUpdate = true
  }
}

// The moving machine only casts into the actor pass. Leaving it in the
// static sun cache would permanently bake its shadow in the parking spot.
export function snowmobile(scene: Scene, p: Palette, camera: PerspectiveCamera) {
  const root = new Group(),
    body = new Group()
  root.add(body)
  const trim = shell(p)
  chassis(body, p, trim)
  const skis = signs.map((d) => suspension(root, p, trim, d))
  const lights = lamps(scene, body, p)
  const tread = undercarriage(root, p, trim)
  const steering = handlebar(body, p, trim)
  const gauges = instruments(body, p, trim)
  transfers(body, p, trim)
  scene.add(root)
  root.traverse((o) => {
    if (o instanceof Mesh && o.castShadow) {
      o.castShadow = false
      o.dynamicShadow = true
    }
  })
  let lastDistance = NaN,
    wasRiding = false,
    wasNear = true
  const update = (s: Sled, t: number, dt: number, riding: boolean, photo = false) => {
    const dx = camera.position.x - s.x,
      dz = camera.position.z - s.z
    const near = riding || dx * dx + dz * dz < 85 * 85
    root.visible = near
    if (!near) {
      if (wasRiding) lights(s, false)
      wasNear = false
      wasRiding = false
      return
    }
    root.position.set(s.x, s.y, s.z)
    root.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ')
    const moving = riding ? Math.min(1, Math.abs(s.speed) * 0.14) : 0
    const burble = riding ? 0.0012 * Math.sin(59 * t) + 0.0006 * Math.sin(85 * t) : 0
    body.position.y = burble - 0.007 * moving
    body.rotation.x = burble * 0.9 + 0.009 * Math.abs(s.throttle) - 0.017 * s.brake
    for (let i = 0; i < 2; i++) {
      const runner = skis[i],
        d = signs[i]
      runner.rotation.y = s.steer * (1 - 0.154 * s.steer * d)
      runner.rotation.x = 0.017 * moving * Math.cos(s.distance * 4.53 + d)
      runner.position.y = 0.007 * moving * Math.sin(s.distance * 5.084 + d) + 0.006 * d * s.steer
    }
    if (s.distance !== lastDistance || !wasNear) tread(s.distance)
    lights(s, riding)
    steering(s, riding, photo, t)
    gauges(s, dt, t, riding)
    lastDistance = s.distance
    wasRiding = riding
    wasNear = true
  }
  return Object.assign(update, { body })
}
