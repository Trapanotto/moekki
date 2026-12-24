// People, modelled as signed distances and turned into one smooth skin per
// limb. The limbs overlap inside sleeves and trousers, so every pose keeps
// its joints closed without weights.
import { BufferAttribute, Geometry, Group, Mesh, RepeatWrapping, SurfaceMaterial, coarse, standIn, within } from '../engine/index.ts'
import { painted } from './kit.ts'
import type { Look, Pose } from '../interiors.ts'
import { ease } from '../region.ts'

type V = [number, number, number]
type Field = (x: number, y: number, z: number) => number
const { hypot, max, min, sin, cos, abs, atan2, exp } = Math
const mixed = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
const carved = (a: number, b: number, k: number) => -mixed(-a, b, k)
const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = hypot(x / a, y / b, z / c)
  if (k < 1e-6) return -min(a, b, c)
  return (k * (k - 1)) / hypot(x / (a * a), y / (b * b), z / (c * c))
}
// A limb between two points with a different radius at each end.
const limb = (x: number, y: number, z: number, p: V, q: V, r: number, s = r) => {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    dz = q[2] - p[2]
  const t = max(0, min(1, ((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
  return hypot(x - p[0] - dx * t, y - p[1] - dy * t, z - p[2] - dz * t) - r - (s - r) * t
}

type Skin = { position: Float32Array; normal: Float32Array; shade: Float32Array; index: Uint32Array; own?: number }
// Surface nets. Blocks far from the surface are skipped by their distance.
export function* mesh(f: Field, lo: V, hi: V, cell: number): Generator<void, Skin> {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / 6) * 6 + 1) as V
  const [nx, ny, nz] = n
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const d = new Float32Array(nx * ny * nz).fill(1)
  const reach = cell * 3 * 1.9
  for (let k = 0; k < nz - 1; k += 6) {
    for (let j = 0; j < ny - 1; j += 6) {
      for (let i = 0; i < nx - 1; i += 6) {
        const middle = f(lo[0] + (i + 3) * cell, lo[1] + (j + 3) * cell, lo[2] + (k + 3) * cell)
        const far = abs(middle) > reach * 1.35
        for (let c = k; c <= k + 6; c++)
          for (let b = j; b <= j + 6; b++)
            for (let a = i; a <= i + 6; a++) {
              if (far) {
                if (d[at(a, b, c)] === 1) d[at(a, b, c)] = middle
              } else d[at(a, b, c)] = f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell)
            }
      }
      yield
    }
  }
  const position: number[] = [],
    index: number[] = []
  const id = new Int32Array(nx * ny * nz).fill(-1)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2])
  const edges: [number, number][] = []
  for (let a = 0; a < 8; a++) for (const s of [1, 2, 4]) if (!(a & s)) edges.push([a, a | s])
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0
        for (let c = 0; c < 8; c++) {
          v[c] = d[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])]
          if (v[c] < 0) inside++
        }
        if (!inside || inside === 8) continue
        let x = 0,
          y = 0,
          z = 0,
          m = 0
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue
          const t = v[a] / (v[a] - v[b])
          x += corners[a][0] + (corners[b][0] - corners[a][0]) * t
          y += corners[a][1] + (corners[b][1] - corners[a][1]) * t
          z += corners[a][2] + (corners[b][2] - corners[a][2]) * t
          m++
        }
        id[at(i, j, k)] = position.length / 3
        position.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell)
      }
    if (k % 4 === 0) yield
  }
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return
    if (flip) index.push(a, c, b, a, e, c)
    else index.push(a, b, c, a, c, e)
  }
  for (let k = 1; k < nz - 1; k++) {
    if (k % 12 === 0) yield
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const here = d[at(i, j, k)] < 0
        if (here !== d[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !here)
        if (here !== d[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !here)
        if (here !== d[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !here)
      }
  }
  yield
  const normal = new Float32Array(position.length),
    shade = new Float32Array(position.length / 3)
  const e = cell * 0.7
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i],
      y = position[i + 1],
      z = position[i + 2]
    const a = f(x + e, y - e, z - e),
      b = f(x - e, y - e, z + e),
      c = f(x - e, y + e, z - e),
      g = f(x + e, y + e, z + e)
    const nx = a - b - c + g,
      ny = -a - b + c + g,
      nz = -a + b - c + g
    const l = hypot(nx, ny, nz) || 1
    normal.set([nx / l, ny / l, nz / l], i)
    // Creases stay darker: how much room is left above the surface?
    let open = 0
    for (const r of [0.008, 0.022]) open += min(1, max(0, f(x + (nx / l) * r, y + (ny / l) * r, z + (nz / l) * r) / r))
    shade[i / 3] = 0.42 + 0.29 * open
    if (i % 900 === 0) yield
  }
  return { position: new Float32Array(position), normal, shade, index: new Uint32Array(index) }
}

