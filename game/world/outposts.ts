import { BoxGeometry, CylinderGeometry, PlaneGeometry, SurfaceMaterial, TorusGeometry, type Scene } from '../engine/index.ts'
import { snow, type Grounds, type Point } from '../grounds.ts'
import { headland, summit, cove, signal, landing, isleSnow, paths, isleRadius } from '../region.ts'
import { Batch, half, sequence, tau, light, glow, painted, type Palette } from './kit.ts'
import { drift } from './porch.ts'
import { lantern } from './hearth.ts'
import { boulder, mineral } from './mineral.ts'
import { roofSnow } from './roofsnow.ts'
import { sledSigns } from './sledsigns.ts'
import { sledway } from '../sledway.ts'

export function outposts(
  scene: Scene,
  p: Palette,
  grounds: Grounds,
  shade: (x: number, z: number, r: number, k: number) => void,
) {
  const b = new Batch(),
    rand = sequence(634)
  const red = p.red.clone()
  red.color.set('#a43b2e')
  const amber = p.light.clone()
  amber.color.set('#eda542')
  const frost = new SurfaceMaterial({ color: '#8fb0cf', roughness: 0.17 })
  const lights: Point[] = []
  function post(x: number, y: number, z: number, h: number) {
    b.pole(p.rail, x, y + h * 0.5 - 0.14, z, 0.118, h + 0.28, 0, 0, 0.1, 11)
    b.oval(p.snow, x, y + h - 0.004, z, 0.137, 0.044, 0.131, 14)
    b.pole(p.iron, x, y + h - 0.132, z, 0.116, 0.068)
    lantern(b, p, scene, x, y + h, z)
    lights.push([x, y + h + 0.19, z])
    shade(x, z, 0.58, 0.79)
    grounds.scatter(x, z, 0.21).post = true
  }
  const heartwood = p.dark.clone()
  heartwood.color.set('#b89977')
  const worn = p.light.clone()
  worn.color.set('#c8a687')
  const steel = p.iron.clone()
  steel.color.set('#948272')
  const seatNoise = sequence(714)
  function seat(x: number, y: number, z: number, w: number) {
    const jitter = () => seatNoise() - 0.5
    for (const sign of [-1, 1]) {
      const postX = x + sign * w * 0.36
      b.pole(p.bark, postX, y + 0.105, z, 0.158, 0.576, 0, 0, 0.159, 12)
      b.board(p.rail, postX, y + 0.674, z + 0.25, 0.084, 0.735, 0.082, 0.009, 0, 0.135)
      b.board(p.rail, postX, y + 0.335, z, 0.098, 0.104, 0.571)
      b.stick(p.dark, [postX, y + 0.128, z], [postX - sign * 0.289, y + 0.362, z], 0.049, 0.046, 9)
      b.pole(steel, postX, y + 0.237, z, 0.161, 0.042, 0, 0, 0.162, 17)
      b.oval(p.snow, postX, y - 0.02, z, 0.265, 0.103, 0.221, 13)
      shade(postX, z, 0.61, 0.69)
    }
    b.board(p.rail, x, y + 0.352, z, w * 0.75, 0.082, 0.092, 0.006)
    // Worn seating strips, dark underside and a slight sag in the slats.
    for (let j = -2; j <= 2; j++) {
      const top = y + 0.426 + jitter() * 0.004,
        row = z + 0.102 * j
      b.board(
        j % 2 === 0 ? heartwood : worn,
        x + jitter() * 0.018,
        top,
        row,
        w + jitter() * 0.023,
        0.084,
        0.094,
        0.008,
        0,
        jitter() * 0.031,
      )
      for (const side of [-1, 1]) {
        const x0 = x + side * w * 0.36 + jitter() * 0.005
        b.pole(p.iron, x0, top + 0.042, row, 0.011, 0.002)
        b.pole(steel, x0, top + 0.043, row, 0.008, 0.003, 0, 0, 0.007, 6)
      }
    }
    for (let j = 0; j < 3; j++) {
      const center = y + 0.702 + j * 0.128,
        front = z + 0.181 + 0.017 * j
      b.board(
        j === 1 ? heartwood : worn,
        x + jitter() * 0.012,
        center,
        front,
        w + jitter() * 0.027,
        0.116,
        0.05,
        0.007,
        0,
        0.134,
      )
      for (const side of [-1, 1]) {
        const bx = x + side * w * 0.36 + jitter() * 0.006
        b.pole(p.iron, bx, center, front - 0.026, 0.019, 0.004, half + 0.134, 0, 0.018, 14)
        b.pole(steel, bx, center, front - 0.031, 0.012, 0.009, half + 0.134, 0, 0.011, 6)
        // Thin traces of rust streak away from the countersunk washers.
        b.stick(
          p.rail,
          [bx, center - 0.016, front - 0.027],
          [bx + jitter() * 0.008, center - 0.054, front - 0.032],
          0.0045,
          0.001,
          4,
        )
        for (let n = 0; n < 3; n++) {
          const crack = center + jitter() * 0.067
          const outer = x + side * (w * 0.496)
          const v = front - 0.0255 + (crack - center) * 0.135
          b.stick(
            p.rail,
            [outer, crack, v],
            [outer - side * (0.076 + seatNoise() * 0.19), crack + 0.002, v + 0.0004],
            0.002,
            0.0003,
            4,
          )
        }
      }
    }
    for (const side of [-1, 1]) {
      const shift = side * (w * 0.5 - 0.159)
      for (let j = 0; j < 16; j++) {
        const a = 0.325 * j - 0.28
        const u = x + shift + side * 0.107 * Math.cos(a)
        const v = z + 0.134 * Math.sin(a) + 0.056
        const lump = 0.02 + seatNoise() * 0.043
        b.oval(p.snow, u, y + 0.464, v, 0.068 + seatNoise() * 0.082, lump, 0.056 + seatNoise() * 0.052, 8)
      }
    }
    for (let j = 0; j <= 15; j++) {
      const u = x + w * (j / 15 - 0.5) * 0.953
      const amount = 0.024 + 0.029 * seatNoise()
      b.oval(
        p.snow,
        u,
        y + 1.016,
        z + 0.225 + jitter() * 0.023,
        w * 0.068,
        amount,
        0.043 + seatNoise() * 0.021,
        9,
      )
      if (j % 3 === 2)
        b.pole(frost, u, y + 1.004, z + 0.182, 0.001, 0.043 + seatNoise() * 0.06, 0, 0, 0.009, 6)
    }
    shade(x, z, 1.7, 0.62)
  }
  function plaque(x: number, y: number, z: number, name: string, yaw = 0) {
    const face = painted(768, 144, (c) => {
      c.fillStyle = '#523421'
      c.fillRect(0, 0, 768, 144)
      for (let i = 0; i < 380; i++) {
        c.fillStyle = i % 2 ? '#2b190e39' : '#dfbe8d24'
        c.fillRect(rand() * 840 - 66, rand() * 144, rand() * 260, 1.4)
      }
      c.textAlign = 'center'
      c.font = 'bold 79px Georgia'
      c.fillStyle = '#291403'
      c.fillText(name, 386, 106)
      c.fillStyle = '#f7e4ad'
      c.fillText(name, 384, 103)
      for (const a of [23, 745]) {
        c.beginPath()
        c.arc(a, 72, 8, 0, tau)
        c.fill()
      }
    })
    const mat = new SurfaceMaterial({ map: face, roughness: 0.83 })
    b.board(p.dark, x + 0.042 * Math.sin(yaw), y, z + 0.042 * Math.cos(yaw), 1.43, 0.277, 0.061, 0.013, yaw)
    b.add(new PlaneGeometry(1.39, 0.26), mat, x + 0.074 * Math.sin(yaw), y, z + 0.074 * Math.cos(yaw), 0, yaw)
    b.board(
      p.snow,
      x + 0.042 * Math.sin(yaw),
      y + 0.145,
      z + 0.042 * Math.cos(yaw),
      1.435,
      0.033,
      0.085,
      0.012,
      yaw,
    )
  }
  // Open-fronted laavu built from staggered log courses with cut ends.
  {
    const { x, z } = headland,
      y = snow(x, z)
    seat(x, y, z, 2.38)
    for (let row = 0; row < 12; row++) {
      const top = y + 0.041 + row * 0.151
      b.pole(p.dark, x, top, z + 1.04, 0.091, 4.55, 0, half, 0.091, 14)
      const d = 3.61 + (row % 2) * 0.111
      for (const sign of [-1, 1]) {
        const u = x + sign * 2.08
        b.pole(p.rail, u, top, z - 0.54, 0.091, d, half, 0, 0.091, 14)
        b.pole(p.end, u, top, z - 0.54 - d * 0.5, 0.081, 0.012, half)
      }
    }
    for (const side of [-1, 1]) {
      b.pole(p.dark, x + side * 2.03, y + 1.18, z - 2.24, 0.105, 2.69)
      b.stick(p.dark, [x + side * 2.02, y + 1.61, z - 2.24], [x + side * 1.3, y + 2.39, z - 2.24], 0.092)
    }
    for (let j = -4; j <= 4; j++) {
      b.pole(p.bark, x + j * 0.56, y + 2.076, z - 0.655, 0.081, 4.35, half + 0.162)
    }
    b.board(p.smoked, x, y + 2.16, z - 0.66, 4.97, 0.117, 4.34, 0.021, 0, 0.162)
    b.add(roofSnow(4.52, 0.36, 5.14, -1, x), p.snow, x, y + 2.366, z - 0.637, 0, half, 0.162)
    b.board(p.dark, x, y + 2.4, z - 2.81, 4.99, 0.25, 0.106)
    for (let j = 0; j < 76; j++) {
      const u = x + 4.82 * (rand() - 0.5),
        d = 0.036 + 0.234 * rand() ** 3
      b.pole(frost, u, y + 2.33 - d * 0.5, z - 2.869, 0.001, d, 0, 0, 0.013, 6)
    }
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 5 - j; k++) {
        const u = x + 1.3 + 0.14 * k + 0.07 * j
        b.pole(p.bark, u, y + 0.073 + 0.124 * j, z + 0.18, 0.074, 0.68, half)
        b.pole(p.end, u, y + 0.073 + 0.124 * j, z - 0.164, 0.067, 0.008, half)
      }
    plaque(x, y + 2.396, z - 2.91, 'LAAVU', Math.PI)
    post(x + 1.75, y, z - 1.88, 0.72)
    shade(x, z - 1.14, 3.6, 0.73)
    shade(x, z - 0.42, 2.51, 0.76)
  }
  {
    const { x, z } = summit,
      y = snow(x, z)
    seat(x, y, z, 2.36)
    post(x - 1.64, y, z - 0.11, 0.842)
    const u = x + 2.41,
      h = snow(u, z)
    for (let j = 0; j < 7; j++) {
      const w = 0.76 - 0.097 * j
      mineral(b, p.fieldstone, u + 0.068 * Math.sin(j * 2), h + j * 0.217, z, w, 0.168, w * 0.81, false, 2)
      mineral(
        b,
        p.snow,
        u + 0.068 * Math.sin(j * 2),
        h + j * 0.217 + 0.083,
        z,
        w * 0.85,
        0.1,
        w * 0.67,
        true,
        2,
      )
    }
    grounds.scatter(u, z, 1.32)
    shade(u, z, 1.63, 0.74)
  }
  function jetty(x: number, z: number, n: number) {
    const d = n * 0.213
    for (let j = 0; j < n; j++) {
      const v = z + 0.213 * j
      b.board(j % 4 === 0 ? p.rail : p.dark, x, 0.331, v, 2.17 + rand() * 0.035, 0.128, 0.206, 0.009)
      for (const side of [-1, 1]) b.pole(p.iron, x + 0.821 * side, 0.397, v, 0.012, 0.007, 0, 0, 0.013, 6)
    }
    for (const side of [-1, 1]) {
      b.box(p.rail, x + 0.83 * side, 0.19, z + d * 0.5 - 0.11, 0.135, 0.186, d)
      // Long banks where nobody steps, with gaps that boots have broken.
      for (let at = -0.1; at < d - 0.7; ) {
        const long = Math.min(d - at, 1.3 + rand() * 2.6)
        drift(b, p, x + (0.98 + rand() * 0.05) * side, 0.388, z + at + long / 2, long, 0.13 + rand() * 0.07, 0.06 + rand() * 0.05, half, 0, at + side)
        at += long * 0.94 + (rand() < 0.4 ? rand() * 0.7 : 0)
      }
      for (let j = 0; j <= 3; j++) {
        const v = z + ((d - 0.18) * j) / 3
        b.pole(p.bark, x + side * 0.97, 0.17, v, 0.117, 1.19)
        b.oval(p.snow, x + side * 0.97, 0.772, v, 0.138, 0.046, 0.132, 14)
        b.pole(p.iron, x + side * 0.97, 0.648, v, 0.118, 0.054)
      }
    }
  }
  jetty(cove.x, -9.7, 60)
  seat(cove.x, 0.395, -9.19, 1.79)
  post(cove.x - 0.97, 0.395, -9.7, 0.479)
  post(cove.x + 0.97, 0.395, -9.7, 0.479)
  jetty(landing.x, landing.z - 6.94, 41)
  for (const sign of [-1, 1]) post(landing.x + sign * 0.98, 0.395, landing.z + 1.62, 0.58)
  // A striped timber daymark and its lantern gallery on the skerry.
  const { x, z } = signal,
    y = isleSnow(x, z)
  grounds.scatter(x, z, 2.39)
  shade(x, z, 3.31, 0.85)
  // Limewash over the same boards.
  const chalk = p.white.clone()
  chalk.roughness = 0.78
  chalk.color.set('#e9e0cf')
  const oxide = red.clone()
  oxide.color.set('#bb4a3a')
  // Blown snow takes the blue of the open ground around it.
  const blown = p.snow.clone()
  blown.customize = p.snow.customize
  blown.color.r *= 0.6
  blown.color.g *= 0.7
  blown.color.b *= 0.82
  // A dry stone footing carries the tower.
  b.pole(p.black, x, y - 0.13, z, 1.5, 1.13, 0, 0, 1.3, 32)
  for (let row = -2; row < 4; row++)
    for (let j = 0; j < 19; j++) {
      const a = ((j + 0.5 * Math.abs(row % 2) + 0.2 * rand()) * tau) / 19,
        r = 1.52 - Math.max(0, row) * 0.065
      const wide = 0.27 + rand() * 0.05
      mineral(b, (j + row + 7) % 7 ? p.fieldstone : p.rock, x + Math.sin(a) * r, y - 0.4 + row * 0.235, z + Math.cos(a) * r, wide, 0.135 + rand() * 0.02, wide, false, 2)
    }
  b.pole(p.rock, x, y + 0.41, z, 1.4, 0.07, 0, 0, 1.36, 48)
  // Upright boards, each painted and weathered on its own.
  const count = 44
  for (let k = 0; k < 3; k++) {
    const tall = 1.78,
      foot = 1.23 - k * 0.19
    b.pole(p.black, x, y + 1.33 + k * tall, z, foot - 0.03, tall, 0, 0, foot - 0.22, 32)
    for (let j = 0; j < count; j++) {
      const g = new BoxGeometry(1, tall, 0.036)
      const { position, uv } = g.attributes
      const proud = rand() * 0.007,
        cut = rand() * 3
      for (let i = 0; i < position.count; i++) {
        const h = position.getY(i),
          r = foot - 0.19 * (h / tall + 0.5)
        const px = position.getX(i) * ((tau * r) / count - 0.007)
        uv.setXY(i, cut + h / 1.55, j * 0.31 + px / 0.87)
        position.setXYZ(i, px, h, r + proud + position.getZ(i))
      }
      g.computeVertexNormals()
      b.add(g, k === 1 ? chalk : oxide, x, y + 1.33 + k * tall, z, 0, (j * tau) / count)
    }
    b.shaft(p.rail, x, y + 0.45 + k * tall, z, foot + 0.045, 0.07, 0, 0, foot + 0.035, 48)
  }
  // Snow has blown up against the footing, deepest in the lee.
  const skirt = new CylinderGeometry(1.36, 2.7, 1, 72, 7, true)
  for (let i = 0; i < skirt.attributes.position.count; i++) {
    const { position, uv } = skirt.attributes
    const t = position.getY(i) + 0.5,
      a = Math.atan2(position.getX(i), position.getZ(i))
    const lee = 0.5 + 0.5 * Math.cos(a - 2.5)
    const door = Math.min(1, Math.abs(a) / 0.75) ** 2
    const high = (0.1 + 0.42 * lee + 0.05 * Math.sin(5 * a + 1) + 0.03 * Math.sin(11 * a)) * door
    const r = 1.36 + (1 - t) * (0.55 + 0.75 * lee)
    const px = Math.sin(a) * r,
      pz = Math.cos(a) * r
    position.setXYZ(i, px, isleSnow(x + px, z + pz) - 0.03 + high * t * t * (3 - 2 * t), pz)
    uv.setXY(i, (x + px) * 0.42, (z + pz) * 0.42)
  }
  skirt.computeVertexNormals()
  b.add(skirt, blown, x, 0, z)
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 16,
      dx = Math.sin(a),
      dz = Math.cos(a)
    // Brackets carry the gallery.
    if (j % 2) b.stick(p.rail, [x + 0.7 * dx, y + 5.25, z + 0.7 * dz], [x + 1.22 * dx, y + 5.72, z + 1.22 * dz], 0.036)
    if (j % 2 === 0) b.pole(p.iron, x + 1.21 * dx, y + 6.28, z + 1.21 * dz, 0.028, 0.94)
  }
  for (const h of [6.28, 6.7]) b.add(new TorusGeometry(1.21, 0.022, 6, 48), p.iron, x, y + h, z, half)
  b.shaft(p.rail, x, y + 5.79, z, 1.31, 0.1, 0, 0, 1.31, 48)
  b.pole(p.iron, x, y + 5.86, z, 1.325, 0.07, 0, 0, 1.325, 48)
  b.pole(p.snow, x, y + 5.914, z, 1.312, 0.06, 0, 0, 1.27, 48)
  b.pole(p.glow, x, y + 6.437, z, 0.604, 0.938, 0, 0, 0.604, 12)
  for (let j = 0; j < 12; j++)
    b.pole(
      p.iron,
      x + 0.61 * Math.cos((tau * j) / 12),
      y + 6.44,
      z + 0.61 * Math.sin((tau * j) / 12),
      0.035,
      0.99,
    )
  b.pole(p.graphite, x, y + 7.18, z, 0.93, 0.571, 0, 0, 0.061, 40)
  b.pole(p.snow, x, y + 7.27, z, 0.941, 0.573, 0, 0, 0.06, 40)
  b.pole(p.brass, x, y + 7.68, z, 0.027, 0.53)
  b.oval(p.brass, x, y + 7.966, z, 0.082, 0.082, 0.082)
  // The guest book waits in a small roofed box beside the door.
  const box = x + 0.62
  b.board(p.smoked, box, y + 1.28, z + 1.17, 0.4, 0.34, 0.2, 0.008)
  b.board(red, box, y + 1.28, z + 1.276, 0.34, 0.27, 0.018, 0.005)
  b.board(p.smoked, box, y + 1.475, z + 1.19, 0.5, 0.035, 0.32, 0.006)
  b.board(p.snow, box, y + 1.508, z + 1.18, 0.48, 0.04, 0.3, 0.016)
  b.oval(p.brass, box + 0.12, y + 1.27, z + 1.292, 0.016, 0.016, 0.012)
  b.stick(p.iron, [box, y + 0.42, z + 1.13], [box, y + 1.12, z + 1.17], 0.028)
  const lens = glow(scene, x, y + 6.51, z + 0.66, 6, 0.77)
  b.board(p.smoked, x, y + 1.23, z + 1.17, 0.77, 1.73, 0.153)
  b.board(p.white, x, y + 2.118, z + 1.18, 0.92, 0.102, 0.213)
  b.oval(p.brass, x - 0.27, y + 1.14, z + 1.27, 0.051, 0.051, 0.055)
  for (let j = 0; j < 4; j++) {
    b.board(p.fieldstone, x, y + 0.32 - 0.138 * j, z + 1.46 + 0.28 * j, 1.18, 0.22, 0.29, 0.03)
    b.board(p.snow, x + 0.01 * j, y + 0.436 - 0.138 * j, z + 1.47 + 0.28 * j, 1.13, 0.045, 0.262, 0.02)
  }
  for (let j = 0; j < 48; j++) {
    const a = (tau * j) / 48,
      u = landing.x + 12.4 * Math.sin(a),
      v = signal.z + 9.62 * Math.cos(a)
    if (Math.abs(u - landing.x) < 2.91 || isleRadius(u, v) < 0.885) continue
    const r = 0.4 + rand() * 0.84
    boulder(b, p, u, -0.02, v, r, 0.62)
  }
  // Amber bands repeat along the same route that is printed on the map.
  for (const path of paths)
    for (let j = 1; j < path.length; j++) {
      const [a, c] = path[j - 1],
        [u, v] = path[j]
      const d = Math.hypot(u - a, v - c)
      if (d < 4) continue
      const xx = (u + a) / 2 - (1.42 * (v - c)) / d,
        zz = (v + c) / 2 + (1.42 * (u - a)) / d
      // The groomed trails stay free. They have signs of their own.
      if (sledway(xx, zz) < 2.8) continue
      const y = snow(xx, zz)
      b.pole(p.rail, xx, y + 0.427, zz, 0.058, 1.1, 0, 0, 0.05, 8)
      for (let i = 0; i < 5; i++) {
        const a = rand() * tau,
          d = 0.13 + rand() * 0.43,
          dx = Math.cos(a) * d,
          dz = Math.sin(a) * d
        b.stick(
          p.end,
          [xx + dx, y - 0.084, zz + dz],
          [xx + dx * 1.38, y + 0.14 + rand() * 0.25, zz + dz * 1.38],
          0.008,
          0.002,
          4,
        )
      }
      b.pole(amber, xx, y + 0.807, zz, 0.06, 0.158, 0, 0, 0.059, 8)
      b.oval(p.snow, xx, y + 0.98, zz, 0.07, 0.044, 0.07)
      grounds.scatter(xx, zz, 0.12).post = true
      shade(xx, zz, 0.33, 0.6)
    }
  for (const [x, z, title, yaw = Math.PI] of [
    [-6.47, 11.41, 'LAAVU  ›'],
    [0.87, 14.21, '‹  VAARA'],
    [40.5, 12.4, 'RANTA  ›', 0],
  ] as const) {
    const h = snow(x, z)
    b.pole(p.rail, x, h + 0.68, z, 0.066, 1.55)
    plaque(x, h + 1.32, z, title, yaw)
    grounds.scatter(x, z, 0.13)
  }
  sledSigns(b, p, grounds, shade, plaque)
  b.strew(scene, 40, false)
  // Reuse one local lamp as the player moves between pools of light.
  const local = light(scene, 0, 0, 0, 0, 5.9)
  lights.push([signal.x, y + 2.4, signal.z + 1.86])
  return (t: number, x: number, z: number) => {
    const sweep = Math.pow(Math.max(0, Math.cos(t * 1.54)), 14)
    lens.material.opacity = 0.46 + sweep * 0.51
    lens.scale.setScalar(5.4 + 2.84 * sweep)
    let nearest = 64
    for (const [a, h, c] of lights) {
      const d = (x - a) ** 2 + (z - c) ** 2
      if (d < nearest) {
        nearest = d
        local.position.set(a, h, c + 0.17)
      }
    }
    local.intensity = Math.min(1, (64 - nearest) / 19) * (3.87 + 0.12 * Math.sin(8 * t))
  }
}
