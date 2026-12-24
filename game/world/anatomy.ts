// The shapes of people as signed distances, turned into closed skins. Nothing
// here touches the page or the engine, so a worker can do the counting.
import type { Look, Pose } from '../interiors.ts'
import { ease } from '../region.ts'
import { complexion, head, hypot, type Traits } from './head.ts'
import { brink, grow, mass } from './hair.ts'

export type V = [number, number, number]
type Field = (x: number, y: number, z: number) => number
const { max, min, sin, cos, abs, atan2, exp } = Math
const mixed = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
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

export type Skin = { position: Float32Array; normal: Float32Array; shade: Float32Array; index: Uint32Array; own?: number; uv?: Float32Array; image?: Uint8ClampedArray }
// Surface nets. Blocks far from the surface are skipped by their distance.
// The net may be finer where the detail is: 'fine' names the cell at a place.
type Fine = (axis: number, at: number) => number
export function* mesh(f: Field, lo: V, hi: V, cell: number, fine?: Fine): Generator<void, Skin> {
  const axes = [0, 1, 2].map((i) => {
    const line: number[] = [lo[i]]
    while (line[line.length - 1] < hi[i] || line.length % 6 !== 1) line.push(line[line.length - 1] + (fine ? fine(i, line[line.length - 1]) : cell))
    return line
  })
  const [X, Y, Z] = axes
  const n = axes.map((l) => l.length) as V
  const [nx, ny, nz] = n
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const d = new Float32Array(nx * ny * nz).fill(1)
  const known = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz - 1; k += 6) {
    for (let j = 0; j < ny - 1; j += 6) {
      for (let i = 0; i < nx - 1; i += 6) {
        const middle = f((X[i] + X[i + 6]) / 2, (Y[j] + Y[j + 6]) / 2, (Z[k] + Z[k + 6]) / 2)
        const far = abs(middle) > hypot(X[i + 6] - X[i], Y[j + 6] - Y[j], Z[k + 6] - Z[k]) * 0.74
        for (let c = k; c <= k + 6; c++)
          for (let b = j; b <= j + 6; b++)
            for (let a = i; a <= i + 6; a++) {
              if (far) {
                if (d[at(a, b, c)] === 1) d[at(a, b, c)] = middle
              } else if (!known[at(a, b, c)]) {
                d[at(a, b, c)] = f(X[a], Y[b], Z[c])
                known[at(a, b, c)] = 1
              }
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
        position.push(X[i] + (x / m) * (X[i + 1] - X[i]), Y[j] + (y / m) * (Y[j + 1] - Y[j]), Z[k] + (z / m) * (Z[k + 1] - Z[k]))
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
  const e = fine ? 0.0007 : cell * 0.7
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
    for (const r of fine ? [0.004, 0.014] : [0.008, 0.022]) open += min(1, max(0, f(x + (nx / l) * r, y + (ny / l) * r, z + (nz / l) * r) / r))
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
  man: { shoulder: 0.172, chest: [0.163, 0.17, 0.116], waist: [0.15, 0.16, 0.118], hips: [0.152, 0.12, 0.116], bust: 0, arm: 1, leg: 1, head: 1, scale: 1.02 },
  woman: { shoulder: 0.15, chest: [0.142, 0.16, 0.1], waist: [0.126, 0.15, 0.1], hips: [0.158, 0.125, 0.12], bust: 0.052, arm: 0.94, leg: 0.97, head: 0.97, scale: 0.95 },
  child: { shoulder: 0.147, chest: [0.142, 0.15, 0.11], waist: [0.146, 0.15, 0.116], hips: [0.146, 0.115, 0.115], bust: 0, arm: 0.88, leg: 0.83, head: 1.33, scale: 0.72 },
}
// Creases come and go. Rings at an even distance would look like a quilt.
const folds = (x: number, y: number, z: number) =>
  (0.4 + 0.6 * sin(x * 9 + y * 7.3 + z * 11 + 2)) * 0.0028 * sin(y * 61 + 7 * sin(x * 13 + z * 9)) * sin(x * 21 + z * 17 + 1.3) + 0.0014 * sin(y * 128 + x * 37)

// Cloth is pushed together where a joint bends. The folds run aslant and only
// on the inside of the bend; elsewhere it falls smoothly.
const crease = (x: number, y: number, z: number, at: number, wide: number, inner: number, deep: number) => {
  const a = atan2(x, z)
  return -deep * exp(-(((y - at) / wide) ** 2)) * (0.45 + 0.55 * cos(a - inner)) * (sin(y * 150 + 2.2 * cos(a - inner + 0.6) + 1.3 * sin(y * 40)) + 0.3)
}
const drape = (x: number, y: number, z: number, deep: number) => deep * sin(y * 17 + 3 * sin(atan2(x, z) + y * 6)) * sin(y * 8 + 2 * atan2(x, z) + 1)
function torso(f: Frame, wear: Look['wear'], round = false): Field {
  const { chest, waist, hips, shoulder, bust } = f
  return (x, y, z) => {
    let d = egg(x, y - 0.02, z, ...hips)
    d = mixed(d, egg(x, y - 0.16, z - 0.004, ...waist), 0.09)
    d = mixed(d, egg(x, y - 0.33, z, ...chest), 0.09)
    d = mixed(d, limb(abs(x), y, z, [0, 0.414, -0.012], [shoulder - 0.032, 0.38, -0.01], 0.05, 0.041), 0.07)
    // The neck slopes down into the shoulders.
    d = mixed(d, limb(abs(x), y, z, [0.014, 0.47, -0.02], [shoulder - 0.042, 0.386, -0.012], 0.033, 0.038), 0.045)
    if (round) d = mixed(d, egg(x, y - 0.13, z - 0.05, 0.185, 0.19, 0.165), 0.1)
    if (bust) d = mixed(d, hypot(abs(x) - 0.058, y - 0.31, z - 0.062) - bust, 0.05)
    // A rolled collar around the neck.
    d = mixed(d, hypot(hypot(x, z + 0.016) - (bust || f.scale < 0.8 ? 0.05 : 0.0555), (y - 0.492) * 0.6) - 0.0165, 0.012)
    d += folds(x, y, z) * (wear === 'coat' ? 0.55 : 1) * (0.5 + 1.2 * exp(-(((y - 0.12) / 0.09) ** 2)))
    if (wear) {
      const long = wear === 'robe' ? 0.82 : wear === 'coat' ? (f.scale < 0.8 ? 0.34 : 0.42) : 0.56
      const t = max(0, min(1, -y / long))
      const a = atan2(x, z)
      const flare = wear === 'coat' ? 0.03 : 0.075
      // Heavy cloth falls in a few broad folds of unequal depth.
      const fold = wear === 'coat' && !round ? 0.0105 * t * sin(a * 5 + 1.9 * sin(a * 2 + 0.7) + 1.2 * t) + 0.004 * t * sin(a * 13 + 2.4 * sin(a * 3)) : 0.011 * t * sin(a * 11 + sin(a * 3)) + 0.006 * t * sin(a * 23)
      const hem = wear === 'coat' && !round ? 0.0035 * ease((0.03 - long - y) / 0.008) : 0
      const r = 0.148 + (round ? 0.052 : 0) + flare * t + fold + hem
      const skirt = max(hypot(x, z / 0.84) - r, y - 0.09, -y - long) * 0.82
      d = mixed(d, skirt, 0.03)
      if (wear === 'coat') d -= 0.012
      if (round) {
        // Thick fur around the neck, down the front and along the hem.
        const trim = max(ease((y - 0.412) / 0.016) * ease((0.128 - hypot(x, z + 0.01)) / 0.014), ease((-0.338 - y) / 0.014), z > 0 ? ease((0.036 - abs(x)) / 0.012) * (1 - ease((y - 0.022) / 0.01) * (1 - ease((y - 0.078) / 0.01))) : 0)
        d -= trim * (0.013 + 0.0035 * sin(x * 190 + 2 * sin(y * 90)) * sin(y * 170 + z * 60) + 0.002 * sin(z * 260 + x * 90))
        // The belt cuts in a little.
        d += 0.004 * exp(-(((y - 0.055) / 0.02) ** 2))
      }
      if (wear === 'coat' && !round && z > 0) {
        // One front laps over the other, and two pockets have flaps.
        d -= 0.0042 * ease((x + 0.018) / 0.009) * (1 - ease((x - 0.028) / 0.05))
        const s = abs(x)
        d -= 0.0062 * ease((s - 0.054) / 0.009) * (1 - ease((s - 0.128) / 0.009)) * ease((y - 0.012) / 0.008) * (1 - ease((y - 0.062) / 0.02))
      }
    } else if (y > -0.055) d -= 0.007
    return d
  }
}
const upperArm: Field = (x, y, z) => limb(x, y, z, [0, -0.012, 0], [0, -0.268, 0], 0.0455, 0.0425) + crease(x, y, z, -0.262, 0.055, 0, 0.0042) + crease(x, y, z, -0.03, 0.05, 2.4, 0.0016) + drape(x, y, z, 0.0022)
// The sleeve down to its cuff. Bare hands are nets of their own.
const forearm = (kind?: 'mitten' | 'fist'): Field => (x, y, z) => {
  let d = limb(x, y, z, [0, 0, 0], [0, -0.205, 0], 0.0462, 0.0355) + crease(x, y, z, -0.01, 0.05, 0, 0.0042) + crease(x, y, z, -0.18, 0.035, 2.6, 0.002) + drape(x, y + 0.3, z, 0.0018)
  d = min(d, max(hypot(x, z) - 0.036, abs(y + 0.215) - 0.02))
  if (!kind) return d
  // Thick knitted mittens, or the same hand closed around something.
  let hand = limb(x, y, z, [0, -0.2, 0], [0, -0.25, 0.002], 0.021, 0.023)
  hand = mixed(hand, limb(x, y, z, [0, -0.215, 0], [0, -0.24, 0], 0.036, 0.034), 0.01)
  if (kind === 'fist') hand = mixed(hand, egg(x + 0.02, y + 0.292, z, 0.044, 0.042, 0.047), 0.02)
  else hand = mixed(hand, egg(x + 0.006, y + 0.313, z, 0.025, 0.068, 0.044), 0.02)
  hand = mixed(hand, limb(x, y, z, [-0.004, -0.262, 0.03], [-0.02, -0.312, 0.053], 0.017, 0.0145), 0.012)
  return min(d, hand + 0.0011 * sin(y * 520) * sin(atan2(x, z) * 16))
}
// The joints of a finger, from the knuckle to the tip, and the way its nail
// looks. The palm faces -x, the thumb lies at +z.
type Grasp = 'open' | 'grip' | 'hold'
type Finger = { at: V[]; r: number[]; nail: V; out: V }
const bends = { open: [0.2, 0.34, 0.2], grip: [0.62, 0.95, 0.5], hold: [0.34, 0.62, 0.34] }
export function fingers(kind: Grasp): Finger[] {
  const all: Finger[] = []
  for (let i = 0; i < 4; i++) {
    const w = 0.0252 - i * 0.0161,
      size = [0.92, 1, 0.94, 0.75][i]
    let p: V = [0.001 - 0.0012 * abs(i - 1), -0.3185 - [0.001, 0.004, 0.001, -0.007][i], w],
      turn = 0
    const at = [p],
      spread = kind === 'hold' ? [-0.05, -0.016, 0.016, 0.06][i] : [0.0, 0, 0.0, 0.03][i]
    for (let k = 0; k < 3; k++) {
      // The little finger always lies a little deeper than the first.
      turn += bends[kind][k] * (1 + 0.09 * (i - 1))
      const l = [0.0425, 0.0265, 0.0185][k] * size
      p = [p[0] - l * sin(turn), p[1] - l * cos(turn), p[2] + l * spread]
      at.push(p)
    }
    const out: V = [cos(turn), -sin(turn), 0]
    const r = [0.0092, 0.0084, 0.0076, 0.0063].map((v) => v * (i === 3 ? 0.88 : 1))
    all.push({ at, r, out, nail: [p[0] + out[0] * r[3] + 0.002 * sin(turn), p[1] + out[1] * r[3] + 0.002 * cos(turn), p[2]] })
  }
  const at: V[] = kind === 'open' ? [[-0.004, -0.248, 0.024], [-0.013, -0.284, 0.0445], [-0.02, -0.311, 0.05], [-0.027, -0.333, 0.049]] : [[-0.004, -0.248, 0.024], [-0.02, -0.279, 0.044], [-0.041, -0.295, 0.044], [-0.06, -0.303, 0.036]]
  const [k, e] = [at[2], at[3]],
    l = hypot(e[0] - k[0], e[1] - k[1], e[2] - k[2])
  // The nail of the thumb looks sideways, away from the fingers.
  const along: V = [(e[0] - k[0]) / l, (e[1] - k[1]) / l, (e[2] - k[2]) / l]
  let out: V = [0.55, 0.1, 0.83]
  const lean = out[0] * along[0] + out[1] * along[1] + out[2] * along[2]
  out = [out[0] - lean * along[0], out[1] - lean * along[1], out[2] - lean * along[2]]
  const n = hypot(...out)
  out = [out[0] / n, out[1] / n, out[2] / n]
  all.push({ at, r: [0.0135, 0.0106, 0.0098, 0.0076], out, nail: [e[0] + out[0] * 0.0076, e[1] + out[1] * 0.0076, e[2] + out[2] * 0.0076] })
  return all
}
const palm = (kind: Grasp): Field => {
  const all = fingers(kind)
  return (x, y, z) => {
    let d = limb(x, y, z, [0, -0.19, 0], [0, -0.252, 0.001], 0.0215, 0.0235)
    // The back of the hand is flat and the ball of the thumb is full.
    d = mixed(d, egg(x + 0.001, y + 0.288, z - 0.001, 0.0142, 0.042, 0.0385), 0.018)
    d = mixed(d, egg(x + 0.0095, y + 0.268, z - 0.021, 0.0115, 0.027, 0.0145), 0.012)
    d = mixed(d, egg(x + 0.009, y + 0.279, z + 0.021, 0.0095, 0.03, 0.0115), 0.012)
    let digits = 1
    for (const { at, r, nail, out } of all) {
      let one = min(limb(x, y, z, at[0], at[1], r[0], r[1]), limb(x, y, z, at[1], at[2], r[1], r[2]), limb(x, y, z, at[2], at[3], r[2], r[3]))
      if (one < 0.02) {
        // Bones widen at the joints. Nails lie flat in their bed.
        for (let k = 1; k < 3; k++) {
          const p = at[k]
          one = mixed(one, hypot(x - p[0] - out[0] * 0.0012, y - p[1], z - p[2]) - r[k] - 0.0002, 0.004)
        }
        const flat = (x - nail[0]) * out[0] + (y - nail[1]) * out[1] + (z - nail[2]) * out[2]
        one += 0.0011 * exp(-((hypot(x - nail[0], y - nail[1], z - nail[2]) / 0.0055) ** 4)) * ease((flat + 0.004) / 0.003)
      }
      digits = min(digits, one)
      const [kx, ky, kz] = at[0]
      if (at[0][1] < -0.3) {
        // Knuckle, and the tendon that runs from it to the wrist.
        d = mixed(d, hypot(x - kx - 0.0035, y - ky, z - kz) - 0.0088, 0.009)
        const v = ease((y - ky) / 0.012) * (1 - ease((y + 0.262) / 0.03))
        if (x > 0) d -= 0.0011 * v * exp(-(((z - kz * (1 - 0.5 * ((y - ky) / 0.07))) / 0.0036) ** 2))
      }
    }
    d = mixed(d, digits, 0.0065)
    // The heart line and the crease around the thumb.
    if (x < -0.004) d += 0.0012 * exp(-(((y + 0.303 + 0.18 * z) / 0.0022) ** 2)) * (1 - ease((abs(z) - 0.026) / 0.008)) + 0.0011 * exp(-(((hypot(y + 0.262, z - 0.03) - 0.032) / 0.0024) ** 2)) * ease((-y - 0.262) / 0.01)
    return d
  }
}
const thigh: Field = (x, y, z) => limb(x, y, z, [0, 0, 0], [0, -0.42, 0], 0.083, 0.061) + crease(x, y, z, -0.4, 0.06, 3.14, 0.0055) + crease(x, y, z, -0.02, 0.05, 0, 0.004) + drape(x, y, z, 0.0035)
const shin: Field = (x, y, z) => {
  let d = limb(x, y, z, [0, 0, 0], [0, -0.36, -0.004], 0.0605, 0.055) + crease(x, y, z, 0, 0.06, 3.14, 0.0055) + crease(x, y, z, -0.325, 0.045, 0, 0.0052) + drape(x, y + 0.5, z, 0.0035)
  const boot = mixed(
    mixed(limb(x, y, z, [0, -0.31, -0.008], [0, -0.42, -0.01], 0.05, 0.047), egg(x, y + 0.445, z - 0.058, 0.047, 0.042, 0.112), 0.04),
    egg(x, y + 0.45, z + 0.022, 0.041, 0.04, 0.05),
    0.02,
  )
  d = min(d, boot)
  return max(d, -y - 0.475)
}

export const seedOf = (look: Look) => [...(look.tint + look.top)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7)
export const aged = (look: Look) => look.build !== 'child' && parseInt(look.tint.slice(1, 3), 16) > 0x88 && parseInt(look.tint.slice(5, 7), 16) > 0x74
// No two families share a head.
export function traits(look: Look): Traits {
  const seed = seedOf(look),
    n = look.sack ? 2 : seed % 5,
    age = aged(look) ? 1 : look.build === 'child' ? 0 : [0.1, 0.3, 0, 0.2, 0.4][n]
  // Kept well apart, so that nobody meets the same face twice.
  const pick = (a: number[]) => {
    const mean = a.reduce((m, v) => m + v, 0) / a.length
    return mean + 1.6 * (a[n] - mean)
  }
  const key = look.build + n + '-' + age
  const mood = { smile: (look.build === 'child' ? [1, 0.7, 0.85, 1.2, 0.6] : [0.7, -0.2, 0.35, 1, 0.1])[n] + (look.sack ? 0.4 : 0), skew: [0.25, -0.2, 0.35, -0.12, -0.4][n], lift: [0.0014, -0.0012, 0.0002, 0.0022, -0.0004][n] }
  if (look.build === 'child')
    return { key, female: 0.6, child: 1, age, jaw: pick([0.99, 1.03, 0.97, 1.01, 0.99]), chin: pick([0.86, 0.9, 0.84, 0.88, 0.84]), cheek: pick([1.27, 1.23, 1.31, 1.25, 1.29]), nose: pick([0.52, 0.56, 0.5, 0.57, 0.54]), tip: pick([0.84, 0.88, 0.86, 0.82, 0.9]), brow: 0.6, lips: pick([0.7, 0.66, 0.74, 0.68, 0.72]), long: pick([0.79, 0.81, 0.78, 0.82, 0.8]), open: pick([1.42, 1.36, 1.44, 1.38, 1.4]), full: 1, ...mood }
  if (look.build === 'woman')
    return { key, female: 1, child: 0, age, jaw: pick([0.93, 0.97, 0.9, 0.95, 0.92]), chin: pick([0.88, 0.92, 0.85, 0.9, 0.94]), cheek: pick([1.03, 1.08, 0.98, 1.05, 1]), nose: pick([0.85, 0.92, 0.82, 0.88, 0.95]), tip: pick([0.88, 0.94, 0.86, 0.95, 0.9]), brow: pick([0.72, 0.78, 0.7, 0.75, 0.8]), lips: pick([0.88, 0.82, 0.93, 0.86, 0.8]) - 0.12 * age, long: pick([0.97, 0.94, 0.99, 0.96, 1.01]), open: pick([0.98, 0.93, 1.02, 0.96, 0.9]) - 0.1 * age, full: 1, ...mood }
  return { key: key + !!look.sack, female: 0, child: 0, age, jaw: pick([1, 1.07, 1.02, 0.97, 1.04]), chin: pick([1, 1.08, 1.02, 0.96, 1.05]), cheek: pick([1, 0.96, 1.12, 1.03, 0.98]), nose: pick([1, 1.12, 1.08, 0.96, 1.05]), tip: pick([1, 1.08, 1.22, 0.96, 1.1]), brow: pick([1, 1.12, 1.04, 0.95, 1.08]), lips: pick([0.92, 0.84, 0.86, 0.96, 0.88]) - 0.12 * age, long: pick([1, 1.04, 0.98, 1.02, 0.97]), open: pick([0.9, 0.84, 0.84, 0.93, 0.86]) - 0.06 * age, full: 1, ...mood }
}
function headgear(look: Look): Field {
  return (x, y, z) => {
    const a = atan2(x, -z)
    if (look.sack) {
      // A long felt cap that tips over, with fur around the brow.
      const fluff = 0.0022 * sin(x * 230 + y * 70) * sin(z * 210 + y * 120) + 0.0014 * sin(x * 410) * sin(y * 380) * sin(z * 400)
      let d = max(limb(x, y, z, [0, 0.15, -0.012], [0.004, 0.268, -0.03], 0.1005, 0.052), 0.14 - y)
      d = mixed(d, limb(x, y, z, [0.004, 0.262, -0.03], [0.062, 0.322, -0.075], 0.05, 0.03), 0.03)
      d = mixed(d, limb(x, y, z, [0.062, 0.322, -0.075], [0.118, 0.262, -0.108], 0.029, 0.014), 0.02) + 0.0016 * sin(y * 90 + x * 40)
      const brim = 0.156 + 0.1 * (-z - 0.01)
      d = min(d, hypot(hypot(x / 0.0855, (z + 0.01) / 0.1025) * 0.091 - 0.091, (y - brim) * 0.62) - 0.0165 + fluff)
      return min(d, hypot(x - 0.124, y - 0.236, z + 0.112) - 0.03 + 1.6 * fluff)
    }
    const rib = 0.0014 * sin(a * 40)
    let d = max(egg(x, y - 0.14, z + 0.012, 0.0845, look.hair === 'cap' ? 0.088 : 0.102, 0.106), 0.143 - y + 0.1 * (z + 0.01)) + rib
    const brim = 0.158 + 0.12 * (-z - 0.01)
    d = min(d, hypot(hypot(x / 0.0815, (z + 0.012) / 0.1025) * 0.09 - 0.09, (y - brim) * 0.5) - 0.0095 + rib)
    if (look.hair === 'hat') d = min(d, hypot(x, y - 0.255, z + 0.014) - 0.025 - 0.003 * sin(x * 300) * sin(y * 290) * sin(z * 310))
    return d
  }
}

// Two loose turns around the neck. The ends hang down over the coat.
function scarf(f: Frame, wear: Look['wear']): Field {
  const under = torso(f, wear)
  return (x, y, z) => {
    const a = atan2(x, z + 0.01),
      r = hypot(x, z + 0.01)
    const rib = 0.0012 * sin(a * 46) + 0.0022 * sin(a * 5 + 1) * sin(y * 70)
    let d = hypot((r - 0.072 - 0.006 * sin(a * 2 + 1)) * 0.86, y - 0.52 + 0.01 * cos(a) - 0.006 * sin(a * 3)) - 0.0235
    d = min(d, hypot((r - 0.09 - 0.005 * cos(a * 3)) * 0.8, y - 0.49 + 0.026 * cos(a - 0.2)) - 0.0245) + rib
    d = mixed(d, egg(x - 0.018, y - 0.434, z - 0.108, 0.034, 0.03, 0.026), 0.014)
    // No gap opens between the two turns.
    d = min(d, hypot((r - 0.076) * 0.9, y - 0.505) - 0.0225)
    if (z < 0.05 || y > 0.482 || abs(x) > 0.12) return d
    const cover = under(x, y, z)
    for (const [c, lean, end, lift] of [[0.034, 0.12, 0.155, 0.019], [-0.022, -0.2, 0.225, 0.009]]) {
      const across = x - c - lean * (0.43 - y)
      const hem = end + 0.004 * sin(x * 40)
      // Tassels at the hem.
      const cutout = y < hem + 0.026 ? 0.007 * (0.4 + sin(across * 420)) : 0
      const strip = max(abs(across) - 0.036, abs(cover - lift) - 0.0062 + cutout, y - 0.468, hem - y)
      // The tails grow out of the loop without a notch.
      d = mixed(d, strip * 0.8 + 0.0009 * sin(across * 330), 0.012)
    }
    return d
  }
}
// The points of a shirt collar fold over the edge of the cardigan.
const collar = (f: Frame): Field => {
  const under = torso(f, undefined)
  return (x, y, z) => {
  const a = abs(atan2(x, z + 0.016)),
    r = hypot(x, z + 0.016)
  // Two leaves with straight edges and a point.
  const low = min(0.496, 0.45 + 0.062 * max(0, a - 0.44))
  // Standing at the neck, lying on the wool further down.
  // It is solid down to the wool, a thin shell would let the stitches through.
  const wall = max(min(r - 0.0615, under(x, y, z) - 0.0105) * 0.9, 0.0565 - r)
  return max(wall, y - 0.512, low - y, (0.1 + 5 * (0.512 - y) - a) * r * 0.2)
  }
}
export type Knit = 'yoke' | 'sleeve' | 'plain' | 'stripes' | 'cardigan'
export const knitOf = (look: Look): Knit => {
  const seed = seedOf(look)
  return look.build === 'child' ? (seed % 2 ? 'yoke' : 'stripes') : (['yoke', 'cardigan', 'plain', 'cardigan', 'stripes'] as const)[seed % 5]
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
type Shape = { key: string; field: () => Field; lo: V; hi: V; cell: number; fine?: Fine; make?: () => Generator<void, Skin> }
export type Slot = 'torso' | 'scarf' | 'collar' | 'sack' | 'upper' | 'left' | 'right' | 'handLeft' | 'handRight' | 'thigh' | 'shin' | 'face' | 'tint' | 'hair' | 'locks' | 'hat' | 'glasses' | 'mug'
// Eyes, nose and lips need a net three times finer than the back of the head.
const facial: Fine = (axis, v) => {
  const [from, to, small, big, ramp] = [
    [-0.042, 0.042, 0.0016, 0.0042, 0.02],
    [0.018, 0.112, 0.0016, 0.0075, 0.045],
    [0.055, 0.2, 0.0018, 0.0068, 0.045],
  ][axis]
  return small + (big - small) * ease(max(from - v, v - to, 0) / ramp)
}
export const portraitSize = 448
// Where a point of the face lies in its picture.
export const pictured = (x: number, y: number): [number, number] => [0.5 + x / 0.2, (y + 0.05) / 0.25]
export const linear = (hex: string): V => {
  const v = parseInt(hex.slice(1), 16)
  return [v >> 16, (v >> 8) & 255, v & 255].map((n) => (n / 255) ** 2.2) as V
}
function* portrait(look: Look, who: Traits): Generator<void, Skin> {
  const n = portraitSize,
    image = new Uint8ClampedArray(4 * n * n)
  const hair = linear(look.tint),
    skin = linear(look.skin ?? '#d9b098')
  const paint = complexion(who, skin, hair, look.wear === 'coat' ? 1 : look.build === 'child' ? 0.75 : 0.5, seedOf(look) % 31, look.beard ? 1 : look.build === 'man' ? 0.35 : 0, look.hair === 'bald' ? undefined : brink(look))
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const c = paint(((i + 0.5) / n - 0.5) * 0.2, (1 - (j + 0.5) / n) * 0.25 - 0.05)
      for (let k = 0; k < 3; k++) image[4 * (j * n + i) + k] = 255 * max(0, c[k]) ** (1 / 2.2)
      image[4 * (j * n + i) + 3] = 255
    }
    if (j % 6 === 5) yield
  }
  const none = new Float32Array(0)
  return { position: none, normal: new Float32Array(0), shade: new Float32Array(0), index: new Uint32Array(0), image }
}
// Everything one person is made of. Equal keys mean equal skins, so people of
// the same build share theirs.
export function shapes(look: Look, pose: Pose): Partial<Record<Slot, Shape>> {
  const f = frames[look.build],
    who = traits(look),
    long = look.beard === 'long',
    capped = look.hair === 'hat' || look.hair === 'cap',
    coat = look.wear === 'coat'
  const arm = (kind?: 'mitten' | 'fist'): Shape => ({ key: 'lower ' + kind, field: () => forearm(kind), lo: [-0.085, kind ? -0.41 : -0.26, -0.07], hi: [0.07, 0.07, 0.09], cell: 0.0046 })
  const bare = (kind: Grasp): Shape | undefined => (coat ? undefined : { key: 'hand ' + kind, field: () => palm(kind), lo: [-0.105, -0.424, -0.052], hi: [0.032, -0.2, 0.068], cell: 0.0021, fine: () => 0.0021 })
  const kind = look.hair + (look.beard ? ' beard ' + look.beard : '') + (seedOf(look) % 2) + look.build + !!look.sack + !!look.crop
  const nowhere = { field: () => () => 1, lo: [0, 0, 0] as V, hi: [0, 0, 0] as V, cell: 1 }
  return {
    torso: { key: 'torso ' + look.build + look.wear + !!look.sack, field: () => torso(f, look.wear, look.sack), lo: [-0.3, look.wear === 'robe' ? -0.88 : look.wear ? -0.62 : -0.14, -0.25], hi: [0.3, 0.55, 0.29], cell: look.sack ? 0.0086 : coat ? 0.0096 : 0.0105 },
    scarf: coat && !look.sack ? { key: 'scarf ' + look.build, field: () => scarf(f, look.wear), lo: [-0.14, 0.13, -0.14], hi: [0.14, 0.56, 0.215], cell: 0.0056 } : undefined,
    collar: !coat && look.wear !== 'robe' && knitOf(look) === 'cardigan' ? { key: 'collar ' + look.build, field: () => collar(f), lo: [-0.13, 0.41, -0.13], hi: [0.135, 0.52, 0.145], cell: 0.0019 } : undefined,
    sack: look.sack ? { key: 'sack', field: () => sack, lo: [-0.24, -0.16, -0.48], hi: [0.27, 0.54, 0.2], cell: 0.0105 } : undefined,
    upper: { key: 'upper', field: () => upperArm, lo: [-0.09, -0.35, -0.09], hi: [0.09, 0.08, 0.09], cell: 0.008 },
    left: arm(coat ? (pose === 'bear' ? 'fist' : 'mitten') : undefined),
    right: arm(coat ? (look.sack || pose === 'bear' ? 'fist' : 'mitten') : undefined),
    handLeft: bare('open'),
    handRight: bare(pose === 'mug' ? 'grip' : pose === 'clasp' ? 'hold' : 'open'),
    thigh: { key: 'thigh', field: () => thigh, lo: [-0.12, -0.52, -0.12], hi: [0.12, 0.11, 0.12], cell: 0.0105 },
    shin: { key: 'shin', field: () => shin, lo: [-0.09, -0.49, -0.1], hi: [0.09, 0.08, 0.2], cell: 0.0085 },
    face: { key: 'face ' + who.key, field: () => head(who), lo: [-0.096, look.build === 'child' ? -0.058 : -0.084, -0.13], hi: [0.096, 0.226, 0.112], cell: 0.003, fine: facial },
    tint: { ...nowhere, key: 'tint ' + look.hair + who.key + look.tint + (look.skin ?? '') + look.wear + look.beard, make: () => portrait(look, who) },
    hair: { key: 'hair ' + kind, field: () => mass(look, seedOf(look)), lo: [-0.105, long ? -0.24 : -0.045, -0.165], hi: [0.105, capped ? 0.18 : 0.265, long ? 0.16 : 0.1], cell: 0.0058 },
    locks: { ...nowhere, key: 'locks ' + who.key + kind + (seedOf(look) % 7), make: () => grow(look, who, head(who), seedOf(look)) },
    hat: capped ? { key: 'hat ' + look.hair + !!look.sack, field: () => headgear(look), lo: [-0.115, 0.11, -0.17], hi: [look.sack ? 0.165 : 0.115, look.sack ? 0.37 : 0.295, 0.125], cell: 0.0046 } : undefined,
    glasses: look.glasses ? { key: 'glasses', field: () => glasses, lo: [-0.09, 0.066, -0.01], hi: [0.09, 0.126, 0.106], cell: 0.0019 } : undefined,
    mug: pose === 'mug' ? { key: 'mug', field: () => mug, lo: [-0.045, -0.052, -0.045], hi: [0.045, 0.052, 0.075], cell: 0.0032 } : undefined,
  }
}
export function* skinned({ field, lo, hi, cell, fine, make }: Shape): Generator<void, Skin> {
  if (make) return yield* make()
  const net = yield* mesh(field(), lo, hi, cell, fine)
  return fine ? net : seamed(net)
}
