import { glassLight } from './contactLight.ts'
import { glints } from './glints.ts'
import {
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Geometry,
  Group,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SurfaceMaterial,
  TorusGeometry,
  UnlitMaterial,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from '../engine/index.ts'
import { waterContact, type Fishing, type Species } from '../fishing.ts'
import { smooth, envelope } from '../gesture.ts'
import { seats, type Point } from '../grounds.ts'
import { hands } from './hands.ts'
import { Batch, half, painted, sequence, tau, type Palette } from './kit.ts'
import type { View } from './scene.ts'

function rod(parent: Group, p: Palette) {
  const b = new Batch()
  const lacquer = new SurfaceMaterial({ color: '#782e1b', roughness: 0.26 })
  const silk = new SurfaceMaterial({ color: '#fff2cf', roughness: 0.48 })
  // A turned birch grip and a brass reel seat. The hand closes around the origin.
  b.turn(p.ash, 0, 0, 0, [
    [0, -0.128],
    [0.02, -0.128],
    [0.023, -0.12],
    [0.021, -0.106],
    [0.018, -0.082],
    [0.021, 0.033],
    [0.02, 0.055],
    [0.017, 0.062],
    [0, 0.062],
  ])
  b.pole(p.graphite, 0, 0.103, 0, 0.016, 0.094, 0, 0, 0.016, 32)
  b.pole(p.ash, 0, 0.19, 0, 0.02, 0.082, 0, 0, 0.014, 32)
  for (const [y, r, length] of [
    [-0.128, 0.022, 0.007],
    [-0.066, 0.02, 0.003],
    [0.063, 0.021, 0.011],
    [0.14, 0.021, 0.02],
    [0.231, 0.015, 0.006],
  ]) {
    b.pole(p.brass, 0, y, 0, r, length, 0, 0, r, 36)
  }
  b.pole(lacquer, 0, 0.074, 0, 0.017, 0.006, 0, 0, 0.017, 32)
  for (let i = 0; i < 8; i++)
    b.add(new TorusGeometry(0.0166, 0.001, 6, 32), p.nickel, 0, 0.102 + i * 0.003, 0, half)
  const y = 0.096,
    z = -0.086
  b.stick(p.brass, [0, y, 0], [0, y, z], 0.011, 0.014, 12)
  b.pole(p.graphite, -0.021, y, z, 0.058, 0.038, 0, half, 0.058, 40)
  b.pole(silk, -0.024, y, z, 0.052, 0.044, 0, half, 0.052, 44)
  for (const x of [0.002, -0.042]) b.add(new TorusGeometry(0.059, 0.003, 8, 48), p.brass, x, y, z, 0, half)
  const base = b.finish(parent, false)
  b.pole(p.graphite, 0, 0, 0, 0.059, 0.006, 0, half, 0.059, 48)
  b.pole(p.brass, -0.007, 0, 0, 0.022, 0.01, 0, half, 0.022, 32)
  b.pole(p.nickel, -0.015, 0, 0, 0.008, 0.008, 0, half, 0.008, 8)
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14
    const dy = Math.cos(a) * 0.041,
      dz = Math.sin(a) * 0.041
    b.pole(p.black, -0.003, dy, dz, 0.006, 0.001, 0, half, 0.006, 14)
    b.add(new TorusGeometry(0.0062, 0.0007, 6, 16), p.nickel, -0.003, dy, dz, 0, half)
  }
  b.stick(p.brass, [-0.011, -0.024, 0], [-0.011, 0.048, 0], 0.005)
  b.stick(p.nickel, [-0.011, 0.045, 0], [-0.087, 0.045, 0], 0.004)
  b.oval(p.dark, -0.063, 0.045, 0, 0.029, 0.011, 0.011, 20)
  const reel = b.finish(base, false)
  reel.position.set(-0.046, y, z)

  // The rings, wraps and section of line on either side of each joint travel
  // with the blank. The more flexible last sections take most of the load.
  const sections: Group[] = []
  let prev = base
  let last: Point = [-0.024, -0.102, -0.045]
  const lengths = [0.44, 0.36, 0.29, 0.24, 0.21, 0.17]
  for (const [i, len] of lengths.entries()) {
    const r = 0.009 - i * 0.001
    const ring = 0.017 - i * 0.002
    const center: Point = [0, len, -ring * 1.8]
    b.pole(lacquer, 0, len / 2, 0, r, len, 0, 0, r - 0.001, 20)
    b.pole(p.graphite, 0, len - 0.014, 0, r + 0.001, 0.03)
    for (const dy of [-0.03, -0.024, 0]) b.pole(p.brass, 0, len + dy, 0, r + 0.0015, 0.003)
    b.add(new TorusGeometry(ring, 0.0019, 7, 24), p.nickel, ...center, half)
    for (const sign of [-1, 1]) b.stick(p.brass, [0, len - 0.025, 0], [ring * sign, len, center[2]], 0.0016)
    b.stick(silk, last, center, 0.0008)
    prev = b.finish(prev, false)
    prev.position.y = lengths[i - 1] ?? 0.232
    sections.push(prev)
    last = [0, 0, center[2]]
  }
  const eye = new Vector3(0, lengths.at(-1)!, last[2])
  return {
    base,
    reel,
    bend(load: number, tip: Vector3) {
      for (const [i, part] of sections.entries()) part.rotation.x = (-load * (i + 1)) / 21
      prev.localToWorld(tip.copy(eye))
    },
  }
}

