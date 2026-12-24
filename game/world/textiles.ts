import {
  CatmullRomCurve3,
  DoubleSide,
  Group,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
  SurfaceMaterial,
} from '../engine/index.ts'
import { Batch, half, painted, sequence, type Mat, type Palette } from './kit.ts'

// Sweep a strip of woven cloth along its actual fold. The weft follows the
// length of the fabric, including the return, instead of mapping each face.
type Fold = (u: number, v: number) => [number, number, number]
function weave(
  b: Batch,
  m: Mat,
  fold: Fold,
  length: number,
  width: number,
  n = 64,
  rows = 28,
  start = 0,
  end = 1,
  lift = 0,
) {
  const g = new PlaneGeometry(1, 1, n, rows)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = start + (end - start) * uv.getX(i),
      v = uv.getY(i) - 0.5
    const [x, y, z] = fold(u, v)
    position.setXYZ(i, x, y + lift, z)
    uv.setXY(i, (u * length) / 0.35, (v * width) / 0.35)
  }
  g.computeVertexNormals()
  m.side = DoubleSide
  b.add(g, m, 0, 0, 0)
}
export function folded(p: Palette, parent: Group, x: number, y: number, z: number, layer: number) {
  const b = new Batch(),
    w = 0.385 + 0.006 * layer
  const fold: Fold = (u, v) => {
    const theta = 4.4 * Math.PI * u - 0.38
    const r = 0.005 + u * 0.037
    const a = Math.cos(theta),
      s = Math.sin(theta)
    const warp =
      0.005 * Math.cos(v * 8.1 + layer) +
      0.00254 * Math.sin(39 * v + layer * 1.7) +
      0.0018 * Math.cos(v * 19 + theta)
    // A flattened rolled profile with two rounded folds and a recessed cut end.
    const xx = (r + 0.0014 * Math.sin(22 * v)) * a + Math.tanh(a * 6) * (0.185 + 0.025 * u) + warp
    const yy =
      r * s * (1 - 0.11 * Math.cos(v * 5.8)) + 0.003 * Math.cos(v * 13 + theta) + 0.0015 * Math.sin(26 * v)
    return [xx, yy, w * v + 0.0028 * Math.sin(xx * 38 + theta) + 0.004 * Math.cos(xx * 23 + layer)]
  }
  const fabric = layer === 0 ? p.moss : p.linen
  for (let j = 0; j < 4; j++) weave(b, fabric, fold, 2.3, w, 210, 22, 0, 1, j * 0.0025)
  const roll = b.finish(parent)
  roll.position.set(x, y + 0.036, z)
  roll.rotation.y = 0.03 * layer - 0.086
}

export function drape(
  _p: Palette,
  b: Batch,
  x: number,
  y: number,
  z: number,
  width: number,
  span: number,
  length: number,
  fabric: Mat,
  band: Mat,
  depth = 0.046,
) {
  const fold: Fold = (u, v) => {
    const fall = length * u - span
    const q = Math.max(0, fall) / Math.max(0.001, length - span)
    const a = Math.min(half, Math.max(0, fall / depth))
    const waves = 0.6 * Math.sin(24 * v + 1.5 * q) + 0.4 * Math.sin(37 * v - 0.3 + q) + 0.3 * Math.cos(53 * v)
    // Folds hang outwards. Inwards the cloth rests against the bed frame.
    const crease = Math.max(-0.25, waves) * (0.004 + q * 0.028) + Math.sin(12 * v + 5 * u) * 0.005
    return [
      x + Math.max(0, -fall) - (depth + crease) * Math.sin(a) - q * 0.023,
      y +
        (depth + crease) * Math.cos(a) -
        depth -
        Math.max(0, fall - depth * half) +
        q * (0.025 * Math.sin(v * 7) + 0.013 * waves),
      z + width * v + 0.008 * Math.sin(9 * u + v * 11) + q * q * v * 0.036,
    ]
  }
  const seams = [0, 0.855, 0.87, 0.883, 0.909, 0.921, 0.936, 0.983, 0.99, 1]
  for (let j = 0; j < seams.length - 1; j++) {
    const start = seams[j],
      end = seams[j + 1]
    weave(b, j % 2 ? band : fabric, fold, length, width, Math.ceil((end - start) * 120), 56, start, end)
  }
  for (const v of [-0.5, 0.5]) {
    const curve = new CatmullRomCurve3(Array.from({ length: 63 }, (_, i) => new Vector3(...fold(i / 62, v))))
    b.add(new TubeGeometry(curve, 86, 0.005, 5, false), fabric, 0, 0, 0)
  }
  for (let j = 0; j < 83; j++) {
    const [x0, y0, z0] = fold(1, j / 82 - 0.5)
    b.stick(
      fabric,
      [x0, y0, z0],
      [x0 + 0.005 * Math.sin(j * 2), y0 - 0.022 - 0.015 * Math.cos(j * 14), z0 + 0.004 * Math.sin(j * 31)],
      0.002,
      0.0016,
      4,
    )
  }
}
export function cushion(
  b: Batch,
  p: Palette,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
) {
  // Pillow panels share a piping seam and pucker towards the corners.
  for (const sign of [-1, 1]) {
    const fold: Fold = (u, v) => {
      const a = u * 2 - 1,
        c = v * 2
      const pressure = Math.max(0, (1 - a * a) * (1 - c * c))
      const edge = Math.pow(pressure, 0.38)
      const lines = Math.sin(u * 64 + v * 5) + Math.cos(v * 46 + u * 6)
      const wrinkle = 0.017 * lines * Math.sin(edge * Math.PI) * Math.exp(-edge * 2.5)
      return [
        x + a * width * 0.5 * (1 - 0.077 * (1 - c * c)),
        y + sign * height * edge + wrinkle + 0.016 * Math.cos(v * 7) * a,
        z + c * depth * 0.5 * (1 - 0.065 * (1 - a * a)),
      ]
    }
    weave(b, p.linen, fold, width, depth, 38, 46)
  }
}
export function curtain(b: Batch, p: Palette, x: number, y: number, height: number, z: number, sign: number) {
  const mat = p.linenDark
  const panel: Fold = (u, v) => {
    const w = 0.205 + 0.144 * Math.pow(v + 0.48, 2) + 0.045 * Math.sin(v * 6)
    const wavy = Math.cos(u * 8.5 * Math.PI + v * 0.77)
    return [
      x - sign * w * u,
      y + height * v + 0.007 * Math.sin(u * 25),
      z - 0.05 * wavy - 0.033 * Math.sin(v * 3.2),
    ]
  }
  weave(b, mat, panel, 0.49, height, 64, 26)
}

