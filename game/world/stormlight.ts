import { DoubleSide, Group, SurfaceMaterial, TorusGeometry } from '../engine/index.ts'
import { Batch, glow, half, tau, type Palette } from './kit.ts'

// The top of the hanging loop is the grip origin at y=.526 m.
export function stormlight(parent: Group, p: Palette) {
  const b = new Batch()
  const shell = p.graphite.clone()
  shell.color.set('#394544')
  shell.roughness = 0.29
  const edge = p.brass.clone()
  edge.color.set('#be8751')
  const glass = new SurfaceMaterial({
    color: '#b5e0ee',
    roughness: 0.16,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
  })
  // The thin chimney catches elongated reflections of the sky and flame.
  glass.customize = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      'float extinction=',
      `
      float f = pow(1.-abs(dot(eye,surfaceNormal)), 3.);
      vec3 ray = reflect(-eye,surfaceNormal);
      float stripe = pow(max(0.,dot(normalize(ray.xz),vec2(-.8,.6))),100.);
      float warm = pow(max(0.,dot(normalize(ray.xz),vec2(.94868,.31623))),34.);
      result = result*.38 + vec3(.58,.84,1.)*(f+.9*stripe)+vec3(1.,.47,.15)*warm;
      diffuseColor.a = clamp(.075+f*.53+stripe*.24+warm*.24,.07,.8);
      float extinction=`,
    )
  }
  const ring = (m: typeof shell, r: number, h: number, w: number) =>
    b.add(new TorusGeometry(r, w, 8, 64), m, 0, h, 0, half)
  b.turn(
    shell,
    0,
    0,
    0,
    [
      [0, 0.005],
      [0.09, 0.005],
      [0.102, 0.001],
      [0.108, 0.002],
      [0.111, 0.008],
      [0.108, 0.015],
      [0.105, 0.024],
      [0.1, 0.049],
      [0.092, 0.057],
      [0.08, 0.063],
      [0.05, 0.067],
      [0, 0.067],
    ],
    64,
  )
  ring(edge, 0.107, 0.012, 0.0028)
  ring(shell, 0.102, 0.038, 0.002)
  ring(edge, 0.051, 0.067, 0.0025)
  b.turn(
    edge,
    0,
    0,
    0,
    [
      [0, 0.063],
      [0.048, 0.063],
      [0.049, 0.071],
      [0.038, 0.077],
      [0.036, 0.083],
      [0.029, 0.092],
      [0.018, 0.094],
      [0.013, 0.103],
      [0, 0.103],
    ],
    48,
  )
  b.pole(p.black, 0, 0.103, 0, 0.009, 0.009)
  // Pressed air vents in the gallery, rolled lip on the globe.
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28
    b.oval(p.black, 0.037 * Math.sin(a), 0.0795, 0.037 * Math.cos(a), 0.0026, 0.0026, 0.0026, 6)
  }
  b.turn(
    glass,
    0,
    0,
    0,
    [
      [0.048, 0.066],
      [0.059, 0.073],
      [0.072, 0.085],
      [0.078, 0.101],
      [0.08, 0.12],
      [0.078, 0.138],
      [0.071, 0.16],
      [0.063, 0.189],
      [0.058, 0.214],
      [0.057, 0.244],
      [0.059, 0.252],
      [0.057, 0.255],
    ],
    64,
  )
  ring(p.nickel, 0.059, 0.25, 0.0014)
  b.turn(
    shell,
    0,
    0,
    0,
    [
      [0, 0.248],
      [0.07, 0.248],
      [0.075, 0.253],
      [0.075, 0.263],
      [0.072, 0.269],
      [0.077, 0.275],
      [0.106, 0.281],
      [0.11, 0.285],
      [0.106, 0.29],
      [0.071, 0.3],
      [0.057, 0.311],
      [0.047, 0.327],
      [0.048, 0.352],
      [0.057, 0.357],
      [0.059, 0.362],
      [0.052, 0.368],
      [0.029, 0.375],
      [0, 0.375],
    ],
    64,
  )
  for (const [r, h, w] of [
    [0.073, 0.254, 0.003],
    [0.076, 0.275, 0.002],
    [0.107, 0.286, 0.0025],
    [0.054, 0.316, 0.002],
    [0.048, 0.35, 0.0015],
    [0.057, 0.363, 0.002],
  ])
    ring(edge, r, h, w)
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20
    b.box(p.black, 0.048 * Math.sin(a), 0.337, 0.048 * Math.cos(a), 0.007, 0.015, 0.001, 0, a)
  }
  for (const s of [-1, 1]) {
    // Two curved, hollow side tubes and a bail pinned through brass washers.
    const path = [
      [0.084, 0.04],
      [0.103, 0.062],
      [0.114, 0.093],
      [0.114, 0.228],
      [0.111, 0.248],
      [0.103, 0.262],
      [0.083, 0.274],
      [0.064, 0.278],
    ]
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i - 1],
        [u, v] = path[i]
      b.stick(shell, [x * s, y, 0], [u * s, v, 0], 0.013, 0.013, 16)
      b.oval(shell, u * s, v, 0, 0.013, 0.013, 0.013, 14)
    }
    for (const y of [0.115, 0.222]) {
      b.pole(edge, s * 0.114, y, 0, 0.0145, 0.009, 0, 0, 0.0145, 24)
      b.oval(p.nickel, s * 0.114, y, 0.014, 0.0024, 0.0024, 0.0024)
    }
    b.pole(edge, s * 0.128, 0.24, 0, 0.013, 0.013, 0, half, 0.013, 24)
    b.pole(shell, s * 0.136, 0.24, 0, 0.006, 0.007, 0, half, 0.006, 16)
    b.stick(p.iron, [s * 0.134, 0.24, 0], [s * 0.134, 0.388, 0], 0.004)
    for (let j = 0; j < 16; j++) {
      const a = (half * j) / 16,
        d = a + half / 16
      b.stick(
        p.iron,
        [s * 0.134 * Math.cos(a), 0.388 + 0.134 * Math.sin(a), 0],
        [s * 0.134 * Math.cos(d), 0.388 + 0.134 * Math.sin(d), 0],
        0.004,
      )
    }
    for (const dir of [-1, 1]) {
      let last: [number, number, number] = [s * 0.114, 0.115, 0]
      for (let j = 1; j <= 18; j++) {
        const a = (j * Math.PI) / 18
        const next: [number, number, number] = [
          s * 0.113 * Math.cos(a),
          0.115 + (j * 0.107) / 18,
          dir * 0.086 * Math.sin(a),
        ]
        if (s === 1) b.stick(p.nickel, last, next, 0.0017, 0.0017, 6)
        else
          b.stick(
            p.iron,
            [last[0], last[1], last[2] * 1.04],
            [next[0], next[1], next[2] * 1.04],
            0.0018,
            0.0018,
            6,
          )
        last = next
      }
    }
  }
  b.add(new TorusGeometry(0.02, 0.003, 8, 32), edge, 0, 0.393, 0)
  b.pole(edge, 0, 0.066, 0.078, 0.016, 0.014, 0, 0, 0.016, 36)
  for (let i = 0; i < 32; i++)
    b.pole(
      p.brass,
      0.016 * Math.cos((tau * i) / 32),
      0.066,
      0.078 + 0.016 * Math.sin((tau * i) / 32),
      0.00085,
      0.011,
    )
  b.pole(p.iron, 0.049, 0.054, 0.092, 0.003, 0.045, half)
  b.pole(edge, 0.049, 0.054, 0.115, 0.009, 0.006, half, 0, 0.01, 24)
  const body = b.finish(parent, false)
  const flameB = new Batch()
  flameB.turn(
    p.glow,
    0,
    0,
    0,
    [
      [0.0001, 0],
      [0.009, 0.003],
      [0.014, 0.012],
      [0.013, 0.024],
      [0.007, 0.043],
      [0, 0.071],
    ],
    26,
  )
  flameB.oval(p.filament, 0, 0.014, 0.004, 0.011, 0.015, 0.011, 16)
  const flame = flameB.finish(body, false)
  flame.position.y = 0.105
  const aura = glow(body, 0, 0.137, 0, 0.34, 0.53, 0xff8325)
  const core = glow(body, 0, 0.14, 0, 0.155, 0.88, 0xffbd57)
  return {
    body,
    burn(t: number, on = true) {
      flame.visible = core.visible = aura.visible = on
      if (!on) return
      const k = 0.5 * Math.sin(8.7 * t) + 0.28 * Math.sin(13.2 * t) + 0.22 * Math.sin(22 * t)
      flame.scale.y = 0.99 + 0.16 * k
      flame.rotation.z = 0.13 * k
      core.material.opacity = 0.8 + 0.14 * k
      aura.material.opacity = 0.52 + 0.08 * k
    },
  }
}
