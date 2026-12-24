import { AdditiveBlending, BufferAttribute, Geometry, RepeatWrapping, SurfaceMaterial, UnlitMaterial } from '../engine/index.ts'
import { road } from '../region.ts'
import { Batch, painted, sequence, tau, type Mat } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

const level = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y

// A patch of the ground, cols by rows, whose corners the caller lays out.
function sheet(cols: number, rows: number, at: (u: number, v: number) => [number, number, number]) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      position.push(...at(i / cols, j / rows))
      uv.push(i / cols, j / rows)
      if (!i || !j) continue
      const k = j * (cols + 1) + i,
        n = cols + 1
      index.push(k - n - 1, k - 1, k - n, k - 1, k, k - n)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// What the lamps of the village throw on the snow. The three real lights only
// follow the visitor, the glow under every lamp and window stays.
export function spills() {
  const soft = (draw: (x: number, y: number) => number, w: number, h: number) =>
    painted(w, h, (c) => {
      const pix = c.createImageData(w, h)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const v = 255 * Math.max(0, Math.min(1, draw(x / (w - 1), 1 - y / (h - 1))))
          pix.data.set([v, v, v, 255], 4 * (y * w + x))
        }
      c.putImageData(pix, 0, 0)
    })
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  // Two wings of a window with the shadow of the frame between them. It blurs
  // with the distance from the wall.
  const pane = soft(
    (u, v) => {
      const a = Math.abs(u - 0.5) * 2,
        blur = 0.1 + 0.42 * v
      const side = 1 - smooth(0.72 - blur, 0.72 + blur * 0.62, a)
      const post = 1 - 0.5 * (1 - v) * Math.exp(-((a / (0.05 + 0.13 * v)) ** 2))
      const beam = 1 - 0.3 * Math.exp(-(((v - 0.56) / 0.05) ** 2))
      return side * post * beam * smooth(0, 0.09, v) * (1 - smooth(0.32, 1, v)) ** 1.3
    },
    96,
    128,
  )
  const disc = soft(
    (u, v) => {
      const d = Math.hypot(u - 0.5, v - 0.5) * 2
      return Math.max(0, 1 / (1 + (d * 2.5) ** 2) ** 1.5 - 0.051) * 1.05
    },
    128,
    128,
  )
  const glow = (map: typeof pane) => new UnlitMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false })
  const panes = glow(pane),
    discs = glow(disc)
  return {
    // x and z on the wall, facing yaw; the house stands dx, dz aside.
    window(b: Batch, x: number, z: number, yaw: number, wide: number, bank: boolean) {
      const s = Math.sin(yaw),
        c = Math.cos(yaw)
      b.add(
        sheet(8, 12, (u, v) => {
          const out = 0.12 + 3.7 * v,
            side = (u - 0.5) * (wide * 1.35 + 1.5 * v)
          const px = x + s * out + c * side,
            pz = z + c * out - s * side
          const heap = bank ? 0.3 * Math.exp(-(((out - 0.75) / 0.42) ** 2)) : 0
          return [px, level(px, pz) + 0.035 + heap, pz]
        }),
        panes,
        0,
        0,
        0,
      )
    },
    lamp(b: Batch, x: number, z: number, r: number) {
      b.add(
        sheet(18, 18, (u, v) => {
          const px = x + (u - 0.5) * 2 * r,
            pz = z + (v - 0.5) * 2 * r
          return [px, level(px, pz) + 0.05, pz]
        }),
        discs,
        0,
        0,
        0,
      )
    },
    set(night: number) {
      const k = Math.max(0, night - 0.06)
      Object.assign(panes.color, { r: 0.8 * k, g: 0.44 * k, b: 0.11 * k })
      Object.assign(discs.color, { r: 0.42 * k, g: 0.215 * k, b: 0.035 * k })
    },
  }
}

