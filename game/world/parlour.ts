import { Group } from '../engine/index.ts'
import { parlourX } from '../grounds.ts'
import { enamelMug } from './cottage.ts'
import { Batch, glow, half, light, plain, sequence, type Mat, type Palette } from './kit.ts'
import { cushion, folded } from './textiles.ts'

// The room beyond the bed: a sofa facing the lake, books and a reading lamp.
// Lengths are measured from the cabin door, like the older furniture.
export function parlour(base: Group, b: Batch, p: Palette) {
  partition(b, p)
  sofa(base, b, p)
  table(b, p)
  bookcase(b, p)
  readingLamp(base, b, p)
  chest(base, b, p)
}

// Tongue and groove screen behind the headboard, open above.
function partition(b: Batch, p: Palette) {
  const x = 3.09,
    from = -2.7,
    to = -1.32
  const n = 11,
    w = (to - from) / n
  for (let i = 0; i < n; i++)
    b.board(i % 4 === 1 ? p.ash : p.pine, x, 0.79, from + (i + 0.5) * w, 0.034, 1.42, w - 0.003, 0.006)
  for (const y of [0.09, 1.5]) b.board(p.smoked, x, y, (from + to) / 2, 0.07, 0.09, to - from, 0.008)
  b.board(p.smoked, x, 1.562, (from + to) / 2 + 0.015, 0.13, 0.032, to - from + 0.05, 0.008)
  b.board(p.smoked, x, 0.79, to + 0.03, 0.086, 1.58, 0.086, 0.01)
}

function sofa(base: Group, b: Batch, p: Palette) {
  const x = parlourX
  const tweed = plain('#34443d')
  tweed.map = p.linen.map
  tweed.bumpMap = p.linen.map
  tweed.bumpScale = 0.004
  const upholstery = { ...p, linen: tweed as typeof p.linen }
  for (const s of [-1, 1]) {
    for (const z of [-0.33, 0.34]) b.board(p.smoked, x + s * 0.96, 0.31, z, 0.07, 0.62, 0.07, 0.01)
    b.board(p.ash, x + s * 0.96, 0.635, 0, 0.1, 0.042, 0.84, 0.014)
    b.board(p.smoked, x + s * 0.96, 0.25, 0, 0.044, 0.12, 0.64, 0.006)
    for (let i = 0; i < 5; i++) b.board(p.smoked, x + s * 0.96, 0.46, -0.21 + i * 0.105, 0.022, 0.32, 0.032, 0.004)
  }
  for (const z of [-0.35, 0.33]) b.board(p.smoked, x, 0.25, z, 1.88, 0.125, 0.044, 0.008)
  b.board(p.smoked, x, 0.29, 0, 1.86, 0.03, 0.66, 0.004)
  // Slatted back, leaning away from the seat.
  for (const y of [0.4, 0.86]) b.board(p.smoked, x, y, 0.37 + (y - 0.4) * 0.14, 1.9, 0.07, 0.036, 0.008, 0, 0.14)
  for (let i = 0; i < 17; i++)
    b.board(p.smoked, x - 0.88 + i * 0.11, 0.63, 0.402, 0.036, 0.42, 0.02, 0.004, 0, 0.14)
  for (const s of [-1, 1]) {
    cushion(b, upholstery, x + s * 0.455, 0.385, -0.02, 0.93, 0.76, 0.088)
    const back = new Batch()
    cushion(back, upholstery, 0, 0, 0, 0.93, 0.5, 0.082)
    const pad = back.finish(base)
    pad.position.set(x + s * 0.455, 0.67, 0.27)
    pad.rotation.x = -half + 0.2
    const small = new Batch()
    cushion(small, { ...p, linen: (s < 0 ? p.fabric : p.moss) as typeof p.linen }, 0, 0, 0, 0.42, 0.4, 0.07)
    const pillow = small.finish(base)
    pillow.position.set(x + s * 0.69, 0.655, 0.115)
    pillow.rotation.set(-half + 0.42, 0, s * 0.14)
  }
}

