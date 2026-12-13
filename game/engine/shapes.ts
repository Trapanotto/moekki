import { Vector2, Vector3 } from './math.ts'
import { Geometry, Float32BufferAttribute } from './mesh.ts'
const turn = 2 * Math.PI
// Parametric patches, with separate UVs on either side of each seam.
class Surface {
  pos: number[] = []
  uv: number[] = []
  normal: number[] = []
  ids: number[] = []
  add(x: number, y: number, z: number, u: number, v: number, nx: number, ny: number, nz: number) {
    const index = this.pos.length / 3
    this.pos.push(x, y, z)
    this.uv.push(u, v)
    this.normal.push(nx, ny, nz)
    return index
  }
  grid(cols: number, rows: number, sample: (s: number, t: number) => void, flip = false) {
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const k = this.pos.length / 3
        sample(i / cols, j / rows)
        if (i < cols && j < rows) {
          const l = k + cols + 1
          if (flip) this.ids.push(k, l, k + 1, k + 1, l, l + 1)
          else this.ids.push(k, k + 1, l, l, k + 1, l + 1)
        }
      }
  }
  finish(g: Geometry) {
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
      .setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
      .setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    if (this.ids.length) g.setIndex(this.ids)
  }
}
export class PlaneGeometry extends Geometry {
  constructor(w: number, h: number, x = 1, y = 1) {
    super()
    const a = new Surface()
    a.grid(x, y, (s, t) => a.add((s - 0.5) * w, (0.5 - t) * h, 0, s, 1 - t, 0, 0, 1), true)
    a.finish(this)
  }
}
export class BoxGeometry extends Geometry {
  constructor(w: number, h: number, d: number, ns = 1, nt = 1, nu = 1) {
    super()
    const a = new Surface(),
      r = [w / 2, h / 2, d / 2],
      divs = [ns, nt, nu]
    for (const axis of [0, 1, 2])
      for (const sign of [1, -1]) {
        const u = axis === 0 ? 2 : 0,
          v = axis === 1 ? 2 : 1
        const p = [0, 0, 0],
          n = [0, 0, 0]
        p[axis] = sign * r[axis]
        n[axis] = sign
        a.grid(
          divs[u],
          divs[v],
          (s, t) => {
            p[u] = (2 * s - 1) * r[u] * (axis === 0 ? -sign : axis === 2 ? sign : 1)
            p[v] = (1 - 2 * t) * r[v] * (axis === 1 ? -sign : 1)
            a.add(p[0], p[1], p[2], s, 1 - t, n[0], n[1], n[2])
          },
          true,
        )
      }
    a.finish(this)
  }
}
export class RoundedBoxGeometry extends BoxGeometry {
  constructor(w: number, h: number, d: number, n: number, radius: number) {
    const m = n * 2 + 1
    super(2, 2, 2, m, m, m)
    const p = this.attributes.position,
      norm = this.attributes.normal
    const radiusMax = Math.min(radius, w / 2, h / 2, d / 2)
    const bend = (x: number) => Math.sign(x) * Math.max(0, (Math.abs(x) * m - 1) / (m - 1))
    const axis = (x: number, r: number, normal: number) =>
      Math.sign(x) * (r / 2 - radiusMax) + normal * radiusMax
    const v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      v.set(bend(x), bend(y), bend(z)).normalize()
      p.setXYZ(i, axis(x, w, v.x), axis(y, h, v.y), axis(z, d, v.z))
      norm.setXYZ(i, v.x, v.y, v.z)
    }
  }
}
export class SphereGeometry extends Geometry {
  constructor(radius: number, n = 24, m = 16) {
    super()
    const a = new Surface()
    a.grid(
      n,
      m,
      (u, v) => {
        const r = Math.sin(v * Math.PI),
          x = r * Math.sin(u * turn),
          y = Math.cos(Math.PI * v),
          z = r * Math.cos(u * turn)
        a.add(radius * x, radius * y, radius * z, u, 1 - v, x, y, z)
      },
      true,
    )
    a.finish(this)
  }
}
export class CylinderGeometry extends Geometry {
  constructor(top: number, base: number, height: number, sides = 16, rows = 1, open = false) {
    super()
    const a = new Surface()
    const angle = Math.atan2(base - top, height)
    a.grid(
      sides,
      rows,
      (s, t) => {
        const x = Math.sin(s * turn),
          z = Math.cos(s * turn),
          r = top + (base - top) * t
        a.add(
          x * r,
          height * (0.5 - t),
          z * r,
          s,
          1 - t,
          x * Math.cos(angle),
          Math.sin(angle),
          z * Math.cos(angle),
        )
      },
      true,
    )
    if (!open)
      for (const sign of [1, -1]) {
        const r = sign === 1 ? top : base,
          y = sign * height * 0.5
        if (!r) continue
        const axis = a.add(0, y, 0, 0.5, 0.5, 0, sign, 0)
        for (let i = 0; i <= sides; i++) {
          const x = Math.sin((i * turn) / sides),
            z = Math.cos((i * turn) / sides)
          const k = a.add(x * r, y, z * r, 0.5 + x * 0.5, 0.5 - sign * z * 0.5, 0, sign, 0)
          if (i) sign === 1 ? a.ids.push(axis, k - 1, k) : a.ids.push(axis, k, k - 1)
        }
      }
    a.finish(this)
  }
}
export class ConeGeometry extends CylinderGeometry {
  constructor(r: number, h: number, n: number) {
    super(0, r, h, n)
  }
}
export class CircleGeometry extends Geometry {
  constructor(radius: number, n = 24) {
    super()
    const a = new Surface()
    a.add(0, 0, 0, 0.5, 0.5, 0, 0, 1)
    for (let i = 0; i <= n; i++) {
      const x = Math.cos((i * turn) / n),
        y = Math.sin((i * turn) / n)
      a.add(x * radius, y * radius, 0, 0.5 + 0.5 * x, 0.5 + 0.5 * y, 0, 0, 1)
      if (i) a.ids.push(0, i, i + 1)
    }
    a.finish(this)
  }
}
export class LatheGeometry extends Geometry {
  constructor(profile: Vector2[], n: number) {
    super()
    const a = new Surface(),
      last = profile.length - 1
    a.grid(n, last, (s, t) => {
      const i = Math.round(t * last),
        p = profile[i],
        l = profile[Math.max(0, i - 1)],
        h = profile[Math.min(last, i + 1)]
      const angle = Math.atan2(l.x - h.x, h.y - l.y)
      const x = Math.sin(s * turn),
        z = Math.cos(s * turn)
      a.add(p.x * x, p.y, p.x * z, s, t, x * Math.cos(angle), Math.sin(angle), z * Math.cos(angle))
    })
    a.finish(this)
  }
}
export class TorusGeometry extends Geometry {
  constructor(r: number, section: number, n: number, m: number, length = turn) {
    super()
    const a = new Surface()
    a.grid(m, n, (s, t) => {
      const x = Math.cos(length * s),
        y = Math.sin(length * s),
        h = Math.cos(turn * t),
        z = Math.sin(turn * t)
      a.add(x * (r + section * h), y * (r + section * h), z * section, s, t, x * h, y * h, z)
    })
    a.finish(this)
  }
}
// Assemble a regular icosahedron from the top and bottom pentagonal rings.
// Keeping distinct vertices on each facet allows angular stone normals.
export class IcosahedronGeometry extends Geometry {
  constructor(radius: number, detail: number) {
    super()
    const a = new Surface(),
      n = detail + 1
    const ring = (i: number) =>
      new Vector3(
        2 * Math.cos((i * turn) / 10),
        i % 2 === 0 ? 1 : -1,
        2 * Math.sin((i * turn) / 10),
      ).normalize()
    const facet = (p: Vector3, q: Vector3, r: Vector3) => {
      const u = q
          .clone()
          .sub(p)
          .multiplyScalar(1 / n),
        v = r
          .clone()
          .sub(p)
          .multiplyScalar(1 / n)
      const put = (i: number, j: number) => {
        const s = p.clone().add(u.clone().multiplyScalar(i)).add(v.clone().multiplyScalar(j)).normalize()
        a.add(s.x * radius, s.y * radius, s.z * radius, s.x, s.y, s.x, s.y, s.z)
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n - i; j++) {
          put(i, j)
          put(i + 1, j)
          put(i, j + 1)
          if (j < n - i - 1) {
            put(i + 1, j)
            put(i + 1, j + 1)
            put(i, j + 1)
          }
        }
    }
    for (let i = 0; i < 10; i++) {
      const d = i % 2 ? -1 : 1
      facet(new Vector3(0, d, 0), ring(i + 2 * d), ring(i))
      facet(ring(i), ring(i + 2 * d), ring(i + d))
    }
    a.finish(this)
  }
}

