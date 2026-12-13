import {
  BoxGeometry,
  CircleGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  RepeatWrapping,
  type SurfaceMaterial,
} from '../engine/index.ts'
import { cut } from './hearth.ts'
import { Batch, half, painted, sequence, tau, type Palette } from './kit.ts'

// A second, differently scaled grain for the open checks, knots and pale
// splinters that break through the red ochre. Both houses use the same tile.
function checks() {
  const rnd = sequence(34129)
  const tile = painted(1536, 576, (c) => {
    c.fillStyle = '#dddddd'
    c.fillRect(0, 0, 1536, 576)
    for (let i = 0; i < 8500; i++) {
      c.fillStyle = i % 2 ? '#48290b20' : '#fff1cb69'
      c.fillRect(rnd() * 1536, rnd() * 576, 1 + 72 * rnd() ** 3, 0.4 + rnd() * 1.3)
    }
    for (let j = 0; j < 82; j++) {
      const x = rnd() * 1536,
        y = 7 + rnd() * 562,
        w = 19 + 297 * rnd() ** 3
      for (const left of [x, x - 1536]) {
        for (const lip of [1, 0]) {
          c.beginPath()
          for (let k = 0; k <= 23; k++) {
            const t = k / 23
            c.lineTo(left + w * t, y + 1.8 * Math.sin(5 * t) + rnd() + lip * 1.6)
          }
          c.strokeStyle = lip ? '#fff7d9bb' : '#38150498'
          c.lineWidth = 0.52 + w * 0.005
          c.stroke()
        }
      }
    }
    for (let i = 0; i < 13; i++) {
      c.save()
      c.translate(96 + rnd() * 1344, 41 + rnd() * 494)
      c.rotate(rnd() * 0.17 - 0.085)
      const size = 3 + 12 * rnd()
      for (let n = 0; n < 8; n++) {
        c.beginPath()
        for (let j = 0; j < 36; j++) {
          const a = (j * tau) / 36
          const radius = 1 + 0.085 * Math.sin(i + 3 * a) + 0.038 * Math.cos(7 * a + n * 0.11)
          const x = Math.cos(a) * (size * 1.43 + n * n * 1.53) * radius
          const y = Math.sin(a) * (size + 2 * n) * radius * (1 - 0.09 * n * Math.abs(Math.cos(a)))
          c.lineTo(x, y)
        }
        c.closePath()
        c.strokeStyle = n === 1 ? '#331604a6' : '#53280744'
        c.lineWidth = 0.54 + 1.87 * rnd()
        if (!n) {
          c.fillStyle = '#592a145f'
          c.fill()
        }
        c.stroke()
      }
      c.restore()
    }
  })
  tile.wrapS = tile.wrapT = RepeatWrapping
  tile.anisotropy = 8
  return tile
}

let grain: ReturnType<typeof checks>
export function timber(source: SurfaceMaterial, outside = false) {
  grain ??= checks()
  const wood = source.clone()
  wood.vertexColors = outside
  wood.customize = (s) => {
    s.uniforms.checks = { value: grain }
    s.fragmentShader =
      'uniform sampler2D checks;\n' +
      s.fragmentShader.replace(
        '/*pigment*/',
        `
      vec3 fibres=texture(checks,st*vec2(1.184,1.073)).rgb;
      diffuseColor.rgb*=mix(vec3(1.),fibres*1.43,.78);
      #ifdef TINT
        float streak=texture(map,worldSurface.xz*vec2(1.7,1.31)+vec2(.019,.037)*worldSurface.y).g;
        float splash=(1.-smoothstep(.5,1.23,worldSurface.y))*smoothstep(.15,.68,streak);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.59,.66),splash);
        diffuseColor.rgb+=vec3(.084,.046,.012)*smoothstep(.76,.98,fibres.r);
      #endif
    `,
      )
  }
  return wood
}

// A slightly crowned face, adzed bevels and a narrow recessed caulking line.
export function course(
  b: Batch,
  m: SurfaceMaterial,
  x: number,
  y: number,
  width: number,
  height: number,
  rnd: () => number,
) {
  const g = new BoxGeometry(width, height, 0.16, width > 2 ? 3 : 1, 6)
  const { position, uv } = g.attributes
  const offset = rnd() * 7,
    cut = rnd() * 3
  const dry = 0.88 + rnd() * 0.35
  const colors: number[] = []
  const crown = 0.004 + rnd() * 0.008
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i),
      v = position.getY(i),
      d = position.getZ(i)
    const j = Math.round((v / height + 0.5) * 6)
    const cross = [-0.496, -0.418, -0.33, 0.045, 0.349, 0.43, 0.49][j] * height
    const face = [-0.018, -0.003, 0.001, crown, 0.001, -0.004, -0.019][j]
    const level = [0.37, 0.85, 0.96, 1, 1.03, 1.15, 0.5][j] * dry
    const z = d + (d > 0 ? face + 0.0018 * Math.sin(cut + u * 7) : 0)
    position.setXYZ(i, u, cross, z)
    uv.setXY(i, offset + u / 2.42, cut + cross / 0.96)
    colors.push(level, level * (1.21 - 0.19 * dry), level * (1.41 - 0.38 * dry))
  }
  g.computeVertexNormals()
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  b.add(g, m, x, y, 0.007)
}

