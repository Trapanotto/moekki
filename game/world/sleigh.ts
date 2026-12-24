import {
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  SurfaceMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  smoothstep,
  type Scene,
} from '../engine/index.ts'
import { floor, type Grounds, type Point } from '../grounds.ts'
import { smooth } from '../gesture.ts'
import { course, hitch, seatHeight } from '../sleigh.ts'
import type { Weather } from '../weather.ts'
import { hands } from './hands.ts'
import { Batch, glow, half, painted, sequence, tau, type Mat, type Palette } from './kit.ts'
import { drift } from './porch.ts'
import { lantern } from './hearth.ts'
import { animal } from './reindeer.ts'
import type { MarkAnimal } from './snowprint.ts'

const gauge = 0.33
// Red felt with the woven bands of a blanket from the loom.
function plaid() {
  const rand = sequence(911)
  const map = painted(512, 512, (c) => {
    c.fillStyle = '#7d1f1c'
    c.fillRect(0, 0, 512, 512)
    const bands: [number, number, string][] = [
      [40, 26, '#e6d6b4'],
      [74, 7, '#23323f'],
      [150, 60, '#8f2a22'],
      [236, 9, '#d9a548'],
      [252, 34, '#23323f'],
      [292, 9, '#d9a548'],
      [398, 7, '#23323f'],
      [414, 26, '#e6d6b4'],
    ]
    for (const [y, h, color] of bands) {
      c.fillStyle = color
      c.fillRect(0, y, 512, h)
    }
    // Every pick of the weft has its own shade.
    for (let y = 0; y < 512; y += 2)
      for (let x = 0; x < 512; x += 4) {
        const k = rand()
        c.fillStyle = k > 0.5 ? `rgba(255,240,220,${0.13 * (k - 0.4)})` : `rgba(20,8,8,${0.3 * (0.6 - k)})`
        c.fillRect(x + (y & 2), y, 3, 1)
      }
  })
  map.anisotropy = 8
  return new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.004, roughness: 0.95, side: DoubleSide })
}
// Winter hide: grey tips over pale wool, lying one way.
function hide() {
  const rand = sequence(377)
  const map = painted(512, 512, (c) => {
    c.fillStyle = '#a89a88'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 15000; i++) {
      const x = 512 * rand(),
        y = 512 * rand(),
        l = 12 + 26 * rand(),
        k = rand()
      const patch = 0.5 + 0.5 * Math.sin(x * 0.0245 + 2 * Math.sin(y * 0.0123))
      const v = 86 + 60 * patch + 90 * k * k
      c.strokeStyle = `rgba(${v * 1.03},${v * 0.95},${v * 0.86},.5)`
      c.lineWidth = 0.8 + rand()
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 5 * (rand() - 0.5), y + l / 2, x + 12 * (rand() - 0.5), y + l)
      c.stroke()
    }
  })
  map.anisotropy = 8
  return new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.02, roughness: 1, side: DoubleSide })
}
// Cloth laid over a profile in the plane of travel. It sags between the
// knees and hangs down at both sides.
function cover(b: Batch, m: Mat, profile: [z: number, y: number][], wide: number, form: (across: number, along: number) => Point, repeat = 1) {
  const curve = new CatmullRomCurve3(profile.map(([z, y]) => new Vector3(0, y, z)))
  const g = new PlaneGeometry(1, 1, 36, 48)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = 2 * uv.getX(i) - 1,
      v = 1 - uv.getY(i)
    const at = curve.getPoint(v)
    const [dx, dy, dz] = form(u, v)
    position.setXYZ(i, (u * wide) / 2 + dx, at.y + dy, at.z + dz)
    uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat)
  }
  b.add(g.computeVertexNormals(), m, 0, 0, 0)
}

