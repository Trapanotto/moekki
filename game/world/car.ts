import { BufferAttribute, Color, Geometry, Matrix4, PlaneGeometry, SurfaceMaterial, Vector3 } from '../engine/index.ts'
import { Batch, half, painted, sequence, type Mat, type Palette } from './kit.ts'
import type { Point } from '../grounds.ts'

// The cars of Koskela: square Nordic models of the eighties, long parked and
// snowed in. Front is +z, the wheels stand on y = 0.
export type Body = 'estate' | 'saloon'
const long = 2.26,
  axles = [1.38, -1.3],
  tyre = 0.315,
  arch = 0.385,
  belt = 0.93
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const noise = (x: number, z: number, s: number) =>
  0.5 * Math.sin(3.1 * x + 1.7 * z + s) + 0.3 * Math.sin(6.3 * z - 4.1 * x + 2.3 * s) + 0.2 * Math.sin(11.7 * x + 8.9 * z + s * 5.1)

// Height of the deck from the bonnet over the scuttle to the tail.
const deck = (z: number) => belt - 0.105 * smooth(0.95, long, z) - 0.02 * smooth(-1.6, -long, z)
const sill = (z: number) => {
  let y = 0.27 + 0.09 * smooth(1.8, long, Math.abs(z))
  for (const a of axles) {
    const d = Math.abs(z - a)
    if (d < arch) y = Math.max(y, tyre + Math.sqrt(arch * arch - d * d))
  }
  return y
}
const breadth = (z: number) => 0.845 - 0.075 * smooth(1.2, long, Math.abs(z)) ** 1.5

// Rows of points across the car, one behind the other, joined to a skin.
function skin(rows: Point[][], shade?: (p: Point) => [number, number, number], scale = 1) {
  const n = rows[0].length
  const g = new Geometry()
  const position = new Float32Array(rows.length * n * 3),
    uv = new Float32Array(rows.length * n * 2),
    color = shade && new Float32Array(rows.length * n * 3)
  const index: number[] = []
  rows.forEach((row, j) => {
    let along = 0
    row.forEach((p, i) => {
      const k = j * n + i
      position.set(p, 3 * k)
      if (i) along += Math.hypot(p[0] - row[i - 1][0], p[1] - row[i - 1][1], p[2] - row[i - 1][2])
      uv.set([along * scale, p[2] * scale], 2 * k)
      color?.set(shade!(p), 3 * k)
      if (!i || !j) return
      index.push(k - n - 1, k - 1, k - n, k - 1, k, k - n)
    })
  })
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  if (color) g.setAttribute('color', new BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
// A pane between four corners, lower edge first.
function pane(a: Point, b: Point, c: Point, d: Point) {
  const rows = [a, b, c, d].map((p) => new Vector3(...p))
  const g = new PlaneGeometry(1, 1)
  const at = g.attributes.position
  const spots = [rows[3], rows[2], rows[0], rows[1]]
  for (let i = 0; i < 4; i++) at.setXYZ(i, spots[i].x, spots[i].y, spots[i].z)
  g.computeVertexNormals()
  return g
}
const basis = (x: Vector3, y: Vector3, z: Vector3) => {
  const m = new Matrix4()
  m.elements.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1])
  return m
}
// A flat bar from a to b whose broad side faces outwards.
function bar(b: Batch, m: Mat, from: Point, to: Point, out: Point, wide: number, thick: number) {
  const a = new Vector3(...from),
    y = new Vector3(...to).sub(a),
    length = y.length()
  y.normalize()
  const z = new Vector3(...out)
  const x = y.clone().cross(z).normalize()
  z.copy(x).cross(y)
  const part = new Batch()
  part.board(m, 0, length / 2, 0, wide, length, thick, 0.008)
  const turn = basis(x, y, z).setPosition(...from)
  for (const g of part.pieces.get(m)!) {
    g.applyMatrix4(turn)
    if (!b.pieces.has(m)) b.pieces.set(m, [])
    b.pieces.get(m)!.push(g)
  }
}
// Snow that fell on a flat part and settled: full in the middle, rolled off
// at the edges, a little uneven everywhere.
function blanket(b: Batch, p: Palette, box: [number, number, number, number], base: (x: number, z: number) => number, deep: number, seed: number, reach = 0.15) {
  const [x0, x1, z0, z1] = box
  const cols = 22,
    count = Math.max(10, Math.round((z1 - z0) / 0.075))
  const gather = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t) * (1 - 0.25 * Math.sin(Math.PI * t) ** 2)
  const rows: Point[][] = []
  for (let j = 0; j <= count; j++) {
    const row: Point[] = []
    for (let i = 0; i <= cols; i++) {
      const u = gather(i / cols),
        v = gather(j / count)
      const x = mix(x0, x1, u) + 0.03 * Math.sin(5.1 * v + seed) * Math.cos(2.3 * v) * (1 - 4 * u * (1 - u)),
        z = mix(z0, z1, v) + (0.045 * Math.sin(4.7 * u + 1.7 * seed) + 0.022 * Math.sin(13 * u + seed)) * (1 - 4 * v * (1 - v))
      const rim = Math.min((x - x0) / reach, (x1 - x) / reach, (z - z0) / reach, (z1 - z) / reach)
      const e = Math.max(0, Math.min(1, rim))
      // Settled snow slopes to a thin, bitten edge instead of a round one.
      const roll = 0.45 * Math.sqrt(e * (2 - e)) + 0.55 * smooth(0, 2.4, rim + 0.25 * noise(x * 3.4, z * 3.1, seed + 1))
      row.push([x, base(x, z) - (e ? 0.004 : 0.03) + deep * roll * (1 + 0.24 * noise(x * 1.4, z * 1.4, seed) + 0.06 * noise(x * 5, z * 4, seed)), z])
    }
    rows.push(row)
  }
  b.add(skin(rows, undefined, 0.63), p.snow, 0, 0, 0)
}

