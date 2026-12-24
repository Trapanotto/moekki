// Hair and beards grow as narrow ribbons that follow the head. Every ribbon
// carries a lock of single hairs, so outlines stay loose and light passes.
import type { Look } from '../interiors.ts'
import { carved, egg, eye, hypot, lidline, limb, mixed, type Field, type Traits, type V } from './head.ts'

const { max, min, sin, cos, abs, atan2, sqrt, PI } = Math
const step = (a: number, b: number, v: number) => {
  const t = max(0, min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export type Locks = { position: Float32Array; normal: Float32Array; shade: Float32Array; index: Uint32Array; uv: Float32Array }
// The bare skull, as in head.ts.
export const skull: Field = (x, y, z) => {
  let d = egg(x, y - 0.133, z + 0.012, 0.074, 0.0835, 0.0955)
  d = mixed(d, egg(x, y - 0.118, z + 0.044, 0.0755, 0.072, 0.067), 0.03)
  return mixed(d, egg(x, y - 0.142, z - 0.034, 0.0585, 0.05, 0.049), 0.03)
}
// Below zero lies the face, above it hair may grow.
export const brink = (look: Look) => (s: number) =>
  look.build === 'man' ? 0.175 + 0.008 * step(0.01, 0.036, s) - 0.062 * (min(s, 0.074) / 0.072) ** 4.5 : 0.1665 - 0.056 * (min(s, 0.074) / 0.072) ** 3
export function hairline(look: Look): Field {
  const edge = brink(look)
  return (x, y, z) => {
    const s = abs(x)
    const rise = edge(s)
    // From the temple down in front of the ear, around it and to the nape.
    const front = z > -0.002 ? y - rise + 0.35 * max(0, 0.05 - z) * step(0.045, 0.07, s) : 1
    const side = z - 0.01 - 0.62 * (y - 0.082) + 0.0025 * sin(y * 420) * sin(y * 97)
    const ear = hypot((y - 0.085) / 0.037, (z + 0.018) / 0.026) - 1
    const above = z > -0.002 ? max(front, y > 0.075 && s > 0.055 ? -side - 0.0 : -1) : ear * 0.03
    return min(above, y - 0.028 + 0.3 * max(0, z + 0.05))
  }
}
const bunAt = (seed: number): V => (seed % 2 ? [0, 0.212, -0.07] : [0, 0.142, -0.121])
const covered = (look: Look) => look.hair === 'hat' || look.hair === 'cap'
type Cut = 'short' | 'bob' | 'bun' | 'wreath'
// Joulupukki wears his hair down to the fur of the collar.
export const cutOf = (look: Look): Cut => (look.sack ? 'bob' : look.hair === 'bald' ? 'wreath' : look.hair === 'short' || (covered(look) && (look.build === 'man' || look.crop)) ? 'short' : look.hair === 'bun' ? 'bun' : 'bob')
// The outer shape of the hair.
export function volume(look: Look, seed: number): Field {
  const cut = cutOf(look),
    flat = covered(look) ? 0.35 : 1
  return (x, y, z) => {
    let d = skull(x, y, z)
    if (cut === 'wreath') return d - 0.004
    if (cut === 'short') return d - 0.0052 - flat * (0.0125 * step(0.13, 0.2, y) + 0.004 * step(0.0, 0.05, z) * step(0.15, 0.19, y))
    if (cut === 'bob') {
      d -= 0.007 + 0.009 * flat * step(0.1, 0.2, y)
      const fall = egg(x, y - 0.052, z + 0.024, 0.0885, 0.1, 0.086)
      return mixed(d, max(fall, -y - 0.03), 0.035)
    }
    d -= 0.0055
    if (covered(look)) return d
    const [bx, by, bz] = bunAt(seed)
    const w = atan2(y - by, x - bx)
    return mixed(d, egg(x - bx, y - by, z - bz, 0.036, 0.034, 0.027) + 0.002 * sin(2 * w + hypot(x - bx, y - by) * 240), 0.007)
  }
}
// The dense mass below the locks.
export function mass(look: Look, seed: number): Field {
  const shape = volume(look, seed),
    line = hairline(look),
    long = look.beard === 'long',
    bob = cutOf(look) === 'bob'
  return (x, y, z) => {
    // Below a hat it stays well behind the locks, or it shows as a plank.
    let d = shape(x, y, z) + (bob && covered(look) ? 0.0055 : 0.001)
    let keep = line(x, y, z)
    // Hair that falls past the ears covers them.
    if (bob && z < 0.045) keep = max(keep, min(0.034 - z - 0.12 * max(0, 0.09 - y), 0.125 - y, y + 0.03, abs(x) - 0.05))
    d = carved(d, keep - 0.013, 0.008)
    if (cutOf(look) === 'wreath') d = max(d, y - 0.125)
    if (covered(look)) d = max(d, y - 0.158)
    if (long) {
      let b = limb(x * 0.9, y, z, [0, -0.012, 0.044], [0, -0.12, 0.08], 0.036, 0.026)
      b = mixed(b, limb(x, y, z, [0, -0.12, 0.08], [0.003, -0.18, 0.1], 0.024, 0.006), 0.03)
      d = min(d, b)
    }
    return d
  }
}
export function* grow(look: Look, t: Traits, face: Field, seed: number): Generator<void, Locks> {
  const position: number[] = [],
    normal: number[] = [],
    shade: number[] = [],
    uv: number[] = [],
    index: number[] = []
  let state = seed * 7919 + 17
  const dice = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  const slope = (f: Field, p: V): V => {
    const e = 0.0015
    const a = f(p[0] + e, p[1] - e, p[2] - e),
      b = f(p[0] - e, p[1] - e, p[2] + e),
      c = f(p[0] - e, p[1] + e, p[2] - e),
      g = f(p[0] + e, p[1] + e, p[2] + e)
    const v: V = [a - b - c + g, -a - b + c + g, -a + b - c + g],
      l = hypot(v[0], v[1], v[2]) || 1
    return [v[0] / l, v[1] / l, v[2] / l]
  }
  // One lock along a line of points.
  const ribbon = (line: V[], out: V[], wide: number, column: number, dark: number, narrow = 0.55, across?: V) => {
    const n = line.length,
      first = position.length / 3
    for (let i = 0; i < n; i++) {
      const a = line[max(0, i - 1)],
        b = line[min(n - 1, i + 1)],
        o = out[i],
        u = i / (n - 1)
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      let w: V = across ?? [o[1] * d[2] - o[2] * d[1], o[2] * d[0] - o[0] * d[2], o[0] * d[1] - o[1] * d[0]]
      const l = hypot(w[0], w[1], w[2]) || 1
      w = [w[0] / l, w[1] / l, w[2] / l]
      const half = (wide / 2) * (1 - (1 - narrow) * u)
      for (const k of [-1, 1]) {
        position.push(line[i][0] + k * half * w[0], line[i][1] + k * half * w[1], line[i][2] + k * half * w[2])
        // Rounded across, so that a lock catches light like a bundle.
        const r = [o[0] + 0.42 * k * w[0], o[1] + 0.42 * k * w[1], o[2] + 0.42 * k * w[2]],
          q = hypot(r[0], r[1], r[2])
        normal.push(r[0] / q, r[1] / q, r[2] / q)
        uv.push((column + 0.5 + 0.47 * k) / 8, 1 - u)
        shade.push(dark * (0.78 + 0.22 * min(1, u * 2.6)))
      }
      if (i) {
        const q = first + 2 * i
        index.push(q - 2, q, q - 1, q - 1, q, q + 1)
      }
    }
  }
  const cut = cutOf(look),
    shape = volume(look, seed),
    line = hairline(look),
    knot = bunAt(seed),
    part = 0.016
  const crown: V = [0.006, 0.206, -0.066]
  const flow = (p: V): V => {
    if (cut === 'bun' && !covered(look)) return [knot[0] - p[0], knot[1] - p[1] + 0.25 * max(0, p[2]), knot[2] - p[2] * 1]
    if (cut === 'bob') {
      const side = p[0] > part ? 1 : -1
      return [side * (0.25 + 0.9 * step(0.13, 0.2, p[1])), -1, -0.25 * step(-0.03, 0.05, p[2]) - 0.1]
    }
    if (cut === 'wreath') return [0, -0.6, -0.8]
    // Short hair turns around the crown and is brushed to one side in front.
    const x = p[0] - crown[0],
      z = p[2] - crown[2],
      r = hypot(x, z) + 0.01
    return [x / r - (0.35 * z) / r + 0.7 * step(0, 0.05, p[2]), -0.9 * step(0.19, 0.13, p[1]), z / r + (0.35 * x) / r]
  }
  const plan = { short: [2500, 0.04, 0.0068, 5], bob: [1500, 0.2, 0.0098, 10], bun: [2000, 0.15, 0.0058, 8], wreath: [1900, 0.024, 0.0062, 4] }[cut]
  // What a hat leaves free hangs in many fine locks.
  const loose = cut === 'bob' && covered(look)
  const [count, reach, wide, n] = loose ? [3400, 0.2, 0.0062, 11] : plan
  const step1 = PI * (3 - sqrt(5))
  // The last ones are fine hairs along the edge of the forehead.
  const fringe = cut === 'wreath' || covered(look) ? 0 : 330,
    edge = brink(look)
  // Locks that begin along the parting cover the crown.
  const parting = cut === 'bob' && !covered(look) ? 200 : 0
  for (let i = 0; i < count + fringe + parting; i++) {
    const crest = i >= count + fringe,
      fuzz = i >= count && !crest
    if (i % 40 === 39) yield
    const h = 1 - (1.86 * (i + dice())) / count,
      a = i * step1 + 0.3 * dice(),
      r = sqrt(max(0, 1 - h * h))
    const d: V = [r * sin(a), h, r * cos(a)]
    let p: V = [d[0] * 0.09, 0.128 + d[1] * 0.09, -0.018 + d[2] * 0.1]
    if (fuzz) {
      const s = 0.069 * dice() ** 0.75
      p = [i % 2 ? s : -s, edge(s) + 0.0005 + 0.009 * dice(), 0.09 - 6 * s * s]
    }
    if (crest) p = [part + (i % 2 ? 0.0015 : -0.0015), 0.215, -0.095 + 0.15 * dice()]
    for (let k = 0; k < 4; k++) {
      const e = skull(...p),
        g = slope(skull, p)
      p = [p[0] - g[0] * e, p[1] - g[1] * e, p[2] - g[2] * e]
    }
    if (!fuzz && line(...p) < 0.0075 * (dice() - 0.6)) continue
    if (cut === 'wreath' && (p[1] > 0.118 + 0.01 * dice() || p[2] > -0.022)) continue
    if (covered(look) && (p[1] > 0.165 || p[2] > (cut === 'short' ? -0.004 : 0.028))) continue
    // Locks near the edge lie flat, the others lift a little.
    const lift = fuzz ? 0.0012 * dice() : 0.0032 * dice() ** 2 + (cut === 'short' ? 0.003 * dice() ** 3 : 0),
      long = reach * (0.72 + 0.4 * dice()) * (cut === 'bob' && p[2] > 0 ? 0.82 : 1),
      bend = 0.35 * (dice() - 0.5),
      phase = 6.3 * dice()
    const points: V[] = [],
      outs: V[] = []
    let q: V = [...p]
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1)
      const hanging = cut === 'bob' && q[1] < 0.045
      const g = slope(hanging ? shape : shape, q)
      if (hanging && g[1] < 0) {
        const l = hypot(g[0], g[2]) || 1
        g[0] /= l
        g[1] = 0
        g[2] /= l
      }
      if (!hanging) {
        const want = (cut === 'short' ? -0.0012 : 0.0002) + (lift + 0.0012) * min(1, u * 3),
          e = shape(...q) - want
        q = [q[0] - g[0] * e, q[1] - g[1] * e, q[2] - g[2] * e]
      }
      if (cut === 'bob' && q[1] < 0.125) {
        // Hair lies on the cheek, not in it.
        const e = face(...q) - 0.0022 - 0.0015 * lift * 300
        if (e < 0) {
          const o = slope(face, q)
          q = [q[0] - o[0] * e, q[1], q[2] - o[2] * e]
        }
      }
      points.push(q)
      outs.push(g)
      let f = hanging ? ([-0.16 * g[0], -1, -0.16 * g[2]] as V) : flow(q)
      const m = f[0] * g[0] + f[1] * g[1] + f[2] * g[2]
      f = [f[0] - m * g[0], f[1] - m * g[1], f[2] - m * g[2]]
      const l = hypot(f[0], f[1], f[2]) || 1
      const c: V = [g[1] * f[2] - g[2] * f[1], g[2] * f[0] - g[0] * f[2], g[0] * f[1] - g[1] * f[0]]
      const sway = bend * (cut === 'short' ? 1 : 0.3) + 0.12 * sin(phase + 5 * u)
      q = [q[0] + ((f[0] + sway * c[0]) / l) * (long / n), q[1] + ((f[1] + sway * c[1]) / l) * (long / n), q[2] + ((f[2] + sway * c[2]) / l) * (long / n)]
      if (cut === 'bun' && !covered(look) && hypot(q[0] - knot[0], q[1] - knot[1], q[2] - knot[2]) < 0.03) break
    }
    // Nobody wears a strand across the eye.
    if (points.some(([x, y, z]) => z > 0.046 && abs(x) < 0.047 && y < 0.121 && y > 0.05)) continue
    if (points.length > 2) ribbon(points, outs, fuzz ? 0.0024 : wide * (0.75 + 0.5 * dice()), fuzz ? 6 : Math.floor(dice() * 6), 0.72 + 0.5 * dice(), cut === 'bun' ? 0.9 : 0.6)
  }
  // A few strands always escape from a knot, in front of the ears.
  if (cut === 'bun' && !covered(look))
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++) {
        const long = (i < 7 ? 0.05 : 0.082) * (0.75 + 0.5 * dice()),
          curl = 0.006 * (dice() + 0.3),
          turn = 6.3 * dice()
        let q: V = [s * 0.068, 0.142 - 0.02 * dice(), 0.03 + 0.016 * dice()]
        const line: V[] = [],
          outs: V[] = []
        for (let k = 0; k < 9; k++) {
          const u = k / 8,
            e = face(...q) - 0.0016 - 0.005 * u,
            g = slope(face, q)
          q = [q[0] - g[0] * e, q[1] - g[1] * e, q[2] - g[2] * e]
          line.push(q)
          outs.push(g)
          q = [q[0] - s * 0.0008, q[1] - long / 8, q[2] + curl * Math.cos(turn + 4 * u) - 0.0012]
        }
        ribbon(line, outs, 0.0042 * (0.7 + 0.6 * dice()), Math.floor(dice() * 6), 0.85 + 0.35 * dice(), 0.4)
      }
  // Brows and lashes.
  const onFace = (x: number, y: number): V => {
    let z = 0.088
    for (let k = 0; k < 9; k++) z -= face(x, y, z) * 0.85
    return [x, y, z]
  }
  const real = (y: number) => (y < 0.098 ? 0.098 - (0.098 - y) * t.long : y)
  const thick = look.build === 'man' ? 1.2 + 0.3 * t.age : look.build === 'child' ? 0.7 : 0.85
  for (const s of [-1, 1]) {
    for (let i = 0; i < 74; i++) {
      const u = (i + dice()) / 74
      const x = 0.0115 + 0.0385 * u,
        y = t.lift + 0.1148 + 0.005 * sin(min(1, u * 1.25) * 2.1) - 0.0045 * step(0.62, 1, u) + (dice() - 0.5) * 0.0052 * thick * (1 - 0.7 * u)
      const root = onFace(s * x, y),
        g = slope(face, root)
      const up = 0.3 * (1 - u) ** 2 - 0.35 * u
      const l = 0.0085 * (0.8 + 0.4 * dice()),
        mid = onFace(s * (x + 0.5 * l), y + 0.5 * l * up),
        tip = onFace(s * (x + l), y + l * up * 0.75)
      ribbon([root, mid, tip].map((p, k) => [p[0], p[1], p[2] + 0.0002 + 0.0005 * k]), [g, g, g], 0.0019 * thick, 6, 0.8, 0.5)
    }
    for (let i = 0; i < 30; i++) {
      const u = 0.1 + 0.88 * ((i + 0.6 * dice()) / 30)
      const x = eye.x - 0.0134 + 0.0276 * u
      const y = real(lidline(x, t).top)
      const dy = y - eye.y,
        dx = x - eye.x,
        z = eye.z + sqrt(max(0.00003, 0.0141 ** 2 - dy * dy - dx * dx))
      const long = (look.build === 'man' ? 0.0052 : 0.0078) * (0.7 + 0.5 * u) * (0.8 + 0.4 * dice()),
        fan = (u - 0.42) * 0.9
      const root: V = [s * x, y + 0.0002, z]
      const mid: V = [s * (x + 0.45 * long * fan), y + 0.05 * long, z + 0.6 * long],
        tip: V = [s * (x + long * fan), y + 0.5 * long, z + 0.95 * long]
      ribbon([root, mid, tip], [[0, 1, 0.2], [0, 0.9, -0.3], [0, 0.6, -0.7]], 0.0021, 7, 0.25, 0.4, [1, 0, 0])
    }
  }
  yield
  if (look.beard) {
    const full = look.beard === 'long'
    const total = full ? 3300 : 2550
    for (let i = 0; i < total; i++) {
      if (i % 30 === 29) yield
      const lip = i < 170
      const s = i % 2 ? 1 : -1
      // Around the jaw by angle and height, and a moustache over the mouth.
      const a = s * (full ? dice() ** (i % 3 ? 1.7 : 0.7) : dice()) * 1.75
      const y = lip ? 0.0375 + 0.0095 * dice() : -0.024 + (full ? 0.14 : 0.105) * dice()
      const x = lip ? s * 0.0265 * dice() ** 0.8 : 0
      if (!lip && y > 0.03 + (full ? 2 : 1.35) * max(0, 0.074 * abs(sin(a)) - 0.03)) continue
      let p: V = lip ? onFace(x, real(y)) : [0.09 * sin(a), real(y), -0.005 + 0.115 * cos(a)]
      if (!lip)
        for (let k = 0; k < 4; k++) {
          const e = face(...p),
            l = hypot(p[0], p[2] + 0.005)
          p = [p[0] - (p[0] / l) * e * 0.9, p[1], p[2] - ((p[2] + 0.005) / l) * e * 0.9]
        }
      const w = abs(p[0])
      if (!lip) {
        const back = step(-0.022, 0.012, p[2])
        if (p[2] < (full ? -0.03 : -0.02) || (!full && dice() > 0.35 + 0.65 * back) || (y < 0.02 && p[2] < (full ? -0.02 : -0.002))) continue
        // A full beard runs up into the hair in front of the ear.
        const edge = w < 0.03 ? 0.026 : 0.026 + (full ? 2.1 : 1.35) * (w - 0.03)
        if (y > edge + 0.004 * dice()) continue
        if (w < 0.0255 && y > 0.018) continue
        if (w < 0.014 && y > 0.013 && dice() < 0.3) continue
      }
      const g0 = slope(face, p)
      const long = lip ? (full ? 0.05 : 0.021) : full ? 0.09 + 0.15 * step(0.05, 0.0, w) * dice() ** 0.6 : (0.026 + 0.012 * dice()) * (0.45 + 0.55 * step(-0.02, 0.03, p[2])) * (1 - 0.45 * step(-0.016, 0.004, y - 0.026 - 1.35 * max(0, w - 0.03)))
      const m = full ? 8 : 5
      const pts: V[] = [],
        outs: V[] = []
      let q: V = [...p]
      const curl = 6.3 * dice(),
        loose = dice()
      for (let k = 0; k < m; k++) {
        const u = k / (m - 1)
        const g = k < 2 ? slope(face, q) : outs[k - 1]
        const e = face(...q),
          want = lip ? 0.0012 + 0.004 * u : 0.0008 + (full ? 0.012 + 0.022 * loose : 0.011 + 0.004 * loose) * u ** 0.8
        if (e < want) q = [q[0] + g[0] * (want - e), q[1] + g[1] * (want - e), q[2] + g[2] * (want - e)]
        pts.push(q)
        outs.push(k ? g : g0)
        const l = long / (m - 1)
        const f: V = lip ? [s * (w < 0.004 ? 0.7 : 0.95), -0.62 - 0.5 * u, 0.02] : full ? [-q[0] * (3 + 9 * u) + 0.18 * sin(curl + 7 * u), -1, 0.3 - 0.1 * u + 0.12 * cos(curl + 6 * u)] : [0.25 * sin(curl) - q[0] * 3, -1, 0.35 * g[2]]
        const o = hypot(f[0], f[1], f[2])
        q = [q[0] + (f[0] / o) * l, q[1] + (f[1] / o) * l, q[2] + (f[2] / o) * l]
      }
      ribbon(pts, outs, (full ? 0.0085 : 0.0036) * (0.7 + 0.6 * dice()), Math.floor(dice() * 6), 0.72 + 0.5 * dice(), 0.6)
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), shade: new Float32Array(shade), index: new Uint32Array(index), uv: new Float32Array(uv) }
}