function carriage(p: Palette) {
  const root = new Group(),
    b = new Batch()
  const red = p.red.clone()
  red.color.set('#a5291f')
  red.roughness = 0.5
  const pale = p.ash
  for (const s of [-1, 1]) {
    const x = s * gauge
    // Steamed ash, straight on the snow and drawn up high in front.
    const line: [number, number][] = []
    for (let i = 0; i <= 10; i++) line.push([1.02 - i * 0.172, 0.05])
    for (let i = 1; i <= 14; i++) {
      const a = (i / 14) * 2.35
      line.push([-0.7 - 0.36 * Math.sin(a), 0.05 + 0.33 * (1 - Math.cos(a))])
    }
    for (let i = 1; i < line.length; i++) {
      const [z0, y0] = line[i - 1],
        [z1, y1] = line[i]
      const long = Math.hypot(z1 - z0, y1 - y0),
        tilt = Math.atan2(y1 - y0, -(z1 - z0))
      const n = [-Math.sin(tilt), -Math.cos(tilt)]
      b.board(pale, x, (y0 + y1) / 2, (z0 + z1) / 2, 0.052, 0.036, long + 0.012, 0.007, 0, tilt)
      b.board(p.nickel, x, (y0 + y1) / 2 + 0.021 * n[1], (z0 + z1) / 2 + 0.021 * n[0], 0.044, 0.006, long + 0.008, 0.001, 0, tilt)
    }
    for (const z of [0.72, 0.16, -0.42]) {
      b.stick(pale, [x, 0.06, z], [s * 0.3, 0.33, z], 0.021, 0.019, 12)
      b.stick(pale, [x, 0.08, z], [s * 0.12, 0.315, z], 0.012, 0.012, 8)
    }
    b.stick(pale, [s * 0.31, 0.33, 0.86], [s * 0.31, 0.33, -0.66], 0.021, 0.021, 12)
    // Sides of three boards that rise towards the back.
    for (let k = 0; k < 3; k++) {
      const y = 0.4 + 0.105 * k
      const front = -0.62 + 0.24 * k
      b.board(k === 2 ? red : pale, s * (0.352 + 0.014 * k), y, (0.72 + front) / 2, 0.017, 0.092, 0.72 - front, 0.005, 0, 0, -s * 0.13)
    }
    // The rail runs in one sweep from the runner tip to the backrest.
    const rail = new CatmullRomCurve3(
      ([
        [s * gauge, 0.6, -0.94],
        [s * 0.352, 0.545, -0.72],
        [s * 0.38, 0.56, -0.32],
        [s * 0.396, 0.68, 0.12],
        [s * 0.39, 0.86, 0.52],
        [s * 0.35, 1.06, 0.78],
      ] as Point[]).map((v) => new Vector3(...v)),
    )
    b.add(new TubeGeometry(rail, 44, 0.019, 10, false), red, 0, 0, 0)
    for (const [z, y] of [[-0.5, 0.548], [-0.05, 0.62], [0.36, 0.775]]) b.stick(pale, [s * 0.345, 0.36, z], [s * 0.388, y, z], 0.012, 0.011, 8)
  }
  for (const z of [0.72, 0.16, -0.42]) b.stick(pale, [-0.33, 0.325, z], [0.33, 0.325, z], 0.019, 0.019, 12)
  b.stick(pale, [-gauge, 0.6, -0.94], [gauge, 0.6, -0.94], 0.02, 0.02, 12)
  for (let i = 0; i < 7; i++) b.board(pale, -0.27 + 0.09 * i, 0.352, 0.08, 0.083, 0.016, 1.52, 0.004)
  // Backrest, a little reclined.
  for (let i = 0; i < 6; i++) {
    const x = -0.275 + 0.11 * i
    const tall = 0.72 + 0.075 * Math.cos((x / 0.3) * 1.35)
    b.board(pale, x, 0.36 + tall / 2, 0.715 + 0.105 * (tall / 2 / 0.4), 0.1, tall, 0.018, 0.005, 0, 0.13)
  }
  for (const y of [0.5, 0.9]) b.board(red, 0, y, 0.75 + 0.13 * (y - 0.36), 0.7, 0.06, 0.022, 0.006, 0, 0.13)
  b.board(pale, 0, 0.42, 0.37, 0.64, 0.13, 0.62, 0.02)
  const ragged = (u: number, v: number): Point => {
    const edge = smoothstep(Math.abs(u), 0.8, 1)
    return [edge * 0.03 * Math.sin(v * 31 + u), 0.012 * Math.sin(u * 7 + v * 13) - edge * 0.055, 0.008 * Math.sin(u * 19)]
  }
  cover(b, hide(), [[0.03, 0.3], [0.035, 0.46], [0.12, 0.525], [0.42, 0.52], [0.6, 0.56], [0.7, 0.8], [0.775, 1.1], [0.83, 1.14], [0.87, 1.02], [0.86, 0.72]], 0.67, ragged)
  b.finish(root)
  // The blanket hangs over the rail until somebody sits under it.
  const wrap = plaid()
  cover(b, wrap, [[-0.18, 0.46], [-0.19, 0.55], [-0.02, 0.565], [0.2, 0.57], [0.36, 0.565]], 0.6, (u, v) => [0.004 * Math.sin(v * 30), 0.012 * Math.sin(u * 4) * Math.sin(v * 5), 0.02 * Math.sin(u * 5)])
  const spare = b.finish(root)
  const legs = (u: number, v: number): Point => {
    const knees = 0.075 * Math.cos(u * tau * 0.98) * -smooth(0.1, 0.45, v) * (1 - smooth(0.85, 1, v))
    const side = smoothstep(Math.abs(u), 0.66, 1)
    const crease = 0.009 * Math.sin(u * 9 + v * 11) + 0.006 * Math.sin(u * 23 - v * 17)
    return [-u * side * 0.03, knees + crease - 0.17 * side, 0.014 * Math.sin(u * 7)]
  }
  cover(b, wrap, [[0.46, 0.79], [0.3, 0.755], [0.08, 0.735], [-0.16, 0.77], [-0.34, 0.74], [-0.5, 0.6], [-0.62, 0.46], [-0.72, 0.41]], 0.79, legs)
  const lap = b.finish(root)
  lap.visible = false
  return { root, spare, lap }
}

