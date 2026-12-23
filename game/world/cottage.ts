import {
  BoxGeometry,
  Group,
  SurfaceMaterial,
  PlaneGeometry,
  TorusGeometry,
  CircleGeometry,
  Mesh,
} from '../engine/index.ts'
import { Batch, glow, light, painted, sequence, half, tau, plain, type Palette, type Mat } from './kit.ts'
import { cushion, drape, wool } from './textiles.ts'
import { rugFold } from '../thaw.ts'
import { parlourX, type Point } from '../grounds.ts'

function carpet(b: Batch, p: Palette) {
  // Warp-faced raanu rug with offset weft, stepped diamonds and knotted fringe.
  const rand = sequence(617)
  const tex = painted(1024, 1536, (c) => {
    // Expand the small woven palette directly into RGBA. Drawing a pair
    // of canvas paths per knot dominated startup on the log-cabin pass.
    const cloth = c.createImageData(1024, 1536)
    const palette = new Map<string, number[]>()
    for (let j = 0; j < 384; j++) {
      const a = Math.min(j, 383 - j) % 96
      const band = a < 3 || a > 92 || a === 15 || a === 79 || a === 19 || a === 76
      for (let i = 0; i < 256; i++) {
        const dx = Math.abs((i % 32) - 15.5)
        const dy = Math.abs(a - 47.5) * 0.76
        const m = Math.floor(dx + dy)
        let col = '#5c6666'
        if (a > 24 && a < 71) {
          col = '#363f42'
          if (m < 17)
            col = m > 15 ? '#cdac86' : m > 12 ? '#782e25' : m > 9 ? '#dbc8a5' : m > 4 ? '#48595a' : '#c9b592'
        }
        if (a < 11 || a > 84) col = '#893629'
        if (band || i === 1 || i === 254) col = '#ccba98'
        let yarn = palette.get(col)
        if (!yarn) {
          const dye = parseInt(col.slice(1), 16)
          const rgb = [dye >> 16, (dye >> 8) & 255, dye & 255]
          const wash = (tint: number[], alpha: number) => rgb.map((v, k) => v + ((tint[k] - v) * alpha) / 255)
          yarn = [...rgb, ...wash([35, 22, 4], 53), ...wash([255, 231, 187], 49), ...wash([39, 26, 22], 68)]
          palette.set(col, yarn)
        }
        const tint = rand() < 0.5 ? 3 : 6
        for (let row = 0; row < 4; row++)
          for (let strand = 0; strand < 4; strand++) {
            const channel = row === 3 ? 9 : strand < 2 ? tint : 0
            const at = 4 * ((j * 4 + row) * 1024 + i * 4 + strand)
            cloth.data[at] = yarn[channel]
            cloth.data[at + 1] = yarn[channel + 1]
            cloth.data[at + 2] = yarn[channel + 2]
            cloth.data[at + 3] = 255
          }
      }
    }
    c.putImageData(cloth, 0, 0)
  })
  tex.anisotropy = 12
  const cloth = new SurfaceMaterial({
    map: tex,
    bumpMap: p.linen.map,
    bumpScale: 0.03,
    roughness: 0.93,
  })
  // The parlour rug lies crosswise and was dyed in a cooler bath.
  const cool = cloth.clone()
  cool.color.set('#a9bcc4')
  for (const [mat, cx, cz, turned] of [
    [cloth, 0, 0.11, false],
    [cool, parlourX, -0.93, true],
  ] as const) {
    const rug = new PlaneGeometry(1.56, 2.34, 42, 88)
    const pos = rug.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getY(i)
      pos.setZ(i, rugFold(u, v))
    }
    rug.computeVertexNormals()
    b.add(rug, mat, cx, 0.018, cz, -half, turned ? half : 0)
    const at = (u: number, y: number, v: number): Point =>
      turned ? [cx + v, y, cz - u] : [cx + u, y, cz + v]
    for (let i = 0; i < 175; i++)
      for (const end of [-1, 1]) {
        const x = -0.776 + i * 0.0089,
          z = end * 1.166
        b.stick(
          i % 3 ? p.linen : p.ash,
          at(x, 0.019, z),
          at(x + 0.024 * (rand() - 0.5), 0.005, z + end * (0.049 + rand() * 0.031)),
          0.0038,
          0.0023,
          4,
        )
      }
  }
}
function bed(base: Group, b: Batch, p: Palette) {
  for (const x of [0.787, 2.794]) {
    for (const z of [-2.371, -1.492]) b.board(p.smoked, x, 0.24, z, 0.111, 0.48, 0.107, 0.01)
    b.board(p.smoked, x, 0.406, -1.934, 0.092, 0.227, 1.013)
  }
  for (const z of [-2.405, -1.458]) {
    b.board(p.smoked, 1.786, 0.378, z, 2.284, 0.313, 0.089, 0.012)
    b.board(p.ash, 1.79, 0.529, z, 2.3, 0.028, 0.095)
    for (const x of [0.765, 2.81]) b.pole(p.brass, x, 0.41, z + 0.048, 0.015, 0.012, half)
  }
  for (let i = 0; i < 6; i++) b.board(p.smoked, 2.925, 0.529 + i * 0.123, -1.926, 0.086, 0.12, 1.123, 0.011)
  b.board(p.linen, 1.763, 0.548, -1.94, 2.165, 0.213, 1.061, 0.066)
  cushion(b, p, 2.497, 0.736, -1.97, 0.584, 0.896, 0.146)
  const duvet = new BoxGeometry(1.705, 0.168, 1.111, 74, 14, 63)
  const { position, uv } = duvet.attributes
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i),
      v = position.getY(i),
      w = position.getZ(i)
    const fall = Math.max(0, Math.abs(w) - 0.454) * 1.95
    const seam = Math.sin(20 * u + w * 0.25) ** 6
    const fold =
      0.015 * Math.sin(24 * u + 3 * w) + 0.007 * Math.cos(41 * w + 7 * u) + 0.004 * Math.sin(59 * u + 24 * w)
    position.setXYZ(
      i,
      u + 0.011 * Math.cos(w * 11 + v * 3),
      v * (0.85 - seam * 0.134) + fold + 0.014 - fall * fall * 2.7 - 0.066 * Math.pow(u / 0.853, 10),
      w * (1 + 0.022 * Math.cos(u * 14) + 0.082 * v),
    )
    uv.setXY(i, u * 2.9, (w + v * 0.4) * 2.76)
  }
  duvet.computeVertexNormals()
  b.add(duvet, p.moss, 1.505, 0.726, -1.94)
  const wool = new Batch()
  drape(p, wool, 0, 0.852, 0, 0.668, 1.078, 1.529, p.fabric, p.linen, 0.059)
  const throwRug = wool.finish(base)
  throwRug.position.set(1.092, 0, -1.314)
  throwRug.rotation.y = half - 0.052
  // A quilt turned down at the pillow end.
  const fold = new Batch()
  drape(p, fold, 0, 0.838, 0, 1.12, 0.25, 0.421, p.linen, p.moss, 0.035)
  const hem = fold.finish(base)
  hem.position.set(2.337, 0, -1.94)
  hem.rotation.y = Math.PI
}