// The cross-wall logs project through each corner. Alternating shoulders
// leave a narrow ledge on which windblown snow catches.
export function corners(b: Batch, p: Palette, a: number, f: number, h: number, strips: number) {
  const rnd = sequence(719)
  const end = cut().clone()
  end.color.set('#c6a585')
  const height = h / strips
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      for (let i = 0; i < strips; i++) {
        const y = height * (i + 0.5)
        const alongX = i % 2 === 1
        const length = 0.202 + rnd() * 0.043
        const yaw = alongX ? sx * half : sz === 1 ? 0 : Math.PI
        const x = sx * a,
          z = sz * f
        const X = alongX ? sx : 0,
          Z = alongX ? 0 : sz
        const block = new BoxGeometry(0.176, height - 0.009, length + 0.091)
        const uv = block.attributes.uv
        const t = rnd()
        for (let j = 0; j < uv.count; j++) uv.setXY(j, t + uv.getX(j) * 0.15, t + uv.getY(j) * 0.14)
        b.add(block, p.rail, x + X * (length - 0.091) * 0.5, y, z + Z * (length - 0.091) * 0.5, 0, yaw)
        const cap = new PlaneGeometry(0.174, height - 0.011)
        const grain = cap.attributes.uv
        const du = rnd() * 0.26,
          dv = rnd() * 0.26
        for (let j = 0; j < 4; j++) grain.setXY(j, du + grain.getX(j) * 0.74, dv + grain.getY(j) * 0.74)
        b.add(cap, end, x + X * (length + 0.001), y, z + Z * (length + 0.001), 0, yaw)
        if (i % 5 === 2)
          b.oval(
            p.snow,
            x + X * (length - 0.048),
            y + height * 0.46,
            z + Z * (length - 0.048),
            0.088,
            0.019 + rnd() * 0.012,
            0.084,
            6,
          )
      }
    }
}

export function joinery(b: Batch, p: Palette, a: number, f: number, h: number, sauna: boolean) {
  const slope = 0.57
  const outer = f + 1.1
  const peak = h + a * slope
  for (const side of [-1, 1]) {
    // Rafter tails under the long eaves and a continuous drip edge.
    const n = Math.ceil((2 * f + 1.53) / 0.73)
    for (let j = 0; j <= n; j++) {
      const z = -f - 0.39 + (j * (2 * f + 1.53)) / n
      b.board(
        p.rail,
        side * (a + 0.285),
        h - 0.317,
        z,
        0.671,
        0.133,
        0.118,
        0.009,
        0,
        0,
        -side * Math.atan(slope),
      )
    }
    b.board(p.rail, side * (a + 0.546), h - 0.431, 0.51, 0.072, 0.152, 2 * f + 2.135, 0.006)
    b.board(p.smoked, side * (a + 0.586), h - 0.371, 0.51, 0.019, 0.041, 2 * f + 2.135, 0.004)
    // The porch truss sits ahead of the gable so the vent stays clear.
    const span = a - 0.18
    b.board(
      p.rail,
      side * span * 0.5,
      peak - 0.19 - span * slope * 0.5,
      outer,
      span * Math.hypot(1, slope),
      0.146,
      0.153,
      0.009,
      0,
      0,
      -side * Math.atan(slope),
    )
    const x = span * 0.51
    const rise = (a - x) * slope - 0.127
    b.board(
      p.rail,
      side * x * 0.5,
      h - 0.055 + rise * 0.5,
      outer,
      Math.hypot(x, rise),
      0.097,
      0.114,
      0.007,
      0,
      0,
      side * Math.atan(rise / x),
    )
    for (const y of [h - 0.114, h - 0.78]) {
      b.pole(p.light, side * span, y, outer + 0.089, 0.028, 0.026, half, 0, 0.026, 10)
      b.add(new CircleGeometry(0.011, 7), p.iron, side * span, y, outer + 0.103)
    }
    for (const y of [h - 0.851, h - 0.362, 0.238]) {
      b.board(p.iron, side * span, y, outer, 0.192, 0.038, 0.192, 0.003)
      b.pole(p.graphite, side * span, y, outer + 0.099, 0.011, 0.009, half, 0, 0.009, 6)
    }
    // A second lip below the verge board makes its shadow line legible.
    b.board(
      p.rail,
      side * (a + 0.58) * 0.5,
      peak - 0.137 - (a + 0.58) * slope * 0.5,
      f + 1.621,
      (a + 0.58) * Math.hypot(1, slope) + 0.24,
      0.071,
      0.067,
      0.005,
      0,
      0,
      -side * Math.atan(slope),
    )
  }
  b.board(p.rail, 0, h + a * slope * 0.5 - 0.103, outer, 0.164, a * slope - 0.02, 0.162, 0.01)
  b.board(p.iron, 0, h + 0.037, outer, 0.174, 0.053, 0.173, 0.004)
  b.pole(p.light, 0, h - 0.104, outer + 0.091, 0.029, 0.025, half)
  // Raised collars where the flue passes through the ceiling and the roof.
  const sx = sauna ? -1.34 : -2.04,
    sz = sauna ? -0.9 : -1.78
  for (const y of [h - 0.144, h - 0.18, peak + 0.24, peak + 0.556]) {
    const r = y < h ? 0.176 : 0.216
    b.pole(p.graphite, sx, y, sz, r, 0.034, 0, 0, r, 32)
  }
}
