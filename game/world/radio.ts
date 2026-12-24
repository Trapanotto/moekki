import {
  Group,
  Mesh,
  PlaneGeometry,
  SurfaceMaterial,
  TorusGeometry,
  UnlitMaterial,
  type Scene,
} from '../engine/index.ts'
import { targets } from '../grounds.ts'
import { Batch, half, light, painted, sequence, tau, type Palette } from './kit.ts'

// Two shades of flax over a dark backing. The over-under pattern changes
// direction at each chevron and two fine copper threads mark the repeat.
function speaker() {
  const random = sequence(379)
  const cloth = painted(1280, 384, (c) => {
    c.fillStyle = '#5d4126'
    c.fillRect(0, 0, 1280, 384)
    for (let i = 0; i < 256; i++) {
      const stripe = i % 16 < 2
      c.fillStyle = stripe ? '#a6652c' : '#bb985e'
      c.fillRect(i * 5, 0, 3, 384)
      for (let j = 0; j < 64; j++) {
        const x = i * 5,
          y = j * 6
        const over = (Math.abs(8 - (i % 16)) + j) % 4 < 2
        c.fillStyle = stripe ? '#f6bf68' : random() < 0.5 ? '#ffedba' : '#e2c58c'
        if (over) c.fillRect(x, y, 3, 5)
        else c.fillRect(x, y, 5, 3)
      }
    }
    // Recessed edges and a suggestion of the speaker cones behind the cloth.
    for (const x of [340, 940]) {
      const cone = c.createRadialGradient(x, 192, 0, x, 192, 183)
      cone.addColorStop(0, '#301c112d')
      cone.addColorStop(0.78, '#301c1136')
      cone.addColorStop(1, '#301c1100')
      c.fillStyle = cone
      c.fillRect(0, 0, 1280, 384)
    }
    for (let i = 0; i < 42; i++) {
      c.strokeStyle = 'rgba(44,18,2,' + 0.76 * (1 - i / 42) ** 3 + ')'
      c.strokeRect(i + 0.5, i + 0.5, 1279 - 2 * i, 383 - 2 * i)
    }
  })
  cloth.anisotropy = 8
  return new SurfaceMaterial({ map: cloth, bumpMap: cloth, bumpScale: 0.0009, roughness: 0.89 })
}

function tuningGlass() {
  const map = painted(1280, 256, (c) => {
    const shade = c.createLinearGradient(0, 0, 0, 256)
    shade.addColorStop(0, '#13171a')
    shade.addColorStop(0.38, '#555547')
    shade.addColorStop(0.42, '#414238')
    shade.addColorStop(1, '#23241f')
    c.fillStyle = shade
    c.fillRect(0, 0, 1280, 256)
    c.textAlign = 'center'
    c.font = 'bold 29px Arial'
    c.fillStyle = '#ffe6b0'
    for (let i = 0; i <= 100; i++) {
      const x = 100 + i * 10.8
      const big = i % 10 === 0
      c.fillRect(x - 1, 65, big ? 3 : 2, big ? 32 : i % 5 ? 11 : 19)
      if (big) c.fillText(String(88 + i / 5), x, 54)
    }
    c.font = 'bold 22px Arial'
    c.fillText('ULA', 44, 86)
    c.fillText('MHz', 1230, 86)
    c.fillRect(26, 102, 1228, 3)
    c.fillRect(26, 197, 1228, 2)
    c.font = 'bold 29px Arial'
    const cities = ['TURKU', 'LAHTI', 'OULU', 'TAMPERE', 'VAASA', 'HELSINKI', 'KUOPIO', 'INARI']
    for (const [i, city] of cities.entries()) {
      const x = 100 + i * 154
      c.fillText(city, x, i % 2 ? 183 : 142)
      c.fillRect(x - 1, 104, 3, i % 2 ? 48 : 9)
    }
    c.fillStyle = '#de9f68'
    for (let i = 0; i <= 80; i++) c.fillRect(45 + 14.8 * i, 201, 3, i % 5 ? 12 : 27)
  })
  map.anisotropy = 8
  const glass = new SurfaceMaterial({ map, emissive: '#ffb454', roughness: 0.24 })
  glass.emissiveMap = map
  glass.emissiveIntensity = 0
  return glass
}

function consoleTable(b: Batch, p: Palette) {
  b.board(p.ash, 0, -0.221, 0, 0.9, 0.042, 0.38, 0.009)
  b.board(p.smoked, 0, -0.319, 0, 0.833, 0.16, 0.327, 0.007)
  b.board(p.pine, 0, -0.319, 0.165, 0.815, 0.138, 0.02)
  b.board(p.smoked, 0, -0.317, 0.192, 0.186, 0.021, 0.018)
  for (const s of [-1, 1]) {
    b.pole(p.brass, s * 0.077, -0.317, 0.181, 0.009, 0.022, half)
    b.board(p.smoked, s * 0.354, -0.951, 0, 0.032, 0.037, 0.268)
    for (const t of [-1, 1]) {
      b.stick(p.smoked, [s * 0.375, -1.2, t * 0.144], [s * 0.311, -0.38, t * 0.108], 0.019, 0.034, 16)
      b.pole(p.brass, s * 0.374, -1.183, t * 0.143, 0.02, 0.034)
    }
  }
  b.board(p.ash, 0, -0.917, 0, 0.745, 0.032, 0.209)
  // The short feet of the radio trap light under its cabinet.
  const shade = painted(384, 160, (c) => {
    c.filter = 'blur(12px)'
    c.fillStyle = '#140901da'
    c.fillRect(30, 23, 324, 114)
  })
  b.add(
    new PlaneGeometry(0.731, 0.31),
    new UnlitMaterial({ map: shade, transparent: true, depthWrite: false }),
    0,
    -0.199,
    0,
    -half,
  )
}