function table(b: Batch, p: Palette) {
  const x = parlourX,
    z = -1.45
  for (let i = 0; i < 4; i++) b.board(i % 2 ? p.ash : p.pine, x, 0.42, z - 0.195 + i * 0.13, 1.1, 0.038, 0.127, 0.006)
  b.board(p.smoked, x, 0.15, z, 0.96, 0.022, 0.4, 0.004)
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) b.board(p.smoked, x + s * 0.48, 0.2, z + v * 0.19, 0.056, 0.4, 0.056, 0.008)
    b.board(p.smoked, x + s * 0.48, 0.37, z, 0.034, 0.066, 0.36, 0.004)
    b.board(p.smoked, x, 0.37, z + s * 0.19, 0.94, 0.066, 0.03, 0.004)
  }
  enamelMug(b, p, x - 0.34, 0.442, z + 0.05, p.enamel, true)
  // Two bird guides and a birch bowl with cones.
  for (const [i, cover] of [p.blue, p.fabric].entries()) {
    const y = 0.457 + i * 0.034
    b.board(p.linen, x + 0.04, y, z - 0.02, 0.2, 0.024, 0.27, 0.003, 0.2 - i * 0.34)
    for (const s of [-1, 1]) b.board(cover, x + 0.04, y + s * 0.014, z - 0.02, 0.212, 0.005, 0.28, 0.002, 0.2 - i * 0.34)
  }
  b.turn(p.ash, x + 0.37, 0.44, z + 0.03, [
    [0, 0],
    [0.06, 0],
    [0.1, 0.028],
    [0.122, 0.074],
    [0.115, 0.076],
    [0.09, 0.034],
    [0, 0.018],
  ])
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    b.oval(p.bark, x + 0.37 + 0.055 * Math.cos(a), 0.492, z + 0.03 + 0.055 * Math.sin(a), 0.03, 0.026, 0.024, 9)
  }
  for (let i = 0; i < 3; i++) b.board(p.linen, x - 0.1, 0.17 + i * 0.012, z, 0.29, 0.009, 0.22, 0.002, 0.08 * i - 0.1)
}

function bookcase(b: Batch, p: Palette) {
  const x = 5.76,
    z = 1.76,
    w = 1.52,
    h = 1.94,
    d = 0.32
  const rand = sequence(66107)
  b.board(p.smoked, x + d / 2 - 0.012, h / 2, z, 0.022, h - 0.06, w - 0.05, 0.003)
  for (const s of [-1, 0, 1]) b.board(p.smoked, x, h / 2, z + s * (w / 2 - 0.02), d, h, 0.038, 0.005)
  const boards = [0.09, 0.47, 0.83, 1.17, 1.51]
  for (const y of boards) b.board(p.smokedLight, x, y, z, d - 0.01, 0.03, w - 0.05, 0.004)
  b.board(p.smoked, x - 0.012, h + 0.012, z, d + 0.06, 0.044, w + 0.07, 0.01)
  b.board(p.smoked, x - d / 2 + 0.014, 0.045, z, 0.022, 0.09, w - 0.05, 0.004)
  const covers: Mat[] = [p.fabric, p.rail, p.blue, p.moss, p.linenDark, p.smokedLight]
  const front = x - d / 2 + 0.03
  boards.forEach((shelf, row) => {
    const y = shelf + 0.016,
      room = (boards[row + 1] ?? h) - shelf - 0.05
    for (const side of [-1, 1]) {
      const end = side < 0 ? z - 0.035 : z + w / 2 - 0.05
      let at = side < 0 ? z - w / 2 + 0.05 : z + 0.035
      // Some bays hold only a few books, leaving a place for other things.
      const full = end - (end - at) * [0.06, 0.42, 0.2, 0.5, 0.12][(row * 2 + (side + 1)) % 5]
      while (at < full - 0.06) {
        const t = 0.02 + rand() * 0.034,
          tall = Math.min(room, 0.19 + rand() * 0.115),
          deep = 0.15 + rand() * 0.07
        const cover = covers[Math.floor(rand() * covers.length)]
        const cx = front + deep / 2 + rand() * 0.014
        b.board(p.linen, cx + 0.004, y + tall / 2, at + t / 2, deep - 0.012, tall - 0.014, t - 0.006, 0.001)
        for (const s of [-1, 1]) b.board(cover, cx, y + tall / 2, at + t / 2 + s * (t / 2 - 0.002), deep, tall, 0.004, 0.001)
        b.board(cover, cx - deep / 2, y + tall / 2, at + t / 2, 0.014, tall, t, 0.004)
        for (const v of [0.18, 0.8])
          if (rand() < 0.6) b.board(p.brass, cx - deep / 2 - 0.007, y + tall * v, at + t / 2, 0.002, 0.004, t * 0.82, 0.0005)
        at += t + 0.0015
      }
      const gap = end - at
      if (gap > 0.2) {
        const middle = at + gap / 2
        if (row === 0 || row === 3) {
          b.turn(p.ash, front + 0.1, y, middle, [
            [0, 0],
            [0.062, 0],
            [0.082, 0.06],
            [0.074, 0.132],
            [0.05, 0.168],
            [0.043, 0.166],
            [0.066, 0.13],
            [0, 0.02],
          ])
        } else for (let i = 0; i < 3; i++)
          b.board(covers[(i + row) % 5], front + 0.1, y + 0.018 + i * 0.034, middle, 0.17, 0.031, 0.235, 0.004, 0.1 * i - 0.08)
      }
    }
  })
}