type Paints = { shell: SurfaceMaterial; trim: SurfaceMaterial; tone: Color }
let glass: SurfaceMaterial, chrome: SurfaceMaterial, lens: SurfaceMaterial, ruby: SurfaceMaterial, amber: SurfaceMaterial, rubber: SurfaceMaterial, plate: SurfaceMaterial
const paints = new Map<string, Paints>()
function finishes(color: string) {
  // Hoar frost grows from the edges of every pane towards the middle.
  glass ??= new SurfaceMaterial({
    map: painted(256, 128, (c) => {
      const rnd = sequence(771)
      c.fillStyle = '#1d262e'
      c.fillRect(0, 0, 256, 128)
      for (let i = 0; i < 5200; i++) {
        const x = rnd() * 256,
          y = rnd() * 128
        const edge = Math.min(x / 256, 1 - x / 256, (y / 128) * 0.6, (1 - y / 128) * 0.8) * 2
        const thick = Math.max(0, 1 - edge * 1.35) ** 1.6
        if (rnd() > thick + 0.12) continue
        const a = rnd() * 6.3,
          l = 2 + 9 * rnd() * thick
        c.strokeStyle = `rgba(${196 + 30 * rnd()},${212 + 24 * rnd()},232,${0.1 + 0.4 * thick})`
        c.lineWidth = 0.6 + rnd()
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + l * Math.cos(a), y + l * Math.sin(a))
        c.stroke()
      }
    }),
    roughness: 0.3,
  })
  chrome ??= new SurfaceMaterial({ color: '#b9bdc0', roughness: 0.24, metalness: 0.9 })
  lens ??= new SurfaceMaterial({ color: '#aeb6ba', roughness: 0.14, metalness: 0.35 })
  ruby ??= new SurfaceMaterial({ color: '#7c1512', roughness: 0.2 })
  amber ??= new SurfaceMaterial({ color: '#b45a12', roughness: 0.22 })
  rubber ??= new SurfaceMaterial({ color: '#17181a', roughness: 0.82 })
  plate ??= new SurfaceMaterial({
    map: painted(256, 64, (c) => {
      c.fillStyle = '#eceee9'
      c.fillRect(0, 0, 256, 64)
      c.strokeStyle = '#16181a'
      c.lineWidth = 3
      c.strokeRect(3, 3, 250, 58)
      c.fillStyle = '#16181a'
      c.textAlign = 'center'
      c.font = 'bold 48px Arial'
      c.fillText('KOS-124', 128, 49, 220)
    }),
    roughness: 0.5,
  })
  let own = paints.get(color)
  if (!own) {
    own = {
      shell: new SurfaceMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12 }),
      trim: new SurfaceMaterial({ color, roughness: 0.36, metalness: 0.12 }),
      tone: new Color(color),
    }
    paints.set(color, own)
  }
  return own
}

