// The churchyard of Koskela. On Christmas Eve people bring a candle to every
// grave they know. Layout, collision and the drawing share this list.
import type { FocusTarget, Grounds } from './grounds.ts'
import { lychgate, village, yard, type XZ } from './region.ts'

export type Grave = {
  x: number
  z: number
  shape: 'slab' | 'arch' | 'boulder' | 'cross'
  w: number
  h: number
  name: [string, string, string?]
  // Where candles stand in front of it, and which of them is a lantern.
  candles: { x: number; z: number; kind: 'white' | 'red' | 'lantern' }[]
}
const names: Grave['name'][] = [
  ['NIEMELÄ', 'Otto 1902–1978', 'Hilja 1907–1991'],
  ['AHO', 'Vilho 1911–1985', 'Saima 1915–2003'],
  ['LAINE', 'Toivo 1919–1997'],
  ['KOSKI', 'Eino 1898–1969', 'Lempi 1903–1988'],
  ['RANTALA', 'Arvo 1924–2009', 'Kerttu 1929–2016'],
  ['SALO', 'Impi 1895–1974'],
  ['MÄKI', 'Reino 1931–2011', 'Aune 1934–2019'],
  ['HEIKKINEN', 'Lauri 1908–1980', 'Martta 1912–1999'],
  ['VIRTA', 'Urho 1917–1994'],
  ['LEHTO', 'Aarne 1921–2002', 'Elma 1926–2014'],
  ['KARHU', 'Onni 1889–1961'],
  ['SAARI', 'Veikko 1928–2005', 'Irja 1932–2020'],
  ['PELTO', 'Hugo 1893–1972', 'Fanni 1899–1987'],
  ['HARJU', 'Kalle 1914–1990'],
]
const random = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export const graves: Grave[] = (() => {
  const rnd = random(4127)
  const list: Grave[] = []
  for (const [i, x] of [238.6, 241.3, 244].entries())
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) {
        // Two places are still free.
        if ((i === 2 && side < 0 && j === 2) || (i === 0 && side > 0 && j === 2)) continue
        const shape = (['slab', 'arch', 'slab', 'boulder', 'arch', 'cross'] as const)[(i * 5 + j * 2 + (side > 0 ? 1 : 0)) % 6]
        const at: XZ = [x + 0.24 * (rnd() - 0.5), yard.aisle + side * (2.1 + 1.95 * j) + 0.2 * (rnd() - 0.5)]
        const w = shape === 'slab' ? 0.92 + 0.2 * rnd() : shape === 'arch' ? 0.62 + 0.08 * rnd() : shape === 'boulder' ? 0.9 : 0.62
        const h = shape === 'slab' ? 0.6 + 0.14 * rnd() : shape === 'arch' ? 0.62 + 0.16 * rnd() : shape === 'boulder' ? 0.72 : 1.25
        const count = [1, 2, 3, 2, 1, 4][Math.floor(rnd() * 6)]
        const candles = Array.from({ length: count }, (_, k) => ({
          x: at[0] - 0.4 - 0.22 * rnd(),
          z: at[1] + (k - (count - 1) / 2) * 0.24 + 0.08 * (rnd() - 0.5),
          kind: (['white', 'white', 'red', 'lantern'] as const)[Math.floor(rnd() * 4)],
        }))
        list.push({ x: at[0], z: at[1], shape, w, h, name: names[list.length % names.length], candles })
      }
  return list
})()
// The stone for those who lie elsewhere stands at the end of the path.
export const memorial = { x: 247.1, z: yard.aisle, w: 1.7, h: 1.45 }
const crowd = random(911)
export const offerings = Array.from({ length: 22 }, (_, i) => {
  const row = Math.floor(i / 8)
  return {
    x: memorial.x - 0.55 - 0.27 * row - 0.07 * crowd(),
    z: memorial.z + ((i % 8) - 3.5) * 0.25 + 0.12 * (row % 2) + 0.07 * (crowd() - 0.5),
    kind: (['white', 'white', 'red', 'white', 'lantern'] as const)[Math.floor(crowd() * 5)],
  }
})
// Places left in front for the visitor's own candles.
export const places = Array.from({ length: 6 }, (_, i) => ({ x: memorial.x - 1.5 - 0.05 * (i % 2), z: memorial.z + (i - 2.5) * 0.26 }))
export const vigil = { now: 0 }
export const lights = graves.reduce((n, g) => n + g.candles.length, 0) + offerings.length
export const vigilTarget: FocusTarget = {
  id: 'vigil',
  pos: [memorial.x - 0.5, village.y + 0.6, memorial.z],
  half: [0.6, 0.6, 1],
  range: 3.4,
}
// Low walls all round, with the gate on the side of the village.
export const walls = (() => {
  const { x0, x1, z0, z1 } = yard,
    gap = lychgate.half + 0.16
  return [
    [x0, z0, x1, z0],
    [x0, z1, x1, z1],
    [x1, z0, x1, z1],
    [x0, z0, x0, lychgate.z - gap],
    [x0, lychgate.z + gap, x0, z1],
  ] as const
})()
export function settleGraves(grounds: Grounds) {
  for (const [a, b, c, d] of walls) grounds.scatter((a + c) / 2, (b + d) / 2, Math.abs(c - a) + 0.5, Math.abs(d - b) + 0.5).tall = 0.8
  for (const s of [-1, 1]) grounds.scatter(lychgate.x, lychgate.z + s * lychgate.half, 0.2, 0.2).post = true
  for (const g of graves) grounds.scatter(g.x, g.z, 0.36, g.w + 0.1).tall = g.h + 0.2
  grounds.scatter(memorial.x - 0.3, memorial.z, 1.3, memorial.w + 0.5).tall = memorial.h + 0.2
}