// A double-knit throw draped over the chair rail. Work the star pattern
// on a regular stitch grid so the hem turns over the folds with the cloth.
export function wool(b: Batch, p: Palette) {
  const rnd = sequence(2014)
  const stitches = painted(512, 1024, (c) => {
    for (let i = 0; i < 128; i++) {
      for (let j = 0; j < 256; j++) {
        const x = Math.abs((i % 32) - 15.5),
          y = Math.abs((j % 64) - 31.5)
        const a = Math.abs(x - y)
        const point = Math.min(x, y) < 4 && Math.max(x, y) < 14 && Math.max(x, y) + Math.min(x, y) * 1.6 < 14
        const star = point || (a < 3.4 && x + y < 21)
        const border =
          y > 28 || Math.abs(y - 24) < 1 || (y > 16 && Math.abs((i % 8) - 3.5) + Math.abs(y - 20) < 2)
        const edge = i < 3 || i > 124
        const cream = star || border || edge
        c.fillStyle = cream ? '#d8c7a8' : y > 23 ? '#364647' : '#8c3022'
        c.fillRect(i * 4, j * 4, 4, 4)
        c.fillStyle = rnd() < 0.5 ? '#230c0c38' : '#fff6c335'
        c.fillRect(i * 4 + 1, j * 4 + 1, 2, 3)
      }
    }
  })
  stitches.anisotropy = 8
  const yarn = new SurfaceMaterial({
    map: stitches,
    bumpMap: p.linen.map,
    bumpScale: 0.002,
    roughness: 0.91,
    side: DoubleSide,
  })
  const shape = (u: number, v: number) => {
    const length = u * 1.112 - 0.408
    const angle = Math.max(0, Math.min(Math.PI, length / 0.057))
    const drop = Math.max(0, -length, length - 0.057 * Math.PI)
    const wave = Math.sin(v * 26 + u * 3) + 0.51 * Math.sin(v * 38 - u * 2)
    return new Vector3(
      -2.335 - 0.059 * Math.cos(angle) + drop * 0.128 + 0.009 * wave,
      1.385 + 0.053 * Math.sin(angle) - drop * (1 + 0.093 * v) + 0.006 * wave,
      1.205 + v * (0.435 + drop * 0.108) + u * 0.042,
    )
  }
  const g = new PlaneGeometry(1, 1, 38, 27)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const pt = shape(u, v - 0.5)
    position.setXYZ(i, pt.x, pt.y, pt.z)
    uv.setXY(i, v, u)
  }
  g.computeVertexNormals()
  b.add(g, yarn, 0, 0, 0)
  for (const u of [0, 1])
    for (let i = 0; i < 42; i++) {
      const pt = shape(u, i / 41 - 0.5)
      b.stick(
        p.linen,
        pt.toArray(),
        [pt.x + 0.003, pt.y - 0.025 - 0.013 * rnd(), pt.z + 0.009 * (rnd() - 0.5)],
        0.0028,
        0.0018,
        3,
      )
    }
}
