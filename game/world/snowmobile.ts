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
  LatheGeometry,
  Matrix4,
  Mesh,
  PlaneGeometry,
  RoundedBoxGeometry,
  SurfaceMaterial,
  TorusGeometry,
  TubeGeometry,
  UnlitMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type Texture,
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

const bonnet: Rib[] = [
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
]
// The height of the pressed bonnet, for what lies on it.
function onBonnet(x: number, z: number) {
  const i = clamp(bonnet.findIndex((r) => r[0] > z), 1, bonnet.length - 1)
  const lo = bonnet[i - 1],
    hi = bonnet[i]
  const f = clamp((z - lo[0]) / (hi[0] - lo[0]), 0, 1)
  const [, w, base, top] = lo.map((v, k) => v + (hi[k] - v) * f)
  const side = Math.min(1, Math.abs(x) / w) ** (1 / 0.395)
  return base + (0.5 + 0.5 * Math.sqrt(1 - side * side) ** 0.395) * (top - base)
}
// A sheet laid over the bonnet, from its front edge towards the seat.
function overlay(x0: number, x1: number, z0: number, z1: number, lift: number, bulge = 0) {
  const g = new PlaneGeometry(1, 1, 12, 20)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const x = x0 + (x1 - x0) * u,
      z = z1 + (z0 - z1) * v
    const soft = Math.min(1, 7 * Math.min(u, 1 - u, 1.6 * v, 1.6 - 1.6 * v))
    position.setXYZ(i, x, onBonnet(x, z) + lift + bulge * Math.sqrt(soft), z)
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
      bonnet,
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
  // A padded cover for the knees and the lines that frame it.
  b.add(overlay(-0.082, 0.082, -0.36, -0.035, -0.002, 0.011), vinyl, 0, 0, 0)
  for (const d of signs) {
    b.add(overlay(d * 0.096 - 0.005, d * 0.096 + 0.005, -0.4, -0.022, 0.0042), cream, 0, 0, 0)
    pipe(b, cream, 0.0014, [-0.33, -0.25, -0.17, -0.1, -0.05].map((z): Point => [d * 0.066, onBonnet(d * 0.066, z) + 0.0093, z]), 20)
  }
  const label = painted(512, 220, (c) => {
    c.fillStyle = '#efe4bc'
    c.fillRect(0, 0, 512, 220)
    c.strokeStyle = c.fillStyle = '#231c20'
    c.lineWidth = 7
    c.strokeRect(12, 12, 488, 196)
    c.textAlign = 'center'
    c.font = '900 62px Arial'
    c.fillText('BENSIINI', 256, 92)
    c.font = '700 36px Arial'
    c.fillText('ÖLJYÄ 2 %  ·  25 L', 256, 158)
  })
  label.anisotropy = 8
  b.add(overlay(0.135, 0.235, -0.165, -0.105, 0.003), new SurfaceMaterial({ map: label, roughness: 0.4 }), 0, 0, 0)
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
const dialX = 0.123,
  dialY = 0.026
// Printed dials under domed glass, lit from behind through their figures.
function lit(map: Texture, tint = '#fff0cd') {
  const face = new SurfaceMaterial({ map, roughness: 0.58, emissive: tint })
  face.emissiveMap = map
  return face
}
function dialMap(tach: boolean) {
  return painted(768, 768, (c) => {
    c.translate(384, 384)
    c.scale(2, 2)
    const fade = c.createRadialGradient(-20, -60, 10, 0, 0, 200)
    fade.addColorStop(0, '#1d2226')
    fade.addColorStop(0.75, '#0d1113')
    fade.addColorStop(1, '#040506')
    c.fillStyle = fade
    c.fillRect(-192, -192, 384, 384)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    // A fine ring carries the scale, with the red range of the engine on it.
    const at = (f: number) => sweep * (f - 0.5) - Math.PI / 2
    c.lineWidth = 2
    c.strokeStyle = '#c9bd9f'
    c.beginPath()
    c.arc(0, 0, 176, at(0), at(1))
    c.stroke()
    if (tach) {
      c.lineWidth = 13
      c.strokeStyle = '#d8371c'
      c.beginPath()
      c.arc(0, 0, 168, at(0.86), at(1))
      c.stroke()
    }
    const marks = tach ? 40 : 50
    for (let i = 0; i <= marks; i++) {
      const a = sweep * (i / marks - 0.5),
        long = i % 5 === 0
      c.save()
      c.rotate(a)
      c.fillStyle = '#fbf0d4'
      c.fillRect(long ? -2.8 : -1.1, -175, long ? 5.6 : 2.2, long ? 25 : 12)
      c.translate(0, -126)
      c.rotate(-a)
      if (long) {
        // Every other figure of the speed stands larger, as on a real dial.
        const big = tach || i % 10 === 0
        c.fillStyle = tach && i >= 35 ? '#ff6a45' : big ? '#fbf0d4' : '#b9b09a'
        c.font = big ? '600 31px "Arial Narrow", Arial' : '600 19px "Arial Narrow", Arial'
        c.fillText(String((i / 5) * (tach ? 1 : 10)), 0, 0)
      }
      c.restore()
    }
    c.fillStyle = '#d9ceb4'
    c.font = '600 17px Arial'
    c.fillText(tach ? 'r/min × 1000' : 'km/h', 0, tach ? 70 : 60)
    c.fillStyle = tach ? '#e8552c' : '#efe4c8'
    c.font = tach ? 'italic 900 40px Arial' : 'italic 900 25px Arial'
    c.fillText(tach ? '440' : 'HALLA', 0, -58)
  })
}
function fuelMap() {
  return painted(256, 256, (c) => {
    c.fillStyle = '#0b0f11'
    c.fillRect(0, 0, 256, 256)
    c.translate(128, 160)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let i = 0; i <= 4; i++) {
      c.save()
      c.rotate((i / 4 - 0.5) * 1.9)
      c.fillStyle = i ? '#fbf0d4' : '#ef4a25'
      c.fillRect(-4, -112, 8, i % 2 ? 16 : 27)
      c.restore()
    }
    c.font = '700 40px Arial'
    c.fillStyle = '#ef4a25'
    c.fillText('E', -62, -16)
    c.fillStyle = '#fbf0d4'
    c.fillText('F', 62, -16)
    c.font = '700 25px Arial'
    c.fillStyle = '#b9b09a'
    c.fillText('BENSA', 0, 52)
  })
}
// The odometer turns its last wheel every hundred metres.
function mileage() {
  let pen!: CanvasRenderingContext2D
  const map = painted(264, 64, (c) => (pen = c))
  let shown = -1
  const show = (metres: number) => {
    const count = 24836 + Math.floor(Math.abs(metres) / 100)
    if (count === shown) return
    shown = count
    const text = String(count).padStart(6, '0')
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    for (let i = 0; i < 6; i++) {
      const wheel = pen.createLinearGradient(0, 0, 0, 64)
      const last = i === 5
      wheel.addColorStop(0, last ? '#5a1408' : '#030303')
      wheel.addColorStop(0.5, last ? '#c8401d' : '#24262a')
      wheel.addColorStop(1, last ? '#5a1408' : '#030303')
      pen.fillStyle = wheel
      pen.fillRect(i * 44, 0, 44, 64)
      pen.fillStyle = '#000'
      pen.fillRect(i * 44, 0, 2, 64)
      pen.fillStyle = '#fbf0d4'
      pen.font = '600 45px "Arial Narrow", Arial'
      pen.fillText(text[i], i * 44 + 23, 34)
    }
    map.needsUpdate = true
  }
  show(0)
  return { map, show }
}

