import {
  coast,
  farms,
  lanes,
  northCoast,
  northLimit,
  road,
  headland,
  island,
  landing,
  summit,
  signal,
  paths,
  cove,
  radius,
  waterLimit,
  forestCabin,
  mire,
  mireEdge,
  ramps,
  route,
  type XZ,
} from './region.ts'
import { houses } from './village.ts'
import { graves } from './graveyard.ts'
import type { Errand } from './errands.ts'
import { homes, snow } from './grounds.ts'
import type { View } from './world/scene.ts'

// The sheet reaches from the western slope to the church of Koskela.
const reach = 206,
  middle = 55
export function survey(
  canvas: HTMLCanvasElement,
  v?: Pick<View, 'x' | 'z' | 'yaw'> & Partial<Pick<View, 'sled' | 'mode'>>,
  goals: readonly Errand[] = [],
) {
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(canvas.width, canvas.height) / (2 * reach),
    extent = (canvas.height * 0.5) / scale,
    edgeX = Math.ceil((canvas.width * 0.5) / scale)
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - middle * scale, canvas.height / 2)
  ctx.fillStyle = '#102637'
  ctx.fillRect(middle - edgeX, -extent, 2 * edgeX, 2 * extent)
  ctx.lineCap = ctx.lineJoin = 'round'
  function line(points: readonly XZ[], ink: string, w = 0.4) {
    ctx.strokeStyle = ink
    ctx.lineWidth = w
    ctx.beginPath()
    for (const [x, z] of points) ctx.lineTo(x, z)
    ctx.stroke()
  }
  function label(t: string, x: number, z: number, ink = '#ffefcf', size = 5.1) {
    ctx.font = '650 ' + size * 1.3 + 'px Manrope Variable'
    ctx.textAlign = 'center'
    ctx.lineWidth = 1.46
    ctx.strokeStyle = '#112939'
    ctx.strokeText(t, x, z)
    ctx.fillStyle = ink
    ctx.fillText(t, x, z)
  }
  const coastLine: XZ[] = Array.from({ length: 4 * edgeX + 1 }, (_, i) => [
    middle + i * 0.5 - edgeX,
    coast(middle + i * 0.5 - edgeX),
  ])
  line([...coastLine, [middle + edgeX, extent], [middle - edgeX, extent]], '#78b2b9', 0.68)
  ctx.fillStyle = '#203b40'
  ctx.fill()
  // The lake ends in the north and in a bay before the village.
  const north: XZ[] = Array.from({ length: 2 * edgeX + 1 }, (_, i) => [middle + i - edgeX, northCoast(middle + i - edgeX)])
  line([[middle - edgeX, -extent], ...north, [middle + edgeX, -extent]], '#78b2b9', 0.68)
  ctx.fill()
  const bay: XZ[] = Array.from({ length: 170 }, (_, i) => [153 + 9 * Math.sin((i - 176) * 0.045 + 1.3) + 4 * Math.sin((i - 176) * 0.13), i - 176])
  ctx.beginPath()
  for (const [x, z] of [[middle + edgeX, -extent], ...bay, [153, 0], [middle + edgeX, 0]] as XZ[]) ctx.lineTo(x, z)
  ctx.fill()
  line(bay, '#78b2b9', 0.68)
  ctx.beginPath()
  ctx.ellipse(island.x, island.z, island.rx, island.rz, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  // Contours are generated from the same height field as the walk.
  ctx.beginPath()
  for (let z = -31; z < extent; z += 1.6) {
    let a = snow(middle - edgeX, z),
      b = snow(middle - edgeX, z + 1.6)
    for (let x = middle - edgeX; x < middle + edgeX; x += 1.6) {
      const c = snow(x + 1.6, z),
        d = snow(x + 1.6, z + 1.6)
      const k = Math.ceil(Math.min(a, b, c, d) / 1.5) * 1.5
      if (k > 0 && Math.max(a, b, c, d) > k) {
        let first = true
        function cut(u: number, v: number) {
          if (first) ctx.moveTo(x + 1.6 * u, z + 1.6 * v)
          else ctx.lineTo(x + 1.6 * u, z + 1.6 * v)
          first = !first
        }
        if (a < k !== b < k) cut(0, (k - a) / (b - a))
        if (a < k !== c < k) cut((k - a) / (c - a), 0)
        if (b < k !== d < k) cut((k - b) / (d - b), 1)
        if (c < k !== d < k) cut(1, (k - c) / (d - c))
      }
      a = c
      b = d
    }
  }
  ctx.lineWidth = 0.26
  ctx.strokeStyle = '#93c2aa38'
  ctx.stroke()
  for (let i = 0; i < 311; i++) {
    const x = radius * Math.sin(i * 377.61),
      z = radius * Math.cos(31.77 * i)
    if (z < coast(x) - 3 && Math.hypot(x - island.x, z - island.z) > 15)
      line(
        [
          [x, z],
          [x + 2.65, z],
        ],
        '#ace9ff31',
        0.35,
      )
    if (z > coast(x) + 4 && Math.hypot(x, z) < radius && Math.abs(x) > 20) {
      line(
        [
          [x - 1.06, z],
          [x, z - 2.8],
          [x + 1.06, z],
          [x - 1.06, z],
        ],
        '#adcac447',
        0.31,
      )
      line(
        [
          [x, z],
          [x, z + 1],
        ],
        '#adcac447',
        0.33,
      )
    }
  }
  ctx.setLineDash([0.7, 1.73])
  const edge: XZ[] = []
  for (let x = -radius; x <= radius; x++) {
    const z = Math.sqrt(Math.max(0, radius * radius - x * x))
    if (z >= coast(x) && Math.abs(x) <= radius) edge.push([x, z])
  }
  line(edge, '#e6efe357')
  line(
    [
      [-waterLimit, coast(-waterLimit)],
      [-waterLimit, -northLimit],
      [waterLimit, -northLimit],
      [waterLimit, coast(waterLimit)],
    ],
    '#b4eff94f',
  )
  line(
    [
      [-10.25, -14],
      [-10.25, landing.z - 2],
    ],
    '#96d6fc',
    0.68,
  )
  ctx.setLineDash([])
  // Short dashes stand for wet ground on Finnish maps.
  for (let z = mire.z - mire.long; z < mire.z + mire.long; z += 3)
    for (let x = mire.x - mire.long; x < mire.x + mire.long; x += 5.2) {
      const at = x + (Math.round(z / 3) % 2 ? 2.6 : 0)
      if (mireEdge(at, z) < 0.86 && mireEdge(at + 3, z) < 0.86)
        line(
          [
            [at, z],
            [at + 3, z],
          ],
          '#9fd2e07a',
          0.42,
        )
    }
  for (const path of lanes) line(path, '#e8e2cf', 0.7)
  for (const path of road) {
    line(path, '#132c31', 4.2)
    line(path, '#e8e2cf', 2.5)
  }
  for (const path of paths) {
    line(path, '#132c31', 1.79)
    line(path, '#f5be75', 0.74)
  }
  // The groomed trails are broad and easy to follow at a glance.
  for (const path of route) line(path, '#132c31', 3.1)
  for (const path of route) line(path, '#f08c68', 1.9)
  ctx.setLineDash([2.6, 2.6])
  for (const path of route) line(path, '#ffe3d2', 0.42)
  ctx.setLineDash([])
  ctx.fillStyle = '#f08c68'
  for (const { x, z, yaw } of ramps) {
    const s = 2.7 * Math.sin(yaw),
      c = 2.7 * Math.cos(yaw)
    ctx.beginPath()
    ctx.moveTo(x - s, z - c)
    ctx.lineTo(x + s * 0.7 + c * 0.7, z + c * 0.7 - s * 0.7)
    ctx.lineTo(x + s * 0.7 - c * 0.7, z + c * 0.7 + s * 0.7)
    ctx.fill()
  }
  line(
    [
      [49, 2],
      [49, -10],
    ],
    '#f5be75',
    1.41,
  )
  line(
    [
      [-8.2, -6],
      [-8.2, -14],
    ],
    '#f5be75',
    1.41,
  )
  line(
    [
      [landing.x, landing.z - 7],
      [landing.x, landing.z + 1],
    ],
    '#f5be75',
    1.41,
  )
  line(
    [
      [-4, 11],
      [4, 4],
    ],
    '#f5be75',
    0.82,
  )
  for (const h of houses) {
    const side = h.turn % 2 === 1,
      w = side ? h.d : h.w,
      d = side ? h.w : h.d
    ctx.fillStyle = h.kind === 'barn' ? '#b99c73' : '#ffe4b3'
    ctx.fillRect(h.x - w / 2, h.z - d / 2, w, d)
  }
  ctx.fillStyle = '#ffe4b3'
  ctx.fillRect(0.8, -2.8, 6.4, 5.6)
  ctx.fillRect(homes.sauna.x - 2.2, homes.sauna.z - 1.8, 4.4, 3.6)
  ctx.fillRect(
    forestCabin.x - forestCabin.w / 2,
    forestCabin.z - forestCabin.d / 2,
    forestCabin.w,
    forestCabin.d,
  )
  // The candles in the churchyard.
  ctx.fillStyle = '#ffb765'
  for (const { x, z } of graves) ctx.fillRect(x - 0.4, z - 0.4, 0.8, 0.8)
  for (const { x, z } of [headland, summit, signal, { x: cove.x, z: -9.19 }]) {
    ctx.beginPath()
    ctx.arc(x, z, 1.69, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x, z, 2.62, 0, Math.PI * 2)
    ctx.strokeStyle = '#fff1d484'
    ctx.lineWidth = 0.38
    ctx.stroke()
  }
  label('Leuchtfeuerinsel', 32, island.z + 2)
  label('KOSKELA', 208, 86, '#ffefcf', 6)
  label('Niemelä', farms[0].x, farms[0].z - 9)
  label('Aho', farms[1].x - 12, farms[1].z + 2)
  label('Rantala', farms[2].x + 4, farms[2].z - 9)
  label('Kap', -45, -21)
  label('Ostbucht', 51, -15)
  label('Hütte', 9, -7)
  label('Höhe', 12, 62)
  label('Kaarna', forestCabin.x, forestCabin.z + 8)
  label('Moor', mire.x + 13, mire.z + 3, '#a9d5e0', 4.4)
  ctx.fillStyle = '#ffd98f'
  ctx.beginPath()
  ctx.arc(118.2, 31, 1.5, 0, 2 * Math.PI)
  ctx.fill()
  label('Tähti', 127, 36, '#ffe3ac', 4)
  label('S E E', 30, -66, '#96ccdd', 5.6)
  label('N', 76, -73, '#dfefeb', 4.2)
  line(
    [
      [73, -62],
      [76, -70],
      [79, -62],
      [76, -64],
      [73, -62],
    ],
    '#dfefeb',
    0.51,
  )
  line(
    [
      [-81, 81],
      [-81, 83],
      [-61, 83],
      [-61, 81],
    ],
    '#faeeda',
    0.46,
  )
  label('20 m', -71, 78, '#faeeda', 4.3)
  // The sheet below the small map carries nothing that moves.
  if (!v) return
  if (v.sled && v.mode !== 'ride') {
    const { x, z } = v.sled
    ctx.fillStyle = '#e5452f'
    ctx.strokeStyle = '#ffe5bc'
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.arc(x, z, 2.18, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    label('Schneemobil', Math.max(-120, Math.min(236, x)), z > 108 ? z - 5 : z + 6, '#ffd2ad', 3.97)
  }
  // A pin with a little parcel marks everybody who waits for something.
  for (const { place } of goals) {
    const [x, z] = [place[0], place[1] - 13]
    ctx.fillStyle = '#c8402f'
    ctx.strokeStyle = '#fff1d4'
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(x, z + 13)
    ctx.lineTo(x - 5.6, z + 4.4)
    ctx.arc(x, z, 7.1, Math.PI * 0.79, Math.PI * 2.21)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff1d4'
    ctx.fillRect(x - 3.7, z - 2.9, 7.4, 5.8)
    line([[x, z - 2.9], [x, z + 2.9]], '#c8402f', 1.1)
    line([[x - 3.7, z], [x + 3.7, z]], '#c8402f', 1.1)
  }
  ctx.save()
  ctx.translate(v.x, v.z)
  ctx.rotate(-v.yaw)
  line(
    [
      [0, -4.35],
      [2.91, 3.18],
      [0, 2],
      [-2.91, 3.18],
      [0, -4.35],
    ],
    '#081e2a',
    1.61,
  )
  ctx.fillStyle = '#9dffda'
  ctx.fill()
  ctx.restore()
}
