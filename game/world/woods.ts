import { handheld } from '../device.ts'
import {
  BufferAttribute,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Geometry,
  InstancedMesh,
  Matrix4,
  RepeatWrapping,
  SRGBColorSpace,
  SurfaceMaterial,
  UnlitMaterial,
  Vector2,
  Vector3,
  type Scene,
  type Texture,
  coarse,
  standIn,
  within,
} from '../engine/index.ts'
import { snow } from '../grounds.ts'
import { sequence, tau, type Palette } from './kit.ts'
import { daylit, partBoughs } from './woodlight.ts'
import { woodlandWind } from './wind.ts'

type Paint = (c: CanvasRenderingContext2D) => void
function sheet(w: number, h: number, back: number[], paint: Paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.lineCap = 'round'
  paint(c)
  const image = c.getImageData(0, 0, w, h).data
  const pixels = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        j = ((h - 1 - y) * w + x) * 4
      for (let k = 0; k < 3; k++) pixels[j + k] = image[i + 3] > 8 ? image[i + k] : back[k]
      pixels[j + 3] = image[i + 3]
    }
  const map = new DataTexture(pixels, w, h)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}
// Two sprays of birch twigs, attached at the left edge and coated in rime:
// one full, one long and thin. The other two cells hold clouds of pine
// needles under pads of fresh snow.
function sprays() {
  // Painted in units of a 2048 sheet and stored at twice that size, so that
  // single needles stay thin when a branch hangs in front of the camera.
  // Phones keep the small sheet to save memory.
  const fine = handheld ? 1 : 2
  return sheet(2048 * fine, 512 * fine, [142, 150, 163], (c) => {
    c.scale(fine, fine)
    const r = sequence(6121)
    const twig = (x: number, y: number, a: number, l: number, w: number, deep: number) => {
      const steps = Math.max(4, Math.round(l / 11))
      const points: number[][] = [[x, y]]
      for (let i = 0; i < steps; i++) {
        // Thin wood bends under its own weight and the frost.
        a += (r() - 0.5) * 0.17 + (0.09 + 0.05 * deep) * (Math.PI / 2 - a) * 0.5
        x += (Math.cos(a) * l) / steps
        y += (Math.sin(a) * l) / steps
        points.push([x, y])
        if (deep < 3 && i > 0 && r() < [0.62, 0.36, 0.16][deep]) {
          const side = i % 2 ? 1 : -1
          twig(x, y, a + side * (0.45 + 0.35 * r()), l * (0.33 + 0.27 * r()) * (1 - (0.4 * i) / steps), w * 0.62, deep + 1)
        }
      }
      for (const [shift, tone, k] of [
        [0, deep ? '#5a534f' : '#4a4340', 1],
        [-0.5, '#dfe8f3', 0.62],
      ] as const) {
        c.strokeStyle = tone
        c.beginPath()
        points.forEach(([px, py], i) => {
          const yy = py + shift * w
          if (i) c.lineTo(px, yy)
          else c.moveTo(px, yy)
        })
        c.lineWidth = Math.max(1.3, w * k)
        c.stroke()
      }
      // Needles of hoar frost and a few catkins along the outer twigs.
      if (deep > 0)
        for (const [px, py] of points) {
          c.fillStyle = 'rgba(232,240,250,.86)'
          for (let k = 0; k < 2; k++) {
            c.beginPath()
            c.arc(px + 4 * (r() - 0.5), py + 4 * (r() - 0.5), 0.7 + 0.9 * r(), 0, tau)
            c.fill()
          }
        }
    }
    for (const thin of [0, 1]) {
      c.save()
      c.beginPath()
      c.rect(2 + 512 * thin, 2, 506, 508)
      c.clip()
      // Twigs end freely. None may reach the border of its cell.
      for (let i = 0; i < 3; i++)
        twig(3 + 512 * thin, 154 + 7 * i, (thin ? -0.25 : -0.62) + 0.42 * i, (thin ? 290 : 262) + 60 * r(), 4.4, thin)
      c.restore()
    }
    for (const left of [1024, 1536]) {
    c.save()
    c.beginPath()
    c.rect(left + 4, 2, 504, 508)
    c.clip()
    // A cloud of separate tufts at the ends of forked twigs. Each one is a
    // small brush of finger-long needles with its own pad of snow, and the
    // gaps between them let the sky through.
    const middle = left + 256
    const tufts: number[][] = []
    for (let tries = 0; tufts.length < 38 && tries < 2600; tries++) {
      const a = tau * r(),
        d = Math.sqrt(r())
      const x = middle + Math.cos(a) * d * 190,
        y = 268 + Math.sin(a) * d * 122
      if (tufts.every(([u, v]) => Math.hypot(u - x, (v - y) * 1.35) > 37)) tufts.push([x, y])
    }
    c.strokeStyle = '#4b3a33'
    for (const [x, y] of tufts) {
      const mx = middle + (x - middle) * 0.45,
        my = 352 + (y - 352) * 0.3
      c.lineWidth = 3.4
      c.beginPath()
      c.moveTo(middle, 380)
      c.lineTo(mx, my)
      c.stroke()
      c.lineWidth = 1.8
      c.beginPath()
      c.moveTo(mx, my)
      c.quadraticCurveTo(x, my, x, y + 11)
      c.stroke()
    }
    tufts.sort((p, q) => p[1] - q[1])
    for (const [x, y] of tufts) {
      const aged = 0.8 + 0.35 * r()
      for (let j = 0; j < 7; j++) {
        const aim = -Math.PI / 2 + (j / 6 - 0.5) * 4.1 + 0.5 * (r() - 0.5),
          l = 12 + 11 * r()
        for (let k = 0; k < 40; k++) {
          const t = 0.15 + 0.85 * r(),
            side = k % 2 ? 1 : -1
          const sx = x + Math.cos(aim) * l * t,
            sy = y + 9 + Math.sin(aim) * l * t * 0.8
          const b = aim + side * (0.16 + 0.62 * r()),
            n = 9 + 8 * r()
          const g = aged * (0.36 + 0.72 * r()) * (0.72 + 0.5 * Math.min(1, Math.max(0, (y + 17 - sy) / 28)))
          // Some needles are white with rime, a few have turned yellow.
          const pale = k % 5 === 0 ? [168, 186, 194] : k % 9 === 0 ? [138, 122, 70] : [88, 112, 80]
          c.strokeStyle = `rgb(${pale.map((v) => Math.round(v * g)).join()})`
          c.lineWidth = 0.85
          c.beginPath()
          c.moveTo(sx, sy)
          c.lineTo(sx + Math.cos(b) * n, sy + Math.sin(b) * n)
          c.stroke()
        }
      }
      // Snow settles in a few large pillows across neighbouring tufts and
      // leaves the rest green. The second cell carries less.
      const order = tufts.findIndex((t) => t[0] === x && t[1] === y)
      if (left > 1024 ? order % 5 !== 1 : order % 5 !== 1 && order % 5 !== 3) continue
      const wide = 34 + 40 * r(),
        high = 9 + 13 * r(),
        lean = (r() - 0.5) * 14,
        tilt = (r() - 0.5) * 0.4,
        wave = tau * r()
      for (let k = 0; k < 900; k++) {
        const u = r() * 2 - 1
        const top = high * Math.sqrt(1 - u * u) * (0.62 + 0.24 * Math.sin(u * 6 + wave) + 0.14 * Math.sin(u * 15 + 2 * wave))
        const lift = top * Math.sqrt(k / 900) * (0.75 + 0.25 * r())
        const sag = 4 * u * u + 4 * Math.sin(u * 11 + wave) + 3 * Math.sin(u * 23 + 2 * wave)
        // Blue-grey below, bright along the crown.
        const v = 0.6 + 0.36 * (lift / high) + 0.05 * r()
        c.fillStyle = `rgb(${[230, 240, 252].map((q) => Math.round(q * v)).join()})`
        c.beginPath()
        c.arc(x + lean + u * wide, y - 4 - lift + sag * (1 - lift / high) + tilt * u * wide, 1.2 + 1.7 * r(), 0, tau)
        c.fill()
      }
      for (let k = 0; k < 16; k++) {
        const u = r() * 2 - 1,
          sx = x + u * wide,
          sy = y - high * 0.5 * r()
        c.lineWidth = 0.8
        c.strokeStyle = k % 3 ? '#33473a' : '#7f938c'
        c.beginPath()
        c.moveTo(sx, sy)
        c.lineTo(sx + u * 7 + 6 * (r() - 0.5), sy - 6 - 9 * r())
        c.stroke()
      }
    }
    c.restore()
    }
  })
}
// Paper bark. Fine horizontal pores, curling edges and black scars where
// limbs were shed. It repeats every three metres of stem.
let bark: Texture | undefined
// The standing trees and the cut lengths share one sheet.
export const paperBark = () => (bark ??= drawBark())
function drawBark() {
  const map = sheet(256, 1024, [220, 214, 206], (c) => {
    const r = sequence(1187)
    c.fillStyle = '#dcd6cd'
    c.fillRect(0, 0, 256, 1024)
    const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
      for (const dx of [-256, 0, 256]) for (const dy of [-1024, 0, 1024]) draw(x + dx, y + dy)
    }
    for (let i = 0; i < 240; i++) {
      const v = r()
      c.fillStyle = v < 0.45 ? 'rgba(246,243,238,.3)' : v < 0.8 ? 'rgba(168,160,156,.2)' : 'rgba(206,164,130,.2)'
      const w = 24 + 80 * r(),
        h = 3 + 26 * r() ** 2
      wrap(256 * r(), 1024 * r(), (x, y) => {
        c.beginPath()
        c.ellipse(x, y, w, h, 0, 0, tau)
        c.fill()
      })
    }
    for (let i = 0; i < 520; i++) {
      const w = 5 + 38 * r() ** 2.4,
        h = 0.8 + 1.7 * r()
      c.fillStyle = `rgba(${70 + 40 * r()},${60 + 30 * r()},58,${0.35 + 0.5 * r()})`
      wrap(256 * r(), 1024 * r(), (x, y) => {
        c.beginPath()
        c.ellipse(x, y, w, h, 0, 0, tau)
        c.fill()
      })
    }
    for (let i = 0; i < 15; i++) {
      const w = 16 + 26 * r(),
        h = 7 + 15 * r()
      const jag = Array.from({ length: 22 }, () => 0.62 + 0.55 * r())
      wrap(256 * r(), 1024 * r(), (x, y) => {
        c.fillStyle = 'rgba(38,33,34,.93)'
        c.beginPath()
        jag.forEach((k, j) => {
          const a = (j / jag.length) * tau
          // Scars open into the chevron that every birch carries.
          const px = x + Math.cos(a) * w * k,
            py = y + Math.sin(a) * h * k + Math.abs(Math.cos(a)) * h * 0.9
          if (j) c.lineTo(px, py)
          else c.moveTo(px, py)
        })
        c.fill()
      })
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  return map
}

class Model {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  index: number[] = []
  tube(path: Vector3[], radii: number[], sides: number, tone: (f: number, up: number) => number[]) {
    const first = this.pos.length / 3
    const n = path.length
    let along = 0
    for (let i = 0; i < n; i++) {
      const dir = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize()
      if (i) along += path[i].clone().sub(path[i - 1]).length()
      const side = dir
        .clone()
        .cross(Math.abs(dir.y) > 0.9 ? vec(1, 0, 0) : vec(0, 1, 0))
        .normalize()
      const up = side.clone().cross(dir)
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * tau
        const v = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
        this.pos.push(...path[i].clone().addScaledVector(v, radii[i]).toArray())
        this.nor.push(v.x, v.y, v.z)
        this.uv.push(k / sides, along * 2.6)
        this.col.push(...tone(i / (n - 1), v.y))
        if (i && k) {
          const p = first + i * (sides + 1) + k,
            q = p - sides - 1
          this.index.push(q - 1, p - 1, q, q, p - 1, p)
        }
      }
    }
  }
  // Quad spanned by an axis and a width vector, starting at its left edge.
  card(at: Vector3, axis: Vector3, wide: Vector3, cell: 0 | 1 | 2 | 3, light: number, flip = false) {
    const first = this.pos.length / 3
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      this.pos.push(...at.clone().addScaledVector(axis, u).addScaledVector(wide, v).toArray())
      this.nor.push(0, 1, 0)
      this.uv.push((cell + 0.004 + 0.992 * (flip ? 1 - u : u)) / 4, v)
      const k = light * (0.7 + 0.36 * v + 0.12 * u)
      this.col.push(k, k, k)
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  build() {
    const g = new Geometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3))
    g.index = new BufferAttribute(new Uint32Array(this.index), 1)
    return g
  }
}
const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)