// The outline of the instrument pod. Its upper edge arches over both dials.
const podWide = 0.252
function podEdge(a: number, scale: number, drop = 0): [number, number] {
  const round = (u: number) => Math.sign(u) * Math.abs(u) ** 0.42
  const x = podWide * round(Math.sin(a))
  const up = Math.cos(a) > 0
  const brow = up ? 0.021 * Math.exp(-(((Math.abs(x) - dialX) / 0.062) ** 2)) * round(Math.cos(a)) : 0
  const y = (up ? 0.112 : 0.131) * round(Math.cos(a)) + brow
  // Shoulders narrow a little towards the bottom, clear of the bars.
  const taper = 1 - 0.07 * clamp(-y / 0.13, 0, 1)
  return [x * taper * scale, y * scale - drop]
}
function pod() {
  // From the bonnet to the rolled lip, over it and back down to the plate.
  const rings: [number, number, number][] = [
    [-0.25, 1.16, 0.04],
    [-0.17, 1.12, 0.019],
    [-0.09, 1.07, 0.006],
    [-0.02, 1.03, 0],
    [0.012, 1.012, 0],
    [0.024, 0.99, 0],
    [0.026, 0.968, 0],
    [0.02, 0.95, 0],
    [-0.012, 0.935, 0],
  ]
  const n = 96
  const g = new PlaneGeometry(1, 1, n, rings.length - 1)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const [z, scale, drop] = rings[Math.floor(i / (n + 1))]
    const [x, y] = podEdge(uv.getX(i) * tau, scale, drop)
    position.setXYZ(i, x, y, z)
    uv.setXY(i, uv.getX(i) * 5, z * 3)
  }
  return g.computeVertexNormals()
}
// The plate behind the lip, printed with a key line and the names of the
// controls. It takes its picture from its position.
const plateWide = 0.5,
  plateHigh = 0.27
