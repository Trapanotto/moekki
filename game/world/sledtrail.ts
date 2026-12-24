import { DoubleSide, Float32BufferAttribute, Geometry, Mesh, UnlitMaterial, type Scene } from '../engine/index.ts'
import { route, type XZ } from '../region.ts'
import { painted, sequence } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

const long = 3.2,
  wide = 1.3
// Two runs of a snowmobile: a pair of narrow skis and the ribbed belt. The
// left cell is fresh, in the right one the wind has filled the middle.
function sheet() {
  const w = 256,
    h = 512
  return painted(w * 2, h, (c) => {
    c.clearRect(0, 0, w * 2, h)
    const r = sequence(771)
    const px = w / wide,
      pz = h / long
    for (const cell of [0, 1]) {
      for (let y = 0; y < h; y += 2) {
        const drifted = cell ? 1 - 0.86 * Math.sin((Math.PI * y) / h) ** 1.5 : 1
        for (const ski of [-0.47, 0.47]) {
          const at = cell * w + w / 2 + ski * px + Math.sin((y * Math.PI * 4) / h) * 1.2
          for (const [half, a] of [[0.075, 0.3], [0.045, 0.5], [0.012, 0.75]]) {
            c.fillStyle = `rgba(255,255,255,${a * drifted * (0.8 + 0.2 * r())})`
            c.fillRect(at - half * px, y, 2 * half * px, 2)
          }
        }
        c.fillStyle = `rgba(255,255,255,${0.27 * drifted})`
        c.fillRect(cell * w + w / 2 - 0.2 * px, y, 0.4 * px, 2)
      }
      // The lugs of the belt press a rib every eight centimetres.
      const lugs = Math.round(long / 0.08)
      for (let i = 0; i < lugs; i++) {
        const y = ((i + 0.5) * h) / lugs
        const drifted = cell ? 1 - 0.95 * Math.sin((Math.PI * y) / h) ** 1.2 : 1
        for (const side of [-1, 0, 1]) {
          c.fillStyle = `rgba(255,255,255,${(0.4 + 0.3 * r()) * drifted})`
          c.fillRect(cell * w + w / 2 + (side * 0.133 - 0.055) * px, y - 0.014 * pz + (side ? 0 : 2), 0.11 * px, 0.03 * pz)
        }
      }
    }
  })
}
// Even steps along the route with its corners driven round.
function drive(points: XZ[], shift: number, seed: number) {
  const even: XZ[] = []
  for (let j = 1; j < points.length; j++) {
    const [a, b] = points[j - 1],
      [c, d] = points[j]
    const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 0.4))
    for (let i = 0; i < n; i++) even.push([a + ((c - a) * i) / n, b + ((d - b) * i) / n])
  }
  const reach = 8
  const smooth = even.map((_, i) => {
    let x = 0,
      z = 0
    for (let k = -reach; k <= reach; k++) {
      const p = even[Math.min(even.length - 1, Math.max(0, i + k))]
      x += p[0]
      z += p[1]
    }
    return [x / (2 * reach + 1), z / (2 * reach + 1)] as XZ
  })
  return smooth.map(([x, z], i) => {
    const a = smooth[Math.max(0, i - 1)],
      b = smooth[Math.min(smooth.length - 1, i + 1)]
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz) || 1
    const off = shift + 0.13 * Math.sin(i * 0.031 + seed) + 0.05 * Math.sin(i * 0.11 + 2 * seed)
    return { x: x - (dz / l) * off, z: z + (dx / l) * off, nx: -dz / l, nz: dx / l }
  })
}
export function sledTrail(scene: Scene) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const height = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y
  const r = sequence(5119)
  const across = 6
  for (const [shift, seed] of [
    [0.1, 1],
    [-0.24, 4],
  ])
    for (const points of route) {
      const line = drive(points, shift, seed)
      const tile = long / 0.4
      for (let i = 0; i + tile < line.length; i += tile) {
        const cell = r() < 0.45 ? 1 : 0
        for (let k = 0; k <= tile; k++) {
          const p = line[i + k]
          for (let j = 0; j <= across; j++) {
            const u = j / across,
              s = (u - 0.5) * wide
            const x = p.x + p.nx * s,
              z = p.z + p.nz * s
            position.push(x, height(x, z) + 0.016, z)
            uv.push((cell + 0.01 + 0.98 * u) / 2, k / tile)
            if (k < tile && j < across) {
              const a = position.length / 3 - 1,
                b = a + across + 1
              index.push(a, b, a + 1, a + 1, b, b + 1)
            }
          }
        }
      }
    }
  const geo = new Geometry()
  geo.setAttribute('position', new Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const map = sheet()
  map.anisotropy = 8
  const mat = new UnlitMaterial({ map, color: '#1c3158', transparent: true, opacity: 0.42, depthWrite: false })
  mat.side = DoubleSide
  // As with the prints of the animals, the coarse ground must not hide it.
  mat.customize = (s) => {
    s.vertexShader = s.vertexShader.replace(
      ' gl_Position=projectionMatrix*view;',
      ` gl_Position=projectionMatrix*view;
 vec4 lifted=projectionMatrix*vec4(view.xyz*(1.-min(.2,.34/length(view.xyz))),1.);
 gl_Position.z=lifted.z/lifted.w*gl_Position.w;`,
    )
  }
  const mesh = new Mesh(geo, mat)
  mesh.layers.set(1)
  scene.add(mesh)
}
