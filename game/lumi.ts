import type { Point } from './grounds.ts'

// A lumilyhty: a ring of snowballs stacked into a cone around a candle.
// Somebody has already laid the first ring.
export const lumiSpot = { x: -6.35, z: 4.1 }
export const rings = [9, 8, 6, 5, 3, 1]
export const lumiLit = rings.length + 1
export const lumiFull = rings.length
const size = 0.1
export const layer = 0.157
export type Ball = { pos: Point; r: number; ring: number }
// Positions above the snow at the foot, from the near side round.
export const balls: Ball[] = rings.flatMap((count, ring) => {
  const radius = count === 1 ? 0 : count === 3 ? 0.106 : (size * 0.985) / Math.sin(Math.PI / count)
  return Array.from({ length: count }, (_, i) => {
    const k = Math.sin(ring * 12.9 + i * 78.2) * 43.7
    const odd = k - Math.floor(k)
    const a = ring * 0.37 + (i * Math.PI * 2) / count
    return {
      ring,
      r: size * (0.95 + 0.1 * odd),
      pos: [
        radius * Math.sin(a) + 0.008 * (odd - 0.5),
        0.072 + ring * layer + 0.008 * odd,
        radius * Math.cos(a) + 0.008 * (0.5 - odd),
      ] as Point,
    }
  })
})
// Which part of the gesture lays the balls of one ring down.
export const laid = (progress: number) => Math.min(1, Math.max(0, (progress - 0.4) / 0.32))
// How many balls lie there while a hand is still busy with the top ring.
export function heap(level: number, progress?: number) {
  const done = Math.min(level, lumiFull)
  const until = (n: number) => rings.slice(0, n).reduce((a, b) => a + b, 0)
  if (progress === undefined || progress < 0.4 || level > lumiFull) return until(done)
  return until(done - 1) + Math.ceil(laid(progress) * rings[done - 1])
}