// Snow blown up around whatever stands in it, of the same stuff as the ground.
// Its rim dips below the surface.
export function mound(b: Batch, m: Mat, x: number, z: number, r: number, high: number) {
  const rings = 7,
    n = 20
  const position: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    index: number[] = []
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * tau,
        t = j / rings
      const lee = 0.8 + 0.34 * Math.cos(a - 0.8) + 0.09 * Math.sin(3 * a + x)
      const px = x + Math.cos(a) * r * t * lee,
        pz = z + Math.sin(a) * r * t * lee
      const fall = (1 - t * t) ** 2 * (0.86 + 0.14 * Math.sin(2 * a + z))
      position.push(px, level(px, pz) + high * fall - 0.06 * t ** 4, pz)
      uv.push(px * 0.42, pz * 0.42)
      // The rim takes on the colour of the ground it runs out into.
      const { path, shade } = settledSnow(px, pz, track(px, pz), 0.5)
      const tone = (0.995 - 0.08 * path) * shade * (0.84 + 0.16 * Math.min(1, 1.6 * t))
      color.push(tone * (1 - 0.08 * path), tone, tone * (1 + 0.05 * path))
      if (!i || !j) continue
      const k = j * (n + 1) + i,
        q = k - n - 1
      index.push(q - 1, q, k - 1, q, k, k - 1)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  b.add(g, m, 0, 0, 0)
}

// Tyres, plough and kick sleds have been over the road since it last snowed.
const breadth = 5.6,
  repeat = 9
