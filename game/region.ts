// Metres in the same frame as the yard. North is -Z. Terrain, trails,
// navigation, collision and journal all use the same survey.
export type XZ = readonly [number, number]
export const radius = 140
// Koskela lies beyond the eastern edge of the walk. A surveyed rectangle of
// ground carries the village, a ploughed road leads into it.
export const village = { x0: 149.5, x1: 258, z0: 2, z1: 88, y: 2.7 }
// Three farms. Each yard is levelled around its house.
export const farms = [
  { id: 'niemela', name: 'Niemelä', x: 120, z: 9, r: 14, y: 2.4 },
  { id: 'aho', name: 'Aho', x: -106, z: 57, r: 10, y: 3.6 },
  { id: 'rantala', name: 'Rantala', x: 72, z: 6, r: 13, y: 2.2 },
] as const
export const forestCabin = { x: -26, z: 91, w: 5, d: 4, floor: 4.5 }
export const waterLimit = 88
export const northLimit = 155
// The skerry was surveyed close to the yard and later moved out into the
// open lake as a whole. Its relief is still described in the old frame.
export const offing = 67
export const island = { x: -8.2, z: -61 - offing, rx: 13, rz: 10 }
export const landing = { x: island.x, z: -47 - offing }
export const docked = { x: landing.x - 2.05, z: landing.z - 1.15 }
// The rowing boat may also wait beside the eastern jetty.
export const eastBerth = { x: 46.88, z: -7.6 }
export const headland = { x: -44, z: -15 }
export const summit = { x: 4, z: 54 }
export const cove = { x: 49, z: 0 }
export const signal = { x: -4, z: -61 - offing }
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
  -106 -
  offing -
  8 * Math.sin(x * 0.082) - 2.22 * Math.sin(x * 0.46) - 1.33 * Math.cos(x * 0.29)
export function isleRadius(x: number, z: number) {
  const a = (x - island.x) / island.rx,
    b = (z - island.z) / island.rz
  z += offing
  return Math.hypot(a, b) + 0.024 * Math.sin(x * 0.79 + z * 0.42) + 0.031 * Math.sin(x * 0.39 - z * 0.73)
}
export function isleSnow(x: number, z: number) {
  const r = isleRadius(x, z)
  z += offing
  const bank = ease((1.035 - r) * 2.25)
  const mound =
    0.8 +
    1.24 * bump((x + 4) / 6, (z + 61) / 6) +
    0.22 * Math.cos(x * 0.72 + z * 0.51) +
    0.12 * Math.cos(z * 1.82)
  const approach = ease(Math.max(Math.abs(x - landing.x) - 0.84, -z - 53.55) / 2.4)
  return -0.12 + bank * (0.48 + mound * approach) + 0.026 * Math.sin(x * 2.6 + z * 1.9)
}
// An open mire in the south-east. The long axis gives the snowmobile room.
const mireAxis = [-0.5657, 0.8246]
export const mire = { x: 96, z: 66, long: 52, wide: 20 }
export function mireEdge(x: number, z: number) {
  const dx = x - mire.x,
    dz = z - mire.z
  return Math.hypot(
    (dx * mireAxis[0] + dz * mireAxis[1]) / mire.long,
    (dx * mireAxis[1] - dz * mireAxis[0]) / mire.wide,
  )
}
// Packed snow ramps. Yaw follows the vehicle convention, so the lip points
// along (-sin, -cos). Length and height are metres.
export const ramps = [
  { x: 84.3, z: 83, yaw: Math.atan2(0.5657, -0.8246), height: 1.12, length: 7, free: 40 },
  { x: 8.5, z: 30, yaw: 0.04, height: 1.35, length: 7, free: 23 },
  { x: -87.6, z: 60, yaw: 0, height: 1, length: 6.5, free: 42 },
]
// No trunk stands where a jump comes down, nor on the first metres after it.
export function runout(x: number, z: number, wide = 3) {
  return ramps.some((r) => {
    const s = Math.sin(r.yaw),
      c = Math.cos(r.yaw),
      dx = x - r.x,
      dz = z - r.z
    const along = -dx * s - dz * c
    return along > 0 && along < r.free && Math.abs(dx * c - dz * s) < wide
  })
}
export function rampHeight(x: number, z: number) {
  for (const r of ramps) {
    const dx = x - r.x,
      dz = z - r.z
    if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue
    const s = Math.sin(r.yaw),
      c = Math.cos(r.yaw)
    const along = -dx * s - dz * c,
      across = Math.abs(dx * c - dz * s)
    if (along < -r.length || along > 2.3 || across > 3) continue
    const rise = along < 0 ? (1 + along / r.length) ** 1.55 : 1 - ease(along / 2.3)
    return r.height * rise * (1 - ease((across - 1.5) / 1.5))
  }
  return 0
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
  const bog = 1 - ease((mireEdge(x, z) - 0.78) / 0.5)
  const clearing = 1 - ease((Math.hypot(x - forestCabin.x, z - forestCabin.z) - 4.7) / 11)
  const height =
    -0.16 +
    sat(dist / 2.4) *
      (land * (1 - level - beach - hilltop - clearing) * (1 - bog) +
        bog * (2.35 + 0.1 * hummocks) +
        rampHeight(x, z) +
        6.09 * level +
        0.49 * beach +
        14.8 * hilltop +
        (forestCabin.floor + 0.055) * clearing)
  return levelled(x, z, height)
}
// How far a point lies inside the surveyed rectangle of the village.
export const villageInset = (x: number, z: number) =>
  Math.min(x - village.x0, village.x1 - x, z - village.z0, village.z1 - z)
