import { Euler, Matrix4, Quaternion, Vector3 } from './math.ts'
type Data = Float32Array | Uint16Array | Uint32Array
export class BufferAttribute {
  array: Data
  itemSize: number
  count: number
  version = 1
  constructor(array: Data, itemSize: number) {
    this.array = array
    this.itemSize = itemSize
    this.count = array.length / itemSize
  }
  clone() {
    return new BufferAttribute(this.array.slice(), this.itemSize)
  }
  getX(i: number) {
    return this.array[i * this.itemSize]
  }
  getY(i: number) {
    return this.array[i * this.itemSize + 1]
  }
  getZ(i: number) {
    return this.array[i * this.itemSize + 2]
  }
  setY(i: number, y: number) {
    this.array[i * this.itemSize + 1] = y
    return this
  }
  setZ(i: number, z: number) {
    this.array[i * this.itemSize + 2] = z
    return this
  }
  setXY(i: number, x: number, y: number) {
    const j = i * this.itemSize
    this.array[j] = x
    this.array[j + 1] = y
    return this
  }
  setXYZ(i: number, x: number, y: number, z: number) {
    return this.setXY(i, x, y).setZ(i, z)
  }
  set needsUpdate(yes: boolean) {
    if (yes) this.version++
  }
}
export class Float32BufferAttribute extends BufferAttribute {
  constructor(arr: ArrayLike<number>, n: number) {
    super(new Float32Array(arr), n)
  }
}
export type Bound = { center: Vector3; radius: number }
export class Geometry {
  attributes: Record<string, BufferAttribute> = {}
  index?: BufferAttribute
  groups: { start: number; count: number; materialIndex: number }[] = []
  bounds?: Bound
  addGroup(start: number, count: number, materialIndex: number) {
    this.groups.push({ start, count, materialIndex })
  }
  setAttribute(key: string, v: BufferAttribute) {
    this.attributes[key] = v
    return this
  }
  setIndex(index: ArrayLike<number>) {
    this.index = new BufferAttribute(
      this.attributes.position.count > 65535
        ? index instanceof Uint32Array
          ? index
          : new Uint32Array(index)
        : index instanceof Uint16Array
          ? index
          : new Uint16Array(index),
      1,
    )
    return this
  }
  computeBoundingSphere() {
    const pos = this.attributes.position.array
    let x = Infinity,
      y = x,
      z = x,
      X = -x,
      Y = X,
      Z = X
    for (let i = 0; i < pos.length; i += 3) {
      x = Math.min(x, pos[i])
      X = Math.max(X, pos[i])
      y = Math.min(y, pos[i + 1])
      Y = Math.max(Y, pos[i + 1])
      z = Math.min(z, pos[i + 2])
      Z = Math.max(Z, pos[i + 2])
    }
    return (this.bounds = {
      center: new Vector3((x + X) / 2, (y + Y) / 2, (z + Z) / 2),
      radius: 0.5 * Math.hypot(X - x, Y - y, Z - z),
    })
  }
  computeVertexNormals() {
    const p = this.attributes.position
    const normals = this.attributes.normal ?? new BufferAttribute(new Float32Array(p.count * 3), 3)
    const out = normals.array
    out.fill(0)
    const ids = this.index?.array,
      len = ids?.length ?? p.count
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    for (let i = 0; i < len; i += 3) {
      const u = ids ? ids[i] : i,
        v = ids ? ids[i + 1] : i + 1,
        w = ids ? ids[i + 2] : i + 2
      a.fromBufferAttribute(p, u)
      b.fromBufferAttribute(p, v).sub(a).cross(c.fromBufferAttribute(p, w).sub(a))
      // No per-triangle arrays while building the forest and the snow mesh.
      for (let k = 0; k < 3; k++) {
        const j = 3 * (k === 0 ? u : k === 1 ? v : w)
        out[j] += b.x
        out[j + 1] += b.y
        out[j + 2] += b.z
      }
    }
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(normals, i).normalize()
      normals.setXYZ(i, a.x, a.y, a.z)
    }
    normals.needsUpdate = true
    return this.setAttribute('normal', normals)
  }
  applyMatrix4(m: Matrix4) {
    const p = this.attributes.position,
      n = this.attributes.normal,
      e = m.elements
    const dx = e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1,
      dy = e[4] ** 2 + e[5] ** 2 + e[6] ** 2 || 1,
      dz = e[8] ** 2 + e[9] ** 2 + e[10] ** 2 || 1
    const v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      p.setXYZ(i, v.x, v.y, v.z)
      if (n) {
        const x = n.getX(i) / dx,
          y = n.getY(i) / dy,
          z = n.getZ(i) / dz
        v.set(
          e[0] * x + e[4] * y + e[8] * z,
          e[1] * x + e[5] * y + e[9] * z,
          e[2] * x + e[6] * y + e[10] * z,
        ).normalize()
        n.setXYZ(i, v.x, v.y, v.z)
      }
    }
    return this
  }
  applyQuaternion(q: Quaternion) {
    return this.applyMatrix4(new Matrix4().rotation(q))
  }
  translate(x: number, y: number, z: number) {
    const p = this.attributes.position.array
    for (let i = 0; i < p.length; i += 3) {
      p[i] += x
      p[i + 1] += y
      p[i + 2] += z
    }
    return this
  }
  scale(x: number, y: number, z: number) {
    return this.applyMatrix4(new Matrix4().makeScale(x, y, z))
  }
  rotateX(a: number) {
    return this.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(a)))
  }
  rotateY(a: number) {
    return this.applyMatrix4(new Matrix4().makeRotationY(a))
  }
  rotateZ(a: number) {
    return this.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0, 0, a)))
  }
}
export function mergeGeometries(geos: Geometry[]) {
  const combined = new Geometry()
  let total = 0,
    indices = 0
  const sizes = new Map<string, number>()
  for (const geo of geos) {
    total += geo.attributes.position.count
    indices += geo.index?.count ?? geo.attributes.position.count
    for (const key in geo.attributes) sizes.set(key, geo.attributes[key].itemSize)
  }
  for (const [key, n] of sizes) {
    const a = new Float32Array(total * n)
    let offset = 0
    for (const geo of geos) {
      const src = geo.attributes[key]
      if (src) a.set(src.array, offset)
      offset += geo.attributes.position.count * n
    }
    combined.setAttribute(key, new BufferAttribute(a, n))
  }
  const ids = total > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  let cursor = 0,
    offset = 0
  for (const geo of geos) {
    const len = geo.index?.count ?? geo.attributes.position.count
    const src = geo.index?.array
    if (src) for (let i = 0; i < len; i++) ids[cursor++] = offset + src[i]
    else for (let i = 0; i < len; i++) ids[cursor++] = offset + i
    offset += geo.attributes.position.count
  }
  combined.index = new BufferAttribute(ids, 1)
  return combined
}
