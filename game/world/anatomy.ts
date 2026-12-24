// The shapes of people as signed distances, turned into closed skins. Nothing
// here touches the page or the engine, so a worker can do the counting.
import type { Look, Pose } from '../interiors.ts'
import { ease } from '../region.ts'

export type V = [number, number, number]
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

export type Skin = { position: Float32Array; normal: Float32Array; shade: Float32Array; index: Uint32Array; own?: number }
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
export const frames: Record<Look['build'], Frame> = {
  man: { shoulder: 0.182, chest: [0.168, 0.17, 0.116], waist: [0.15, 0.16, 0.118], hips: [0.152, 0.12, 0.116], bust: 0, arm: 1, leg: 1, head: 1, scale: 1.02 },
  woman: { shoulder: 0.158, chest: [0.142, 0.16, 0.1], waist: [0.126, 0.15, 0.1], hips: [0.158, 0.125, 0.12], bust: 0.052, arm: 0.94, leg: 0.97, head: 0.97, scale: 0.95 },
  child: { shoulder: 0.15, chest: [0.138, 0.15, 0.1], waist: [0.134, 0.15, 0.104], hips: [0.134, 0.115, 0.104], bust: 0, arm: 0.92, leg: 0.88, head: 1.32, scale: 0.72 },
}
const folds = (x: number, y: number, z: number) =>
  0.0028 * sin(y * 61 + 7 * sin(x * 13 + z * 9)) * sin(x * 21 + z * 17 + 1.3) + 0.0014 * sin(y * 128 + x * 37)

