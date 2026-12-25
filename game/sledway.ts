// The groomed snowmobile trails. Their middle lines are smooth curves, and a
// drag has levelled the snow across them and taken out the bumps.
type XZ = readonly [number, number]
type Way = { name: string; closed?: boolean; bends: XZ[] }
export const home: XZ = [-2.8, 17.6]
const vaara: [XZ, XZ] = [
  [17, 20.8],
  [24, 111],
]
const fork: XZ = [97, 37.6]
export const ways: Way[] = [
  {
    // Around the whole country: along the shore, across the mire, behind
    // Kaarna and over the western slope back to the yard.
    name: 'KIERROS',
    closed: true,
    bends: [
      home,
      [7, 19],
      vaara[0],
      [28, 19.2],
      [38, 17.8],
      [48, 18.2],
      [58, 21],
      [71, 26],
      [86, 32],
      fork,
      [105.6, 46.6],
      [109.2, 58],
      [106, 70],
      [98.6, 80.5],
      [89.5, 89.5],
      [77, 101],
      [60, 109],
      [41, 112.5],
      vaara[1],
      [7, 107],
      [-9, 104.5],
      [-26, 104],
      [-44, 103],
      [-60, 97.5],
      [-72, 87.5],
      [-78.5, 75],
      [-81.4, 62],
      [-82.4, 48.5],
      [-77, 36],
      [-65, 25.5],
      [-54.5, 19.2],
      [-43.5, 17],
      [-33, 17],
      [-22, 17.8],
      [-12, 17.8],
    ],
  },
  {
    // The short round through the saddle east of the summit.
    name: 'VAARA',
    bends: [vaara[0], [25.5, 29], [31, 40], [35, 53], [37, 67], [36, 82], [32, 97], vaara[1]],
  },
  {
    // To the café in Koskela, beside the road and behind the houses.
    name: 'KOSKELA',
    bends: [fork, [109.5, 40.2], [122, 38], [134, 36.6], [146, 38.8], [157, 44], [167, 53], [177, 60.6], [186, 63], [194.5, 62], [200, 57.5], [201, 49]],
  },
]
export const grain = 1.5
// Even steps along a curve through all bends.
function curve({ bends, closed }: Way): XZ[] {
  const n = bends.length
  const at = (i: number) => bends[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]
  const fine: XZ[] = []
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i++) {
    const [p, q, r, s] = [-1, 0, 1, 2].map((k) => at(i + k))
    for (let j = 0; j < 40; j++) {
      const t = j / 40
      const mix = (k: number) =>
        0.5 * (2 * q[k] + (r[k] - p[k]) * t + (2 * p[k] - 5 * q[k] + 4 * r[k] - s[k]) * t * t + (3 * q[k] - p[k] - 3 * r[k] + s[k]) * t ** 3)
      fine.push([mix(0), mix(1)])
    }
  }
  fine.push(at(spans))
  let total = 0
  for (let i = 1; i < fine.length; i++) total += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1])
  const steps = Math.round(total / grain),
    step = total / steps
  const even: XZ[] = [fine[0]]
  let left = step
  for (let i = 1; i < fine.length; i++) {
    const [a, b] = fine[i - 1],
      [c, d] = fine[i]
    const l = Math.hypot(c - a, d - b)
    while (left <= l && even.length < steps) {
      even.push([a + ((c - a) * left) / l, b + ((d - b) * left) / l])
      left += step
    }
    left -= l
  }
  even.push(fine[fine.length - 1])
  return even
}
export const sledways: XZ[][] = ways.map(curve)
export const lengths = sledways.map((l) => l.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - l[i][0], z - l[i][1]), 0))

type Piece = { way: number; i: number; u: number; v: number; dx: number; dz: number; k: number }
const cell = 6,
  reach = 7
