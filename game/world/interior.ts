// The rooms behind the front doors of the village. Walls, floor and ceiling
// are lined with single boards. Each board carries the shadow of the lamp
// and of the furniture that stands in front of it.
import {
  BufferAttribute,
  DoubleSide,
  Geometry,
  Group,
  Mesh,
  PlaneGeometry,
  SurfaceMaterial,
  TorusGeometry,
  type Node3D,
} from '../engine/index.ts'
import { thick, type Piece, type Plan } from '../interiors.ts'
import { sill, tower } from '../village.ts'
import { flames } from './hearth.ts'
import { Batch, half, painted, sequence, tau, type Mat, type Palette } from './kit.ts'

// A gap in the outer wall, seen from the outside: 0 front, 1 right, 2 back, 3 left.
export type Opening = { side: number; u: number; y: number; w: number; h: number; kind: number }
type V3 = [number, number, number]
type Block = { a: V3; b: V3 }
type Hole = { s0: number; s1: number; t0: number; t1: number }

const boxes = (pieces: Piece[]): Block[] =>
  pieces
    .filter((p) => !p.free && p.kind !== 'tree')
    .map((p) => {
      const turned = (p.r ?? 0) % 2 === 1
      const w = (turned ? p.d : p.w) / 2,
        d = (turned ? p.w : p.d) / 2
      // Tables and benches stand on legs. Only the board casts a shadow.
      const open = ['table', 'bench', 'round', 'chair', 'desk', 'sweets', 'altar'].includes(p.kind)
      return { a: [p.u - w, open ? p.h - 0.06 : 0, p.v - d], b: [p.u + w, p.h, p.v + d] }
    })
const crosses = (p: V3, q: V3, { a, b }: Block) => {
  let near = 0.02,
    far = 0.98
  for (let i = 0; i < 3; i++) {
    const d = q[i] - p[i]
    if (Math.abs(d) < 1e-6) {
      if (p[i] < a[i] || p[i] > b[i]) return false
      continue
    }
    const t0 = (a[i] - p[i]) / d,
      t1 = (b[i] - p[i]) / d
    near = Math.max(near, Math.min(t0, t1))
    far = Math.min(far, Math.max(t0, t1))
  }
  return near < far
}

// A stuffed cushion: the corners are pinched, the seams drawn in between them
// and the cover falls into a few soft folds.
function cushion(w: number, h: number, thick: number, seed: number) {
  const n = 22,
    g = new Geometry()
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (const side of [1, -1]) {
    const first = position.length / 3
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const u = Math.sin((i / n - 0.5) * Math.PI),
          v = Math.sin((j / n - 0.5) * Math.PI)
        const full = Math.max(0, (1 - u * u) * (1 - v * v))
        const fold = 0.09 * Math.sin(5 * u + 3 * v * u + seed) * Math.sin(4 * v + seed * 2) + 0.06 * Math.sin(9 * (u - v) + seed)
        const x = (u * w * (1 - 0.13 * (1 - v * v))) / 2,
          y = (v * h * (1 - 0.13 * (1 - u * u))) / 2 - 0.012 * full
        position.push(x, y, (side * thick * full ** 0.42 * (1 + fold)) / 2)
        uv.push(x * 1.4 + 0.3, y * 1.4)
        if (!i || !j) continue
        const k = first + j * (n + 1) + i,
          q = k - n - 1
        if (side > 0) index.push(q - 1, q, k, q - 1, k, k - 1)
        else index.push(q - 1, k, q, q - 1, k - 1, k)
      }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// One bough of a spruce from above: a stem, side shoots and their needles.
const spray = () =>
  painted(512, 512, (c) => {
    const r = sequence(3391)
    c.lineCap = 'round'
    const shoot = (x: number, y: number, a: number, l: number, deep: number) => {
      const n = Math.round(l / 3.1)
      const at = (k: number) => {
        const bend = a + 0.16 * Math.sin(k * 2.2 + x)
        return [x + Math.sin(bend) * l * k, y - Math.cos(bend) * l * k]
      }
      c.strokeStyle = '#5a4630'
      c.lineWidth = deep ? 2.4 : 5
      c.beginPath()
      c.moveTo(x, y)
      for (let i = 1; i <= 6; i++) c.lineTo(...(at(i / 6) as [number, number]))
      c.stroke()
      for (let i = 0; i < n * 2.4; i++) {
        const k = 0.03 + 0.97 * r(),
          [u, v] = at(k)
        const q = a + (r() < 0.5 ? -1 : 1) * (0.45 + 0.55 * r()) * (1.1 - 0.5 * k),
          s = (17 + 9 * r()) * (1 - 0.35 * k)
        const tone = 0.55 + 0.75 * r()
        c.strokeStyle = `rgb(${[72, 112, 62].map((h) => Math.round(h * tone)).join()})`
        c.lineWidth = 2.6
        c.beginPath()
        c.moveTo(u, v)
        c.lineTo(u + s * Math.sin(q), v - s * Math.cos(q))
        c.stroke()
      }
    }
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1]) {
        const k = i / 9
        shoot(256, 500 - 440 * (k + 0.05 * r()), s * (0.92 - 0.2 * k + 0.12 * r()), (225 - 165 * k) * (0.85 + 0.2 * r()), 1)
      }
    shoot(256, 508, 0, 490, 0)
  })
// The bough sags under its weight and lifts its tip. A folded sheet carries
// the shoots, a second one on edge gives it depth from the side.
const sag = (l: number, t: number) => l * (0.1 * t - 0.62 * t * t + 0.3 * t ** 4)
function bough(a: number, y: number, l: number, wide: number, light: number) {
  const g = new Geometry(),
    steps = 5
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    index: number[] = []
  const [ox, oz] = [Math.cos(a), Math.sin(a)]
  for (const upright of [false, true])
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      for (const s of [-1, 0, 1]) {
        const side = upright ? 0 : (s * wide) / 2
        const high = y + sag(l, t) + (upright ? s * wide * 0.27 : -Math.abs(s) * wide * 0.13)
        position.push(ox * l * t - oz * side, high, oz * l * t + ox * side)
        const n = [ox * 0.6 - oz * s * 0.3, 0.75, oz * 0.6 + ox * s * 0.3]
        const k = Math.hypot(n[0], n[1], n[2])
        normal.push(n[0] / k, n[1] / k, n[2] / k)
        uv.push(0.5 + s / 2, t)
        const shade = light * (0.3 + 0.75 * t)
        color.push(shade, shade, shade)
      }
      if (!i) continue
      const q = position.length / 3 - 3
      for (const e of [0, 1]) index.push(q - 3 + e, q - 2 + e, q + e, q - 2 + e, q + 1 + e, q + e)
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.setIndex(index)
  return g
}