function plate() {
  const n = 96
  const g = new PlaneGeometry(1, 1, n, 1)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, y] = i > n ? [0, 0] : podEdge(uv.getX(i) * tau, 0.938)
    position.setXYZ(i, x, y, -0.01)
    uv.setXY(i, x / plateWide + 0.5, y / plateHigh + 0.5)
  }
  return g.computeVertexNormals()
}
const controls = [
  [-0.166, 'RYYPPY'],
  [-0.088, 'VALOT'],
  [0, 'VIRTA'],
  [0.088, 'LÄMPÖ'],
  [0.166, '12 V'],
] as const
const controlY = -0.0855
function plateMap() {
  return painted(1024, 553, (c) => {
    const px = (x: number) => (x / plateWide + 0.5) * 1024,
      py = (y: number) => (0.5 - y / plateHigh) * 553
    const base = c.createLinearGradient(0, 0, 0, 553)
    base.addColorStop(0, '#2b2d31')
    base.addColorStop(1, '#1d1f22')
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 553)
    // Crinkle paint: no two specks alike.
    const r = sequence(517)
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? '#ffffff0d' : '#00000026'
      c.fillRect(r() * 1024, r() * 553, 1 + 2 * r(), 1 + 2 * r())
    }
    // A brushed strip carries the switches.
    const top = py(controlY + 0.0165),
      high = py(controlY - 0.0345) - top
    const metal = c.createLinearGradient(0, top, 0, top + high)
    metal.addColorStop(0, '#a5a39d')
    metal.addColorStop(0.5, '#c4c1b9')
    metal.addColorStop(1, '#8d8b86')
    c.fillStyle = metal
    c.fillRect(px(-0.214), top, px(0.214) - px(-0.214), high)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = r() < 0.5 ? '#ffffff20' : '#33302b1c'
      c.fillRect(px(-0.214) + r() * 500, top + r() * high, 120 + r() * 250, 1)
    }
    c.fillStyle = '#d8371c'
    c.fillRect(px(-0.214), top - 7, px(0.214) - px(-0.214), 4)
    c.fillStyle = '#26211d'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 17px Arial'
    for (const [x, name] of controls) c.fillText(name, px(x), py(controlY - 0.0275))
  })
}