export function enamelMug(b: Batch, p: Palette, x: number, y: number, z: number, shell: Mat, full: boolean) {
  b.turn(shell, x, y, z, [
    [0, 0],
    [0.045, 0],
    [0.055, 0.003],
    [0.059, 0.012],
    [0.061, 0.11],
    [0.056, 0.11],
    [0.053, 0.016],
    [0.049, 0.011],
    [0, 0.011],
  ])
  b.add(new TorusGeometry(0.059, 0.004, 7, 40), p.graphite, x, y + 0.11, z, half)
  b.add(new TorusGeometry(0.034, 0.0067, 8, 26, Math.PI), shell, x + 0.055, y + 0.058, z, 0, 0, -half)
  if (full)
    b.pole(
      new SurfaceMaterial({ color: '#24160c', roughness: 0.115 }),
      x,
      y + 0.092,
      z,
      0.0557,
      0.003,
      0,
      0,
      0.0557,
      40,
    )
}
function plate(b: Batch, p: Palette, x: number, y: number, z: number) {
  b.turn(p.enamel, x, y, z, [
    [0, 0],
    [0.083, 0],
    [0.087, 0.006],
    [0.108, 0.011],
    [0.143, 0.029],
    [0.139, 0.033],
    [0.101, 0.014],
    [0, 0.012],
  ])
  b.add(new TorusGeometry(0.138, 0.0029, 6, 44), p.blue, x, y + 0.032, z, half)
}
function shelf(b: Batch, p: Palette) {
  for (const y of [1.397, 1.851]) {
    b.board(p.smoked, 1.99, y, -2.5, 1.81, 0.059, 0.332)
    for (const x of [1.257, 2.728]) {
      b.board(p.graphite, x, y - 0.045, -2.51, 0.037, 0.026, 0.31)
      b.stick(p.graphite, [x, y - 0.189, -2.663], [x, y - 0.053, -2.402], 0.009)
    }
  }
  for (let j = 0; j < 3; j++)
    enamelMug(b, p, 1.356 + 0.228 * j, 1.428, -2.465, j === 1 ? p.blue : p.enamel, false)
  for (let j = 0; j < 6; j++) plate(b, p, 2.513, 1.427 + j * 0.018, -2.505)
  const rand = sequence(7253)
  let start = 1.241
  for (let j = 0; j < 11; j++) {
    const w = 0.026 + 0.044 * rand(),
      h = 0.18 + rand() * 0.134,
      d = 0.134 + 0.082 * rand()
    const x = start + w / 2,
      z = -2.604 + d * 0.5
    const binding = [p.fabric, p.rail, p.blue, p.moss, p.linenDark][j % 5]
    b.board(p.linen, x, 1.887 + h / 2, z, w - 0.009, h - 0.019, d - 0.012)
    for (const sign of [-1, 1]) b.box(binding, x + sign * (w - 0.004) * 0.5, 1.881 + h / 2, z, 0.004, h, d)
    b.board(binding, x, 1.881 + h / 2, z + d * 0.5, w, h, 0.019, 0.007)
    for (const dh of [0.027, 0.037, h - 0.029])
      b.box(p.brass, x, 1.881 + dh, z + d * 0.5 + 0.01, w * 0.86, 0.003, 0.002)
    start += w + 0.002
  }
  b.turn(p.enamel, 2.437, 1.881, -2.474, [
    [0, 0],
    [0.067, 0],
    [0.087, 0.008],
    [0.103, 0.041],
    [0.105, 0.123],
    [0.098, 0.161],
    [0.055, 0.203],
    [0.041, 0.233],
    [0.044, 0.289],
    [0.037, 0.294],
    [0.032, 0.231],
    [0, 0.211],
  ])
  const grass = plain('#bc8f54')
  for (let i = 0; i < 18; i++) {
    const dx = rand() * 0.502 - 0.251,
      z = -2.478 + rand() * 0.198 - 0.089
    const top = 2.364 + rand() * 0.247
    b.stick(p.ash, [2.437, 2.141, -2.474], [2.437 + dx, top, z], 0.002, 0.0015, 5)
    for (let j = 0; j < 18; j++) {
      const f = j * 0.014
      const r = 0.024 * Math.sin((j / 18) * Math.PI)
      const a = 2.437 + dx * (1 - f),
        h = top - (top - 2.141) * f
      b.stick(
        grass,
        [a, h, z],
        [a + dx * 0.066 + r * Math.cos(j * 2.4), h + 0.031, z + Math.sin(j * 2.4) * r],
        0.005,
        0.0007,
        5,
      )
    }
  }
}

