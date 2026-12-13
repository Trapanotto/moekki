// Metres in the same frame as the yard. North is -Z. Terrain, trails,
// navigation, collision and journal all use the same survey.
export type XZ = readonly [number, number]
export const radius = 108
export const forestCabin = { x: -26, z: 91, w: 5, d: 4, floor: 4.5 }
export const waterLimit = 88
export const island = { x: -8.2, z: -61, rx: 13, rz: 10 }
export const landing = { x: island.x, z: -47 }
export const docked = { x: landing.x - 2.05, z: landing.z - 1.15 }
export const headland = { x: -44, z: -15 }
export const summit = { x: 4, z: 54 }
export const cove = { x: 49, z: 0 }
export const signal = { x: -4, z: -61 }
export const sat = (x: number) => Math.min(1, Math.max(0, x))
export function ease(x: number) {
  const u = sat(x)
  return u * u * (3 - 2 * u)
}
const bump = (x: number, z: number) => Math.exp(-x * x - z * z)
export function coast(x: number) {
  const yard = -9.55 + Math.max(0, -x - 5) * 0.6
  const outside =
    -10 -
    19 * Math.exp(-(((x + 47) / 14) ** 2)) +
    9 * Math.exp(-(((x - 49) / 15) ** 2)) -
    10 * Math.exp(-(((x - 76) / 11) ** 2)) +
    2.1 * Math.sin(x * 0.14)
  return (
    yard + (outside - yard) * ease((Math.abs(x) - 14) / 21) + Math.sin(0.6 * x) * 0.46 + Math.sin(x * 0.18)
  )
}
export const northCoast = (x: number) =>
  -106 - 8 * Math.sin(x * 0.082) - 2.22 * Math.sin(x * 0.46) - 1.33 * Math.cos(x * 0.29)