export function car(b: Batch, p: Palette, body: Body, color: string, seed: number) {
  const { shell, trim, tone } = finishes(color)
  // Road salt dries white on the flanks, thickest behind the wheels.
  const salted = ([x, y, z]: Point): [number, number, number] => {
    const spray = axles.reduce((n, a) => n + Math.exp(-(((z - a + 0.42) / 0.3) ** 2)), 0)
    const rime = 0.13 * smooth(0.8, 0.94, y) * (1 + noise(x * 6, z * 5, seed))
    const k = Math.min(0.72, rime + smooth(0.84, 0.26, y) * (0.36 + 0.4 * spray + 0.2 * noise(x * 3 + 5 * y, z * 2.2, seed) + 0.1 * noise(9 * y, z * 11, seed)))
    return [mix(tone.r, 0.5, k), mix(tone.g, 0.52, k), mix(tone.b, 0.55, k)]
  }
  // The section of the body: sill, bulging flank with a crease, shoulder, deck.
  const stations: number[] = []
  for (let i = 0; i <= 108; i++) stations.push(long - (2 * long * i) / 108)
  const section = (z: number): Point[] => {
    const low = sill(z),
      top = deck(z),
      w = breadth(z)
    const side: Point[] = []
    for (let i = 0; i <= 9; i++) {
      const y = mix(low, top - 0.05, i / 9)
      const bulge = y < 0.64 ? -0.045 * ((0.64 - y) / 0.4) ** 2 : -0.05 * ((y - 0.64) / 0.3) ** 1.4
      side.push([w + bulge, y, z])
    }
    const edge = side[9][0]
    for (let i = 1; i <= 4; i++) {
      const a = (i / 4) * half
      side.push([edge - 0.05 * (1 - Math.cos(a)), top - 0.05 + 0.05 * Math.sin(a), z])
    }
    for (let i = 1; i <= 5; i++) {
      const x = (edge - 0.05) * (1 - i / 5)
      side.push([x, top + 0.028 * (1 - (x / edge) ** 2), z])
    }
    return [...side, ...side.slice(0, -1).reverse().map(([x, y, q]): Point => [-x, y, q])]
  }
  const rows = stations.map(section)
  b.add(skin(rows, salted), shell, 0, 0, 0)
  // Nose and tail close the skin.
  for (const [row, back] of [
    [rows[0], false],
    [rows.at(-1)!, true],
  ] as const) {
    const flat = row.map(([x, , z]): Point => [x, sill(z), z])
    b.add(back ? skin([row, flat], salted) : skin([flat, row], salted), shell, 0, 0, 0)
  }
  // The dark underneath and the wheel housings.
  b.board(p.black, 0, 0.5, 0, 1.28, 0.62, 2 * long - 0.16, 0.02)
  for (const s of [-1, 1]) {
    for (const a of axles) {
      for (let i = 0; i <= 8; i++) {
        const t = Math.PI * (i / 8)
        b.board(rubber, s * 0.73, tyre + (arch + 0.012) * Math.sin(t), a + (arch + 0.012) * Math.cos(t), 0.2, 0.02, 0.17, 0.004, 0, half - t)
      }
      // Tyre with shoulders, steel wheel and hub.
      const wheel = new Batch()
      wheel.turn(rubber, 0, 0, 0, [[0.19, -0.085], [0.262, -0.092], [0.3, -0.078], [tyre, -0.05], [tyre, 0.05], [0.3, 0.078], [0.262, 0.092], [0.19, 0.085]], 36)
      wheel.turn(chrome, 0, 0, 0, [[0.205, 0.07], [0.2, 0.084], [0.182, 0.078], [0.165, 0.05], [0.085, 0.046], [0.07, 0.066], [0.001, 0.07]], 32)
      for (let i = 0; i < 10; i++) wheel.pole(p.black, 0.128 * Math.cos(i * 0.628), 0.0485, 0.128 * Math.sin(i * 0.628), 0.016, 0.004, 0, 0, 0.016, 10)
      for (let i = 0; i < 5; i++) wheel.pole(chrome, 0.045 * Math.cos(i * 1.257), 0.071, 0.045 * Math.sin(i * 1.257), 0.008, 0.012, 0, 0, 0.007, 8)
      const turn = basis(new Vector3(0, 0, -s), new Vector3(s, 0, 0), new Vector3(0, -1, 0)).setPosition(s * 0.735, tyre, a)
      for (const [m, list] of wheel.pieces)
        for (const g of list) {
          g.applyMatrix4(turn)
          if (!b.pieces.has(m)) b.pieces.set(m, [])
          b.pieces.get(m)!.push(g)
        }
      // Snow packed on top of the tyre.
      b.board(p.snow, s * 0.725, 2 * tyre + 0.012, a, 0.16, 0.05, 0.22, 0.022)
    }
    // A rubber strip along the crease, door gaps, handles and mirrors.
    b.board(rubber, s * 0.852, 0.62, 0.04, 0.02, 0.05, 1.78, 0.008)
    const estate = body === 'estate'
    for (const z of [0.9, -0.08, estate ? -0.92 : -0.88]) {
      const line: Point[] = section(z).slice(0, 11).map(([x, y]): Point => [s * (x + 0.0005), y, z])
      for (let i = 1; i < line.length; i++) b.stick(p.black, line[i - 1], line[i], 0.0035, 0.0035, 5)
    }
    for (const z of [0.05, -0.79]) b.board(chrome, s * 0.838, 0.79, z, 0.022, 0.026, 0.13, 0.008)
    b.stick(rubber, [s * 0.76, 0.96, 0.74], [s * 0.86, 0.99, 0.74], 0.014, 0.012, 8)
    b.board(rubber, s * 0.9, 1.005, 0.735, 0.15, 0.1, 0.06, 0.025)
    b.board(p.snow, s * 0.9, 1.068, 0.735, 0.145, 0.05, 0.065, 0.022)
  }

  // Glass house: two rings of corners, thin painted pillars between panes.
  const estate = body === 'estate'
  const low = 0.755,
    high = 0.6,
    top = 1.36
  const f0 = 0.98,
    f1 = 0.3,
    r0 = estate ? -2.13 : -1.5,
    r1 = estate ? -1.86 : -0.93
  const foot = belt + 0.004
  const at = (s: number, z: number, t: number): Point => {
    // A point on the side window: t = 0 belt, 1 roof.
    return [s * mix(low, high, t), mix(foot, top, t), z]
  }
  const mids = estate ? [-0.08, -0.93] : [-0.08]
  for (const s of [-1, 1]) {
    const front = (t: number) => mix(f0, f1, t),
      rear = (t: number) => mix(r0, r1, t)
    const cuts: ((t: number) => number)[] = [front, ...mids.map((z) => () => z), rear]
    for (let i = 1; i < cuts.length; i++) {
      const [a, c] = [cuts[i - 1], cuts[i]]
      const quad = [at(s, a(0), 0), at(s, c(0), 0), at(s, c(1), 1), at(s, a(1), 1)] as const
      b.add(s > 0 ? pane(quad[0], quad[1], quad[2], quad[3]) : pane(quad[1], quad[0], quad[3], quad[2]), glass, 0, 0, 0)
    }
    const out: Point = [s, 0.36, 0]
    cuts.forEach((c, i) => {
      const end = i === 0 || i === cuts.length - 1
      const wide = i === cuts.length - 1 ? (estate ? 0.12 : 0.17) : end ? 0.055 : 0.06
      const lean = i === 0 ? -0.02 : i === cuts.length - 1 ? wide * 0.42 : 0
      bar(b, trim, at(s, c(0) + lean, -0.02), at(s, c(1) + lean, 1.02), out, wide, 0.022)
    })
    bar(b, trim, at(s, f1 + 0.02, 0.985), at(s, r1 - 0.01, 0.985), out, 0.05, 0.026)
    bar(b, rubber, at(s, f0 - 0.03, 0.012), at(s, r0 + 0.02, 0.012), out, 0.026, 0.026)
  }
  b.add(pane([-low, foot, f0], [low, foot, f0], [high, top, f1], [-high, top, f1]), glass, 0, 0, 0)
  b.add(pane([low, foot, r0], [-low, foot, r0], [-high, top, r1], [high, top, r1]), glass, 0, 0, 0)
  bar(b, trim, [-high, top, f1], [high, top, f1], [0, 0.8, 0.6], 0.06, 0.024)
  bar(b, trim, [-high, top, r1], [high, top, r1], [0, 0.8, -0.6], 0.07, 0.024)
  // Wipers wait below the snow of the windscreen.
  for (const x of [-0.42, 0.16]) b.stick(rubber, [x, foot + 0.02, f0 + 0.01], [x + 0.46, foot + 0.1, f0 - 0.09], 0.008, 0.006, 6)
  const roofRows: Point[][] = []
  const lid = (x: number) => top + 0.052 * (1 - (x / 0.625) ** 4)
  for (let j = 0; j <= 10; j++) {
    const z = mix(f1 + 0.03, r1 - 0.03, j / 10),
      end = 1 - 0.55 * Math.abs(j / 5 - 1) ** 8
    roofRows.push(Array.from({ length: 13 }, (_, i): Point => {
      const x = 0.625 * (1 - i / 6)
      return [x, top + (lid(x) - top) * end, z]
    }))
  }
  b.add(skin(roofRows), trim, 0, 0, 0)

  // Face: grille, lamps, bumpers and number plates.
  const nose = long + 0.004
  b.board(p.black, 0, 0.665, nose, 0.86, 0.17, 0.03, 0.01)
  for (let i = 0; i < 6; i++) b.board(rubber, 0, 0.6 + i * 0.026, nose + 0.016, 0.82, 0.007, 0.012, 0.002)
  b.board(chrome, 0, 0.755, nose + 0.014, 0.88, 0.014, 0.014, 0.004)
  for (const s of [-1, 1]) {
    b.board(chrome, s * 0.555, 0.665, nose, 0.25, 0.18, 0.026, 0.012)
    b.board(lens, s * 0.555, 0.665, nose + 0.012, 0.225, 0.155, 0.02, 0.01)
    b.board(amber, s * 0.722, 0.665, nose - 0.02, 0.085, 0.165, 0.05, 0.012)
    b.board(ruby, s * 0.62, 0.7, -nose, 0.27, 0.2, 0.03, 0.012)
    b.board(amber, s * 0.72, 0.7, -nose - 0.004, 0.06, 0.18, 0.03, 0.01)
    b.board(lens, s * 0.56, 0.66, -nose - 0.006, 0.09, 0.07, 0.03, 0.008)
  }
  for (const s of [-1, 1]) {
    b.board(rubber, 0, 0.45, s * (long + 0.05), 1.62, 0.15, 0.13, 0.045)
    b.board(chrome, 0, 0.495, s * (long + 0.112), 1.5, 0.014, 0.012, 0.004)
    for (const e of [-1, 1]) b.board(rubber, e * 0.79, 0.45, s * (long - 0.13), 0.075, 0.14, 0.36, 0.03)
    const tag = new PlaneGeometry(0.44, 0.11)
    b.add(tag, plate, 0, s > 0 ? 0.42 : 0.62, s * (long + (s > 0 ? 0.118 : 0.012)), 0, s > 0 ? 0 : Math.PI)
    // A narrow ledge of snow on the bumper.
    b.board(p.snow, 0.04, 0.535, s * (long + 0.055), 1.5, 0.05, 0.11, 0.024)
  }

  // Everything level carries the snow of the last days.
  blanket(b, p, [-0.63, 0.63, r1 - 0.05, f1 + 0.05], (x) => lid(x), 0.17, seed)
  blanket(b, p, [-0.76, 0.76, f0 - 0.12, long - 0.04], (x, z) => deck(z) + 0.028 * (1 - (x / 0.8) ** 2) + 0.15 * smooth(f0 + 0.2, f0 - 0.12, z), 0.12, seed + 2)
  if (!estate) blanket(b, p, [-0.75, 0.75, -long + 0.04, r0 + 0.16], (x, z) => deck(z) + 0.028 * (1 - (x / 0.8) ** 2) + 0.12 * smooth(r0 - 0.12, r0 + 0.16, z), 0.13, seed + 4)
}

// The grey post with a socket: engines are warmed before a cold start.
export function socketPost(b: Batch, p: Palette) {
  const grey = p.nickel
  b.board(grey, 0, 0.42, 0, 0.09, 1.1, 0.09, 0.012)
  b.board(grey, 0, 1.06, 0, 0.24, 0.32, 0.16, 0.03)
  b.board(p.black, 0, 1.05, 0.083, 0.17, 0.2, 0.012, 0.006)
  b.pole(amberDot(), 0.05, 1.16, 0.086, 0.011, 0.012, half, 0, 0.011, 10)
  b.board(p.snow, 0, 1.255, 0, 0.25, 0.09, 0.17, 0.04)
}
let dot: SurfaceMaterial | undefined
const amberDot = () => (dot ??= new SurfaceMaterial({ color: '#ff9a3c', emissive: new Color(0.9, 0.32, 0.05) }))