const rgb = (hex: string): V => {
  const v = parseInt(hex.slice(1), 16)
  return [v >> 16, (v >> 8) & 255, v & 255].map((n) => (n / 255) ** 2.2) as V
}
const blend = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
type Paint = (x: number, y: number, z: number, ny: number) => V
function* dress(s: Skin, paint: Paint, turns = 1): Generator<void, Geometry> {
  const n = s.position.length / 3,
    color = new Float32Array(3 * n),
    uv = new Float32Array(2 * n)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [s.position[3 * i], s.position[3 * i + 1], s.position[3 * i + 2]]
    const c = paint(x, y, z, s.normal[3 * i + 1])
    for (let k = 0; k < 3; k++) color[3 * i + k] = c[k] * s.shade[i]
    // Clothes hang from the collar: v runs from there over 80 cm.
    uv.set([(atan2(x, z) / (2 * Math.PI) + 0.5 + Number(i >= (s.own ?? n))) * turns, 1 + (y - 0.5) / 0.8], 2 * i)
    if (i % 2500 === 2499) yield
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(s.position, 3))
  g.setAttribute('normal', new BufferAttribute(s.normal, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.index = new BufferAttribute(s.index, 1)
  return g
}
// Only the triangles whose corners all pass.
function cut(s: Skin, keep: (y: number) => boolean): Skin {
  const index: number[] = []
  for (let t = 0; t < s.index.length; t += 3) {
    const middle = (s.position[3 * s.index[t] + 1] + s.position[3 * s.index[t + 1] + 1] + s.position[3 * s.index[t + 2] + 1]) / 3
    if (keep(middle)) index.push(s.index[t], s.index[t + 1], s.index[t + 2])
  }
  return { ...s, index: new Uint32Array(index) }
}
// Where the pattern meets itself behind the back, corners are doubled.
function seamed(s: Skin): Skin {
  const extra: number[] = [],
    index = new Uint32Array(s.index),
    n = s.position.length / 3
  const twin = new Map<number, number>()
  const u = (i: number) => atan2(s.position[3 * i], s.position[3 * i + 2])
  for (let t = 0; t < index.length; t += 3) {
    const three = [index[t], index[t + 1], index[t + 2]]
    if (max(...three.map(u)) - min(...three.map(u)) < 3.2) continue
    three.forEach((i, k) => {
      if (u(i) > 0) return
      if (!twin.has(i)) twin.set(i, n + extra.push(i) - 1)
      index[t + k] = twin.get(i)!
    })
  }
  const grow = (a: Float32Array, w: number) => {
    const b = new Float32Array(a.length + extra.length * w)
    b.set(a)
    extra.forEach((i, k) => b.set(a.subarray(i * w, i * w + w), a.length + k * w))
    return b
  }
  return { position: grow(s.position, 3), normal: grow(s.normal, 3), shade: grow(s.shade, 1), index, own: n }
}

type Frame = { shoulder: number; chest: V; waist: V; hips: V; bust: number; arm: number; leg: number; head: number; scale: number }
const frames: Record<Look['build'], Frame> = {
  man: { shoulder: 0.182, chest: [0.168, 0.17, 0.116], waist: [0.15, 0.16, 0.118], hips: [0.152, 0.12, 0.116], bust: 0, arm: 1, leg: 1, head: 1, scale: 1.02 },
  woman: { shoulder: 0.158, chest: [0.142, 0.16, 0.1], waist: [0.126, 0.15, 0.1], hips: [0.158, 0.125, 0.12], bust: 0.052, arm: 0.94, leg: 0.97, head: 0.97, scale: 0.95 },
  child: { shoulder: 0.15, chest: [0.138, 0.15, 0.1], waist: [0.134, 0.15, 0.104], hips: [0.134, 0.115, 0.104], bust: 0, arm: 0.92, leg: 0.88, head: 1.32, scale: 0.72 },
}
const folds = (x: number, y: number, z: number) =>
  0.0028 * sin(y * 61 + 7 * sin(x * 13 + z * 9)) * sin(x * 21 + z * 17 + 1.3) + 0.0014 * sin(y * 128 + x * 37)

function torso(f: Frame, wear: Look['wear']): Field {
  const { chest, waist, hips, shoulder, bust } = f
  return (x, y, z) => {
    let d = egg(x, y - 0.02, z, ...hips)
    d = mixed(d, egg(x, y - 0.16, z - 0.004, ...waist), 0.09)
    d = mixed(d, egg(x, y - 0.33, z, ...chest), 0.09)
    d = mixed(d, limb(x, y, z, [-shoulder + 0.035, 0.425, -0.008], [shoulder - 0.035, 0.425, -0.008], 0.05), 0.07)
    if (bust) d = mixed(d, hypot(abs(x) - 0.058, y - 0.31, z - 0.062) - bust, 0.05)
    // A rolled collar around the neck.
    d = mixed(d, hypot(hypot(x, z + 0.012) - 0.056, (y - 0.494) * 0.75) - 0.019, 0.02)
    d += folds(x, y, z) * (0.5 + 1.2 * exp(-(((y - 0.12) / 0.09) ** 2)))
    if (wear) {
      const long = wear === 'robe' ? 0.82 : wear === 'coat' ? 0.42 : 0.56
      const t = max(0, min(1, -y / long))
      const a = atan2(x, z)
      const flare = wear === 'coat' ? 0.03 : 0.075
      const r = 0.148 + flare * t + 0.011 * t * sin(a * 11 + sin(a * 3)) + 0.006 * t * sin(a * 23)
      const skirt = max(hypot(x, z / 0.84) - r, y - 0.09, -y - long) * 0.82
      d = mixed(d, skirt, 0.03)
      if (wear === 'coat') d -= 0.012
    } else if (y > -0.055) d -= 0.007
    return d
  }
}
const upperArm: Field = (x, y, z) => limb(x, y, z, [0, 0, 0], [0, -0.275, 0], 0.056, 0.045) + 1.5 * folds(x * 2, y, z * 2)
const forearm: Field = (x, y, z) => {
  let d = limb(x, y, z, [0, 0, 0], [0, -0.205, 0], 0.044, 0.035) + 1.3 * folds(x * 2, y + 0.4, z * 2)
  // The cuff, a flat palm, four fingers with a light curl and the thumb.
  d = min(d, max(hypot(x, z) - 0.036, abs(y + 0.215) - 0.02))
  let hand = limb(x, y, z, [0, -0.2, 0], [0, -0.25, 0.002], 0.021, 0.023)
  hand = mixed(hand, egg(x, y + 0.285, z - 0.002, 0.0155, 0.046, 0.039), 0.02)
  let fingers = 1
  for (let i = 0; i < 4; i++) {
    const w = 0.0285 - i * 0.0185,
      l = [0.05, 0.057, 0.053, 0.041][i]
    const k: V = [-0.004, -0.322, w],
      m: V = [-0.009, -0.322 - l * 0.55, w * 0.98],
      e: V = [-0.021, -0.322 - l, w * 0.94]
    fingers = min(fingers, limb(x, y, z, k, m, 0.0088, 0.008), limb(x, y, z, m, e, 0.008, 0.0068))
  }
  hand = mixed(hand, fingers, 0.008)
  hand = mixed(hand, min(limb(x, y, z, [-0.002, -0.262, 0.03], [-0.012, -0.3, 0.05], 0.0125, 0.0095), limb(x, y, z, [-0.012, -0.3, 0.05], [-0.02, -0.332, 0.05], 0.0095, 0.0078)), 0.012)
  return min(d, hand)
}
const thigh: Field = (x, y, z) => limb(x, y, z, [0, 0, 0], [0, -0.42, 0], 0.084, 0.058) + 1.6 * folds(x * 1.5, y, z * 1.5)
const shin: Field = (x, y, z) => {
  let d = limb(x, y, z, [0, 0, 0], [0, -0.36, -0.006], 0.057, 0.05) + 2 * folds(x * 1.5, y + 0.8, z * 1.5)
  const boot = mixed(
    mixed(limb(x, y, z, [0, -0.31, -0.008], [0, -0.42, -0.01], 0.05, 0.047), egg(x, y + 0.445, z - 0.058, 0.047, 0.042, 0.112), 0.04),
    egg(x, y + 0.45, z + 0.022, 0.041, 0.04, 0.05),
    0.02,
  )
  d = min(d, boot)
  return max(d, -y - 0.475)
}

const eyes = { x: 0.0315, y: 0.098, z: 0.0645, r: 0.0122 }
const face: Field = (x, y, z) => {
  const s = abs(x)
  let d = egg(x, y - 0.118, z + 0.008, 0.075, 0.094, 0.092)
  d = mixed(d, egg(x, y - 0.05, z - 0.022, 0.054, 0.06, 0.06), 0.034)
  d = mixed(d, hypot(x * 0.8, y - 0.008, z - 0.063) - 0.018, 0.03)
  d = mixed(d, hypot(s - 0.036, y - 0.064, z - 0.05) - 0.025, 0.028)
  d = mixed(d, limb(s, y, z, [0.006, 0.1165, 0.083], [0.042, 0.119, 0.066], 0.0085), 0.016)
  d = carved(d, hypot(s - 0.031, y - 0.098, z - 0.0905) - 0.0165, 0.012)
  d = mixed(d, limb(x, y, z, [0, 0.104, 0.082], [0, 0.071, 0.1], 0.0068, 0.0095), 0.012)
  d = mixed(d, hypot(x, y - 0.0685, z - 0.1) - 0.0108, 0.007)
  d = mixed(d, hypot(s - 0.0098, y - 0.0655, z - 0.0915) - 0.0068, 0.005)
  d = carved(d, hypot(s - 0.0062, y - 0.0585, z - 0.0965) - 0.0026, 0.003)
  d = mixed(d, egg(x, y - 0.0445, z - 0.0845, 0.0225, 0.0056, 0.0078), 0.006)
  d = mixed(d, egg(x, y - 0.0345, z - 0.0825, 0.0185, 0.0068, 0.0082), 0.006)
  d = carved(d, limb(s, y, z, [0, 0.0395, 0.0945], [0.023, 0.0408, 0.0835], 0.0014), 0.003)
  // Ears with a hollow, then the neck.
  let ear = egg(s - 0.077, y - 0.09, z + 0.008, 0.0085, 0.029, 0.0175)
  ear = carved(ear, egg(s - 0.0865, y - 0.092, z + 0.003, 0.006, 0.018, 0.0095), 0.004)
  d = mixed(d, ear, 0.006)
  return mixed(d, limb(x, y, z, [0, -0.075, -0.02], [0, 0.04, -0.014], 0.05, 0.047), 0.022)
}
function hairdo(look: Look): Field {
  const { hair, beard } = look
  return (x, y, z) => {
    let d = 1
    const a = atan2(x, -z)
    const strand = 0.0016 * sin(a * 42 + 9 * sin(y * 31)) + 0.0011 * sin(a * 77 + y * 60)
    // The hairline runs from the temples over the brow.
    const open = egg(x, y - 0.052, z - 0.095, 0.0645, 0.105, 0.082)
    if (hair === 'hat' || hair === 'cap') {
      const rib = 0.0014 * sin(a * 40)
      d = max(egg(x, y - 0.128, z + 0.01, 0.0865, hair === 'cap' ? 0.092 : 0.108, 0.104), 0.121 - y + 0.1 * (z + 0.01)) + rib
      const brim = 0.133 + 0.1 * (-z - 0.01)
      d = min(d, hypot(hypot(x / 0.0835, (z + 0.01) / 0.1005) * 0.09 - 0.09, (y - brim) * 0.55) - 0.0105 + rib)
      if (hair === 'hat') d = min(d, hypot(x, y - 0.247, z + 0.012) - 0.028 - 0.003 * sin(x * 300) * sin(y * 290) * sin(z * 310))
      const back = carved(egg(x, y - 0.094, z + 0.022, 0.0785, 0.055, 0.082), open, 0.01) + strand
      d = min(d, back)
    } else if (hair !== 'bald') {
      let cap = egg(x, y - 0.124, z + 0.015, 0.0815, 0.1, 0.0985)
      if (hair === 'bob') {
        const fall = egg(x, y - 0.055, z + 0.024, 0.0925, 0.092, 0.08)
        cap = mixed(cap, max(fall, -y - 0.018), 0.03)
      }
      if (hair === 'short') cap = max(cap, 0.055 - y + 0.35 * max(0, z + 0.02))
      cap = carved(cap, open, 0.012)
      if (hair === 'bun') cap = mixed(cap, hypot(x, y - 0.165, z + 0.108) - 0.036, 0.012)
      d = cap + strand
    } else {
      // A thin wreath of hair remains.
      d = max(egg(x, y - 0.1, z + 0.012, 0.0795, 0.07, 0.094), y - 0.115 - 0.02 * cos(a), 0.05 - y, z - 0.012) + strand
    }
    if (beard) {
      let b = egg(x, y - 0.012, z - 0.04, 0.0575, 0.05, 0.057)
      b = max(b, y - 0.052 - 0.9 * max(0, abs(x) - 0.03))
      b = carved(b, egg(x, y - 0.0395, z - 0.094, 0.021, 0.0095, 0.02), 0.006)
      if (beard === 'long') b = mixed(b, egg(x, y + 0.075, z - 0.066, 0.06, 0.115, 0.036), 0.03)
      b = min(b, limb(abs(x), y, z, [0.004, 0.0545, 0.0935], [0.0245, 0.0445, 0.083], 0.0058, 0.0042))
      d = min(d, b + 0.0014 * sin(x * 420 + 5 * sin(y * 90)) + strand)
    }
    return d
  }
}

// A skin made once serves everybody of the same build.
const skins = new Map<string, Skin>()
function* skinOf(key: string, f: () => Field, lo: V, hi: V, cell: number): Generator<void, Skin> {
  let s = skins.get(key)
  if (!s) skins.set(key, (s = seamed(yield* mesh(f(), lo, hi, cell))))
  return s
}
const cloth = new SurfaceMaterial({ vertexColors: true, roughness: 0.86 })
const wool = new Map<string, SurfaceMaterial>()
// One turn around the body by 80 cm of height, stitch by stitch.
function knitted(top: string, accent: string, yoke: boolean) {
  const key = top + accent + yoke
  let m = wool.get(key)
  if (m) return m
  const cols = 96,
    rows = 100,
    cw = 1024 / cols,
    ch = 1024 / rows
  // A chart of eight stitches: small trees, crosses and dots.
  const chart = ['........', '#...#...', '........', '########', '........', '...#....', '..###...', '.#####..', '...#....', '..###...', '.#####..', '#######.', '...#....', '........', '########', '........', '#.#.#.#.', '.#.#.#.#', '........', '..#...#.']
  const map = painted(1024, 1024, (c) => {
    c.fillStyle = top
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        // Rows are counted from the collar down.
        const row = j - 7
        const on = yoke ? row >= 0 && row < chart.length && chart[row][i % 8] === '#' : j % 34 === 30 || j % 34 === 32
        const x = i * cw,
          y = j * ch
        c.strokeStyle = on ? accent : top
        c.lineWidth = 4.6
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(x + 1.6, y)
        c.lineTo(x + cw / 2, y + ch * 0.78)
        c.lineTo(x + cw - 1.6, y)
        c.stroke()
        c.strokeStyle = 'rgba(0,0,0,.34)'
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(x + 0.3, y + ch * 0.1)
        c.lineTo(x + cw / 2, y + ch * 0.98)
        c.lineTo(x + cw - 0.3, y + ch * 0.1)
        c.stroke()
      }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  m = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0016, vertexColors: true, roughness: 0.95 })
  wool.set(key, m)
  return m
}
const flesh = new SurfaceMaterial({ vertexColors: true, roughness: 0.56 })