function instruments(parent: Group, p: Palette, { black, red, cream }: Trim) {
  const b = new Batch(),
    dash = new Group()
  dash.position.set(0, 1.082, -0.371)
  dash.rotation.x = -0.537
  parent.add(dash)
  const lens = new SurfaceMaterial({
    color: '#9bc5d4',
    metalness: 0.28,
    roughness: 0.1,
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    side: DoubleSide,
  })
  const enamel = new SurfaceMaterial({ color: '#f25a1f', emissive: '#fe3907', roughness: 0.26 })
  const lamp = (color: string, emissive: string) => new SurfaceMaterial({ color, emissive, roughness: 0.2 })
  const go = lamp('#1c4a31', '#6dff8b'),
    beam = lamp('#1c3158', '#5a9bff'),
    oil = lamp('#54150e', '#ff3a1c')
  const needles: Group[] = [],
    faces: SurfaceMaterial[] = []
  b.add(pod(), black, 0, 0, 0)
  const sheet = plateMap()
  sheet.anisotropy = 8
  b.add(plate(), new SurfaceMaterial({ map: sheet, roughness: 0.6, metalness: 0.12 }), 0, 0, 0)
  // A turned ring, its dark throat and the dial at the bottom of it.
  const well = (x: number, y: number, r: number, map: Texture) => {
    const s = r / 0.084
    const around = (m: Mat, profile: [number, number][]) =>
      b.add(new LatheGeometry(profile.map(([u, v]) => new Vector2(u * s, v)), 56), m, x, y, 0, half)
    around(p.nickel, [
      [0.0965, -0.011],
      [0.0965, 0.007],
      [0.094, 0.0112],
      [0.0905, 0.0122],
      [0.0875, 0.0105],
      [0.0865, 0.007],
    ])
    around(black, [
      [0.0868, 0.0078],
      [0.0852, 0.0072],
      [0.0838, -0.0085],
    ])
    around(lens, [
      [0.0866, 0.0072],
      [0.07, 0.0096],
      [0.045, 0.0114],
      [0.0001, 0.0124],
    ])
    map.anisotropy = 8
    const face = lit(map)
    faces.push(face)
    b.add(new CircleGeometry(r * 1.002, 56), face, x, y, -0.0085)
  }
  const pointer = (x: number, y: number, long: number, wide: number) => {
    const n = new Batch()
    n.board(enamel, 0, long * 0.36, 0, wide, long * 1.12, 0.0016, 0.0005)
    n.pole(black, 0, 0, 0.0014, wide * 2.1, 0.0052, half, 0, wide * 1.9, 24)
    n.pole(p.nickel, 0, 0, 0.0042, wide * 0.8, 0.0012, half, 0, wide * 0.8, 14)
    const needle = n.finish(dash, false)
    needle.position.set(x, y, -0.004)
    needles.push(needle)
  }
  well(-dialX, dialY, 0.084, dialMap(false))
  well(dialX, dialY, 0.084, dialMap(true))
  well(0, 0.066, 0.027, fuelMap())
  pointer(-dialX, dialY, 0.071, 0.0042)
  pointer(dialX, dialY, 0.071, 0.0042)
  pointer(0, 0.0592, 0.0195, 0.002)
  const odometer = mileage()
  const wheels = lit(odometer.map)
  faces.push(wheels)
  b.board(black, -dialX, dialY - 0.047, -0.0078, 0.053, 0.0165, 0.0016, 0.0006)
  b.add(new PlaneGeometry(0.0495, 0.012), wheels, -dialX, dialY - 0.047, -0.0068)
  for (const [i, m] of [oil, go, beam].entries()) {
    const y = 0.022 - 0.021 * i
    b.pole(p.nickel, 0, y, -0.007, 0.0082, 0.007, half, 0, 0.0078, 22)
    b.oval(m, 0, y, -0.0035, 0.0062, 0.0062, 0.0035, 14)
  }
  // Choke, light switch, ignition key, heated grips and the socket.
  const [choke, valot, key, heat, volts] = controls.map(([x]) => x)
  const nut = (x: number) => b.pole(p.nickel, x, controlY, -0.0055, 0.0112, 0.007, half, 0, 0.0104, 6)
  nut(choke)
  b.pole(p.nickel, choke, controlY, 0.004, 0.0036, 0.02, half)
  b.pole(black, choke, controlY, 0.0165, 0.0135, 0.009, half, 0, 0.0115, 26)
  for (const x of [valot, heat]) {
    nut(x)
    const up = x === valot ? 1 : -1
    b.stick(p.nickel, [x, controlY, -0.002], [x, controlY + 0.0075 * up, 0.0165], 0.0022, 0.0034, 12)
    b.oval(p.nickel, x, controlY + 0.0077 * up, 0.017, 0.0037, 0.0037, 0.0037, 10)
  }
  b.pole(p.nickel, key, controlY, -0.005, 0.0145, 0.009, half, 0, 0.0135, 30)
  b.pole(black, key, controlY, 0, 0.0085, 0.003, half, 0, 0.0085, 24)
  b.board(p.nickel, key, controlY, 0.009, 0.0032, 0.007, 0.017, 0.001)
  b.board(black, key, controlY + 0.002, 0.025, 0.007, 0.023, 0.019, 0.0032)
  b.pole(p.graphite, volts, controlY, -0.004, 0.0122, 0.01, half, 0, 0.0114, 28)
  b.oval(black, volts, controlY, 0.001, 0.0105, 0.0105, 0.0045, 18)
  for (const d of signs)
    for (const y of [controlY + 0.027, 0.09]) {
      const x = d * (y > 0 ? 0.212 : 0.219)
      b.oval(p.nickel, x, y, -0.0095, 0.0056, 0.0056, 0.003, 12)
      b.add(new BoxGeometry(0.0085, 0.0013, 0.0008), black, x, y, -0.0066, 0, 0, d * 0.5 + y * 4)
    }
  b.finish(dash, false)
  // The key hangs on a leather fob and swings as the sled leans.
  const tag = new Batch()
  tag.add(new TorusGeometry(0.0062, 0.0008, 6, 22), p.nickel, 0, -0.005, 0, 0, half * 0.6)
  tag.board(red, 0, -0.03, 0, 0.015, 0.038, 0.0028, 0.0012)
  tag.board(cream, 0, -0.03, 0.0015, 0.0085, 0.022, 0.0004, 0.0001)
  const fob = tag.finish(dash, false)
  fob.position.set(key, controlY - 0.008, 0.033)

  // A single bent shield. Both edges return to the cowl instead of ending in
  // the rider's blind spots as the bars turn. It is smoked at the foot and
  // clear where the rider looks through, with rime left in the corners.
  const shield = new PlaneGeometry(1, 1, 40, 12)
  const crest: Point[] = [],
    foot: Point[] = []
  const pos = shield.attributes.position
  const pane = (s: number, h: number): Point => {
    const sill = onBonnet(s * 0.402, -0.7 + 0.24 * s * s) + 0.004
    return [
      s * (0.402 - 0.054 * h),
      sill + h * (1.34 - 0.13 * s ** 4 - sill),
      -0.7 + 0.361 * h + 0.24 * s * s * (1 - 0.379 * h),
    ]
  }
  for (let i = 0; i < pos.count; i++) {
    const s = (i % 41) / 20 - 1,
      row = Math.floor(i / 41)
    const at = pane(s, 1 - row / 12)
    pos.setXYZ(i, ...at)
    if (i % 2 === 0 && !row) crest.push(at)
    if (i % 2 === 0 && row === 12) foot.push(at)
  }
  const tint = painted(1024, 512, (c) => {
    c.clearRect(0, 0, 1024, 512)
    const smoke = c.createLinearGradient(0, 0, 0, 512)
    smoke.addColorStop(0, '#27414a18')
    smoke.addColorStop(0.45, '#22383f2e')
    smoke.addColorStop(0.8, '#1b2b3052')
    smoke.addColorStop(1, '#141e2278')
    c.fillStyle = smoke
    c.fillRect(0, 0, 1024, 512)
    const r = sequence(9241)
    // Rime grows out of both lower corners and along the rubber.
    for (let i = 0; i < 5200; i++) {
      const edge = r() ** 2.4,
        side = r() < 0.5
      const x = r() < 0.72 ? (side ? edge * 0.3 : 1 - edge * 0.3) : r()
      const from = Math.min(x, 1 - x)
      const y = 1 - r() ** 1.7 * (0.75 * Math.exp(-from * 11) + 0.05)
      c.fillStyle = 'rgba(232,242,250,' + (0.1 + 0.4 * r()) + ')'
      const size = 1 + 4 * r() ** 3
      c.fillRect(x * 1024, y * 512, size, size)
    }
    // Two pinstripes follow the foot.
    c.fillStyle = '#efe0b4e6'
    c.fillRect(0, 474, 1024, 5)
    c.fillStyle = '#e2561fe6'
    c.fillRect(0, 483, 1024, 9)
  })
  tint.anisotropy = 8
  const smoke = lens.clone()
  smoke.color.set('#ffffff')
  smoke.map = tint
  smoke.metalness = 0.05
  smoke.opacity = 1
  b.add(shield.computeVertexNormals(), smoke, 0, 0, 0)
  pipe(b, black, 0.0075, crest, 48)
  pipe(b, black, 0.011, foot, 48)
  for (const d of signs) pipe(b, black, 0.0075, [0, 0.25, 0.5, 0.75, 1].map((h) => pane(d, h)), 14)
  for (const d of signs) for (const h of [0, 1]) b.oval(black, ...pane(d, h), 0.0105, 0.0105, 0.0105, 12)
  for (let j = -4; j <= 4; j++) {
    const [x, y, z] = pane(j / 4.35, 0.075)
    b.oval(p.nickel, x, y, z + 0.004, 0.0075, 0.0075, 0.005, 12)
  }
  b.finish(parent, false)
  let revs = 0,
    since = 0,
    slosh = 0,
    sway = 0,
    rate = 0
  return (s: Sled, dt: number, t: number, running: boolean) => {
    const gas = Math.abs(s.throttle)
    const load = Math.min(1, Math.abs(s.speed) / 20)
    const idle = 1.29 + 0.076 * Math.sin(t * 17) + 0.041 * Math.sin(t * 27)
    const target = running ? Math.min(7.65, idle + gas * 4.1 + load * 2.03) : 0
    revs += (target - revs) * (1 - Math.exp(-dt * (target > revs ? 13 : 6)))
    since = running ? since + dt : 0
    // Both dials swing once over their scale as the key is turned.
    const wake = running ? Math.sin(Math.PI * clamp((since - 0.15) / 1.1, 0, 1)) : 0
    const shake = running ? 0.004 * Math.sin(t * 61) + 0.003 * Math.sin(t * 43) : 0
    needles[0].rotation.z = sweep * (0.5 - clamp(Math.max(wake, Math.abs(s.speed) * 0.036), 0, 1)) + shake
    needles[1].rotation.z = sweep * (0.5 - clamp(Math.max(wake, revs * 0.125), 0, 1)) + 1.6 * shake
    const level = running ? 0.72 - 0.5 * s.pitch - 0.05 * s.throttle + 0.07 * s.brake : 0
    slosh += (level - slosh) * (1 - Math.exp(-dt * 1.4))
    needles[2].rotation.z = 1.9 * (0.5 - clamp(slosh, 0, 1))
    // A light pendulum, pushed by the bends.
    const push = -s.roll - 0.05 * s.steer * Math.min(12, Math.abs(s.speed))
    const step = Math.min(dt, 0.05)
    rate += ((push - sway) * 70 - rate * 3.2) * step
    sway = clamp(sway + rate * step, -0.9, 0.9)
    fob.rotation.set(0.5, 0, sway + 2 * shake)
    odometer.show(s.distance)
    for (const face of faces) face.emissiveIntensity = running ? 0.85 : 0
    go.emissiveIntensity = running && Math.abs(s.speed) < 0.3 ? 2.4 : 0
    beam.emissiveIntensity = running ? 2.2 : 0
    oil.emissiveIntensity = running && since < 1.5 ? 2.6 : 0
    enamel.emissiveIntensity = running ? 1.5 : 0
  }
}