function journal(b: Batch, p: Palette) {
  const paper = painted(1024, 768, (c) => {
    c.fillStyle = '#eadbbf'
    c.fillRect(0, 0, 1024, 768)
    c.strokeStyle = '#997b553d'
    c.lineWidth = 1
    for (let i = 0; i < 16; i++) {
      c.beginPath()
      c.moveTo(40, 111 + 39 * i)
      c.lineTo(988, 111 + 39 * i)
      c.stroke()
    }
    c.font = 'italic 41px Georgia'
    c.fillStyle = '#463429'
    c.fillText('Inari', 49, 88)
    c.font = 'italic 30px Georgia'
    for (const [j, s] of [
      '12. joulukuuta',
      '−14 °C',
      'Lunta sataa hiljaa.',
      '',
      'Kahvia nuotiolla,',
      'löylyt ja avanto.',
      '',
      'Ehkä tänä yönä',
      'näen revontulet.',
    ].entries())
      c.fillText(s, 53, 185 + j * 39)
    c.strokeStyle = '#40382d'
    c.lineWidth = 3
    const rand = sequence(628)
    for (let j = 0; j < 4; j++) {
      c.beginPath()
      for (let i = 0; i < 400; i++) c.lineTo(559 + i, 311 + j * 19 + Math.cos(i * 0.02 + j) * 28 + rand() * 3)
      c.stroke()
    }
    for (let j = 0; j < 24; j++) {
      const x = 579 + rand() * 341,
        y = 381 + rand() * 179,
        h = rand() ** 2 * 189 + 58
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x, y - h)
      for (let a = 0.04; a < 0.92; a += 0.034) {
        c.moveTo(x, y - h + h * a)
        c.lineTo(x + (rand() - 0.5) * a * h * 0.51, y - h + h * a + rand() * a * 34)
      }
      c.stroke()
    }
    const shadow = c.createLinearGradient(449, 0, 575, 0)
    shadow.addColorStop(0, '#8d582000')
    shadow.addColorStop(0.5, '#331e0ca1')
    shadow.addColorStop(1, '#8d582000')
    c.fillStyle = shadow
    c.fillRect(449, 0, 126, 768)
  })
  paper.anisotropy = 10
  const sheet = new PlaneGeometry(0.364, 0.275, 48, 16)
  const pos = sheet.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = Math.abs(pos.getX(i)) / 0.182
    pos.setZ(i, 0.004 + 0.008 * Math.sin(u * Math.PI) + 0.007 * Math.min(1, u * 12))
  }
  sheet.computeVertexNormals()
  b.board(p.smoked, 1.527, 0.883, 0.413, 0.394, 0.013, 0.296, 0.005, -0.12)
  b.board(p.linen, 1.527, 0.894, 0.413, 0.364, 0.016, 0.274, 0.004, -0.12)
  b.add(sheet, new SurfaceMaterial({ map: paper }), 1.527, 0.898, 0.413, -half, -0.12)
  b.stick(p.ash, [1.755, 0.888, 0.525], [1.858, 0.888, 0.349], 0.005, 0.005, 6)
  b.stick(p.black, [1.858, 0.888, 0.349], [1.863, 0.888, 0.338], 0.005, 0.001, 6)
}

