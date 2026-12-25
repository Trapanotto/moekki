import { SurfaceMaterial } from '../engine/index.ts'
import type { Grounds } from '../grounds.ts'
import { snow } from '../grounds.ts'
import { pathDistance, ramps, roadDistance, settled } from '../region.ts'
import { grain, sledway, sledways, ways } from '../sledway.ts'
import type { Batch, Palette } from './kit.ts'

// What a rider reads along the groomed trails: red crosses on stakes, as they
// mark sled trails in the north, and boards wherever the way divides.
export function sledSigns(
  b: Batch,
  p: Palette,
  grounds: Grounds,
  shade: (x: number, z: number, r: number, k: number) => void,
  plaque: (x: number, y: number, z: number, name: string, yaw?: number) => void,
) {
  const red = new SurfaceMaterial({ color: '#f0452c', roughness: 0.6 })
  const evening = { door: {} } as never
  const free = (x: number, z: number) => sledway(x, z) > 2.55 && roadDistance(x, z) > 0.8 && !grounds.blocked(x, z, evening)
  const boards: [number, number, number, string[]][] = [
    // Behind the woodshed, seen from the yard.
    [-6.4, 21, Math.PI, ['‹  KOSKELA', 'KAARNA  ›']],
    // Where the short round leaves for the saddle.
    [23.8, 23, -Math.PI / 2, ['‹  KOSKELA', 'VAARA  ›']],
    // The way home from behind Kaarna, and from the mire.
    [29.4, 107.6, -Math.PI / 2, ['‹  MÖKKI', 'SUO  ›']],
    [17.6, 105.6, Math.PI / 2, ['‹  KAARNA', 'MÖKKI  ›']],
    [107.8, 44.8, -Math.PI / 2, ['‹  KOSKELA', 'SUO  ›']],
    [203.6, 51.6, Math.PI, ['MÖKKI  ›']],
    // Both ends of the timed trail across the mire.
    [58.2, 24, -1.93, ['SUO  ›']],
    [-54.4, 22.1, 1.77, ['METSÄ  ›']],
  ]
  for (const [x, z, yaw, names] of boards) {
    const y = snow(x, z)
    b.pole(p.rail, x, y + 0.82, z, 0.066, 1.9)
    names.forEach((name, i) => plaque(x, y + 1.62 - 0.36 * i, z, name, yaw))
    grounds.scatter(x, z, 0.13).post = true
    shade(x, z, 0.4, 0.6)
  }
  // The jumps lie beside the trail, for those who want them.
  for (const r of ramps) {
    const s = Math.sin(r.yaw),
      c = Math.cos(r.yaw)
    const x = r.x + s * (r.length + 1.5) + c * 2.6,
      z = r.z + c * (r.length + 1.5) - s * 2.6
    const y = snow(x, z)
    b.pole(p.rail, x, y + 0.6, z, 0.06, 1.45)
    plaque(x, y + 1.2, z, 'HYPPY', r.yaw)
    grounds.scatter(x, z, 0.13).post = true
  }
  sledways.forEach((line, way) => {
    const every = Math.round(24 / grain),
      n = line.length - 1
    for (let i = Math.round(every * (ways[way].closed ? 0.8 : 0.7)), k = 0; i < n - 3; i += every, k++) {
      const [x, z] = line[i],
        [u, v] = line[i + 1]
      const l = Math.hypot(u - x, v - z),
        dx = (u - x) / l,
        dz = (v - z) / l
      const side = k % 2 ? 1 : -1
      const spot = [side, -side].map((s) => [x - dz * 2.95 * s, z + dx * 2.95 * s]).find(([a, c]) => free(a, c) && pathDistance(a, c) > 0.7 && settled(a, c) > -8)
      if (!spot) continue
      const [px, pz] = spot,
        y = snow(px, pz)
      b.pole(p.rail, px, y + 0.62, pz, 0.034, 1.62, 0, 0, 0.03, 8)
      // Readable from both directions of the trail.
      for (const s of [-1, 1])
        b.stick(red, [px - dz * 0.21 + dx * 0.022 * s, y + 1.16 - 0.21 * s, pz + dx * 0.21 + dz * 0.022 * s], [px + dz * 0.21 + dx * 0.022 * s, y + 1.16 + 0.21 * s, pz - dx * 0.21 + dz * 0.022 * s], 0.036, 0.036, 6)
      b.oval(p.snow, px, y + 1.44, pz, 0.045, 0.03, 0.045)
      grounds.scatter(px, pz, 0.08).post = true
      shade(px, pz, 0.3, 0.5)
    }
  })
}
