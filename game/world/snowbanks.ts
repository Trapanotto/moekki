import {
  Color,
  Float32BufferAttribute,
  Geometry,
  Mesh,
  Scene,
  SurfaceMaterial,
  type BufferAttribute,
  smoothstep,
} from '../engine/index.ts'
import { chopX, chopZ, dockX, doors, homes, pitX, pitZ, snow } from '../grounds.ts'
import { sledway } from '../sledway.ts'
import { sequence, tau, type Palette } from './kit.ts'

const crest = (d: number) => Math.max(0, 1 - d * d) ** 2
// From the path by the lake to the steps of the sauna.
export const bathPath = (x: number, z: number) => {
  const t = Math.min(1, Math.max(0, (x + 6) / -6.8))
  return Math.hypot(x + 6 + 6.8 * t, z - 2.3 + 0.75 * t - 0.35 * Math.sin(Math.PI * t))
}
export const lakesidePath = (z: number) => Math.max(dockX, -5.96 - 0.065 * (z - 2.96) ** 2)

const lattice = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function swell(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = (x - i) ** 2 * (3 - 2 * (x - i)),
    v = (z - j) ** 2 * (3 - 2 * (z - j))
  const a = lattice(i, j) + (lattice(i + 1, j) - lattice(i, j)) * u
  const b = lattice(i, j + 1) + (lattice(i + 1, j + 1) - lattice(i, j + 1)) * u
  return a + (b - a) * v
}
// Wind-packed drifts on open ground. Long dunes lie across the prevailing
// north-westerly, with a gentle windward side and a steeper lee. Shorter
// tongues of crust run along it.
export function drifts(x: number, z: number) {
  const along = x * 0.83 + z * 0.56,
    across = z * 0.83 - x * 0.56
  const warp = 2.6 * swell(along * 0.13 + 7, across * 0.11)
  const wave = along * 0.19 + warp * 0.62 + 0.4 * swell(along * 0.31, across * 0.24)
  const phase = wave - Math.floor(wave)
  const dune = phase < 0.74 ? smoothstep(phase, 0, 0.74) : 1 - smoothstep(phase, 0.74, 1)
  const reach = smoothstep(swell(x * 0.062 + 3, z * 0.07 + 11), 0.3, 0.68)
  const tongue = Math.max(0, swell(along * 0.36 + 21, across * 1.13) - 0.42)
  return 0.19 * dune * reach + 0.12 * tongue * (0.35 + 0.65 * reach)
}