// Collar, girth and halter follow the joints of the animal.
function harness(parent: Group, p: Palette) {
  const strap = p.graphite.clone()
  strap.color.set('#2a1a12')
  strap.roughness = 0.6
  strap.metalness = 0
  const felt = p.fabric.clone()
  felt.color.set('#b3271d')
  const trim = p.fabric.clone()
  trim.color.set('#e0b04a')
  const b = new Batch()
  const band = (m: Mat, x: number, y: number, tall: number, wide: number, thick: number, flat: number, tilt = 0) => {
    const g = new TorusGeometry(1, 0.08, 10, 56)
    const { position } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i),
        c = position.getY(i),
        r = Math.hypot(a, c)
      const out = (r - 1) / 0.08
      position.setXYZ(i, (position.getZ(i) / 0.08) * flat, (c / r) * (tall + out * thick), (a / r) * (wide + out * thick))
    }
    b.add(g.computeVertexNormals(), m, x, y, 0, 0, 0, tilt)
  }
  band(felt, 0.4, 0.03, 0.355, 0.262, 0.024, 0.052, -0.16)
  band(trim, 0.4, 0.03, 0.371, 0.278, 0.014, 0.012, -0.16)
  band(strap, 0.03, -0.012, 0.296, 0.252, 0.009, 0.026)
  // Bells across the chest and one above the withers.
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.34
    b.oval(p.brass, 0.45 - 0.05 * Math.cos(a), 0.03 - 0.385 * Math.cos(a), 0.292 * Math.sin(a), 0.021, 0.021, 0.021, 14)
  }
  for (const s of [-1, 1]) {
    b.stick(strap, [0.4, 0.05, s * 0.272], [0.03, 0.02, s * 0.28], 0.011, 0.011, 8)
    b.pole(p.brass, 0.03, 0.02, s * 0.288, 0.026, 0.012, half, 0, 0.026, 16)
  }
  const chest = new Group(),
    neck = new Group(),
    head = new Group()
  parent.add(chest)
  chest.add(neck)
  neck.add(head)
  b.finish(chest)
  band(felt, 0.2, -0.078, 0.101, 0.096, 0.006, 0.013, -0.2)
  band(felt, 0.015, -0.03, 0.182, 0.142, 0.006, 0.013, 0.1)
  for (const s of [-1, 1]) {
    b.stick(felt, [0.2, -0.078, s * 0.1], [0.02, -0.05, s * 0.143], 0.009, 0.009, 8)
    b.oval(p.brass, 0.2, -0.085, s * 0.106, 0.016, 0.016, 0.008, 12)
  }
  b.finish(head)
  return { chest, neck, head, strap }
}

