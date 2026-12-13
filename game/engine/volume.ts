import { Data3DTexture, InstancedMesh, Mesh, Node3D } from './scene.ts'
import { Vector3 } from './math.ts'

// Bake stationary occluders into a one-channel density field. One texel of
// empty padding keeps trilinear filtering from extending a wall to infinity.
export function occupancy(
  root: Node3D,
  origin: Vector3,
  width: number,
  height: number,
  depth: number,
  samplesPerMetre: number,
  skip?: Node3D,
) {
  const cells = new Uint8Array(width * height * depth)
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  function mark(x: number, y: number, z: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z)
    if (i > 0 && j > 0 && k > 0 && i < width - 1 && j < height - 1 && k < depth - 1)
      cells[i + width * (j + height * k)] = 255
  }
  // Sweep the longest edge against the opposite corner. Thin primitives
  // such as long floorboards cost proportionally to area rather than length².
  function raster(u: Vector3, v: Vector3, w: Vector3) {
    const dx = v.x - u.x,
      dy = v.y - u.y,
      dz = v.z - u.z
    const span = Math.max(1, Math.ceil(2.05 * Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz))))
    const bx = w.x - u.x,
      by = w.y - u.y,
      bz = w.z - u.z
    const t = (bx * dx + by * dy + bz * dz) / (dx * dx + dy * dy + dz * dz || 1)
    const hx = bx - t * dx,
      hy = by - t * dy,
      hz = bz - t * dz
    const rows = Math.ceil(Math.max(Math.abs(hx), Math.abs(hy), Math.abs(hz)) * 2.05)
    if (!rows) {
      mark(w.x, w.y, w.z)
    }
    for (let r = 0; r <= rows; r++) {
      const f = r / Math.max(1, rows)
      const x = u.x + f * bx,
        y = u.y + f * by,
        z = u.z + f * bz
      const n = Math.ceil((1 - f) * span)
      if (!n) {
        mark(x, y, z)
        continue
      }
      const step = (1 - f) / n
      for (let l = 0; l <= n; l++) mark(x + dx * l * step, y + dy * l * step, z + dz * l * step)
    }
  }
  function scan(part: Node3D) {
    if (part === skip) return
    if (part instanceof Mesh && part.castShadow && !(part instanceof InstancedMesh)) {
      const g = part.geometry,
        position = g.attributes.position,
        index = g.index?.array
      const count = index?.length ?? position.count
      function point(out: Vector3, i: number) {
        const k = index ? index[i] : i
        out
          .set(position.getX(k), position.getY(k), position.getZ(k))
          .applyMatrix4(part.matrixWorld)
          .sub(origin)
          .multiplyScalar(samplesPerMetre)
      }
      for (let i = 0; i < count; i += 3) {
        point(a, i)
        point(b, i + 1)
        point(c, i + 2)
        if (Math.min(a.y, b.y, c.y) >= height || Math.max(a.y, b.y, c.y) < 0) continue
        const ab = a.distanceToSquared(b),
          bc = b.distanceToSquared(c),
          ca = c.distanceToSquared(a)
        if (ab >= bc && ab >= ca) raster(a, b, c)
        else if (bc >= ca) raster(b, c, a)
        else raster(c, a, b)
      }
    }
    for (const child of part.children) scan(child)
  }
  root.updateWorldMatrix(true, true)
  scan(root)
  return new Data3DTexture(cells, width, height, depth)
}
