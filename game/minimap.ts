import { survey } from './survey.ts'
import type { Errand } from './errands.ts'
import type { View } from './world/scene.ts'

// The hiking map is drawn once as a sheet. The small map only slides it.
const across = 412,
  west = -151,
  detail = 3
// Metres from the middle of the small map to its rim.
export const range = 48
// Whatever lies beyond the rim is shown on it, in the right direction.
export function rimmed(dx: number, dz: number, limit: number): [number, number, boolean] {
  const far = Math.sqrt(dx * dx + dz * dz)
  return far > limit ? [(dx / far) * limit, (dz / far) * limit, true] : [dx, dz, false]
}
export function minimap(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let sheet: HTMLCanvasElement | undefined
  let last = '',
    next = 0
  return (v: View, goals: () => readonly Errand[], now: number) => {
    if (now < next) return
    next = now + 50
    const sled = v.sled && v.mode !== 'ride' ? v.sled : undefined
    const at = [v.x.toFixed(1), v.z.toFixed(1), v.yaw.toFixed(2), sled?.x.toFixed(1), sled?.z.toFixed(1)].join()
    const out = goals()
    const state = at + out.map((g) => g.place.join()).join('|')
    if (state === last) return
    last = state
    if (!sheet) {
      sheet = document.createElement('canvas')
      sheet.width = sheet.height = across * detail
      survey(sheet)
    }
    const size = canvas.width,
      half = size / 2,
      scale = half / range,
      reach = 2 * range * detail
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#102637'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(sheet, (v.x - range - west) * detail, (v.z - range + across / 2) * detail, reach, reach, 0, 0, size, size)
    ctx.translate(half, half)
    const dot = (x: number, z: number, r: number, ink: string) => {
      const [dx, dz, beyond] = rimmed((x - v.x) * scale, (z - v.z) * scale, half - size * 0.06)
      ctx.beginPath()
      ctx.arc(dx, dz, size * r * (beyond ? 0.75 : 1), 0, 2 * Math.PI)
      ctx.fillStyle = ink
      ctx.strokeStyle = '#fff1d4'
      ctx.lineWidth = size * 0.009
      ctx.fill()
      ctx.stroke()
    }
    if (sled) dot(sled.x, sled.z, 0.026, '#e5452f')
    for (const { place } of out) dot(place[0], place[1], 0.036, '#c8402f')
    ctx.rotate(-v.yaw)
    ctx.scale(size / 176, size / 176)
    ctx.beginPath()
    for (const [x, y] of [[0, -11], [7.4, 8], [0, 5], [-7.4, 8]]) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = '#9dffda'
    ctx.strokeStyle = '#081e2a'
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.fill()
  }
}