// Centripetal interpolation avoids overshoot where short and long spans meet.
export class CatmullRomCurve3 {
  points: Vector3[]
  closed: boolean
  private lengths?: Float64Array
  constructor(points: Vector3[], closed = false) {
    this.points = points
    this.closed = closed
  }
  getPoint(t: number) {
    const n = this.points.length,
      segments = this.closed ? n : n - 1
    const q = Math.max(0, Math.min(1, t)) * segments
    const i = Math.min(segments - 1, Math.floor(q)),
      u = q - i
    const get = (j: number) => this.points[(j + n) % n]
    const b = get(i),
      c = get(i + 1)
    const a = !this.closed && i === 0 ? b.clone().lerp(c, -1) : get(i - 1)
    const d = !this.closed && i === n - 2 ? c.clone().lerp(b, -1) : get(i + 2)
    const distance = (p: Vector3, q: Vector3) => Math.max(0.00001, Math.sqrt(p.distanceTo(q)))
    const l = distance(a, b),
      m = distance(b, c),
      r = distance(c, d)
    const s = u * m
    const ab = a.clone().lerp(b, 1 + s / l),
      bc = b.clone().lerp(c, u),
      cd = c.clone().lerp(d, (s - m) / r)
    return ab.lerp(bc, (l + s) / (l + m)).lerp(bc.lerp(cd, s / (m + r)), u)
  }
  private table() {
    if (this.lengths) return this.lengths
    const n = Math.max(128, 18 * this.points.length)
    const lengths = new Float64Array(n + 1)
    let p = this.getPoint(0)
    for (let i = 1; i <= n; i++) {
      const q = this.getPoint(i / n)
      lengths[i] = lengths[i - 1] + p.distanceTo(q)
      p = q
    }
    return (this.lengths = lengths)
  }
  getLength() {
    return this.table().at(-1)!
  }
  getPointAt(t: number) {
    const a = this.table(),
      goal = t * this.getLength()
    let i = 0,
      j = a.length - 1
    while (j - i > 1) {
      const k = (i + j) >> 1
      if (a[k] < goal) i = k
      else j = k
    }
    return this.getPoint((i + (goal - a[i]) / (a[j] - a[i] || 1)) / (a.length - 1))
  }
  getTangentAt(t: number) {
    const wrap = (s: number) => (this.closed ? (s + 1) % 1 : s)
    return this.getPointAt(wrap(t + 0.0001))
      .sub(this.getPointAt(wrap(t - 0.0001)))
      .normalize()
  }
}
export class TubeGeometry extends Geometry {
  constructor(path: CatmullRomCurve3, steps: number, r: number, divs: number, closed = false) {
    super()
    const a = new Surface()
    let pos = new Vector3(),
      axis = new Vector3(0, 1),
      other = new Vector3()
    a.grid(divs, steps, (s, t) => {
      if (s === 0) {
        const f = closed && t === 1 ? 0 : t
        pos = path.getPointAt(f)
        const dir = path.getTangentAt(f)
        if (Math.abs(axis.dot(dir)) > 0.999) axis.set(0, 0, 1)
        other = dir.clone().cross(axis).normalize()
        axis = other.clone().cross(dir).normalize()
      }
      const normal = axis
        .clone()
        .multiplyScalar(Math.cos(s * turn))
        .add(other.clone().multiplyScalar(Math.sin(s * turn)))
      a.add(
        pos.x + normal.x * r,
        pos.y + normal.y * r,
        pos.z + normal.z * r,
        t,
        s,
        normal.x,
        normal.y,
        normal.z,
      )
    })
    a.finish(this)
  }
}