// The plough leaves a broken bank on both sides, open where people walk.
function bank(x: number, z: number) {
  const d = roadDistance(x, z)
  if (d <= 0.15 || d > 2.2) return 0
  const u = (d - 1.05) / 0.95
  const gap = Math.min(...squares.map((s) => Math.hypot(x - s.x, z - s.z) - s.r), spanDistance(x, z, drives) - 1.2, spanDistance(x, z, tracks) - 1.6)
  const lumps = 0.78 + 0.2 * Math.sin(x * 1.3 + z * 0.7) + 0.13 * Math.sin(x * 3.1 - z * 2.3)
  return 0.36 * Math.max(0, 1 - u * u) ** 1.5 * lumps * ease(gap / 1.6)
}
function levelled(x: number, z: number, height: number) {
  if (x > 84 && z > 18) height += bank(x, z)
  if (x > village.x0) {
    const k = ease(Math.min(x - 158, (256 - x) * 2, z - 9, 81 - z) / 11)
    return height + (village.y + bank(x, z) - height) * k
  }
  for (const f of farms) {
    const d = Math.hypot(x - f.x, z - f.z)
    if (d < f.r + 7) return height + (f.y - height) * (1 - ease((d - f.r) / 7)) * ease((z - coast(x) - 3) / 6)
  }
  return height
}
const footpaths: XZ[][] = [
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
// The snowmobile route leaves the shore trail, crosses the mire and returns
// behind Kaarna and along the western slope.
export const route: XZ[][] = [
  [
    [47, 16],
    [58, 20],
    [71, 26],
    [86, 32],
    [102, 43],
    [108, 50],
    [96, 66],
    [84.3, 83],
    [73, 99],
    [58, 109],
    [40, 113],
    [22, 111],
    [6, 106],
    [-8, 104],
    [-26, 104],
    [-44, 104],
    [-60, 98],
    [-74, 88],
    [-84, 76],
    [-87.6, 68],
    [-87.6, 60],
    [-87.6, 48],
    [-80, 36],
    [-66, 28],
    [-54, 23],
    [-45, 21],
  ],
]
// The road is wide enough for a plough. Lanes lead from it to the farms.
export const road: XZ[][] = [
  [
    [86, 32],
    [98, 27.5],
    [112, 24.5],
    [128, 25],
    [144, 29],
    [158, 34],
    [172, 38],
    [190, 40],
    [229, 40],
  ],
  [
    [216, 40],
    [216, 66],
  ],
]
export const lanes: XZ[][] = [
  [
    [112, 24.5],
    [118, 19],
    [119, 14.5],
  ],
  [
    [-87.6, 51],
    [-93, 52.5],
    [-97, 53],
  ],
  [
    [71, 26],
    [73, 18],
    [72, 11.5],
  ],
  // To the graves beside the church.
  [
    [231.4, 37.4],
    [232.2, 31],
    [233, 26.8],
    [235.8, 25.4],
    [245.2, 25.4],
  ],
]
// The churchyard north of the church, with its gate towards the village.
export const yard = { x0: 235.8, x1: 248.6, z0: 18.4, z1: 32.4, aisle: 25.4 }
export const lychgate = { x: yard.x0, z: yard.aisle, half: 0.95 }
// Trodden and ploughed ground in front of houses.
const squares = [
  { x: 206, z: 47, r: 6.5 },
  { x: 195, z: 35, r: 3.5 },
  { x: 232, z: 40, r: 4 },
  { x: 119.5, z: 15, r: 3 },
  { x: -97.5, z: 54, r: 3 },
  { x: 72, z: 11.5, r: 3 },
]
export const paths: XZ[][] = [...footpaths, ...route]
const connect = (group: XZ[][], pad = 5) => group.flatMap((points) =>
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
      minX: Math.min(x, u) - pad,
      maxX: Math.max(x, u) + pad,
      minZ: Math.min(z, v) - pad,
      maxZ: Math.max(z, v) + pad,
    }
  }),
)
type Link = ReturnType<typeof connect>[number]
// Short search in a coarse grid while the terrain is tessellated.
function survey(links: Link[]) {
  const bins = new Map<number, Link[]>()
  for (const seg of links)
  for (let x = Math.floor(seg.minX / 8); x <= Math.floor(seg.maxX / 8); x++)
    for (let z = Math.floor(seg.minZ / 8); z <= Math.floor(seg.maxZ / 8); z++) {
      const k = x + z * 64,
        group = bins.get(k) ?? []
      group.push(seg)
      bins.set(k, group)
    }
  return bins
}
// The road is wide, so its neighbourhood reaches further.
const verge = 9
const streets = survey(connect(road, verge)),
  drives = survey(connect(lanes))