function wallClock(root: Group, b: Batch, p: Palette) {
  const dial = painted(512, 512, (c) => {
    const paper = c.createRadialGradient(250, 269, 45, 256, 256, 256)
    paper.addColorStop(0, '#f2e7cc')
    paper.addColorStop(0.89, '#ebdfc1')
    paper.addColorStop(1, '#998360')
    c.fillStyle = paper
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    c.fillStyle = '#312e28'
    c.font = 'bold 54px Georgia'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let j = 0; j < 60; j++) {
      c.save()
      const angle = (j * tau) / 60
      c.rotate(angle)
      c.fillRect(j % 5 ? -1 : -4, -231, j % 5 ? 2 : 8, j % 5 ? 9 : 23)
      c.restore()
      if (j % 5 === 0) c.fillText(String(j / 5 || 12), Math.sin(angle) * 165, -Math.cos(angle) * 165)
    }
    c.font = 'italic bold 22px Georgia'
    c.fillText('Aika', 0, -73)
  })
  // Mounted against the west wall. The hands follow saved playing time.
  const x = -3.037,
    y = 1.779,
    z = -1.82
  b.pole(p.smoked, x, y, z, 0.249, 0.092, 0, -half, 0.243, 52)
  b.add(new TorusGeometry(0.22, 0.009, 6, 48), p.brass, x + 0.049, y, z, 0, half)
  b.add(new CircleGeometry(0.216, 52), new SurfaceMaterial({ map: dial }), x + 0.048, y, z, 0, half)
  b.pole(p.brass, x + 0.063, y, z, 0.012, 0.028, 0, -half, 0.012, 18)
  const pivot = new Group()
  root.add(pivot)
  pivot.position.set(x + 0.053, y, z)
  pivot.rotation.y = half
  const hands = [0.105, 0.164, 0.187].map((length, i) => {
    const strip = new BoxGeometry([0.013, 0.008, 0.0034][i], length + 0.031, 0.004)
    strip.translate(0, (length - 0.031) * 0.5, i * 0.004)
    const hand = new Mesh(strip, i === 2 ? p.fabric : p.graphite)
    pivot.add(hand)
    return hand
  })
  return (seconds: number) => {
    const elapsed = seconds * 24 + 18 * 3600
    hands[0].rotation.z = -(elapsed / 43200) * tau
    hands[1].rotation.z = -(elapsed / 3600) * tau
    hands[2].rotation.z = -(Math.floor(elapsed) / 60) * tau
  }
}

