import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  FrontSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  UnlitMaterial,
  SurfaceMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  within,
} from '../engine/index.ts'
import { Batch, glow, glows, half, light, painted, random, sequence, tau, type Palette } from './kit.ts'
import { corners, course, joinery, timber } from './joinery.ts'
import { durations, envelope, grasp, smooth, type Gesture } from '../gesture.ts'
import { homes, parlourX, type Point } from '../grounds.ts'
import { parlour } from './parlour.ts'
import type { Door, Evening } from '../evening.ts'
import { roofSnow } from './roofsnow.ts'
import { drift, entry } from './porch.ts'
import { glassSurface } from './glass.ts'
import { winter } from '../almanac.ts'
import { icicle } from './icicle.ts'
import { downlight } from './lighting.ts'
import { firebox, pailLevel, saunaFurniture, stove } from './steamroom.ts'
import { curtain } from './textiles.ts'
import { interior } from './cottage.ts'
import { flames, lantern, vapor } from './hearth.ts'

// Where the bowl of the ladle is and how far it is tipped.
function scoop(elapsed: number, water: number): [number, number, number, number] {
  const arc = envelope((elapsed - 0.225) / 1.265, 0.229, 0.539)
  const lift = envelope((elapsed - 0.153) / 1.337, 0.249, 0.63)
  const dip = envelope(elapsed / 0.318, 0.361, 0.516)
  const tilt = envelope((elapsed - 0.292) / 0.785, 0.32, 0.713)
  return [
    -0.316 - 0.885 * arc,
    1.265 + 0.412 * lift - (0.041 + 0.075 * (3 - water)) * dip,
    -1.27 + 0.65 * arc,
    0.32 * dip - 0.196 * arc - 1.101 * tilt,
  ]
}
function glazing(sauna: boolean) {
  // The yard was planted with the numbers an older window picture drew.
  for (let i = 0; i < 47520; i++) random()
  // The far wall of a lit room. The glass shifts it against the frame.
  const tex = painted(512, 256, (c) => {
    const r = sequence(3307)
    if (sauna) {
      // Dark panelling, two pale benches and one small lamp in the ceiling.
      c.fillStyle = '#3a2012'
      c.fillRect(0, 0, 512, 256)
      for (let y = 18; y < 256; y += 14) {
        c.fillStyle = `rgba(${r() < 0.5 ? '120,74,42' : '22,10,5'},${0.1 + 0.2 * r()})`
        c.fillRect(0, y, 512, 12)
        c.fillStyle = 'rgba(12,5,2,.6)'
        c.fillRect(0, y + 12, 512, 2)
      }
      c.fillStyle = '#1b0d06'
      c.fillRect(0, 0, 512, 20)
      for (const [x, y, w] of [
        [40, 132, 330],
        [90, 176, 350],
      ]) {
        c.fillStyle = 'rgba(10,4,2,.7)'
        c.fillRect(x, y + 9, w, 34)
        for (let k = 0; k < 3; k++) {
          c.fillStyle = `rgb(${150 + 24 * r()},${98 + 14 * r()},56)`
          c.fillRect(x, y + k * 3.4, w, 2.4)
        }
      }
      c.globalCompositeOperation = 'lighter'
      const glow = c.createRadialGradient(262, 40, 4, 262, 70, 170)
      glow.addColorStop(0, 'rgba(255,190,110,.6)')
      glow.addColorStop(0.3, 'rgba(210,120,54,.3)')
      glow.addColorStop(1, 'rgba(120,50,14,0)')
      c.fillStyle = glow
      c.fillRect(0, 0, 512, 256)
      c.globalCompositeOperation = 'source-over'
      return
    }
    const wall = c.createLinearGradient(0, 0, 0, 256)
    wall.addColorStop(0, '#54240f')
    wall.addColorStop(0.24, '#a9612c')
    wall.addColorStop(0.68, '#9a5526')
    wall.addColorStop(1, '#341708')
    c.fillStyle = wall
    c.fillRect(0, 0, 512, 256)
    for (let y = 30; y < 214; y += 15) {
      c.fillStyle = `rgba(48,18,6,${0.22 + 0.16 * r()})`
      c.fillRect(0, y, 512, 2)
      c.fillStyle = `rgba(${r() < 0.5 ? '255,190,120' : '60,24,8'},${0.09 * r()})`
      c.fillRect(0, y + 2, 512, 13)
    }
    // Beams under the ceiling, a shelf with crockery, a picture, a door.
    c.fillStyle = '#2b1107'
    for (const x of [36, 168, 300, 432]) c.fillRect(x, 0, 24, 27)
    c.fillRect(0, 24, 512, 5)
    c.fillRect(52, 122, 116, 5)
    for (let x = 60; x < 158; x += 9 + 7 * r()) {
      const h = 9 + 17 * r()
      c.fillStyle = r() < 0.6 ? '#3b1a0c' : '#7d5a3a'
      c.fillRect(x, 122 - h, 5 + 5 * r(), h)
    }
    c.fillStyle = '#3a1a0b'
    c.fillRect(330, 82, 54, 42)
    c.fillStyle = '#c79a63'
    c.fillRect(335, 87, 44, 32)
    c.fillStyle = '#5a4431'
    c.fillRect(335, 105, 44, 14)
    c.fillStyle = 'rgba(40,16,6,.72)'
    c.fillRect(440, 70, 60, 186)
    c.fillStyle = 'rgba(30,12,6,.86)'
    c.fillRect(0, 214, 512, 42)
    c.fillRect(196, 178, 108, 9)
    for (const x of [202, 292]) c.fillRect(x, 184, 7, 50)
    // The pendant lights the wall behind it and leaves the corners dim.
    c.globalCompositeOperation = 'lighter'
    const pool = c.createRadialGradient(250, 92, 3, 250, 100, 190)
    pool.addColorStop(0, 'rgba(255,214,140,.95)')
    pool.addColorStop(0.12, 'rgba(255,180,96,.55)')
    pool.addColorStop(0.45, 'rgba(210,112,44,.24)')
    pool.addColorStop(1, 'rgba(120,50,14,0)')
    c.fillStyle = pool
    c.fillRect(0, 0, 512, 256)
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#2b1107'
    c.fillRect(249, 24, 2, 46)
    c.beginPath()
    c.moveTo(243, 70)
    c.lineTo(257, 70)
    c.lineTo(270, 86)
    c.lineTo(230, 86)
    c.fill()
    c.fillStyle = '#fff1cb'
    c.beginPath()
    c.ellipse(250, 88, 11, 6, 0, 0, Math.PI * 2)
    c.fill()
  })
  return new UnlitMaterial({
    map: tex,
    transparent: true,
    opacity: 0.72,
    color: sauna ? new Color(1.7, 1.2, 0.84) : new Color(2.92, 1.94, 1.21),
    side: FrontSide,
    depthWrite: false,
  })
}
export function lodge(scene: Scene, p: Palette, id: Door) {
  const sauna = id === 'sauna'
  const { x, z, h, w, d, floor, door: entrance } = homes[id]
  const base = new Group()
  base.position.set(x + entrance, floor, z)
  scene.add(base)
  // Walls, floor and roof are drawn around the ridge, the rest from the door.
  const mid = -entrance
  const shell = new Batch()
  const b = new Batch(),
    a = w / 2,
    f = d / 2
  const cladding = sauna ? p.dark : p.red
  const siding = timber(cladding, true)
  const panels = sauna ? [timber(p.smoked), timber(p.smokedLight)] : [timber(p.pine), timber(p.ash)]
  const rnd = sequence(sauna ? 814 : 742)
  const strips = sauna ? 20 : 18
  // Adjacent boards occlude the rounded lips of each horizontal joint.
  // Without this, a polished bevel catches a full ceiling reflection in
  // a subpixel strip, producing dotted lines of light across the walls.
  const seam = { value: new Vector2(floor, h / strips) }
  for (const panel of panels) {
    const wood = panel.customize
    panel.customize = (shader) => {
      wood(shader)
      shader.uniforms.seam = seam
    }
  }
  const pane = glazing(sauna)
  const icy = sequence(sauna ? 5519 : 5503)
  const condensation = glassSurface(pane, id)
  const slope = 0.57,
    peak = h + slope * a
  const walls = new Batch()
  // Each facade is built with actual openings for its glass and entrance.
  for (let side = 0; side < 4; side++) {
    const row = new Batch(),
      front = side === 0,
      span = side % 2 ? f : a
    const windows = front
      ? sauna
        ? [1.35]
        : [-1.87, 1.87, parlourX]
      : side === 2
        ? sauna
          ? [0]
          : [0, parlourX]
        : sauna
          ? side === 1
            ? []
            : [0.24]
          : [-0.15]
    // Openings are given from the door. The back wall runs the other way.
    const along = (v: number) => (side % 2 ? v : side ? mid - v : v - mid)
    const openings = windows.map(along)
    const ww = sauna ? (front ? 0.88 : side === 2 ? 1.72 : 1.15) : front ? 1.44 : 1.72
    const sill = sauna ? 0.96 : 0.84,
      head = sauna ? 2.064 : 2.17
    for (let j = 0; j < strips; j++) {
      const height = h / strips,
        y = (j + 0.5) * height
      const holes = openings.filter(() => y > sill && y < head).map((v) => [v - ww / 2, v + ww / 2])
      if (front && y < 2.17) holes.push([-0.62 - mid, 0.62 - mid])
      holes.sort((u, v) => u[0] - v[0])
      let at = -span - 0.08
      for (const [l, r] of [...holes, [span + 0.08, span + 0.08]]) {
        if (l > at) {
          course(row, siding, (l + at) / 2, y, l - at, height, rnd)
          // Overlap the dark backing vertically behind the recessed seam.
          // Keep the exact horizontal cut so doors and glazing remain open.
          row.box(p.black, (l + at) / 2, y, -0.076, l - at, height + 0.007, 0.019)
          const panel = panels[j % (sauna ? 4 : 5) ? 0 : 1]
          row.board(panel, (l + at) / 2, y, -0.103, l - at, height - 0.001, 0.035, 0.003)
        }
        at = r
      }
    }
    for (const k of openings) {
      const mid = (sill + head) / 2,
        H = head - sill
      row.add(new PlaneGeometry(ww, H), pane, k, mid, 0.045)
      if (!sauna) row.box(p.iron, k, mid, 0.02, ww, 0.037, 0.095)
      const frame = sauna ? p.graphite : p.smoked
      row.add(new PlaneGeometry(ww, H), condensation.glass, k, mid, 0.042)
      for (const sign of [-1, 1]) {
        row.board(frame, k + sign * (ww * 0.5 + 0.031), mid, -0.02, 0.088, H + 0.27, 0.277, 0.006)
        const trim = sauna && sign === 1 ? p.carbon : frame
        row.board(trim, k, mid + sign * (H * 0.5 + 0.031), -0.028, ww + 0.24, 0.143, 0.301, 0.006)
        row.board(p.carbon, k + sign * ww * 0.5, mid, 0.132, 0.045, H, 0.061)
        row.board(p.carbon, k, mid + sign * H * 0.5, 0.132, ww, 0.051, 0.061)
        const casing = p.ash
        const jamb = k + sign * (ww * 0.5 + 0.076)
        row.board(casing, jamb, mid, 0.119, 0.111, H + 0.082, 0.057, 0.008)
        row.board(casing, jamb + sign * 0.048, mid, 0.148, 0.016, H + 0.084, 0.015, 0.004)
        for (const y of [sill + 0.071, head - 0.069]) {
          row.pole(p.carbon, jamb, y, 0.149, 0.006, 0.006, half, 0, 0.005, 7)
        }
        if (!sauna || front) row.board(p.smoked, k + (sign * ww) / 6, mid, 0.056, 0.028, H, 0.074)
      }
      row.board(p.ash, k, head + 0.069, 0.127, ww + 0.334, 0.114, 0.057, 0.008)
      row.board(frame, k, head + 0.131, 0.167, ww + 0.399, 0.039, 0.152, 0.004, 0, 0.12)
      row.board(frame, k, sill - 0.125, 0.108, ww + 0.23, 0.084, 0.042)
      if (!sauna || front) row.board(p.smoked, k, mid, 0.053, ww, 0.034, 0.082)
      row.board(sauna ? p.ash : p.smoked, k, sill - 0.063, -0.066, ww + 0.321, 0.069, 0.52, 0.009)
      drift(row, p, k, sill - 0.032, 0.217, ww + 0.23, 0.117, 0.074, 0, 0, k + side)
      if (!sauna) {
        for (const sign of [-1, 1]) {
          curtain(row, p, k + sign * (ww * 0.5 + 0.043), mid + 0.0475, H + 0.131, -0.277, sign)
        }
        row.pole(p.brass, k, head + 0.12, -0.2, 0.018, ww + 0.22, 0, half)
      }
      // Keep the radiance parallel to the pane. A camera-facing sprite slices
      // through the cladding as the player walks along a wall.
      const halo = glow(base, 0, 0, 0, ww * 2.61, 0.285)
      const lightFilm = new UnlitMaterial({
        color: halo.material.color,
        map: halo.material.map,
        transparent: true,
        depthWrite: false,
        opacity: 0.24,
        blending: AdditiveBlending,
      })
      base.remove(halo)

      lightFilm.customize = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '/*pigment*/',
          'diffuseColor.a*=smoothstep(.75,4.8,length(vViewPosition));',
        )
      }
      row.add(new PlaneGeometry(ww * 2.61, H * 2.37), lightFilm, k, mid, 0.183)
    }
    // Logs, boards and frames of all four walls become one mesh per material.
    // The panes stay with their wall, since blended things are sorted.
    const place = new Matrix4()
      .makeRotationY(side * half)
      .setPosition(mid + Math.sin(side * half) * (side % 2 ? a : f), 0, Math.cos(side * half) * (side % 2 ? a : f))
    for (const [m, parts] of row.pieces) {
      if (m.transparent || !(m instanceof SurfaceMaterial)) continue
      for (const g of parts) g.applyMatrix4(place)
      walls.pieces.set(m, [...(walls.pieces.get(m) ?? []), ...parts])
      row.pieces.delete(m)
    }
    const wall = row.finish(base)
    wall.rotation.y = side * half
    wall.position.set(place.elements[12], 0, place.elements[14])
  }
  const sx = sauna ? -1.34 : -2.04,
    sz = sauna ? -0.9 : -1.78
  const top = sauna ? peak + 0.66 : 5.72
  walls.finish(base)
  corners(shell, p, a, f, h, strips)
  joinery(shell, p, a, f, h, [sx - mid, top, sz])
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      shell.box(p.light, s * a, h / 2, v * f, 0.141, h + 0.05, 0.141)
      if (v === 1) {
        shell.box(p.rail, s * (a - 0.18), h / 2, f + 1.1, 0.184, h, 0.184)
        shell.box(p.light, s * (a - 0.18), 0.11, f + 1.1, 0.22, 0.225, 0.22)
      }
    }
    for (let i = 0; i < Math.floor((a * slope) / 0.14); i++) {
      const span = a - ((i + 0.37) * 0.14) / slope
      shell.box(cladding, 0, h + 0.07 + 0.14 * i, s * f, span * 2, 0.137, 0.19)
    }
    shell.box(p.rail, 0, h - 0.015, s * f, w + 0.51, 0.2, 0.22)
  }
  shell.box(p.dark, 0, -0.34, 0.47, w, 0.49, d + 1.04)
  shell.box(p.rail, 0, -0.114, 0.6, w + 0.11, 0.19, d + 1.27)
  const count = Math.ceil((d + 1.24) / 0.2)
  for (let i = 0; i < count; i++) {
    const size = (d + 1.24) / count
    const zz = -f + (i + 0.5) * size
    if (!sauna || zz > f - 0.05)
      shell.board(
        zz > f ? p.smoked : i % 3 ? p.smokedLight : p.smoked,
        0,
        -0.036,
        zz,
        w + 0.05,
        0.071,
        size - 0.004,
        0.004,
      )
  }
  for (let i = 0; i < Math.floor(d / 0.113) + 1; i++) {
    shell.board(sauna ? p.carbon : p.smoked, 0, h - 0.096, -f + 0.051 + i * 0.113, w, 0.043, 0.111, 0.004)
  }
  for (const s of [-1, 1]) {
    shell.board(p.carbon, s * (a - 0.136), h - 0.128, 0, 0.059, 0.086, d - 0.2)
    shell.board(p.carbon, 0, h - 0.128, s * (f - 0.134), w - 0.269, 0.086, 0.054)
    shell.board(p.smoked, s * (a - 0.122), 0.055, 0, 0.046, 0.114, d - 0.2)
    shell.board(p.smoked, 0, 0.055, s * (-f + 0.122), w - 0.23, 0.114, 0.046)
  }
  shell.box(p.rail, 0, h - 0.115, f + 1.1, w + 0.44, 0.197, 0.178)
  shell.box(p.rail, 0, h, 0, w, 0.15, d)
  if (!sauna) {
    // A third post carries the long beam between the front windows.
    b.box(p.rail, 3.02, h / 2, f + 1.1, 0.184, h, 0.184)
    b.box(p.light, 3.02, 0.11, f + 1.1, 0.22, 0.225, 0.22)
    for (const s of [-1, 1])
      b.stick(p.rail, [3.02, h - 0.87, f + 1.1], [3.02 + s * 0.74, h - 0.13, f + 1.1], 0.075)
    // Exposed joists divide the long ceiling.
    for (const v of [-1.62, 1.18, 3.08]) b.board(p.smoked, v, h - 0.19, 0, 0.15, 0.17, d - 0.22, 0.012)
  }
  for (let j = 0; j < 2; j++)
    b.board(p.smoked, 0, -0.101 - j * 0.079, f + 1.35 + j * 0.232, 2.23 + j * 0.21, 0.133, 0.306, 0.013)
  for (const s of [-1, 1]) {
    b.box(p.light, 0.663 * s, 1.08, f, 0.136, 2.19, 0.297)
    b.box(p.dark, 0.591 * s, 1.08, f + 0.069, 0.042, 2.17, 0.238)
    shell.stick(p.rail, [(a - 0.18) * s, h - 0.87, f + 1.1], [(a - 1) * s, h - 0.13, f + 1.1], 0.085)
    const length = Math.hypot(a + 0.58, (a + 0.58) * slope),
      angle = -s * Math.atan(slope)
    const mx = (a + 0.58) * s * 0.5,
      my = peak - (a + 0.58) * slope * 0.5,
      depth = d + 2.14
    shell.box(p.dark, mx, my, 0.51, length + 0.06, 0.22, depth, 0, 0, angle)
    shell.box(p.light, mx, my - 0.034, f + 1.602, length + 0.22, 0.17, 0.09, 0, 0, angle)
    const blanket = roofSnow(length + 0.24, 0.43, depth + 0.31, s, s * 1.7 + w)
    shell.add(blanket, p.snow, mx, my + 0.261, 0.51, 0, 0, angle)
    // Meltwater gathers at a few low spots of the verge and along the eaves.
    // Its drops freeze in groups, the longest where the most water ran.
    const under = 0.034 + 0.085 * Math.hypot(1, slope)
    for (let i = 0; i < 65; i++) {
      const t = random() * (a + 0.56)
      const wet = Math.max(0, Math.sin(t * 5.3 + s) * 0.62 + Math.sin(t * 2.1 + s * 2) * 0.5)
      const len = 0.035 + (0.05 + 0.34 * wet) * random() ** 1.6
      icicle(shell, p, s * t, peak - t * slope - under, f + 1.6 + 0.02 * (random() - 0.5), len)
    }
    for (let i = 0; i < 46; i++) {
      const z = 0.51 + (icy() - 0.5) * (depth - 0.2)
      const wet = Math.max(0, Math.sin(z * 2.3 + s) * 0.6 + Math.sin(z * 0.9 + w) * 0.55)
      const len = 0.04 + (0.05 + 0.36 * wet) * icy() ** 1.5
      icicle(shell, p, s * (a + 0.585 - 0.02 * icy()), peak - (a + 0.57) * slope - under - 0.006, z, len)
    }
    if (!sauna) {
      const length = a + s * mid - 1.14,
        centre = s * (1.02 + length / 2)
      b.box(p.rail, centre, 0.88, f + 1.13, length, 0.112, 0.125)
      drift(b, p, centre + s * 0.01, 0.962, f + 1.13, length + 0.057, 0.095, 0.082, 0, 0, s)
      b.box(p.rail, s * 1.085, 0.54, f + 1.13, 0.14, 1.1, 0.14)
      for (let j = 0; j < Math.floor((length - 0.3) / 0.195); j++) b.box(p.pine, s * (1.25 + j * 0.195), 0.422, f + 1.13, 0.056, 0.83, 0.06)
      lantern(b, p, base, s * 1.085, 1.088, f + 1.13)
    }
  }
  // Small festoon bulbs under the eave.
  const halos: Point[] = []
  const bulbs = sauna ? 24 : 33,
    swags = sauna ? tau : 1.5 * tau
  for (let i = 0; i <= bulbs; i++) {
    const u = i / bulbs,
      dx = mid + (u - 0.5) * (w - 0.4),
      y = h - 0.245 - 0.147 * Math.abs(Math.sin(u * swags))
    if (i)
      b.stick(
        p.iron,
        [dx - (w - 0.4) / bulbs, h - 0.245 - 0.147 * Math.abs(Math.sin((u - 1 / bulbs) * swags)), f + 1.23],
        [dx, y, f + 1.23],
        0.008,
      )
    b.pole(p.iron, dx, y - 0.027, f + 1.23, 0.018, 0.052)
    b.oval(p.filament, dx, y - 0.07, f + 1.23, 0.032, 0.043, 0.032, 7)
    halos.push([dx, y - 0.074, f + 1.253])
  }
  glows(base, halos, 0.34, 0.51)
  b.box(p.light, 0, 2.207, f, 1.57, 0.14, 0.307)
  const door = new Batch()
  for (let i = 0; i < 9; i++) door.board(p.smoked, (i + 0.5) * 0.13, 1.063, 0, 0.129, 2.126, 0.103, 0.006)
  for (const s of [-1, 1]) {
    for (const Y of [0.23, 1.88]) door.box(p.rail, 0.585, Y, s * 0.064, 1.17, 0.157, 0.052)
    door.box(p.brass, 1.01, 1.046, s * 0.083, 0.082, 0.244, 0.048)
    door.pole(p.brass, 0.951, 1.1, s * 0.144, 0.023, 0.19, 0, half)
    door.pole(p.iron, 1.01, 1.093, s * 0.113, 0.024, 0.076, half)
  }
  entry(door, b, p, sauna, f, h, mid)
  const hinge = door.finish(base)
  hinge.position.set(-0.586, 0, f + 0.11)
  let firstFrame = true
  light(base, 0, 2.39, f + 0.78, sauna ? 4.6 : 7, 5.8)
  if (!sauna) {
    // One pendant hangs over the table, its twin in the parlour.
    for (const [x, z, power] of [
      [-0.22, 0.24, 3.12],
      [parlourX, 1.42, 3.2],
    ]) {
      light(base, x - 0.02, h - 0.59, z - 0.01, power, 6.8, 0xffd5ae)
      b.pole(p.graphite, x, h - 0.29, z, 0.009, 0.41)
      b.pole(p.graphite, x, h - 0.49, z, 0.308, 0.194, 0, 0, 0.071, 48)
      b.pole(p.brass, x, h - 0.596, z, 0.313, 0.018, 0, 0, 0.308, 48)
      b.oval(p.filament, x, h - 0.602, z, 0.078, 0.091, 0.078, 20)
      glow(base, x, h - 0.61, z, 1.13, 0.23)
    }
    downlight(base, b, p, -1.201, 2.765, -0.683, 4, 1.04, -1.85, -1.245)
    downlight(base, b, p, 1.825, 2.765, 0.017, 3.9, 0.985, 1.81, 0.07)
  }
  b.pole(p.iron, sx, top / 2 + 0.457, sz, 0.142, top - 0.914)
  b.pole(p.iron, sx, top - 0.54, sz, 0.204, 1.02)
  b.pole(p.iron, sx, top, sz, 0.274, 0.1, 0, 0, 0.207)
  b.oval(p.snow, sx, top + 0.077, sz, 0.252, 0.071, 0.26)
  const wetStones = stove(b, p, sx, sz, sauna)
  const fire = flames(base, [sx, 0.267, sz + 0.284], 0.501, 2.9)
  const chimney = vapor(base, [sx, top + 0.16, sz], 1.72, 0.99)
  const steam = sauna ? vapor(base, [sx + 0.154, 1.205, sz + 0.205], 0.72, 0.32, 0xffead8) : null
  const contents = new Group()
  base.add(contents)
  const doorStove = firebox(contents, p, sx, sz, sauna)
  const furnishing = new Batch()
  const needle = new Group(),
    ladle = new Group()
  const waterMatrix = new Matrix4()
  const fallingWater = new InstancedMesh(
    new SphereGeometry(0.0052, 8, 8).scale(1, 2.6, 1),
    new SurfaceMaterial({
      color: 0xadcee0,
      metalness: 0,
      roughness: 0.05,
      transparent: true,
      opacity: 0.34,
    }),
    132,
  )
  let candle: ReturnType<typeof interior> | undefined
  const furniture = sauna ? saunaFurniture(contents, p) : undefined
  const vihta = furniture?.whisk ?? new Group()
  let waterHeight = -1
  if (sauna) {
    // The two-column heat shield overlaps the left window reveal. Its
    // mortar bed closes the 3 mm stone joints over that exposed strip.
    b.add(new BoxGeometry(1.38, 2.213, 0.029), p.black, -1.3395, 1.11, -1.691)
    // A mechanical sauna thermometer. Match the needle sweep to the printed scale.
    const face = painted(384, 384, (ctx) => {
      ctx.fillStyle = '#e4c594'
      ctx.fillRect(0, 0, 384, 384)
      ctx.translate(192, 192)
      ctx.fillStyle = '#2b1d12'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 27px Georgia'
      for (let i = 0; i <= 50; i++) {
        const a = i * 0.084 - 2.1
        ctx.save()
        ctx.rotate(a)
        ctx.fillRect(-2, -174, 4, i % 5 ? 11 : 24)
        ctx.restore()
        if (i % 5 === 0) ctx.fillText(String(i * 2), Math.sin(a) * 122, -Math.cos(a) * 122)
      }
      ctx.font = 'bold 34px Georgia'
      ctx.fillText('°C', 0, 98)
      ctx.font = '20px Georgia'
      ctx.fillText('S A U N A', 0, 137)
    })
    b.pole(p.graphite, 1.255, 1.625, -1.616, 0.194, 0.086, half, 0, 0.194, 64)
    b.add(new TorusGeometry(0.182, 0.012, 12, 56), p.brass, 1.255, 1.625, -1.567)
    b.add(
      new CircleGeometry(0.174, 64),
      new SurfaceMaterial({ map: face, roughness: 0.72 }),
      1.255,
      1.625,
      -1.563,
    )
    needle.position.set(1.255, 1.625, -1.552)
    const pin = new Batch()
    pin.box(p.fabric, 0, 0.071, 0, 0.012, 0.212, 0.009)
    pin.oval(p.brass, 0, 0, 0.009, 0.018, 0.018, 0.016)
    pin.finish(needle, false)
    const tool = new Batch()
    tool.turn(p.brass, 0, 0, 0, [
      [0, -0.043],
      [0.038, -0.041],
      [0.069, -0.023],
      [0.084, -0.004],
      [0.094, 0.033],
      [0.092, 0.039],
      [0.087, 0.038],
      [0.079, 0.008],
      [0.067, -0.012],
      [0.034, -0.032],
      [0, -0.035],
    ])
    tool.stick(p.brass, [0.083, 0.015, 0], [0.165, 0.138, 0.016], 0.013, 0.02)
    tool.stick(p.ash, [0.152, 0.12, 0.013], [0.349, 0.428, 0.056], 0.019, 0.026, 18)
    tool.oval(p.ash, 0.349, 0.428, 0.056, 0.026, 0.025, 0.026)
    tool.add(new TorusGeometry(0.023, 0.003, 5, 18), p.smoked, 0.364, 0.455, 0.061)
    tool.finish(ladle, false)
    fallingWater.frustumCulled = false
    base.add(needle, ladle, fallingWater)
  } else {
    candle = interior(contents, furnishing, p, sx, sz)
    parlour(contents, furnishing, p)
    furnishing.finish(contents)
  }
  contents.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.layers.set(1)
    // The light probes in the rooms see these, but no reeds and needles.
    o.layers.enable(3)
  })
  // Behind the panes hangs a painted view of the room.
  within(contents, 46, 5)
  b.adopt(shell, mid)
  b.finish(base)
  const source = sauna ? 'kiuas' : 'hearth'
  return Object.assign(
    (
      s: Evening,
      t: number,
      dt: number,
      wind: number,
      action?: Gesture,
      outside = -14,
      simmer = 0,
      calendar = s.seconds,
    ) => {
      condensation.update(t, dt, s, outside, simmer, 1 - winter(calendar).blue)
      const amount = Math.min(1, s.fuel[source] / 11)
      fire(t, doorStove.update(s, dt, action))
      // The way is free at once, but the leaf waits for the hand on the handle.
      const waiting = action?.id === id && action.progress < 0.25
      const doorAngle = s.door[id] !== waiting ? -1.67 : 0
      hinge.rotation.y = firstFrame
        ? doorAngle
        : hinge.rotation.y + (doorAngle - hinge.rotation.y) * (1 - Math.exp(-dt * 6.5))
      firstFrame = false
      const reaching = action?.id === 'candle' && action.progress < 0.468
      candle?.(reaching ? !s.candle : s.candle, t, calendar)
      chimney(t, amount, wind)
      if (furniture) {
        needle.rotation.z = 2.1 - s.heat * 0.042
        // The dip and pour start before the first drop reaches the stones.
        // On reload only the lingering steam survives, never a phantom pour.
        const elapsed = action?.id === 'ladle' ? action.progress * durations.ladle - grasp : 2
        const impact = Math.max(0, 9 - s.steam)
        const wet = Math.min(1, s.steam / 5) * smooth(0, 0.38, impact)
        wetStones(wet)
        // The ladle takes a measure out before the committed pour. If it
        // returns unused, the surface rises to meet the bowl again.
        const level = pailLevel(s.water, elapsed + grasp, action?.committed)
        waterHeight = waterHeight < 0 ? level : waterHeight + (level - waterHeight) * (1 - Math.exp(-dt * 7))
        const pail = furniture.pail
        pail.position.y = waterHeight
        pail.visible = waterHeight > 1.024
        const wave = envelope(elapsed / 1.32, 0.25, 0.51)
        pail.rotation.set(0.037 * wave * Math.sin(21 * elapsed), 0, 0.046 * wave * Math.cos(16 * elapsed))
        const [bowlX, bowlY, bowlZ, bowlTilt] = scoop(elapsed, s.water)
        ladle.position.set(bowlX, bowlY, bowlZ)
        ladle.rotation.z = bowlTilt
        // A droplet's starting point is the lip at its release time. Keep the
        // bowl over the stones until the last of the water has cleared the rim.
        fallingWater.visible = elapsed > 0.512 && elapsed < 1.38
        if (fallingWater.visible) {
          for (let i = 0; i < 96; i++) {
            const release = 0.512 + i * 0.00317
            const f = (elapsed - release) / 0.296
            // A sheet at the lip draws together and breaks into beads below.
            const bead = f < 0.6 ? 0.95 - 0.35 * f : i % 2 ? 0 : 0.95
            const m = waterMatrix.makeScale(bead, f < 0.6 ? 2.6 : 1.3, bead)
            if (f < 0 || f > 1) m.makeScale(0, 0, 0)
            const [x, y, z, tilted] = scoop(release, s.water)
            const lipX = x + 0.093 * Math.cos(tilted) - 0.035 * Math.sin(tilted),
              lipY = y + 0.093 * Math.sin(tilted) + 0.035 * Math.cos(tilted)
            fallingWater.setMatrixAt(
              i,
              m.setPosition(
                lipX + (-1.188 - lipX) * f + Math.sin(i * 24) * (0.003 + 0.014 * f),
                lipY - (lipY - 1.158) * f * f,
                z + (-0.777 - z) * f + (0.016 - 0.004 * f) * Math.cos(i * 7),
              ),
            )
          }
          // Small droplets rebound from the crown of the first stones.
          for (let i = 96; i < fallingWater.count; i++) {
            const age = elapsed - 0.8 - (i - 96) * 0.0081
            const a = i * 2.399
            const vy = 0.57 + 0.46 * Math.sin(i * 3.8)
            const scale = age > 0 && age < 0.264 ? 0.73 * (1 - smooth(0.11, 0.264, age)) : 0
            const m = waterMatrix.makeScale(scale, scale * 1.2, scale)
            fallingWater.setMatrixAt(
              i,
              m.setPosition(
                -1.18 + age * 0.74 * Math.cos(a),
                1.219 + age * (vy - 4.905 * age),
                -0.782 + age * 0.74 * Math.sin(a),
              ),
            )
          }
          fallingWater.instanceMatrix.needsUpdate = true
        }
        steam?.(t, Math.min(0.79, s.steam * 0.187) * smooth(0, 0.27, impact), 0, impact)
        // On its peg. The hands take it from there.
        vihta.position.set(1.912, 1.749, -1.518)
        vihta.quaternion.identity()
      }
    },
    { base, hinge, ladle, vihta, hatch: doorStove.hinge, split: doorStove.split },
  )
}