function readingLamp(base: Group, b: Batch, p: Palette) {
  const x = 5.6,
    z = -2.34
  const shade = plain('#d9b27c')
  shade.map = p.linen.map
  shade.emissive.set('#c4702a')
  shade.emissiveIntensity = 0.95
  b.pole(p.graphite, x, 0.018, z, 0.15, 0.036, 0, 0, 0.138, 36)
  b.pole(p.brass, x, 0.72, z, 0.011, 1.38)
  b.pole(p.brass, x, 0.05, z, 0.026, 0.03, 0, 0, 0.018, 20)
  b.turn(shade, x, 1.36, z, [
    [0.2, 0],
    [0.128, 0.27],
    [0.125, 0.27],
    [0.196, 0.004],
    [0.2, 0],
  ])
  b.oval(p.filament, x, 1.45, z, 0.03, 0.042, 0.03, 12)
  glow(base, x, 1.45, z, 0.95, 0.2)
  light(base, x, 1.42, z, 1.5, 4.4, 0xffc487)
}

function chest(base: Group, b: Batch, p: Palette) {
  const x = parlourX,
    z = 2.43
  for (let i = 0; i < 3; i++) b.board(p.blue, x, 0.12 + i * 0.112, z - 0.215, 1.06, 0.11, 0.024, 0.005)
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.board(p.blue, x + s * 0.53, 0.12 + i * 0.112, z, 0.024, 0.11, 0.44, 0.005)
  b.board(p.dark, x, 0.23, z + 0.21, 1.04, 0.33, 0.02)
  b.board(p.smoked, x, 0.045, z, 1.12, 0.07, 0.48, 0.01)
  b.board(p.smoked, x, 0.415, z, 1.14, 0.046, 0.49, 0.012)
  for (const s of [-1, 1]) {
    b.board(p.graphite, x + s * 0.36, 0.24, z - 0.23, 0.045, 0.33, 0.008, 0.002)
    b.board(p.graphite, x + s * 0.36, 0.44, z, 0.045, 0.006, 0.48, 0.002)
  }
  b.board(p.brass, x, 0.35, z - 0.232, 0.07, 0.09, 0.012, 0.004)
  for (let i = 0; i < 2; i++) folded(p, base, x - 0.24, 0.44 + i * 0.075, z, i)
}