// Every model is one unit tall. Mountain birch often shares one root
// between two or three stems that lean away from each other.
function birch(seed: number, stems: number) {
  const r = sequence(seed)
  const wood = new Model(),
    twigs = new Model()
  for (let s = 0; s < stems; s++) {
    const tall = s ? 0.72 + 0.16 * r() : 0.97
    const turn = (s / stems) * tau + r()
    const lean = stems > 1 ? 0.13 + 0.08 * r() : 0.035
    const phase = r() * tau
    const at = (u: number) =>
      vec(
        Math.cos(turn) * lean * Math.sin(u * 1.9) + 0.021 * Math.sin(u * 7.1 + phase) * u,
        tall * u - 0.03 * (1 - u),
        Math.sin(turn) * lean * Math.sin(u * 1.9) + 0.019 * Math.sin(u * 5.6 + phase * 2) * u,
      )
    const thick = (s ? 0.0092 : 0.0125) * (stems > 1 ? 0.86 : 1)
    const girth = (u: number) => thick * ((1 - u) ** 0.82 + 0.05 + 0.42 * Math.exp(-u * 34))
    const steps = 15
    wood.tube(
      Array.from({ length: steps }, (_, i) => at(i / (steps - 1))),
      Array.from({ length: steps }, (_, i) => girth(i / (steps - 1))),
      12,
      (f, up) => {
        // Rough black bark at the foot, brown wood in the crown.
        const foot = Math.exp(-f * 11),
          crown = Math.max(0, (f - 0.68) / 0.32) ** 1.3
        const k = (1 - 0.7 * foot) * (1 + 0.12 * up)
        return [k * (1 - 0.6 * crown), k * (1 - 0.68 * crown), k * (1 - 0.66 * crown)]
      },
    )
    const count = stems > 1 ? 19 : 27
    for (let i = 0; i < count; i++) {
      const f = 0.24 + 0.74 * (i / (count - 1)) ** 0.88
      const a = i * 2.4 + phase + 0.5 * r()
      const reach = (0.045 + 0.225 * (1 - f) ** 0.62) * (0.72 + 0.42 * r())
      const rise = 0.72 + 0.55 * f + 0.25 * r()
      const root = at(f)
      const out = vec(Math.cos(a), 0, Math.sin(a))
      const p = (t: number) =>
        root
          .clone()
          .addScaledVector(out, reach * (t + 0.07 * (Math.sin(t * 6 + i) - Math.sin(i))))
          .add(vec(0, reach * (rise * t * 1.25 - 0.62 * t ** 2.4), 0))
      const thin = girth(f) * 0.36 + 0.0011
      wood.tube(
        // The limb flares into a collar where it leaves the stem.
        [0, 0.05, 0.13, 0.32, 0.6, 1].map(p),
        // It starts well inside, so that no cut end shows on the bark.
        [thin * 0.7, thin * 1.32, thin * 1.08, thin * 0.75, thin * 0.52, 0.0008],
        6,
        // Snow and rime lie on the upper side of each limb.
        (_, up) => (up > 0 ? [0.86, 0.92, 1] : [0.46, 0.44, 0.47]),
      )
      const tangent = vec(-out.z, 0, out.x)
      for (const t of [0.34, 0.55, 0.76, 0.97]) {
        const size = (0.06 + 0.07 * (1 - f) ** 0.5) * (0.82 + 0.4 * r()) * (1.12 - 0.3 * t)
        const start = p(t)
        for (const side of [-1, 1]) {
          const yaw = side * (0.32 + 0.55 * r()) * (t > 0.9 ? 0.5 : 1.25)
          const axis = out
            .clone()
            .multiplyScalar(Math.cos(yaw))
            .addScaledVector(tangent, Math.sin(yaw))
            .add(vec(0, 0.1 - 0.15 * r(), 0))
            .multiplyScalar(size * 1.12)
          const wide = vec(0, 1, 0)
            .addScaledVector(tangent, 0.3 * (r() - 0.5))
            .multiplyScalar(size * 1.16)
          twigs.card(start.clone().addScaledVector(wide, -0.69), axis, wide, r() < 0.3 ? 0 : 1, 0.8 + 0.34 * f)
        }
      }
    }
  }
  return [wood.build(), twigs.build()] as const
}
function pine(seed: number, young: boolean) {
  const r = sequence(seed)
  const wood = new Model(),
    needles = new Model()
  const phase = r() * tau
  const at = (u: number) =>
    vec(0.023 * Math.sin(u * 4.6 + phase) * u, 0.965 * u - 0.03 * (1 - u), 0.021 * Math.sin(u * 3.4 + phase * 2) * u)
  const girth = (u: number) => (young ? 0.0125 : 0.0165) * ((1 - u) ** 0.72 + 0.04 + 0.3 * Math.exp(-u * 30))
  wood.tube(
    Array.from({ length: 14 }, (_, i) => at(i / 13)),
    Array.from({ length: 14 }, (_, i) => girth(i / 13)),
    12,
    (f) => {
      // The bark turns from grey plates to thin copper in the upper half.
      const k = Math.min(1, Math.max(0, (f - 0.26) / 0.3))
      return [0.62 + 0.66 * k, 0.6 + 0.12 * k, 0.6 - 0.16 * k]
    },
  )
  const first = young ? 0.16 : 0.42
  const count = young ? 30 : 27
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1)
    const f = first + (0.985 - first) * u ** 0.9
    const a = i * 2.4 + phase + 0.6 * r()
    const profile = (young ? (1 - u) ** 0.8 : Math.min(1, 0.5 + 2 * u) * (1 - u) ** 0.6) * (0.72 + 0.5 * Math.abs(Math.sin(i * 1.7 + phase)))
    const reach = (0.022 + (young ? 0.19 : 0.2) * profile) * (0.62 + 0.5 * r())
    const root = at(f)
    const out = vec(Math.cos(a), 0, Math.sin(a))
    const p = (t: number) =>
      root
        .clone()
        .addScaledVector(out, reach * t)
        .add(vec(0, reach * ((0.1 + 0.5 * u) * t - 0.2 * Math.sin(t * 2.7) + 0.24 * t * t), 0))
    const thin = girth(f) * 0.42 + 0.0008
    // Many short joints and a flared foot, so that no knee shows in the limb.
    const joints = [0, 0.06, 0.15, 0.27, 0.4, 0.54, 0.69, 0.84, 1]
    wood.tube(joints.map(p), joints.map((t) => thin * (1 - 0.86 * t + 0.35 * Math.exp(-t * 22))), 7, (_, up) =>
      up > 0.5 ? [0.9, 0.95, 1.02] : [0.7, 0.47, 0.36],
    )
    // Side shoots carry their own tufts. The clouds run into each other and
    // are as deep as they are wide, or the crown would fall into plates.
    const clumps = reach > 0.1 ? [0.42, 0.62, 0.84, 1.02] : reach > 0.05 ? [0.55, 0.95] : [0.9]
    const beside = vec(-out.z, 0, out.x)
    for (const [n, t] of clumps.entries()) {
      const size = (young ? 0.074 : 0.088) * (0.72 + 0.5 * r()) * (0.78 + 0.34 * (1 - u))
      const heart = p(t)
        .addScaledVector(beside, (n % 2 ? 1 : -1) * reach * (young ? 0.1 : 0.3) * t * r())
        .add(vec(0, size * (0.1 + (young ? 0 : 0.45) * (r() - 0.4)), 0))
      const spin = r() * tau
      for (let k = 0; k < 4; k++) {
        const b = spin + (k * tau) / 8
        const axis = vec(Math.cos(b), (young ? 0.22 : 0.6) * (r() - 0.5), Math.sin(b)).multiplyScalar(size * 1.5)
        // Tilted planes give the cloud a top when seen from a hill.
        const wide = vec(-Math.sin(b) * 0.42, 1, Math.cos(b) * 0.42).multiplyScalar(size * (young ? 0.92 : 1.28))
        const start = heart.clone().addScaledVector(axis, -0.5).addScaledVector(wide, -0.47)
        needles.card(start, axis, wide, k % 2 ? 3 : 2, 0.74 + 0.36 * f, k % 2 > 0)
      }
    }
  }
  return [wood.build(), needles.build()] as const
}

