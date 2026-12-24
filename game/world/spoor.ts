import { Float32BufferAttribute, Geometry, Mesh, UnlitMaterial, type Scene, type Texture } from '../engine/index.ts'
import { shore, snow } from '../grounds.ts'
import { mireEdge, pathDistance, rampHeight, routeDistance } from '../region.ts'
import { painted, sequence, tau } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

// Old tracks of the animals nobody meets. A hare lopes across a clearing,
// a fox trots straight past, a willow grouse leaves its small chain. They
// give the open slopes a scale and lead the eye from tree to tree.
const kinds = [
  { step: 1.05, wide: 0.34, long: 0.5, sway: 0.02 },
  { step: 0.62, wide: 0.3, long: 0.62, sway: 0.01 },
  { step: 0.3, wide: 0.17, long: 0.3, sway: 0.03 },
]
function sheet() {
  return painted(384, 128, (c) => {
    c.clearRect(0, 0, 384, 128)
    const dent = (x: number, y: number, w: number, h: number, a = 1) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, `rgba(255,255,255,${a})`)
      g.addColorStop(0.55, `rgba(255,255,255,${0.8 * a})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.save()
      c.translate(x, y)
      c.scale(w, h)
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    // Hare: two long hind feet side by side ahead of two small ones in line.
    dent(44, 34, 12, 24)
    dent(84, 34, 12, 24)
    dent(62, 80, 10, 13)
    dent(66, 107, 10, 13)
    // Fox: one foot in the print of the other, slightly beside the line.
    dent(184, 34, 13, 18)
    dent(200, 98, 13, 18)
    dent(184, 58, 5, 16, 0.3)
    // Grouse: three toes and the drag of the tail feathers.
    for (const y of [36, 100]) {
      const x = y < 50 ? 308 : 332
      dent(x, y, 6, 21)
      dent(x - 13, y - 8, 5, 12, 0.8)
      dent(x + 13, y - 8, 5, 12, 0.8)
    }
  })
}
export function spoor(scene: Scene) {
  const r = sequence(40427)
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const height = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y
  const free = (x: number, z: number) =>
    snow(x, z) > 0.35 && z > shore(x) + 2 && pathDistance(x, z) > 1.5 && routeDistance(x, z) > 2.6 && mireEdge(x, z) > 0 && rampHeight(x, z) <= 0 && Math.hypot(x - 1, z) > 13
  for (let n = 0; n < 170; n++) {
    const kind = n % 5 === 1 ? 1 : n % 4 === 3 ? 2 : 0
    const { step, wide, long, sway } = kinds[kind]
    const a0 = r() * tau,
      d = 16 + 80 * r() ** 0.7
    let x = Math.cos(a0) * d,
      z = 18 + Math.sin(a0) * d,
      yaw = r() * tau
    // Most of them cross where people walk, or nobody would see them.
    if (n % 3 && pathDistance(x, z) > 9) continue
    const steps = Math.round((kind === 2 ? 6 : 24) / step + (r() * 20) / step)
    for (let i = 0; i < steps; i++) {
      yaw += (r() - 0.5) * 0.24 + 0.05 * Math.sin(i * 0.21 + n)
      const bound = step * (0.86 + 0.28 * r())
      x -= Math.sin(yaw) * bound
      z -= Math.cos(yaw) * bound
      if (!free(x, z)) continue
      const start = position.length / 3,
        turn = yaw + (r() - 0.5) * 0.12,
        off = sway * (i % 2 ? 1 : -1)
      const cos = Math.cos(turn),
        sin = Math.sin(turn)
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const px = (u - 0.5) * wide + off,
          pz = (v - 0.5) * long
        const wx = x + cos * px + sin * pz,
          wz = z - sin * px + cos * pz
        position.push(wx, height(wx, wz) + 0.022, wz)
        uv.push((kind + 0.02 + 0.96 * u) / 3, 1 - v)
      }
      index.push(start, start + 2, start + 1, start + 1, start + 2, start + 3)
    }
  }
  const geo = new Geometry()
  geo.setAttribute('position', new Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const mesh = new Mesh(geo, dented(sheet(), 0.3))
  mesh.layers.set(1)
  scene.add(mesh)
}
// Shadows of small feet in the snow, cut out by the given mask.
export function dented(map: Texture, opacity: number) {
  map.anisotropy = 8
  const mat = new UnlitMaterial({ map, color: '#1c3158', transparent: true, opacity, depthWrite: false })
  // The ground is drawn in coarse steps far out and rises under fresh snow.
  // Test the prints a little nearer to the eye, so it never swallows them.
  mat.customize = (s) => {
    s.vertexShader = s.vertexShader.replace(
      ' gl_Position=projectionMatrix*view;',
      ` gl_Position=projectionMatrix*view;
 vec4 lifted=projectionMatrix*vec4(view.xyz*(1.-min(.2,.34/length(view.xyz))),1.);
 gl_Position.z=lifted.z/lifted.w*gl_Position.w;`,
    )
  }
  return mat
}