function handlebar(parent: Group, p: Palette, { black, red, vinyl, cream }: Trim) {
  const b = new Batch()
  const y = 1.138,
    z = -0.184
  b.stick(p.graphite, [0, 0.846, z - 0.096], [0, 1.01, z], 0.038)
  // A rubber gaiter closes the gap around the column.
  for (let i = 0; i < 6; i++) b.oval(black, 0, 0.9 + 0.017 * i, z - 0.069 + 0.0084 * i, 0.066 - 0.0045 * i, 0.0125, 0.066 - 0.0045 * i, 24)
  b.finish(parent)
  for (const d of signs) {
    pipe(b, p.nickel, 0.0155, [
      [0, -0.136, 0],
      [0.114 * d, -0.129, 0],
      [0.197 * d, -0.011, -0.021],
      [0.238 * d, 0, 0],
      [0.262 * d, 0, 0],
    ], 40)
    // Two half shells with a seam and screws, slim enough to show the bar.
    b.board(black, d * 0.217, 0.001, -0.002, 0.05, 0.052, 0.054, 0.014)
    b.board(p.graphite, d * 0.217, 0.001, -0.002, 0.0515, 0.0025, 0.0555, 0.001)
    for (const e of signs) b.pole(p.nickel, d * 0.217 + 0.016 * e, 0.0155, 0.025, 0.0028, 0.003, half, 0, 0.0028, 8)
    b.pole(black, d * 0.314, 0, 0, 0.017, 0.143, 0, half, 0.017, 18)
    for (let j = 0; j < 18; j++)
      b.pole(black, d * (0.251 + 0.0076 * j), 0, 0, 0.0187, 0.0024, 0, half, 0.0187, 12)
    b.pole(black, d * 0.247, 0, 0, 0.027, 0.005, 0, half, 0.027, 18)
    b.pole(p.nickel, d * 0.389, 0, 0, 0.02, 0.009, 0, half, 0.02, 16)
    b.pole(black, d * 0.395, 0, 0, 0.015, 0.007, 0, half, 0.015, 16)
    b.pole(p.graphite, d * 0.092, -0.132, 0, 0.0225, 0.03, 0, half)
    for (const e of signs) b.pole(p.nickel, d * 0.092, -0.1085, 0.012 * e, 0.0062, 0.009, 0, 0, 0.0062, 6)
    pipe(b, black, 0.0042, [
      [d * 0.204, -0.021, -0.016],
      [d * 0.15, -0.115, -0.05],
      [d * 0.075, -0.142, -0.056],
      [d * 0.031, -0.175, -0.035],
    ])
  }
  // Right: the red engine stop on its collar. Left: dip switch and grip heat.
  b.pole(p.nickel, 0.213, 0.029, -0.002, 0.0125, 0.005, 0, 0, 0.0115, 26)
  b.turn(red, 0.213, 0.031, -0.002, [
    [0.0065, 0],
    [0.0065, 0.005],
    [0.0135, 0.0075],
    [0.0142, 0.0115],
    [0.011, 0.0148],
    [0.0001, 0.0158],
  ], 30)
  b.board(p.graphite, -0.213, 0.008, 0.026, 0.024, 0.013, 0.004, 0.0015)
  b.board(cream, -0.209, 0.008, 0.0295, 0.009, 0.0085, 0.006, 0.002)
  b.pole(p.graphite, -0.217, 0.028, -0.004, 0.0095, 0.006, 0, 0, 0.0088, 20)
  b.board(cream, -0.217, 0.0317, -0.007, 0.002, 0.0008, 0.0085, 0.0003)
  // A stitched pad over the middle of the bar.
  b.add(new RoundedBoxGeometry(0.146, 0.052, 0.058, 4, 0.024), vinyl, 0, -0.131, 0.003)
  for (const d of signs) b.add(new TorusGeometry(0.0262, 0.0012, 5, 30), cream, d * 0.058, -0.131, 0.003, 0, half)
  const badge = painted(512, 128, (c) => {
    c.clearRect(0, 0, 512, 128)
    c.fillStyle = '#f3dfb3'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'italic 900 92px Arial'
    c.fillText('HALLA', 256, 68)
  })
  badge.anisotropy = 8
  b.add(new PlaneGeometry(0.092, 0.023), new SurfaceMaterial({ map: badge, roughness: 0.6, transparent: true, depthWrite: false }), 0, -0.1152, 0.0282, -0.72)
  const bars = b.finish(parent)
  bars.position.set(0, y, z)
  pipe(b, p.nickel, 0.0068, [
    [0, 0, 0],
    [-0.03, 0.002, -0.056],
    [-0.104, 0.003, -0.062],
    [-0.152, 0.004, -0.041],
  ])
  b.oval(p.nickel, -0.154, 0.004, -0.041, 0.011, 0.011, 0.011)
  const brake = b.finish(bars, false)
  brake.position.set(-0.221, 0.003, -0.004)
  // The thumb paddle bends towards the grip and carries a ribbed pad.
  b.board(p.nickel, 0.014, 0.002, 0.01, 0.036, 0.018, 0.005, 0.002)
  b.board(black, 0.045, 0, 0.0155, 0.046, 0.034, 0.011, 0.005, 0, 0, 0.12)
  for (let i = 0; i < 5; i++) b.board(p.graphite, 0.03 + 0.0075 * i, 0, 0.0215, 0.0022, 0.026, 0.003, 0.001)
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