// Radii in units of the stem. The lee side lies higher and reaches further.
function drift() {
  const pos: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    index: number[] = []
  const rings = [
    [0.7, 0.95, 0.66],
    [1.12, 0.8, 0.72],
    [1.7, 0.45, 0.84],
    [2.5, 0.14, 0.93],
    [3.5, -0.22, 0.97],
  ]
  const n = 22
  rings.forEach(([radius, high, light], j) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * tau
      const lee = 0.5 + 0.5 * Math.cos(a - 0.8)
      const wave = 1 + 0.1 * Math.sin(a * 3 + j) + 0.07 * Math.sin(a * 5 + 2)
      const r = j ? radius * wave * (0.8 + 0.42 * lee) : radius
      pos.push(Math.cos(a) * r, high * (high > 0 ? 0.35 + 0.65 * lee : 1) * wave, Math.sin(a) * r)
      uv.push(1.15 - j * 0.29, 0)
      col.push(light * 0.97, light * 0.985, light)
      if (i && j) {
        const k = pos.length / 3 - 1,
          q = k - n - 1
        index.push(q - 1, q, k - 1, q, k, k - 1)
      }
    }
  })
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// A young birch is a handful of rimed whips, with no crown yet.
function sapling(seed: number) {
  const r = sequence(seed)
  const wood = new Model(),
    twigs = new Model()
  const bark = (_: number, up: number) => (up > 0.2 ? [0.78, 0.84, 0.92] : [0.42, 0.36, 0.34])
  const count = 4 + Math.floor(3 * r())
  for (let s = 0; s < count; s++) {
    const a = (s / count) * tau + r(),
      lean = 0.1 + 0.26 * r(),
      tall = s ? 0.5 + 0.4 * r() : 1
    const p = (t: number) =>
      vec(
        Math.cos(a) * lean * t ** 1.4 + 0.02 * Math.sin(5 * t + s),
        tall * t - 0.05 * (1 - t),
        Math.sin(a) * lean * t ** 1.4,
      )
    wood.tube([0, 0.25, 0.5, 0.75, 1].map(p), [0.011, 0.009, 0.007, 0.005, 0.0015], 5, bark)
    for (let i = 0; i < 8; i++) {
      const t = 0.24 + 0.72 * (i / 7),
        b = a + i * 2.4 + r()
      const l = (0.09 + 0.17 * (1 - t)) * (0.7 + 0.5 * r())
      const from = p(t)
      const tip = from.clone().add(vec(Math.cos(b) * l * 0.7, l * 0.8, Math.sin(b) * l * 0.7))
      const mid = from.clone().lerp(tip, 0.55).add(vec(0, -0.012, 0))
      wood.tube([from, mid, tip], [0.0045, 0.0032, 0.001], 4, bark)
      if (i % 3 !== 1) continue
      const axis = tip.clone().sub(from).multiplyScalar(0.9)
      axis.y *= 0.3
      twigs.card(mid.clone().add(vec(0, -0.1, 0)), axis, vec(0, 0.15, 0), 1, 1)
    }
  }
  return [wood.build(), twigs.build()] as const
}

