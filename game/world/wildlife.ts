import {
  Geometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  RepeatWrapping,
  UnlitMaterial,
  SurfaceMaterial,
  Node3D,
  Scene,
  SphereGeometry,
  Vector3,
  Vector4,
} from '../engine/index.ts'
import { clamp, snow } from '../grounds.ts'
import { painted, sequence, tau } from './kit.ts'
import { trail } from './grove.ts'
import type { Weather } from '../weather.ts'
import type { MarkAnimal } from './snowprint.ts'
import { smoothstep } from '../engine/math.ts'
import { Hunt } from './hunt.ts'

type Section = [number, number, number, number]
const rand = sequence(89452)
const fur = new SurfaceMaterial({ vertexColors: true, roughness: 1 })
const guard = fur.clone()
Object.assign(guard, { transparent: true, opacity: 0.76, depthWrite: false })
const coat = new SurfaceMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide })
const rust = 0xe16a25,
  umber = 0x6c3428,
  cream = 0xfff1db,
  boot = 0x281a1a

// Locks lie in the direction of growth. Short underfur fills the spaces
// between the longer, individually drawn outer hairs. UVs move with each bone.
function winterCoat() {
  if (fur.map) return
  const r = sequence(43014)
  const nap = painted(512, 512, (c) => {
    c.fillStyle = '#c3c3c3'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 3100; i++) {
      const x = r() * 512,
        y = r() * 512
      const length = 10 + r() ** 2 * 47
      const bend = length * (0.08 * Math.sin(y * 0.09 + x * 0.05) + 0.13 * (r() - 0.5))
      const pale = r() < 0.56
      for (let k = 0; k < 6; k++) {
        const a = x + 12 * r(),
          b = y + 9 * r(),
          w = length * (0.46 + 0.59 * r())
        c.lineWidth = k === 0 ? 4 : 0.55 + 1.07 * r()
        c.strokeStyle =
          k === 0 ? (pale ? '#ffffff47' : '#231f1d4d') : r() < (pale ? 0.7 : 0.39) ? '#fffaf4a4' : '#251e1867'
        for (const dx of a - w < 0 ? [0, 512] : a > 512 ? [0, -512] : [0]) {
          c.beginPath()
          c.moveTo(a + dx, b)
          c.quadraticCurveTo(a + dx - w * 0.6, b + bend * 0.37, a + dx - w, b + bend + r() * 3 - 1.5)
          c.stroke()
        }
      }
    }
  })
  nap.wrapS = nap.wrapT = RepeatWrapping
  nap.anisotropy = 4
  for (const m of [coat, fur]) {
    m.map = nap
    m.bumpMap = nap
    m.bumpScale = 0.00079
    const density = m === coat ? 0.4 : 0.77
    m.outdoor = true
    m.customize = (s) => {
      s.uniforms.coatDensity = { value: density }
      s.fragmentShader =
        'uniform float coatDensity;\n' +
        s.fragmentShader.replace(
          'diffuseColor*=texel;',
          `
        float pale=smoothstep(.34,.69,vColor.g);
        float pile=length(st)>.00001?coatDensity*(1.-.68*pale):0.;
        diffuseColor.rgb*=mix(vec3(1.),texel.rgb*1.86,pile);
      `,
        )
    }
  }
}
function joint(parent: Node3D, x = 0, y = 0, z = 0) {
  const group = new Group()
  parent.add(group)
  group.position.set(x, y, z)
  return group
}
// Elliptical cross sections along the spine. Short, tapered guard hairs
// follow the coat. Only the skin writes depth, so subpixel hairs cannot
// cast spurious contact shadows over the entire coat.
function pelt(parent: Node3D, sections: Section[], color: (u: number, h: number) => number, hair = 0.017) {
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    idx: number[] = []
  const count = 18,
    curve = new CatmullRomCurve3(sections.map(([x, y, r]) => new Vector3(x, y, r)))
  const width = new CatmullRomCurve3(sections.map(([x, y, , w]) => new Vector3(x, y, w)))
  const steps = sections.length * 3
  const c = new Color()
  const hairTip = new Color(cream)
  function vertex(x: number, y: number, z: number, f: number) {
    pos.push(x, y, z)
    tint.push(c.r * f, c.g * f, c.b * f)
    return pos.length / 3 - 1
  }
  for (let i = 0; i <= steps; i++) {
    const u = i / steps,
      spine = curve.getPoint(u),
      w = width.getPoint(u).z
    for (let j = 0; j < count; j++) {
      const a = (j * tau) / count,
        h = Math.cos(a),
        s = Math.sin(a)
      c.setHex(color(u, h))
      vertex(spine.x, spine.y + h * spine.z, s * w, (0.83 + 0.17 * h) * (0.85 + 0.27 * rand()))
      const flow = 0.18 + 0.34 * (1 - h * h) + 0.1 * Math.sin(u * 9)
      uv.push(spine.x * 3.38, -Math.acos(h) * 0.36 - flow * spine.x)
      if (i > 0) {
        const k = count * i + j,
          l = count * i + ((j + 1) % count)
        idx.push(k - count, l, k, l, k - count, l - count)
      }
    }
  }
  const skinCount = idx.length
  const roots: number[] = []
  const fleck = sequence(5413 + steps)
  for (let i = 0; i < steps * count * 9; i++) {
    const u = rand(),
      a = rand() * tau,
      h = Math.cos(a),
      s = Math.sin(a)
    const spine = curve.getPoint(u),
      w = width.getPoint(u).z
    const x = spine.x,
      y = spine.y + h * spine.z,
      z = w * s
    c.setHex(color(u + fleck() * 0.055 - 0.027, h + fleck() * 0.22 - 0.11))
    roots.push(clamp(Math.round(u * steps), 1, steps - 1) * count + (Math.round((a * count) / tau) % count))
    const tuft = 0.5 + 0.5 * Math.cos(25 * a + u * 88)
    const f = (0.95 + 0.16 * h) * (0.42 + 1.17 * rand()),
      l = hair * (0.54 + rand()) * (0.85 + 0.57 * tuft),
      d = 0.00086 + hair * 0.088 * fleck()
    const pale = fleck() < 0.12
    const streak = fleck() < 0.18 && h > 0.25 && c.g < 0.43
    if (pale) c.lerpColors(c, hairTip, 0.13)
    if (streak) c.multiplyScalar(0.27)
    const drift = (tuft - 0.5) * 0.42
    const loft = c.g > 0.5 ? 0.42 : 0.68
    for (let j = 0; j < 3; j++) uv.push(0, 0)
    idx.push(
      vertex(x, y - s * d, z + h * d, f),
      vertex(x, y + s * d, z - h * d, f),
      vertex(
        x - l,
        y + l * (h * loft - 0.19 + s * drift),
        z + l * (s * loft - h * drift),
        f * (streak ? 0.6 : 1.18),
      ),
    )
  }
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new Float32BufferAttribute(tint, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Light the guard hairs as a continuous coat, avoiding black edge-on triangles.
  const n = g.attributes.normal
  for (let j = 0; j < roots.length; j++) {
    const i = (steps + 1) * count + j * 3
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, n.getX(roots[j]), n.getY(roots[j]), n.getZ(roots[j]))
  }
  g.addGroup(0, skinCount, 0)
  g.addGroup(skinCount, idx.length - skinCount, 1)
  parent.add(new Mesh(g, [fur, guard]))
}
// One merged mesh per moving bone, with vertex colours for fur markings.
class Shapes {
  uv: number[] = []
  coords: number[] = []
  colors: number[] = []
  normals: number[] = []
  ell(color: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, lean = 0) {
    const g = new SphereGeometry(1, 16, 11).scale(w, h, d).rotateZ(roll).rotateX(lean).translate(x, y, z)
    const c = new Color(color)
    for (let j = 0; j < g.index!.count; j++) {
      const i = g.index!.getX(j),
        p = g.attributes.position
      this.coords.push(p.getX(i), p.getY(i), p.getZ(i))
      const n = g.attributes.normal
      const covered = Math.max(w, h, d) > 0.044
      const u = h > w ? p.getY(i) : p.getX(i)
      const v = h > w ? p.getX(i) : p.getY(i)
      if (covered) this.uv.push(5 * u, 6 * (v + 0.47 * p.getZ(i) - u * 0.16))
      else this.uv.push(0, 0)
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i))
      this.colors.push(c.r, c.g, c.b)
    }
  }
  // Each ring describes a height, an offset, two radii and a tint.
  taper(rows: number[][]) {
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 14; j++) {
        for (const [k, l] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          const [y, x, z, w, d, hex] = rows[i + k]
          const a = ((j + l) * tau) / 14
          const c = new Color(hex)
          this.uv.push(y * 4, Math.acos(Math.cos(a)) * 0.147 - y * 0.34)
          this.coords.push(x + w * Math.cos(a), y, z + d * Math.sin(a))
          this.colors.push(c.r, c.g, c.b)
          this.normals.push(Math.cos(a), 0.07, Math.sin(a))
        }
      }
  }
  // Soft fringe along the inside lip of each ear.
  earFringe(sign: number, hare = false) {
    const r = sequence(421 + sign)
    for (let i = 0; i < 230; i++) {
      const t = r()
      const edge = i % 2 ? 1 : -1
      const x = hare ? 0.013 - 0.011 * t : 0.028 - 0.035 * t
      const y = hare ? 0.02 + t * 0.091 : 0.003 + t * 0.067
      const z =
        (hare ? 0 : sign * t * 0.031) + edge * (hare ? 0.013 : 0.033 - 0.016 * t) * (0.78 + 0.24 * r())
      const shade = new Color(hare ? 0xeee4db : t > 0.7 ? 0x905141 : 0xe3b496).multiplyScalar(0.6 + 0.6 * r())
      const rise = 0.003 + 0.014 * r()
      this.coords.push(x, y, z - 0.0014, x, y, z + 0.0014, x + 0.004, y + rise, z - edge * rise * 0.57)
      for (let j = 0; j < 3; j++) {
        this.colors.push(shade.r, shade.g, shade.b)
        this.normals.push(0.89, 0.4, -0.21 * edge)
        this.uv.push(0, 0)
      }
    }
  }
  // Slightly arched, tapered whiskers share the moving muzzle mesh.
  whiskers(sign: number, x: number, y: number, z: number, length: number) {
    for (let j = 0; j < 7; j++) {
      const direction = (j - 3) / 7
      const shade = new Color(j % 3 ? 0xe6dac3 : 0x503c31)
      for (let k = 0; k < 6; k++)
        for (const [t, edge] of [
          [0, -1],
          [1, -1],
          [1, 1],
          [0, -1],
          [1, 1],
          [0, 1],
        ]) {
          const u = (k + t) / 6
          const span = length * u * (1.04 - 0.24 * Math.abs(direction))
          this.coords.push(
            x + j * 0.002 + span * direction,
            y + j * 0.0013 + span * (direction * 0.64 + 0.16 - u * 0.25) + edge * 0.00104 * (1 - u),
            sign * (z + span),
          )
          this.normals.push(0.47, 0.84, 0.27 * sign)
          this.colors.push(shade.r, shade.g, shade.b)
          this.uv.push(0, 0)
        }
    }
  }
  finish(parent: Node3D) {
    const g = new Geometry()
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('position', new Float32BufferAttribute(this.coords, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    const mesh = new Mesh(g, coat)
    parent.add(mesh)
    return mesh
  }
}

function animalShadow(n: Node3D) {
  n.layers.set(1)
  if (n instanceof Mesh) n.dynamicShadow = n.receiveShadow = true
}

function fox(scene: Scene, shadow: Vector4) {
  const root = joint(scene),
    body = joint(root, 0, 0.326)
  pelt(
    body,
    [
      [-0.356, 0.01, 0.014, 0.014],
      [-0.301, 0.006, 0.107, 0.081],
      [-0.218, 0.008, 0.14, 0.104],
      [-0.055, 0.006, 0.12, 0.101],
      [0.115, 0, 0.137, 0.118],
      [0.222, 0.016, 0.15, 0.1],
      [0.297, 0.024, 0.106, 0.084],
      [0.323, 0.056, 0.013, 0.012],
    ],
    (u, h) =>
      h < -0.61 || (u > 0.76 && h < 0.27)
        ? cream
        : h > 0.78 && u < 0.76
          ? 0x934325
          : h < -0.26
            ? 0xd78449
            : rust,
  )
  const brush = joint(body, -0.27, 0.042)
  pelt(
    brush,
    [
      [-0.629, -0.174, 0.001, 0.001],
      [-0.537, -0.203, 0.061, 0.055],
      [-0.389, -0.184, 0.093, 0.078],
      [-0.243, -0.122, 0.095, 0.072],
      [-0.106, -0.051, 0.071, 0.062],
      [0, 0, 0.048, 0.042],
    ],
    (u, h) =>
      u < 0.284 + 0.046 * h ? cream : u < 0.39 ? umber : h > 0.51 ? 0x903f24 : h < -0.34 ? 0xb0592d : rust,
    0.03,
  )
  const neck = joint(body, 0.206, 0.025)
  pelt(
    neck,
    [
      [-0.072, 0.006, 0.064, 0.072],
      [0.001, 0.04, 0.129, 0.097],
      [0.069, 0.088, 0.131, 0.102],
      [0.122, 0.132, 0.101, 0.081],
      [0.182, 0.139, 0.076, 0.056],
    ],
    (_, h) => (h < -0.12 ? cream : rust),
    0.018,
  )
  const head = joint(neck, 0.145, 0.139)
  pelt(
    head,
    [
      [-0.108, 0.016, 0.016, 0.013],
      [-0.049, 0.026, 0.083, 0.077],
      [0.012, 0.018, 0.092, 0.092],
      [0.062, 0.003, 0.07, 0.07],
      [0.102, -0.017, 0.043, 0.05],
      [0.167, -0.035, 0.03, 0.028],
      [0.192, -0.035, 0.012, 0.012],
    ],
    (u, h) => {
      if (h < 0.09 - u * 0.19 && u > 0.25) return cream
      if (u > 0.39 && u < 0.57 && h > 0.33 && h < 0.69) return 0xe59b55
      return u > 0.48 && h < 0.3 ? 0x803718 : rust
    },
    0.011,
  )
  const face = new Shapes()
  face.ell(0x170e11, 0.186, -0.028, 0, 0.022, 0.015, 0.023)
  face.ell(cream, 0.135, -0.063, 0, 0.053, 0.013, 0.026, -0.14)
  const ears: Group[] = []
  for (const sign of [-1, 1]) {
    const z = (n: number) => sign * n
    const ear = joint(head, -0.024, 0.081, z(0.052))
    ears.push(ear)
    const edge = new Shapes()
    edge.taper([
      [-0.028, 0, 0, 0.026, 0.042, umber],
      [0.008, 0, 0, 0.021, 0.044, boot],
      [0.048, -0.006, z(0.018), 0.014, 0.033, boot],
      [0.103, -0.017, z(0.036), 0.002, 0.003, boot],
    ])
    edge.taper([
      [-0.015, 0.018, 0, 0.014, 0.031, cream],
      [0.013, 0.017, 0, 0.01, 0.035, 0xb87c62],
      [0.042, 0.007, z(0.017), 0.008, 0.023, 0xa2573e],
      [0.085, -0.008, z(0.031), 0.001, 0.001, umber],
    ])
    edge.earFringe(sign)
    edge.finish(ear)
    face.ell(0x773012, 0.047, 0.017, z(0.075), 0.037, 0.012, 0.009, -0.42)
    face.ell(boot, 0.064, 0.017, z(0.068), 0.022, 0.013, 0.011, -0.25)
    face.ell(0xd7862d, 0.069, 0.017, z(0.074), 0.009, 0.009, 0.007)
    face.ell(0x190d0d, 0.072, 0.018, z(0.077), 0.004, 0.008, 0.005)
    face.ell(0xffffff, 0.075, 0.023, z(0.08), 0.0025, 0.0025, 0.0025)
    face.whiskers(sign, 0.127, -0.044, 0.029, 0.068)
    face.ell(0x4b2b22, 0.141, -0.054, z(0.027), 0.038, 0.0024, 0.006, -0.11)
  }
  face.finish(head)

  const legs: { upper: Group; lower: Group; sign: number; front: boolean }[] = []
  for (const sign of [-1, 1])
    for (const front of [false, true]) {
      const upper = joint(body, front ? 0.187 : -0.219, 0.012, sign * 0.067)
      const lower = joint(upper, front ? -0.035 : 0.048, -0.156)
      const thigh = new Shapes(),
        shin = new Shapes()
      const knee = front ? -0.035 : 0.048
      thigh.taper([
        [-0.178, knee, 0, 0.022, 0.019, umber],
        [-0.129, knee, 0, 0.035, 0.028, 0x9c441e],
        [-0.079, knee * 0.72, 0, front ? 0.048 : 0.067, 0.048, rust],
        [-0.012, 0, 0, front ? 0.063 : 0.083, 0.053, rust],
        [0.06, -0.008, -sign * 0.021, 0.044, 0.038, 0xb34718],
        [0.098, -0.008, -sign * 0.048, 0.004, 0.004, umber],
      ])
      const dx = front ? 0.018 : -0.055
      shin.taper([
        [-0.164, dx + 0.006, 0, 0.02, 0.017, boot],
        [-0.14, dx, 0, 0.021, 0.016, boot],
        [-0.108, dx - 0.004, 0, 0.015, 0.015, boot],
        [-0.068, front ? 0.005 : dx - 0.007, 0, 0.02, 0.018, 0x361e17],
        [-0.048, front ? 0.004 : dx + 0.004, 0, 0.02, 0.021, 0x4c2418],
        [-0.007, 0, 0, 0.026, 0.023, 0x773217],
        [0.033, 0.001, 0, 0.01, 0.01, 0x913a1e],
      ])
      shin.ell(boot, dx + 0.019, -0.16, 0, 0.037, 0.021, 0.025, -0.03)
      for (let j = -1; j <= 1; j++)
        shin.ell(0x261915, dx + 0.045 - 0.006 * Math.abs(j), -0.166, j * 0.014, 0.015, 0.012, 0.01)
      thigh.finish(upper)
      shin.finish(lower)
      legs.push({ upper, lower, sign, front })
    }
  // The fox stays on land behind the beach and is hidden from the water camera.
  root.traverse(animalShadow)
  const route = new CatmullRomCurve3(
    [
      [-1.72, 4.03],
      [-2.45, 3.46],
      [-1.49, 2.51],
      [-0.57, 2.34],
      [-0.01, 3.89],
      [1.46, 4.82],
      [3.51, 5.28],
      [5.87, 4.91],
      [7.98, 5.4],
      [7.04, 7.02],
      [4.66, 8.63],
      [2.7, 7.6],
      [0.94, 6.42],
      [-1.21, 6.05],
      [-2.33, 5.6],
      [-1.54, 4.89],
    ].map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  const length = route.getLength()
  const hunt = new Hunt()
  const ground = (x: number, z: number) => snow(x, z) - clamp((1.13 - trail(x, z)) * 0.94, 0, 1) * 0.065
  let walked = 0,
    speed = 0,
    rest = 6.5,
    next = 0.98,
    paw = 0,
    gaze = 0,
    alert = 0
  root.position.copy(route.getPointAt(0))
  return (t: number, dt: number, viewer: Vector3, weather?: Weather, mark?: MarkAnimal, viewerSpeed = 0) => {
    const rush = smoothstep(viewerSpeed, 1.25, 3.75)
    const storm = smoothstep(weather?.cover ?? 0, 0.54, 0.91)
    const day = weather?.light.blue ?? 0
    const dx = viewer.x - root.position.x,
      dz = viewer.z - root.position.z
    const distance = Math.hypot(dx, dz)
    const startled = distance < 2.5 + 2.33 * rush
    alert = Math.max(startled ? 2.84 : 0, alert - dt)
    rest = Math.max(0, rest - dt)
    if (alert > 0) rest = 0
    if (walked >= next) {
      next = walked + 4 + rand() * 6
      const lee = root.position.z > 6.7
      if (!alert) rest = 3 + rand() * 6 + (lee ? storm * 17 + day * 6 : 0)
    }
    const ahead = Math.hypot(dx - 0.82 * Math.cos(root.rotation.y), dz + 0.82 * Math.sin(root.rotation.y))
    const dive = hunt.advance(dt, rest, speed, distance, day, storm)
    const goal = dive
      ? 0
      : (alert > 0 ? 2.32 + 0.44 * rush : rest > 0 ? 0 : 0.75 + 0.25 * storm) * smoothstep(ahead, 0.48, 1)
    speed += (goal - speed) * (1 - Math.exp(-dt * (ahead < 1 ? 15 : 5)))
    walked += dt * speed + (dive?.move ?? 0)
    const u = (walked % length) / length
    const pos = route.getPointAt(u),
      dir = route.getTangentAt(u)
    const y = ground(pos.x, pos.z)
    root.position.set(pos.x, y, pos.z)
    root.rotation.y = Math.atan2(-dir.z, dir.x)
    if (dive) {
      // Airborne paws leave a gap. At contact both forefeet break the crust.
      paw = Math.round(walked / 0.377)
      if (dive.landed) {
        for (const side of [-0.064, 0.064])
          mark?.(
            pos.x + dir.x * 0.19 - dir.z * side,
            pos.z + dir.z * 0.19 + dir.x * side,
            Math.atan2(-dir.x, -dir.z),
            'fox',
          )
      }
    } else if (walked >= (paw + 0.5) * 0.377) {
      const side = (paw++ % 2 ? 1 : -1) * 0.05
      mark?.(pos.x - dir.z * side, pos.z + dir.x * side, Math.atan2(-dir.x, -dir.z), 'fox')
    }
    shadow.set(pos.x, pos.z, dir.x, dir.z)
    const slope =
      ground(pos.x + 0.24 * dir.x, pos.z + 0.24 * dir.z) - ground(pos.x - 0.24 * dir.x, pos.z - 0.24 * dir.z)
    root.rotation.z = clamp(Math.atan2(slope, 0.48), -0.26, 0.26)
    const stride = Math.min(1, speed * 1.31),
      phase = (walked * tau) / 0.754
    body.position.y = 0.326 + 0.005 * Math.sin(3.41 * t) + 0.017 * stride * Math.cos(phase * 2)
    brush.rotation.y = 0.22 * Math.sin(1.83 * t) + 0.13 * stride * Math.sin(phase)
    brush.rotation.z = -0.117 + 0.069 * Math.sin(0.94 * t) - 0.116 * stride
    const sniff =
      (1 - (dive?.weight ?? 0)) *
      (rest > 0 ? Math.min(1, rest * 2) * Math.max(0, Math.sin(t * 1.33 - 2.28)) ** 2 : 0)
    neck.rotation.z = -sniff * 1.146 + 0.069 * Math.sin(t * 2.1) + stride * 0.054 * Math.sin(phase * 2)
    head.rotation.z = sniff * 0.36 - 0.09 + 0.067 * Math.sin(t * 3.2)
    const bearing = Math.atan2(-(viewer.z - pos.z), viewer.x - pos.x) - root.rotation.y
    const focus =
      clamp(Math.atan2(Math.sin(bearing), Math.cos(bearing)), -1.05, 1.05) *
        (0.73 - 0.71 * stride - 0.59 * sniff) +
      0.168 * Math.sin(t * 1.72)
    gaze += (focus - gaze) * -Math.expm1(-dt * 7.7)
    head.rotation.y = gaze
    body.rotation.z = dive?.pitch ?? 0
    head.rotation.x = 0
    if (dive) {
      body.position.y += dive.lift
      brush.rotation.z -= 0.53 * dive.probe + 0.32 * dive.tuck
      head.rotation.y *= 1 - dive.weight
      head.rotation.x = dive.listen * 0.37 * Math.sin(3.7 * t)
      neck.rotation.z += 0.16 * dive.listen - 0.97 * dive.probe
      head.rotation.z += 0.33 * dive.probe
    }
    for (let i = 0; i < 2; i++)
      ears[i].rotation.y =
        0.27 * Math.sin(t * 0.86 + i * 2) + 0.89 * Math.max(0, Math.sin(t * 2.62 + i)) ** 22
    for (const { upper, lower, front, sign } of legs) {
      const f = phase + (front ? 0 : Math.PI + 0.42) + (sign < 0 ? Math.PI : 0)
      const flex = Math.max(0, Math.cos(f)) * stride * (front ? -0.58 : 0.55)
      upper.rotation.z =
        stride * Math.sin(f) * 0.421 - flex * 0.52 + (1 - stride) * 0.167 * (front ? sign : -sign)
      lower.rotation.z = flex
      upper.position.y = 0.012 + Math.abs(flex) * 0.051
      if (dive) {
        const bend = (front ? -1 : 1) * (dive.tuck * 1.13 + dive.crouch * 0.79)
        upper.rotation.z -= 0.48 * bend + dive.pitch * (front ? 1.05 : 0.64)
        lower.rotation.z += bend
        upper.position.y += 0.046 * dive.crouch
      }
    }
  }
}

export function wildlife(scene: Scene, shadow: Vector4, hareShade: Vector3) {
  winterCoat()
  const hop = hare(scene, hareShade)
  const visit = bullfinch(scene)
  const wander = fox(scene, shadow)
  const flock: { bird: Group; wings: { wing: Group; tip: Group; sign: number }[] }[] = []
  const ink = new UnlitMaterial({ color: 0x10192c, side: DoubleSide })
  for (let i = 0; i < 6; i++) {
    const bird = joint(scene)
    const body = new Mesh(new SphereGeometry(1, 9, 6).scale(0.267, 0.071, 0.083), ink)
    bird.add(body)
    const tail = new Mesh(
      new ConeGeometry(0.125, 0.464, 6)
        .scale(1, 1, 0.17)
        .rotateX(Math.PI / 2)
        .rotateY(Math.PI / 2),
      ink,
    )
    tail.position.x = -0.196
    bird.add(tail)
    const wings = [-1, 1].map((sign) => {
      const wing = joint(bird)
      const arm = new Mesh(new SphereGeometry(1, 9, 6).scale(0.172, 0.036, 0.28), ink)
      arm.position.set(0.014, 0, sign * 0.244)
      wing.add(arm)
      const tip = joint(wing, 0.018, 0, 0.44 * sign)
      const feathers = new Shapes()
      for (let j = 0; j < 6; j++)
        feathers.ell(
          0x10192c,
          0.089 - j * 0.049,
          0,
          sign * (0.099 - 0.011 * j),
          0.041,
          0.018,
          0.199 - j * 0.016,
        )
      const fan: Mesh = feathers.finish(tip)
      fan.material = ink
      return { wing, tip, sign }
    })
    flock.push({ bird, wings })
  }
  let retreat = 0
  return (t: number, dt: number, viewer: Vector3, weather?: Weather, mark?: MarkAnimal, viewerSpeed = 0) => {
    wander(t, dt, viewer, weather, mark, viewerSpeed)
    hop(t, dt, viewer, shadow, weather, mark, viewerSpeed)
    const roost = Math.max(smoothstep(weather?.cover ?? 0, 0.55, 0.96), weather?.light.midnight ?? 0)
    visit(t, dt, viewer, roost, viewerSpeed)
    retreat += (roost - retreat) * (1 - Math.exp(-0.051 * dt))
    flock.forEach(({ bird, wings }, i) => {
      const a = t * 0.145 - 0.19 - i * 0.042
      const r = 29 + Math.sin(i * 3.69) * 2.8 + 5.3 * Math.sin(0.076 * t - i * 0.156)
      const drift = (weather?.travel ?? t) * 0.24
      const glide = 0.78 * Math.sin(drift + i * 0.61)
      bird.position.set(
        -5 + r * Math.sin(a),
        8.6 + Math.cos(1.21 * i + t * 0.61) * 1.13 + glide,
        -13 - r * Math.cos(a) - retreat * 108,
      )
      bird.rotation.y = -a + 0.088 * Math.cos(0.076 * t - i * 0.156)
      bird.rotation.x = 0.117 + 0.11 * glide
      bird.rotation.z = 0.087 * Math.sin(t * 0.65 + i)
      const cycle = t * (13.4 + 0.24 * i) + i * 2.67
      const flap = clamp(1.76 * Math.sin(t * 1.19 + i * 0.64), 0, 1)
      for (const { wing, tip, sign } of wings) {
        wing.rotation.x = -sign * (0.19 + flap * 0.617 * Math.sin(cycle))
        tip.rotation.x = sign * (0.23 + 0.48 * flap * Math.cos(cycle))
      }
    })
  }
}

function hare(scene: Scene, shadow: Vector3) {
  const root = joint(scene),
    torso = joint(root, 0, 0.139)
  const ivory = 0xf8f7f1,
    fawn = 0xd1cbbe,
    grey = 0xa99e92
  pelt(
    torso,
    [
      [-0.236, -0.004, 0.009, 0.01],
      [-0.194, 0.017, 0.108, 0.095],
      [-0.105, 0.046, 0.136, 0.122],
      [-0.02, 0.029, 0.13, 0.103],
      [0.096, 0.019, 0.097, 0.077],
      [0.149, 0.058, 0.083, 0.069],
      [0.177, 0.079, 0.021, 0.018],
    ],
    (u, h) => (h > 0.71 && u < 0.78 ? 0xd1c9bc : h > 0.51 ? 0xe3ddd6 : ivory),
    0.012,
  )
  const head = joint(torso, 0.117, 0.112)
  pelt(
    head,
    [
      [-0.087, 0.015, 0.017, 0.021],
      [-0.042, 0.016, 0.078, 0.067],
      [0.01, 0.023, 0.089, 0.074],
      [0.068, 0.005, 0.062, 0.057],
      [0.113, -0.013, 0.029, 0.029],
      [0.124, -0.017, 0.009, 0.012],
    ],
    (u, h) => ((u > 0.82 && h > 0) || (h > 0.79 && u < 0.74) ? fawn : ivory),
    0.008,
  )
  const mask = new Shapes()
  mask.ell(0x764f46, 0.121, -0.008, 0, 0.009, 0.007, 0.012)
  const tail = new Shapes()
  tail.ell(ivory, -0.234, 0.023, 0, 0.052, 0.046, 0.046, 0.36)
  tail.finish(torso)
  const limbs: { sign: number; ear: Group; front: Group; back: Group }[] = []
  for (const sign of [-1, 1]) {
    mask.ell(0xb6a998, 0.042, 0.029, 0.061 * sign, 0.021, 0.018, 0.009)
    mask.ell(0x261814, 0.046, 0.029, 0.069 * sign, 0.015, 0.014, 0.01)
    mask.ell(0x08090d, 0.049, 0.031, 0.074 * sign, 0.01, 0.011, 0.007)
    mask.ell(0xf5fffe, 0.055, 0.035, 0.079 * sign, 0.003, 0.003, 0.003)
    mask.ell(ivory, 0.098, -0.024, 0.016 * sign, 0.025, 0.019, 0.019)
    mask.whiskers(sign, 0.093, -0.027, 0.027, 0.071)
    const ear = joint(head, -0.023, 0.089, sign * 0.028)
    const pinna = new Shapes()
    pinna.taper([
      [0, 0, 0, 0.011, 0.011, fawn],
      [0.036, -0.006, 0, 0.018, 0.023, ivory],
      [0.107, -0.013, 0, 0.016, 0.026, ivory],
      [0.127, -0.016, 0, 0.014, 0.021, grey],
      [0.138, -0.018, 0, 0.01, 0.017, 0x382f2f],
      [0.157, -0.023, 0, 0.001, 0.002, 0x1c1617],
    ])
    pinna.ell(0xc49084, 0.006, 0.068, 0, 0.006, 0.053, 0.015, 0.095)
    pinna.earFringe(sign, true)
    pinna.finish(ear)
    const front = joint(torso, 0.093, -0.016, sign * 0.047),
      back = joint(torso, -0.124, 0.013, sign * 0.063)
    const leg = new Shapes()
    leg.ell(fawn, 0, -0.061, 0, 0.024, 0.069, 0.023, 0.12)
    leg.ell(ivory, 0.026, -0.118, 0, 0.041, 0.019, 0.023)
    leg.finish(front)
    const haunch = new Shapes()
    haunch.ell(0xebe8df, -0.002, -0.033, 0, 0.085, 0.111, 0.063, -0.38)
    haunch.ell(fawn, 0.027, -0.135, 0, 0.091, 0.028, 0.038)
    haunch.finish(back)
    limbs.push({ sign, ear, front, back })
  }
  mask.finish(head)
  root.traverse(animalShadow)
  // Each hop has a push-off, ballistic flight and a planted landing.
  const path = new CatmullRomCurve3(
    [
      [-6.59, 0.511],
      [-6.94, 1.99],
      [-8.12, 2.52],
      [-9.94, 3.61],
      [-11.2, 2.36],
      [-10.53, -1.32],
      [-9.05, -2.11],
      [-7.09, -1.66],
    ].map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  const hops = Math.ceil(path.getLength() / 0.76)
  let phase = 0,
    index = 0,
    listen = 0,
    rest = 9.84
  const random = sequence(3547)
  root.position.copy(path.getPointAt(0))
  return (
    t: number,
    dt: number,
    viewer: Vector3,
    fox: Vector4,
    weather?: Weather,
    mark?: MarkAnimal,
    viewerSpeed = 0,
  ) => {
    const gust = smoothstep(weather?.wind ?? 0, 0.95, 2.3)
    const range = Math.hypot(viewer.x - root.position.x, viewer.z - root.position.z)
    const alert =
      range < 2.41 + smoothstep(viewerSpeed, 1.25, 3.8) * 2.6 ||
      Math.hypot(fox.x - root.position.x, fox.y - root.position.z) < 2.62
    if (alert) rest = 0
    if (rest > 0) rest -= dt
    else phase += dt * (alert ? 2.42 : 1.79)
    const landing = phase >= 1
    if (landing) {
      phase -= 1
      index = (index + 1) % hops
      if (!alert && index % 3 === 0) {
        phase = 0
        rest = 4 + 7.2 * random() + (root.position.z < 0 ? gust * 17 + (weather?.light.blue ?? 0) * 7 : 0)
      }
    }
    const leap = clamp((phase - 0.104) / 0.772, 0, 1)
    const arc = 4 * leap * (1 - leap)
    const attention = rest > 0 ? 1 - smoothstep(range, 2.46, 6.35) : 0
    listen += (attention - listen) * -Math.expm1(-dt * 6)
    const d = (index + leap) / hops
    const q = path.getPointAt(d),
      dir = path.getTangentAt(d)
    const y = snow(q.x, q.z) - clamp((1.13 - trail(q.x, q.z)) * 0.94, 0, 1) * 0.064
    root.position.set(q.x, y + 0.205 * arc, q.z)
    root.rotation.y = Math.atan2(-dir.z, dir.x)
    if (landing) mark?.(q.x, q.z, Math.atan2(-dir.x, -dir.z), 'hare')
    shadow.set(q.x, q.z, arc)
    torso.position.y =
      0.14 +
      0.003 * Math.sin(t * 4.16) -
      0.027 * Math.max(0, Math.sin(phase * tau + 1.2)) * Math.min(1, phase * 8)
    torso.rotation.z = 0.31 * Math.sin(leap * tau) + 0.18 * listen
    const bearing = Math.atan2(q.z - viewer.z, viewer.x - q.x) - root.rotation.y
    const look = clamp(Math.atan2(Math.sin(bearing), Math.cos(bearing)), -0.95, 0.95)
    head.rotation.y = Math.sin(t * 1.72) * 0.41 * (1 - arc) * (1 - listen) + look * listen
    head.rotation.z =
      rest > 0 ? -0.18 + 0.2 * listen - 0.81 * (1 - listen) * Math.max(0, Math.sin(t * 1.86)) ** 4 : -0.09
    for (const { ear, front, back, sign } of limbs) {
      ear.rotation.z =
        0.14 + 0.115 * sign + 0.117 * Math.sin(t * 2.38 + sign) + arc * 1.05 + gust * 0.54 * (1 - arc)
      ear.rotation.x = sign * (0.17 + 0.24 * Math.max(0, Math.sin(t * 3.42 + sign)) ** 7)
      front.rotation.z = arc * (0.46 - 0.71 * Math.sin(tau * leap))
      back.rotation.z = -arc * (0.74 + 0.32 * Math.sin(tau * leap))
    }
  }
}

// A bullfinch visits the porch rail and the top of the wood store. Take-off
// reacts to proximity, then eases into a short glide before landing.
function bullfinch(scene: Scene) {
  const bird = joint(scene),
    body = joint(bird, 0, 0.064)
  const coat = new Shapes()
  coat.ell(0x69707b, -0.013, 0.004, 0, 0.079, 0.048, 0.044, -0.03)
  coat.ell(0xd44628, 0.023, -0.005, 0, 0.062, 0.044, 0.045, 0.18)
  coat.ell(0xede5d3, -0.063, -0.017, 0, 0.041, 0.029, 0.031)
  coat.ell(0x191c20, -0.106, 0.001, 0, 0.067, 0.009, 0.029, 0.06)
  coat.finish(body)
  const head = joint(body, 0.056, 0.033)
  const cap = new Shapes()
  cap.ell(0x14171c, 0.002, 0.009, 0, 0.042, 0.036, 0.039, 0.07)
  cap.ell(0xd9562f, 0.006, -0.009, 0, 0.036, 0.025, 0.038)
  cap.ell(0x14171c, 0.043, 0.007, 0, 0.024, 0.013, 0.015, -0.18)
  cap.ell(0x1f2123, 0.047, -0.002, 0, 0.014, 0.007, 0.013, 0.27)
  const wings: Group[] = []
  for (const sign of [-1, 1]) {
    cap.ell(0x0b0c11, 0.021, 0.011, 0.033 * sign, 0.006, 0.006, 0.005)
    cap.ell(0xf5eee2, 0.024, 0.013, 0.037 * sign, 0.0016, 0.0016, 0.0015)
    const wing = joint(body, 0.017, 0.016, 0.038 * sign)
    const plumes = new Shapes()
    plumes.ell(0x292c33, -0.054, -0.002, 0, 0.081, 0.026, 0.009, 0.132)
    for (let j = 0; j < 6; j++) {
      plumes.ell(0x14181d, -0.087 + j * 0.006, 0.011 - j * 0.005, 0.004 * sign, 0.055, 0.005, 0.005, 0.122)
    }
    plumes.ell(0xd4cdb9, -0.051, 0.002, 0.009 * sign, 0.007, 0.024, 0.004, -0.58)
    plumes.finish(wing)
    wings.push(wing)
  }
  cap.finish(head)
  const feet = new Shapes()
  for (const s of [-1, 1]) {
    feet.ell(0x422d23, 0, 0.016, s * 0.017, 0.003, 0.021, 0.003, 0.25)
    feet.ell(0x361d18, 0.008, 0.002, s * 0.017, 0.019, 0.003, 0.005)
  }
  feet.finish(bird)
  bird.traverse(animalShadow)
  const start = new Vector3(1.918, 1.578, 3.929),
    end = new Vector3(7.821, 2.164, 2.81)
  const path = new CatmullRomCurve3([
    start,
    new Vector3(2.8, 2.132, 4.83),
    new Vector3(5.043, 2.92, 5.014),
    new Vector3(7.392, 2.63, 3.85),
    end,
  ])
  let progress = 0,
    dir = 1,
    sleep = 0,
    wait = 14.3
  bird.position.copy(start)
  return (t: number, dt: number, viewer: Vector3, roost: number, viewerSpeed: number) => {
    const near = bird.position.distanceTo(viewer) < 1.59 + smoothstep(viewerSpeed, 1.25, 4) * 1.18
    // The wood store offers a sheltered perch. A running visitor wakes
    // the bird even in the middle of the night.
    const safe = progress === 1 && !near
    sleep += ((safe ? roost : 0) - sleep) * -Math.expm1(-dt * (near ? 11 : 1.8))
    if (wait > 0) {
      if (!safe || roost < 0.65) wait -= dt
      if (near || (progress === 0 && roost > 0.7)) wait = 0
    } else {
      progress += dir * dt * 0.534
      if (progress <= 0 || progress >= 1) {
        progress = clamp(progress, 0, 1)
        dir *= -1
        wait = 16 + 5 * Math.sin(t)
      }
    }
    const u = progress * progress * (3 - 2 * progress)
    const fly = Math.min(1, Math.min(progress, 1 - progress) * 10)
    const facing = path.getTangentAt(u)
    bird.position.copy(path.getPointAt(u))
    const target = Math.atan2(-facing.z * dir, facing.x * dir) + (1 - fly) * 0.47
    const turn = target - bird.rotation.y
    bird.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * -Math.expm1(-dt * 10)
    body.rotation.z = 0.14 + 0.21 * Math.sin(t * 4) * Math.pow(Math.max(0, Math.sin(t * 2)), 3)
    head.rotation.y = 0.72 * Math.sin(2.66 * t) + 0.37 * Math.cos(6.51 * t)
    head.rotation.z = 0.29 * Math.sin(2.46 * t)
    body.scale.set(1, 1 + 0.14 * sleep, 1 + 0.24 * sleep)
    head.rotation.y = head.rotation.y * (1 - sleep) + 2.42 * sleep
    head.rotation.z -= 0.24 * sleep
    body.rotation.z *= 1 - 0.94 * sleep
    for (const [i, w] of wings.entries()) {
      w.rotation.y = (i ? 1 : -1) * 1.38 * fly
      w.rotation.x = (i ? 1 : -1) * fly * Math.sin(t * 49) * 0.94
    }
  }
}
