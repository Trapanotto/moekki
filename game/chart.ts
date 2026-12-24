import { pasture } from './reindeer.ts'
import { clamp, dockX, homes, pitX, pitZ, shore, chopX, chopZ } from './grounds.ts'
import type { View } from './world/scene.ts'

// Draw only when the journal opens. Map and walking share the same coordinate system.
export function chart(canvas: HTMLCanvasElement, player: View) {
  const ctx = canvas.getContext('2d')!
  const ink = '#faecd3',
    blue = '#afd8f2',
    sea = '#8ac6ce'
  ctx.resetTransform()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.scale(24, 24)
  ctx.translate(17, 18)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 0.067
  ctx.strokeStyle = blue
  ctx.beginPath()
  for (let x = -17; x <= 16; x += 0.125) ctx.lineTo(x, shore(x))
  ctx.stroke()
  ctx.lineTo(16, -18)
  ctx.lineTo(-17, -18)
  ctx.closePath()
  ctx.fillStyle = '#5dc7df23'
  ctx.fill()
  function line(x: number, z: number, a: number, b: number) {
    ctx.beginPath()
    ctx.moveTo(x, z)
    ctx.lineTo(a, b)
    ctx.stroke()
  }
  function text(label: string, x: number, z: number, color = ink, sz = 1.03) {
    ctx.textAlign = 'center'
    ctx.font = '600 ' + sz + 'px Manrope Variable'
    ctx.fillStyle = color
    ctx.fillText(label, x, z)
  }
  for (let i = 0; i < 77; i++) {
    const x = Math.sin(i * 523.1) * 16,
      z = -17 + i * 0.11
    if ((x > -13 && x < -6) || z > shore(x) - 0.9) continue
    ctx.strokeStyle = '#a6e5ff36'
    line(x, z, x + 0.67, z)
  }
  for (let i = 0; i < 96; i++) {
    const x = 15 * Math.sin(i * 52),
      z = 14 * Math.cos(i * 27) + 2
    if (
      z < shore(x) + 2.8 ||
      (Math.abs(x) < 10 && z < 10) ||
      (Math.abs(x + 2) < 7 && z > 7) ||
      (x > 10 && z > 9)
    )
      continue
    ctx.strokeStyle = '#b1c5c75e'
    line(x, z - 0.74, x, z + 0.41)
    for (const side of [-1, 1]) {
      line(x, z - 0.74, x + 0.3 * side, z - 0.25)
      line(x, z - 0.35, x + 0.42 * side, z + 0.16)
    }
  }
  ctx.strokeStyle = ink
  ctx.fillStyle = '#ffcf802b'
  for (const h of Object.values(homes)) {
    ctx.fillRect(h.x - h.w / 2, h.z - h.d / 2, h.w, h.d)
    ctx.strokeRect(h.x - h.w / 2, h.z - h.d / 2, h.w, h.d)
    const door = h.x + h.door
    line(door - 0.67, h.z + h.d / 2 + 0.28, door + 0.67, h.z + h.d / 2 + 0.28)
  }
  text('Hütte', homes.cabin.x, 0.55)
  text('Radio', 4, -1.09, blue, 0.83)
  text('Rentierpfad', pasture.x, pasture.z + 0.36, ink, 0.98)
  ctx.strokeStyle = '#b8e1eb80'
  ctx.setLineDash([0.14, 0.27])
  ctx.beginPath()
  ctx.ellipse(pasture.x, pasture.z, 3.96, 1.65, 0, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = ink
  text('Sauna', homes.sauna.x, homes.sauna.z + 0.35)
  ctx.strokeRect(dockX - 1.05, -14, 2.1, 8.24)
  for (let j = 1; j < 22; j++) line(dockX - 1, -14 + 0.365 * j, dockX + 1, -14 + 0.365 * j)
  text('Steg · Angeln', dockX, -14.93)
  text('S E E', 4, -14, sea, 1.28)
  ctx.beginPath()
  ctx.ellipse(dockX - 2.12, -12.71, 0.45, 1.32, 0, 0, 2 * Math.PI)
  ctx.stroke()
  text('Boot', -12.97, -12.42, blue, 0.91)
  text('Wasser', -13.21, -9.88, blue, 0.91)
  line(-11.22, -10.26, dockX - 0.8, -10.26)
  text('Feuer & Kaffee', -5.32, 3.95)
  text('Hackklotz', chopX + 2.27, chopZ + 2.25)
  ctx.beginPath()
  ctx.arc(pitX, pitZ, 0.84, 0, 2 * Math.PI)
  ctx.stroke()
  line(pitX - 0.39, pitZ + 0.4, pitX + 0.39, pitZ - 0.39)
  line(pitX + 0.39, pitZ + 0.4, pitX - 0.39, pitZ - 0.39)
  ctx.strokeRect(chopX - 0.44, chopZ - 0.44, 0.88, 0.88)
  ctx.setLineDash([0.13, 0.36])
  ctx.beginPath()
  ctx.moveTo(-4.55, 14.55)
  ctx.quadraticCurveTo(-1, 9, 0, 8.5)
  ctx.quadraticCurveTo(4, 9, 4, 3.66)
  ctx.moveTo(-3, 12)
  ctx.lineTo(-2.22, 5)
  ctx.moveTo(-1.59, 2.4)
  ctx.lineTo(-1.37, -1.88)
  ctx.moveTo(-3, 12)
  ctx.quadraticCurveTo(-5.9, 7, -6, 2)
  ctx.quadraticCurveTo(-7, -1, -8.1, -5.1)
  ctx.moveTo(-6, 2)
  ctx.lineTo(homes.sauna.x, 1.6)
  ctx.stroke()
  ctx.setLineDash([])
  text('N', 12.49, 12.3, ink, 0.9)
  line(12.5, 13, 12.5, 15.7)
  line(12.5, 13, 13, 14.35)
  line(12.5, 13, 12, 14.35)
  if (player.sled && player.mode !== 'ride') {
    const { x, z } = player.sled
    if (Math.abs(x) < 15.71 && Math.abs(z) < 16.72) {
      ctx.fillStyle = '#e5452f'
      ctx.strokeStyle = '#ffedbf'
      ctx.beginPath()
      ctx.arc(x, z, 0.49, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
      text('Schneemobil', clamp(x, -12, 12), z > 14 ? z - 1.12 : z + 1.46, '#ffd2ad', 0.93)
    }
  }
  ctx.save()
  ctx.translate(clamp(player.x, -15.5, 14.5), clamp(player.z, -16.65, 16.1))
  ctx.rotate(-player.yaw)
  ctx.fillStyle = '#a8ffdb'
  ctx.strokeStyle = '#142a34'
  ctx.lineWidth = 0.16
  ctx.beginPath()
  ctx.moveTo(0, -1.07)
  ctx.lineTo(0.69, 0.74)
  ctx.lineTo(0, 0.43)
  ctx.lineTo(-0.69, 0.74)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
