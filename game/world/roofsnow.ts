import { BoxGeometry, Vector3 } from '../engine/index.ts'

// One settled slab of snow for a roof slope. The gable and the eave are the
// rounded, slightly sagging edges of the same body, so no seam can open
// between them. Local x runs down the slope towards `side`, z along the ridge.
export function roofSnow(length: number, height: number, depth: number, side: number, seed: number, round = 0.47, rows = 56) {
  const g = new BoxGeometry(2, 2, 2, Math.ceil(rows * 0.53), rows < 40 ? 5 : 8, rows)
  const { position, uv, normal } = g.attributes
  const half = [length / 2, height / 2, depth / 2]
  const r = height * round
  const p = new Vector3(),
    core = new Vector3()
  // Rows gather where the slab turns over its edges.
  const gather = (t: number) => t + 0.27 * Math.sin(Math.PI * t) * Math.abs(t)
  const joined = new Map<string, number[]>()
  for (let i = 0; i < position.count; i++) {
    p.set(
      gather(position.getX(i)) * half[0],
      position.getY(i) * half[1],
      gather(position.getZ(i)) * half[2],
    )
    core.set(
      Math.max(r - half[0], Math.min(half[0] - r, p.x)),
      Math.max(r - half[1], Math.min(half[1] - r, p.y)),
      Math.max(r - half[2], Math.min(half[2] - r, p.z)),
    )
    p.sub(core)
      .normalize()
      .multiplyScalar(r)
      .add(core)
    const u = p.x,
      v = p.z
    const eave = Math.max(0, (side * u) / length + 0.5) ** 3
    const gable = Math.max(0, 1 - (half[2] - Math.abs(v)) / 0.5) ** 2
    const top = Math.max(0, p.y / half[1] + 0.35)
    const wave =
      0.03 * Math.sin(u * 1.9 + v * 1.3 + seed) +
      0.022 * Math.cos(v * 2.9 - u * 1.1 + seed * 2) +
      0.011 * Math.sin(v * 6.3 + u * 4.1 + seed)
    // The wind has eaten bays into the lip and let short stretches break off.
    const broken = Math.max(0, Math.sin(v * 0.83 + seed * 5) + 0.45 * Math.sin(v * 2.7 + seed) - 0.75)
    const lip = 0.05 * Math.sin(v * 1.7 + seed * 3) + 0.026 * Math.sin(v * 4.6 + seed) - 0.13 * Math.min(1, broken * 2.4)
    const curl = 0.034 * Math.sin(u * 2.3 + seed) + 0.018 * Math.sin(u * 6.1 + seed * 2)
    position.setXYZ(
      i,
      u + side * eave * (lip + 0.02),
      p.y + top * wave - 0.045 * eave - 0.02 * gable,
      v + Math.sign(v) * gable * curl,
    )
    // Unroll the rounded edges so that the grain never stretches over them.
    uv.setXY(i, (u + side * eave * (half[1] - p.y)) * 0.63, (v + Math.sign(v) * gable * (half[1] - p.y)) * 0.63)
    const key = [p.x, p.y, p.z].map((n) => Math.round(n * 2000)).join()
    const list = joined.get(key)
    if (list) list.push(i)
    else joined.set(key, [i])
  }
  g.computeVertexNormals()
  for (const list of joined.values()) {
    if (list.length < 2) continue
    p.set(0, 0, 0)
    for (const i of list) p.add(core.fromBufferAttribute(normal, i))
    p.normalize()
    for (const i of list) normal.setXYZ(i, p.x, p.y, p.z)
  }
  return g
}