export type Figure = {
  root: Group
  // Radians the head may still turn towards somebody.
  update: (t: number, dt: number, toward?: { yaw: number; pitch: number }, talking?: boolean | 'song', stride?: number) => void
}
export function* figure(look: Look, pose: Pose, seat = 0): Generator<void, Figure> {
  const f = frames[look.build]
  const skin = rgb(look.skin ?? '#e6b496'),
    hair = rgb(look.tint),
    top = rgb(look.top),
    accent = rgb(look.accent),
    legs = rgb(look.legs),
    leather = rgb('#3a2a20')
  const sleeve = look.wear === 'coat'
  const jumper = !sleeve && look.wear !== 'robe'
  const plain: V = [1, 1, 1]
  const trunk = yield* skinOf('torso ' + look.build + look.wear, () => torso(f, look.wear), [-0.3, look.wear === 'robe' ? -0.88 : look.wear ? -0.62 : -0.14, -0.25], [0.3, 0.55, 0.25], 0.0105)
  const root = new Group(),
    body = new Group()
  root.scale.setScalar(f.scale * (look.size ?? 1))
  root.add(body)
  const part = (g: Geometry, m: SurfaceMaterial, into: Group) => {
    const o = new Mesh(g, m)
    o.receiveShadow = o.castShadow = true
    into.add(o)
    return o
  }
  const chest = new Group()
  body.add(chest)
  const knit = knitted(look.top, look.accent, true),
    sleeves = knitted(look.top, look.accent, false)
  if (jumper) {
    const hem = look.wear === 'skirt' ? 0.075 : -0.055
    part(yield* dress(cut(trunk, (y) => y >= hem), () => plain), knit, chest)
    part(yield* dress(cut(trunk, (y) => y < hem), () => legs), cloth, chest)
  } else
    part(
      yield* dress(trunk, (x, y, z) => {
        if (look.wear === 'robe') return y > 0.47 ? accent : top
        if (look.sack) {
          // White fur along the opening and the hem, a broad belt.
          if (y > 0.035 && y < 0.085) return z > 0 && abs(x) < 0.032 ? [0.62, 0.42, 0.14] : [0.02, 0.016, 0.014]
          return y > 0.445 || y < -0.55 || (abs(x) < 0.026 && z > 0) ? accent : top
        }
        return y > 0.455 ? accent : abs(x) < 0.006 && z > 0 ? leather : top
      }),
      cloth,
      chest,
    )
  if (look.sack) {
    const burlap = rgb('#8a6a42')
    const load = yield* skinOf('sack', () => (x, y, z) => {
      const fold = 0.006 * sin(13 * atan2(x - 0.02, y - 0.34)) * ease((y - 0.12) / 0.2) + 0.004 * sin(x * 31 + y * 17)
      const bag = egg(x - 0.02, y - 0.13, z + 0.275, 0.205, 0.235 + 0.05 * ease(y / 0.3), 0.165) + fold
      const neck = limb(x, y, z, [0.03, 0.3, -0.25], [0.085, 0.47, -0.115], 0.055, 0.03) + fold
      const strap = min(limb(x, y, z, [0.085, 0.47, -0.115], [0.12, 0.487, 0], 0.026, 0.02), limb(x, y, z, [0.12, 0.487, 0], [0.13, 0.36, 0.125], 0.02), limb(x, y, z, [0.13, 0.36, 0.125], [0.185, 0.23, 0.09], 0.02), limb(x, y, z, [0.185, 0.23, 0.09], [0.2, 0.15, -0.03], 0.02), limb(x, y, z, [0.2, 0.15, -0.03], [0.14, 0.12, -0.2], 0.02))
      return min(mixed(bag, neck, 0.06), strap)
    }, [-0.24, -0.16, -0.48], [0.27, 0.54, 0.18], 0.0105)
    part(yield* dress(load, (x, y) => blend(burlap, [0.05, 0.03, 0.015], 0.18 + 0.16 * sin(x * 160) * sin(y * 160))), cloth, chest)
  }
  yield
  // Shoulders, elbows, hips and knees turn as nested groups.
  const upper = yield* skinOf('upper', () => upperArm, [-0.09, -0.35, -0.09], [0.09, 0.08, 0.09], 0.008)
  const lower = yield* skinOf('lower', () => forearm, [-0.07, -0.41, -0.07], [0.07, 0.07, 0.08], 0.0046)
  const joint = (into: Group, x: number, y: number, z: number) => {
    const g = new Group()
    g.position.set(x, y, z)
    into.add(g)
    return g
  }
  const arms: { shoulder: Group; elbow: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const shoulder = joint(body, s * f.shoulder, 0.418, -0.008),
      elbow = joint(shoulder, 0, -0.27 * f.arm, 0)
    shoulder.scale.setScalar(1)
    const a = part(yield* dress(upper, () => (jumper ? plain : top), 1 / 3), jumper ? sleeves : cloth, shoulder)
    a.scale.set(1, f.arm, 1)
    const wrist = -0.237
    for (const b of [
      part(yield* dress(cut(lower, (y) => y >= wrist), () => (jumper ? plain : top), 1 / 4), jumper ? sleeves : cloth, elbow),
      // Nobody goes out without mittens.
      sleeve
        ? part(yield* dress(cut(lower, (y) => y < wrist), (_x, y) => (look.sack ? [0.05, 0.035, 0.025] : y > -0.265 ? accent : blend(accent, legs, 0.35))), cloth, elbow)
        : part(yield* dress(cut(lower, (y) => y < wrist), (_x, y) => blend(skin, [0.62, 0.2, 0.13], y < -0.32 ? 0.28 : 0.1)), flesh, elbow),
    ])
      b.scale.set(-s * f.arm, f.arm, f.arm)
    arms.push({ shoulder, elbow, s })
  }
  yield
  const hip = yield* skinOf('thigh', () => thigh, [-0.12, -0.52, -0.12], [0.12, 0.11, 0.12], 0.0105)
  const calf = yield* skinOf('shin', () => shin, [-0.09, -0.49, -0.1], [0.09, 0.08, 0.2], 0.0085)
  const limbs: { top: Group; knee: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const top = joint(body, s * 0.082, -0.03, 0),
      knee = joint(top, 0, -0.42 * f.leg, 0)
    part(yield* dress(hip, () => legs), cloth, top).scale.set(1, f.leg, 1)
    part(yield* dress(calf, (_x, y) => (y < -0.455 ? [0.012, 0.01, 0.01] : y < -0.3 ? leather : legs)), cloth, knee).scale.set(1, f.leg, 1)
    limbs.push({ top, knee, s })
  }
  yield
  // The head sits on a neck that disappears in the collar.
  const neck = joint(body, 0, 0.545, 0.004)
  neck.scale.setScalar(f.head * 1.05)
  const visage = yield* skinOf('face', () => face, [-0.1, -0.1, -0.125], [0.1, 0.235, 0.125], 0.0036)
  const brow = blend(hair, [0.03, 0.02, 0.015], 0.35)
  part(
    yield* dress(visage, (x, y, z) => {
      const s = abs(x)
      let c = skin
      c = blend(c, [0.66, 0.2, 0.14], 0.34 * exp(-(((s - 0.04) / 0.018) ** 2) - ((y - 0.066) / 0.016) ** 2) * Number(z > 0.03))
      c = blend(c, [0.62, 0.17, 0.12], 0.3 * exp(-((x / 0.013) ** 2) - ((y - 0.068) / 0.011) ** 2) * Number(z > 0.085))
      const lip = exp(-((x / 0.02) ** 4) - ((y - 0.0395) / (look.build === 'man' ? 0.0078 : 0.0088)) ** 4) * Number(z > 0.074)
      c = blend(c, look.build === 'man' ? [0.42, 0.14, 0.1] : [0.46, 0.09, 0.08], 0.72 * lip)
      const arch = 0.1175 + 0.0055 * sin(min(1, max(0, (s - 0.012) / 0.036)) * 2.6)
      const thickBrow = look.build === 'man' ? 0.0042 : 0.0029
      if (s > 0.011 && s < 0.05 && z > 0.04) c = blend(c, brow, 0.85 * exp(-(((y - arch) / thickBrow) ** 4)))
      // A blue shadow under the lids and on a shaven chin.
      c = blend(c, [0.33, 0.17, 0.15], 0.3 * exp(-(((s - 0.031) / 0.015) ** 2) - ((y - 0.092) / 0.012) ** 2) * Number(z > 0.05))
      if (look.build === 'man') c = blend(c, [0.24, 0.17, 0.15], 0.2 * ease((0.062 - y) / 0.03) * Number(z > 0.01 && y > -0.02))
      return c
    }),
    flesh,
    neck,
  )
  yield
  const kind = look.hair + (look.beard ? ' beard ' + look.beard : '')
  const mop = yield* skinOf('hair ' + kind, () => hairdo(look), [-0.115, look.beard === 'long' ? -0.21 : -0.05, -0.155], [0.115, 0.285, 0.125], look.hair === 'hat' ? 0.0046 : 0.0042)
  const capped = look.hair === 'hat' || look.hair === 'cap'
  part(
    yield* dress(mop, (x, y, z) => {
      const line = 0.86 + 0.24 * sin(atan2(x, -z) * 90 + y * 40)
      if (capped && y > 0.117 + 0.1 * (-z - 0.01) - 0.012) {
        const rib = 0.9 + 0.12 * sin(atan2(x, -z) * 40)
        const c = y > 0.215 || (y > 0.165 && y < 0.176) ? accent : top
        return [c[0] * rib, c[1] * rib, c[2] * rib]
      }
      return [hair[0] * line, hair[1] * line, hair[2] * line]
    }),
    cloth,
    neck,
  )
  yield
  // Eyes: a wet ball with iris and pupil, and lids that close over it.
  const iris = rgb(look.tint === '#241a16' || look.tint === '#4a3021' ? '#5c3b22' : '#5d7f93')
  for (const s of [-1, 1]) {
    const ball = part(sphere(eyes.r, 28, 20, (a) => (a < 0.2 ? [0.006, 0.006, 0.008] : a < 0.43 ? blend(iris, [0.01, 0.01, 0.012], a > 0.39 ? 0.6 : 0) : [0.66, 0.6, 0.56])), wet, neck)
    ball.position.set(s * eyes.x, eyes.y, eyes.z)
  }
  const lids = joint(neck, 0, eyes.y, eyes.z)
  const under = joint(neck, 0, eyes.y, eyes.z)
  const lidSkin = blend(skin, [0.5, 0.2, 0.15], 0.22)
  for (const s of [-1, 1]) {
    part(lid(eyes.r + 0.0013, lidSkin, brow), flesh, lids).position.set(s * eyes.x, 0, 0)
    part(lid(eyes.r + 0.0011, lidSkin, lidSkin), flesh, under).position.set(s * eyes.x, 0, 0)
  }
  under.rotation.x = Math.PI - 0.12
  if (look.glasses) {
    const rim = new SurfaceMaterial({ color: '#2a2320', roughness: 0.35, metalness: 0.4 })
    const g = yield* skinOf('glasses', () => (x, y, z) => {
      const s = abs(x)
      const ring = hypot(hypot((s - 0.0325) * 0.92, y - 0.096) - 0.0205, z - 0.0935 + 0.35 * max(0, s - 0.03)) - 0.0016
      return min(ring, limb(s, y, z, [0, 0.1, 0.0965], [0.012, 0.1, 0.0945], 0.0014), limb(s, y, z, [0.054, 0.1, 0.085], [0.079, 0.1, 0.0], 0.0015))
    }, [-0.09, 0.066, -0.01], [0.09, 0.126, 0.106], 0.0019)
    part(yield* dress(g, () => [1, 1, 1]), rim, neck)
  }

  const sitting = seat > 0
  body.position.y = sitting ? seat / root.scale.x + 0.075 : 0.03 + 0.42 * f.leg + 0.475 * f.leg
  for (const { top, knee, s } of limbs) {
    if (!sitting) continue
    const drop = (body.position.y - 0.03 - 0.475 * f.leg) / (0.42 * f.leg)
    const a = Math.acos(max(-0.2, min(1, drop)))
    top.rotation.set(-a, s * 0.12, 0, 'YXZ')
    knee.rotation.x = a + (look.build === 'child' ? 0.1 : -0.05)
  }
  const rest: Record<Pose, [V, number][]> = {
    stand: [
      [[0.06, 0, -0.1], -0.22],
      [[0.04, 0, 0.1], -0.26],
    ],
    clasp: [
      [[-0.38, 0.5, -0.08], -1.16],
      [[-0.44, -0.47, 0.08], -1.12],
    ],
    sit: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.46, -0.26, 0.05], -0.74],
    ],
    mug: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.55, -0.5, 0.06], -1.62],
    ],
    table: [
      [[-0.66, 0.5, -0.05], -1.02],
      [[-0.7, -0.45, 0.05], -0.98],
    ],
  }
  let blink = 1.5 + 3 * Math.random(),
    yaw = 0,
    pitch = 0,
    lively = 0,
    song = 0
  const phase = Math.random() * 9
  const update: Figure['update'] = (t, dt, toward, talking = false, stride) => {
    const k = 1 - exp(-dt * 3.2)
    const idle = 0.09 * sin(0.31 * t + phase) + 0.05 * sin(0.83 * t + 2 * phase)
    const seen = toward && abs(toward.yaw) < 1.9
    yaw += ((seen ? max(-1.05, min(1.05, toward.yaw)) : idle * 1.6) - yaw) * k
    pitch += ((seen ? max(-0.5, min(0.42, toward.pitch)) : 0.05) - pitch) * k
    lively += (Number(talking === true) - lively) * k
    song += (Number(talking === 'song') - song) * k
    const nod = lively * 0.045 * sin(t * 5.3)
    // Singers lift the chin and sway with the bars, all of them together.
    const bar = sin((t * Math.PI) / 2.16)
    neck.rotation.set(-pitch * (1 - 0.7 * song) + nod - song * (0.1 + 0.04 * sin((t * Math.PI) / 1.08)), yaw * (1 - 0.6 * song), idle * 0.25 + lively * 0.04 * sin(t * 2.1) + song * 0.07 * bar, 'YXZ')
    // Breath lifts the chest and the shoulders a little.
    const breath = sin(t * 1.45 + phase)
    const stout = look.sack ? 1.13 : 1
    chest.scale.set(stout + 0.004 * breath, 1, stout * stout + 0.012 * breath)
    const walk = stride === undefined ? 0 : sin(stride)
    if (!sitting) {
      body.rotation.set(0, yaw * 0.12, 0.012 * sin(0.42 * t + phase))
      if (stride !== undefined) {
        body.position.y = 0.03 + 0.895 * f.leg - 0.022 * abs(sin(stride))
        for (const { top, knee, s } of limbs) {
          top.rotation.x = -0.4 * walk * s
          knee.rotation.x = 0.12 + 0.62 * max(0, cos(stride) * s)
        }
      } else
        for (const { top, knee, s } of limbs) {
          top.rotation.set(0, s * 0.1, s * 0.025, 'YXZ')
          knee.rotation.x = 0.02
        }
    } else body.rotation.set(0, yaw * 0.1, song * 0.028 * bar)
    for (const { shoulder, elbow, s } of arms) {
      const [[a, b, c], e] = rest[pose][s < 0 ? 0 : 1]
      // The right hand helps with the story.
      const tell = s > 0 && pose !== 'mug' ? lively : 0
      const sip = pose === 'mug' && s > 0 ? ease((sin(0.23 * t + phase) - 0.86) / 0.1) : 0
      shoulder.rotation.set(
        a + 0.012 * breath + 0.42 * walk * s - tell * (0.1 + 0.12 * sin(t * 2.7)) - 0.42 * sip,
        b + tell * 0.35,
        c + 0.04 * tell,
        'YXZ',
      )
      elbow.rotation.set(e - tell * (0.2 + 0.24 * sin(t * 3.4 + 1)) - 0.62 * sip - 0.2 * abs(walk), 0, 0)
    }
    blink -= dt
    if (blink < 0) blink = 2 + 4 * Math.random()
    const shut = max(0, 1 - abs(blink - 0.09) / 0.09)
    lids.rotation.x = 0.36 - 0.12 * pitch + 0.78 * shut
  }
  // Knitwear and folds do not show from across the square.
  const all: Mesh[] = []
  root.traverse((o) => {
    if (o instanceof Mesh) all.push(o)
  })
  for (const part of all) {
    if (part.geometry.index!.count < 1200) {
      if (part.geometry.bounds ? part.geometry.bounds.radius < 0.05 : part.geometry.computeBoundingSphere().radius < 0.05) within(part, 16)
      continue
    }
    const twin = standIn(part, coarse(part.geometry, 0.021), 8.5)
    twin.castShadow = false
    part.add(twin)
    yield
  }
  update(0, 1)
  return { root, update }
}
const wet = new SurfaceMaterial({ vertexColors: true, roughness: 0.13 })
// A ball whose pole looks along +z. The paint depends on the angle to it.
function sphere(r: number, n: number, m: number, paint: (angle: number) => V, to = Math.PI) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = (j / m) ** 1.35 * to,
        b = (i / n) * Math.PI * 2
      const p = [sin(a) * cos(b), sin(a) * sin(b), cos(a)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...paint(a))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
// Half a shell over the eye. Its lower edge carries the lashes.
function lid(r: number, tone: V, edge: V) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const n = 20,
    m = 9
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      // From the rim, just above the middle of the eye, over the top.
      const lift = 0.3 + (j / m) * 1.5,
        b = (i / n) * Math.PI
      const p = [cos(b), sin(b) * sin(lift), sin(b) * cos(lift)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...(j ? tone : edge))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
