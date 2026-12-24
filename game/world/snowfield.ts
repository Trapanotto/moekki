import { BufferAttribute, Geometry } from '../engine/mesh.ts'
import { clamp, dockX, pitX, pitZ, shore } from '../grounds.ts'
import { ease, pathDistance, villageInset } from '../region.ts'
import { bathPath, settledSnow } from './snowbanks.ts'
import { sequence } from './kit.ts'

export function trail(x: number, z: number) {
  return Math.min(
    Math.abs(x - (4 - Math.max(z - 3, 0) * 0.81 + Math.sin(z * 1.25) * 0.22)) + Math.max(2.7 - z, 0),
    Math.abs(x - (-2.1 + Math.min(0, (z - 3) * 0.21 + 1.15))) + Math.max(-0.9 - z, z - 9, 0),
    bathPath(x, z),
    Math.abs(z - 0.78 * x - 1.16) + Math.max(x - 2, dockX - x, 0),
  )
}
export const track = (x: number, z: number) =>
  Math.min(Math.hypot(x, z) < 14 ? trail(x, z) : 5, pathDistance(x, z))
export const columns = 600
const rows = 456
// Construct the final typed buffers directly. The same deterministic routine
// runs on the main thread when an embedded browser disallows blob workers.
export function snowfield() {
  const count = (columns + 1) * (rows + 1)
  const position = new Float32Array(count * 3),
    color = new Float32Array(count * 3),
    uv = new Float32Array(count * 2)
  const indices = new Uint32Array(columns * rows * 6)
  const geo = new Geometry().setAttribute('position', new BufferAttribute(position, 3))
  geo.index = new BufferAttribute(indices, 1)
  const field = sequence(20031)
  let last = 0,
    cell = 0
  for (let row = 0; row <= rows; row++) {
    const v = 0.5 - Math.fround(0.5 - row / rows)
    for (let col = 0; col <= columns; col++) {
      const i = row * (columns + 1) + col
      const u = 2 * Math.fround(col / columns - 0.5)
      const x = u * (43 + 112 * u ** 4)
      const z = shore(x) - 0.9 + v * 62 + v ** 5 * 110
      const { y, path, shade } = settledSnow(x, z, track(x, z), field())
      position[i * 3] = x
      // The finer ground of the village takes over beyond the seam.
      position[i * 3 + 1] = y - 0.9 * ease((x - 150) / 3) * ease((villageInset(150.5, z) + villageInset(200, z) - 1.4) / 2)
      position[i * 3 + 2] = z
      uv[i * 2] = x * 0.42
      uv[i * 2 + 1] = z * 0.42
      const occlusion = Math.min(
        Math.hypot(x - pitX, z - pitZ) - 0.45,
        Math.max(Math.abs(x - 4) - 3.2, Math.abs(z - 0.6) - 3.46),
        Math.max(Math.abs(x + 2.2) - 2.2, Math.abs(z + 5.52) - 2.48),
      )
      const rough = field()
      last = field()
      const a =
        (0.59 + 0.41 * clamp(occlusion, 0, 1)) * (0.97 + 0.05 * (Math.hypot(x, z) > 16 ? 0.4 + 0.2 * rough : rough) - path * (Math.hypot(x, z) > 16 ? 0.06 + 0.07 * last : 0.185 + 0.143 * last)) * shade
      color[i * 3] = a * (1 - 0.08 * path)
      color[i * 3 + 1] = a
      color[i * 3 + 2] = a * (1 + 0.05 * path)
      if (col === columns || row === rows) continue
      const l = i + columns + 1
      indices[cell++] = i
      indices[cell++] = l
      indices[cell++] = i + 1
      indices[cell++] = i + 1
      indices[cell++] = l
      indices[cell++] = l + 1
    }
  }
  const normal = geo.computeVertexNormals().attributes.normal.array as Float32Array
  return { position, color, uv, normal, indices, seed: last * 4294967296 }
}

export type Snowfield = ReturnType<typeof snowfield>
export function terrain(data: Snowfield) {
  const geo = new Geometry()
  for (const key of ['position', 'normal', 'color', 'uv'] as const)
    geo.setAttribute(key, new BufferAttribute(data[key], key === 'uv' ? 2 : 3))
  geo.index = new BufferAttribute(data.indices, 1)
  return geo
}