function coffeePot(b: Batch, p: Palette, x: number, z: number) {
  const y = 1.005
  b.turn(
    p.brass,
    x,
    y,
    z,
    [
      [0, 0],
      [0.097, 0],
      [0.117, 0.009],
      [0.128, 0.04],
      [0.129, 0.084],
      [0.118, 0.131],
      [0.084, 0.166],
      [0.078, 0.18],
      [0.08, 0.183],
      [0.079, 0.192],
      [0, 0.192],
    ],
    32,
  )
  b.turn(
    p.brass,
    x,
    y,
    z,
    [
      [0.086, 0.191],
      [0.088, 0.195],
      [0.079, 0.203],
      [0.045, 0.212],
      [0, 0.215],
    ],
    32,
  )
  b.pole(p.graphite, x, y + 0.221, z, 0.012, 0.026, 0, 0, 0.021, 20)
  for (const side of [-1, 1]) {
    b.pole(p.graphite, x + side * 0.111, y + 0.125, z, 0.019, 0.03, 0, half, 0.019, 16)
    b.stick(p.graphite, [x + side * 0.122, y + 0.125, z], [x + side * 0.122, y + 0.236, z], 0.006)
  }
  b.add(new TorusGeometry(0.122, 0.006, 5, 26, Math.PI).scale(1, 0.84, 1), p.graphite, x, y + 0.236, z)
  b.pole(p.smoked, x, y + 0.336, z, 0.016, 0.126, 0, half, 0.016, 20)
  b.stick(p.brass, [x, y + 0.088, z + 0.093], [x + 0.034, y + 0.147, z + 0.189], 0.051, 0.027, 16)
  b.stick(p.brass, [x + 0.034, y + 0.145, z + 0.187], [x + 0.045, y + 0.2, z + 0.219], 0.027, 0.022, 16)
  b.pole(p.black, x + 0.045, y + 0.201, z + 0.219, 0.017, 0.002, 0.54, 0, 0.017, 16)
}