// Sculpt the existing heightfield, preserving one continuous surface for
// footprints, accumulation and shadows. All distances are in metres.
export function settledSnow(x: number, z: number, trail: number, fleck: number) {
  const base = snow(x, z)
  if (x < -18.5 || x > 11 || z > 13 || z < -10) {
    const verge = trail + 0.13 * Math.sin(x * 2.12 + z * 2.43)
    const path = 1 - smoothstep(verge, 0.42, 1.22)
    const berm = crest((verge - 1.28) / 0.51)
    // The drag has already settled its own trail.
    const cut = 0.02 + 0.075 * smoothstep(sledway(x, z), 1.9, 3)
    return {
      y:
        base +
        fleck * 0.0015 +
        drifts(x, z) * smoothstep(verge, 0.9, 3.4) * smoothstep(base, 0.05, 0.4) -
        cut * path +
        0.1 * berm,
      path,
      shade: 1 - 0.03 * berm - 0.07 * path,
    }
  }
  const billow =
    0.5 +
    0.26 * Math.sin(4.81 * x + 1.96 * z) +
    0.17 * Math.cos(z * 7.06 - x * 3.81) +
    0.07 * Math.sin(z * 18 + x * 11)
  const wind = 0.5 + 0.5 * Math.sin(1.19 * x + 2.58 * z + 0.6 * Math.cos(z * 1.51))
  const entry = Math.abs(x - lakesidePath(z)) + Math.max(0, -5.22 - z, z - 9.1)
  const d = Math.min(trail, entry)
  const edge = d - (0.78 + 0.146 * wind + 0.178 * billow)
  const path = 1 - smoothstep(edge, -0.89, 0.12)
  const berm = crest((edge + 0.017) / 0.44) * smoothstep(Math.hypot(x + 2.26, z - 4.19), 0.19, 0.69)
  const cover = smoothstep(base, 0.07, 0.24)
  let y =
    base +
    fleck * 0.014 +
    cover *
      ((0.018 * billow + 0.015 * wind - 0.013) * (1 - path) -
        0.051 * path +
        berm * (0.017 + 0.05 * billow + 0.021 * wind))
  let shade = 1 - 0.064 * berm + 0.05 * billow
  for (const key of doors) {
    const h = homes[key],
      dx = Math.abs(x - h.x),
      dz = z - h.z,
      half = h.w * 0.5,
      front = h.d * 0.5 + 1.24
    const wall = Math.max(dx - half, Math.abs(dz - 0.62) - h.d * 0.5 - 0.62)
    if (wall > 1.7) continue
    const stair = Math.max(Math.abs(x - h.x - h.door) - 1.22, Math.abs(dz - front - 0.24) - 0.255)
    const shoulder = smoothstep(stair, -0.04, 0.52)
    const corner = crest((dx - half) / 0.75) * crest((dz - front) / 0.94)
    const depth = 0.15 + 0.08 * wind + 0.101 * billow + 0.055 * corner
    const bank = crest((wall - 0.07 - 0.13 * billow) / (0.57 + 0.35 * wind))
    y += bank * depth * shoulder
    // Hard ceiling beneath both floors, fading out beyond the fascia.
    y = Math.min(y, h.floor - 0.053 + Math.max(0, wall - 0.085) * 2.3)
    const apron = 1 - smoothstep(stair, 0.073, 0.39)
    const packed = h.floor - 0.22 + 0.019 * billow + 0.008 * fleck
    y += (packed - y) * apron
    shade *= 0.74 + 0.26 * smoothstep(Math.min(wall, stair), 0, 0.33)
  }
  // Settle powder against the log and block. Heat opens a shallow basin
  // between the dark ring of stones and the crest of refrozen slush.
  const pit = Math.hypot(x - pitX, z - pitZ)
  const seat = Math.max(Math.abs(x + 4.35) - 0.18, Math.abs(z - 1.3) - 0.93)
  const block = Math.hypot(x - chopX, z - chopZ) - 0.34
  const post = Math.min(
    Math.hypot(x + 4.97, z + 1.67),
    Math.hypot(x - 2.11, z - 5.6),
    Math.hypot(x + 1.12, z - 7.93),
  )
  const seatBank = crest((seat - 0.055) / 0.39)
  const compression = Math.max(crest(block / 0.36), crest((post - 0.12) / 0.32), seatBank)
  y += compression * (0.056 + 0.071 * billow)
  if (seat < 0.21) y = Math.max(y, 0.265 + 0.069 * billow - 0.3 * Math.max(0, seat))
  if (block < 0.18) y = Math.max(y, 0.307 + 0.025 * billow - 0.27 * Math.max(0, block))
  if (pit < 1.61) {
    const thaw = 1 - smoothstep(pit, 0.86, 1.29)
    y += (0.254 + 0.038 * billow - y) * thaw
    y += (0.043 + 0.048 * wind) * crest((pit - 1.21 + 0.085 * billow) / 0.246)
    shade *= 1 - 0.59 * thaw
  }
  const deck = Math.max(Math.abs(x - dockX) - 1.13, z + 5.135)
  if (z < -4.3 && Math.abs(x - dockX) < 2.15) {
    y += crest((Math.abs(x - dockX) - 1.32) / 0.51) * cover * (0.05 + 0.078 * billow)
    y = Math.min(y, 0.302 + 0.71 * Math.max(0, deck - 0.04))
  }
  return { y, path, shade }
}

