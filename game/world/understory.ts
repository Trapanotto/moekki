import {
  Geometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  SurfaceMaterial,
  Scene,
  Vector2,
} from '../engine/index.ts'
import { inHome, shore, snow, onPier, type Point } from '../grounds.ts'
import { Batch, sequence, tau, type Palette } from './kit.ts'

export const berryBeds = [
  [-7.36, 3.76, 0.49],
  [-3.48, 5.78, 0.36],
  [-5.84, -4.07, 0.6],
  [7.66, 3.54, 0.75],
  [9.41, -3.91, 1.01],
  [-10.4, 0.47, 0.81],
  [-2, 10.2, 0.75],
]

// Curved leaves, sedges and cattail blades are tapered ribbons. Only their
// tips move. Cluster geometry shares one vertex buffer and one material.
export function understory(scene: Scene, p: Palette) {
  const rnd = sequence(88179),
    sprig = sequence(349755)
  const stem = new Batch(),
    leaf: number[] = [],
    shades: number[] = [],
    bend: number[] = []
  const berry = new SurfaceMaterial({ color: '#b6200f', roughness: 0.36 })
  const dry = new SurfaceMaterial({ color: '#9b7043', roughness: 0.87 })
  const wind = { value: new Vector2() }
  function blade(
    x: number,
    y: number,
    z: number,
    h: number,
    w: number,
    a: number,
    k: number,
    color: number,
    soft = 1,
    oval = false,
  ) {
    const tint = new Color(color)
    const lean = Math.cos(a),
      turn = Math.sin(a)
    const start = leaf.length / 3
    const segments = oval ? 3 : 5
    for (let i = 0; i <= segments; i++) {
      const u = i / segments
      const dist = h * (0.12 * u + u * u * k)
      const width = w * (oval ? Math.sin(Math.PI * u) ** 0.67 : 1 - u ** 2)
      const gain = (0.38 + 0.73 * u) * (0.82 + 0.26 * rnd())
      for (const s of [-1, 1]) {
        const roll = a + s * (oval ? 0.38 : 0.08) + (oval ? 0.21 : 0.68) * u
        leaf.push(
          x + dist * lean + s * width * Math.sin(roll),
          y + h * (u - u * u * u * k * 0.41) + width * s * 0.25,
          z + turn * dist - s * width * Math.cos(roll),
        )
        const frost = (oval && s === 1 ? 0.11 : 0.012) * u ** 2
        shades.push(gain * tint.r + frost, gain * tint.g + frost, gain * tint.b + frost)
        bend.push(soft * h * u * u)
      }
      const j = start + i * 2
      if (i) {
        // The ends meet at a point. Skip the zero-area triangles there.
        if (!oval || i > 1) index.push(j - 2, j - 1, j)
        if (i < segments) index.push(j, j - 1, j + 1)
      }
    }
  }
  const index: number[] = []
  function sedge(x: number, z: number, h: number, lake = false) {
    const bottom = lake ? -0.052 : snow(x, z) - 0.079
    for (let i = 0; i < (lake ? 33 : 25); i++) {
      const a = i * 2.399 + sprig() * 0.68,
        r = 0.127 * rnd() ** 2
      const l = h * (0.56 + 0.69 * rnd())
      const c = lake ? 0xbb8949 : i % 3 === 0 ? 0xf8dca3 : 0xb78755
      blade(
        x + Math.cos(a) * r,
        bottom,
        z + Math.sin(a) * r,
        l,
        0.004 + rnd() * 0.006,
        a,
        0.13 + rnd() ** 1.3 * 1.13,
        c,
      )
    }
    if (lake) {
      for (let j = 0; j < 5; j++) {
        const dx = (rnd() - 0.5) * 0.29,
          dz = (rnd() - 0.5) * 0.23
        const height = h * (0.67 + 0.45 * rnd())
        const tip: Point = [x + dx * 2, height, z + dz * 2]
        stem.stick(dry, [x + dx, bottom, z + dz], tip, 0.008, 0.004, 5)
        stem.oval(p.smoked, tip[0], height - 0.035, tip[2], 0.017, 0.08, 0.018, 7)
        stem.oval(p.snow, tip[0], height + 0.036, tip[2], 0.018, 0.016, 0.017, 6)
      }
    }
  }
  // Lingonberries keep their oval leaves through the winter. A few of the
  // woody shoots still carry fruit and the rest bend under hoarfrost.
  function berries(x: number, z: number, height: number) {
    const y = snow(x, z) - 0.074
    const phase = sprig() * tau
    const leaves = (pt: Point, a: number, length: number) => {
      for (let n = 0; n < 6; n++) {
        const color = n === 0 ? 0xa3b3ac : n % 3 ? 0x48714d : 0x657044
        blade(
          pt[0],
          pt[1] - 0.006,
          pt[2],
          length * (0.66 + 0.36 * sprig()),
          0.01 + sprig() * 0.006,
          a + n * 2.4,
          0.59 + sprig() * 0.77,
          color,
          0.21,
          true,
        )
      }
    }
    for (let j = 0; j < 10; j++) {
      const a = phase + 2.399 * j + sprig() * 0.57,
        dx = Math.sin(a),
        dz = Math.cos(a),
        l = height * (0.48 + 0.49 * sprig())
      const reach = 0.025 + 0.197 * sprig()
      const root: Point = [x + 0.059 * dx, y, z + 0.059 * dz]
      const joint: Point = [x + reach * dx, y + l * 0.56, z + reach * dz]
      stem.stick(p.bark, root, joint, 0.008, 0.005, 5)
      leaves(joint, a, 0.06)
      for (let k = 0; k < 2; k++) {
        const span = 0.023 + 0.142 * sprig()
        const angle = a + (k ? 1 : -1) * (0.19 + 0.67 * sprig())
        const end: Point = [
          joint[0] + span * Math.sin(angle),
          y + l * (0.79 + 0.25 * sprig()),
          joint[2] + span * Math.cos(angle),
        ]
        const bud: Point = [
          (end[0] + joint[0]) * 0.5 + dz * 0.019,
          (end[1] + joint[1]) * 0.5,
          (end[2] + joint[2]) * 0.5 - dx * 0.019,
        ]
        stem.stick(p.bark, joint, bud, 0.0047, 0.0036, 5)
        stem.stick(p.bark, bud, end, 0.0038, 0.0021, 5)
        leaves(bud, a, 0.051)
        leaves(end, angle, 0.043)
        if (k || sprig() < 0.2) continue
        for (let n = 0; n < 7; n++) {
          const aa = n * 2.4 + a,
            rr = 0.031 * Math.sqrt(n / 7)
          const q: Point = [
            end[0] + Math.cos(aa) * rr,
            end[1] - 0.042 + 0.022 * sprig(),
            end[2] + Math.sin(aa) * rr,
          ]
          stem.stick(p.end, end, q, 0.0011, 0.001, 4)
          const size = 0.009 + sprig() * 0.005
          stem.oval(berry, ...q, size, size * 1.05, size, 7)
          if (sprig() < 0.53)
            stem.oval(p.snow, q[0], q[1] + size * 0.79, q[2], size * 0.95, size * 0.43, size * 0.94, 6)
        }
      }
    }
    for (let i = 0; i < 48; i++) {
      const angle = i * 2.399 + phase
      const r = sprig() * 0.54
      const u = x + r * Math.sin(angle),
        v = z + r * Math.cos(angle)
      const h = 0.076 + (1 - r) * sprig() * 0.147
      const base = snow(u, v) - 0.052
      const tip: Point = [u + Math.sin(angle) * h * 0.46, base + h, v + Math.cos(angle) * h * 0.46]
      stem.stick(p.bark, [u, base, v], tip, 0.004, 0.002, 3)
      leaves(tip, angle, 0.043)
    }
  }
  for (const [x, z, h] of berryBeds) berries(x, z, h)
  for (let i = 0; i < 135; i++) {
    const x = 34 * rnd() - 17,
      z = shore(x) + rnd() * 23
    if (
      inHome(x, z, 'sauna', 1.64) ||
      inHome(x, z, 'cabin', 1.8) ||
      onPier(x, z) ||
      Math.hypot(x + 2.71, z - 1.23) < 4 ||
      Math.hypot(x, z) < 8
    )
      continue
    sedge(x, z, 0.27 + 0.38 * rnd())
  }
  for (const [x, z] of [
    [-6.74, 1.58],
    [-7.1, 3.95],
    [-5.24, 5.41],
    [-3.08, 6.21],
    [-4.23, 4.01],
    [-6.37, -4.91],
    [8.34, 3.74],
    [1.73, 8.88],
  ])
    sedge(x, z, 0.39)
  for (let i = 0; i < 57; i++) {
    const x = rnd() * 34 - 18
    if (x > -11 && x < -5.6) continue
    sedge(x, shore(x) - 0.086 - rnd() * 0.34, 0.39 + 0.48 * rnd(), true)
  }
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(leaf, 3))
  g.setAttribute('color', new Float32BufferAttribute(shades, 3))
  g.setAttribute('bend', new Float32BufferAttribute(bend, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  const blades = new SurfaceMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.91 })
  const gust = `
    float ripple=sin(sedgeWind.x*2.74+position.z*3.-position.x*2.);
    float wave=cos(sedgeWind.x*1.83-position.x*1.86+position.z*.91);
    vec2 sway=vec2(.83+.5*ripple+.18*wave,.22*wave);
    float drift=clamp(position.y-.28,.0,.77);
    transformed.xz+=sway*drift*drift*sedgeWind.y*.047;
  `
  blades.customize = (shader) => {
    shader.uniforms.sedgeWind = wind
    shader.vertexShader =
      'layout(location=9) in float bend;uniform vec2 sedgeWind;\n' +
      shader.vertexShader.replace(
        '/*deform*/',
        gust +
          `
    float force=sedgeWind.y*bend*.061;
    transformed.xz+=force*sway;transformed.y-=force*force;`,
      )
  }
  const grass = new Mesh(g, blades)
  grass.receiveShadow = true
  grass.layers.set(1)
  scene.add(grass)
  stem.finish(scene, false).traverse((n) => {
    n.layers.set(1)
    if (!(n instanceof Mesh) || !(n.material instanceof SurfaceMaterial)) return
    const bark = n.material.clone()
    bark.customize = (shader) => {
      shader.uniforms.sedgeWind = wind
      shader.vertexShader = 'uniform vec2 sedgeWind;\n' + shader.vertexShader.replace('/*deform*/', gust)
    }
    n.material = bark
  })
  return (t: number, speed: number) => wind.value.set(t, speed)
}