export function isleRadius(x: number, z: number) {
  const a = (x - island.x) / island.rx,
    b = (z - island.z) / island.rz
  return Math.hypot(a, b) + 0.024 * Math.sin(x * 0.79 + z * 0.42) + 0.031 * Math.sin(x * 0.39 - z * 0.73)
}
export function isleSnow(x: number, z: number) {
  const r = isleRadius(x, z)
  const bank = ease((1.035 - r) * 2.25)
  const mound =
    0.8 +
    1.24 * bump((x + 4) / 6, (z + 61) / 6) +
    0.22 * Math.cos(x * 0.72 + z * 0.51) +
    0.12 * Math.cos(z * 1.82)
  const approach = ease(Math.max(Math.abs(x - landing.x) - 0.84, -z - 53.55) / 2.4)
  return -0.12 + bank * (0.48 + mound * approach) + 0.026 * Math.sin(x * 2.6 + z * 1.9)
}
export function hills(x: number, z: number, dist: number) {
  const fell = 12.6 * bump((x - summit.x) / 24, (z - summit.z) / 19)
  const cape = 4.2 * bump((x + 44) / 14, (z + 15) / 12)
  const ridge = 5.2 * bump((x - 52) / 19, (z - 39) / 18) + 6.3 * bump((x + 57) / 19, (z - 32) / 22)
  const hummocks =
    0.64 * Math.sin(x * 0.21 + z * 0.08) +
    0.48 * Math.cos(z * 0.31 - x * 0.09) +
    0.29 * Math.cos(x * 0.33 + z * 0.27)
  const land = 0.45 + (1.65 + hummocks + fell + cape + ridge) * ease(dist / 9)
  const level = 1 - ease((Math.hypot(x - headland.x, z - headland.z) - 3.1) / 3.5)
  const beach = 1 - ease((Math.hypot(x - cove.x, z - cove.z) - 3) / 4)
  const hilltop = 1 - ease((Math.hypot(x - summit.x, z - summit.z) - 2) / 4)
  const clearing = 1 - ease((Math.hypot(x - forestCabin.x, z - forestCabin.z) - 4.7) / 11)
  return (
    -0.16 +
    sat(dist / 2.4) *
      (land * (1 - level - beach - hilltop - clearing) +
        6.09 * level +
        0.49 * beach +
        14.8 * hilltop +
        (forestCabin.floor + 0.055) * clearing)
  )
}
export const paths: XZ[][] = [
  [
    [-4, 11],
    [-7, 14],
    [-11, 15.6],
    [-14, 14],
    [-20, 12],
    [-27, 12],
    [-34, 8],
    [-38, 1],
    [-43, -3],
    [-46, -8],
    [-47.6, -12],
    [-47.6, -17],
    [-45.5, -19],
    [-44, -18.4],
    [-44, -16.42],
  ],
  [
    [-34, 8],
    [-41, 13],
    [-45, 21],
    [-39, 29],
    [-26, 33],
    [-20, 41],
    [-12, 45],
    [-4, 47],
    [3, 52],
    [5, 52],
    [14, 49],
    [21, 43],
    [34, 40],
    [41, 33],
    [39, 26],
    [43, 19],
    [47, 16],
  ],
  [
    [-4, 11],
    [-1, 15],
    [6, 17],
    [14, 16],
    [21, 18],
    [29, 15],
    [36, 14],
    [42, 16],
    [47, 16],
    [52, 11],
    [52, 6],
    [49, 3],
    [49, 0],
  ],
  [
    [-1, 15],
    [-5, 20],
    [-4, 25],
    [-8, 32],
    [-9, 39],
    [-12, 45],
  ],
  [
    [8.45, 50.85],
    [8.65, 55],
    [4, 59],
    [-4, 64],
    [-12, 68],
    [-19, 76],
    [-26, 80],
    [-26, 87.48],
  ],
  [
    [-39, 29],
    [-46, 38],
    [-49, 48],
    [-48, 54],
    [-41, 61],
    [-38, 71],
    [-31, 78],
    [-26, 80],
  ],
]
const links = paths.flatMap((points) =>
  points.slice(1).map(([x, z], i) => {
    const [u, v] = points[i],
      dx = x - u,
      dz = z - v
    return {
      u,
      v,
      dx,
      dz,
      k: 1 / (dx * dx + dz * dz),
      minX: Math.min(x, u) - 5,
      maxX: Math.max(x, u) + 5,
      minZ: Math.min(z, v) - 5,
      maxZ: Math.max(z, v) + 5,
    }
  }),
)
// Short search in a coarse grid while the terrain is tessellated.
const bins = new Map<number, typeof links>()
for (const seg of links)
  for (let x = Math.floor(seg.minX / 8); x <= Math.floor(seg.maxX / 8); x++)
    for (let z = Math.floor(seg.minZ / 8); z <= Math.floor(seg.maxZ / 8); z++) {
      const k = x + z * 64,
        group = bins.get(k) ?? []
      group.push(seg)
      bins.set(k, group)
    }
export function pathDistance(x: number, z: number) {
  const spans = bins.get(Math.floor(x / 8) + Math.floor(z / 8) * 64)
  let d = 25
  if (spans)
    for (const s of spans) {
      const a = x - s.u,
        b = z - s.v,
        t = sat((a * s.dx + b * s.dz) * s.k)
      d = Math.min(d, (a - s.dx * t) ** 2 + (b - s.dz * t) ** 2)
    }
  return Math.sqrt(d)
}
export function isBoardwalk(x: number, z: number) {
  return (
    (Math.abs(x - landing.x) < 1.04 && z >= -53.94 && z < -45.35) ||
    (Math.abs(x - cove.x) < 1.04 && z > -9.7 && z < 2.9)
  )
}
export function inReach(x: number, z: number) {
  return Math.hypot(x - docked.x, z - docked.z) < 4.35
}
export function navigable(x: number, z: number) {
  return (
    Math.abs(x) < waterLimit &&
    z > -waterLimit &&
    z < coast(x) - 1.91 &&
    (x < -10.21 || x > -6.18 || z < -15.84) &&
    isleRadius(x, z) > 1.19 &&
    (Math.abs(x - landing.x) > 1.98 || z > -43.54 || z < island.z) &&
    (Math.abs(x - cove.x) > 2.05 || z < -11.5)
  )
}
