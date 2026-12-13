import {
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  SurfaceMaterial,
  Node3D,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from '../engine/index.ts'
import { Batch, half, sequence, random, tau, type Palette } from './kit.ts'
import { drift } from './porch.ts'
import { mineral } from './mineral.ts'
import { flames, lantern, vapor, billet, cut } from './hearth.ts'
import { chopX, chopZ, dockX, pitX, pitZ, snow, type Grounds } from '../grounds.ts'
import { envelope, type Gesture } from '../gesture.ts'
import type { Evening } from '../evening.ts'

function skiff(scene: Scene, p: Palette) {
  const root = new Group()
  const b = new Batch()
  // Carvel hull. The keel and the gunwale meet in a stem post at either end.
  const boards = [p.dark, p.red, p.smoked].map((m) => {
    const mat = m.clone()
    mat.customize = m.customize
    mat.side = DoubleSide
    return mat
  })
  const width = (u: number) => 0.024 + 0.647 * (1 - u * u) ** 0.81
  const sheer = (u: number) => 0.436 + 0.181 * u * u
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const g = new PlaneGeometry(1, 1, 52, 3)
      const { position, uv } = g.attributes
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) * 2 - 1,
          v = (j + 1.18 * uv.getY(i)) / 7
        const x = sign * (width(u) * (0.48 + 0.52 * Math.sqrt(v)) + 0.005 * uv.getY(i))
        position.setXYZ(i, x, -0.096 + (sheer(u) + 0.096) * v, u * 1.82)
        uv.setXY(i, u * 0.89 + j, j * 0.178 + v * 0.391)
      }
      g.computeVertexNormals()
      const finish = boards[j === 6 ? 2 : j % 2]
      b.add(g, finish, 0, 0, 0)
    }
    const edge = new CatmullRomCurve3(
      Array.from({ length: 45 }, (_, j) => {
        const u = j / 22 - 1
        return new Vector3(width(u) * sign, sheer(u), 1.82 * u)
      }),
    )
    b.add(new TubeGeometry(edge, 70, 0.038, 9, false), p.ash, 0, 0, 0)
    b.board(p.smoked, 0, 0.297, sign * 1.816, 0.081, 0.75, 0.072, 0.019)
    for (let i = -6; i <= 6; i++) {
      const u = i / 7
      const arc = new CatmullRomCurve3(
        Array.from({ length: 5 }, (_, j) => {
          const v = 0.15 + j * 0.208
          return new Vector3(
            sign * (width(u) * (0.48 + 0.52 * Math.sqrt(v)) - 0.038),
            -0.096 + (sheer(u) + 0.096) * v,
            u * 1.82,
          )
        }),
      )
      b.add(new TubeGeometry(arc, 9, 0.023, 6, false), p.ash, 0, 0, 0)
      b.pole(p.brass, sign * width(u), sheer(u) + 0.038, u * 1.82, 0.008, 0.007)
    }
    b.add(new TorusGeometry(0.038, 0.009, 8, 22, Math.PI), p.nickel, 0.66 * sign, 0.49, -0.16, 0, half)
    b.pole(p.nickel, sign * 0.663, 0.455, -0.16, 0.015, 0.069)
  }
  for (let i = -5; i <= 5; i++) {
    const length = 3.17 * (1 - (i / 6) ** 2 * 0.934)
    b.board(p.smokedLight, i * 0.069, 0.061, 0, 0.068, 0.051, length, 0.005)
  }
  for (const zz of [-0.916, 0, 0.916]) {
    for (const s of [-1, 1])
      b.board(p.ash, 0, 0.343, zz + 0.067 * s, zz === 0 ? 1.18 : 0.89, 0.045, 0.129, 0.007)
    for (const s of [-1, 1]) {
      b.board(p.smoked, s * 0.294, 0.209, zz, 0.061, 0.274, 0.195)
      b.pole(p.nickel, s * 0.294, 0.37, zz + 0.071, 0.011, 0.007)
    }
  }
  for (let i = 0; i < 9; i++) {
    const knot = new TorusGeometry(0.115 + (i % 3) * 0.017, 0.009, 6, 37)
    b.add(
      knot,
      p.pine,
      0.021 * Math.sin(i),
      0.376 + Math.floor(i / 3) * 0.018,
      -0.924 + 0.009 * Math.cos(i),
      half,
      0,
      0.152 * i,
    )
  }
  b.finish(root)
  const oars = [-1, 1].map((sign) => {
    const wood = new Batch()
    wood.pole(p.light, 0.47 * sign, 0, 0, 0.027, 1.95, 0, half)
    wood.board(p.ash, sign * 1.39, 0, 0, 0.52, 0.123, 0.039, 0.014)
    wood.pole(p.graphite, 0, 0, 0, 0.031, 0.19, 0, half)
    const oar = wood.finish(root)
    oar.position.set(0.648 * sign, 0.538, -0.16)
    return oar
  })
  scene.add(root)
  return Object.assign(
    (x: number, z: number, yaw: number, t: number, speed: number) => {
      root.position.set(x, 0.016 * Math.sin(t * 1.91), z)
      root.rotation.set(0.019 * Math.sin(t * 1.36), yaw, 0.022 * Math.cos(t * 1.14), 'YXZ')
      for (const [i, oar] of oars.entries()) {
        const sign = i ? 1 : -1
        oar.rotation.y = sign * (1.696 * (1 - speed) + Math.cos(t * 3.7) * 0.51 * speed)
        oar.rotation.z = sign * (0.079 * (1 - speed) + speed * (-0.124 - 0.29 * Math.sin(t * 3.7)))
      }
    },
    { oars },
  )
}
export function shoreLife(scene: Scene, p: Palette, grounds: Grounds) {
  const b = new Batch(),
    x = pitX,
    z = pitZ
  const rand = sequence(993)
  for (let j = 0; j < 18; j++) {
    const a = ((j + rand() * 0.28) * tau) / 18,
      r = 0.764 + rand() * 0.087
    const xx = x + Math.sin(a) * r,
      zz = z + Math.cos(a) * r
    const y = 0.348 + rand() * 0.05
    mineral(
      b,
      j % 3 ? p.fieldstone : p.rock,
      xx,
      y,
      zz,
      0.172 + rand() * 0.081,
      0.135 + rand() * 0.134,
      0.212,
      false,
      3,
    )
    if (j % 2)
      mineral(
        b,
        p.rock,
        xx + Math.sin(a) * 0.19,
        0.326,
        zz + Math.cos(a) * 0.19,
        0.12,
        0.107,
        0.099,
        false,
        1,
      )
  }
  b.pole(p.black, x, 0.341, z, 0.79, 0.041)
  const ember = p.rock.clone()
  ember.customize = p.rock.customize
  ember.emissive.setHex(0xff4704)
  ember.emissiveMap = p.bark.map
  for (let i = 0; i < 200; i++) {
    const a = i * 2.399,
      r = 0.591 * Math.sqrt(i / 200)
    mineral(
      b,
      i % 5 < 2 ? ember : i % 2 ? p.black : p.rock,
      x + r * Math.cos(a),
      0.366 + rand() * 0.05,
      z + r * Math.sin(a),
      0.03 + rand() * 0.055,
      0.048,
      0.058,
    )
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4
    const u = Math.sin(a),
      v = Math.cos(a)
    const r = 0.052 + rand() * 0.031
    b.stick(
      i % 3 ? p.bark : p.carbon,
      [x + 0.562 * u, 0.432, z + 0.562 * v],
      [x + 0.164 * v, 0.499 + rand() * 0.281, z - 0.164 * u],
      r,
      r * 0.82,
      11,
    )
    b.stick(
      p.black,
      [x + 0.274 * u + 0.087 * v, 0.479, z + 0.274 * v - 0.084 * u],
      [x + 0.14 * v, 0.571 + rand() * 0.135, z - 0.14 * u],
      r * 0.85,
      r * 0.56,
      8,
    )
  }
  for (const dx of [-1, 1]) {
    b.pole(p.graphite, x + 0.878 * dx, 0.98, z, 0.019, 1.47)
    b.add(new TorusGeometry(0.035, 0.008, 8, 20), p.graphite, x + 0.878 * dx, 1.612, z, 0, half)
    for (const k of [-1, 1])
      b.stick(p.graphite, [x + 0.878 * dx, 0.8, z], [x + 0.985 * dx, 0.271, z + 0.162 * k], 0.013)
    b.oval(p.nickel, x + 0.878 * dx, 1.724, z, 0.021, 0.019, 0.021)
  }
  b.pole(p.graphite, x, 1.612, z, 0.019, 1.93, 0, half)
  for (let i = 0; i < 5; i++)
    b.add(
      new TorusGeometry(0.019, 0.0045, 6, 16).scale(1, 1.47, 1),
      p.nickel,
      x,
      1.61 - i * 0.039,
      z,
      0,
      i % 2 ? 0 : half,
    )
  const kettle = new Group()
  const lid = new Group()
  lid.position.set(0, 0.282, -0.144)
  const bow = new Group()
  bow.position.y = 0.224
  kettle.add(lid, bow)
  const ironwork = new Batch()
  function forge(b: Batch, x: number, z: number) {
    // Blackened coffee kettle with rolled seams, inset lid, hinged bail and open spout.
    b.turn(
      p.graphite,
      x,
      1,
      z,
      [
        [0, 0],
        [0.18, 0],
        [0.214, 0.019],
        [0.224, 0.044],
        [0.225, 0.086],
        [0.21, 0.172],
        [0.199, 0.197],
        [0.145, 0.251],
        [0.138, 0.269],
        [0.137, 0.286],
        [0.129, 0.286],
        [0.129, 0.262],
        [0.185, 0.178],
        [0.184, 0.056],
        [0, 0.056],
      ],
      56,
    )
    const cover = new Batch()
    cover.turn(p.nickel, x, 1, z, [
      [0.14, 0.279],
      [0.155, 0.281],
      [0.155, 0.289],
      [0.147, 0.291],
      [0.121, 0.303],
      [0.096, 0.315],
      [0.051, 0.318],
      [0, 0.318],
    ])
    cover.turn(p.graphite, x, 1, z, [
      [0, 0.318],
      [0.021, 0.318],
      [0.018, 0.334],
      [0.033, 0.34],
      [0.033, 0.353],
      [0.025, 0.357],
      [0, 0.358],
    ])
    cover.pole(p.smoked, x, 1.286, z, 0.15, 0.009, 0, 0, 0.144, 40)
    cover.finish(lid, false).position.set(0, -1.282, 0.144)
    for (const [r, h] of [
      [0.221, 0.035],
      [0.223, 0.095],
      [0.142, 0.277],
    ])
      b.add(new TorusGeometry(r, 0.004, 7, 48), p.nickel, x, 1 + h, z, half)
    for (const s of [-1, 1]) {
      b.board(p.nickel, x, 1.209, z + s * 0.2, 0.055, 0.082, 0.017, 0.007, 0, -s * 0.51)
      b.pole(p.nickel, x, 1.223, z + s * 0.207, 0.012, 0.069, half)
    }
    const loop = new Batch()
    loop.add(new TorusGeometry(0.22, 0.006, 8, 48, Math.PI), p.nickel, x, 0, z, 0, half)
    loop.finish(bow, false)
    const spout = new LatheGeometry(
      [
        [0.08, 0],
        [0.06, 0.06],
        [0.034, 0.127],
        [0.033, 0.204],
        [0.037, 0.233],
        [0.031, 0.234],
        [0.028, 0.195],
        [0.027, 0.175],
      ].map(([r, h]) => new Vector2(r, h)),
      32,
    )
    b.add(spout, p.graphite, x + 0.167, 1.105, z, 0, 0, -0.717)
    b.add(new TorusGeometry(0.034, 0.004, 8, 32).rotateX(half), p.nickel, x + 0.32, 1.282, z, 0, 0, -0.717)
    b.stick(p.black, [x + 0.28, 1.231, z], [x + 0.284, 1.239, z], 0.028)
  }
  forge(ironwork, 0, 0)
  ironwork.finish(kettle, false).position.y = -1
  scene.add(kettle)
  kettle.position.set(x, 1, z)
  const bail = new Node3D()
  bail.position.set(0, 0.219, 0)
  bow.add(bail)
  const liquid = new Mesh(
    new CircleGeometry(0.132, 48).rotateX(-half),
    new SurfaceMaterial({ color: '#453029', metalness: 0.18, roughness: 0.16 }),
  )
  kettle.add(liquid)
  const spoutTip = new Node3D()
  spoutTip.position.set(0.32, 0.282, 0)
  kettle.add(spoutTip)
  billet(b, p, -4.35, 0.516, 1.3, 0.24, 1.97)
  b.oval(p.snow, -4.35, 0.731, 1.34, 0.209, 0.055, 0.91)
  const pit = flames(scene, [x, 0.432, z], 0.953, 13)
  const pot = vapor(kettle, [0.315, 0.31, 0], 0.35, 0.48)
  const plume = vapor(scene, [x + 0.24, 1.51, z], 1.76, 0.6)
  // Splitting block, rack and three footpath lights.
  const bottom = snow(chopX, chopZ)
  b.pole(p.bark, chopX, bottom + 0.25, chopZ, 0.354, 0.59, 0, 0, 0.306, 17)
  b.pole(cut(), chopX, bottom + 0.55, chopZ, 0.293, 0.024, 0, 0, 0.29, 19)
  for (let i = 0; i < 5; i++)
    billet(b, p, chopX + 0.41 + i * 0.138, 0.385 + random() * 0.039, chopZ - 0.41, 0.09, 0.52)
  const wood = new Batch()
  wood.pole(p.bark, 0, 0.206, 0, 0.15, 0.41)
  wood.pole(cut(), 0, 0.413, 0, 0.133, 0.013)
  const round = wood.finish(scene)
  round.position.set(chopX, bottom + 0.572, chopZ)
  const tool = new Batch()
  tool.stick(p.light, [0.051, 0.09, 0], [0.84, 0.18, 0], 0.029, 0.033)
  tool.box(p.iron, 0, 0.074, 0, 0.192, 0.136, 0.078)
  tool.box(p.fieldstone, 0, 0.017, 0, 0.216, 0.048, 0.044)
  const handle = tool.finish(scene)
  handle.position.set(chopX, bottom + 0.97, chopZ)
  const chipMatrix = new Matrix4()
  const splinters = new InstancedMesh(new BoxGeometry(0.042, 0.021, 0.034), p.light, 29)
  scene.add(splinters)
  splinters.frustumCulled = false
  b.box(p.dark, 7.92, 0.435, 1.18, 0.93, 0.091, 3.61)
  for (const v of [-1, 1]) b.box(p.dark, 7.95, 1.13, 1.18 + v * 1.77, 0.92, 1.44, 0.106)
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 16; i++) {
      const h = 0.56 + j * 0.19,
        zz = -0.4 + i * 0.207
      b.pole(p.rail, 7.98, h, zz, 0.11, 0.83, 0, half)
      b.pole(p.end, 8.39 + random() * 0.06, h, zz, 0.091, 0.058, 0, half)
    }
  b.box(p.dark, 7.97, 1.977, 1.18, 1.32, 0.086, 3.8, 0, 0, -0.16)
  b.box(p.snow, 7.97, 2.073, 1.18, 1.38, 0.133, 3.83, 0, 0, -0.16)
  for (const [lx, lz, ht] of [
    [-1.12, 7.93, 0.64],
    [-4.97, -1.67, 0.64],
    [2.11, 5.6, 0.46],
  ]) {
    const level = snow(lx, lz)
    b.pole(p.dark, lx, level + ht * 0.5, lz, 0.119, ht)
    b.pole(p.snow, lx, level + ht, lz, 0.144, 0.063)
    lantern(b, p, scene, lx, level + ht + 0.018, lz, true)
    grounds.add(lx, lz, 0.265, 0.265)
  }

  // Frost follows the grain, the nail heads and the narrow gaps between
  // the boards. Foot traffic leaves the center wet and comparatively bare.
  const decking = p.dark.clone()
  decking.outdoor = true
  decking.customize = (s) => {
    s.uniforms.rime = { value: p.snow.map }
    s.uniforms.pierX = { value: dockX }
    s.fragmentShader =
      'uniform sampler2D rime;uniform float pierX;\n' +
      s.fragmentShader
        .replace(
          '/*pigment*/',
          `
        vec2 board=vec2(worldSurface.x-pierX,-worldSurface.z-5.23);
        float joint=abs(fract(board.y/.198+.5)-.5);
        float end=smoothstep(.48,.88,abs(board.x));
        float seam=smoothstep(.32,.49,joint);
        float grainIce=texture(rime,board*vec2(.81,2.51)).r;
        float fleck=texture(rime,st*vec2(5.33,2.63)).r;
        float nail=1.-smoothstep(.008,.057,length(vec2(abs(board.x)-.836,.198*joint)));
        float frost=smoothstep(.52,.835,.31*end+.18*seam+.24*nail+.116*max(0.,1.-board.y)
             +.33*grainIce+.24*fleck+.055*sin(board.y*8.1+board.x*2.65));
        frost*=max(0.,worldNormal.y);
        diffuseColor.rgb*=.82+.097*cos(floor(board.y/.198+.5)*2.37)+.11*grainIce;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.69,.86)*(.41+fleck*.81),.92*frost);`,
        )
        .replace('float grain=roughness;', 'float grain=.616+.32*frost+.085*grainIce;')
        .replace(
          '/*response*/',
          `
          // Damp fibres reflect a broad strip of sky. Limit the specular
          // peak where the low moon grazes the boards, leaving the grain
          // and the steel nail heads visible along the length of the pier.
          float peak=max(lightSum.directSpecular.r,lightSum.directSpecular.b);
          lightSum.directSpecular/=1.+peak*(1.82+.89*frost+.54*fleck);
        `,
        )
  }
  for (let j = 0; j < 45; j++) {
    const zz = -5.23 - j * 0.198
    b.box(decking, dockX, 0.298, zz, 2.24 + random() * 0.036, 0.126, 0.19)
    for (const s of [-1, 1]) {
      b.pole(p.iron, dockX + s * 0.836, 0.365, zz, 0.012, 0.009)
      if (j % 3 === 0) b.pole(p.iron, dockX + s * 0.74, 0.365, zz, 0.008, 0.009)
    }
  }
  for (const end of [-1, 1]) {
    drift(b, p, dockX + end * 0.997, 0.362, -9.646, 8.969, 0.174, 0.078, half, 0, end)
    for (let j = 0; j < 8; j++)
      drift(
        b,
        p,
        dockX + end * 0.884,
        0.357,
        -5.9 - j * 1.011,
        0.544 + rand() * 0.531,
        0.144,
        0.032,
        half,
        0,
        j,
      )
    b.box(p.rail, dockX + 0.82 * end, 0.16, -9.6, 0.167, 0.173, 9)
    for (const zz of [-7.2, -9.96, -14]) {
      b.pole(p.rail, dockX + end, 0.301, zz, 0.105, 1.27)
      b.oval(p.snow, dockX + end, 0.939, zz, 0.129, 0.049, 0.131)
      if (zz === -14) lantern(b, p, scene, dockX + end, 0.948, zz, end === 1)
    }
    b.box(p.dark, dockX + end * 0.51, 0.509, -13.28, 0.133, 0.334, 0.32)
    b.add(new TorusGeometry(0.274, 0.031, 8, 20, Math.PI), p.iron, dockX + 1.166, 0.594, -12.65 + end * 0.328)
    b.pole(p.iron, dockX + 1.44, 0.221, -12.65 + end * 0.328, 0.031, 0.796)
  }
  for (let i = 0; i < 4; i++) b.board(p.ash, dockX, 0.695, -13.444 + 0.11 * i, 1.398, 0.082, 0.104, 0.011)
  const oak = new Batch()
  for (let i = 0; i < 22; i++) {
    const a = (tau * i) / 22
    oak.board(
      i % 3 ? p.ash : p.pine,
      0.199 * Math.sin(a),
      0.205,
      0.199 * Math.cos(a),
      0.056,
      0.41,
      0.02,
      0.002,
      a,
    )
  }
  oak.pole(p.smoked, 0, 0.015, 0, 0.191, 0.021, 0, 0, 0.191, 32)
  for (const y of [0.054, 0.344]) {
    oak.add(new CylinderGeometry(0.214, 0.214, 0.037, 48, 1, true), p.graphite, 0, y, 0)
    for (let i = 0; i < 11; i++)
      oak.oval(
        p.nickel,
        0.215 * Math.sin((tau * i) / 11),
        y,
        0.215 * Math.cos((tau * i) / 11),
        0.005,
        0.005,
        0.005,
        7,
      )
  }
  oak.add(new TorusGeometry(0.222, 0.007, 8, 38, Math.PI), p.iron, 0, 0.366, 0)
  oak.pole(p.smoked, 0, 0.585, 0, 0.018, 0.131, 0, half, 0.018, 24)
  const bucket = oak.finish(scene, false)
  const surface = new Mesh(
    new CircleGeometry(0.191, 48).rotateX(-half),
    new SurfaceMaterial({ color: 0x35465a, roughness: 0.075, metalness: 0.58 }),
  )
  bucket.add(surface)
  const structures = b.finish(scene)
  const boat = skiff(scene, p)
  return {
    boat,
    structures,
    kettle,
    lid,
    bow,
    liquid,
    bail,
    spoutTip,
    handle,
    bucket,
    update(s: Evening, t: number, wind: number, gesture?: Gesture) {
      const chop = gesture?.id === 'chop' ? 1 - gesture.progress : 0
      const filling = gesture?.id === 'water' ? gesture.progress : 0
      const reach = envelope(filling, 0.287, 0.688)
      const submerge = envelope((filling - 0.208) / 0.556, 0.39, 0.64)
      bucket.position.set(
        dockX - 0.72 - reach * 0.86,
        0.365 + 0.146 * reach - 0.708 * submerge,
        -10.48 - 0.175 * reach,
      )
      bucket.rotation.z = -0.78 * submerge
      surface.position.y = 0.072 + 0.284 * (filling ? Math.min(1, filling * 1.94) : s.water ? 1 : 0.29)
      surface.rotation.z = 0.72 * submerge
      surface.visible = !filling || filling > 0.33
      const amount = Math.min(1, s.fuel.pit / 14)
      ember.emissiveIntensity = amount * (6 + Math.sin(t * 4))
      pit(t, amount, wind)
      plume(t, 0.27 * amount, wind)
      pot(t, amount * 0.75 * Math.min(1, s.brew / 7))
      const phase = 1 - chop
      handle.rotation.z = chop > 0 ? -Math.sin(Math.min(1, phase * 2) * Math.PI) * 1.19 : 0
      handle.position.y = bottom + 0.97 + (chop > 0 ? Math.sin(Math.min(1, phase * 2) * Math.PI) * 0.84 : 0)
      round.scale.y = phase > 0.5 && chop > 0 ? Math.max(0.001, 1 - 2 * chop * 2) : 1
      splinters.visible = phase > 0.47 && chop > 0
      if (splinters.visible) {
        const f = phase - 0.47
        for (let i = 0; i < 29; i++) {
          const r = f * (1.3 + Math.sin(i) * 0.69)
          splinters.setMatrixAt(
            i,
            chipMatrix
              .makeRotationY(i + f * 6)
              .setPosition(
                chopX + Math.sin(i * 17) * r,
                bottom + 0.94 + f * (1.92 + Math.cos(i)) - 6 * f * f,
                chopZ + Math.cos(i * 17) * r,
              ),
          )
        }
        splinters.instanceMatrix.needsUpdate = true
      }
    },
  }
}