function tackle(water: Group, p: Palette) {
  const b = new Batch()
  const red = new SurfaceMaterial({ color: '#ff401c', emissive: '#de3608', roughness: 0.28 })
  b.oval(p.enamel, 0, 0.021, 0, 0.034, 0.066, 0.034, 22)
  b.pole(red, 0, 0.113, 0, 0.009, 0.112)
  for (const y of [0.101, 0.134]) b.pole(p.white, 0, y, 0, 0.01, 0.012)
  b.oval(red, 0, 0.168, 0, 0.018, 0.021, 0.018)
  b.pole(red, 0, 0.047, 0, 0.034, 0.032, 0, 0, 0.027, 22)
  b.pole(p.iron, 0, -0.051, 0, 0.005, 0.055)
  const bob = b.finish(water, false)
  const ribbon = new PlaneGeometry(1, 1, 1, 24)
  const line = new Mesh(
    ribbon,
    new UnlitMaterial({
      color: '#cceffe',
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
      side: DoubleSide,
    }),
  )
  line.frustumCulled = false
  line.layers.set(1)
  water.add(line)
  const end = new Vector3(),
    pos = new Vector3(),
    width = new Vector3()
  const v = ribbon.attributes.position
  return {
    bob,
    connect(tip: Vector3, eye: Vector3, sag: number) {
      bob.localToWorld(end.set(0, 0.02, 0))
      // Keep the thin, translucent monofilament broadside to the eye.
      width.copy(tip).sub(eye).cross(pos.copy(end).sub(eye)).normalize()
      for (let i = 0; i <= 24; i++) {
        const f = i / 24
        pos.copy(tip).lerp(end, f)
        pos.y -= 4 * f * (1 - f) * sag
        const r = Math.max(0.0008, pos.distanceTo(eye) * 0.0011)
        for (const sign of [-1, 1])
          v.setXYZ(
            2 * i + (sign + 1) / 2,
            pos.x + sign * r * width.x,
            pos.y + sign * r * width.y,
            pos.z + sign * r * width.z,
          )
      }
      v.needsUpdate = true
    },
  }
}

