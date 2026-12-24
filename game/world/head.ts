// The human head, laid out after the landmarks of anatomy. Metres; the middle
// of the pupils is at y = 0.098, the front of the cornea at z = 0.078, +z is
// where the face looks. Pure arithmetic, so that a worker can count it out.
export type V = [number, number, number]
export type Field = (x: number, y: number, z: number) => number
// Math.hypot guards against overflow and takes ten times as long.
export const hypot = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c)
const { max, min, sin, cos, abs, exp, sqrt } = Math
export const mixed = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
export const carved = (a: number, b: number, k: number) => -mixed(-a, b, k)
export const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = hypot(x / a, y / b, z / c)
  if (k < 1e-6) return -min(a, b, c)
  return (k * (k - 1)) / hypot(x / (a * a), y / (b * b), z / (c * c))
}
export const limb = (x: number, y: number, z: number, p: V, q: V, r: number, s = r) => {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    dz = q[2] - p[2]
  const t = max(0, min(1, ((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
  return hypot(x - p[0] - dx * t, y - p[1] - dy * t, z - p[2] - dz * t) - r - (s - r) * t
}
const step = (a: number, b: number, v: number) => {
  const t = max(0, min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type Traits = {
  key: string
  female: number
  child: number
  age: number
  jaw: number
  chin: number
  cheek: number
  nose: number
  tip: number
  brow: number
  lips: number
  long: number
  open: number
  full: number
  // How far the corners of the mouth are drawn up, and how unevenly.
  smile: number
  skew: number
  // Brows raised or lowered, in metres.
  lift: number
}
export const eye = { x: 0.0315, y: 0.098, z: 0.0655, r: 0.0121 }
// Children keep the skull of an adult over a small, short face.
const squeeze = (y: number, long: number) => (y < 0.098 ? 0.098 - (0.098 - y) / long : y)

// Lips reach out to below the pupils' inner edge, those of children less far.
export const mouth = (t: Traits) => 1.13 - 0.33 * t.child
// The mouth of somebody at ease is never quite straight.
export const rise = (x: number, y: number, t: Traits) => {
  const s = min(1.25, abs(x) / (0.0262 * mouth(t)))
  return 0.0029 * t.smile * s * s * (1 + (t.skew * x) / 0.026) * exp(-(((y - 0.03) / 0.0135) ** 2))
}
// Half height of the open eye above and below its middle line.
const slit = (u: number, t: Traits): [number, number] => {
  // u runs from the inner to the outer corner.
  if (u <= 0 || u >= 1) return [0, 0]
  const up = 0.0044 * t.open * (4 * u * (1 - u)) ** 0.62 * (1.06 - 0.2 * u),
    down = 0.0043 * (4 * u * (1 - u)) ** 0.8 * (0.86 + 0.26 * u) * (1 - 0.16 * max(0, t.smile))
  return [up, down]
}
const corners = [-0.0134, 0.0142] as const
export const lidline = (s: number, t: Traits) => {
  const u = (s - eye.x - corners[0]) / (corners[1] - corners[0])
  const tilt = eye.y - 0.0006 + 0.0016 * (u - 0.5) * (1 - 0.7 * t.age)
  const [up, down] = slit(u, t)
  return { u, top: tilt + up, bottom: tilt - down, middle: tilt }
}

export function head(t: Traits): Field {
  const f = t.female,
    c = t.child,
    old = t.age
  return (x, y0, z) => {
    const y = y0 > -0.02 ? squeeze(y0, t.long) : y0 + 0.118 * (1 - 1 / t.long)
    // Both halves meet without a seam.
    const s = abs(x),
      m = sqrt(x * x + 0.00003)
    // Cranium: widest above and behind the ears, with a full occiput.
    let d = egg(x, y - 0.133, z + 0.012, 0.074, 0.0835, 0.0955)
    d = mixed(d, egg(x, y - 0.118, z + 0.044, 0.0755, 0.072, 0.067), 0.03)
    d = mixed(d, egg(x, y - 0.142, z - 0.034, 0.0585, 0.05, 0.047 + 0.002 * f), 0.03)
    // Midface and the muzzle over the teeth.
    d = mixed(d, egg(x, y - 0.068, z - 0.026, 0.0555, 0.052, 0.0515), 0.03)
    d = mixed(d, egg(x, y - 0.03, z - 0.048, 0.033, 0.032, 0.0395 - 0.004 * c), 0.024)
    // Jaw: from the angle below the ear to the chin.
    const gonion: V = [(0.0385 - 0.006 * f - 0.0055 * c) * t.jaw, 0.0225 + 0.004 * f, 0.002]
    const front: V = [0.0105 * t.jaw, 0.0005 + 0.004 * c, 0.0665 - 0.004 * c]
    d = mixed(d, limb(m, y, z, gonion, front, 0.0145, 0.0135), 0.034)
    d = mixed(d, limb(s, y, z, [0.0525 - 0.004 * f, 0.075, -0.01], gonion, 0.0125, 0.0135), 0.036)
    d = mixed(d, hypot(x * 0.82, y + 0.0015 - 0.003 * f, z - 0.0715 + 0.0035 * f + 0.006 * c) - 0.0155 * t.chin, 0.018)
    d = mixed(d, egg(s - 0.0365, y - 0.058, z - 0.022, 0.0195, 0.03, 0.03), 0.024)
    // Cheekbone and the flesh below it.
    d = mixed(d, limb(s, y, z, [0.0435, 0.0755, 0.0555], [0.0655, 0.084, 0.004], 0.0098 + 0.0008 * f, 0.007), 0.022)
    d = mixed(d, egg(s - 0.0345, y - 0.06 - 0.0028 * max(0, t.smile), z - 0.048 - 0.0008 * max(0, t.smile), 0.0195 * t.cheek, 0.0235 * t.cheek, 0.0225 * t.cheek), 0.026)
    if (old > 0.5) d = mixed(d, egg(s - 0.042, y - 0.02, z - 0.043, 0.012, 0.015, 0.016), 0.022)
    // Below the cheekbone the face falls in towards the jaw.
    if (c < 0.5 && z > 0.01) d += (0.0016 + 0.0008 * old + 0.0005 * (1 - f)) * exp(-(((y - 0.045) / 0.013) ** 2) - ((s - 0.0485) / 0.0105) ** 2)
    // The temple runs smoothly from the cheekbone to the forehead.
    d = mixed(d, egg(s - 0.05, y - 0.112, z - 0.022, 0.0185, 0.026, 0.028), 0.024)
    // Everything finer sits in front. The back of the head skips it.
    if (z > 0.036 && y > -0.012) {
    // Brow ridge and glabella.
    d = mixed(d, limb(m, y, z, [0.007, 0.117, 0.0755], [0.036, 0.1215, 0.0655], 0.0082 * t.brow, 0.0076 * t.brow), 0.016)
    d = mixed(d, limb(s, y, z, [0.036, 0.1215, 0.0655], [0.0535, 0.111, 0.0425], 0.0076 * t.brow, 0.0085), 0.014)
    // The hollow of the eye, deepest beside the nose.
    d = carved(d, egg(s - 0.0275, y - 0.1005, z - 0.0885, 0.0195, 0.0125, 0.0152), 0.014)
    // Nose: bridge, side walls, tip and wings.
    const n = t.nose
    d = mixed(d, limb(x, y, z, [0, 0.103, 0.0755 - 0.002 * c], [0, 0.066, 0.0915 * (1 - 0.05 * (1 - n))], 0.0065 - 0.0014 * c, 0.0072 * n), 0.017)
    d = mixed(d, limb(s, y, z, [0.005, 0.086, 0.074], [0.0095 * n, 0.063, 0.0805], 0.0052, 0.0074 * n), 0.016)
    const tz = 0.0962 - 0.02 * (1 - n)
    d = mixed(d, egg(x, y - 0.0575 - 0.002 * f, z - tz, 0.0094 * t.tip, 0.0084 * t.tip, 0.0098), 0.0085)
    d = mixed(d, egg(s - 0.0118 * n, y - 0.0548, z - tz + 0.0095, 0.0066 * n, 0.0062, 0.0088), 0.0052)
    d = mixed(d, limb(x, y, z, [0, 0.0528, tz - 0.001], [0, 0.0488, tz - 0.0105], 0.0036, 0.0045), 0.005)
    d = carved(d, limb(s, y, z, [0.0056 * n, 0.0492, tz - 0.0015], [0.0072 * n, 0.054, tz - 0.0075], 0.0021 * n, 0.0026 * n), 0.0032)
    // The groove behind the wing of the nose.
    d = carved(d, limb(s, y, z, [0.0188 * n, 0.0595, 0.0815], [0.0178 * n, 0.0508, 0.0845], 0.0011 - 0.001 * c), 0.006 - 0.0024 * c)
    // Philtrum.
    d = carved(d, limb(x, y, z, [0, 0.0475, 0.092], [0, 0.0378, 0.0945], 0.0019), 0.0075)
    // Lips. The upper one has a bow, the lower one two soft pads.
    const l = t.lips,
      ly = y - rise(x, y, t),
      q = s / mouth(t),
      mq = m / mouth(t)
    d = mixed(d, limb(mq, ly, z, [0.0062, 0.0335, 0.0834], [0.0242, 0.0303, 0.0738], 0.0036 * l, 0.0011), 0.006)
    d = mixed(d, egg(x, ly - 0.032, z - 0.0846, 0.0052, 0.0034 * l, 0.0044), 0.004)
    d = mixed(d, limb(mq, ly, z, [0.0075, 0.0226, 0.0816], [0.0222, 0.0287, 0.074], 0.005 * l, 0.0011), 0.006)
    const rim = 0.0284 + 0.0008 * cos(q * 210) - 6 * (0.0002 - q * q * 0.12) * (1 - f) * 0.15 + 2.3 * c * s * s
    const depth = 0.09 - 17 * s * s
    d = carved(d, limb(q, ly - rim, z - depth, [0, 0, 0.004], [0.0262, 0.0014, 0.001], 0.0005), 0.003)
    d = carved(d, hypot(q - 0.0275, ly - 0.0302 - 0.0013 * c, z - 0.077) - 0.0005 + 0.0012 * c, 0.0045 - 0.0017 * c)
    // The fold under the lower lip.
    d += 0.0017 * exp(-(((y - 0.0125) / 0.0046) ** 2) - (x / 0.0125) ** 2)
    // From the nose to the corner of the mouth.
    const fold = 0.0002 + 0.0007 * old - 0.0002 * c + 0.0003 * max(0, t.smile)
    if (c < 0.5) d = carved(d, limb(s, y, z, [0.0195, 0.0575, 0.083], [0.0305, 0.0335, 0.0785], fold), 0.0055 + 0.003 * old - 0.002 * c)
    if (old > 0.3) d = carved(d, limb(s, y, z, [0.024, 0.0835, 0.0772], [0.04, 0.0825, 0.0705], 0.0001, 0.0002), 0.0045)

    }
    // Eye: a ball of lids around the eyeball, opened along the lashes.
    const ex = s - eye.x,
      ey = y - eye.y,
      ez = z - eye.z
    if (hypot(ex, ey, ez) < 0.034) {
      const from = hypot(ex, ey, ez)
      let lids = from - eye.r - 0.0024
      // The corners reach further than the ball.
      lids = mixed(lids, limb(s, y, z, [eye.x - 0.0125, eye.y - 0.0008, 0.0695], [eye.x - 0.0085, eye.y, 0.072], 0.0034), 0.006)
      lids = mixed(lids, limb(s, y, z, [eye.x + 0.0095, eye.y + 0.0006, 0.0685], [eye.x + 0.015, eye.y + 0.0008, 0.0615], 0.0034), 0.006)
      d = mixed(d, lids, 0.0075)
      const line = lidline(s, t)
      // The crease of the upper lid follows its rim.
      if (line.u > 0.02 && line.u < 1.05) {
        const crease = line.top + 0.0036 + 0.0012 * sin(3.14 * line.u) - 0.0016 * old
        d += 0.0011 * exp(-(((y - crease) / 0.0011) ** 2)) * step(0.02, 0.2, line.u) * step(1.05, 0.85, line.u) * step(0.055, 0.066, z)
        const bag = line.bottom - 0.0058
        d += (0.0004 + 0.0007 * old) * exp(-(((y - bag) / 0.0016) ** 2)) * step(0.05, 0.3, line.u) * step(1, 0.7, line.u) * step(0.055, 0.066, z)
      }
      // Opening: an almond, pushed straight into the head.
      const mid = (line.top + line.bottom) / 2,
        tall = max(0.00001, (line.top - line.bottom) / 2)
      const almond = line.u <= 0 || line.u >= 1 ? hypot(s - (line.u <= 0 ? eye.x + corners[0] : eye.x + corners[1]), y - line.middle) : (abs(y - mid) - tall) * 0.86
      d = carved(d, max(almond, 0.058 - z), 0.0011)
      d = max(d, -(from - eye.r - 0.0002))
    }
    // Ear: a shell set at an angle, with helix, bowl and lobe.
    if (s > 0.045 && abs(z + 0.012) < 0.05) {
      const ay = y - 0.0815,
        az = z + 0.0135 + 0.22 * ay
      const out = s - 0.0715 - 0.32 * -az - 0.05 * ay
      let ear = max(egg(0, ay, az, 1, 0.0315, 0.0185), abs(out) - 0.0021)
      const ring = hypot(ay / 0.0285, az / 0.0158)
      ear = mixed(ear, hypot((ring - 1) * 0.019, out - 0.0022) - 0.0026, 0.0028)
      ear = mixed(ear, egg(out - 0.0002, ay + 0.0262, az - 0.004, 0.0036, 0.0085, 0.0075), 0.005)
      ear = mixed(ear, limb(out, ay, az, [0.0012, 0.014, 0.001], [0.0022, -0.013, -0.0075], 0.0022), 0.004)
      ear = carved(ear, egg(out - 0.003, ay + 0.004, az - 0.0045, 0.0042, 0.011, 0.0062), 0.003)
      ear = mixed(ear, egg(out - 0.001, ay + 0.004, az - 0.0135, 0.0032, 0.006, 0.0036), 0.004)
      d = mixed(d, ear, 0.0055)
    }
    // Neck with the cords that run from behind the ear to the collarbone.
    const wide = 0.0505 - 0.0085 * f - 0.013 * c
    d = mixed(d, limb(x, y0, z, [0, -0.1, -0.03], [0, 0.03, -0.022], wide, wide - 0.003), 0.03)
    d = mixed(d, limb(s, y0, z, [0.012, -0.105, 0.004], [0.052, 0.045, -0.03], 0.0085 - 0.002 * f - 0.004 * c), 0.018)
    if (f < 0.5 && c < 0.5) d = mixed(d, egg(x, y0 + 0.042, z - 0.026, 0.0085, 0.012, 0.0065), 0.022)
    return d
  }
}

// Smooth value noise, good enough for blotches and pores.
const dice = Float32Array.from({ length: 65536 }, (_, i) => {
  const n = sin((i & 255) * 127.1 + (i >> 8) * 311.7) * 43758.5453
  return n - Math.floor(n)
})
const hash = (x: number, y: number) => dice[(x & 255) | ((y & 255) << 8)]
export const grain = (x: number, y: number) => {
  const i = Math.floor(x),
    j = Math.floor(y)
  let u = x - i,
    v = y - j
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
const blend = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const bell = (v: number, w: number) => exp(-((v / w) ** 2))

// Colour of the skin at a point of the face, in linear light.
export function complexion(t: Traits, skin: V, hair: V, cold: number, seed: number, beard = 0, scalp?: (s: number) => number) {
  const f = t.female,
    old = t.age
  return (x: number, y0: number): V => {
    const y = squeeze(y0, t.long),
      s = abs(x)
    // Blood close to the surface, uneven at every scale.
    const patch = 0.5 * grain(x * 60 + seed, y * 60) + 0.3 * grain(x * 150, y * 150 + seed) + 0.2 * grain(x * 420 + seed, y * 420)
    let c = blend(skin, [skin[0] * 0.93, skin[1] * 0.72, skin[2] * 0.68], 0.16 + 0.85 * (patch - 0.35) * step(0.066, 0.05, s))
    // Weather leaves its map: sallow here, ruddy there.
    const cloud = grain(x * 26 + 2 * seed, y * 22 + seed) - 0.5
    c = blend(c, cloud > 0 ? [skin[0] * 0.95, skin[1] * 0.66, skin[2] * 0.6] : [skin[0] * 0.93, skin[1] * 0.93, skin[2] * 0.76], 0.62 * abs(cloud) * (1 - 0.5 * t.child))
    const red: V = [skin[0] * 0.88, skin[1] * 0.46, skin[2] * 0.42]
    const flush = 0.58 + 0.72 * cold
    c = blend(c, red, flush * 0.42 * bell(s - 0.041, 0.017) * bell(y - 0.064, 0.0165))
    c = blend(c, red, flush * 0.46 * bell(x, 0.0135) * bell(y - 0.0565, 0.0095))
    c = blend(c, red, 0.3 * bell(s - 0.0165, 0.004) * bell(y - 0.053, 0.007))
    c = blend(c, red, 0.2 * bell(x, 0.02) * bell(y + 0.002, 0.012))
    if (old > 0.5) c = blend(c, [skin[0] * 0.72, skin[1] * 0.27, skin[2] * 0.27], 0.5 * step(0.62, 0.86, grain(x * 520 + seed, y * 900)) * bell(s - 0.04, 0.016) * bell(y - 0.066, 0.016))
    // The forehead is paler and yellower.
    c = blend(c, [skin[0] * 1.02, skin[1] * 1.02, skin[2] * 0.93], 0.4 * step(0.128, 0.15, y))
    // Less light finds its way beside the nose, under it and under the lip.
    const shy = 0.3 * bell(s - 0.0165, 0.0055) * bell(y - 0.094, 0.011) + 0.3 * bell(x, 0.013) * bell(y - 0.0462, 0.0042) + 0.24 * bell(x, 0.0135) * bell(y - 0.0125, 0.004) + 0.2 * bell(s - 0.0205, 0.0035) * bell(y - 0.0565, 0.008) + 0.16 * step(0.05, 0.07, s) * step(0.09, 0.03, y)
    c = [c[0] * (1 - 0.72 * shy), c[1] * (1 - shy), c[2] * (1 - shy)]
    // The jaw is cooler, most of all where a beard would grow.
    c = blend(c, [skin[0] * 0.86, skin[1] * 0.93, skin[2] * 0.99], (0.34 - 0.2 * f) * step(0.042, 0.012, y))
    // Thin skin around the eyes shows blue and brown.
    const line = lidline(s, t)
    const socket = exp(-(((s - 0.031) / 0.0175) ** 2) - ((y - 0.096) / 0.0125) ** 2)
    c = blend(c, [skin[0] * 0.66, skin[1] * 0.48, skin[2] * 0.5], (0.16 + 0.1 * old - 0.08 * t.child) * socket)
    c = blend(c, [skin[0] * 0.55, skin[1] * 0.42, skin[2] * 0.5], (0.16 + 0.2 * old - 0.12 * t.child) * bell(s - 0.026, 0.012) * bell(y - 0.0855, 0.0042))
    // Rims of the lids: moist and red below, dark with lashes above.
    if (line.u > -0.05 && line.u < 1.05) {
      const inside = step(-0.05, 0.06, line.u) * step(1.05, 0.94, line.u)
      c = blend(c, [0.5, 0.17, 0.14], 0.55 * inside * bell(y - line.bottom, 0.0011))
      const lash = (f > 0.5 ? 0.95 : 0.8) * inside * exp(-(((y - line.top - 0.0002) / (f > 0.5 ? 0.0013 : 0.001)) ** 2))
      c = blend(c, blend(hair, [0.012, 0.008, 0.007], 0.75), lash)
      c = blend(c, blend(hair, [0.05, 0.03, 0.025], 0.6), 0.35 * inside * bell(y - line.bottom + 0.0009, 0.0007))
    }
    // Roots of the hair darken the skin before the first locks begin.
    if (scalp) {
      const over = y - scalp(s) + 0.006 * (grain(x * 420 + seed, y * 90) - 0.5)
      c = blend(c, blend(skin, hair, 0.86), 0.92 * step(-0.004, 0.011, over))
    }
    // Roots of a beard under the skin, and the shadow below the brows.
    if (beard) {
      const jaw = step(0.034 + 1.25 * max(0, s - 0.03), 0.022 + 1.25 * max(0, s - 0.03), y) * step(-0.035, -0.018, y),
        over = step(0.026, 0.02, s) * step(0.036, 0.0395, y) * step(0.05, 0.0465, y)
      c = blend(c, blend(skin, hair, 0.6), beard * 0.62 * max(over, jaw) * (0.8 + 0.4 * grain(x * 1100, y * 1100)))
    }
    const arch = t.lift + 0.1148 + 0.005 * sin(min(1, max(0, (s - 0.0115) / 0.0385) * 1.25) * 2.1) - 0.0045 * step(0.62, 1, (s - 0.0115) / 0.0385)
    c = blend(c, blend(skin, hair, 0.75), 0.42 * step(0.009, 0.015, s) * step(0.052, 0.044, s) * bell(y - arch, 0.003 * (f > 0.5 ? 0.75 : 1.1)))
    const q = s / mouth(t)
    const ly = y - rise(x, y, t)
    // Lips, with a soft edge and fine lines across.
    const bow = 0.0386 + 0.0011 * cos(min(1, q / 0.0075) * 3.1416 + 3.1416) - 0.009 * (q / 0.0265) ** 2.1
    const pad = 0.0192 + 0.0104 * (q / 0.0265) ** 2.4
    const lipTop = (0.0287 + (bow - 0.0287) * (0.55 + 0.45 * t.lips)),
      lipLow = 0.0287 - (0.0287 - pad) * (0.6 + 0.4 * t.lips)
    const lip = step(-0.0009, 0.0011, min(lipTop - ly, ly - lipLow)) * step(0.0272, 0.0245, q)
    const rose: V = f > 0.5 ? [0.47, 0.17, 0.15] : [0.5, 0.215, 0.17]
    c = blend(c, blend(rose, [0.36, 0.13, 0.12], 0.5 * grain(x * 900, y * 160 + seed)), lip * (0.58 + 0.2 * f - 0.14 * old))
    // The line between the lips, darkest at the corners.
    c = blend(c, [0.11, 0.032, 0.028], 0.72 * bell(ly - 0.0284 - 0.0008 * cos(q * 210) - 0.0014 * (q / 0.0262) ** 2, 0.001) * step(0.0285, 0.0245, q))
    c = blend(c, [0.16, 0.06, 0.05], 0.8 * bell(s - 0.0062 * t.nose, 0.0026) * bell(y - 0.0505, 0.0016))
    // Freckles and the spots of old age.
    const dots = grain(x * 340 + 3 * seed, y * 340)
    c = blend(c, [skin[0] * 0.62, skin[1] * 0.42, skin[2] * 0.33], (0.2 + 0.3 * old) * step(0.06, 0.05, s) * step(0.78, 1, dots) * step(0.03, 0.06, y))
    // The chin keeps light from the throat.
    const throat = 1 - 0.34 * step(0.002, -0.026, y0)
    return [c[0] * throat, c[1] * throat * (0.94 + 0.06 * throat), c[2] * throat]
  }
}