export function cabinRadio(scene: Scene, p: Palette) {
  const [x, y, z] = targets.radio!
  const root = new Group()
  root.position.set(x, y, z - 0.13)
  scene.add(root)
  const b = new Batch()
  consoleTable(b, p)
  const walnut = p.ash.clone()
  walnut.color.set('#c17b4c')
  walnut.roughness = 0.43
  walnut.bumpScale = 0.0013
  const lacquer = new SurfaceMaterial({ color: '#34241b', roughness: 0.29 })
  const trim = p.brass.clone()
  trim.metalness = 0.47
  for (const s of [-1, 1]) {
    b.board(lacquer, s * 0.256, -0.185, 0, 0.043, 0.03, 0.17)
    b.board(trim, s * 0.256, -0.176, 0, 0.044, 0.004, 0.171)
  }
  b.board(walnut, 0, 0.009, 0, 0.676, 0.365, 0.235, 0.032)
  b.board(trim, 0, 0.008, 0.112, 0.636, 0.32, 0.022, 0.007)
  b.board(lacquer, 0, 0.008, 0.119, 0.627, 0.311, 0.012)
  b.add(new PlaneGeometry(0.612, 0.183), speaker(), 0, 0.066, 0.126)
  b.board(trim, 0, -0.026, 0.127, 0.63, 0.006, 0.008)

  const badge = painted(448, 112, (c) => {
    c.fillStyle = '#2e2721'
    c.fillRect(0, 0, 448, 112)
    c.fillStyle = '#ffdd8e'
    c.font = 'italic bold 88px Georgia'
    c.textAlign = 'center'
    c.fillText('Sävel', 224, 86)
    for (const x of [18, 357]) for (let j = 0; j < 3; j++) c.fillRect(x + j * 9, 48 + j * 11, 74 - 18 * j, 4)
  })
  b.board(trim, 0, 0.065, 0.128, 0.131, 0.038, 0.006)
  b.add(new PlaneGeometry(0.124, 0.031), new SurfaceMaterial({ map: badge }), 0, 0.065, 0.132)
  const glass = tuningGlass()
  b.board(trim, 0, -0.075, 0.125, 0.375, 0.079, 0.008)
  b.add(new PlaneGeometry(0.367, 0.071), glass, 0, -0.075, 0.13)
  // Ivory waveband keys, one latched down, and a red jewel pilot lamp.
  for (let i = -3; i <= 3; i++)
    b.board(p.enamel, i * 0.038, i === 2 ? -0.137 : -0.133, 0.137, 0.035, 0.018, 0.029, 0.003, 0, 0.2)
  const pilot = new SurfaceMaterial({ color: '#912211', emissive: '#ff4210', roughness: 0.18 })
  b.pole(trim, 0.158, -0.131, 0.127, 0.011, 0.006, half, 0, 0.011, 24)
  b.oval(pilot, 0.158, -0.131, 0.13, 0.008, 0.008, 0.006)
  const bulb = light(root, 0, -0.08, 0.173, 0, 0.31, 0xff9c35)

  const knobs = [-0.245, 0.245].map((x) => {
    b.pole(trim, x, -0.09, 0.128, 0.046, 0.006, half, 0, 0.046, 40)
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.34
      b.box(trim, x - 0.051 * Math.sin(a), -0.09 + 0.051 * Math.cos(a), 0.126, 0.0018, 0.005, 0.002, 0, 0, a)
    }
    const k = new Batch()
    k.pole(lacquer, 0, 0, 0.015, 0.041, 0.03, half, 0, 0.036, 40)
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36
      k.pole(lacquer, Math.cos(a) * 0.037, Math.sin(a) * 0.037, 0.015, 0.003, 0.024, half, 0, 0.002, 5)
    }
    k.add(new TorusGeometry(0.029, 0.002, 6, 32), trim, 0, 0, 0.03)
    k.pole(trim, 0, 0, 0.031, 0.021, 0.004, half, 0, 0.019, 32)
    k.box(p.enamel, 0, 0.027, 0.032, 0.004, 0.017, 0.002)
    const knob = k.finish(root)
    knob.position.set(x, -0.09, 0.13)
    return knob
  })
  b.finish(root)
  const slider = new Batch()
  const red = new SurfaceMaterial({ color: '#d83c14', emissive: '#ff4816' })
  slider.box(red, 0, 0, 0, 0.0038, 0.072, 0.002)
  slider.box(trim, 0, 0.034, 0, 0.012, 0.006, 0.003)
  const needle = slider.finish(root, false)
  needle.position.set(0, -0.075, 0.132)
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.layers.set(1)
    node.layers.enable(3)
  })

  let selected = -1,
    delay = 0,
    dial = 0,
    power = 0
  return (station: number, t: number, dt: number) => {
    const target = station === 1 ? 0.34 : station === 2 ? 0.91 : 0
    if (selected < 0) {
      dial = target
      power = station ? 1 : 0
    } else if (station !== selected) delay = 0.24
    selected = station
    delay -= dt
    if (delay <= 0) {
      dial += (target - dial) * (1 - Math.exp(-dt * 14))
      power += ((station ? 1 : 0) - power) * (1 - Math.exp(-dt * 8))
    }
    knobs[0].rotation.z = 2.03 - 1.78 * power
    knobs[1].rotation.z = 2.03 - 4.06 * dial
    needle.position.x = (dial - 0.5) * 0.31
    const glow = power * (1 + 0.013 * Math.sin(4.3 * t))
    glass.emissiveIntensity = 1.72 * glow
    red.emissiveIntensity = 1.3 * glow
    pilot.emissiveIntensity = 4.1 * glow
    bulb.intensity = 0.007 * glow
  }
}