function wake(water: Group) {
  const age = { value: 0 },
    strength = { value: 0 }
  const ring = new Mesh(
    new PlaneGeometry(2.4, 2.4),
    new ShaderMaterial({
      transparent: true,
      reactive: 1,
      depthWrite: false,
      uniforms: { age, strength },
      vertexShader: `out vec2 at;
      void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `in vec2 at;uniform float age,strength;
      void main(){
        float d=length(at),a=atan(at.x,at.y);
        d+=.002*sin(3.*a+age*3.);
        float wave=0.;
        for(int i=0;i<3;i++){
          float t=mod(age+float(i)*.65,1.95);
          float edge=abs(d-.044-t*.49);
          wave+=smoothstep(0.,.1,t)*(1.-smoothstep(.16,1.88,t))
            *(1.-smoothstep(.003,.014+fwidth(d),edge));
        }
        // A ripple shows where its slope mirrors the bright sky.
        float sun=.3+.45*smoothstep(-.4,1.,sin(a*2.+.7))+.12*sin(a*5.+age);
        pixel=vec4(.42,.55,.68,wave*sun*strength);
        /*display*/
      }`,
    }),
  )
  ring.rotation.x = -half
  ring.layers.set(1)
  water.add(ring)
  return (at: Vector3, t: number, force: number) => {
    ring.position.set(at.x, 0.007, at.z)
    age.value = t
    strength.value = force
    ring.visible = force > 0
  }
}

const livery = {
  perch: {
    back: '#324c46',
    flank: '#759251',
    line: '#bec078',
    belly: '#e8dba6',
    cheek: '#99905b',
    fins: '#e85e27',
    dorsal: '#6b815b',
    eye: '#f1b83f',
    frequency: 7.1,
  },
  trout: {
    back: '#37312f',
    flank: '#997047',
    line: '#c79d65',
    belly: '#f3dc9e',
    cheek: '#b79469',
    fins: '#bd8359',
    dorsal: '#83654d',
    eye: '#d4b887',
    frequency: 9.6,
  },
  whitefish: {
    back: '#21384c',
    flank: '#568294',
    line: '#c5d9da',
    belly: '#dfedeb',
    cheek: '#95a9b6',
    fins: '#89929e',
    dorsal: '#546973',
    eye: '#bed6e3',
    frequency: 6.1,
  },
}

function skin(kind: Species) {
  const rnd = sequence(553)
  const tone = livery[kind]
  const map = painted(1024, 512, (c) => {
    const flank = c.createLinearGradient(0, 33, 0, 436)
    flank.addColorStop(0, tone.back)
    flank.addColorStop(0.24, tone.flank)
    flank.addColorStop(0.51, tone.line)
    flank.addColorStop(0.79, tone.belly)
    flank.addColorStop(1, '#f4f1dd')
    c.fillStyle = flank
    c.fillRect(0, 0, 1024, 512)
    if (kind === 'perch')
      for (let i = 0; i < 6; i++) {
        const x = 290 + 141 * i - i * i * 2 + 19 * rnd()
        const dye = c.createLinearGradient(0, 90, 0, 327 + 46 * rnd())
        dye.addColorStop(0, '#112529ef')
        dye.addColorStop(0.65, '#183032b0')
        dye.addColorStop(1, '#20392600')
        c.save()
        c.filter = 'blur(11px)'
        c.fillStyle = dye
        c.beginPath()
        c.moveTo(x - 46, 0)
        c.bezierCurveTo(x - 48, 125, x + 18, 225, x + rnd() * 75 - 25, 285 + rnd() * 120)
        c.bezierCurveTo(x + 63, 262, x + 33, 183, x + 41, 0)
        c.fill()
        c.restore()
      }
    // A pale edge on the gill cover sits above a second, narrower fold.
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(213, 0)
    c.bezierCurveTo(327, 163, 320, 361, 186, 401)
    c.lineTo(0, 512)
    const cheek = c.createLinearGradient(101, 99, 136, 356)
    cheek.addColorStop(0, tone.back)
    cheek.addColorStop(0.36, tone.flank)
    cheek.addColorStop(0.57, tone.line)
    cheek.addColorStop(0.68, tone.cheek)
    cheek.addColorStop(0.84, tone.belly)
    cheek.addColorStop(1, '#fff5dc')
    c.fillStyle = cheek
    c.fill()
    c.strokeStyle = '#162423b0'
    c.lineWidth = 8
    c.stroke()
    c.beginPath()
    c.moveTo(215, 136)
    c.bezierCurveTo(202, 196, 279, 308, 160, 352)
    c.lineWidth = 12
    c.strokeStyle = '#56655388'
    c.stroke()
    c.lineWidth = 3
    c.strokeStyle = '#fffec27a'
    c.stroke()
    if (kind === 'trout') {
      // Irregular vermilion halos down the lateral line and dense dark
      // spots above it, tapering towards the caudal peduncle.
      for (let i = 0; i < 122; i++) {
        const x = 65 + rnd() * 927
        const crimson = i % 5 === 0 && x > 255
        const y = crimson ? 231 + rnd() * 83 : 95 + 147 * rnd()
        const r = (crimson ? 10 : 4) + rnd() * 7
        const spot = c.createRadialGradient(x, y, 0, x, y, r)
        spot.addColorStop(0, crimson ? '#b73215' : '#1a1917')
        spot.addColorStop(0.53, crimson ? '#ab482e' : '#301e16')
        spot.addColorStop(0.71, '#efe9c1d1')
        spot.addColorStop(1, '#fffff000')
        c.fillStyle = spot
        c.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
    }
    // Offset rows of scales catch the light along their trailing edges.
    for (let row = 0; row < 48; row++) {
      for (let i = 0; i < 79; i++) {
        const x = i * 13.5 + 6.75 * (row % 2) + rnd() * 2,
          y = (row - 23) * (11 - 5 * smooth(618, 1010, x)) + 241 - 18 * Math.sin(x / 263) + rnd() * 2
        c.globalAlpha = 0.15 + 0.85 * smooth(120, 320, x)
        c.beginPath()
        c.ellipse(x, y, 9, 7, -0.18, -1.25, 1.25)
        c.lineWidth = 2
        c.strokeStyle = rnd() < 0.5 ? '#1325234a' : '#bbeac85c'
        c.stroke()
        c.fillStyle = (kind === 'whitefish' ? 'rgba(208,247,255,' : 'rgba(255,248,210,') + 0.23 * rnd() + ')'
        c.fill()
      }
    }
    c.beginPath()
    c.globalAlpha = 1
    c.moveTo(246, 224)
    c.quadraticCurveTo(446, 130, 1024, 271)
    c.lineWidth = 3
    c.strokeStyle = '#ffeab87c'
    c.stroke()
    // Interrupted lateral line, mottling, eye socket and maxilla.
    for (let i = 0; i < 56; i++) {
      const t = i / 56
      c.fillStyle = '#384c3dba'
      c.fillRect(246 + 400 * t + 378 * t * t, 223 - 188 * t + 235 * t * t, 6, 3)
    }
    const shadow = c.createRadialGradient(153, 209, 22, 153, 209, 57)
    shadow.addColorStop(0, '#10211de0')
    shadow.addColorStop(1, '#34413600')
    c.fillStyle = shadow
    c.fillRect(82, 138, 155, 150)
    c.beginPath()
    c.moveTo(0, 237)
    c.bezierCurveTo(65, 243, 113, 288, 145, 303)
    c.quadraticCurveTo(115, 319, 69, 296)
    c.lineWidth = 6
    c.strokeStyle = '#73653e'
    c.stroke()
    c.fillStyle = '#ddc78e'
    c.fill()
    c.beginPath()
    c.moveTo(0, 251)
    c.bezierCurveTo(40, 249, 98, 290, 129, 300)
    c.quadraticCurveTo(87, 297, 0, 268)
    c.fillStyle = '#29241f'
    c.fill()
    for (let i = 0; i < 16500; i++) {
      c.fillStyle = rnd() > 0.6 ? '#fff9cf42' : '#00130e35'
      const x = rnd() * 1024,
        y = rnd() * 512
      c.fillRect(x, y, rnd() * 5, rnd() * 3)
    }
  })
  return new SurfaceMaterial({
    map,
    roughness: 0.21,
    metalness: kind === 'whitefish' ? 0.27 : 0.12,
    bumpMap: map,
    bumpScale: 0.00052,
  })
}

// Stations from nose to caudal peduncle in millimetres: axial position,
// back, belly and half width. The same contours support the two palms.
const contours = {
  perch: [
    [-154, 3, -5, 4],
    [-150, 6, -10, 9],
    [-141, 9, -17, 15],
    [-122, 22, -26, 21],
    [-104, 32, -36, 24],
    [-84, 42, -39, 26],
    [-61, 48, -42, 28],
    [-42, 49, -43, 28],
    [-18, 46, -41, 27],
    [4, 42, -38, 24],
    [28, 33, -32, 19],
    [54, 22, -22, 14],
    [75, 14, -15, 10],
    [92, 11, -11, 7],
    [104, 12, -12, 5],
    [111, 3, -3, 1],
  ],
  trout: [
    [-154, 4, -4, 3],
    [-148, 8, -8, 7],
    [-133, 15, -14, 13],
    [-115, 19, -19, 17],
    [-95, 24, -24, 19],
    [-74, 27, -28, 21],
    [-57, 30, -30, 22],
    [-36, 31, -31, 22],
    [-15, 31, -30, 21],
    [5, 30, -28, 19],
    [23, 27, -24, 17],
    [46, 21, -19, 14],
    [66, 15, -15, 10],
    [85, 12, -11, 7],
    [100, 12, -10, 6],
    [111, 3, -3, 1],
  ],
  whitefish: [
    [-154, 0, -7, 3],
    [-148, 8, -11, 7],
    [-136, 14, -16, 11],
    [-118, 21, -24, 16],
    [-99, 28, -28, 18],
    [-76, 35, -33, 21],
    [-51, 38, -36, 23],
    [-32, 39, -37, 23],
    [-17, 37, -36, 22],
    [5, 32, -33, 21],
    [29, 25, -26, 17],
    [46, 20, -20, 12],
    [66, 14, -14, 9],
    [85, 10, -10, 6],
    [102, 11, -10, 5],
    [111, 2, -2, 1],
  ],
}
function contourAt(kind: Species, x: number, axis: number) {
  const profile = contours[kind]
  for (let i = 1; i < profile.length; i++) {
    const right = profile[i],
      left = profile[i - 1]
    if (x <= right[0])
      return left[axis] + (right[axis] - left[axis]) * Math.max(0, (x - left[0]) / (right[0] - left[0]))
  }
  return profile.at(-1)![axis]
}

// Share the vertices along the dorsal seam, then cap the snout and tail.
// A closed surface avoids a slit in the wet highlight as the body twists.
export function fishBody(kind: Species) {
  const sections = contours[kind]
  const scale = kind === 'perch' ? 120 : kind === 'trout' ? 78 : 96
  const rings = 48,
    n = sections.length
  const positions: number[] = [],
    coords: number[] = [],
    index: number[] = []
  for (let i = 0; i < rings; i++) {
    const angle = (tau * i) / rings
    for (const [j, [x, top, bottom, width]] of sections.entries()) {
      const y = (top + bottom + (top - bottom) * Math.cos(angle)) / 2
      positions.push(x / 1000, y / 1000, (width * Math.sin(angle)) / 1000)
      coords.push((x + 154) / 265, 0.5 + y / scale)
      if (j < n - 1) {
        const a = i * n + j,
          b = ((i + 1) % rings) * n + j
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    if (i > 0 && i < rings - 1) {
      index.push(0, (i + 1) * n, i * n)
      index.push(n - 1, (i + 1) * n - 1, (i + 2) * n - 1)
    }
  }
  return new Geometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('uv', new Float32BufferAttribute(coords, 2))
    .setIndex(index)
    .computeVertexNormals()
}

function lakeFish(parent: Group, p: Palette, kind: Species) {
  const b = new Batch()
  const tone = livery[kind]
  b.add(fishBody(kind), skin(kind), 0, 0, 0)
  const iris = new SurfaceMaterial({ color: tone.eye, roughness: 0.19, metalness: 0.45 })
  const pupil = new SurfaceMaterial({ color: '#0e1617', roughness: 0.17 })
  const eyeY = kind === 'perch' ? 0.011 : 0.007
  const depth = 0.001 * contourAt(kind, -115, 3) * 0.91
  for (const s of [-1, 1]) {
    b.oval(pupil, -0.115, eyeY, depth * s, 0.0091, 0.0087, 0.004, 24)
    b.oval(iris, -0.115, eyeY, (depth + 0.0006) * s, 0.0083, 0.0079, 0.0045, 24)
    b.oval(pupil, -0.1156, eyeY, (depth + 0.0027) * s, 0.0051, 0.0047, 0.003, 18)
    b.oval(p.enamel, -0.117, eyeY + 0.002, (depth + 0.0052) * s, 0.001, 0.0005, 0.00035)
    b.oval(pupil, -0.14, 0.004, contourAt(kind, -140, 3) * 0.00092 * s, 0.0011, 0.0005, 0.00065)
  }
  const fins = new SurfaceMaterial({ color: tone.fins, side: DoubleSide, roughness: 0.42 })
  const fan = new SurfaceMaterial({ color: tone.dorsal, side: DoubleSide, roughness: 0.4 })
  const spines = new SurfaceMaterial({ color: '#c6c7a1', roughness: 0.4 })
  // Each ray stretches a membrane between its neighbours. The rear edge of
  // the dorsal fin dips between the tips of the spines.
  function fin(a: Point, end: Point, tips: Point[], dorsal = false) {
    const n = tips.length - 1
    const web = new PlaneGeometry(1, 1, n * 2)
    const start = new Vector3(...a),
      last = new Vector3(...end)
    for (let i = 0; i <= n * 2; i++) {
      const base = start.clone().lerp(last, i / (n * 2))
      const tip = new Vector3(...tips[Math.floor(i / 2)]).lerp(new Vector3(...tips[Math.ceil(i / 2)]), 0.5)
      if (i % 2) tip.lerp(base, dorsal ? 0.115 : 0.029)
      else b.stick(dorsal ? spines : iris, base.toArray(), tip.toArray(), 0.00053, 0.00015, 5)
      // One repeat per fin ray keeps the finer branching filaments radial.
      web.attributes.uv.setXY(i, i * 0.5, 1)
      web.attributes.uv.setXY(i + 2 * n + 1, i * 0.5, 0)
      web.attributes.position.setXYZ(i, ...tip.toArray())
      web.attributes.position.setXYZ(i + 2 * n + 1, ...base.toArray())
    }
    b.add(web.computeVertexNormals(), dorsal ? fan : fins, 0, 0, 0)
  }
  if (kind === 'perch') {
    fin(
      [-0.069, 0.044, 0],
      [0.019, 0.032, 0],
      [57, 67, 76, 80, 81, 79, 74, 68, 62, 56, 49, 42].map((h, i) => [i * 0.009 - 0.061, h / 1000, 0]),
      true,
    )
    fin(
      [0.018, 0.033, 0],
      [0.065, 0.015, 0],
      [45, 54, 52, 49, 44, 39, 32, 25].map((h, i) => [i * 0.006 + 0.035, h / 1000, 0]),
      true,
    )
  } else {
    const silvery = kind === 'whitefish'
    const h = silvery ? 0.006 : 0
    fin(
      [-0.022, 0.028 + h, 0],
      [0.025, 0.022 + h, 0],
      [38, 52, 60, 58, 53, 49, 46, 42, 39, 36, 34].map((a, i) => [i * 0.0056 - 0.013, a * 0.001 + h, 0]),
      true,
    )
    // Small fleshy adipose fin between the dorsal and the tail.
    b.oval(fan, 0.078, 0.014, 0, 0.008, 0.0075, 0.0021, 12)
    b.stick(fan, [0.069, 0.013, 0], [0.085, 0.022, 0], 0.0053, 0.0021, 12)
    if (!silvery)
      for (let i = 0; i < 13; i++) {
        const x = 0.005 + (i % 6) * 0.0044,
          y = 0.043 - Math.floor(i / 6) * 0.004
        b.oval(pupil, x, y, 0, 0.00145, 0.00087, 0.00057, 6)
      }
  }
  const tail = {
    perch: [140, 149, 151, 149, 143, 136, 131, 129, 132, 139, 146, 151, 151, 149, 140],
    trout: [137, 145, 149, 150, 149, 148, 146, 145, 146, 148, 149, 150, 149, 145, 137],
    whitefish: [147, 151, 148, 143, 134, 127, 122, 120, 122, 127, 134, 143, 148, 151, 147],
  }[kind]
  fin(
    [0.095, 0.01, 0],
    [0.095, -0.01, 0],
    tail.map((x, i) => [
      x / 1000,
      (7 - i) * (kind === 'trout' ? 0.0042 : kind === 'whitefish' ? 0.0055 : 0.005),
      0,
    ]),
  )
  const tailOffset = kind === 'perch' ? 0 : 0.026
  fin(
    [0.014 + tailOffset, 0.00092 * contourAt(kind, 14 + tailOffset * 1000, 2), 0],
    [0.049 + tailOffset, 0.00092 * contourAt(kind, 49 + tailOffset * 1000, 2), 0],
    [
      [0.032 + tailOffset, -0.05 + tailOffset * 0.5, 0],
      [0.048 + tailOffset, -0.052 + tailOffset * 0.5, 0],
      [0.059 + tailOffset, -0.045 + tailOffset * 0.5, 0],
      [0.071 + tailOffset, -0.032 + tailOffset * 0.5, 0],
    ],
  )
  for (const s of [-1, 1]) {
    const at = contourAt(kind, -78, 3) * 0.001
    fin(
      [-0.078, -0.007, s * at * 0.96],
      [-0.069, -0.022, s * at * 0.71],
      [4, 10, 16, 23, 28, 31].map((h, i) => [-0.024 - 0.001 * i * i, -h / 1000, s * (at + 0.008)]),
    )
    const pelvic = kind === 'perch' ? 0 : 0.049
    const below = contourAt(kind, -65 + pelvic * 1000, 2) * 0.00076
    fin(
      [-0.065 + pelvic, below, s * 0.014],
      [-0.042 + pelvic, below - 0.003, s * 0.01],
      [
        [-0.051 + pelvic, below - 0.026, s * 0.021],
        [-0.037 + pelvic, below - 0.031, s * 0.018],
        [-0.02 + pelvic, below - 0.026, s * 0.013],
      ],
    )
  }
  const fish = b.finish(parent, false)
  const beat = { value: 0 }
  fish.traverse((o) => {
    if (!(o instanceof Mesh)) return
    const membrane = o.material === fins || o.material === fan
    const dorsal = o.material === fan
    o.material = o.material.clone()
    const finish = membrane ? (dorsal ? 'dorsal' : 'fin') : o.material.bumpMap ? 'scales' : 'fish'
    o.material.lightingModel = glassLight
    o.material.customize = glints(finish, beat)
  })
  return { fish, beat }
}

export function fishingGear(scene: Scene, camera: PerspectiveCamera, p: Palette) {
  const rig = new Group(),
    water = new Group()
  camera.add(rig)
  scene.add(water)
  const { left, right } = hands(rig, p)
  const { base, reel, bend } = rod(rig, p)
  const tackleGroup = new Group()
  water.add(tackleGroup)
  const { bob, connect } = tackle(tackleGroup, p)
  const ripples = wake(water)
  // Additional fish reuse the first material variants. Build a new body
  // only if its species approaches the float, well before it surfaces.
  const school = new Map<Species, ReturnType<typeof lakeFish>>()
  let model = lakeFish(water, p, 'perch')
  school.set('perch', model)
  rig.traverse((o) => o.layers.set(1))
  water.visible = rig.visible = false
  const landing = new Vector3()
  const tip = new Vector3(),
    grip = new Vector3(),
    target = new Vector3()
  const drops = new Group()
  const bead = new Batch()
  for (let i = 0; i < 16; i++) {
    bead.oval(p.enamel, 0, 0, 0, 0.004, 0.012, 0.004, 6)
    bead.finish(drops, false)
  }
  water.add(drops)
  function splash(point: Vector3, seconds: number) {
    drops.visible = seconds >= 0 && seconds < 0.58
    if (!drops.visible) return
    drops.position.set(point.x, 0, point.z)
    for (const [i, drop] of drops.children.entries()) {
      const a = i * 2.4
      const radius = 0.026 + seconds * (0.65 + 0.23 * Math.cos(i * 6.8))
      const height = seconds * (2.1 + 0.64 * Math.sin(8 * i) - 4.905 * seconds)
      drop.position.set(Math.sin(a) * radius, height, Math.cos(a) * radius)
      drop.visible = height > 0
    }
  }

  const rodGrip = [0, 1].map(() => ({ point: new Vector3(), turn: new Quaternion() }))
  const reachFor = new Vector3(),
    cupped = new Quaternion()
  return (game: Fishing, time: number, view: View) => {
    water.visible = rig.visible = game.active && (view.mode === 'pier' || view.mode === 'jetty')
    if (!rig.visible) return
    const [x, , z] = seats[game.site]
    landing.set(x - 0.073, 0, z - 1.09)
    if (!school.has(game.kind)) school.set(game.kind, lakeFish(water, p, game.kind))
    model.fish.visible = false
    model = school.get(game.kind)!
    const { fish, beat } = model
    const { phase, progress: u, seconds } = game
    const retrieving = phase === 'reel' || phase === 'empty' || phase === 'lost'
    const carrying = phase === 'catch' || phase === 'release' || phase === 'keep'
    const cast = phase === 'cast' ? u : 1
    const take = retrieving ? u : 0
    // The rod keeps the load of the fight while the last metres come in.
    const hooked = phase === 'fight' || phase === 'reel' || phase === 'lost'
    const strain = hooked
      ? Math.min(1, game.tension) * (1 - smooth(0, phase === 'lost' ? 0.07 : 0.34, take))
      : 0
    const strike = phase === 'bite' ? envelope(u, 0.064, 0.89) : phase === 'fight' ? 0.45 + 0.55 * strain : 0
    const rhythm = livery[game.kind].frequency
    const pull =
      strike * (0.5 + 0.5 * Math.sin((rhythm + 4) * seconds + Math.sin(6 * seconds))) * (game.length / 33)
    const sway = 0.003 * Math.sin(time * 1.84)
    const lower = smooth(0.54, 0.83, take)
    const lift = phase === 'reel' ? smooth(0.56, 0.84, take) : Number(carrying)
    // The fish breaks the surface below the seat and swings up into the hands.
    const landed = phase === 'reel' ? smooth(0.5, 0.84, take) : Number(carrying)
    const distance = Math.min(0.21, 0.21 * camera.aspect)
    base.visible = tackleGroup.visible = !carrying
    drops.visible = false
    if (!carrying) {
      const ready = smooth(0, 0.26, cast)
      const windup = envelope(cast / 0.49, 0.59, 0.69)
      const flick = envelope((cast - 0.34) / 0.42, 0.38, 0.44)
      const haul = Math.max(envelope(take, 0.26, 0.58), 0.62 * strain)
      const angle =
        -1.13 +
        windup * 1.27 -
        flick * 0.32 +
        0.33 * haul -
        0.045 * pull -
        (1 - ready + lower) * 1.2 +
        sway * 2
      const yaw = 0.027 + 0.092 * flick - 0.14 * haul
      base.position.set(
        distance + windup * 0.042 - haul * 0.072,
        -0.125 - 0.36 * (1 - ready + lower) + 0.088 * windup + 0.044 * haul + sway,
        -0.432 + 0.078 * windup - flick * 0.048,
      )
      const roll = 0.37 - 0.31 * haul
      base.rotation.set(angle, yaw, roll, 'YXZ')
      const load =
        0.109 +
        0.43 * pull +
        0.24 * flick -
        0.22 * windup +
        haul * (phase === 'reel' ? 0.72 + 0.072 * Math.sin(time * 14) : 0.12) +
        strain * (0.62 + 0.05 * Math.sin(time * 17))
      bend(load, tip)
      reel.rotation.x = tau * (smooth(0.39, 0.97, cast) * 3 - smooth(0.05, 0.86, take) * 4 - 9 * (1 - game.line))
      right.hold(base.position.toArray(), [angle, yaw, roll])
      rodGrip[1].point.copy(base.position)
      rodGrip[1].turn.fromEuler(new Euler(angle, yaw, roll, 'YXZ'))
      const reach = smooth(0.74, 1, cast) * (1 - smooth(0.59, 0.793, take))
      reel.localToWorld(grip.set(-0.076, 0.045, 0))
      rig.worldToLocal(grip).lerp(target.set(-0.216, -0.44, -0.276), 1 - reach)
      // The hand comes over the crank from above and pinches the knob
      // between the thumb and the crooked index finger.
      grip.x -= 0.021
      left.hold(grip.toArray(), [0.45, 0.15, -0.8], 0.6 * (1 - reach), 0, 0, 1, 'knob', 0.95)
      rodGrip[0].point.copy(grip)
      rodGrip[0].turn.fromEuler(new Euler(0.45, 0.15, -0.8, 'YXZ'))

      // Flight starts at the moving tip. Once the float has landed it rides
      // the surface in lake coordinates, independent of the player's eyes.
      const flight = Math.max(0, (cast - 0.43) / 0.57)
      const brought = hooked ? 0.6 * (1 - game.line) : 0
      const draw = brought + (1 - brought) * smooth(0, 0.88, take)
      const veer = phase === 'fight' ? Math.sin(seconds * 1.15) * 1.05 * game.line : 0
      const floating = bob.position
      floating.set(
        x - 0.48 + veer + 0.084 * Math.sin(time * 0.73) + strike * 0.082 * Math.sin(seconds * 5),
        0.007 * Math.cos(time * 4.3) - 0.101 * pull - 0.028 * strike,
        z - 4.48 + 0.033 * Math.sin(time * 1.5),
      )
      floating.lerp(target.set(x, 0, z - 0.69), draw)
      floating.lerp(target.copy(tip).add(grip.set(0, -0.58, 0.21 * windup)), 1 - flight)
      floating.y += 4.08 * flight * (1 - flight)
      bob.rotation.set(
        0.084 * Math.cos(time * 4) + 0.4 * pull + 0.79 * (1 - flight),
        0,
        0.078 * Math.sin(time * 3) + 0.44 * strike,
      )
      connect(tip, camera.position, (0.25 - 0.212 * strike) * (1 - draw) * flight * (1 - 0.8 * strain))
      bob.visible = !(phase === 'lost' && game.broken)
      const t = game.afloat
      ripples(
        floating,
        t,
        phase === 'cast' ? 0 : (0.19 + 0.71 * strike + 0.48 * (1 - smooth(0, 1.6, t))) * (1 - draw),
      )
      if (phase === 'wait') splash(floating, t)
      else if (phase === 'reel') splash(floating, (take - 0.51) * 2.2)
    } else {
      const since = phase === 'release' ? seconds - waterContact : -1
      ripples(landing, Math.max(0, since), since < 0 ? 0 : 0.93 * (1 - smooth(0.32, 0.7, since)))
      splash(landing, since)
    }
    fish.visible = landed > 0
    if (!fish.visible) return
    const scale = game.length / 30.5
    fish.scale.setScalar(scale)
    const release = phase === 'release' ? seconds / waterContact : 0
    const pack = phase === 'keep' ? smooth(0.01, 0.97, u) : 0
    const extend = smooth(0, 0.92, release)
    const slip = smooth(0.53, 1.1, release)
    const halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect
    const depth = Math.max(0.358, (game.length * 0.00575) / halfWidth)
    const y = -0.036 - 0.35 * (1 - lift) + sway - extend * 0.116 - pack * 0.43
    const zHand = -depth - 0.343 * extend + pack * 0.065
    const separate = smooth(0.44, 0.98, release)
    // The hands let go of the sinking rod one after the other for the fish.
    for (const s of [-1, 1]) {
      const over = phase === 'reel' ? smooth(s < 0 ? 0.56 : 0.62, s < 0 ? 0.74 : 0.8, take) : 1
      if (!over) continue
      const hand = s < 0 ? left : right
      const palm = s * 0.044 - 0.016
      const below = 0.001 * contourAt(game.kind, palm * 1000, 2)
      const from = rodGrip[s < 0 ? 0 : 1]
      reachFor.set(
        scale * palm + s * 0.11 * separate,
        y + scale * below + 0.004 - 0.43 * smooth(0.77, 1.56, release),
        zHand + 0.015,
      )
      cupped.fromEuler(new Euler(0.235, 0.17 * s, -s * (1.32 - separate * 0.54), 'YXZ'))
      if (over < 1) {
        reachFor.lerp(from.point, 1 - over)
        cupped.slerpQuaternions(from.turn, cupped, over)
      }
      hand.hold(reachFor.toArray(), cupped, (-0.26 - 0.43 * separate) * over)
    }
    // The fish leaves both palms together and turns into the water head first.
    const pos = fish.position
    rig.localToWorld(pos.set(-0.012 * extend, y, zHand))
    if (landed < 1) {
      // Hands and fish meet at the end of the swing.
      pos.y += 0.35 * (1 - lift)
      pos.lerp(target.set(landing.x + 0.05, -0.12, landing.z + 0.3), 1 - landed)
      pos.y += 0.2 * Math.sin(Math.PI * landed) * (1 - 0.6 * landed)
    }
    pos.lerp(landing, slip)
    pos.y -= 0.35 * Math.max(0, release - 1)
    pos.x -= 0.39 * Math.max(0, release - 1)
    beat.value = time * rhythm + 1.06 * Math.sin(time * 2.8) + 7 * slip
    fish.rotation.set(
      view.pitch + 0.071 * Math.sin(time * 3.8),
      0.11 - slip * 0.61,
      -0.059 + 0.032 * Math.cos(time * 5.2) + 0.61 * slip + (1 - landed) * (1.15 + 0.3 * Math.sin(time * 23)),
    )
  }
}
