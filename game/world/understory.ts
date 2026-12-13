import {
  Geometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  SurfaceMaterial,
  Scene,
  Vector2,
  type Texture,
} from '../engine/index.ts'
import { inHome, shore, snow, onPier, type Point } from '../grounds.ts'
import { Batch, sequence, tau, type Palette } from './kit.ts'
import { woodlandWind } from './wind.ts'
import { snowProjection } from './snowprint.ts'

// Low twiggy willows punctuate the spruce margin. Keep a broad opening
// between the dock and the first thickets on either side of the inlet.
export const willows = [
  [-7.81, 3.42, 0.68],
  [-3.84, 5.36, 0.49],
  [-6.3, -4.03, 0.6],
  [-10.45, -5.32, 1.12],
  [-6.11, -8.58, 0.79],
  [-11.83, -3.78, 0.75],
  [-12.44, 1.33, 0.84],
  [8.89, 4.22, 0.74],
  [5.12, 9.83, 0.72],
  [-1.6, 11.39, 0.93],
  [-8.61, 9.75, 0.85],
  [8.59, -5.28, 0.76],
  [3.34, 13.37, 1.02],
  [5.3, 13.59, 0.83],
  [6.56, 12.34, 0.69],
]

export const berryBeds = [
  [-7.36, 3.76, 0.49],
  [-3.48, 5.78, 0.36],
  [-5.84, -4.07, 0.6],
  [7.66, 3.54, 0.75],
  [9.41, -3.91, 1.01],
  [-10.4, 0.47, 0.81],
  [-2, 10.2, 0.75],
  [4.48, 13.53, 0.46],
]