export type Plant = {
  x: number
  y: number
  z: number
  h: number
  a: number
  tint: number
  // Replaces the upright placement once the instances exist.
  pose?: (m: Matrix4 | null) => void
}
export function woods(scene: Scene, p: Palette) {
  const clock = { value: new Vector2() }
  const foliage = new UnlitMaterial({
    map: sprays(),
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.36,
    alphaToCoverage: true,
  })
  foliage.customize = (s) => {
    s.uniforms.weatherClock = clock
    s.vertexShader =
      'uniform vec2 weatherClock;\n' +
      woodlandWind +
      s.vertexShader.replace(
        '/*deform*/',
        `
      vec3 base=instanceMatrix[3].xyz;
      vec3 air=breeze(weatherClock.x,base+position,position.y*.7+2.*length(position.xz));
      float limber=position.y*position.y*.0035+dot(position.xz,position.xz)*.055*fract(uv.x*3.999);
      transformed.xz+=air.xz*limber*weatherClock.y;
      transformed.y+=air.y*limber*.6*weatherClock.y;`,
      )
    daylit(s)
    // Averaged mip levels would dissolve the fine twigs. Restore coverage.
    s.fragmentShader = s.fragmentShader.replace(
      '/*pigment*/',
      `/*pigment*/
      ${partBoughs}
      float lod=max(0.,log2(max(length(dFdx(st)*vec2(2048.,512.)),length(dFdy(st)*vec2(2048.,512.)))));
      if(st.x>.5)diffuseColor.a*=1.+.06*min(lod,4.);
      else{
        // Rimed twigs thin out into a grey haze, they never close to leaves.
        vec2 fleck=floor(st*vec2(2048.,512.)/vec2(5.,21.)+vec2(0.,3.*sin(st.x*160.)));
        float gap=fract(sin(dot(fleck,vec2(12.99,78.23)))*4375.85);
        float off=smoothstep(1.,2.8,lod);
        diffuseColor.a*=mix(1.,.2+.95*gap,off);
        diffuseColor.rgb*=1.-off*(.18+.3*(1.-fract(st.x*4.))+.2*gap);
      }
      // A card seen from its edge smears into scratches. Let it go.
      vec3 face=normalize(cross(dFdx(worldSurface),dFdy(worldSurface)));
      diffuseColor.a*=smoothstep(.04,.24,abs(dot(face,normalize(vViewPosition))));`,
    )
  }
  const paper = new SurfaceMaterial({ map: paperBark(), vertexColors: true, roughness: 0.83 })
  const plates = p.bark.clone()
  plates.vertexColors = true
  for (const mat of [paper, plates]) mat.outdoor = true
  const kinds = {
    birch: [birch(311, 1), birch(97, 1), birch(1733, 2), birch(2909, 3)],
    pine: [pine(811, false), pine(4099, false), pine(577, true)],
    sapling: [sapling(61), sapling(1409), sapling(733)],
  }
  const tones = { birch: [0.37, 0.44, 0.53], pine: [0.29, 0.385, 0.49], sapling: [0.4, 0.46, 0.54] }
  const list = { birch: [] as Plant[], pine: [] as Plant[], sapling: [] as Plant[] }
  const slims = new Map<Geometry, Geometry>()
  const slim = (g: Geometry) => {
    let shape = slims.get(g)
    if (!shape) slims.set(g, (shape = coarse(g, 0.012)))
    return shape
  }
  function finish() {
    collars()
    const m = new Matrix4(),
      scale = new Vector3()
    for (const kind of ['birch', 'pine', 'sapling'] as const) {
      // The light mode draws all trees of a place in one shape, turned and
      // scaled as they stand. That saves three of four calls.
      const plain = new Map<string, { meshes: InstancedMesh[]; next: number }>()
      const place = (t: Plant) => Math.floor(t.x / 44) + ',' + Math.floor(t.z / 44)
      const crowd = new Map<string, number>()
      for (const t of list[kind]) crowd.set(place(t), (crowd.get(place(t)) ?? 0) + 1)
      for (const [id, n] of crowd) {
        const [trunk, crown] = kinds[kind][0]
        const meshes = [
          new InstancedMesh(trunk, kind === 'pine' ? plates : paper, n),
          new InstancedMesh(crown, foliage, n),
        ]
        for (const mesh of meshes) {
          mesh.range = [Infinity, Infinity]
          mesh.modest = [0, Infinity]
        }
        plain.set(id, { meshes, next: 0 })
      }
      const cells = new Map<string, Plant[]>()
      list[kind].forEach((t) => {
        const form = Math.floor((Math.abs(t.a * 7919) % 1) * kinds[kind].length)
        const key = [form, Math.floor(t.x / 44), Math.floor(t.z / 44)].join()
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(t)
      })
      for (const [key, plants] of cells) {
        const [trunk, crown] = kinds[kind][Number(key.split(',')[0])]
        const stems = new InstancedMesh(trunk, kind === 'pine' ? plates : paper, plants.length)
        const leaves = new InstancedMesh(crown, foliage, plants.length)
        const far = plain.get(place(plants[0]))!
        plants.forEach((t, i) => {
          const j = far.next++
          m.makeRotationY(t.a)
            .scale(scale.set(t.h, t.h, t.h))
            .setPosition(t.x, t.y, t.z)
          stems.setMatrixAt(i, m)
          leaves.setMatrixAt(i, m)
          for (const mesh of far.meshes) mesh.setMatrixAt(j, m)
          const [r, g, b] = tones[kind]
          const hue = new Color(r * t.tint, g * t.tint, b * t.tint)
          leaves.setColorAt(i, hue)
          far.meshes[1].setColorAt(j, hue)
          const local = new Matrix4().makeRotationY(t.a).scale(new Vector3(t.h, t.h, t.h)),
            posed = new Matrix4()
          t.pose = (place) => {
            if (place) posed.multiply(place, local)
            else posed.makeScale(0, 0, 0)
            for (const mesh of [stems, leaves]) {
              mesh.setMatrixAt(i, posed)
              mesh.instanceMatrix.needsUpdate = true
              mesh.computeBoundingSphere()
            }
            for (const mesh of far.meshes) {
              mesh.setMatrixAt(j, posed)
              mesh.instanceMatrix.needsUpdate = true
            }
          }
        })
        const yard = plants.some((t) => Math.hypot(t.x, t.z) < 30)
        for (const mesh of [stems, leaves]) {
          mesh.castShadow = yard
          mesh.computeBoundingSphere()
          scene.add(mesh)
        }
        stems.receiveShadow = true
        // Twigs thinner than a pixel only flicker.
        const slender = standIn(stems, slim(trunk), 42)
        scene.add(slender)
        for (const mesh of [stems, leaves, slender]) mesh.modest = [Infinity, Infinity]
      }
      for (const { meshes } of plain.values()) {
        meshes[0].receiveShadow = true
        meshes[1].computeBoundingSphere()
        meshes[0].lead = meshes[1]
        const slender = standIn(meshes[0], slim(meshes[0].geometry), Infinity, 23)
        slender.range = [Infinity, Infinity]
        meshes[0].range = [Infinity, Infinity]
        scene.add(...meshes, slender)
      }
    }
  }
  const add = (kind: keyof typeof list) => (x: number, y: number, z: number, h: number, a: number, tint = 1) => {
    const plant: Plant = { x, y, z, h, a, tint }
    list[kind].push(plant)
    return plant
  }
  // Wind packs a low collar of snow against every stem. It follows the slope,
  // so no trunk ends in a clean cut on the ground.
  const powder = p.snow.clone()
  powder.vertexColors = true
  powder.transparent = true
  powder.depthWrite = false
  powder.customize = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '/*pigment*/',
      `/*pigment*/
      vec2 bed=worldSurface.xz;
      vec3 grainy=texture(map,bed*.42).rgb;
      diffuseColor.rgb=vColor.rgb*vec3(.67,.725,.8)*(.75+.35*grainy);
      // The heap runs out into the terrain without an edge.
      diffuseColor.a=smoothstep(.0,1.,st.x+.35*(texture(map,bed*.31).g-.6));`,
    )
  }
  const collar = drift()
  function collars() {
    const cells = new Map<string, Matrix4[]>()
    for (const kind of ['birch', 'pine'] as const)
      for (const t of list[kind]) {
        const { x, z } = t
        const r = (kind === 'pine' ? 0.0205 : 0.0175) * t.h,
          e = 0.35
        const gx = (snow(x + e, z) - snow(x - e, z)) / (2 * e),
          gz = (snow(x, z + e) - snow(x, z - e)) / (2 * e)
        const m = new Matrix4()
        m.elements.set([r, gx * r, 0, 0, 0, r, 0, 0, 0, gz * r, r, 0, x, snow(x, z) + 0.025, z, 1])
        const key = Math.floor(x / 44) + ',' + Math.floor(z / 44)
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(m)
      }
    for (const list of cells.values()) {
      const mesh = new InstancedMesh(collar, powder, list.length)
      list.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.receiveShadow = true
      mesh.layers.set(1)
      within(mesh, 40)
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  return {
    birch: add('birch'),
    pine: add('pine'),
    sapling: add('sapling'),
    finish,
    animate: (t: number, wind: number) => clock.value.set(t, wind),
  }
}
export type Woods = ReturnType<typeof woods>