function reading(b: Batch, p: Palette) {
  // A linen-bound collection, gilt birch leaves, folded wire spectacles.
  const cover = painted(448, 576, (c) => {
    c.fillStyle = '#762c23'
    c.fillRect(0, 0, 448, 576)
    c.fillStyle = '#431e1d'
    c.fillRect(22, 0, 6, 576)
    c.strokeStyle = c.fillStyle = '#dcb16d'
    c.lineWidth = 3
    c.strokeRect(51, 37, 360, 502)
    c.textAlign = 'center'
    c.font = '45px Georgia'
    c.fillText('Talven valoa', 231, 167)
    c.font = '19px Georgia'
    c.fillText('R U N O J A', 231, 214)
    for (const s of [-1, 1]) {
      c.beginPath()
      c.moveTo(231, 473)
      c.lineTo(231 + 82 * s, 350)
      c.stroke()
      for (let i = 0; i < 9; i++) {
        c.beginPath()
        c.ellipse(
          231 + (i * 9 + 5) * s + (i % 2 ? -1 : 1) * 11 * s,
          454 - i * 13,
          6,
          18,
          (i % 2 ? 0 : 1.32) * s,
          0,
          tau,
        )
        c.fill()
      }
    }
  })
  cover.anisotropy = 8
  b.add(
    new PlaneGeometry(0.232, 0.304),
    new SurfaceMaterial({ map: cover, bumpMap: p.fabric.map, bumpScale: 0.00075 }),
    2.211,
    0.9946,
    0.302,
    -half,
    0.24,
  )
  for (const s of [-1, 1]) {
    b.add(
      new TorusGeometry(0.034, 0.0021, 5, 30).scale(1, 0.86, 1),
      p.brass,
      2.215 + 0.042 * s,
      1.005,
      0.342,
      -half,
    )
    b.stick(
      p.brass,
      [2.215 + 0.076 * s, 1.005, 0.342],
      [2.215 - 0.046 * s, 1.001, 0.338 + s * 0.01],
      0.0016,
      0.0016,
      6,
    )
    b.stick(
      p.graphite,
      [2.215 - 0.046 * s, 1.001, 0.338 + s * 0.01],
      [2.215 - 0.068 * s, 1.001, 0.341 + s * 0.023],
      0.0024,
      0.002,
      6,
    )
  }
  b.add(new TorusGeometry(0.009, 0.0017, 5, 10, Math.PI), p.brass, 2.215, 1.005, 0.342, -half)
  // Dried wax running down the side of the candle and into the saucer.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      len = 0.019 + 0.076 * Math.sin(i * 7.5) ** 4
    const x = 1.84 + 0.036 * Math.sin(a),
      z = 0.15 + 0.036 * Math.cos(a)
    b.oval(p.linen, x, 1.099 - len * 0.5, z, 0.004, len * 0.5, 0.004, 6)
    b.oval(p.linen, x, 1.099 - len, z, 0.005, 0.006, 0.005, 6)
  }
}

