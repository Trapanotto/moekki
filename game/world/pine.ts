import { DataTexture, SRGBColorSpace } from '../engine/index.ts'
import { sequence, tau } from './kit.ts'

// Scots pine seen from the side: a bare, slightly crooked stem, amber bark
// towards the top and flat, snow-laden clouds of needles. Four individuals
// share the sheet. The colour is bled under the cut-out so that the small
// mip levels keep their pale snow instead of picking up a black fringe.
export function pineSheet() {
  const w = 1536,
    h = 768,
    cell = w / 4
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.lineCap = 'round'
  for (const tree of [0, 1, 2, 3]) {
    const r = sequence(9177 + tree * 511)
    const mid = cell * (tree + 0.5)
    const sway = (u: number) =>
      mid + (tree % 2 ? -1 : 1) * (13 * Math.sin(u * 3.1) + 7 * Math.sin(u * 7.3 + tree)) * u
    const at = (u: number) => h - 4 - u * (h - 46)
    for (let i = 0; i < 90; i++) {
      const u = i / 90
      const hue = u < 0.34 ? [92, 82, 78] : [150 - 24 * r(), 98 - 14 * r(), 66]
      c.strokeStyle = `rgb(${hue.map(Math.round).join()})`
      c.lineWidth = 15 * (1 - u) ** 0.8 + 2
      c.beginPath()
      c.moveTo(sway(u), at(u))
      c.lineTo(sway(u + 0.014), at(u + 0.014))
      c.stroke()
      // The windward side of the stem carries a thin line of rime.
      c.strokeStyle = '#c5d0e08c'
      c.lineWidth = 2.6 * (1 - u)
      c.beginPath()
      c.moveTo(sway(u) - 5.4 * (1 - u), at(u))
      c.lineTo(sway(u + 0.014) - 5.4 * (1 - u), at(u + 0.014))
      c.stroke()
    }
    const first = [0.52, 0.4, 0.6, 0.34][tree]
    const thin = tree % 2 ? 1 : -1
    const clumps: number[][] = []
    for (let i = 0; i < 32; i++) {
      const f = i / 31
      // Whorls crowd together and leave gaps of sky between them.
      const u = first + (0.985 - first) * (f ** 0.86 + 0.034 * Math.sin(f * 19 + tree * 2.1))
      const side = i % 2 ? 1 : -1
      const spread = (0.16 + 0.84 * (1 - f) ** 0.7 * Math.min(1, 0.45 + 3 * f)) * cell * 0.43
      const reach = side * spread * (0.3 + 0.72 * r()) * (side === thin ? 0.62 : 1)
      const x = sway(u) + reach,
        y = at(u) - Math.abs(reach) * (0.06 + 0.26 * f) + 12 * (r() - 0.5)
      c.strokeStyle = '#6a5144'
      c.lineWidth = 4.3 * (1 - f) + 1.3
      c.beginPath()
      c.moveTo(sway(u), at(u))
      c.quadraticCurveTo(sway(u) + reach * 0.5, at(u) + 4, x, y + 5)
      c.stroke()
      clumps.push([x, y, 14 + 13 * r() + 10 * (1 - f)])
      if (Math.abs(reach) > 56) clumps.push([sway(u) + reach * 0.52, y + 6, 12 + 11 * r()])
    }
    for (const [x, y, size] of clumps) {
      for (let k = 0; k < size * 9; k++) {
        const a = r() * tau,
          d = Math.sqrt(r())
        const px = x + Math.cos(a) * d * size * 1.22,
          py = y + Math.sin(a) * d * size * 0.74
        const tone = 0.62 + 0.62 * r() - 0.25 * Math.sin(a) * d
        c.strokeStyle = `rgba(${[46, 64, 55].map((v) => Math.round(v * tone)).join()},.94)`
        c.lineWidth = 1.5
        const q = -Math.PI / 2 + (r() - 0.5) * 2.7
        c.beginPath()
        c.moveTo(px, py)
        c.lineTo(px + 9 * Math.cos(q), py + 8 * Math.sin(q))
        c.stroke()
      }
      // Snow rests on the upper half in broken pads with needles between.
      for (let k = 0; k < size * 1.7; k++) {
        const t = 2 * r() - 1
        const px = x + t * size * 1.16
        const top = y - size * 0.72 * Math.sqrt(1 - t * t)
        const tone = Math.round(188 + 42 * r())
        c.fillStyle = `rgba(${tone - 9},${tone},${Math.min(255, tone + 15)},.9)`
        c.beginPath()
        c.ellipse(px, top + r() ** 1.7 * size * 0.4, 3 + 5 * r(), 1.8 + 2.3 * r(), 0, 0, tau)
        c.fill()
      }
    }
  }
  const image = c.getImageData(0, 0, w, h).data
  const pixels = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        j = ((h - 1 - y) * w + x) * 4
      const a = image[i + 3]
      const back = [104, 117, 124]
      for (let k = 0; k < 3; k++) pixels[j + k] = a > 8 ? image[i + k] : back[k]
      pixels[j + 3] = a
    }
  const map = new DataTexture(pixels, w, h)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