// Curved leaves, sedges and cattail blades are tapered ribbons. Only their
// tips move. Cluster geometry shares one vertex buffer and one material.
export function understory(scene: Scene, p: Palette, surface: { texture: Texture }) {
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
  for (let i = 0; i < 17; i++) {
    const a = ((i + 0.33) * Math.PI) / 17
    sedge(4.47 + 1.66 * Math.cos(a), 11.81 + 1.46 * Math.sin(a), 0.15 + 0.08 * rnd())
  }
  for (let i = 0; i < 57; i++) {
    const x = rnd() * 34 - 18
    if (x > -11 && x < -5.6) continue
    sedge(x, shore(x) - 0.086 - rnd() * 0.34, 0.39 + 0.48 * rnd(), true)
  }
  // Each bent stem is a continuous triangular tube. Hoarfrost clings to
  // the upper ridges. Copper-coloured buds sit on alternating side shoots.
  const twig = sequence(96723)
  function stemlet(points: Point[], radii: number[], tint: number, frost: number, base: number) {
    const c = new Color(tint)
    for (let j = 0; j < points.length; j++) {
      const [x, y, z] = points[j]
      const pt = points[Math.max(j - 1, 0)],
        next = points[Math.min(j + 1, points.length - 1)]
      const turn = Math.atan2(next[2] - pt[2], next[0] - pt[0])
      const slope = Math.atan2(Math.hypot(next[0] - pt[0], next[2] - pt[2]), next[1] - pt[1])
      const v = leaf.length / 3
      for (let i = 0; i < 3; i++) {
        const a = (i * tau) / 3
        const dy = Math.cos(a) * Math.sin(slope),
          dx = -Math.cos(a) * Math.cos(slope),
          dz = Math.sin(a)
        leaf.push(
          x + radii[j] * (dx * Math.cos(turn) - dz * Math.sin(turn)),
          y + radii[j] * dy,
          z + radii[j] * (dx * Math.sin(turn) + dz * Math.cos(turn)),
        )
        const ice = (i === 0 ? 1 : 0.015) * frost * (0.37 + 0.63 * twig())
        const light = (0.43 + (0.64 * j) / points.length) * (0.82 + 0.26 * twig())
        shades.push(light * c.r + ice, light * c.g + ice, light * c.b + ice * 0.98)
        bend.push(Math.max(0, y - base) ** 2 * 0.6)
        if (j) {
          const k = v + i,
            l = v + ((i + 1) % 3)
          index.push(k - 3, l - 3, k, k, l - 3, l)
        }
      }
    }
  }
  for (const [x, z, h] of willows) {
    const base = snow(x, z) - 0.089
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + twig() * 0.44
      const span = 0.14 + twig() * 0.45,
        rise = h * (0.46 + 0.67 * twig())
      const dx = Math.cos(a) * span,
        dz = Math.sin(a) * span
      const stem: Point[] = []
      for (let j = 0; j <= 5; j++) {
        const t = j / 5,
          d = 0.08 + 0.91 * t ** 0.78
        stem.push([x + dx * d + twig() * 0.042, base + rise * t, z + dz * d + twig() * 0.037])
      }
      stemlet(stem, [0.013, 0.01, 0.008, 0.006, 0.004, 0.0017], 0x8d4c35, 0.4, base)
      for (let j = 2; j <= 4; j++) {
        const [u, y, v] = stem[j]
        const q = a + (j % 2 ? 1 : -1) * (0.47 + twig() * 0.76)
        const l = 0.053 + twig() * 0.112,
          sx = Math.cos(q) * l,
          sz = Math.sin(q) * l
        const end: Point = [u + sx, y + rise * (0.13 + twig() * 0.19), v + sz]
        const joint: Point = [u + 0.67 * sx, y + 0.51 * (end[1] - y), v + 0.65 * sz]
        stemlet([stem[j], joint, end], [0.0044, 0.0029, 0.0012], 0xd48445, 0.28, base)
        if (twig() < 0.51) continue
        const bud: Point = [end[0] + sx * 0.043, end[1] + 0.014, end[2] + sz * 0.044]
        stemlet([end, bud, [bud[0], bud[1] + 0.012, bud[2]]], [0.003, 0.008, 0.0012], 0xb6713f, 0.78, base)
      }
    }
    for (let j = 0; j < 4; j++) {
      const a = tau * twig()
      sedge(x + Math.cos(a) * 0.27, z + Math.sin(a) * 0.27, 0.23 + twig() * 0.16)
    }
  }
  // Last year's seed heads poke through in small, asymmetric colonies.
  // Keep their geometry in the same bendable batch as the willow shoots.
  for (const [x, z] of [...berryBeds, ...willows]) {
    const lean = tau * twig()
    for (let i = 0; i < 8; i++) {
      const a = lean + i * 2.39996
      const r = 0.25 + 0.39 * twig()
      const u = x + r * Math.sin(a),
        v = z + r * Math.cos(a)
      const y = snow(u, v) - 0.055,
        h = 0.143 + 0.27 * twig()
      const dx = h * 0.43 * Math.cos(lean),
        dz = h * 0.43 * Math.sin(lean)
      const bud: Point = [u + dx, y + h, v + dz]
      stemlet(
        [[u, y, v], [u + dx * 0.28, y + h * 0.66, v + dz * 0.28], bud],
        [0.0032, 0.0025, 0.0016],
        0xa46c38,
        0.21,
        y,
      )
      for (let k = 0; k < 3; k++) {
        const turn = a + k * 2.094
        const b: Point = [
          bud[0] + Math.sin(turn) * 0.022,
          bud[1] + 0.011 + twig() * 0.013,
          bud[2] + Math.cos(turn) * 0.022,
        ]
        stemlet(
          [bud, b, [b[0] + dx * 0.04, b[1] + 0.014, b[2] + dz * 0.04]],
          [0.0008, 0.006, 0.003],
          0xb5834c,
          0.64,
          y,
        )
      }
    }
  }
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(leaf, 3))
  g.setAttribute('color', new Float32BufferAttribute(shades, 3))
  g.setAttribute('bend', new Float32BufferAttribute(bend, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  const blades = new SurfaceMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.91 })
  const gust = `
    vec4 mark=textureLod(pressedSnow,printUV(position.xz),0.);
    float scrape=smoothstep(.19,.71,mark.g-mark.b)*mark.a;
    float drift=clamp(position.y-.28,.0,.77);
    vec2 sway=breeze(sedgeWind.x,position,drift*.46).xz;
    transformed.xz+=sway*drift*drift*sedgeWind.y*.047;
    vec2 away=position.xz-cameraPosition.xz;
    float distance2=dot(away,away);
    float stepped=(1.-smoothstep(.01,.217,distance2))*smoothstep(.0,.28,drift);
    transformed.xz+=stepped*away*inversesqrt(.012+distance2)*.167;
    transformed.y-=stepped*drift*.52;
    transformed.y-=scrape*drift*.85;
    transformed.x+=scrape*.56*drift;
  `
  blades.outdoor = true
  blades.customize = (shader) => {
    shader.uniforms.sedgeWind = wind
    shader.uniforms.pressedSnow = { value: surface.texture }
    shader.vertexShader =
      'layout(location=9) in float bend;uniform vec2 sedgeWind;uniform highp sampler2D pressedSnow;\n' +
      snowProjection +
      woodlandWind +
      shader.vertexShader.replace(
        '/*deform*/',
        gust +
          `
    float force=sedgeWind.y*bend*.061;
    vec3 air=breeze(sedgeWind.x,position,drift*.46+.55*bend);
    transformed.xz+=force*air.xz;transformed.y-=force*force*air.x;`,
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
    bark.outdoor = true
    bark.customize = (shader) => {
      shader.uniforms.sedgeWind = wind
      shader.uniforms.pressedSnow = { value: surface.texture }
      shader.vertexShader =
        'uniform vec2 sedgeWind;uniform highp sampler2D pressedSnow;\n' +
        snowProjection +
        woodlandWind +
        shader.vertexShader.replace('/*deform*/', gust)
    }
    n.material = bark
  })
  return (t: number, speed: number) => wind.value.set(t, speed)
}
