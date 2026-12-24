import {
  Group,
  Mesh,
  PlaneGeometry,
  Quaternion,
  SurfaceMaterial,
  Vector3,
  type Scene,
  type PerspectiveCamera,
} from '../engine/index.ts'
import { smooth } from '../gesture.ts'
import { homes, type Point } from '../grounds.ts'
import { Batch, painted, sequence, half, tau, type Palette } from './kit.ts'
import { dressHands, fingerShape, hands, palmShape, prepareBareHands, type HandMaps } from './hands.ts'
import { approachGrip } from './grasp.ts'

const top = homes.cabin.floor + 0.767
export const gloveTarget: Point = [5.738, top + 0.037, 2.334]

// The two UV islands wrap around the finger and the palm respectively.
// A nail lives on the distal phalanx itself, so follows every intermediate
// finger pose. The rack prepares one layer at a time as the player
// approaches the cottage, before the first interaction.
export function skin(digit: boolean) {
  const random = sequence(digit ? 123 : 3487)
  const w = 512,
    h = 640
  return painted(w, h, (c) => {
    const base = c.createLinearGradient(0, 0, w, 0)
    for (const [u, colour] of [
      [0, '#b47b6a'],
      [0.25, '#d89a7e'],
      [0.54, '#bb7a67'],
      [0.75, '#e7ac90'],
      [1, '#b47b6a'],
    ] as const)
      base.addColorStop(u, colour)
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    function blush(x: number, y: number, r: number, colour: string) {
      const fade = c.createRadialGradient(x, y, 0, x, y, r)
      fade.addColorStop(0, colour)
      fade.addColorStop(1, colour.slice(0, 7) + '00')
      c.fillStyle = fade
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    function line(x: number, y: number, dx: number, dy: number, curve: number, color: string, width: number) {
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(
        x + 0.29 * dx,
        y + 0.19 * dy + curve,
        x + 0.58 * dx,
        y + 0.79 * dy + curve,
        x + dx,
        y + dy,
      )
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
    c.lineCap = 'round'
    if (digit) {
      for (const y of [273, 466, 578]) {
        blush(125, y, 105, '#a6444075')
        blush(386, y, 138, '#e66b5948')
        if (y > 488) continue
        for (const x of [128, 384])
          for (let i = -3; i <= 3; i++) {
            const left = x - 70 + random() * 47,
              py = y + i * 6,
              width = 71 + random() * 52
            line(left, py, width, 4, 4, '#7d392645', 1.5)
            line(left, py + 2, width, 3, 5, '#fff2d836', 1.4)
          }
      }
      for (let i = 0; i < 16; i++) {
        c.beginPath()
        c.ellipse(384, 546, 19 + i * 5, 14 + i * 4, 0.11, 0, tau)
        c.strokeStyle = '#632e211f'
        c.lineWidth = 1.1
        c.stroke()
      }
      const nail = new Path2D('M72 557 Q61 486 127 488 Q195 489 183 557 L178 592 Q129 607 79 591 Z')
      const shell = c.createLinearGradient(70, 0, 187, 0)
      for (const [u, col] of [
        [0, '#bd7464'],
        [0.21, '#e5b3a0'],
        [0.51, '#ecb6a5'],
        [0.9, '#cb8979'],
        [1, '#ae6055'],
      ] as const)
        shell.addColorStop(u, col)
      c.fillStyle = shell
      c.strokeStyle = '#8c5045'
      c.lineWidth = 6
      c.stroke(nail)
      c.fill(nail)
      line(86, 589, 83, 0, 9, '#fae4c7', 9)
      line(95, 504, 65, 0, -12, '#f8ddc784', 12)
      line(96, 518, -3, 53, -4, '#fff9d882', 5)
      for (let j = 0; j < 28; j++)
        line(83 + j * 3, 509 + random() * 9, random() * 4 - 2, 62, random() * 6, '#fff4d62e', 1)
      for (let i = 0; i < 32; i++)
        line(
          54 + random() * 138,
          62 + random() * 139,
          random() * 16 - 8,
          19 + random() * 17,
          6,
          '#69372443',
          1,
        )
    } else {
      for (const [i, x] of [58, 102, 148, 186].entries()) {
        blush(x, 527 - i * 5, 49, '#ab382a96')
        for (let j = 0; j < 7; j++) {
          const px = x - 19 + random() * 7,
            py = 506 + j * 5 + random() * 3
          line(px, py, 19 + random() * 17, random() * 4, 6, '#6b322e40', 1.1)
          line(px, py + 2, 17 + random() * 16, random() * 4, 6, '#ffe4c83b', 1)
        }
        line(x, 496, (124 - x) * 0.65, -269, 34, '#ffe9c344', 9)
        line(x + 6, 491, (126 - x) * 0.66, -252, 34, '#85392332', 7)
      }
      line(64, 133, 79, 261, 23, '#477e832c', 8)
      line(164, 178, -28, 207, 12, '#56817c2d', 7)
      line(134, 350, 51, 112, 34, '#47695925', 4)
      line(75, 141, 13, 87, 8, '#454c4922', 5)
      for (let i = 0; i < 78; i++) {
        const x = 71 + random() * 121,
          y = 79 + random() * 331
        line(x, y, 9 * random(), 24 * random(), -1, '#5d322e40', 0.9)
        blush(x, y, 1 + random() * 3, '#83442c63')
      }
      blush(340, 392, 89, '#ce58426e')
      blush(423, 259, 87, '#ee75674d')
      for (const [x, y, dx, dy, k] of [
        [313, 482, 126, 13, -28],
        [345, 431, 104, 16, -8],
        [309, 232, 86, 194, -46],
        [330, 212, 123, -3, -15],
      ]) {
        line(x, y, dx, dy, k, '#7f41304f', 3)
        line(x, y + 3, dx, dy, k, '#ffeacf52', 2)
      }
    }
    // A small tile avoids reading a full canvas back from the GPU.
    const pores = document.createElement('canvas')
    pores.width = 109
    pores.height = 127
    const ctx = pores.getContext('2d')!
    const pixels = ctx.createImageData(pores.width, pores.height)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const tone = random() < 0.54 ? 255 : 0
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = tone
      pixels.data[i + 3] = random() * random() * 24
    }
    ctx.putImageData(pixels, 0, 0)
    c.fillStyle = c.createPattern(pores, 'repeat')!
    c.fillRect(0, 0, w, h)
  })
}

// Worn gloves preserve their leather cutting patterns when folded. Press
// the padding flat on the tray, tuck in the thumbs and stagger the cuffs.
function foldedPair(scene: Scene, p: Palette) {
  const pair = new Group()
  scene.add(pair)
  const shell = new SurfaceMaterial({
    map: p.leather,
    bumpMap: p.leather,
    bumpScale: 0.00041,
    roughness: 0.58,
  })
  const fingers = new SurfaceMaterial({
    map: p.fingertip,
    bumpMap: p.fingertip,
    bumpScale: 0.00041,
    roughness: 0.58,
  })
  const b = new Batch()
  b.add(palmShape(), shell, 0, 0, 0)
  for (let i = 0; i < 5; i++) {
    const g = fingerShape(i, i === 4 ? 0.41 : 0.94 - 0.019 * i)
    const v = g.attributes.position
    for (let j = 0; j < v.count; j++) {
      const t = 1 - g.attributes.uv.getY(j)
      // Cloth lying on a surface, with an empty, slightly curved tip.
      v.setXYZ(j, v.getX(j) + t * t * (i === 4 ? 0.045 : 0.024), v.getY(j), v.getZ(j))
    }
    b.add(g.computeVertexNormals(), fingers, 0, 0, 0)
  }
  const leather = b.finish(new Group(), false)
  b.oval(p.dark, 0, 0.017, 0.098, 0.035, 0.009, 0.005, 16)
  b.oval(p.linenDark, 0, 0.018, 0.101, 0.031, 0.007, 0.003, 16)
  b.oval(p.dark, 0, 0.018, 0.103, 0.027, 0.004, 0.002, 16)
  b.oval(p.brass, 0.024, 0.031, 0.073, 0.005, 0.002, 0.005, 12)
  const trim = b.finish(new Group(), false)
  for (const side of [-1, 1]) {
    const glove = new Group()
    const pad = new Group()
    pair.add(glove)
    glove.add(pad)
    glove.rotation.y = side * 0.122
    glove.position.set(side * 0.011, side < 0 ? 0.004 : 0.024, side * 0.023)
    pad.scale.set(0.355 * side, 0.95, 1)
    pad.rotation.z = side * half
    for (const [source, parent] of [
      [leather, pad],
      [trim, glove],
    ]) {
      for (const o of source.children)
        if (o instanceof Mesh) {
          const part = new Mesh(o.geometry, o.material)
          part.receiveShadow = o.receiveShadow
          parent.add(part)
        }
    }
  }
  return pair
}

export function gloveRack(scene: Scene, p: Palette, camera: PerspectiveCamera) {
  const b = new Batch()
  const [x, , z] = gloveTarget
  b.board(p.rail, x, top + 0.006, z, 0.151, 0.012, 0.289, 0.005)
  b.board(p.linenDark, x, top + 0.013, z, 0.141, 0.004, 0.277, 0.001)
  const label = painted(256, 64, (c) => {
    c.fillStyle = '#bf9d75'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = c.strokeStyle = '#412618'
    c.lineWidth = 3
    c.strokeRect(6, 6, 244, 52)
    c.font = 'bold 32px Georgia'
    c.textAlign = 'center'
    c.fillText('KÄSINEET', 128, 44)
  })
  b.add(
    new PlaneGeometry(0.107, 0.026),
    new SurfaceMaterial({ map: label }),
    x,
    top + 0.0155,
    z - 0.111,
    -half,
    Math.PI,
  )
  for (const sign of [-1, 1]) {
    b.board(p.smokedLight, x + 0.074 * sign, top + 0.013, z, 0.007, 0.018, 0.292, 0.003)
    b.board(p.smoked, x, top + 0.013, z + 0.142 * sign, 0.143, 0.018, 0.007, 0.003)
    b.oval(p.brass, x + 0.058 * sign, top + 0.013, z - 0.146, 0.003, 0.003, 0.001, 8)
  }
  b.finish(scene)
  let pair: Group | undefined
  const rig = new Group()
  rig.scale.setScalar(0.43)
  camera.add(rig)
  const { left, right } = hands(rig, p)
  rig.traverse((node) => node.layers.set(1))
  rig.visible = false
  const destination = new Vector3(x, top + 0.015, z)
  const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
  let maps: HandMaps | undefined
  let palm: HandMaps['palm'] | undefined
  let ready = false
  let prep: ReturnType<typeof prepareBareHands> | undefined
  const stage = () => {
    if (!palm) palm = skin(false)
    else if (!maps) maps = { palm, fingers: skin(true) }
    else if (!pair) {
      pair = foldedPair(scene, p)
      pair.visible = false
    } else {
      prep ??= prepareBareHands(p, maps)
      ready = !!prep.next().done
    }
  }
  return (off: boolean, progress?: number, photo = false) => {
    // Stage on separate frames in the room. A restored save can already
    // have the gloves on the tray and needs the full set immediately.
    if (!ready) {
      if (off) while (!ready) stage()
      else if (progress !== undefined || camera.position.distanceTo(destination) < 3.6) stage()
    }
    dressHands(p, off ? maps : undefined)
    rig.visible = !!pair && progress !== undefined && !photo
    if (!pair) return
    pair.visible = off
    pair.position.copy(destination)
    pair.rotation.set(0, Math.PI, 0)
    pair.scale.setScalar(1)
    if (progress === undefined || photo) return
    const removing = progress < 0.4 ? !off : off
    const u = removing ? progress : 1 - progress
    const split = removing ? 0.4 : 0.6
    if (!off) {
      // Pinch the opposite cuff and pull. The swap itself happens under
      // the lower picture edge, never on a visible finger.
      const t = u / split
      const up = smooth(0, 0.33, t) * (1 - smooth(0.62, 0.99, t))
      const tug = smooth(0.24, 0.62, t)
      right.hold(
        [0.052 + 0.069 * tug, -0.57 + 0.438 * up, -0.477],
        [0.21, -0.39, 0.995 + 0.21 * tug],
        0.72 - 0.28 * tug,
        0.54,
      )
      left.hold(
        [-0.167 + 0.207 * up - 0.033 * tug, -0.59 + 0.439 * up, -0.364 + 0.018 * tug],
        [0.08, 0.49, -0.61],
        0.606 - 0.529 * tug,
        0.18,
      )
      return
    }
    const t = (u - split) / (1 - split)
    const slide = smooth(0.018, 0.654, t),
      retreat = smooth(0.643, 0.984, t)
    const start = camera.localToWorld(new Vector3(0, -0.248, -0.153))
    pair.position.copy(start).lerp(destination, slide)
    pair.position.y += 0.113 * 4 * slide * (1 - slide)
    pair.scale.setScalar(0.43 + 0.57 * slide)
    pair.quaternion.slerpQuaternions(camera.quaternion, flat, slide)
    for (const side of [-1, 1]) {
      const hand = side < 0 ? left : right
      const grip = rig.worldToLocal(pair.localToWorld(new Vector3(side * 0.069, 0.038, side * 0.036)))
      const path = approachGrip(grip, side, 1 - retreat, true)
      hand.hold(
        path.point.toArray(),
        [0.34, -side * 0.184, side * 0.48],
        0.292 + 0.383 * smooth(0.55, 0.801, t),
        0.284,
        0,
        path.depth,
        undefined,
        pair.scale.x,
      )
    }
  }
}