const key = (i: number, j: number) => i + j * 128
const bins = new Map<number, Piece[]>()
sledways.forEach((line, way) => {
  for (let i = 1; i < line.length; i++) {
    const [u, v] = line[i - 1],
      dx = line[i][0] - u,
      dz = line[i][1] - v
    const piece = { way, i: i - 1, u, v, dx, dz, k: 1 / (dx * dx + dz * dz) }
    for (let a = Math.floor((Math.min(u, u + dx) - reach) / cell); a <= Math.floor((Math.max(u, u + dx) + reach) / cell); a++)
      for (let b = Math.floor((Math.min(v, v + dz) - reach) / cell); b <= Math.floor((Math.max(v, v + dz) + reach) / cell); b++) {
        const bin = bins.get(key(a, b))
        if (bin) bin.push(piece)
        else bins.set(key(a, b), [piece])
      }
  }
})
type Hit = { d: number; at: number; side: number }
const hits: Hit[] = ways.map(() => ({ d: reach, at: 0, side: 0 }))
// The nearest point of every trail around here.
function near(x: number, z: number) {
  const bin = bins.get(key(Math.floor(x / cell), Math.floor(z / cell)))
  if (!bin) return
  for (const h of hits) h.d = reach
  for (const s of bin) {
    const a = x - s.u,
      b = z - s.v,
      t = Math.min(1, Math.max(0, (a * s.dx + b * s.dz) * s.k))
    const p = a - s.dx * t,
      q = b - s.dz * t,
      d = Math.hypot(p, q),
      h = hits[s.way]
    if (d < h.d) {
      h.d = d
      h.at = s.i + t
      // Positive to the right of the direction of the line.
      h.side = s.dx * b - s.dz * a > 0 ? d : -d
    }
  }
  return hits
}
// Metres to the middle of the nearest trail, seven if there is none.
export function sledway(x: number, z: number) {
  const list = near(x, z)
  let d = reach
  if (list) for (const h of list) d = Math.min(d, h.d)
  return d
}
// Half the width that the drag leaves flat, and where its shoulders end.
export const half = 1.95
const shoulder = 6.6
// The sharpest crest, as one over its radius in metres.
const steady = 0.019
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
let profiles: { y: Float32Array; tilt: Float32Array }[] | undefined
// The drag cuts the crests and fills the hollows along the way.
function survey(ground: (x: number, z: number) => number) {
  const list = sledways.map((line, way) => {
    const closed = !!ways[way].closed,
      n = line.length - 1
    const at = (i: number) => (closed ? ((i % n) + n) % n : Math.min(n, Math.max(0, i)))
    const raw = line.map(([x, z]) => ground(x, z))
    const span = 10
    const y = Float32Array.from(raw, (_, i) => {
      let sum = 0,
        all = 0
      for (let k = -span; k <= span; k++) {
        const w = Math.exp(-((k / 5) ** 2))
        sum += w * raw[at(i + k)]
        all += w
      }
      return sum / all - 0.07
    })
    // At full speed the sled must not take off where the way tips over.
    for (let pass = 0; pass < 600; pass++) {
      let calm = true
      for (let i = closed ? 0 : 1; i < n; i++) {
        const mean = (y[at(i - 1)] + y[at(i + 1)]) / 2
        if (Math.abs(mean - y[i]) * 2 < steady * grain * grain) continue
        y[i] += (mean - y[i]) * 0.5
        calm = false
      }
      if (closed) y[n] = y[0]
      if (calm) break
    }
    // Bends lean a little towards their inside.
    const lean = line.map((_, i) => {
      const [a, b, c] = [line[at(i - 3)], line[at(i)], line[at(i + 3)]]
      const p = Math.atan2(b[1] - a[1], b[0] - a[0]),
        q = Math.atan2(c[1] - b[1], c[0] - b[0])
      const turn = Math.atan2(Math.sin(q - p), Math.cos(q - p)) / (3 * grain)
      return Math.max(-0.09, Math.min(0.09, -1.25 * turn))
    })
    const tilt = Float32Array.from(lean, (_, i) => {
      let sum = 0
      for (let k = -4; k <= 4; k++) sum += lean[at(i + k)]
      return sum / 9
    })
    return { y, tilt }
  })
  // A side trail meets the round at its height.
  for (let way = 1; way < list.length; way++) {
    const line = sledways[way],
      n = line.length - 1
    for (const end of [0, n]) {
      const [x, z] = line[end]
      let best = 1.5,
        level = NaN
      sledways[0].forEach(([u, v], i) => {
        const d = Math.hypot(u - x, v - z)
        if (d < best) {
          best = d
          level = list[0].y[i]
        }
      })
      if (Number.isNaN(level)) continue
      const step = level - list[way].y[end]
      for (let k = 0; k <= Math.min(12, n); k++) list[way].y[Math.abs(end - k)] += step * (1 - smooth(k / 12))
    }
  }
  return list
}
// The height of the snow after the drag has passed.
export function groomed(x: number, z: number, y: number, ground: (x: number, z: number) => number) {
  const list = near(x, z)
  if (!list) return y
  let sum = 0,
    all = 0,
    most = 0
  for (let way = 0; way < list.length; way++) {
    const { d, at, side } = list[way]
    if (d >= shoulder) continue
    profiles ??= survey(ground)
    const p = profiles[way],
      i = Math.min(p.y.length - 2, Math.floor(at)),
      f = at - i
    const k = 1 - smooth((d - half) / (shoulder - half))
    const lean = (p.tilt[i] * (1 - f) + p.tilt[i + 1] * f) * Math.max(-half, Math.min(half, side))
    sum += k * (p.y[i] * (1 - f) + p.y[i + 1] * f + lean)
    all += k
    most = Math.max(most, k)
  }
  return all ? y + (sum / all - y) * most : y
}