export function interiors(p: Palette) {
  let fir: SurfaceMaterial | undefined
  // Paint indoors never saw rain: an even coat over the grain of the boards.
  const shade = (color: string) => {
    const m = new SurfaceMaterial({ color, bumpMap: p.ash.map, bumpScale: 0.004, roughness: 0.62 })
    m.color.multiplyScalar(0.84)
    return m
  }
  const woven = (color: string) => new SurfaceMaterial({ color, map: p.linen.map, bumpMap: p.linen.map, bumpScale: 0.012, roughness: 0.96 })
  const lined = (m: Mat, color?: string) => {
    const c = m.clone()
    c.vertexColors = true
    if (color) c.color.set(color)
    return c
  }
  const timber = lined(p.aspen, '#e3bb85'),
    pale = lined(p.aspen),
    floorwood = lined(p.aspen, '#cf9f69'),
    white = lined(shade('#efe9dc')),
    sage = lined(shade('#a9b59c')),
    sky = lined(shade('#9db0ba')),
    straw = lined(shade('#dcc796')),
    rose = lined(shade('#c9a597')),
    smoky = lined(p.aspen, '#9a7650')
  const plain = (color: string, roughness: number) => new SurfaceMaterial({ color, roughness })
  const beam = p.pine.clone()
  beam.color.set('#b98b5e')
  const pew = shade('#93a8b4'),
    felt = [woven('#8c332c'), woven('#4d6a88'), woven('#c08d42')],
    natural = woven('#e6dcc8'),
    tinplate = plain('#33564c', 0.32)
  // Indoor joinery is brushed smooth; the weathered paint belongs outside.
  const satin = plain('#d8cfbb', 0.52),
    satinBlue = plain('#2e4258', 0.5)
  const cream = shade('#f1ebdd'),
    brick = plain('#cfc6b6', 0.94),
    teal = shade('#5c7f7a'),
    navy = shade('#2e4258'),
    wine = shade('#7a2b26'),
    mustard = shade('#c08a32'),
    glass = new SurfaceMaterial({ color: '#26353c', roughness: 0.08, metalness: 0.2 }),
    paper = shade('#f3ead6'),
    dough = shade('#c98d47'),
    jam = new SurfaceMaterial({ color: '#4a0e18', roughness: 0.22 }),
    porcelain = p.enamel,
    leaf = shade('#3c5a30')
  const tints = ['#a33a2c', '#d8a83c', '#3e6a86', '#5c7a45', '#e6dcc6', '#8a5a34', '#6d3f5e', '#c9683a'].map(shade)
  const walls: Record<string, Mat> = {
    niemela: timber,
    aho: timber,
    rantala: white,
    maki: straw,
    shop: white,
    post: sky,
    salo: sage,
    laine: straw,
    cafe: sky,
    virta: rose,
    koski: straw,
    heikki: smoky,
    church: white,
    'niemela-sauna': pale,
  }
  const weave = (seed: number, warp: string) => {
    const map = painted(256, 512, (c) => {
      const rnd = sequence(seed)
      const tones = [warp, '#8f3a30', '#d9c7a0', '#3c4f63', '#b9853c', '#efe5cf', '#59664c']
      let y = 0
      while (y < 512) {
        const h = 6 + 26 * rnd()
        c.fillStyle = tones[Math.floor(rnd() * tones.length)]
        c.fillRect(0, y, 256, h)
        y += h
      }
      for (let i = 0; i < 9000; i++) {
        const v = rnd() < 0.5 ? 0 : 255
        c.fillStyle = `rgba(${v},${v},${v},${0.05 + 0.1 * rnd()})`
        c.fillRect(rnd() * 256, rnd() * 512, 5 + 10 * rnd(), 1.5)
      }
    })
    map.wrapS = map.wrapT = p.snow.map!.wrapS
    return new SurfaceMaterial({ map, roughness: 0.95, bumpMap: map, bumpScale: 0.004 })
  }
  let rugs: Mat[] | undefined, altarpiece: Mat | undefined, dial: Mat | undefined, views: Mat[] | undefined

  // One face of a room, laid out board by board. Position runs along s and
  // t from a corner. Holes leave out windows and doors.
  // Pauses after every board, as each point of it looks at every lamp.
  function* boarding(
    into: { position: number[]; normal: number[]; uv: number[]; color: number[]; index: number[] },
    origin: V3,
    s: V3,
    t: V3,
    n: V3,
    ls: number,
    lt: number,
    width: number,
    holes: Hole[],
    light: (at: V3, n: V3) => number,
    seed: number,
  ): Generator<void, void> {
    const rnd = sequence(seed)
    const point = (a: number, b: number): V3 => [0, 1, 2].map((i) => origin[i] + s[i] * a + t[i] * b) as V3
    const count = Math.max(1, Math.round(ls / width)),
      w = ls / count
    const cross = [
      s[1] * t[2] - s[2] * t[1],
      s[2] * t[0] - s[0] * t[2],
      s[0] * t[1] - s[1] * t[0],
    ]
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0
    for (let i = 0; i < count; i++) {
      const tone = 0.9 + 0.17 * rnd(),
        u0 = rnd() * 3,
        v0 = rnd() * 3
      // Cut the board at the edges of every hole it meets.
      const cuts = new Set([0, lt])
      for (const h of holes) for (const e of [h.t0, h.t1]) if (e > 0 && e < lt) cuts.add(e)
      const marks = [...cuts].sort((a, b) => a - b)
      for (let k = 1; k < marks.length; k++) {
        const n0 = Math.max(1, Math.ceil((marks[k] - marks[k - 1]) / 0.26))
        const mid = (marks[k] + marks[k - 1]) / 2
        let from = i * w,
          to = (i + 1) * w
        const spans: [number, number][] = []
        for (const h of holes.filter((h) => mid > h.t0 && mid < h.t1 && h.s1 > from && h.s0 < to).sort((a, b) => a.s0 - b.s0)) {
          if (h.s0 > from) spans.push([from, h.s0])
          from = Math.max(from, h.s1)
        }
        if (from < to) spans.push([from, to])
        for (const [a, b] of spans) {
          if (b - a < 0.004) continue
          // Joints between the boards stay dark.
          const g = Math.min(0.006, (b - a) / 3)
          const across = [a, a + g, b - g, b]
          const base = into.position.length / 3
          for (let j = 0; j <= n0; j++) {
            const at = marks[k - 1] + ((marks[k] - marks[k - 1]) * j) / n0
            const lit = light(point((a + b) / 2, at), n) * tone
            across.forEach((c, q) => {
              const v = lit * (q === 0 || q === 3 ? 0.42 : 1)
              into.position.push(...point(c, at))
              into.normal.push(...n)
              into.uv.push(u0 + at / 1.55, v0 + (c - i * w) / 0.87)
              into.color.push(v, v, v)
              if (q === 3 || j === n0) return
              const o = base + j * 4 + q
              if (flip) into.index.push(o, o + 4, o + 1, o + 1, o + 4, o + 5)
              else into.index.push(o, o + 1, o + 4, o + 1, o + 5, o + 4)
            })
          }
          yield
        }
      }
    }
  }

  function* build(parent: Node3D, plan: Plan, openings: Opening[]) {
    const { house: h, rooms, pieces, lights, door, style, side: m } = plan
    const group = new Group()
    const seed = Math.round(h.x * 13 + h.z * 7) + 4000
    const rnd = sequence(seed)
    const b = new Batch()
    const blocks = boxes(pieces)
    const wall = walls[h.id] ?? timber
    rugs ??= [weave(31, '#d9c7a0'), weave(77, '#59664c'), weave(12, '#8f3a30')]
    const rug = rugs[seed % 3]
    const bulbs = lights.map(([x, y, z]) => [x, y, z] as V3)
    const jitter = Array.from({ length: 7 }, (_, i) => [0.11 * Math.cos(i * 2.4), 0.05 * ((i % 3) - 1), 0.11 * Math.sin(i * 2.4)])
    for (const [index, room] of rooms.entries()) {
      const { u0, u1, v0, v1, top } = room
      const glow = (at: V3, n: V3) => {
        // Corners and the foot of the furniture receive less light.
        const gaps = [at[0] - u0, u1 - at[0], at[1], top - at[1], at[2] - v0, v1 - at[2]]
        const facing = [n[0] > 0, n[0] < 0, n[1] > 0, n[1] < 0, n[2] > 0, n[2] < 0]
        let v = 1
        gaps.forEach((g, i) => {
          if (!facing[i]) v *= 1 - 0.34 * Math.exp(-Math.max(0, g) / 0.2)
        })
        for (const { a, b } of blocks) {
          const d = Math.hypot(
            Math.max(a[0] - at[0], 0, at[0] - b[0]),
            Math.max(a[1] - at[1], 0, at[1] - b[1]) * 0.8,
            Math.max(a[2] - at[2], 0, at[2] - b[2]),
          )
          v *= 1 - 0.52 * Math.exp(-d / 0.11)
        }
        // Soft shadows: seven rays to every lamp.
        let sum = 0,
          all = 0
        const from: V3 = [at[0] + n[0] * 0.03, at[1] + n[1] * 0.03, at[2] + n[2] * 0.03]
        for (const l of bulbs) {
          const weight = 1 / (0.6 + (l[0] - at[0]) ** 2 + (l[1] - at[1]) ** 2 + (l[2] - at[2]) ** 2)
          all += weight * jitter.length
          for (const j of jitter) {
            const to: V3 = [l[0] + j[0], l[1] + j[1], l[2] + j[2]]
            if (!blocks.some((o) => crosses(from, to, o))) sum += weight
          }
        }
        return v * (0.5 + (0.5 * sum) / all)
      }
      const mesh = function* (mat: Mat, draw: (into: Parameters<typeof boarding>[0]) => Generator<void, void>): Generator<void, void> {
        const into = { position: [], normal: [], uv: [], color: [], index: [] } as Parameters<typeof boarding>[0]
        yield* draw(into)
        const g = new Geometry()
        g.setAttribute('position', new BufferAttribute(new Float32Array(into.position), 3))
        g.setAttribute('normal', new BufferAttribute(new Float32Array(into.normal), 3))
        g.setAttribute('uv', new BufferAttribute(new Float32Array(into.uv), 2))
        g.setAttribute('color', new BufferAttribute(new Float32Array(into.color), 3))
        g.index = new BufferAttribute(new Uint32Array(into.index), 1)
        const o = new Mesh(g, mat)
        o.receiveShadow = true
        group.add(o)
      }
      const w = u1 - u0,
        d = v1 - v0
      const stone = style === 'church' ? 0.34 : 0.145
      yield* mesh(style === 'church' ? lined(p.pine) : style === 'sauna' ? pale : floorwood, (g) => boarding(g, [u0, 0, v0], [1, 0, 0], [0, 0, 1], [0, 1, 0], w, d, stone, [], glow, seed + index))
      yield* mesh(style === 'church' ? timber : style === 'sauna' ? pale : h.id === 'heikki' ? timber : white, (g) =>
        boarding(g, [u0, top, v0], [0, 0, 1], [1, 0, 0], [0, -1, 0], d, w, 0.17, [], glow, seed + 9 + index),
      )
      const y = (o: number) => o - sill
      yield* mesh(wall, function* (g) {
        for (let q = 0; q < 4; q++) {
          const flat = q % 2 === 0
          const length = flat ? w : d
          const at = q === 0 ? v1 : q === 2 ? v0 : q === 1 ? u1 : u0
          const n: V3 = q === 0 ? [0, 0, -1] : q === 2 ? [0, 0, 1] : q === 1 ? [-1, 0, 0] : [1, 0, 0]
          const start = flat ? u0 : v0
          const holes: Hole[] = []
          if (index === 0 || style !== 'church')
            for (const o of openings) {
              if (o.side !== q || y(o.y) - o.h / 2 > top) continue
              // The back is measured from the other end.
              const c = o.side === 2 ? -o.u : o.u
              holes.push({ s0: c - o.w / 2 - start, s1: c + o.w / 2 - start, t0: y(o.y) - o.h / 2, t1: Math.min(top, y(o.y) + o.h / 2) })
            }
          const gate = (u: number, wide: number, high: number) => holes.push({ s0: u - wide / 2 - start, s1: u + wide / 2 - start, t0: -1, t1: high })
          if (q === 0 && (style !== 'church' || index === 1)) gate(door.u, door.wide, 2.08)
          if (style === 'church' && ((q === 0 && index === 0) || (q === 2 && index === 1))) gate(0, 1.6, 2.4)
          const origin: V3 = flat ? [u0, 0, at] : [at, 0, v0]
          yield* boarding(g, origin, flat ? [1, 0, 0] : [0, 0, 1], [0, 1, 0], n, length, top, h.id === 'niemela' || h.id === 'aho' ? 0.19 : 0.12, holes, glow, seed + 20 + q + 4 * index)
          // The reveals of windows and doors show how thick the wall is.
          const deep = thick + 0.02
          for (const o of holes) {
            const { s0, s1, t1 } = o,
              t0 = Math.max(0, o.t0)
            const place = (s: number, t: number, out: number): V3 => (flat ? [start + s, t, at - n[2] * out] : [at - n[0] * out, t, start + s])
            const jamb = (a: V3, b0: V3, c: V3, e: V3, nn: V3, v: number) => {
              const k = g.position.length / 3
              g.position.push(...a, ...b0, ...c, ...e)
              for (let i = 0; i < 4; i++) g.normal.push(...nn), g.color.push(v, v, v)
              g.uv.push(0, 0, 1, 0, 1, 0.12, 0, 0.12)
              const e1 = [b0[0] - a[0], b0[1] - a[1], b0[2] - a[2]],
                e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
              const x = (e1[1] * e2[2] - e1[2] * e2[1]) * nn[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * nn[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * nn[2]
              if (x > 0) g.index.push(k, k + 1, k + 2, k, k + 2, k + 3)
              else g.index.push(k, k + 2, k + 1, k, k + 3, k + 2)
            }
            const along: V3 = flat ? [1, 0, 0] : [0, 0, 1]
            jamb(place(s0, t0, 0), place(s0, t1, 0), place(s0, t1, deep), place(s0, t0, deep), along, 0.8)
            jamb(place(s1, t0, 0), place(s1, t1, 0), place(s1, t1, deep), place(s1, t0, deep), [-along[0], 0, -along[2]], 0.8)
            jamb(place(s0, t1, 0), place(s1, t1, 0), place(s1, t1, deep), place(s0, t1, deep), [0, -1, 0], 0.62)
            if (o.t0 > 0) jamb(place(s0, t0, 0), place(s1, t0, 0), place(s1, t0, deep), place(s0, t0, deep), [0, 1, 0], 1)
          }
        }
      })
      // Skirting, ceiling trim and beams.
      const trim = style === 'sauna' || wall === timber ? beam : cream
      for (const [y0, tall] of [
        [0.055, 0.11],
        [top - 0.04, 0.08],
      ]) {
        for (const s of [v0 + 0.012, v1 - 0.012]) {
          const gap = y0 < 1 && s > 0 ? (style === 'church' && index === 0 ? [0, 1.7] : [door.u, door.wide + 0.2]) : y0 < 1 && style === 'church' && index === 1 ? [0, 1.7] : undefined
          if (!gap) b.box(trim, (u0 + u1) / 2, y0, s, w, tall, 0.024)
          else {
            const l = gap[0] - gap[1] / 2,
              r = gap[0] + gap[1] / 2
            b.box(trim, (u0 + l) / 2, y0, s, l - u0, tall, 0.024)
            b.box(trim, (r + u1) / 2, y0, s, u1 - r, tall, 0.024)
          }
        }
        for (const s of [u0 + 0.012, u1 - 0.012]) b.box(trim, s, y0, (v0 + v1) / 2, 0.024, tall, d)
      }
      if (style !== 'sauna' && index === 0) {
        const n = style === 'church' ? 7 : 4
        for (let i = 0; i < n; i++) b.board(wall === timber || style === 'church' ? beam : p.pine, 0, top - 0.09, v0 + (d * (i + 0.5)) / n, w, 0.18, 0.15, 0.012)
      }
    }

    // Windows from within: casing, sill and what the neighbours put there.
    for (const o of openings) {
      const y = o.y - sill
      if (y - o.h / 2 > rooms[0].top) continue
      const w = new Batch()
      const trim = wall === timber || style === 'sauna' ? p.pine : cream
      for (const s of [-1, 1]) w.board(trim, s * (o.w / 2 + 0.05), 0, 0.012, 0.1, o.h + 0.2, 0.026)
      w.board(trim, 0, o.h / 2 + 0.05, 0.012, o.w + 0.2, 0.1, 0.028)
      w.board(trim, 0, -o.h / 2 - 0.02, 0.05, o.w + 0.26, 0.035, 0.22, 0.008)
      if (style !== 'church' && style !== 'sauna') {
        // Gathered curtains on both sides below a short valance.
        const cloth = h.coat === 'red' || h.coat === 'ochre' ? cream : p.linen
        for (const s of [-1, 1])
          for (let i = 0; i < 6; i++) {
            const x = s * (o.w / 2 + 0.06 - i * 0.033)
            w.shaft(cloth, x, 0.02, 0.055 + 0.014 * (i % 2), 0.022, o.h + 0.12, 0, 0, 0.018, 7)
          }
        for (let i = 0; i < o.w / 0.05 + 3; i++) w.shaft(cloth, -o.w / 2 - 0.05 + i * 0.05, o.h / 2 - 0.03, 0.065 + 0.012 * (i % 2), 0.028, 0.17, 0, 0, 0.024, 7)
        w.pole(p.brass, 0, o.h / 2 + 0.07, 0.07, 0.011, o.w + 0.3, 0, half)
        if (o.kind === 0) arch(w, 0, -o.h / 2, 0.05)
        else if (o.kind === 1) plant(w, 0.12, -o.h / 2, 0.06)
        else if (rnd() < 0.6) star(w, 0, o.h * 0.12, -0.03)
      }
      const [s, x, z] = [o.side, h.w / 2 - thick, h.d / 2 - thick]
      const turn = s === 0 ? Math.PI : s === 2 ? 0 : s === 1 ? -half : half
      const at: V3 = s === 0 ? [o.u, y, z] : s === 2 ? [-o.u, y, -z] : s === 1 ? [x, y, o.u] : [-x, y, o.u]
      move(b, w, at, turn)
      yield
    }
    // Casing of the front door.
    {
      const v = door.v - thick
      const trim = wall === timber || style === 'sauna' ? p.pine : cream
      for (const s of [-1, 1]) b.board(trim, door.u + s * (door.wide / 2 + 0.06), 1.06, v - 0.012, 0.12, 2.2, 0.028)
      b.board(trim, door.u, 2.14, v - 0.012, door.wide + 0.24, 0.12, 0.03)
      b.board(beam, door.u, 0.012, v + thick / 2, door.wide, 0.024, thick + 0.08)
      if (style === 'church') {
        const n = h.d / 2
        for (const z of [n - thick - 0.012, n + thick + 0.012]) {
          for (const s of [-1, 1]) b.board(cream, s * 0.87, 1.22, z, 0.14, 2.46, 0.03)
          b.board(cream, 0, 2.47, z, 1.9, 0.14, 0.034)
        }
      }
    }
    for (const piece of pieces) {
      const f = new Batch()
      furnish(f, piece)
      move(b, f, [piece.u, piece.y ?? 0, piece.v], (piece.r ?? 0) * half)
      yield
    }
    if (style === 'church') {
      // The rope of the bell with its woollen grip.
      const v = h.d / 2 + tower / 2
      b.pole(p.pine, 0.95, 2.2, v, 0.014, 2.3, 0, 0, 0.014, 8)
      b.pole(wine, 0.95, 1.4, v, 0.03, 0.62, 0, 0, 0.024, 12)
      b.oval(p.pine, 0.95, 1.02, v, 0.035, 0.045, 0.035)
    }
    const solid = b.finish(group, false)
    void solid
    parent.add(group)
    const oven = pieces.find((q) => q.kind === 'oven' || q.kind === 'kiuas')
    let fire: ((t: number) => void) | undefined
    if (oven?.kind === 'oven') {
      const hearth = new Group()
      hearth.position.set(oven.u, oven.y ?? 0, oven.v)
      hearth.rotation.y = (oven.r ?? 0) * half
      group.add(hearth)
      const burn = flames(hearth, [-0.12, 1.02, oven.d / 2 - 0.05], 0.36, 1.6)
      fire = (t) => burn(t, 1, 0)
    }
    return { group, fire }

    function move(into: Batch, part: Batch, at: V3, turn: number) {
      const c = Math.cos(turn),
        s = Math.sin(turn)
      for (const [mat, list] of part.pieces)
        for (const g of list) {
          const q = g.attributes.position,
            n = g.attributes.normal
          for (let i = 0; i < q.count; i++) {
            const x = q.getX(i),
              z = q.getZ(i)
            q.setXYZ(i, c * x + s * z + at[0], q.getY(i) + at[1], c * z - s * x + at[2])
            const nx = n.getX(i),
              nz = n.getZ(i)
            n.setXYZ(i, c * nx + s * nz, n.getY(i), c * nz - s * nx)
          }
          if (!into.pieces.has(mat)) into.pieces.set(mat, [])
          into.pieces.get(mat)!.push(g)
        }
      part.pieces.clear()
    }
    function candle(f: Batch, x: number, y: number, z: number, tall = 0.14, lit = true) {
      f.pole(porcelain, x, y + tall / 2, z, 0.011, tall, 0, 0, 0.0105, 10)
      if (lit) f.oval(p.filament, x, y + tall + 0.017, z, 0.0055, 0.016, 0.0055, 7)
    }
    function arch(f: Batch, x: number, y: number, z: number) {
      f.board(p.ash, x, y + 0.02, z, 0.42, 0.03, 0.06, 0.008)
      for (const s of [-1, 1]) f.stick(p.ash, [x + s * 0.19, y + 0.03, z], [x, y + 0.22, z], 0.009, 0.009, 6)
      for (let i = -3; i <= 3; i++) candle(f, x + i * 0.058, y + 0.215 - Math.abs(i) * 0.057, z, 0.06)
    }
    function star(f: Batch, x: number, y: number, z: number) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * tau,
          c = a + tau / 2.5
        f.stick(p.pine, [x + 0.13 * Math.sin(a), y + 0.13 * Math.cos(a), z], [x + 0.13 * Math.sin(c), y + 0.13 * Math.cos(c), z], 0.006, 0.006, 5)
      }
      f.stick(p.pine, [x, y + 0.13, z], [x, y + 0.5, z], 0.0015, 0.0015, 4)
    }
    function plant(f: Batch, x: number, y: number, z: number) {
      f.pole(wine, x, y + 0.055, z, 0.05, 0.11, 0, 0, 0.066, 18)
      for (let i = 0; i < 26; i++) {
        const a = rnd() * tau,
          r = 0.03 + 0.1 * rnd(),
          t = y + 0.15 + 0.16 * rnd()
        f.oval(i < 9 ? tints[0] : leaf, x + r * Math.cos(a), i < 9 ? y + 0.31 + 0.02 * rnd() : t, z + r * Math.sin(a), 0.036, 0.008, 0.024, 7)
      }
    }
    function cup(f: Batch, x: number, y: number, z: number, m: Mat = porcelain) {
      f.turn(m, x, y, z, [
        [0, 0.002],
        [0.026, 0],
        [0.036, 0.03],
        [0.038, 0.075],
        [0.035, 0.075],
        [0.033, 0.03],
        [0, 0.012],
      ], 22)
      f.pole(p.bark, x, y + 0.06, z, 0.034, 0.002, 0, 0, 0.034, 18)
      f.add(new TorusGeometry(0.022, 0.0045, 7, 14), m, x + 0.05, y + 0.04, z)
    }
    function plate(f: Batch, x: number, y: number, z: number, r = 0.11) {
      f.turn(porcelain, x, y, z, [
        [0, 0.004],
        [r * 0.65, 0.004],
        [r, 0.018],
        [r, 0.022],
        [r * 0.62, 0.009],
        [0, 0.009],
      ], 28)
    }
    function tart(f: Batch, x: number, y: number, z: number) {
      // A star of puff pastry with plum jam.
      const a0 = rnd() * tau
      for (let i = 0; i < 4; i++) {
        const a = a0 + (i / 4) * tau
        f.board(dough, x + 0.024 * Math.cos(a), y + 0.011, z + 0.024 * Math.sin(a), 0.058, 0.014, 0.03, 0.006, -a + 0.35)
      }
      f.oval(jam, x, y + 0.019, z, 0.016, 0.008, 0.016, 10)
    }
    function goods(f: Batch, x0: number, x1: number, y: number, z: number, high: number) {
      for (let x = x0; x < x1 - 0.05; ) {
        const kind = rnd(),
          mat = tints[Math.floor(rnd() * tints.length)]
        const w = 0.075 + 0.11 * rnd()
        if (x + w > x1) break
        const tall = Math.min(high, 0.12 + 0.17 * rnd())
        const deep = rnd() < 0.5 ? 2 : 1
        for (let k = 0; k < deep; k++) {
          const zz = z + 0.09 - k * 0.15
          if (kind < 0.42) {
            f.board(mat, x + w / 2, y + tall / 2, zz, w - 0.008, tall, 0.12, 0.004)
            f.board(paper, x + w / 2, y + tall * 0.6, zz + 0.0605, w * 0.7, tall * 0.28, 0.002, 0.001)
          } else if (kind < 0.75) {
            f.pole(kind < 0.58 ? p.nickel : mat, x + w / 2, y + 0.06, zz, 0.036, 0.12, 0, 0, 0.036, 16)
            f.pole(kind < 0.58 ? mat : paper, x + w / 2, y + 0.06, zz, 0.0368, 0.085, 0, 0, 0.0368, 16)
          } else {
            f.pole(kind < 0.9 ? glass : jam, x + w / 2, y + 0.08, zz, 0.031, 0.16, 0, 0, 0.031, 14)
            f.pole(p.brass, x + w / 2, y + 0.172, zz, 0.026, 0.026, 0, 0, 0.024, 14)
          }
        }
        x += w + 0.012
      }
    }
    function books(f: Batch, x0: number, x1: number, y: number, z: number) {
      for (let x = x0; x < x1; ) {
        const w = 0.018 + 0.024 * rnd(),
          t = 0.17 + 0.08 * rnd()
        f.board(tints[Math.floor(rnd() * tints.length)], x + w / 2, y + t / 2, z, w - 0.002, t, 0.13, 0.003, 0, 0, rnd() < 0.1 ? 0.12 : 0)
        x += w
      }
    }
    function lampshade(f: Batch, r = 0.19) {
      f.turn(h.coat === 'cream' || style === 'shop' ? porcelain : tinplate, 0, 0, 0, [
        [r, 0],
        [r * 1.005, 0.006],
        [r * 0.985, 0.026],
        [r * 0.93, 0.052],
        [r * 0.84, 0.079],
        [r * 0.72, 0.103],
        [r * 0.57, 0.124],
        [r * 0.4, 0.14],
        [0.05, 0.151],
        [0.036, 0.162],
        [0.03, 0.2],
        [0, 0.2],
      ], 44)
      f.turn(porcelain, 0, 0, 0, [
        [0, 0.17],
        [0.04, 0.145],
        [r * 0.38, 0.133],
        [r * 0.55, 0.117],
        [r * 0.7, 0.096],
        [r * 0.82, 0.073],
        [r * 0.91, 0.047],
        [r * 0.965, 0.023],
        [r * 0.985, 0],
      ], 44)
      f.oval(p.filament, 0, 0.055, 0, 0.034, 0.042, 0.034, 14)
      f.pole(p.black, 0, 0.6, 0, 0.004, 0.85, 0, 0, 0.004, 6)
    }
    function chair(f: Batch, m: Mat = p.ash) {
      for (const x of [-0.17, 0.17]) {
        f.shaft(m, x, 0.22, 0.16, 0.015, 0.44, 0, 0, 0.018, 10)
        f.shaft(m, x, 0.46, -0.17, 0.016, 0.92, -0.06, 0, 0.014, 10)
        f.shaft(m, x, 0.17, 0, 0.009, 0.32, half, 0, 0.009, 8)
      }
      f.board(m, 0, 0.45, 0, 0.42, 0.028, 0.41, 0.012)
      f.board(m, 0, 0.87, -0.198, 0.4, 0.085, 0.022, 0.01, 0, -0.06)
      for (let i = -2; i <= 2; i++) f.shaft(m, i * 0.066, 0.65, -0.186, 0.0075, 0.4, -0.06, 0, 0.0075, 8)
    }
    function furnish(f: Batch, { kind, w, d, h: tall, u }: Piece) {
      const wood = wall === timber ? p.pine : p.ash
      switch (kind) {
        case 'oven': {
          // A whitewashed baking oven with a warm mouth.
          f.board(brick, 0, 0.46, 0, w, 0.92, d, 0.03)
          f.board(p.slate, 0, 0.94, 0.02, w + 0.06, 0.05, d + 0.08, 0.012)
          f.board(brick, 0, 1.53, -0.06, w - 0.05, 1.14, d - 0.14, 0.035)
          f.board(brick, 0, 2.3, -0.12, w * 0.6, 0.45, d * 0.62, 0.03)
          f.board(p.slate, 0, 2.11, -0.05, w + 0.02, 0.05, d - 0.06, 0.012)
          const z = d / 2 - 0.13
          f.board(p.black, -0.12, 1.12, z + 0.004, 0.76, 0.3, 0.012, 0.004)
          for (let i = 0; i < 12; i++) f.box(p.black, -0.12, 1.27 + (i + 0.5) * 0.025, z + 0.004, 0.76 * Math.sqrt(1 - ((i + 0.5) / 12.6) ** 2), 0.0252, 0.012)
          // Voussoirs close around the arch, two straight jambs below it.
          for (let i = 0; i < 11; i++) {
            const a = ((i + 0.5) / 11) * Math.PI,
              r = 0.415
            f.board(p.fieldstone, -0.12 + r * Math.cos(a), 1.27 + 0.8 * r * Math.sin(a), z + 0.02, 0.113, 0.13, 0.05, 0.012, 0, 0, Math.atan2(0.8 * Math.sin(a), Math.cos(a)) - half)
          }
          for (const s of [-1, 1]) for (const y of [1.03, 1.16]) f.board(p.fieldstone, -0.12 + s * 0.418, y, z + 0.02, 0.12, 0.122, 0.05, 0.012)
          for (let i = 0; i < 14; i++) f.oval(i % 3 ? p.black : p.glow, -0.38 + 0.52 * rnd(), 1.1 + 0.02 * rnd(), z + 0.016 + 0.02 * rnd(), 0.03, 0.018, 0.02, 7)
          for (const [x, a] of [[-0.24, 0.25], [-0.02, -0.2], [-0.13, 0.05]]) f.shaft(p.bark, x, 1.07 + 0.05 * Number(a === 0.05), z + 0.05, 0.035, 0.34, 0, half + a, 0.032, 12)
          f.board(p.iron, 0.52, 0.55, d / 2 + 0.008, 0.36, 0.34, 0.02, 0.01)
          f.board(p.brass, 0.4, 0.55, d / 2 + 0.03, 0.02, 0.1, 0.025, 0.006)
          // A pot, a coffee pan and drying mittens.
          f.turn(p.iron, 0.5, 0.965, 0.3, [[0, 0], [0.09, 0], [0.118, 0.018], [0.131, 0.05], [0.129, 0.09], [0.12, 0.13], [0.13, 0.142], [0.126, 0.152], [0.08, 0.17], [0.022, 0.18], [0.02, 0.195], [0, 0.2]], 34)
          f.stick(beam, [-w / 2 + 0.1, 1.9, d / 2 - 0.02], [w / 2 - 0.1, 1.9, d / 2 - 0.02], 0.012, 0.012, 8)
          for (let i = 0; i < 4; i++) {
            const x = -0.55 + i * 0.13 + (i > 1 ? 0.62 : 0)
            const yarn = felt[i > 1 ? 1 : 0]
            f.board(yarn, x, 1.865, d / 2 - 0.02, 0.066, 0.07, 0.026, 0.012)
            f.oval(yarn, x, 1.79, d / 2 - 0.02, 0.043, 0.075, 0.017, 16)
            f.oval(yarn, x + 0.045, 1.81, d / 2 - 0.02, 0.015, 0.034, 0.013, 10)
          }
          break
        }
        case 'counter': {
          const n = Math.max(2, Math.round(w / 0.55))
          f.board(h.coat === 'blue' ? cream : teal, 0, 0.44, -0.02, w, 0.72, d - 0.05, 0.004)
          f.board(p.black, 0, 0.04, -0.06, w, 0.08, d - 0.14, 0.004)
          for (let i = 0; i < n; i++) {
            const x = -w / 2 + ((i + 0.5) * w) / n
            f.board(h.coat === 'blue' ? cream : teal, x, 0.44, d / 2 - 0.03, w / n - 0.02, 0.68, 0.022, 0.006)
            f.oval(p.brass, x + 0.17 * (i % 2 ? -1 : 1), 0.66, d / 2 - 0.005, 0.014, 0.014, 0.014, 10)
          }
          f.board(p.ash, 0, tall - 0.02, 0, w + 0.02, 0.04, d + 0.03, 0.008)
          f.board(p.nickel, -w * 0.2, tall + 0.002, 0.03, 0.5, 0.012, 0.4, 0.005)
          f.board(p.black, -w * 0.2, tall + 0.009, 0.03, 0.42, 0.002, 0.32, 0.001)
          f.pole(p.nickel, -w * 0.2, tall + 0.13, -0.19, 0.012, 0.26)
          f.stick(p.nickel, [-w * 0.2, tall + 0.25, -0.19], [-w * 0.2, tall + 0.22, 0], 0.011, 0.01, 8)
          // Rye bread on a board, a jar of ladles and a bowl.
          f.board(p.pine, w * 0.17, tall + 0.012, 0.05, 0.4, 0.022, 0.24, 0.008)
          for (let i = 0; i < 3; i++) f.pole(p.bark, w * 0.17 - 0.07 + 0.012 * i, tall + 0.036 + 0.026 * i, 0.05, 0.1, 0.024, 0, 0, 0.096, 22)
          f.pole(porcelain, w * 0.36, tall + 0.08, -0.1, 0.05, 0.16, 0, 0, 0.055, 18)
          for (let i = 0; i < 4; i++) f.stick(p.ash, [w * 0.36, tall + 0.1, -0.1], [w * 0.36 + 0.05 * (i - 1.5), tall + 0.3, -0.12], 0.006, 0.009, 6)
          break
        }
        case 'cupboard': {
          f.board(m > 0 ? mustard : navy, 0, tall / 2, 0, w, tall, d - 0.03, 0.012)
          for (const s of [-1, 1])
            for (const [y, t] of [
              [0.48, 0.78],
              [1.38, 0.88],
            ]) {
              f.board(m > 0 ? mustard : navy, (s * w) / 4, y, d / 2 - 0.012, w / 2 - 0.03, t, 0.022, 0.008)
              f.board(m > 0 ? mustard : navy, (s * w) / 4, y, d / 2 + 0.002, w / 2 - 0.15, t - 0.14, 0.014, 0.005)
              f.oval(p.brass, s * 0.045, y, d / 2 + 0.012, 0.012, 0.012, 0.014, 10)
            }
          f.board(p.ash, 0, tall + 0.015, 0, w + 0.05, 0.03, d + 0.03, 0.01)
          for (let i = 0; i < 3; i++) f.pole(i === 1 ? wine : p.ash, -0.25 + i * 0.25, tall + 0.12, 0, 0.07, 0.18, 0, 0, 0.08, 18)
          break
        }
        case 'table': {
          for (const x of [-1, 1]) for (const z of [-1, 1]) f.shaft(wood, x * (w / 2 - 0.12), 0.35, z * (d / 2 - 0.1), 0.028, 0.7, 0, 0, 0.036, 12)
          f.board(wood, 0, 0.655, 0, w - 0.18, 0.09, d - 0.16, 0.006)
          for (let i = 0; i < 5; i++) f.board(wood, 0, tall - 0.017, -d / 2 + (d * (i + 0.5)) / 5, w, 0.034, d / 5 - 0.003, 0.007)
          f.board(h.coat === 'red' ? cream : wine, 0, tall + 0.002, 0, w * 0.96, 0.004, 0.32, 0.002)
          for (let i = 0; i < 4; i++) {
            const x = -0.6 + 0.4 * i,
              z = (i % 2 ? 1 : -1) * 0.27
            plate(f, x, tall, z)
            cup(f, x + 0.16, tall, z - 0.05 * Math.sign(z), i % 2 ? porcelain : navy)
            if (i < 3) tart(f, x, tall + 0.009, z)
          }
          plate(f, 0.02, tall + 0.004, 0, 0.17)
          for (let i = 0; i < 7; i++) tart(f, 0.02 + (i ? 0.095 * Math.cos(i) : 0), tall + 0.013 + (i > 4 ? 0.02 : 0), i ? 0.095 * Math.sin(i) : 0)
          for (const x of [-0.42, 0.45]) {
            f.turn(p.brass, x, tall, 0, [[0.045, 0], [0.045, 0.008], [0.012, 0.02], [0.01, 0.07], [0.018, 0.085], [0, 0.085]], 20)
            candle(f, x, tall + 0.08, 0, 0.16)
          }
          break
        }
        case 'bench':
          f.board(wood, 0, tall - 0.02, 0, w, 0.04, d, 0.01)
          for (const x of [-1, 1]) {
            f.board(wood, x * (w / 2 - 0.16), tall / 2 - 0.02, 0, 0.04, tall - 0.04, d - 0.05, 0.008)
          }
          f.board(wood, 0, 0.2, 0, w - 0.34, 0.07, 0.03, 0.006)
          break
        case 'sofa': {
          const cloth = h.coat === 'red' ? p.linenDark : h.coat === 'ochre' ? felt[0] : felt[1]
          f.board(cloth, 0, 0.24, 0, w, 0.26, d, 0.05)
          for (const s of [-1, 1]) {
            f.board(cloth, s * (w / 2 - 0.08), 0.4, 0.02, 0.16, 0.42, d - 0.04, 0.07)
            f.board(cloth, (s * (w - 0.32)) / 4, 0.4, 0.06, (w - 0.34) / 2, 0.15, d - 0.22, 0.055)
            f.board(cloth, (s * (w - 0.32)) / 4, 0.62, -d / 2 + 0.2, (w - 0.34) / 2, 0.42, 0.17, 0.07, 0, -0.17)
            for (const z of [-1, 1]) f.pole(beam, s * (w / 2 - 0.12), 0.06, z * (d / 2 - 0.1), 0.02, 0.12)
          }
          f.board(cloth, 0, 0.5, -d / 2 + 0.08, w, 0.62, 0.16, 0.06)
          f.add(cushion(0.45, 0.43, 0.19, 1), felt[2], -w * 0.28, 0.64, 0, -0.38, 0.2, 0.05)
          f.add(cushion(0.42, 0.4, 0.18, 4), natural, w * 0.3, 0.63, 0.02, -0.4, -0.25, -0.07)
          break
        }
        case 'rocker': {
          for (const x of [-0.25, 0.25]) {
            for (let i = 0; i < 9; i++) {
              const at = (k: number): V3 => {
                const a = (k / 9 - 0.5) * 1.05
                return [x, 0.95 - 0.93 * Math.cos(a), 0.93 * Math.sin(a)]
              }
              f.stick(beam, at(i), at(i + 1), 0.016, 0.016, 8)
            }
            f.shaft(beam, x, 0.24, 0.2, 0.016, 0.42, 0, 0, 0.018, 10)
            f.shaft(beam, x, 0.24, -0.2, 0.016, 0.42, 0, 0, 0.018, 10)
            f.shaft(beam, x, 0.78, -0.27, 0.017, 0.74, -0.2, 0, 0.014, 10)
            f.board(beam, x, 0.68, 0, 0.05, 0.026, 0.48, 0.012)
            f.shaft(beam, x, 0.56, 0.18, 0.012, 0.24, 0, 0, 0.012, 9)
          }
          f.board(beam, 0, 0.44, 0, 0.54, 0.034, 0.5, 0.014)
          for (let i = -3; i <= 3; i++) f.shaft(beam, i * 0.066, 0.76, -0.262, 0.008, 0.62, -0.2, 0, 0.008, 8)
          f.board(beam, 0, 1.1, -0.335, 0.58, 0.13, 0.026, 0.012, 0, -0.2)
          f.board(rug, 0, 0.462, 0.01, 0.44, 0.02, 0.42, 0.009)
          break
        }
        case 'tree': {
          // A small spruce with straw stars, candles and red apples.
          f.pole(p.bark, 0, tall * 0.4, 0, 0.026, tall * 0.8, 0, 0, 0.012, 9)
          for (const a of [0.4, 2.5, 4.6]) f.stick(beam, [0, 0.05, 0], [0.26 * Math.cos(a), 0.012, 0.26 * Math.sin(a)], 0.02, 0.018, 7)
          fir ??= new SurfaceMaterial({ map: spray(), vertexColors: true, roughness: 0.78, side: DoubleSide, alphaTest: 0.3 })
          const layers = 17
          for (let i = 0; i < layers; i++) {
            const t = i / (layers - 1),
              y = 0.34 + t * (tall - 0.42),
              r = w * 0.78 * (1 - t) ** 0.8 + 0.07
            const n = Math.round(5 + 7 * (1 - t))
            for (let j = 0; j < n; j++) {
              const a = (j / n) * tau + i * 2.4 + 0.35 * rnd(),
                l = r * (0.8 + 0.32 * rnd()),
                high = y + 0.05 * (rnd() - 0.5)
              f.add(bough(a, high, l, 0.13 + 0.62 * l, 0.8 + 0.4 * rnd()), fir, 0, 0, 0)
              if (rnd() > 0.42) continue
              const k = 0.84,
                x = k * l * Math.cos(a),
                z = k * l * Math.sin(a),
                on = high + sag(l, k)
              if (rnd() < 0.5) candle(f, x, on, z, 0.05)
              else {
                f.oval([tints[0], p.brass, porcelain][Math.floor(rnd() * 2.99)], x, on - 0.055, z, 0.026, 0.027, 0.026, 14)
                f.stick(p.brass, [x, on - 0.03, z], [x, on, z], 0.0015, 0.0015, 4)
              }
            }
          }
          f.add(bough(0, tall - 0.13, 0.1, 0.1, 1), fir, 0, 0, 0)
          star(f, 0, tall + 0.02, 0)
          for (let i = 0; i < 4; i++) {
            const a = i * 1.5 + 0.5,
              s = 0.14 + 0.1 * rnd()
            const mat = tints[(i * 3 + seed) % tints.length]
            const [x, z] = [0.3 * Math.cos(a), 0.3 * Math.sin(a)]
            f.board(mat, x, s * 0.4, z, s * 1.3, s * 0.8, s, 0.004, a)
            f.board(paper, x, s * 0.4, z, s * 0.16, s * 0.82, s * 1.02, 0.002, a)
          }
          break
        }
        case 'runner':
        case 'rug':
        case 'mat': {
          const g = new PlaneGeometry(w, d, Math.ceil(w * 3), Math.ceil(d * 6))
          const q = g.attributes.position,
            uv = g.attributes.uv
          for (let i = 0; i < q.count; i++) {
            uv.setXY(i, q.getX(i) / 0.8, q.getY(i) / 1.6)
            q.setZ(i, 0.006 + 0.004 * Math.sin(q.getY(i) * 5.3 + q.getX(i) * 2))
          }
          f.add(g, kind === 'mat' ? p.linenDark : rug, 0, 0.004, 0, -half)
          if (kind !== 'mat')
            for (const s of [-1, 1])
              for (let i = 0; i < w / 0.035; i++) f.stick(cream, [-w / 2 + 0.016 + i * 0.035, 0.009, (s * d) / 2], [-w / 2 + 0.016 + i * 0.035 + 0.01 * (rnd() - 0.5), 0.006, s * (d / 2 + 0.05)], 0.0035, 0.002, 4)
          break
        }
        case 'clock': {
          dial ??= new SurfaceMaterial({
            roughness: 0.5,
            map: painted(256, 256, (c) => {
              c.fillStyle = '#f5edd9'
              c.fillRect(0, 0, 256, 256)
              c.fillStyle = c.strokeStyle = '#2a1b12'
              for (let i = 0; i < 12; i++) {
                const a = (i / 12) * tau
                c.save()
                c.translate(128 + 104 * Math.sin(a), 128 - 104 * Math.cos(a))
                c.rotate(a)
                c.fillRect(i % 3 ? -2 : -4, -9, i % 3 ? 4 : 8, 20)
                c.restore()
              }
              c.lineWidth = 9
              c.beginPath()
              c.moveTo(128, 128)
              c.lineTo(96, 78)
              c.moveTo(128, 128)
              c.lineTo(136, 38)
              c.stroke()
            }),
          })
          f.board(beam, 0, 0, 0.03, 0.32, 0.5, 0.09, 0.012)
          const face = new PlaneGeometry(0.24, 0.24)
          f.add(face, dial, 0, 0.09, 0.077)
          f.add(new TorusGeometry(0.128, 0.011, 8, 30), p.brass, 0, 0.09, 0.076)
          f.board(p.black, 0, -0.14, 0.076, 0.2, 0.15, 0.004, 0.002)
          f.pole(p.brass, 0.03, -0.17, 0.085, 0.032, 0.008, half, 0, 0.032, 18)
          f.stick(p.brass, [0.03, -0.17, 0.083], [0, -0.06, 0.083], 0.003, 0.003, 5)
          break
        }
        case 'picture': {
          views ??= [0, 1].map(
            (k) =>
              new SurfaceMaterial({
                roughness: 0.55,
                map: painted(512, 360, (c) => {
                  const r = sequence(40 + k)
                  const g = c.createLinearGradient(0, 0, 0, 240)
                  g.addColorStop(0, k ? '#5d7f9a' : '#c98b57')
                  g.addColorStop(1, k ? '#dfe6e0' : '#f1d6a4')
                  c.fillStyle = g
                  c.fillRect(0, 0, 512, 360)
                  for (let l = 0; l < 4; l++) {
                    c.fillStyle = ['#8496a0', '#5f7a78', '#3f5a4c', '#26392c'][l]
                    c.beginPath()
                    c.moveTo(0, 360)
                    for (let x = 0; x <= 512; x += 8) c.lineTo(x, 150 + l * 34 - 26 * Math.sin(x * 0.012 + l * 2 + k) - 12 * r())
                    c.lineTo(512, 360)
                    c.fill()
                  }
                  c.fillStyle = k ? '#b9cdd6' : '#e2b981'
                  c.fillRect(0, 292, 512, 68)
                  for (let i = 0; i < 160; i++) {
                    c.fillStyle = `rgba(255,255,255,${0.1 + 0.2 * r()})`
                    c.fillRect(r() * 512, 292 + r() * 68, 20 + 50 * r(), 1.5)
                  }
                }),
              }),
          )
          f.board(beam, 0, 0, 0.012, w, tall, 0.03, 0.006)
          f.add(new PlaneGeometry(w - 0.09, tall - 0.09), views[seed % 2], 0, 0, 0.0285)
          break
        }
        case 'hooks':
          f.board(beam, 0, 0, 0.012, w, 0.1, 0.024, 0.006)
          for (let i = 0; i < 5; i++) {
            const x = -w / 2 + 0.1 + i * 0.2
            f.stick(p.iron, [x, 0, 0.02], [x, 0.015, 0.085], 0.006, 0.006, 6)
            if (i === 2) continue
            const coat = [felt[1], felt[0], p.linenDark, leaf, felt[2]][(i + seed) % 5]
            f.board(coat, x, -0.4, 0.075, 0.2, 0.72, 0.09, 0.045)
            f.board(coat, x, -0.06, 0.08, 0.1, 0.09, 0.07, 0.03)
            for (const s of [-1, 1]) f.board(coat, x + s * 0.105, -0.38, 0.075, 0.062, 0.52, 0.062, 0.03, 0, 0, s * 0.07)
          }
          for (let i = 0; i < 3; i++)
            for (const s of [-1, 1]) {
              f.board(p.bark, -0.3 + i * 0.3 + s * 0.05, -1.555, 0.17, 0.085, 0.09, 0.25, 0.035)
              f.board(p.bark, -0.3 + i * 0.3 + s * 0.05, -1.47, 0.1, 0.09, 0.22, 0.11, 0.035)
            }
          break
        case 'lamp':
          lampshade(f, w / 2)
          break
        case 'dog': {
          // An old Lapphund asleep on the rug.
          const fur = p.linenDark
          f.oval(fur, 0, 0.13, -0.08, 0.17, 0.135, 0.27, 20)
          f.oval(fur, 0.02, 0.15, 0.12, 0.13, 0.13, 0.16, 18)
          f.oval(cream, 0.05, 0.1, 0.22, 0.09, 0.08, 0.1, 16)
          f.oval(fur, 0.07, 0.115, 0.34, 0.078, 0.07, 0.085, 18)
          f.oval(cream, 0.085, 0.085, 0.42, 0.037, 0.033, 0.062, 14)
          f.oval(p.black, 0.09, 0.098, 0.482, 0.014, 0.012, 0.01, 10)
          for (const s of [-1, 1]) {
            f.oval(fur, 0.07 + s * 0.065, 0.175, 0.315, 0.026, 0.034, 0.015, 10)
            f.oval(p.black, 0.085 + s * 0.033, 0.13, 0.402, 0.009, 0.003, 0.004, 8)
            f.oval(cream, 0.05 + s * 0.08, 0.035, 0.36, 0.03, 0.028, 0.1, 12)
          }
          for (let i = 0; i < 8; i++) f.oval(fur, -0.16 + 0.05 * Math.sin(i * 0.5), 0.06, -0.28 + i * 0.035, 0.05, 0.05, 0.05, 10)
          break
        }
        case 'till':
        case 'bar': {
          const front = style === 'cafe' ? p.pine : style === 'post' ? satinBlue : satin
          f.board(front, 0, tall / 2 - 0.03, 0, w - 0.06, tall - 0.06, d - 0.1, 0.01)
          for (let i = 0; i < Math.round(w / 0.42); i++) f.board(front, -w / 2 + 0.24 + i * 0.42, tall / 2, d / 2 - 0.04, 0.36, tall - 0.26, 0.022, 0.008)
          f.board(p.ash, 0, tall - 0.02, 0, w, 0.045, d, 0.012)
          if (style === 'cafe') {
            // Glass case with buns, the coffee machine and cups.
            for (const y of [0.06, 0.2]) {
              f.board(p.ash, 0.95, tall + y - 0.035, 0, 0.98, 0.014, 0.4, 0.004)
              for (let i = 0; i < 7; i++) {
                const x = 0.54 + i * 0.136
                if (y < 0.1) {
                  f.oval(dough, x, tall + y + 0.005, 0.03, 0.055, 0.033, 0.048, 14)
                  f.oval(p.bark, x, tall + y + 0.03, 0.03, 0.026, 0.01, 0.022, 10)
                } else tart(f, x, tall + y - 0.026, 0.02)
              }
            }
            for (const x of [0.45, 1.45]) for (const z of [-0.2, 0.2]) f.pole(p.brass, x, tall + 0.16, z, 0.008, 0.32)
            f.board(p.brass, 0.95, tall + 0.32, 0, 1.02, 0.012, 0.43, 0.004)
            f.board(p.nickel, -1.05, tall + 0.2, -0.05, 0.56, 0.36, 0.38, 0.03)
            f.board(p.black, -1.05, tall + 0.14, 0.142, 0.46, 0.16, 0.01, 0.004)
            f.board(wine, -1.05, tall + 0.33, 0.142, 0.52, 0.07, 0.012, 0.005)
            for (const x of [-1.16, -0.94]) {
              f.pole(p.nickel, x, tall + 0.2, 0.17, 0.03, 0.035, 0, 0, 0.03, 16)
              f.stick(p.black, [x, tall + 0.19, 0.19], [x, tall + 0.175, 0.31], 0.011, 0.013, 8)
              cup(f, x, tall + 0.045, 0.17)
            }
            for (let i = 0; i < 6; i++) cup(f, -1.25 + (i % 3) * 0.13, tall + 0.38, -0.1 + 0.12 * Math.floor(i / 3))
            f.pole(glass, 0.12, tall + 0.09, 0.12, 0.055, 0.18, 0, 0, 0.055, 20)
            arch(f, -0.35, tall, 0.12)
          } else {
            f.board(p.graphite, w * 0.28, tall + 0.09, -0.05, 0.4, 0.17, 0.34, 0.02)
            f.board(paper, w * 0.28, tall + 0.23, -0.15, 0.34, 0.13, 0.03, 0.01, 0, -0.35)
            f.board(p.nickel, -w * 0.05, tall + 0.03, 0, 0.34, 0.05, 0.28, 0.012)
            f.board(p.brass, -w * 0.05, tall + 0.085, 0, 0.3, 0.012, 0.24, 0.005)
            for (let i = 0; i < 5; i++) f.board(paper, -w * 0.3 + 0.012 * i, tall + 0.012 + 0.006 * i, 0.06, 0.24, 0.005, 0.17, 0.002, 0.2 * (i - 2))
            f.turn(p.brass, -w * 0.18, tall, 0.18, [[0.045, 0], [0.045, 0.01], [0.035, 0.035], [0.012, 0.05], [0, 0.056]], 18)
            arch(f, -w * 0.42, tall, 0.05)
          }
          break
        }
        case 'backbar':
        case 'shelf':
        case 'pigeonholes': {
          const m = kind === 'shelf' ? cream : p.ash
          f.board(m, 0, tall / 2, -d / 2 + 0.012, w, tall, 0.022, 0.004)
          const n = kind === 'pigeonholes' ? 9 : 5
          for (let i = 0; i <= n; i++) f.board(m, 0, 0.06 + ((tall - 0.08) * i) / n, 0, w, 0.028, d, 0.005)
          const cols = kind === 'pigeonholes' ? 12 : 2
          for (let i = 0; i <= cols; i++) f.board(m, -w / 2 + 0.013 + ((w - 0.026) * i) / cols, tall / 2, 0, 0.024, tall, d, 0.004)
          for (let i = 0; i < n; i++) {
            const y = 0.076 + ((tall - 0.08) * i) / n,
              high = (tall - 0.08) / n - 0.06
            for (let j = 0; j < cols; j++) {
              const x0 = -w / 2 + 0.04 + ((w - 0.026) * j) / cols,
                x1 = x0 + (w - 0.026) / cols - 0.05
              if (kind === 'pigeonholes') {
                const k = Math.floor(rnd() * 6)
                for (let q = 0; q < k; q++) f.board(q % 3 ? paper : tints[q % 8], (x0 + x1) / 2, y + 0.006 + q * 0.012, 0.02, x1 - x0 - 0.02, 0.008, 0.26, 0.002, 0.05 * (rnd() - 0.5))
              } else if (kind === 'backbar' && i > 2) for (let x = x0 + 0.05; x < x1; x += 0.115) cup(f, x, y, 0.04, i % 2 ? porcelain : teal)
              else if (kind === 'backbar' && i === 0) books(f, x0, x1, y, 0.03)
              else goods(f, x0, x1, y, 0.02, high)
            }
          }
          break
        }
        case 'island': {
          f.board(cream, 0, tall / 2, 0, w, tall, 0.03, 0.004)
          for (const s of [-1, 1]) f.board(cream, (s * w) / 2, tall / 2, 0, 0.03, tall, d, 0.006)
          for (let i = 0; i < 4; i++) {
            const y = 0.12 + i * 0.35
            f.board(cream, 0, y, 0, w, 0.028, d, 0.005)
            for (const z of [-1, 1]) {
              f.board(wine, 0, y, (z * d) / 2, w, 0.05, 0.012, 0.003)
              goods(f, -w / 2 + 0.04, w / 2 - 0.04, y + 0.014, z > 0 ? 0.17 : -0.17, 0.27)
            }
          }
          break
        }
        case 'fridge':
          f.board(p.enamel, 0, tall / 2, 0, w, tall, d, 0.025)
          for (const s of [-1, 1]) {
            f.board(p.black, (s * w) / 4, 1.05, d / 2 - 0.004, w / 2 - 0.09, 1.5, 0.012, 0.004)
            f.board(p.nickel, s * 0.05, 1.05, d / 2 + 0.025, 0.02, 0.5, 0.03, 0.008)
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 5; j++) f.board(j % 2 ? cream : tints[(i * 3 + j) % 8], (s * w) / 4 - 0.22 + j * 0.105, 0.42 + i * 0.36, d / 2 + 0.004, 0.075, 0.19, 0.006, 0.003)
          }
          break
        case 'sweets':
          for (const x of [-1, 1]) for (const z of [-1, 1]) f.shaft(p.ash, x * (w / 2 - 0.1), 0.34, z * (d / 2 - 0.09), 0.026, 0.68, 0, 0, 0.03, 10)
          f.board(p.ash, 0, tall - 0.018, 0, w, 0.036, d, 0.01)
          f.board(wine, 0, tall + 0.002, 0, w * 0.94, 0.004, d * 0.9, 0.002)
          for (let q = 0; q < 3; q++) {
            plate(f, -0.45 + q * 0.45, tall + 0.004, 0.02, 0.19)
            for (let i = 0; i < 9; i++) {
              const a = i * 0.9,
                r = i ? 0.115 : 0
              tart(f, -0.45 + q * 0.45 + r * Math.cos(a), tall + 0.014 + (i > 6 ? 0.022 : 0), 0.02 + r * Math.sin(a))
            }
          }
          arch(f, 0, tall, -d / 2 + 0.1)
          break
        case 'baskets':
          for (let i = 0; i < 5; i++) f.board(p.pine, 0, 0.09 + i * 0.075, 0, w - 0.012 * (i % 2), 0.06, d, 0.018)
          f.add(new TorusGeometry(0.2, 0.01, 7, 20, Math.PI), p.pine, 0, 0.42, 0)
          break
        case 'parcels':
          for (let i = 0; i < 8; i++) {
            const s = 0.24 + 0.2 * rnd(),
              level = i < 4 ? 0 : i < 7 ? 1 : 2
            const x = (w / 2 - s / 2) * ((i % 2) * 2 - 1) * (level === 2 ? 0 : 0.9),
              z = (d / 2 - s / 2) * (Math.floor(i / 2) % 2 ? 1 : -1) * (level ? 0.6 : 0.95)
            const y = level * 0.33 + s * 0.38
            const yaw = 0.2 * (rnd() - 0.5)
            f.board(i % 3 ? p.pine : paper, x, y, z, s, s * 0.76, s * 0.9, 0.006, yaw)
            f.board(wine, x, y, z, 0.018, s * 0.77, s * 0.906, 0.002, yaw)
            f.board(wine, x, y, z, s * 1.006, s * 0.77, 0.018, 0.002, yaw)
          }
          break
        case 'desk':
          for (const s of [-1, 1]) f.board(p.ash, s * (w / 2 - 0.03), tall / 2, 0, 0.04, tall, d - 0.06, 0.006)
          f.board(p.ash, 0, tall - 0.03, 0, w, 0.035, d, 0.01, 0, 0.09)
          for (let i = 0; i < 4; i++) f.board(i === 1 ? tints[2] : paper, -0.4 + i * 0.25, tall - 0.004, 0.06, 0.15, 0.003, 0.105, 0.001, 0.2 * (i - 1), 0.09)
          f.stick(p.black, [0.3, tall + 0.002, 0.1], [0.43, tall + 0.015, 0], 0.004, 0.003, 6)
          candle(f, 0.52, tall + 0.01, -0.14, 0.13)
          break
        case 'round':
          f.pole(p.iron, 0, 0.36, 0, 0.026, 0.7, 0, 0, 0.022, 14)
          f.turn(p.iron, 0, 0, 0, [[0.21, 0], [0.21, 0.015], [0.06, 0.035], [0.028, 0.06]], 26)
          f.pole(p.ash, 0, tall - 0.014, 0, w / 2, 0.028, 0, 0, w / 2 - 0.004, 40)
          candle(f, 0.02, tall, -0.02, 0.09)
          f.turn(glass, 0.02, tall, -0.02, [[0.034, 0], [0.036, 0.05], [0.034, 0.05], [0.03, 0.004]], 18)
          for (const s of [-1, 1]) {
            if (Math.abs(u + 3.5) > 0.2 && s < 0) continue
            cup(f, s * 0.21, tall, 0.1 * s)
            plate(f, s * 0.2, tall, -0.13 * s, 0.085)
            f.oval(dough, s * 0.2, tall + 0.03, -0.13 * s, 0.045, 0.026, 0.04, 14)
          }
          break
        case 'chair':
          chair(f, style === 'cafe' ? beam : p.ash)
          break
        case 'garland':
          // Small bulbs run along the walls below the ceiling.
          for (let i = 0; i < 64; i++) {
            const t = i / 64,
              per = 2 * (w + d),
              s = t * per
            const [x, z] = s < w ? [s - w / 2, -d / 2] : s < w + d ? [w / 2, s - w - d / 2] : s < 2 * w + d ? [w / 2 - (s - w - d), d / 2] : [-w / 2, d / 2 - (s - 2 * w - d)]
            const sag = 0.07 * Math.abs(Math.sin(t * Math.PI * 16))
            f.oval(p.filament, x * 0.985, -sag, z * 0.98, 0.012, 0.018, 0.012, 7)
          }
          break
        case 'altar':
          f.board(cream, 0, 0.47, 0, w - 0.12, 0.94, d - 0.1, 0.01)
          f.board(p.ash, 0, tall - 0.02, 0, w, 0.045, d, 0.01)
          f.board(p.linen, 0, tall + 0.004, 0, w * 0.86, 0.006, d + 0.02, 0.002)
          f.board(p.linen, 0, tall - 0.11, d / 2 + 0.012, w * 0.86, 0.24, 0.006, 0.002)
          f.board(p.brass, 0, tall + 0.24, -0.1, 0.035, 0.46, 0.025, 0.005)
          f.board(p.brass, 0, tall + 0.34, -0.1, 0.24, 0.035, 0.025, 0.005)
          for (const s of [-1, 1])
            for (const k of [0.45, 0.78]) {
              f.turn(p.brass, s * k, tall, -0.06, [[0.06, 0], [0.06, 0.012], [0.015, 0.035], [0.012, 0.16], [0.028, 0.18], [0, 0.18]], 20)
              candle(f, s * k, tall + 0.18, -0.06, 0.24)
            }
          f.board(paper, 0.02, tall + 0.03, 0.18, 0.36, 0.035, 0.25, 0.006, 0.1, 0.12)
          break
        case 'altarpiece': {
          altarpiece ??= new SurfaceMaterial({
            roughness: 0.5,
            map: painted(512, 768, (c) => {
              // Winter night over the lake, a star and a lit path.
              const g = c.createLinearGradient(0, 0, 0, 768)
              g.addColorStop(0, '#0e1c33')
              g.addColorStop(0.55, '#33587a')
              g.addColorStop(0.72, '#c89a62')
              c.fillStyle = g
              c.fillRect(0, 0, 512, 768)
              const r = sequence(91)
              for (let i = 0; i < 90; i++) {
                c.fillStyle = `rgba(255,246,214,${0.2 + 0.7 * r()})`
                c.fillRect(r() * 512, r() * 380, 2, 2)
              }
              const s = c.createRadialGradient(256, 170, 2, 256, 170, 190)
              s.addColorStop(0, '#fffbe6')
              s.addColorStop(0.08, '#ffeeb0d0')
              s.addColorStop(1, '#ffe08000')
              c.fillStyle = s
              c.fillRect(0, 0, 512, 400)
              c.fillStyle = '#fff6d2'
              c.fillRect(254, 60, 4, 330)
              c.fillRect(166, 168, 180, 4)
              for (let l = 0; l < 3; l++) {
                c.fillStyle = ['#2b4552', '#1d3038', '#101c20'][l]
                for (let x = -20; x < 530; x += 17 - l * 3) {
                  const y = 520 + l * 34 + 12 * Math.sin(x * 0.02 + l),
                    t = 50 + 60 * r() + l * 22
                  if (l && Math.abs(x - 256) < 70 + l * 45) continue
                  c.beginPath()
                  c.moveTo(x - 13 - l * 4, y + 30)
                  c.lineTo(x, y - t)
                  c.lineTo(x + 13 + l * 4, y + 30)
                  c.fill()
                }
              }
              const snow = c.createLinearGradient(0, 540, 0, 768)
              snow.addColorStop(0, '#e9d3ac')
              snow.addColorStop(1, '#7f9bb3')
              c.fillStyle = snow
              c.beginPath()
              c.moveTo(0, 600)
              c.quadraticCurveTo(256, 540, 512, 604)
              c.lineTo(512, 768)
              c.lineTo(0, 768)
              c.fill()
            }),
          })
          f.board(p.ash, 0, 0.75, 0, w + 0.3, 1.5, 0.16, 0.012)
          for (const s of [-1, 1]) f.shaft(cream, s * (w / 2 - 0.05), 2.45, 0.05, 0.075, 1.95, 0, 0, 0.066, 22)
          f.board(cream, 0, 1.5, 0.03, w + 0.3, 0.12, 0.26, 0.02)
          f.board(cream, 0, 3.45, 0.03, w + 0.3, 0.14, 0.26, 0.02)
          for (const s of [-1, 1]) f.board(cream, s * 0.56, 3.72, 0.02, 1.3, 0.1, 0.2, 0.02, 0, 0, -s * 0.4)
          f.add(new PlaneGeometry(1.35, 1.8), altarpiece, 0, 2.47, 0.03)
          for (const s of [-1, 1]) f.board(p.brass, s * 0.7, 2.47, 0.04, 0.05, 1.86, 0.03, 0.01)
          break
        }
        case 'pulpit':
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * tau
            f.board(cream, 0.45 * Math.sin(a), 1.25, 0.45 * Math.cos(a), 0.375, 0.9, 0.05, 0.008, a)
            f.board(p.ash, 0.47 * Math.sin(a), 1.71, 0.47 * Math.cos(a), 0.41, 0.045, 0.1, 0.01, a)
            f.board(pew, 0.478 * Math.sin(a), 1.25, 0.478 * Math.cos(a), 0.25, 0.6, 0.012, 0.004, a)
          }
          f.shaft(cream, 0, 0.42, 0, 0.13, 0.84, 0, 0, 0.3, 20)
          f.board(wine, 0, 1.62, 0.52, 0.36, 0.26, 0.012, 0.004)
          break
        case 'candles':
          f.board(p.iron, 0, tall - 0.02, 0, w, 0.03, d, 0.008)
          for (const x of [-1, 1]) for (const z of [-1, 1]) f.pole(p.iron, x * (w / 2 - 0.05), tall / 2, z * (d / 2 - 0.05), 0.014, tall)
          for (let i = 0; i < 24; i++) candle(f, -0.38 + (i % 8) * 0.108, tall, -0.14 + 0.14 * Math.floor(i / 8), 0.05 + 0.08 * rnd(), rnd() < 0.72)
          break
        case 'organ':
          f.board(p.ash, 0, 0.62, 0, w, 1.24, d, 0.012)
          f.board(p.black, 0, 0.8, d / 2 + 0.06, w - 0.2, 0.03, 0.2, 0.006)
          f.board(porcelain, 0, 0.82, d / 2 + 0.08, w - 0.24, 0.014, 0.14, 0.003)
          // Four octaves: gaps between the white keys, sharps in twos and threes.
          for (let i = 0; i < 28; i++) {
            const x = -(w - 0.24) / 2 + ((i + 1) * (w - 0.24)) / 28
            if (i < 27) f.board(p.black, x, 0.8275, d / 2 + 0.08, 0.0016, 0.001, 0.138, 0.0003)
            if (![2, 6].includes(i % 7)) f.board(p.black, x, 0.833, d / 2 + 0.048, 0.013, 0.014, 0.076, 0.002)
          }
          for (let i = 0; i < 11; i++) {
            const t = 0.75 + 0.42 * Math.abs(Math.sin((i / 10) * Math.PI - half))
            f.pole(p.nickel, -w / 2 + 0.1 + i * 0.09, 1.24 + t / 2, 0.12, 0.034, t, 0, 0, 0.034, 14)
          }
          f.board(p.ash, 0, 0.45, d / 2 + 0.5, 0.8, 0.04, 0.3, 0.01)
          for (const s of [-1, 1]) f.board(p.ash, s * 0.33, 0.22, d / 2 + 0.5, 0.04, 0.44, 0.26, 0.006)
          break
        case 'pew':
          f.board(pew, 0, 0.44, 0.02, w, 0.04, 0.4, 0.012)
          f.board(pew, 0, 0.7, -0.2, w, 0.5, 0.032, 0.008, 0, -0.1)
          f.board(p.ash, 0, 0.96, -0.23, w + 0.02, 0.045, 0.075, 0.014)
          f.board(pew, 0, 0.75, -0.33, w - 0.1, 0.022, 0.16, 0.006, 0, 0.12)
          for (const s of [-1, 1]) {
            f.board(pew, s * (w / 2 - 0.02), 0.46, -0.02, 0.045, 0.92, 0.46, 0.014)
          }
          for (let i = 0; i < 3; i++) if (rnd() < 0.7) f.board(wine, -1 + i + 0.3 * rnd(), 0.79, -0.32, 0.12, 0.035, 0.16, 0.006, 0.3 * rnd())
          break
        case 'chandelier':
          f.pole(p.brass, 0, 1.25, 0, 0.012, 2.2)
          f.oval(p.brass, 0, 0, 0, 0.085, 0.1, 0.085, 20)
          f.oval(p.brass, 0, 0.19, 0, 0.045, 0.06, 0.045, 14)
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * tau,
              at = (r: number, y: number): V3 => [r * Math.cos(a), y, r * Math.sin(a)]
            f.stick(p.brass, at(0.05, 0), at(0.28, -0.09), 0.009, 0.009, 7)
            f.stick(p.brass, at(0.28, -0.09), at(0.46, 0.02), 0.009, 0.008, 7)
            f.pole(p.brass, 0.46 * Math.cos(a), 0.03, 0.46 * Math.sin(a), 0.03, 0.015, 0, 0, 0.036, 14)
            candle(f, 0.46 * Math.cos(a), 0.035, 0.46 * Math.sin(a), 0.13)
          }
          break
        case 'lauteet':
          // Two steps of aspen, with a back rest and a ladle on the bench.
          for (let i = 0; i < 5; i++) f.board(p.aspen, 0, tall - 0.02, -d / 2 + 0.08 + i * 0.13, w - 0.02, 0.034, 0.118, 0.01)
          for (let i = 0; i < 4; i++) f.board(p.aspen, 0, 0.42, 0.13 + i * 0.13, w - 0.02, 0.034, 0.118, 0.01)
          for (const s of [-1, 0, 1]) {
            f.board(p.aspen, s * (w / 2 - 0.08), 0.42, -0.02, 0.05, 0.82, 0.05, 0.005)
            f.board(p.aspen, s * (w / 2 - 0.08), 0.2, 0.52, 0.05, 0.4, 0.05, 0.005)
          }
          for (let i = 0; i < 3; i++) f.board(p.aspen, 0, 1.12 + i * 0.13, -d / 2 + 0.03, w - 0.02, 0.09, 0.022, 0.008)
          f.board(p.linen, 0.5, tall + 0.008, -0.3, 0.45, 0.012, 0.5, 0.005, 0.1)
          break
        case 'kiuas':
          f.pole(p.iron, 0, 0.38, 0, 0.27, 0.66, 0, 0, 0.29, 26)
          f.board(p.black, -0.1, 0.32, 0.262, 0.24, 0.26, 0.03, 0.01)
          for (let i = 0; i < 5; i++) f.oval(p.glow, -0.17 + i * 0.035, 0.25 + 0.02 * (i % 2), 0.28, 0.014, 0.02, 0.006, 7)
          for (let i = 0; i < 46; i++) {
            const a = i * 2.4,
              r = 0.25 * Math.sqrt((i % 23) / 23)
            f.oval(p.rock, r * Math.cos(a), 0.74 + 0.07 * Math.floor(i / 23) + 0.03 * rnd(), r * Math.sin(a), 0.05 + 0.02 * rnd(), 0.04, 0.05, 7)
          }
          f.pole(p.iron, 0, 1.45, -0.12, 0.065, 1.1, 0, 0, 0.065, 16)
          break
        case 'bucket':
          f.pole(p.ash, 0, 0.14, 0, 0.13, 0.28, 0, 0, 0.15, 22)
          for (const y of [0.07, 0.2]) f.pole(p.brass, 0, y, 0, 0.142, 0.022, 0, 0, 0.144, 24)
          f.stick(p.ash, [0.05, 0.25, 0], [0.34, 0.44, 0], 0.009, 0.011, 8)
          break
      }
    }
  }
  return build
}