export function interior(base: Group, b: Batch, p: Palette, sx: number, sz: number) {
  // Iron log rack. The billets in it belong to the player's store.
  for (const side of [-1, 1]) {
    b.board(p.graphite, sx + 0.882, 0.055, sz + 0.154 * side, 0.724, 0.041, 0.037)
    for (const end of [-1, 1])
      b.board(p.graphite, sx + 0.882 + end * 0.344, 0.35, sz + 0.154 * side, 0.028, 0.69, 0.028)
    b.board(p.graphite, sx + 0.882 + side * 0.344, 0.702, sz, 0.029, 0.027, 0.332)
  }
  wallPrint(b, p)
  const clock = wallClock(base, b, p)
  coffeePot(b, p, sx - 0.202, sz + 0.182)
  wool(b, p)
  carpet(b, p)
  bed(base, b, p)
  shelf(b, p)
  for (let j = 0; j < 5; j++)
    b.board(j % 3 ? p.ash : p.pine, 1.84, 0.835, -0.19 + j * 0.17, 1.394, 0.081, 0.168, 0.006)
  b.board(p.smoked, -1.95, 0.49, 1.2, 0.67, 0.088, 0.718, 0.021)
  cushion(b, p, -1.95, 0.584, 1.2, 0.689, 0.724, 0.096)
  for (let j = 0; j < 7; j++)
    b.board(p.smoked, -2.285, 0.916, 0.922 + j * 0.093, 0.049, 0.87, 0.043, 0.011, 0, 0, 0.119)
  b.board(p.smoked, -2.335, 1.32, 1.2, 0.075, 0.134, 0.712, 0.023)
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      b.board(p.smoked, 1.84 + s * 0.556, 0.39, 0.15 + v * 0.32, 0.096, 0.78, 0.096, 0.013)
      b.board(p.smoked, -1.95 + s * 0.26, 0.24, 1.2 + v * 0.29, 0.069, 0.48, 0.069, 0.008)
    }
    b.board(p.smoked, 1.84, 0.706, 0.15 + s * 0.32, 1.11, 0.124, 0.053)
    b.board(p.smoked, 1.84 + s * 0.561, 0.706, 0.15, 0.064, 0.129, 0.654)
    b.board(p.ash, -1.962, 0.804, 1.2 + s * 0.334, 0.763, 0.063, 0.077, 0.016)
    b.board(p.smoked, -1.676, 0.65, 1.2 + s * 0.334, 0.049, 0.28, 0.061, 0.009)
  }
  journal(b, p)
  plate(b, p, 1.419, 0.875, 0.002)
  enamelMug(b, p, 1.413, 0.888, 0.002, p.blue, true)
  b.turn(p.brass, 1.84, 0.876, 0.15, [
    [0, 0],
    [0.071, 0],
    [0.092, 0.018],
    [0.092, 0.023],
    [0.066, 0.018],
    [0.044, 0.043],
    [0.046, 0.049],
    [0, 0.049],
  ])
  b.turn(p.linen, 1.84, 0.921, 0.15, [
    [0, 0],
    [0.037, 0],
    [0.037, 0.172],
    [0.036, 0.181],
    [0.032, 0.184],
    [0.025, 0.176],
    [0, 0.17],
  ])
  b.pole(p.black, 1.84, 1.099, 0.15, 0.002, 0.018)
  const wick = new Group()
  base.add(wick)
  const flame = new Batch()
  flame.oval(p.filament, 1.84, 1.122, 0.15, 0.009, 0.022, 0.009)
  flame.finish(wick, false)
  glow(wick, 1.84, 1.124, 0.15, 0.485)
  const source = light(base, 1.84, 1.165, 0.15, 0, 1.9)
  const bottle = plain('#41595b')
  bottle.roughness = 0.21
  b.turn(bottle, 2.283, 0.876, -0.092, [
    [0, 0],
    [0.078, 0],
    [0.084, 0.013],
    [0.084, 0.195],
    [0.079, 0.21],
    [0.048, 0.251],
    [0.046, 0.296],
    [0.054, 0.299],
    [0.054, 0.309],
    [0.042, 0.31],
    [0.041, 0.266],
    [0, 0.261],
  ])
  b.pole(p.ash, 2.283, 1.196, -0.092, 0.042, 0.064, 0, 0, 0.048, 26)
  for (let j = 0; j < 2; j++) {
    b.board(j ? p.fabric : p.linenDark, 2.211, 0.907 + j * 0.056, 0.302, 0.245, 0.061, 0.316, 0.005, j * 0.24)
    b.board(p.linen, 2.205, 0.907 + j * 0.056, 0.302, 0.238, 0.047, 0.31, 0.005, j * 0.24)
  }
  reading(b, p)
  return (lit: boolean, t: number, seconds: number) => {
    clock(seconds)
    wick.visible = lit
    source.intensity = lit ? 0.73 + 0.046 * Math.sin(t * 13) + 0.033 * Math.sin(t * 27) : 0
  }
}