const trails = survey(connect(paths)),
  walks = survey(connect(footpaths))
// The first stands of trees were laid out around the footpaths alone.
// Keep that distance available, so a new route never reshuffles them.
export const footpathDistance = (x: number, z: number) => pathDistance(x, z, walks)
const tracks = survey(connect(route))
export const roadHalf = 2.1
export const laneOffset = (x: number, z: number) => spanDistance(x, z, streets, verge)
export const roadDistance = (x: number, z: number) => Math.max(0, laneOffset(x, z) - roadHalf)
// Nothing grows on a road, in a yard or in the village street.
export const settled = (x: number, z: number) =>
  Math.min(
    ...farms.map((f) => Math.hypot(x - f.x, z - f.z) - f.r - 3),
    Math.max(164 - x, x - 249, 12 - z, z - 76),
  )
export const routeDistance = (x: number, z: number) =>
  Math.min(
    spanDistance(x, z, tracks),
    roadDistance(x, z) + 0.6,
    spanDistance(x, z, drives),
    Math.max(0, settled(x, z) + 2.7),
  )
export const ploughed = (x: number, z: number) =>
  Math.min(
    roadDistance(x, z),
    spanDistance(x, z, drives),
    ...squares.map((s) => Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r)),
  )
// The open country ends in a ring of forest. Only the road leaves it.
export function within(x: number, z: number, margin = 0) {
  if (Math.hypot(x, z) + margin <= radius) return true
  if (x < 118 || x + margin > 250 || z - margin < 10 || z + margin > 78) return false
  return x - margin > 166 || laneOffset(x, z) + margin < 7
}
export const pathDistance = (x: number, z: number, bins?: typeof trails) =>
  bins ? spanDistance(x, z, bins) : Math.min(spanDistance(x, z, trails), ploughed(x, z))
function spanDistance(x: number, z: number, bins: typeof trails, reach = 5) {
  const spans = bins.get(Math.floor(x / 8) + Math.floor(z / 8) * 64)
  let d = reach * reach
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
    (Math.abs(x - landing.x) < 1.04 && z >= landing.z - 6.94 && z < landing.z + 1.65) ||
    (Math.abs(x - cove.x) < 1.04 && z > -9.7 && z < 2.9)
  )
}
export function atEast(x: number, z: number) {
  return Math.hypot(x - eastBerth.x, z - eastBerth.z) < 4.35
}
export function inReach(x: number, z: number) {
  return Math.hypot(x - docked.x, z - docked.z) < 4.35
}
// Deep enough to swim. Unlike a boat, a swimmer may come close to a jetty.
export function openWater(x: number, z: number) {
  return (
    Math.abs(x) < waterLimit &&
    z > -northLimit &&
    z < coast(x) - 1.35 &&
    isleRadius(x, z) > 1.1 &&
    (Math.abs(x + 8.2) > 1.34 || z < -14.35) &&
    (Math.abs(x - landing.x) > 1.3 || z > landing.z + 1.95 || z < island.z) &&
    (Math.abs(x - cove.x) > 1.3 || z < -9.98)
  )
}
export function navigable(x: number, z: number) {
  return (
    Math.abs(x) < waterLimit &&
    z > -northLimit &&
    z < coast(x) - 1.91 &&
    (x < -10.21 || x > -6.18 || z < -15.84) &&
    isleRadius(x, z) > 1.19 &&
    (Math.abs(x - landing.x) > 1.98 || z > landing.z + 3.46 || z < island.z) &&
    (Math.abs(x - cove.x) > 2.05 || z < -11.5)
  )
}
