import { SurfaceMaterial } from '../engine/index.ts'
import type { Batch, Palette } from './kit.ts'

// The potkukelkka: two springy steel runners, a slatted seat for the shopping
// and an upright to hold on to. The driver stands on the runners at z = 0 and
// looks along -z.
export const kick = { bar: [0, 1.07, -0.77] as const, half: 0.235, track: 0.2, deck: 0.035 }
export const lacquer = (color: string) => new SurfaceMaterial({ color, roughness: 0.36 })
export function kickSled(b: Batch, p: Palette, paint: SurfaceMaterial) {
  const { track } = kick
  const [, top, front] = kick.bar
  for (const s of [-1, 1]) {
    const x = s * track
    // A flat strip on edge, straight on the snow and curled up in front.
    const line: [number, number][] = [[0.62, 0.012]]
    for (let i = 0; i <= 14; i++) line.push([0.6 - i * 0.136, 0.012])
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * 1.75
      line.push([-1.304 - 0.21 * Math.sin(a), 0.012 + 0.21 * (1 - Math.cos(a))])
    }
    for (let i = 1; i < line.length; i++) {
      const [z0, y0] = line[i - 1],
        [z1, y1] = line[i]
      const long = Math.hypot(z1 - z0, y1 - y0)
      b.board(p.nickel, x, (y0 + y1) / 2, (z0 + z1) / 2, 0.009, 0.02, long + 0.004, 0.002, 0, Math.atan2(y1 - y0, -(z1 - z0)))
    }
    // Rubber treads for the feet.
    b.board(p.graphite, x, 0.028, 0.02, 0.05, 0.013, 0.34, 0.004)
    for (let i = 0; i < 8; i++) b.board(p.black, x, 0.036, -0.12 + i * 0.04, 0.046, 0.005, 0.012, 0.001)
    // Uprights lean forward from the runner to the bar, struts carry the seat.
    b.stick(paint, [x, 0.02, -0.42], [s * 0.19, top, front], 0.0155, 0.014, 14)
    b.stick(paint, [x, 0.02, -1.12], [s * 0.185, 0.44, -1.02], 0.0135, 0.0135, 12)
    b.stick(paint, [s * 0.193, 0.405, -0.497], [s * 0.185, 0.405, -1.05], 0.0125, 0.0125, 12)
    b.oval(p.nickel, x, 0.03, -0.42, 0.018, 0.012, 0.026, 10)
    b.oval(p.nickel, x, 0.03, -1.12, 0.018, 0.012, 0.026, 10)
    b.pole(p.graphite, s * 0.255, top, front, 0.0175, 0.095, 0, Math.PI / 2, 0.0175, 16)
  }
  // A little bell of brass sits beside the right fist.
  b.oval(p.brass, 0.13, top + 0.034, front, 0.026, 0.021, 0.026, 18)
  b.pole(p.brass, 0.13, top + 0.016, front, 0.029, 0.005, 0, 0, 0.029, 18)
  b.stick(p.nickel, [0.13, top + 0.012, front + 0.02], [0.168, top + 0.022, front + 0.045], 0.0035, 0.0035, 8)
  b.pole(paint, 0, top, front, 0.014, 0.52, 0, Math.PI / 2, 0.014, 16)
  b.stick(paint, [-0.193, 0.72, -0.645], [0.193, 0.72, -0.645], 0.011, 0.011, 12)
  for (const z of [-0.5, -1.04]) b.stick(paint, [-0.19, 0.405, z], [0.19, 0.405, z], 0.011, 0.011, 12)
  for (let i = 0; i < 6; i++) b.board(p.ash, 0, 0.432, -0.53 - i * 0.098, 0.43, 0.018, 0.078, 0.006)
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.pole(p.nickel, s * 0.185, 0.442, -0.53 - i * 0.098, 0.005, 0.003, 0, 0, 0.005, 10)
}