function traffic() {
  const rnd = sequence(6607)
  const map = painted(768, 1024, (c) => {
    const px = 768 / breadth,
      py = 1024 / repeat
    const every = (draw: () => void) => {
      // The strip repeats along the road, so lines leaving below return above.
      for (const o of [-1024, 0, 1024]) {
        c.save()
        c.translate(0, o)
        draw()
        c.restore()
      }
    }
    // The steel of the plough leaves long scratches.
    for (let i = 0; i < 420; i++) {
      const x = 768 * (0.1 + 0.8 * rnd()),
        y = rnd() * 1024,
        l = 60 + 420 * rnd()
      c.fillStyle = rnd() < 0.6 ? `rgba(112,132,160,${0.05 + 0.1 * rnd()})` : `rgba(255,255,255,${0.06 + 0.12 * rnd()})`
      const w = 0.8 + 2 * rnd()
      every(() => c.fillRect(x, y, w, l))
    }
    const sway = (y: number, k: number) => 5 * Math.sin((y / 1024) * tau + k) + 2.4 * Math.sin((y / 1024) * 2 * tau + k * 3)
    const run = (at: number, wide: number, strong: number, k: number) => {
      const x0 = 384 + at * px,
        w = wide * px
      for (let y = 0; y < 1024; y += 2) {
        const x = x0 + sway(y, k)
        const g = c.createLinearGradient(x - w * 0.75, 0, x + w * 0.75, 0)
        const a = strong * (0.8 + 0.2 * Math.sin(y * 0.05 + k) * Math.sin(y * 0.0123 + 2 * k))
        g.addColorStop(0, 'rgba(96,118,150,0)')
        g.addColorStop(0.2, `rgba(96,118,150,${a})`)
        g.addColorStop(0.8, `rgba(96,118,150,${a})`)
        g.addColorStop(1, 'rgba(96,118,150,0)')
        c.fillStyle = g
        c.fillRect(x - w * 0.75, y, w * 1.5, 2)
      }
      // Blocks of a winter tyre: slanted ribs and two grooves.
      for (let i = 0; i < 1024 / 6.4; i++) {
        const y = i * 6.4,
          x = x0 + sway(y, k)
        if (Math.sin(i * 0.11 + k * 7) < -0.55) continue
        for (const s of [-1, 1]) {
          c.strokeStyle = `rgba(66,84,112,${strong * (0.75 + 0.35 * rnd())})`
          c.lineWidth = 2.1
          c.beginPath()
          c.moveTo(x + s * 2, y)
          c.lineTo(x + s * w * 0.5, y + 3.6)
          c.stroke()
        }
      }
    }
    for (const [at, strong, k] of [
      [-1.75, 0.2, 1],
      [-0.42, 0.24, 1.2],
      [0.38, 0.25, 4],
      [1.72, 0.2, 4.2],
      [-1.52, 0.1, 2.6],
      [-0.2, 0.11, 2.8],
    ])
      run(at, 0.19, strong, k)
    // Two runners of a kick sled at the side, and the steps between them.
    for (const s of [-0.2, 0.2])
      for (let y = 0; y < 1024; y += 2) {
        c.fillStyle = 'rgba(84,104,136,.24)'
        c.fillRect(384 + (2.18 + s) * px + 0.8 * sway(y, 5.5), y, 1.6, 2)
      }
    for (let i = 0; i < 6; i++) {
      const y = (i + 0.4) * (1024 / 6),
        x = 384 + 2.02 * px + 0.8 * sway(y, 5.5)
      c.fillStyle = 'rgba(80,98,130,.3)'
      c.beginPath()
      c.ellipse(x, y, 5.5, 0.15 * py, 0.1, 0, tau)
      c.fill()
    }
    // Grit against the ice, most of it between the wheels.
    for (let i = 0; i < 2600; i++) {
      const x = 384 + (rnd() + rnd() + rnd() - 1.5) * 1.35 * 2 * px * 0.62,
        r = 0.5 + 1.1 * rnd() ** 3
      const v = 46 + 60 * rnd()
      c.fillStyle = `rgba(${v + 12},${v},${v - 8},${0.35 + 0.5 * rnd()})`
      c.fillRect(x, rnd() * 1024, r * 1.3, r * 1.3)
    }
  })
  map.wrapT = RepeatWrapping
  map.anisotropy = 8
  const m = new SurfaceMaterial({ map, transparent: true, depthWrite: false, roughness: 0.62 })
  m.outdoor = true
  return m
}
// The strip shares the points of the ground, so it lies on it without a gap.
export function wear(ground: Geometry, cols: number, rows: number) {
  const at = ground.attributes.position.array,
    n = ground.attributes.position.count
  const spot = (x: number, z: number) => {
    let before = 0
    for (const [line, points] of road.entries()) {
      let best: [number, number, number, number] | undefined
      before = 0
      for (let i = 1; i < points.length; i++) {
        const [u, v] = points[i - 1],
          [a, c] = points[i]
        const l = Math.hypot(a - u, c - v),
          dx = (a - u) / l,
          dz = (c - v) / l
        const t = Math.max(0, Math.min(l, (x - u) * dx + (z - v) * dz))
        const off = Math.hypot(x - u - dx * t, z - v - dz * t),
          side = Math.sign((z - v) * dx - (x - u) * dz) || 1
        if (off < breadth / 2 && (!best || off < best[2])) best = [line, side * off, off, before + t]
        before += l
      }
      if (best) return best
    }
    return undefined
  }
  const position = new Float32Array(3 * n),
    uv = new Float32Array(2 * n)
  const own = new Int8Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    position.set([at[3 * i], at[3 * i + 1] + 0.008, at[3 * i + 2]], 3 * i)
    const s = spot(at[3 * i], at[3 * i + 2])
    if (!s) continue
    own[i] = s[0]
    uv.set([0.5 + s[1] / breadth, s[3] / repeat], 2 * i)
  }
  const index: number[] = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * (cols + 1) + i,
        l = k + cols + 1
      const o = own[k]
      if (o < 0 || own[k + 1] !== o || own[l] !== o || own[l + 1] !== o) continue
      index.push(k, l, k + 1, k + 1, l, l + 1)
    }
  // Keep only the points in use.
  const place = new Map<number, number>()
  const list = index.map((i) => place.get(i) ?? (place.set(i, place.size), place.size - 1))
  const g = new Geometry()
  const p = new Float32Array(3 * place.size),
    q = new Float32Array(2 * place.size),
    normal = new Float32Array(3 * place.size)
  for (const [from, to] of place) {
    for (let c = 0; c < 3; c++) {
      p[3 * to + c] = position[3 * from + c]
      normal[3 * to + c] = ground.attributes.normal.array[3 * from + c]
    }
    q.set([uv[2 * from], uv[2 * from + 1]], 2 * to)
  }
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setAttribute('uv', new BufferAttribute(q, 2))
  g.setIndex(list)
  return { g, m: traffic() }
}
