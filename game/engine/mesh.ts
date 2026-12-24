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
// The box is a tighter second test for long walls and tall cells of trees.
export type Bound = { center: Vector3; radius: number; box?: { center: Vector3; half: Vector3 } }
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
      const a = pos[i],
        b = pos[i + 1],
        c = pos[i + 2]
      if (a < x) x = a
      if (a > X) X = a
      if (b < y) y = b
      if (b > Y) Y = b
      if (c < z) z = c
      if (c > Z) Z = c
    }
    const center = new Vector3((x + X) / 2, (y + Y) / 2, (z + Z) / 2),
      half = new Vector3((X - x) / 2, (Y - y) / 2, (Z - z) / 2)
    return (this.bounds = { center, radius: Math.hypot(half.x, half.y, half.z), box: { center, half } })
  }
  computeVertexNormals() {
    const p = this.attributes.position
    const normals = this.attributes.normal ?? new BufferAttribute(new Float32Array(p.count * 3), 3)
    const out = normals.array
    out.fill(0)
    const ids = this.index?.array,
      len = ids?.length ?? p.count
    const at = p.array
    // No objects per triangle while building the forest and the snow mesh.
    for (let i = 0; i < len; i += 3) {
      const u = 3 * (ids ? ids[i] : i),
        v = 3 * (ids ? ids[i + 1] : i + 1),
        w = 3 * (ids ? ids[i + 2] : i + 2)
      const ax = at[v] - at[u],
        ay = at[v + 1] - at[u + 1],
        az = at[v + 2] - at[u + 2],
        bx = at[w] - at[u],
        by = at[w + 1] - at[u + 1],
        bz = at[w + 2] - at[u + 2]
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx
      out[u] += x
      out[u + 1] += y
      out[u + 2] += z
      out[v] += x
      out[v + 1] += y
      out[v + 2] += z
      out[w] += x
      out[w + 1] += y
      out[w + 2] += z
    }
    for (let i = 0; i < out.length; i += 3) {
      const len = Math.sqrt(out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2) || 1
      out[i] /= len
      out[i + 1] /= len
      out[i + 2] /= len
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
    const at = p.array,
      turned = n?.array
    for (let i = 0; i < at.length; i += 3) {
      const x = at[i],
        y = at[i + 1],
        z = at[i + 2]
      at[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
      at[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      at[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      if (!turned) continue
      const u = turned[i] / dx,
        v = turned[i + 1] / dy,
        w = turned[i + 2] / dz
      const nx = e[0] * u + e[4] * v + e[8] * w,
        ny = e[1] * u + e[5] * v + e[9] * w,
        nz = e[2] * u + e[6] * v + e[10] * w
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      turned[i] = nx / len
      turned[i + 1] = ny / len
      turned[i + 2] = nz / len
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
