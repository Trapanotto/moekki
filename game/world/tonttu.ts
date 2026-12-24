import { Float32BufferAttribute, Geometry, Group, Mesh, type Scene } from '../engine/index.ts'
import { Visit, elf, step, steps } from '../tonttu.ts'
import { vapor } from './hearth.ts'
import { Batch, painted, plain, sequence, tau, type Palette } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'
import { dented } from './spoor.ts'

// A turned birch bowl with a wooden spoon, filled or scraped clean.
export function porridge(p: Palette, full: boolean) {
  const b = new Batch()
  b.turn(p.ash, 0, 0, 0, [[0, 0], [0.034, 0], [0.038, 0.004], [0.062, 0.024], [0.078, 0.052], [0.081, 0.067], [0.079, 0.07], [0.075, 0.067], [0.072, 0.052], [0.056, 0.027], [0.032, 0.011], [0, 0.009]], 48)
  if (full) {
    const r = sequence(1207)
    b.pole(plain('#c9ac80'), 0, 0.055, 0, 0.071, 0.006, 0, 0, 0.067, 40)
    // An eye of butter melts in the middle, with cinnamon around it.
    b.oval(plain('#e9b23c'), 0.006, 0.0585, -0.004, 0.017, 0.0035, 0.015, 18)
    const spice = plain('#7a4222')
    for (let i = 0; i < 70; i++) {
      const a = r() * tau,
        d = 0.02 + 0.038 * r()
      b.oval(spice, d * Math.cos(a), 0.0584, d * Math.sin(a), 0.0014, 0.0006, 0.0014, 5)
    }
  } else b.oval(plain('#cdb58c'), 0.012, 0.0125, 0.008, 0.019, 0.002, 0.013, 12)
  // The spoon leans in the porridge, or lies beside the empty bowl.
  const lie = !full
  if (lie) {
    b.oval(p.pine, 0.115, 0.006, 0.03, 0.015, 0.005, 0.02, 16)
    b.stick(p.pine, [0.114, 0.007, 0.018], [0.098, 0.006, -0.085], 0.004, 0.0052, 10)
  } else b.stick(p.pine, [0.02, 0.05, 0.02], [0.082, 0.108, 0.06], 0.0042, 0.0056, 10)
  return b.finish(new Group())
}
// A reindeer no longer than a hand, whittled from pine in one evening.
export function carving(p: Palette) {
  const b = new Batch(),
    wood = p.ash
  b.oval(wood, 0, 0.05, 0, 0.0135, 0.0155, 0.031, 12)
  b.oval(wood, 0, 0.055, -0.019, 0.0125, 0.0155, 0.0155, 11)
  b.oval(wood, 0, 0.0525, 0.0205, 0.0128, 0.0145, 0.014, 11)
  for (const s of [-1, 1])
    for (const [z, lean] of [[-0.022, -0.003], [0.023, 0.004]]) {
      b.stick(wood, [s * 0.0075, 0.049, z], [s * 0.0085, 0.024, z + lean], 0.0062, 0.0038, 8)
      b.stick(wood, [s * 0.0085, 0.025, z + lean], [s * 0.0088, 0, z], 0.0037, 0.0043, 8)
    }
  b.stick(wood, [0, 0.058, -0.027], [0, 0.085, -0.041], 0.0098, 0.0062, 10)
  b.oval(wood, 0, 0.0875, -0.0475, 0.0066, 0.0072, 0.0135, 11)
  b.oval(wood, 0, 0.0845, -0.058, 0.0048, 0.0048, 0.0062, 10)
  b.oval(wood, 0, 0.0595, 0.034, 0.0038, 0.0066, 0.0042, 8)
  const burnt = plain('#2c1a10')
  for (const s of [-1, 1]) {
    b.oval(burnt, s * 0.0062, 0.0895, -0.0505, 0.0011, 0.0013, 0.0013, 7)
    b.stick(wood, [s * 0.004, 0.092, -0.041], [s * 0.012, 0.096, -0.036], 0.0026, 0.0008, 6)
    // Antlers of thin twigs, set into two drilled holes.
    const beam: [number, number, number][] = [[s * 0.003, 0.093, -0.045], [s * 0.012, 0.108, -0.036], [s * 0.021, 0.124, -0.037], [s * 0.022, 0.139, -0.046]]
    for (let i = 1; i < beam.length; i++) b.stick(p.bark, beam[i - 1], beam[i], 0.0019 - 0.0003 * i, 0.0016 - 0.0003 * i, 6)
    b.stick(p.bark, beam[1], [s * 0.011, 0.114, -0.052], 0.0013, 0.0008, 5)
    b.stick(p.bark, beam[2], [s * 0.029, 0.133, -0.03], 0.0012, 0.0007, 5)
  }
  // A thread of red wool around the neck.
  b.pole(plain('#a5281f'), 0, 0.0705, -0.0335, 0.0092, 0.004, 0.48, 0, 0.0092, 14)
  const deer = b.finish(new Group())
  deer.scale.setScalar(1.35)
  const whole = new Group()
  whole.add(deer)
  return whole
}
function prints() {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (const { x, z, yaw, side } of steps) {
    const first = position.length / 3,
      cos = Math.cos(yaw + side * 0.16),
      sin = Math.sin(yaw + side * 0.16)
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const a = (u - 0.5) * 0.085 + side * 0.045,
        c = (0.5 - v) * 0.15
      const wx = x + cos * a + sin * c,
        wz = z - sin * a + cos * c
      position.push(wx, settledSnow(wx, wz, track(wx, wz), 0.5).y + 0.018, wz)
      uv.push(side > 0 ? u : 1 - u, 1 - v)
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first, first + 2, first + 1, first + 1, first + 2, first + 3)
  }
  const g = new Geometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  // A pointed felt boot: sole, waist and heel.
  const map = painted(64, 128, (c) => {
    c.filter = 'blur(2.5px)'
    c.fillStyle = '#fff'
    c.beginPath()
    c.moveTo(27, 8)
    c.bezierCurveTo(54, 22, 54, 52, 42, 72)
    c.bezierCurveTo(50, 92, 46, 118, 32, 119)
    c.bezierCurveTo(17, 118, 15, 92, 22, 72)
    c.bezierCurveTo(10, 50, 12, 22, 27, 8)
    c.fill()
  })
  const mesh = new Mesh(g, dented(map, 0.5))
  mesh.layers.set(1)
  return mesh
}
export function tonttu(scene: Scene, p: Palette, shelf: [number, number, number]) {
  const full = porridge(p, true),
    empty = porridge(p, false),
    deer = carving(p),
    trail = prints()
  for (const g of [full, empty]) {
    g.position.set(step.x, step.y + 0.002, step.z)
    g.rotation.y = 0.5
  }
  const steam = vapor(full, [0, 0.07, 0], 0.07, 0.2, 0xffeddb)
  scene.add(full, empty, deer, trail)
  return (t: number, busy: boolean) => {
    full.visible = elf.now === Visit.out && !busy
    empty.visible = elf.now === Visit.been
    trail.visible = elf.now >= Visit.been
    deer.visible = elf.now >= Visit.been && !busy
    if (elf.now === Visit.been) {
      deer.position.set(step.x - 0.24, step.y + 0.002, step.z + 0.05)
      deer.rotation.y = 2.2
    } else {
      deer.position.set(...shelf)
      deer.rotation.y = 0.7
    }
    if (full.visible) steam(t, 0.34)
  }
}