export function sleighRide(scene: Scene, p: Palette, grounds: Grounds) {
  const born = course(0)
  const deer = animal(scene, grounds, false, born, 60)
  const { root, spare, lap } = carriage(p)
  scene.add(root)
  const tack = harness(deer.mesh as unknown as Group, p)
  const box = { x: 0, z: 0, w: 1, d: 1 }
  grounds.solids.push(box)
  // Shafts of birch from the collar to the sleigh, and two reins.
  const links = 9
  const poles = new InstancedMesh(new CylinderGeometry(1, 1, 1, 10), p.ash, 2)
  const reins = new InstancedMesh(new CylinderGeometry(1, 1, 1, 6), tack.strap, 2 * links)
  for (const m of [poles, reins]) {
    m.frustumCulled = false
    m.castShadow = true
    scene.add(m)
  }
  const matrix = new Matrix4()
  const span = (mesh: InstancedMesh, i: number, a: Vector3, b: Vector3, r: number) => {
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z
    const long = Math.hypot(x, y, z) || 1e-4,
      flat = Math.hypot(x, z) || 1e-4
    // Two directions across the line.
    const ux = -z / flat,
      uz = x / flat
    const wx = (-uz * y) / long,
      wy = (uz * x - ux * z) / long,
      wz = (ux * y) / long
    const e = matrix.elements
    e.set([ux * r, 0, uz * r, 0, x, y, z, 0, wx * r, wy * r, wz * r, 0, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 1])
    mesh.setMatrixAt(i, matrix)
  }
  const rider = new Group()
  rider.position.set(0, seatHeight, 0.3)
  rider.visible = false
  root.add(rider)
  const { left, right } = hands(rider, p)
  for (const g of [rider, lap]) g.traverse((o) => o.layers.set(1))
  // The stop: a post with a lantern and a board that says what waits here.
  {
    const b = new Batch()
    const stop = course(-hitch - 0.4)
    const side = 2.1
    const x = stop.x - side * Math.sin(stop.yaw),
      z = stop.z - side * Math.cos(stop.yaw),
      y = floor(x, z)
    const post = p.ash.clone()
    post.color.set('#6f655b')
    b.pole(post, x, y + 0.95, z, 0.06, 2.3, 0, 0, 0.052, 14)
    // Snow has blown up around its foot.
    drift(b, p, x, y - 0.03, z, 0.86, 0.34, 0.16, stop.yaw + 0.6, 0, 4)
    lantern(b, p, scene, x, y + 2.08, z, true)
    glow(scene, x, y + 2.27, z, 1.7, 0.34)
    const board = painted(768, 256, (c) => {
      c.fillStyle = '#7b2a20'
      c.fillRect(0, 0, 768, 256)
      c.strokeStyle = '#ecd9ae'
      c.lineWidth = 9
      c.strokeRect(20, 20, 728, 216)
      c.fillStyle = '#f3e4bf'
      c.textAlign = 'center'
      c.font = '700 92px Georgia'
      c.fillText('POROAJELU', 384, 122, 670)
      c.font = 'italic 54px Georgia'
      c.fillText('Tähti odottaa', 384, 196, 640)
    })
    board.anisotropy = 8
    const paint = new SurfaceMaterial({ map: board, roughness: 0.7 })
    const face = stop.yaw + half
    // A board on either side of the post.
    for (const s of [0, Math.PI]) {
      const out = (d: number) => [x + d * Math.sin(face + s), z + d * Math.cos(face + s)] as const
      const [bx, bz] = out(0.072),
        [px, pz] = out(0.087)
      b.board(p.dark, bx, y + 1.62, bz, 1.02, 0.36, 0.026, 0.008, face + s)
      b.add(new PlaneGeometry(1, 0.334), paint, px, y + 1.62, pz, 0, face + s)
    }
    b.oval(p.snow, x, y + 1.812, z, 0.1, 0.03, 0.1, 12)
    b.finish(scene)
    grounds.scatter(x, z, 0.2).post = true
  }
  const eyes = new Vector3(),
    grip = new Vector3(),
    bit = new Vector3(),
    from = new Vector3(),
    to = new Vector3()
  let last = 0,
    pause = 40,
    seated = 0,
    along = 0
  return (t: number, dt: number, viewer: Vector3, weather: Weather, distance: number, riding: boolean, photo: boolean, mark?: MarkAnimal, treat = 0) => {
    const speed = dt > 0 ? Math.min(6, Math.max(0, distance - last) / dt) : 0
    last = distance
    along += (speed - along) * (1 - Math.exp(-dt * 9))
    const front = course(distance),
      back = course(distance - hitch)
    box.x = back.x
    box.z = back.z
    const range = Math.hypot(viewer.x - back.x, viewer.z - back.z)
    const near = range < 60
    root.visible = poles.visible = near
    reins.visible = range < 30
    // Between two rounds she scrapes for lichen, looks up and scrapes again.
    if (along > 0.05 || riding) pause = 4 + 5 * Math.random()
    else pause = pause < 0.1 ? 16 + 10 * Math.random() : pause - dt
    seated = riding ? seated + dt : 0
    deer(t, dt, viewer, weather.wind, {
      animals: [front, back],
      distance,
      speed: along,
      pause: along > 0.05 || riding || treat ? 0 : pause,
      attention: riding ? 0 : treat ? 1 : 0.7 * (1 - smoothstep(range, 3, 6)),
      resting: 0,
      // She bends down to the hand and chews for a while.
      offer: smooth(0, 0.7, treat) * smooth(0, 0.9, 6 - treat) * (0.55 + 0.45 * smooth(3.4, 4.6, treat)),
      run: smoothstep(along, 1.4, 2.8),
      at: course,
    }, mark)
    if (!near) return
    const [body, neck, head] = deer.joints
    for (const [to, joint] of [[tack.chest, body], [tack.neck, neck], [tack.head, head]] as const) {
      to.position.copy(joint.position)
      const { x, y, z, order } = joint.rotation
      to.rotation.set(x, y, z, order)
    }
    // Lay the runners on the snow.
    const c = Math.cos(back.yaw),
      s = Math.sin(back.yaw)
    const high = floor(back.x + 0.6 * c, back.z - 0.6 * s),
      low = floor(back.x - 0.8 * c, back.z + 0.8 * s)
    const jolt = Math.min(1, along / 3)
    root.position.set(back.x, (high * 0.8 + low * 0.6) / 1.4 - 0.02, back.z)
    root.rotation.set(Math.atan((high - low) / 1.4) + 0.006 * jolt * Math.sin(distance * 3.1), back.yaw - half, 0.009 * jolt * Math.sin(distance * 1.7), 'YXZ')
    const settled = smooth(0.3, 0.8, seated)
    lap.visible = riding && !photo
    spare.visible = !lap.visible
    rider.visible = settled > 0 && !photo
    root.updateWorldMatrix(true, true)
    deer.mesh.updateWorldMatrix(true, true)
    const beat = 0.012 * jolt * Math.sin(distance * 6.7)
    if (rider.visible) {
      const y = -0.29 - 0.3 * (1 - settled) + beat
      left.elbowOffset.set(-0.02, 0, 0.05)
      right.elbowOffset.set(0.02, 0, 0.05)
      left.hold([-0.115, y, -0.42], [0.25, 0, -half], 0.04, 0.1, 0, 1, 'lever', 0.955)
      right.hold([0.115, y, -0.42], [0.25, 0, half], 0.04, 0.1, 0, 1, 'lever', 0.955)
    }
    for (let i = 0; i < 2; i++) {
      const d = i ? 1 : -1
      // Left and right of the animal are +z and -z of her own axes.
      tack.chest.localToWorld(from.set(0.3, -0.02, d * 0.285))
      root.localToWorld(to.set(d * gauge, 0.56, -0.92))
      span(poles, i, from, to, 0.019)
      if (!reins.visible) continue
      tack.head.localToWorld(bit.set(0.2, -0.085, d * 0.112))
      if (rider.visible) root.localToWorld(grip.set(d * 0.078, seatHeight - 0.3 + beat, -0.135))
      else root.localToWorld(grip.set(d * 0.05, 0.615, -0.94))
      tack.chest.localToWorld(eyes.set(0.36, 0.33, d * 0.13))
      from.copy(bit)
      for (let k = 1; k <= links; k++) {
        const first = k <= 3
        const u = first ? k / 3 : (k - 3) / (links - 3)
        const a = first ? bit : eyes,
          b = first ? eyes : grip
        const sag = 4 * u * (1 - u) * (first ? 0.03 : 0.07 + 0.02 * Math.sin(distance * 6.7))
        // Clear of the mane on the way to the collar.
        const bulge = first ? 4 * u * (1 - u) * 0.075 * d : 0
        to.set(a.x + (b.x - a.x) * u + bulge * Math.sin(front.yaw), a.y + (b.y - a.y) * u - sag, a.z + (b.z - a.z) * u + bulge * Math.cos(front.yaw))
        span(reins, i * links + k - 1, from, to, 0.0055)
        from.copy(to)
      }
    }
    poles.instanceMatrix.needsUpdate = reins.instanceMatrix.needsUpdate = true
  }
}