// Columns are unevenly spaced and follow the meandering shoreline. Sample
// the two actual triangles of each cell, including their random displacement.
function levels(pos: BufferAttribute, stride: number) {
  return (x: number, z: number) => {
    let col = 0,
      end = stride - 1
    while (end - col > 1) {
      const mid = (col + end) >> 1
      if (pos.getX(mid) > x) end = mid
      else col = mid
    }
    const a = (x - pos.getX(col)) / (pos.getX(col + 1) - pos.getX(col))
    const at = (row: number) => {
      const i = row * stride + col
      return pos.getZ(i) * (1 - a) + pos.getZ(i + 1) * a
    }
    let row = 0
    end = pos.count / stride - 1
    while (end - row > 1) {
      const mid = (row + end) >> 1
      if (at(mid) > z) end = mid
      else row = mid
    }
    const b = (z - at(row)) / (at(row + 1) - at(row))
    const i = row * stride + col
    if (a + b < 1) return pos.getY(i) * (1 - a - b) + a * pos.getY(i + 1) + b * pos.getY(i + stride)
    return pos.getY(i + stride + 1) * (a + b - 1) + (1 - b) * pos.getY(i + 1) + (1 - a) * pos.getY(i + stride)
  }
}

// One indexed surface per finish. Coordinates stay in world space so the
// powder has the same grain size and orientation as the underlying terrain.
class Surface {
  points: number[] = []
  uv: number[] = []
  colors: number[] = []
  index: number[] = []
  vertex(x: number, y: number, z: number, color: Color, light: number) {
    this.points.push(x, y, z)
    this.uv.push(x * 0.42, z * 0.42)
    this.colors.push(color.r * light, color.g * light, color.b * light)
    return this.points.length / 3 - 1
  }
  add(scene: Scene, mat: SurfaceMaterial) {
    const g = new Geometry()
    g.setAttribute('position', new Float32BufferAttribute(this.points, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.index).computeVertexNormals()
    mat.vertexColors = true
    const mesh = new Mesh(g, mat)
    mesh.layers.set(1)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
}

type Support = (x: number, z: number) => number

export function banks(scene: Scene, p: Palette, pos: BufferAttribute, stride: number) {
  const ground = levels(pos, stride)
  const flakes = new Surface(),
    chips = new Surface(),
    ice = new Surface()
  const rand = sequence(51033)
  const white = new Color(0xf4f8ff),
    shaded = new Color(0xbfd5ef)
  // Three progressively wider skirts. Each outer vertex follows the nearest
  // ground triangle so a lopsided heap can settle on a slope without gaps.
  function mound(
    surface: Surface,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    theta: number,
    tint: Color,
    support: Support = ground,
    segments = 7,
  ) {
    const c = Math.cos(theta),
      s = Math.sin(theta),
      lean = rand() * 0.35 - 0.175
    const mid = surface.vertex(x, support(x, z) + h, z, tint, 1.03)
    const rings = segments >= 9 ? 3 : 2
    for (let j = 0; j < rings; j++) {
      const radius = j === 0 ? 0.54 : j === rings - 1 ? 1 : 0.858
      const rise = j === 0 ? h * 0.79 : j === rings - 1 ? -Math.min(h * 0.43, 0.028) : h * 0.34
      for (let i = 0; i < segments; i++) {
        const a = (tau * i) / segments
        const r = radius * (0.857 + rand() * 0.259)
        const u = (Math.cos(a) * r + lean * radius) * w,
          v = Math.sin(a) * r * d
        const px = x + c * u + s * v,
          pz = z - s * u + c * v
        const y = support(px, pz) + rise * (0.86 + rand() * 0.31)
        const k = surface.vertex(
          px,
          y,
          pz,
          tint,
          (j === 0 ? 0.939 : j === rings - 1 ? 0.46 : 0.829) * (0.96 + rand() * 0.079),
        )
        const next = i === segments - 1 ? k + 1 - segments : k + 1
        if (j) surface.index.push(k, k - segments, next - segments, k, next - segments, next)
        else surface.index.push(mid, next, k)
      }
    }
  }
  function powder(x: number, z: number, r: number, a: number, support: Support = ground) {
    mound(
      flakes,
      x,
      z,
      r,
      r * (0.43 + rand() * 0.41),
      r * (0.125 + rand() * 0.207),
      a,
      white,
      support,
      r > 0.12 ? 11 : 7,
    )
  }
  // Clusters of splinters with exposed end grain at the splitting block,
  // then blackened peel and small pieces of charcoal around the hearth.
  function sliver(
    x: number,
    z: number,
    a: number,
    l: number,
    w: number,
    tint: Color,
    support: Support = ground,
  ) {
    const c = Math.cos(a),
      s = Math.sin(a)
    const piece = (u: number, v: number, h: number, k: number) => {
      const xx = x + u * c + v * s,
        zz = z - u * s + v * c
      return chips.vertex(xx, support(xx, zz) + h, zz, tint, k)
    }
    const base = piece(-l * 0.47, w * 0.2, -0.001, 0.32)
    piece(-l * 0.23, w * 0.62, 0.003, 0.54)
    piece(l * 0.52, w * 0.15, 0.005, 0.72)
    piece(l * 0.28, -w * 0.56, 0.002, 0.61)
    piece(-l * 0.3, -w * 0.41, -0.003, 0.45)
    piece(0, 0, 0.004 + 0.46 * w, 1.13)
    for (let i = 0; i < 5; i++) chips.index.push(base + i, base + ((i + 1) % 5), base + 5)
  }
  const wood = [0xe8c38e, 0xc69561, 0xa77142, 0x654435, 0x452e20].map((v) => new Color(v))
  const cinders = [0x251e1b, 0x372e2a, 0x584e43, 0x81736c].map((v) => new Color(v))
  const stone = [0x5f5b59, 0x6c6866, 0x837e79].map((v) => new Color(v))
  const top = snow(chopX, chopZ) + 0.562
  for (let i = 0; i < 158; i++) {
    const a = rand() * tau,
      r = 0.373 + 0.928 * rand() ** 2
    const x = chopX + r * Math.cos(a),
      z = chopZ + r * Math.sin(a)
    if (z < 4.7 || (x > 0.56 && z < 5.08)) continue
    sliver(x, z, rand() * tau, 0.023 + rand() ** 2 * 0.119, 0.01 + rand() * 0.027, wood[i % 5])
    if (i % 5 === 0) {
      const rr = 0.19 + rand() * 0.071
      sliver(
        chopX + rr * Math.cos(a),
        chopZ + rr * Math.sin(a),
        rand() * tau,
        rand() * 0.046 + 0.009,
        0.006 + rand() * 0.009,
        wood[i % 3],
        () => top,
      )
    }
  }
  for (let i = 0; i < 85; i++) {
    const a = tau * rand(),
      r = 1.014 + rand() ** 2 * 0.35
    const x = pitX + r * Math.sin(a),
      z = pitZ + r * Math.cos(a)
    const w = 0.008 + rand() ** 3 * 0.049
    if (i % 4 === 0) sliver(x, z, a + 1.16, 0.05 + rand() * 0.058, 0.018, cinders[i % 3])
    else mound(chips, x, z, w, w * 0.76, w * 0.53, a, cinders[i % 4])
  }
  for (const [x, z, r] of [
    [chopX, chopZ, 0.346],
    [-1.12, 7.93, 0.118],
    [-4.97, -1.67, 0.118],
    [2.11, 5.6, 0.118],
  ]) {
    for (let i = 0; i < 25; i++) {
      const a = tau * rand(),
        d = r + 0.095 * rand() ** 2
      powder(x + d * Math.sin(a), z + d * Math.cos(a), 0.029 + rand() ** 2 * 0.114, -a)
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const z = 0.229 + rand() * 2.12
      powder(-4.35 + s * (0.122 + rand() * 0.173), z, 0.022 + rand() ** 2 * 0.145, 1.61)
    }
    for (const name of doors) {
      const h = homes[name]
      // Flecks caught in the corners of the two treads. The center of
      // each board stays clear of the door swing and the walking line.
      for (let j = 0; j < 2; j++) {
        const y = h.floor - 0.0345 - j * 0.079
        const center = h.x + h.door + s * (0.962 + j * 0.105)
        const z = h.z + h.d * 0.5 + 1.35 + j * 0.232
        for (let k = 0; k < 12; k++) {
          const x = center - s * rand() ** 2 * 0.46
          const size = 0.007 + rand() * 0.037
          powder(x, z + rand() * 0.083 - 0.028, size, 0.04, () => y)
        }
        mound(flakes, center - 0.083 * s, z - 0.005, 0.175, 0.069, 0.017, 0, white, () => y, 12)
        mound(flakes, center, z + 0.019, 0.11, 0.081, 0.026, 0, white, () => y, 12)
      }
      for (let i = 0; i < 49; i++) {
        const zz = h.z - h.d / 2 + rand() * (h.d + 1.27),
          r = 0.076 + rand() ** 3 * 0.31
        powder(h.x + s * (h.w / 2 + r + 0.07 + rand() * 0.241), zz, r, 1.39 + rand() * 0.46)
      }
      for (let i = 0; i < 27; i++) {
        const r = rand() ** 2 * 0.17 + 0.035
        const x = h.x + h.door + s * (1.28 + r + rand() * (h.w / 2 - s * h.door - 1.65))
        powder(x, h.z + h.d / 2 + 1.41 + rand() * 0.5, r, rand() * 0.78)
      }
    }
    // Fine granules dropped at either side of the compressed path, with
    // a few brown needles caught in them near the closest spruces.
    for (let k = 0; k < 79; k++) {
      const z = rand() * 12.1 - 4.6,
        x = lakesidePath(z) + s * (0.63 + rand() * 0.46)
      const count = 2 + Math.floor(rand() * 4)
      for (let j = 0; j < count; j++) {
        const xx = x + (rand() - 0.5) * 0.22,
          zz = z + (rand() - 0.5) * 0.29
        const r = 0.015 + 0.061 * rand() ** 3
        if (j === 2 && rand() < 0.33) sliver(xx, zz, rand() * tau, r + 0.017, 0.006, wood[3])
        else powder(xx, zz, r, rand() * tau)
      }
    }
  }
  const rock = (x: number, z: number, r: number) => {
    if (x < -11.6 || x > 8.3 || z < -6.6 || z > 9.8) return
    const count = Math.ceil(6 + 21 * r)
    for (let k = 0; k < count; k++) {
      const a = tau * rand(),
        dist = r * (0.92 + 0.34 * rand())
      const xx = x + dist * Math.sin(a),
        zz = z + dist * 0.8 * Math.cos(a)
      const radius = 0.019 + 0.433 * r * rand() ** 2
      if (k % 4 === 0) {
        const s = Math.min(0.092, radius * 0.77)
        mound(chips, xx, zz, s, s * 0.81, s * 0.44, a, stone[k % 3])
      } else powder(xx, zz, radius, -a + rand() * 0.67)
    }
  }
  // Frozen splashes at the piles and crumbled snow carried onto the first
  // boards. Keep the landing and the ladder side open for the boat.
  for (const s of [-1, 1]) {
    const plank = () => 0.361
    for (let j = 0; j < 45; j++) {
      const z = -5.23 - j * 0.198
      const x = dockX + s * (0.701 + 0.21 * rand())
      const r = 0.023 + 0.046 * rand()
      if (j % 4 !== 0) powder(x, z, r, 0, plank)
      if (j < 4) powder(dockX + s * (0.367 + rand() * 0.501), z, r * 1.18, 0, plank)
    }
    for (let i = 0; i < 19; i++) {
      const x = dockX + s * (0.053 + rand() * 0.99)
      const h = 0.016 + rand() * 0.027
      mound(
        flakes,
        x,
        -5.14,
        0.154,
        0.151,
        h,
        0,
        white,
        (xx, zz) => 0.361 + (ground(xx, zz) - 0.361) * smoothstep(zz, -5.135, -5.032),
        10,
      )
    }
    for (const z of [-7.2, -9.96, -14]) {
      for (let k = 0; k < 13; k++) {
        const a = rand() * tau,
          d = 0.095 + 0.099 * rand()
        const x = dockX + s + d * Math.cos(a),
          zz = z + d * Math.sin(a)
        const r = 0.038 + 0.088 * rand()
        mound(ice, x, zz, r, r * 0.73, 0.016 + 0.021 * rand(), a, shaded, () => 0.001)
        if (k % 3 === 0 && Math.abs(x - dockX) < 1.01 && zz > -13.91)
          powder(x, zz, 0.065 + 0.054 * rand(), a, plank)
      }
    }
  }
  function finish() {
    flakes.add(scene, p.snow.clone())
    chips.add(scene, new SurfaceMaterial({ roughness: 0.94 }))
    ice.add(scene, new SurfaceMaterial({ roughness: 0.26, metalness: 0.18 }))
  }
  return { rock, finish }
}
