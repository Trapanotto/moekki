// Right handed, metres, +Y up, camera faces -Z. Column vectors throughout.
export class Vector2 {
  x: number
  y: number
  constructor(x = 0, y = 0) {
    this.x = x
    this.y = y
  }
  set(x: number, y: number) {
    this.x = x
    this.y = y
    return this
  }
}
export class Vector4 {
  x = 0
  y = 0
  z = 0
  w = 0
  constructor(x = 0, y = 0, z = 0, w = 0) {
    this.set(x, y, z, w)
  }
  set(x: number, y: number, z: number, w: number) {
    this.x = x
    this.y = y
    this.z = z
    this.w = w
    return this
  }
  multiplyScalar(s: number) {
    return this.set(this.x * s, this.y * s, this.z * s, this.w * s)
  }
}
export class Vector3 {
  x: number
  y: number
  z: number
  constructor(x = 0, y = 0, z = 0) {
    this.x = x
    this.y = y
    this.z = z
  }
  set(x: number, y: number, z: number) {
    this.x = x
    this.y = y
    this.z = z
    return this
  }
  setScalar(v: number) {
    return this.set(v, v, v)
  }
  copy(v: Vector3) {
    return this.set(v.x, v.y, v.z)
  }
  clone() {
    return new Vector3(this.x, this.y, this.z)
  }
  add(v: Vector3) {
    return this.set(this.x + v.x, this.y + v.y, this.z + v.z)
  }
  addScaledVector(v: Vector3, s: number) {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s)
  }
  sub(v: Vector3) {
    return this.set(this.x - v.x, this.y - v.y, this.z - v.z)
  }
  dot(v: Vector3) {
    return this.x * v.x + this.y * v.y + this.z * v.z
  }
  cross(v: Vector3) {
    const { x, y, z } = this
    return this.set(y * v.z - z * v.y, z * v.x - x * v.z, x * v.y - y * v.x)
  }
  length() {
    return Math.sqrt(this.dot(this))
  }
  distanceToSquared(v: Vector3) {
    const x = this.x - v.x,
      y = this.y - v.y,
      z = this.z - v.z
    return x * x + y * y + z * z
  }
  distanceTo(v: Vector3) {
    return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z)
  }
  normalize() {
    return this.multiplyScalar(1 / (this.length() || 1))
  }
  multiplyScalar(s: number) {
    return this.set(this.x * s, this.y * s, this.z * s)
  }
  lerp(v: Vector3, t: number) {
    return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t)
  }
  toArray(): [number, number, number] {
    return [this.x, this.y, this.z]
  }
  fromBufferAttribute(
    a: { getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number },
    i: number,
  ) {
    return this.set(a.getX(i), a.getY(i), a.getZ(i))
  }
  applyMatrix4(m: Matrix4) {
    const { x, y, z } = this,
      e = m.elements
    const w = 1 / (x * e[3] + y * e[7] + z * e[11] + e[15])
    return this.set(
      (x * e[0] + y * e[4] + z * e[8] + e[12]) * w,
      (x * e[1] + y * e[5] + z * e[9] + e[13]) * w,
      (x * e[2] + y * e[6] + z * e[10] + e[14]) * w,
    )
  }
  applyQuaternion(q: Quaternion) {
    const t = new Vector3(q.x, q.y, q.z)
    const s = t.clone().cross(this).multiplyScalar(2)
    return this.add(t.cross(s)).add(s.multiplyScalar(q.w))
  }
}
export class Color {
  r = 1
  g = 1
  b = 1
  constructor(v: number | string | Color = 0xffffff, g?: number, b?: number) {
    if (typeof v === 'number' && g !== undefined && b !== undefined) {
      this.r = v
      this.g = g
      this.b = b
    } else this.set(v)
  }
  set(v: string | number | Color) {
    if (v instanceof Color) {
      this.r = v.r
      this.g = v.g
      this.b = v.b
      return this
    }
    return this.setHex(typeof v === 'string' ? parseInt(v.slice(1), 16) : v)
  }
  setHex(h: number) {
    const linear = (k: number) => {
      const x = (k & 255) / 255
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    }
    this.r = linear(h >> 16)
    this.g = linear(h >> 8)
    this.b = linear(h)
    return this
  }
  clone() {
    return new Color(this)
  }
  multiplyScalar(k: number) {
    this.r *= k
    this.g *= k
    this.b *= k
    return this
  }
  lerpColors(a: Color, b: Color, t: number) {
    this.r = a.r + (b.r - a.r) * t
    this.g = a.g + (b.g - a.g) * t
    this.b = a.b + (b.b - a.b) * t
    return this
  }
}
export class Euler {
  private angles = [0, 0, 0]
  order = 'XYZ'
  changed = () => {}
  constructor(x = 0, y = 0, z = 0, order = 'XYZ') {
    this.set(x, y, z, order)
  }
  set(x: number, y: number, z: number, order = this.order) {
    this.order = order
    this.angles[0] = x
    this.angles[1] = y
    this.angles[2] = z
    this.changed()
    return this
  }
  get x() {
    return this.angles[0]
  }
  set x(v) {
    this.angles[0] = v
    this.changed()
  }
  get y() {
    return this.angles[1]
  }
  set y(v) {
    this.angles[1] = v
    this.changed()
  }
  get z() {
    return this.angles[2]
  }
  set z(v) {
    this.angles[2] = v
    this.changed()
  }
}
export class Quaternion extends Vector4 {
  constructor() {
    super(0, 0, 0, 1)
  }
  identity() {
    return this.set(0, 0, 0, 1)
  }
  setFromAxisAngle(axis: Vector3, a: number) {
    const s = Math.sin(0.5 * a)
    return this.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(0.5 * a))
  }
  setFromUnitVectors(a: Vector3, b: Vector3) {
    const w = 1 + a.dot(b)
    if (w < 0.0000001)
      return this.setFromAxisAngle(
        a
          .clone()
          .cross(Math.abs(a.x) < 0.8 ? new Vector3(1) : new Vector3(0, 1))
          .normalize(),
        Math.PI,
      )
    const axis = a.clone().cross(b)
    return this.set(axis.x, axis.y, axis.z, w).multiplyScalar(1 / Math.sqrt(2 * w))
  }
  fromEuler(e: Euler) {
    // The scene uses XYZ for objects and YXZ for the camera.
    const x = Math.sin(e.x / 2),
      y = Math.sin(e.y / 2),
      z = Math.sin(e.z / 2)
    const a = Math.cos(e.x / 2),
      b = Math.cos(e.y / 2),
      c = Math.cos(e.z / 2),
      sign = e.order === 'YXZ' ? -1 : 1
    return this.set(
      x * b * c + a * y * z,
      a * y * c - x * b * z,
      a * b * z + sign * x * y * c,
      a * b * c - sign * x * y * z,
    )
  }
  product(a: Quaternion, b: Quaternion) {
    const v = new Vector3(a.x, a.y, a.z),
      u = new Vector3(b.x, b.y, b.z)
    const w = a.w * b.w - v.dot(u),
      s = v.clone().cross(u).add(v.multiplyScalar(b.w)).add(u.multiplyScalar(a.w))
    return this.set(s.x, s.y, s.z, w)
  }
  premultiply(q: Quaternion) {
    return this.product(q, this)
  }
  slerpQuaternions(a: Quaternion, b: Quaternion, t: number) {
    const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w
    const angle = Math.acos(Math.min(1, Math.abs(d)))
    const ratio = (k: number) => (angle < 1e-5 ? k : Math.sin(angle * k) / Math.sin(angle))
    const x = ratio(1 - t),
      y = ratio(t) * (d < 0 ? -1 : 1)
    return this.set(x * a.x + y * b.x, x * a.y + y * b.y, x * a.z + y * b.z, x * a.w + y * b.w)
  }
}
const unit = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
export class Matrix4 {
  elements = unit.slice()
  identity() {
    this.elements.set(unit)
    return this
  }
  copy(m: Matrix4) {
    this.elements.set(m.elements)
    return this
  }
  clone() {
    return new Matrix4().copy(this)
  }
  setPosition(x: number, y: number, z: number) {
    const e = this.elements
    e[12] = x
    e[13] = y
    e[14] = z
    return this
  }
  makeTranslation(x: number, y: number, z: number) {
    return this.identity().setPosition(x, y, z)
  }
  makeScale(x: number, y: number, z: number) {
    this.identity()
    const e = this.elements
    e[0] = x
    e[5] = y
    e[10] = z
    return this
  }
  scale(v: Vector3) {
    const e = this.elements
    for (let i = 0; i < 4; i++) {
      e[i] *= v.x
      e[i + 4] *= v.y
      e[i + 8] *= v.z
    }
    return this
  }
  rotation({ x, y, z, w }: Quaternion) {
    const e = this.elements
    e[0] = 1 - 2 * (y * y + z * z)
    e[1] = 2 * (x * y + z * w)
    e[2] = 2 * (x * z - y * w)
    e[3] = 0
    e[4] = 2 * (x * y - z * w)
    e[5] = 1 - 2 * (x * x + z * z)
    e[6] = 2 * (y * z + x * w)
    e[7] = 0
    e[8] = 2 * (x * z + y * w)
    e[9] = 2 * (y * z - x * w)
    e[10] = 1 - 2 * (x * x + y * y)
    e[11] = 0
    return this.setPosition(0, 0, 0)
  }
  makeRotationFromEuler(e: Euler) {
    return this.rotation(new Quaternion().fromEuler(e))
  }
  makeRotationY(y: number) {
    return this.makeRotationFromEuler(new Euler(0, y))
  }
  multiply(a: Matrix4, b: Matrix4) {
    const m = a.elements,
      n = b.elements,
      e = this.elements
    for (let j = 0; j < 16; j += 4) {
      for (let i = 0; i < 4; i++)
        e[i + j] = m[i] * n[j] + m[i + 4] * n[j + 1] + m[i + 8] * n[j + 2] + m[i + 12] * n[j + 3]
    }
    return this
  }
  // Gauss-Jordan inversion, including projective matrices used for unprojection.
  invert() {
    const e = this.elements,
      m = Float64Array.from(e)
    this.identity()
    for (let p = 0; p < 4; p++) {
      let best = p
      for (let i = p + 1; i < 4; i++) if (Math.abs(m[i + p * 4]) > Math.abs(m[best + p * 4])) best = i
      if (Math.abs(m[best + p * 4]) < 1e-12) throw Error('Singular transform')
      for (let j = 0; j < 16; j += 4)
        for (const arr of [m, e]) {
          const tmp = arr[p + j]
          arr[p + j] = arr[best + j]
          arr[best + j] = tmp
        }
      const v = m[5 * p]
      for (let j = 0; j < 16; j += 4) {
        m[p + j] /= v
        e[p + j] /= v
      }
      for (let i = 0; i < 4; i++)
        if (i !== p) {
          const k = m[i + 4 * p]
          for (let j = 0; j < 16; j += 4) {
            m[i + j] -= k * m[p + j]
            e[i + j] -= k * e[p + j]
          }
        }
    }
    return this
  }
  perspective(fov: number, aspect: number, near: number, far: number) {
    const e = this.identity().elements
    e[5] = 1 / Math.tan((fov * Math.PI) / 360)
    e[0] = e[5] / aspect
    e[10] = (far + near) / (near - far)
    e[11] = -1
    e[14] = (2 * far * near) / (near - far)
    e[15] = 0
    return this
  }
}
export function smoothstep(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
