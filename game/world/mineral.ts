import { IcosahedronGeometry, Vector3 } from '../engine/index.ts'
import { sequence, type Batch, type Mat } from './kit.ts'

const rand = sequence(24809)
// Make fractured, rounded surfaces with a common displacement on both sides of every UV seam.
export function mineral(
  b: Batch,
  mat: Mat,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  snow = false,
  detail = 1,
) {
  const geom = new IcosahedronGeometry(1, detail)
  const pos = geom.attributes.position,
    uv = geom.attributes.uv
  const bias = rand() * 40,
    twist = rand() * 0.23 - 0.115
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      c = pos.getZ(i),
      v = pos.getY(i)
    const r =
      1 +
      (0.105 * Math.sin(a * 4.7 + v * 1.1 + bias) * Math.cos(c * 4.4 - 3.4 * v) +
        0.045 * Math.sin(11 * a + 4 * c + v * 8 + bias)) *
        (snow ? 0.36 : 1)
    const f = snow ? 1 : 1.098
    pos.setXYZ(i, w * (a * r * f + v * twist), h * (v * r + twist * c), d * c * r)
    // Snow is mapped from above. A side projection leaves rings on the cap.
    if (snow) uv.setXY(i, 0.42 * a * w + 0.4 * bias, 0.42 * c * d + 0.2 * bias)
    else uv.setXY(i, (a + c * 0.4) * w + 0.4 * bias, (v - c * 0.75) * h + 0.2 * bias)
    const normal = geom.attributes.normal
    normal.setXYZ(i, a / w, (v - twist * a) / h, c / d)
  }
  if (!snow) {
    const smooth = geom.attributes.normal.clone()
    geom.computeVertexNormals()
    const normal = geom.attributes.normal
    for (let i = 0; i < normal.count; i++) {
      const n = new Vector3()
        .fromBufferAttribute(smooth, i)
        .normalize()
        .lerp(new Vector3().fromBufferAttribute(normal, i), 0.52)
        .normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  b.add(geom, mat, x, y, z, 0, rand() * 1.2 - 0.6)
}