function torso(f: Frame, wear: Look['wear'], round = false): Field {
  const { chest, waist, hips, shoulder, bust } = f
  return (x, y, z) => {
    let d = egg(x, y - 0.02, z, ...hips)
    d = mixed(d, egg(x, y - 0.16, z - 0.004, ...waist), 0.09)
    d = mixed(d, egg(x, y - 0.33, z, ...chest), 0.09)
    d = mixed(d, limb(x, y, z, [-shoulder + 0.04, 0.402, -0.008], [shoulder - 0.04, 0.402, -0.008], 0.05), 0.07)
    // The neck slopes down into the shoulders.
    d = mixed(d, limb(abs(x), y, z, [0.02, 0.482, -0.014], [shoulder - 0.03, 0.402, -0.01], 0.036, 0.046), 0.05)
    if (round) d = mixed(d, egg(x, y - 0.13, z - 0.05, 0.185, 0.19, 0.165), 0.1)
    if (bust) d = mixed(d, hypot(abs(x) - 0.058, y - 0.31, z - 0.062) - bust, 0.05)
    // A rolled collar around the neck.
    d = mixed(d, hypot(hypot(x, z + 0.012) - 0.056, (y - 0.494) * 0.75) - 0.019, 0.02)
    d += folds(x, y, z) * (0.5 + 1.2 * exp(-(((y - 0.12) / 0.09) ** 2)))
    if (wear) {
      const long = wear === 'robe' ? 0.82 : wear === 'coat' ? 0.42 : 0.56
      const t = max(0, min(1, -y / long))
      const a = atan2(x, z)
      const flare = wear === 'coat' ? 0.03 : 0.075
      const r = 0.148 + (round ? 0.052 : 0) + flare * t + 0.011 * t * sin(a * 11 + sin(a * 3)) + 0.006 * t * sin(a * 23)
      const skirt = max(hypot(x, z / 0.84) - r, y - 0.09, -y - long) * 0.82
      d = mixed(d, skirt, 0.03)
      if (wear === 'coat') d -= 0.012
    } else if (y > -0.055) d -= 0.007
    return d
  }
}
const upperArm: Field = (x, y, z) => limb(x, y, z, [0, 0, 0], [0, -0.275, 0], 0.056, 0.045) + 1.5 * folds(x * 2, y, z * 2)
type Hand = 'open' | 'grip' | 'mitten' | 'fist'
const forearm = (kind: Hand): Field => (x, y, z) => {
  let d = limb(x, y, z, [0, 0, 0], [0, -0.205, 0], 0.044, 0.035) + 1.3 * folds(x * 2, y + 0.4, z * 2)
  // The cuff, a flat palm, four fingers with a light curl and the thumb.
  d = min(d, max(hypot(x, z) - 0.036, abs(y + 0.215) - 0.02))
  let hand = limb(x, y, z, [0, -0.2, 0], [0, -0.25, 0.002], 0.021, 0.023)
  if (kind === 'mitten' || kind === 'fist') {
    // Thick knitted mittens, or the same hand closed around something.
    hand = mixed(hand, limb(x, y, z, [0, -0.215, 0], [0, -0.24, 0], 0.036, 0.034), 0.01)
    if (kind === 'fist') hand = mixed(hand, egg(x + 0.02, y + 0.292, z, 0.044, 0.042, 0.047), 0.02)
    else hand = mixed(hand, egg(x + 0.006, y + 0.313, z, 0.025, 0.068, 0.044), 0.02)
    hand = mixed(hand, limb(x, y, z, [-0.004, -0.262, 0.03], [-0.02, -0.312, 0.053], 0.017, 0.0145), 0.012)
    return min(d, hand + 0.0011 * sin(y * 520) * sin(atan2(x, z) * 16))
  }
  hand = mixed(hand, egg(x, y + 0.285, z - 0.002, 0.0155, 0.046, 0.039), 0.02)
  let fingers = 1
  for (let i = 0; i < 4; i++) {
    const w = 0.0285 - i * 0.0185,
      l = [0.05, 0.057, 0.053, 0.041][i]
    const k: V = [-0.004, -0.322, w],
      m: V = kind === 'grip' ? [-0.03, -0.322 - l * 0.42, w * 0.96] : [-0.009, -0.322 - l * 0.55, w * 0.98],
      e: V = kind === 'grip' ? [-0.066, -0.322 - l * 0.24, w * 0.9] : [-0.021, -0.322 - l, w * 0.94]
    fingers = min(fingers, limb(x, y, z, k, m, 0.0088, 0.008), limb(x, y, z, m, e, 0.008, 0.0068))
  }
  hand = mixed(hand, fingers, 0.008)
  hand = mixed(hand, min(limb(x, y, z, [-0.002, -0.262, 0.03], kind === 'grip' ? [-0.03, -0.276, 0.05] : [-0.012, -0.3, 0.05], 0.0125, 0.0095), kind === 'grip' ? limb(x, y, z, [-0.03, -0.276, 0.05], [-0.06, -0.284, 0.04], 0.0095, 0.0078) : limb(x, y, z, [-0.012, -0.3, 0.05], [-0.02, -0.332, 0.05], 0.0095, 0.0078)), 0.012)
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

export const eyes = { x: 0.0315, y: 0.098, z: 0.0645, r: 0.0122 }
// No two families share a head. Below the eyes a face may be longer or
// shorter, with its own jaw, cheeks and nose. Children have small noses,
// full cheeks and hardly any chin.
type Traits = { key: string; jaw: number; cheek: number; nose: number; long: number; soft: number }
export const lengthened = (y: number, long: number) => (y < 0.098 ? 0.098 - (0.098 - y) / long : y)
export const seedOf = (look: Look) => [...(look.tint + look.top)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7)
export function traits(look: Look): Traits {
  if (look.build === 'child') return { key: 'child', jaw: 0.9, cheek: 1.24, nose: 0.68, long: 0.9, soft: 1 }
  const n = seedOf(look) % 3
  const man = look.build === 'man'
  const [jaw, cheek, nose, long] = man
    ? ([[1, 1, 1.02, 1], [1.12, 0.96, 1.22, 1.05], [1.04, 1.12, 1.1, 0.97]] as const)[look.sack ? 2 : n]
    : ([[0.93, 1.06, 0.84, 0.97], [0.98, 1.16, 0.92, 0.94], [0.9, 0.98, 0.96, 1.01]] as const)[n]
  return { key: (man ? 'man' : 'woman') + (look.sack ? 2 : n), jaw, cheek, nose, long, soft: man ? 0 : 0.7 }
}
const face = ({ jaw, cheek, nose, long, soft }: Traits): Field => (x, y0, z) => {
  const y = y0 > -0.02 ? lengthened(y0, long) : y0 - 0.118 * (1 - 1 / long)
  const s = abs(x)
  let d = egg(x, y - 0.118, z + 0.008, 0.075, 0.094, 0.092)
  d = mixed(d, egg(x, y - 0.05, z - 0.022, 0.054 * jaw, 0.06, 0.06), 0.034)
  d = mixed(d, hypot((x * 0.8) / jaw, y - 0.008, z - 0.063 + 0.004 * soft) - 0.018 + 0.002 * soft, 0.03)
  d = mixed(d, hypot(s - 0.036, y - 0.066, z - 0.05) - 0.025 * cheek, 0.028)
  d = mixed(d, limb(s, y, z, [0.006, 0.1165, 0.083], [0.042, 0.119, 0.066], 0.0085 - 0.004 * soft), 0.016)
  d = carved(d, hypot(s - 0.031, y - 0.098, z - 0.0905) - 0.0165, 0.012)
  d = mixed(d, limb(x, y, z, [0, 0.104, 0.082], [0, 0.071, 0.1 - 0.014 * (1 - nose)], 0.0068 * (0.6 + 0.4 * nose), 0.0095 * nose), 0.012)
  d = mixed(d, hypot(x, y - 0.0685, z - 0.1 + 0.018 * (1 - nose)) - 0.0108 * nose, 0.007)
  d = mixed(d, hypot(s - 0.0098 * nose, y - 0.0655, z - 0.0915 + 0.012 * (1 - nose)) - 0.0068 * nose, 0.005)
  d = carved(d, hypot(s - 0.0062 * nose, y - 0.0585, z - 0.0965 + 0.014 * (1 - nose)) - 0.0026, 0.003)
  // The corners of the mouth are turned up a little.
  const m = y - 7 * s * s
  d = mixed(d, egg(x, m - 0.0445, z - 0.0845, 0.0225, 0.0056, 0.0078), 0.006)
  d = mixed(d, egg(x, m - 0.0345, z - 0.0825, 0.0185, 0.0068 + 0.0008 * soft, 0.0082), 0.006)
  d = carved(d, limb(s, m, z, [0, 0.0395, 0.0945], [0.023, 0.0398, 0.0835], 0.0014), 0.003)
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
    // Locks lie side by side, single hairs are left to the texture.
    const strand = 0.0019 * sin(a * 11 + 2.2 * sin(y * 24 + a)) + 0.0011 * sin(a * 23 - 3 * sin(y * 19))
    // The hairline runs from the temples over the brow.
    const brow = look.build === 'child' ? 0.105 : hair === 'bun' ? 0.128 : hair === 'short' ? 0.12 : 0.111
    const open = egg(x, y - 0.052, z - 0.095, 0.0665, brow, 0.082) + 0.0012 * sin(x * 210 + 1) + 0.0014 * sin(x * 97)
    if (look.sack) {
      // A long felt cap that tips over, with fur around the brow.
      const fluff = 0.0022 * sin(x * 230 + y * 70) * sin(z * 210 + y * 120) + 0.0014 * sin(x * 410) * sin(y * 380) * sin(z * 400)
      d = max(limb(x, y, z, [0, 0.14, -0.01], [0.004, 0.262, -0.03], 0.09, 0.052), 0.135 - y)
      d = mixed(d, limb(x, y, z, [0.004, 0.262, -0.03], [0.062, 0.322, -0.075], 0.05, 0.03), 0.03)
      d = mixed(d, limb(x, y, z, [0.062, 0.322, -0.075], [0.118, 0.262, -0.108], 0.029, 0.014), 0.02) + 0.0016 * sin(y * 90 + x * 40)
      const brim = 0.15 + 0.1 * (-z - 0.01)
      d = min(d, hypot(hypot(x / 0.0855, (z + 0.01) / 0.1025) * 0.091 - 0.091, (y - brim) * 0.62) - 0.0165 + fluff)
      d = min(d, hypot(x - 0.124, y - 0.236, z + 0.112) - 0.03 + 1.6 * fluff)
      d = min(d, carved(egg(x, y - 0.094, z + 0.022, 0.0785, 0.055, 0.082), open, 0.01) + strand)
    } else if (hair === 'hat' || hair === 'cap') {
      const rib = 0.0014 * sin(a * 40)
      d = max(egg(x, y - 0.134, z + 0.01, 0.0865, hair === 'cap' ? 0.092 : 0.108, 0.104), 0.13 - y + 0.1 * (z + 0.01)) + rib
      const brim = 0.142 + 0.1 * (-z - 0.01)
      d = min(d, hypot(hypot(x / 0.0835, (z + 0.01) / 0.1005) * 0.09 - 0.09, (y - brim) * 0.55) - 0.0105 + rib)
      if (hair === 'hat') d = min(d, hypot(x, y - 0.253, z + 0.012) - 0.028 - 0.003 * sin(x * 300) * sin(y * 290) * sin(z * 310))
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
      // A knot low at the neck or high on the crown, wound in a spiral.
      if (hair === 'bun') {
        const high = seedOf(look) % 2
        const ky = high ? 0.222 : 0.15,
          kz = high ? -0.062 : -0.118
        const w = atan2(y - ky, x)
        cap = mixed(cap, egg(x, y - ky, z - kz, 0.043, high ? 0.033 : 0.041, 0.036) + 0.0024 * sin(3 * w + hypot(x, y - ky) * 260), 0.008)
      }
      // The parting, a little off the middle.
      if (hair !== 'short' && look.build !== 'man' && z > -0.05) cap += 0.0045 * exp(-(((x - 0.014) / 0.0045) ** 2)) * ease((y - 0.13) / 0.05)
      d = cap + strand
    } else {
      // A thin wreath of hair remains.
      d = max(egg(x, y - 0.1, z + 0.012, 0.0795, 0.07, 0.094), y - 0.115 - 0.02 * cos(a), 0.05 - y, z - 0.012) + strand
    }
    if (beard) {
      let b = egg(x, y - 0.012, z - 0.04, 0.0575, 0.05, 0.057)
      b = max(b, y - 0.052 - 0.9 * max(0, abs(x) - 0.03))
      b = carved(b, egg(x, y - 0.0395, z - 0.094, 0.021, 0.0095, 0.02), 0.006)
      if (beard === 'long') {
        b = mixed(b, limb(x * 0.86, y, z, [0, -0.01, 0.056], [0, -0.15, 0.108], 0.062, 0.05), 0.03)
        b = mixed(b, limb(x * 0.9, y, z, [0, -0.15, 0.108], [0.004, -0.27, 0.142], 0.05, 0.018), 0.04)
      }
      b = min(b, limb(abs(x), y, z, [0.004, 0.0545, 0.0935], [0.0245, 0.0445, 0.083], 0.0058, 0.0042))
      // Locks run down from the chin and swing a little.
      d = min(d, b + 0.0026 * sin(x * 118 + 2.4 * sin(y * 34)) + 0.0014 * sin(x * 260 - 3 * sin(y * 47)))
    }
    return d
  }
}