function wallPrint(b: Batch, p: Palette) {
  // Two-colour print of Inarijärvi in a narrow stained birch frame.
  const map = painted(640, 896, (c) => {
    const rand = sequence(55002)
    c.fillStyle = '#e7d9bd'
    c.fillRect(0, 0, 640, 896)
    c.fillStyle = '#244054'
    c.fillRect(25, 24, 590, 701)
    c.fillStyle = '#f8d696'
    c.beginPath()
    c.arc(405, 322, 112, 0, Math.PI * 2)
    c.fill()
    for (let i = 0; i < 247; i++) {
      const x = rand() * 590 + 25,
        y = rand() * 329 + 24
      c.fillRect(x, y, 3, 3)
    }
    for (let j = 0; j < 3; j++) {
      c.fillStyle = ['#a9afa1', '#5c8090', '#102b39'][j]
      for (let i = 25; i < 615; i++) {
        const y = 383 + 42 * j + Math.sin(i * 0.013 + j * 2) * 39 + Math.sin(i * 0.023 - j) * 13 - rand() * 12
        c.fillRect(i, y, 1, 543 - y)
      }
    }
    for (let i = 0; i < 64; i++) {
      const x = rand() * 510 + 27
      c.fillStyle = i % 3 ? '#aec1bd' : '#f8d696'
      c.fillRect(x, rand() * 157 + 546, rand() * 72 + 13, rand() * 4 + 1)
    }
    c.fillStyle = '#091d28'
    for (let j = 0; j < 9; j++) {
      const x = 64 + j * 28,
        h = 100 + rand() * 390
      c.fillRect(x, 718 - h, 8, h)
      for (let i = 0; i < 48; i++) {
        const y = 718 - h + (h * i) / 48,
          dx = Math.min(67, (i / 48) * h * 0.16) * (0.51 + rand() * 0.52)
        c.beginPath()
        c.moveTo(x, y - 16)
        c.lineTo(x + dx, y + 6)
        c.lineTo(x - dx, y + 11)
        c.fill()
      }
    }
    c.font = 'bold 80px Georgia'
    c.textAlign = 'center'
    c.fillText('I N A R I', 320, 823)
    c.font = '23px Georgia'
    c.fillText('L A P P I      •      S U O M I', 320, 867)
  })
  map.anisotropy = 8
  b.board(p.smoked, -1.373, 1.648, -2.637, 0.561, 0.744, 0.062, 0.009)
  b.board(p.linen, -1.373, 1.648, -2.601, 0.519, 0.697, 0.007)
  b.add(new PlaneGeometry(0.446, 0.624), new SurfaceMaterial({ map }), -1.373, 1.648, -2.596)
  // Alder handles, poker, shovel, hearth brush.
  b.pole(p.graphite, -2.824, 0.025, -1.728, 0.143, 0.038, 0, 0, 0.139, 36)
  b.pole(p.graphite, -2.824, 0.454, -1.728, 0.014, 0.84)
  b.add(new TorusGeometry(0.048, 0.009, 7, 24), p.graphite, -2.824, 0.911, -1.728)
  for (let j = 0; j < 3; j++) {
    const x = -2.925 + j * 0.094,
      z = -1.667
    b.stick(p.graphite, [-2.824, 0.716, -1.728], [x, 0.716, z], 0.009)
    b.pole(p.graphite, x, 0.412, z, 0.009, 0.601)
    b.pole(p.ash, x, 0.74, z, 0.019, 0.154, 0, 0, 0.016, 15)
    for (const y of [0.663, 0.817]) b.pole(p.brass, x, y, z, 0.021, 0.016)
    if (j === 0) b.board(p.graphite, x, 0.151, z, 0.082, 0.139, 0.017, 0.006, 0, 0.135)
    if (j === 1) for (let i = 0; i < 21; i++) b.pole(p.bark, x - 0.034 + i * 0.0034, 0.147, z, 0.004, 0.14)
    if (j === 2) b.stick(p.graphite, [x, 0.113, z], [x + 0.03, 0.09, z + 0.03], 0.01, 0.009)
  }
}
