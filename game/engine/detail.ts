import { Geometry } from './mesh.ts'
import { InstancedMesh, Mesh, type Node3D } from './scene.ts'

// The same points with fewer triangles. All points inside a cell of the given
// size move to the one closest to their middle; thin twigs collapse and
// disappear. Points that `keep` names stay, for seams with a neighbour.
export function coarse(g: Geometry, size: number, keep?: (i: number) => boolean) {
  const work = coarser(g, size, keep)
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}
// The same in small portions, for shapes made during play.
export function* coarser(g: Geometry, size: number, keep?: (i: number) => boolean): Generator<void, Geometry> {
  const p = g.attributes.position.array,
    count = g.attributes.position.count
  const from = g.index?.array ?? Uint32Array.from({ length: count }, (_, i) => i)
  const cells = new Map<number, number>()
  const cell = new Int32Array(count).fill(-1)
  const sums: number[] = []
  const used = new Uint8Array(count)
  for (let i = 0; i < from.length; i++) used[from[i]] = 1
  for (let i = 0; i < count; i++) {
    if (!used[i]) continue
    const key =
      (Math.floor(p[3 * i] / size) + 2 ** 16) * 2 ** 34 +
      (Math.floor(p[3 * i + 1] / size) + 2 ** 16) * 2 ** 17 +
      Math.floor(p[3 * i + 2] / size) +
      2 ** 16
    let c = cells.get(key)
    if (c === undefined) {
      cells.set(key, (c = cells.size))
      sums.push(0, 0, 0, 0)
    }
    cell[i] = c
    sums[4 * c] += p[3 * i]
    sums[4 * c + 1] += p[3 * i + 1]
    sums[4 * c + 2] += p[3 * i + 2]
    sums[4 * c + 3]++
    if (i % 3000 === 2999) yield
  }
  yield
  const best = new Float32Array(cells.size).fill(Infinity),
    head = new Uint32Array(cells.size)
  for (let i = 0; i < count; i++) {
    const c = cell[i]
    if (c < 0) continue
    const n = sums[4 * c + 3]
    const d =
      (p[3 * i] - sums[4 * c] / n) ** 2 +
      (p[3 * i + 1] - sums[4 * c + 1] / n) ** 2 +
      (p[3 * i + 2] - sums[4 * c + 2] / n) ** 2
    if (d < best[c]) {
      best[c] = d
      head[c] = i
    }
  }
  yield
  const at = (i: number) => (keep?.(i) ? i : head[cell[i]])
  const index: number[] = []
  for (let i = 0; i < from.length; i += 3) {
    const a = at(from[i]),
      b = at(from[i + 1]),
      c = at(from[i + 2])
    if (a !== b && b !== c && c !== a) index.push(a, b, c)
  }
  const out = new Geometry()
  out.attributes = g.attributes
  out.bounds = g.bounds
  out.setIndex(index)
  return out
}
// Draw a simpler shape from a distance on, in place of the mesh.
export function standIn<T extends Mesh>(mesh: T, shape: Geometry, from: number, modest = from / 1.8) {
  const twin = mesh instanceof InstancedMesh ? new InstancedMesh(shape, mesh.material, 0) : new Mesh(shape, mesh.material)
  if (mesh instanceof InstancedMesh && twin instanceof InstancedMesh) {
    twin.count = mesh.count
    twin.instanceMatrix = mesh.instanceMatrix
    twin.instanceColor = mesh.instanceColor
  }
  twin.lead = mesh.lead ?? mesh
  twin.range = [from, mesh.range[1]]
  mesh.range = [mesh.range[0], from]
  twin.modest = [modest, mesh.modest[1]]
  mesh.modest = [mesh.modest[0], modest]
  twin.receiveShadow = mesh.receiveShadow
  twin.renderOrder = mesh.renderOrder
  twin.layers.mask = mesh.layers.mask
  return twin as T
}
// Nothing in this part of the scene shows from further away.
export function within<T extends Node3D>(root: T, metres: number, modest = metres / 1.8) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.range = [o.range[0], Math.min(o.range[1], metres)]
    o.modest = [o.modest[0], Math.min(o.modest[1], modest)]
  })
  return root
}