const sack: Field = (x, y, z) => {
  const fold = 0.006 * sin(13 * atan2(x - 0.02, y - 0.34)) * ease((y - 0.12) / 0.2) + 0.004 * sin(x * 31 + y * 17)
  const bag = egg(x - 0.02, y - 0.13, z + 0.275, 0.205, 0.235 + 0.05 * ease(y / 0.3), 0.165) + fold
  // Its gathered neck comes over the shoulder into the fist.
  const neck = min(limb(x, y, z, [0.03, 0.3, -0.25], [0.12, 0.476, -0.1], 0.055, 0.034), limb(x, y, z, [0.12, 0.476, -0.1], [0.145, 0.486, 0.03], 0.034, 0.026), limb(x, y, z, [0.145, 0.486, 0.03], [0.15, 0.4, 0.15], 0.026, 0.038)) + fold
  return mixed(bag, neck, 0.06)
}
const glasses: Field = (x, y, z) => {
  const s = abs(x)
  const ring = hypot(hypot((s - 0.0325) * 0.92, y - 0.096) - 0.0205, z - 0.0935 + 0.35 * max(0, s - 0.03)) - 0.0016
  return min(ring, limb(s, y, z, [0, 0.1, 0.0965], [0.012, 0.1, 0.0945], 0.0014), limb(s, y, z, [0.054, 0.1, 0.085], [0.079, 0.1, 0.0], 0.0015))
}
const mug: Field = (x, y, z) => {
  const wall = max(abs(hypot(x, z) - 0.036) - 0.0028, abs(y) - 0.045)
  const base = max(hypot(x, z) - 0.037, abs(y + 0.041) - 0.004)
  const ear = max(hypot(hypot(z - 0.042, y) - 0.022, x) - 0.0045, 0.034 - z)
  return min(wall, base, ear, max(hypot(x, z) - 0.035, abs(y - 0.026) - 0.002))
}
type Shape = { key: string; field: () => Field; lo: V; hi: V; cell: number }
export type Slot = 'torso' | 'sack' | 'upper' | 'left' | 'right' | 'thigh' | 'shin' | 'face' | 'hair' | 'glasses' | 'mug'
// Everything one person is made of. Equal keys mean equal skins, so people of
// the same build share theirs.
export function shapes(look: Look, pose: Pose): Partial<Record<Slot, Shape>> {
  const f = frames[look.build],
    who = traits(look),
    long = look.beard === 'long',
    coat = look.wear === 'coat'
  const arm = (kind: Hand): Shape => ({ key: 'lower ' + kind, field: () => forearm(kind), lo: [-0.085, -0.41, -0.07], hi: [0.07, 0.07, 0.09], cell: 0.0046 })
  const kind = look.hair + (look.beard ? ' beard ' + look.beard : '') + (look.hair === 'bun' ? seedOf(look) % 2 : '') + look.build + !!look.sack
  return {
    torso: { key: 'torso ' + look.build + look.wear + !!look.sack, field: () => torso(f, look.wear, look.sack), lo: [-0.3, look.wear === 'robe' ? -0.88 : look.wear ? -0.62 : -0.14, -0.25], hi: [0.3, 0.55, 0.29], cell: 0.0105 },
    sack: look.sack ? { key: 'sack', field: () => sack, lo: [-0.24, -0.16, -0.48], hi: [0.27, 0.54, 0.2], cell: 0.0105 } : undefined,
    upper: { key: 'upper', field: () => upperArm, lo: [-0.09, -0.35, -0.09], hi: [0.09, 0.08, 0.09], cell: 0.008 },
    left: arm(coat ? 'mitten' : 'open'),
    right: arm(coat ? (look.sack ? 'fist' : 'mitten') : pose === 'mug' ? 'grip' : 'open'),
    thigh: { key: 'thigh', field: () => thigh, lo: [-0.12, -0.52, -0.12], hi: [0.12, 0.11, 0.12], cell: 0.0105 },
    shin: { key: 'shin', field: () => shin, lo: [-0.09, -0.49, -0.1], hi: [0.09, 0.08, 0.2], cell: 0.0085 },
    face: { key: 'face ' + who.key, field: () => face(who), lo: [-0.1, -0.1, -0.125], hi: [0.1, 0.235, 0.125], cell: 0.0036 },
    hair: { key: 'hair ' + kind, field: () => hairdo(look), lo: [-0.115, long ? -0.31 : -0.05, -0.17], hi: [look.sack ? 0.165 : 0.115, look.sack ? 0.37 : 0.295, long ? 0.18 : 0.125], cell: look.hair === 'hat' ? 0.0046 : 0.0042 },
    glasses: look.glasses ? { key: 'glasses', field: () => glasses, lo: [-0.09, 0.066, -0.01], hi: [0.09, 0.126, 0.106], cell: 0.0019 } : undefined,
    mug: pose === 'mug' ? { key: 'mug', field: () => mug, lo: [-0.045, -0.052, -0.045], hi: [0.045, 0.052, 0.075], cell: 0.0032 } : undefined,
  }
}
export function* skinned({ field, lo, hi, cell }: Shape): Generator<void, Skin> {
  return seamed(yield* mesh(field(), lo, hi, cell))
}
