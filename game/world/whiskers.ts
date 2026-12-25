// The beard of Joulupukki: locks that grow out of cheeks, lip and chin and
// fall over the coat.
import { BufferAttribute, Geometry } from '../engine/index.ts'
import { cross, max, min, plus, sin, unit, type Model, type V } from './people.ts'

export function whiskers(model: Model): Geometry {
  const { eyes } = model.meta
  const level = eyes[0][1],
    front = (eyes[0][2] + eyes[1][2]) / 2
  const p = model.shapes.head.position,
    f = model.shapes.head.index,
    normals = model.shapes.head.normal
  const lip = level - 0.071
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Roots are spread evenly over the skin.
  const roots: { at: V; out: V }[] = []
  for (let t = 0; t < f.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k): V => [p[3 * f[t + k]], p[3 * f[t + k] + 1], p[3 * f[t + k] + 2]])
    const size = Math.hypot(...cross(plus(b, a, -1), plus(c, a, -1))) / 2
    let n = size * 340000
    while (n > rnd()) {
      n--
      let u = rnd(),
        v = rnd()
      if (u + v > 1) [u, v] = [1 - u, 1 - v]
      const at = plus(plus(a, plus(b, a, -1), u), plus(c, a, -1), v)
      const [x, y, z] = at,
        s = Math.abs(x)
      const out = unit([0, 1, 2].map((k) => normals[3 * f[t] + k]) as V)
      if (z < front - 0.075 || y < level - 0.13 || out[2] < -0.35) continue
      // Along the jaw, up to the ears, and around the mouth.
      const line = level - 0.066 + 0.9 * max(0, s - 0.034)
      const beard = y < min(line, level - 0.018) && !(s < 0.031 && y > lip - 0.013)
      const moustache = s < 0.034 && y < lip + 0.019 - 0.22 * s && y > lip + 0.006 && z > front
      if (beard || moustache) roots.push({ at, out: moustache ? [out[0], out[1], 9] : out })
    }
  }
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    index: number[] = []
  for (const { at, out: way } of roots) {
    const lipHair = way[2] === 9
    const out = unit(lipHair ? [way[0], way[1], 1] : way)
    const s = Math.sign(at[0]) || 1,
      wide = Math.abs(at[0])
    const long = lipHair ? 0.032 + 0.018 * rnd() : (0.075 + 0.11 * max(0, 1 - wide / 0.075) + 0.02 * rnd()) * (at[1] > lip ? 0.8 : 1)
    const thick = lipHair ? 0.0045 : 0.007
    const wave = 0.004 * (rnd() - 0.5),
      turn = rnd() * 6
    const start = position.length / 3,
      column = Math.floor(rnd() * 6) / 8,
      tone = 1 + 0.45 * rnd()
    let q = plus(at, out, -0.001),
      dir: V = unit(lipHair ? [s * 0.95, -0.35, 0.35] : plus([out[0] * 0.75, -0.55, out[2] * 0.8], [0, 0, 0.12]))
    const steps = 6
    const side = unit(cross(dir, out))
    for (let i = 0; i <= steps; i++) {
      const v = i / steps,
        half = thick * (0.55 + 0.7 * v * (1 - v) * 2) * (1 - 0.75 * v ** 3)
      for (const e of [-1, 1]) {
        position.push(...plus(q, side, e * half))
        normal.push(...unit(plus(plus(out, [0, 0.12, 0.35]), side, 0.55 * e)))
        uv.push(column + (e > 0 ? 0.12 : 0.005), 1 - v)
        const c = tone * (0.62 + 0.38 * min(1, v * 3))
        color.push(c, c * 0.985, c * 0.95)
      }
      if (i < steps) index.push(start + 2 * i, start + 2 * i + 1, start + 2 * i + 2, start + 2 * i + 2, start + 2 * i + 1, start + 2 * i + 3)
      // Weight pulls the locks down and towards the middle.
      dir = unit(plus(dir, lipHair ? [s * -0.05, -0.2, -0.1] : [-0.9 * q[0] * 3 * v, -0.42, -0.06 - 0.12 * v]))
      q = plus(plus(q, dir, long / steps), side, wave * sin(turn + 4 * v))
    }
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
