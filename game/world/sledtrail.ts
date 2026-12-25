import { DoubleSide, Float32BufferAttribute, Geometry, Mesh, UnlitMaterial, type Scene } from '../engine/index.ts'
import { grain, sledways, ways } from '../sledway.ts'
import { painted, sequence } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

// Four metres of trail as the drag leaves it: fine ribs all along, and over
// them the runs of the sleds that came by since. In the left cell they are
// fresh, in the right one the wind has filled them.
const long = 4 * grain,
  wide = 4
function sheet() {
  const w = 512,
    h = 768
  return painted(w * 3, h, (c) => {
    c.clearRect(0, 0, w * 3, h)
    const r = sequence(771)
    const px = w / wide,
      pz = h / long
    const wave = (y: number, n: number, k: number) => Math.sin((y * Math.PI * 2 * n) / h + k)
    for (const cell of [0, 1]) {
      const mid = cell * w + w / 2
      // Ribs seven centimetres apart. The comb never bites evenly.
      for (let i = -26; i <= 26; i++) {
        const at = mid + i * 0.07 * px
        const edge = Math.min(1, (27 - Math.abs(i)) / 5)
        for (let y = 0; y < h; y += 4) {
          const worn = 0.72 + 0.28 * wave(y, 1 + (Math.abs(i) % 3), i * 1.7)
          c.fillStyle = `rgba(255,255,255,${(cell ? 0.26 : 0.36) * edge * worn})`
          c.fillRect(at - 0.013 * px, y, 0.028 * px, 4)
        }
      }
      for (const [shift, seed, deep] of [
        [0.34, 1, 1],
        [-0.52, 4, 0.62],
      ]) {
        const run = (y: number) => mid + (shift + 0.05 * wave(y, 1, seed) + 0.02 * wave(y, 2, 2 * seed)) * px
        const drifted = (y: number) => deep * (cell ? 1 - 0.8 * Math.sin((Math.PI * y) / h) ** 1.5 : 1)
        for (let y = 0; y < h; y += 2) {
          for (const ski of [-0.47, 0.47])
            for (const [half, a] of [[0.075, 0.24], [0.045, 0.4], [0.012, 0.6]]) {
              c.fillStyle = `rgba(255,255,255,${a * drifted(y) * (0.8 + 0.2 * r())})`
              c.fillRect(run(y) + (ski - half) * px, y, 2 * half * px, 2)
            }
          c.fillStyle = `rgba(255,255,255,${0.22 * drifted(y)})`
          c.fillRect(run(y) - 0.2 * px, y, 0.4 * px, 2)
        }
        // The lugs of the belt press a rib every eight centimetres.
        const lugs = Math.round(long / 0.08)
        for (let i = 0; i < lugs; i++) {
          const y = ((i + 0.5) * h) / lugs
          for (const side of [-1, 0, 1]) {
            c.fillStyle = `rgba(255,255,255,${(0.32 + 0.26 * r()) * drifted(y)})`
            c.fillRect(run(y) + (side * 0.133 - 0.055) * px, y - 0.014 * pz + (side ? 0 : 2), 0.11 * px, 0.03 * pz)
          }
        }
      }
    }
    // Where a trail begins or ends, its tracks lose themselves.
    c.drawImage(c.canvas, 0, 0, w, h, w * 2, 0, w, h)
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, 0, h)
    fade.addColorStop(0, '#fff0')
    fade.addColorStop(1, '#fff')
    c.save()
    c.beginPath()
    c.rect(w * 2, 0, w, h)
    c.clip()
    c.fillStyle = fade
    c.fillRect(w * 2, 0, w, h)
    c.restore()
  })
}
export function sledTrail(scene: Scene) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const height = (x: number, z: number) => settledSnow(x, z, track(x, z), 0.5).y
  const r = sequence(5119)
  const across = 10,
    tile = 4,
    parts = 2
  sledways.forEach((line, way) => {
    const n = line.length - 1,
      closed = ways[way].closed
    const at = (i: number) => line[closed ? ((i % n) + n) % n : Math.min(n, Math.max(0, i))]
    for (let i = 0; i < n; i += tile) {
      const begins = !closed && !i,
        ends = !closed && i + tile >= n
      const cell = begins || ends ? 2 : r() < 0.45 ? 1 : 0
      const rows = Math.min(tile, n - i) * parts
      for (let k = 0; k <= rows; k++) {
        const j = i + Math.floor(k / parts),
          f = (k % parts) / parts
        const [x0, z0] = at(j),
          [x1, z1] = at(j + 1),
          [u, v] = at(j - 1),
          [s, q] = at(j + 2)
        // Turn evenly from one step to the next.
        const dx = (x1 - u) * (1 - f) + (s - x0) * f,
          dz = (z1 - v) * (1 - f) + (q - z0) * f,
          l = Math.hypot(dx, dz) || 1
        const x = x0 + (x1 - x0) * f,
          z = z0 + (z1 - z0) * f
        for (let m = 0; m <= across; m++) {
          const g = m / across,
            side = (g - 0.5) * wide
          const px = x - (dz / l) * side,
            pz = z + (dx / l) * side
          position.push(px, height(px, pz) + 0.016, pz)
          uv.push((cell + 0.004 + 0.992 * g) / 3, ends ? 0.01 + (0.98 * k) / rows : begins ? 0.99 - (0.98 * k) / rows : k / (tile * parts))
          if (k < rows && m < across) {
            const a = position.length / 3 - 1,
              b = a + across + 1
            index.push(a, b, a + 1, a + 1, b, b + 1)
          }
        }
      }
    }
  })
  const geo = new Geometry()
  geo.setAttribute('position', new Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const map = sheet()
  map.anisotropy = 16
  const mat = new UnlitMaterial({ map, color: '#1c3158', transparent: true, opacity: 0.4, depthWrite: false })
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
