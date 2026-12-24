import { streetTargets, visiting, within } from '../interiors.ts'
import { smooth } from '../gesture.ts'
import {
  Color,
  DoubleSide,
  Group,
  PlaneGeometry,
  SurfaceMaterial,
  Quaternion,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from '../engine/index.ts'
import type { Evening } from '../evening.ts'
import type { View } from './scene.ts'
import { type FocusTarget, type Grounds, floor, deckHeight, clamp, himmeliTarget, type Point } from '../grounds.ts'
import { outward, plans } from '../interiors.ts'
import { sill } from '../village.ts'
import { Stay, passing, points, type Pass } from '../life.ts'
import { Batch, type Palette, plain, light, sequence } from './kit.ts'
import { coffee, bucket, firewood } from './carry.ts'
import { stormlight } from './stormlight.ts'
import { vapor } from './hearth.ts'
import { modelLift, modelOrigin, orientVessel } from '../physics.ts'
import { gloveRack, gloveTarget } from './gloves.ts'
import { trackedSnow } from './thaw.ts'
import { spills } from './spills.ts'
import { Liquid } from '../liquid.ts'
import type { Grip } from '../grasp.ts'
import { alignGrip } from './grasp.ts'
import { forestCabin } from '../region.ts'
import { restPose, restScale, restRotation } from './carry.ts'
import { hands, knit, reachingHand } from './hands.ts'
import { snowballs } from './snowballs.ts'
import { snowman } from './snowman.ts'
import { pressing, throwing } from '../snowball.ts'
import { parcels } from './freight.ts'
import { Step, errands, freight } from '../errands.ts'
import { himmeli } from './himmeli.ts'
import { carving, porridge, tonttu } from './tonttu.ts'
import { kick, kickSled, lacquer } from './kicksled.ts'
import { wilderness, cabinBedTarget, cabinBookTarget, cabinDoorTarget, cabinPotTarget } from './wilderness.ts'
import { keepsakes, drawerTarget, drawerTargetOpen, cupboardTarget, cupboardTargetOpen } from './keepsakes.ts'
import { lumilyhty } from './lumilyhty.ts'
import { settledSnow } from './snowbanks.ts'
import { carried, lifting } from '../timber.ts'
import { track } from './snowfield.ts'

// Where the snow under a ski is measured, from tail to tip.
const ripples = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1]
const ripplePower = ripples.reduce((n, k) => n + k * k, 0)
export function belongings(scene: Scene, camera: PerspectiveCamera, p: Palette, world: Grounds) {
  const rack = gloveRack(scene, p, camera)
  const boots = trackedSnow(scene)
  const wet = spills(scene)
  const reach = reachingHand(camera, p)
  const releaseRotation = new Quaternion()
  const liquids = { coffee: new Liquid('coffee'), water: new Liquid('water') }
  const room = keepsakes(scene, p, world)
  const forest = wilderness(scene, p, world)
  const lumi = lumilyhty(scene, p, world)
  const entrance: FocusTarget = { id: 'door', pos: cabinDoorTarget(false), half: [0.65, 1.06, 0.06] }
  const drawer: FocusTarget = { id: 'drawer', pos: drawerTarget, half: [0.34, 0.116, 0.114] }
  const cupboard: FocusTarget = { id: 'cupboard', pos: cupboardTarget, half: [0.24, 0.35, 0.1] }
  const targets: FocusTarget[] = [
    ...points,
    drawer,
    cupboard,
    { id: 'gloves', pos: gloveTarget, half: [0.082, 0.059, 0.155], range: 1.9 },
    entrance,
    lumi.target,
    { id: 'refuge', pos: cabinBedTarget, half: [0.51, 0.242, 1.13] },
    { id: 'tea', pos: cabinPotTarget, half: [0.17, 0.14, 0.17] },
    { id: 'hutbook', pos: cabinBookTarget, half: [0.2, 0.05, 0.17] },
  ]
  const base = new Group()
  scene.add(base)
  const cup = coffee(base, p),
    pail = bucket(base, p),
    lamp = stormlight(base, p)
  const places = { coffee: cup.cup, water: pail.body, wood: firewood(base, p), lamp: lamp.body }
  const oil = light(scene, 0, 0, 0, 0, 3.5, 0xff993e)
  const cookware = new Batch()
  let lastStay: Stay | undefined
  cookware.turn(
    p.blue,
    0,
    0,
    0,
    [
      [0, 0],
      [0.113, 0],
      [0.134, 0.02],
      [0.14, 0.133],
      [0.146, 0.137],
      [0.146, 0.145],
      [0.127, 0.145],
      [0.126, 0.021],
      [0, 0.021],
    ],
    44,
  )
  cookware.turn(
    p.enamel,
    0,
    0.135,
    0,
    [
      [0.141, 0],
      [0.148, 0.003],
      [0.148, 0.009],
      [0.125, 0.009],
      [0.125, 0.002],
    ],
    48,
  )
  for (const sign of [-1, 1]) {
    for (const z of [-0.047, 0.047])
      cookware.stick(p.graphite, [sign * 0.132, 0.098, z], [sign * 0.176, 0.112, z], 0.009)
    cookware.stick(p.smoked, [sign * 0.176, 0.112, -0.057], [sign * 0.176, 0.112, 0.057], 0.014)
  }
  const pot = cookware.finish(scene)
  pot.position.set(2.182, 1.548, -1.623)
  const ladle = new Batch()
  ladle.oval(p.ash, 0, 0, 0, 0.021, 0.032, 0.006, 14)
  ladle.stick(p.ash, [0, 0.021, 0], [0.07, 0.251, 0.142], 0.007)
  ladle.stick(p.smoked, [0.065, 0.232, 0.13], [0.067, 0.238, 0.134], 0.008)
  const spoon = ladle.finish(pot, false)
  let flow = 0,
    swirl = 0
  const recipes = [0, 1].map((fish) => {
    const soup = new Batch(),
      rnd = sequence(958),
      cream = plain(fish ? '#f2c87f' : '#d4af78')
    soup.pole(cream, 0, 0.105, 0, 0.124, 0.006, 0, 0, 0.124, 40)
    const colors = (
      fish ? ['#fc944c', '#fff3c2', '#cf752e', '#547341'] : ['#f2d9b1', '#caa77c', '#a75d35', '#933647']
    ).map(plain)
    for (let i = 0; i < 86; i++) {
      const r = Math.sqrt(rnd()) * 0.114,
        a = rnd() * 6.28,
        w = (0.003 + rnd() ** 3 * 0.009) * (fish ? 1 : 0.65)
      soup.oval(colors[i % 4], r * Math.cos(a), 0.109, r * Math.sin(a), w, w * 0.51, w * 0.73, 6)
    }
    return soup.finish(pot, false)
  })
  const steam = vapor(pot, [0, 0.13, 0], 0.195, 0.26, 0xffeddb)
  const shoeKit = (['shoe', 'ski', 'kick'] as const).map((gear) =>
    [-1, 1].map((sign) => {
      const b = new Batch()
      if (gear === 'ski') {
        b.board(p.red, 0, 0.022, 0, 0.08, 0.035, 1.68, 0.014)
        for (const j of [-1, 1]) b.board(p.ash, j * 0.024, 0.04, 0, 0.005, 0.004, 1.664)
        // One bent strip, laid down in slices too fine to see.
        for (let i = 0; i < 26; i++) {
          const j = i / 5
          const ang = 0.084 + 0.12 * j
          b.board(
            p.red,
            0,
            0.025 + 0.0025 * j * j,
            -0.83 - 0.04 * j,
            0.079 - j * 0.005,
            0.031,
            0.055,
            0.009,
            0,
            ang,
          )
        }
        b.board(p.nickel, 0, 0.053, -0.168, 0.064, 0.037, 0.089, 0.009)
        b.board(p.graphite, 0, 0.052, 0.116, 0.068, 0.019, 0.133)
      } else if (gear === 'shoe') {
        const point = (j: number): [number, number, number] => [
          0.113 * Math.cos((j * Math.PI) / 12),
          0.025 + 0.048 * Math.max(0, -Math.sin((j * Math.PI) / 12)) ** 5,
          0.389 * Math.sin((j * Math.PI) / 12),
        ]
        for (let j = 0; j < 24; j++) {
          b.stick(p.ash, point(j), point(j + 1), 0.012)
          b.stick(p.rail, point(j), point(17 - j), 0.003)
        }
        for (let j = 6; j < 18; j++) b.stick(p.rail, point(j), point(12 - j), 0.003)
        b.board(p.smoked, 0, 0.037, 0, 0.139, 0.023, 0.24)
      }
      b.oval(p.linenDark, 0, 0.105, -0.043, 0.072, 0.076, 0.158, 12)
      b.oval(p.graphite, 0, 0.069, -0.043, 0.074, 0.032, 0.164, 14)
      b.oval(p.smoked, 0, 0.16, 0.023, 0.074, 0.119, 0.082, 12)
      for (let i = 0; i < 4; i++)
        b.stick(p.ash, [-0.051, 0.169, -0.108 + 0.023 * i], [0.051, 0.169, -0.079 + 0.023 * i], 0.003)
      const body = b.finish(scene, false)
      const cuff = new Batch()
      cuff.turn(
        p.linenDark,
        0,
        0,
        0,
        [
          [0.068, -0.025],
          [0.08, 0.004],
          [0.077, 0.032],
          [0.087, 0.055],
          [0.078, 0.062],
          [0.09, 0.09],
          [0.083, 0.108],
          [0.084, 0.19],
          [0.078, 0.269],
          [0.083, 0.355],
          [0.075, 0.39],
        ],
        16,
      )
      cuff.turn(
        p.graphite,
        0,
        0,
        0,
        [
          [0.076, -0.005],
          [0.081, 0.001],
          [0.081, 0.016],
          [0.078, 0.02],
        ],
        16,
      )
      cuff.stick(p.smoked, [sign * 0.079, 0.033, 0], [sign * 0.079, 0.35, 0], 0.004)
      cuff.oval(p.linenDark, 0, 0.366, 0, 0.086, 0.098, 0.09, 16)
      const shin = cuff.finish(body, false)
      shin.position.set(0, 0.194, 0.015)
      const pants = new Batch()
      pants.turn(
        p.linenDark,
        0,
        0,
        0,
        [
          [0.073, -0.027],
          [0.084, 0.012],
          [0.085, 0.029],
          [0.081, 0.037],
          [0.09, 0.068],
          [0.085, 0.086],
          [0.099, 0.247],
          [0.107, 0.407],
          [0.094, 0.47],
          [0, 0.48],
        ],
        24,
      )
      pants.stick(p.smoked, [sign * 0.083, 0.056, 0], [sign * 0.103, 0.4, 0], 0.004)
      const thigh = pants.finish(body, false)
      return { body, sign, shin, thigh }
    }),
  )
  const sledge = new Batch()
  kickSled(sledge, p, lacquer('#a3261c'))
  const kicker = sledge.finish(scene, false)
  // Whatever is on its way to somebody rides on the seat.
  const wrap = parcels((color) => new SurfaceMaterial({ color, map: p.linen.map, bumpMap: p.linen.map, bumpScale: 0.004, roughness: 0.95 }))
  const cargo = errands
    .filter((e) => e.thing !== 'letter' && e.thing !== 'pair')
    .map((e) => {
      const g = wrap(e.thing)
      const spot = { crate: [0, -0.82, 0.05], parcel: [0, -0.8, -0.12], socks: [-0.05, -0.62, 1.2], bone: [0.06, -0.98, 0.3], gift: [0.1, -0.66, 0.25] }[e.thing as 'crate' | 'parcel' | 'socks' | 'bone' | 'gift']
      g.position.set(spot[0], 0.443, spot[1])
      g.rotation.y = spot[2]
      kicker.add(g)
      return { id: e.id, g }
    })
  const mobile = himmeli()
  mobile.root.position.set(himmeliTarget.pos[0], himmeliTarget.pos[1] + 0.36, himmeliTarget.pos[2])
  scene.add(mobile.root)
  const brownie = tonttu(scene, p, [gloveTarget[0] + 0.2, gloveTarget[1] - 0.037, gloveTarget[2] - 0.05])
  // Middle of the keyboard in the church, then the way the keys run.
  const bench = (() => {
    const { house, pieces } = plans.get('church')!
    const organ = pieces.find((q) => q.kind === 'organ')!
    const a = ((organ.r ?? 0) * Math.PI) / 2
    const front = organ.d / 2 + 0.11
    const [x, z] = outward(house, organ.u + front * Math.sin(a), organ.v + front * Math.cos(a))
    const [x1, z1] = outward(house, organ.u + front * Math.sin(a) + Math.cos(a), organ.v + front * Math.cos(a) - Math.sin(a))
    return [x, house.y + sill + 0.83, z, x1 - x, z1 - z]
  })()
  // How far the kicking leg swings: nothing while the sled just runs.
  let kicks = 0,
    lastStride = 0
  // Continue the trousers under the hem. Taper the torso away from the
  // eye so a steep downward view never sees the inside of the body mesh.
  const pullover = new Batch()
  pullover.turn(
    knit(p),
    0,
    0,
    0,
    [
      [0.243, 0.803],
      [0.269, 0.852],
      [0.277, 0.898],
      [0.272, 0.91],
      [0.273, 0.922],
      [0.262, 0.973],
      [0.228, 1.078],
      [0.21, 1.22],
      [0.178, 1.384],
      [0.126, 1.525],
      [0.12, 1.7],
    ],
    48,
  )
  const sweater = pullover.finish(scene, false)
  sweater.scale.z = 0.8
  const rig = new Group(),
    tool = new Group()
  camera.add(rig)
  rig.scale.setScalar(0.49)
  rig.add(tool)
  const grip = hands(rig, p)
  // Whatever is handed over is seen between both palms.
  const parcel = new Map<string, Group>()
  const wide: Record<Pass['thing'], number> = { parcel: 0.3, crate: 0.52, gift: 0.2, bone: 0.2, socks: 0.17, pair: 0.17, letter: 0.17, candle: 0.066, lichen: 0.13, bowl: 0.15, carving: 0.08 }
  for (const thing of Object.keys(wide) as Pass['thing'][]) {
    let g: Group
    if (thing === 'candle') {
      const cup = new Batch()
      cup.pole(new SurfaceMaterial({ color: '#f3e3c0', roughness: 0.4, emissive: new Color(0.5, 0.17, 0.035) }), 0, 0.045, 0, 0.03, 0.09, 0, 0, 0.033, 24)
      cup.pole(p.brass, 0, 0.093, 0, 0.034, 0.008, 0, 0, 0.034, 24)
      g = cup.finish(new Group())
    } else if (thing === 'lichen') {
      // Reindeer lichen: a cushion of pale, forking twigs.
      const moss = new Batch(),
        pale = new SurfaceMaterial({ color: '#b9c4a4', roughness: 1 }),
        rand = sequence(4021)
      const fork = (x: number, y: number, z: number, a: number, up: number, long: number, depth: number) => {
        const to: Point = [x + long * Math.cos(up) * Math.cos(a), y + long * Math.sin(up), z + long * Math.cos(up) * Math.sin(a)]
        moss.stick(pale, [x, y, z], to, 0.0011 + 0.0007 * depth, 0.0009 + 0.0005 * depth, 5)
        if (depth) for (let i = 0; i < 3; i++) fork(...to, a + 2.6 * (rand() - 0.5), up + 1.3 * (rand() - 0.45), long * (0.6 + 0.2 * rand()), depth - 1)
      }
      for (let i = 0; i < 34; i++) {
        const a = 6.28 * rand(),
          out = 0.05 * Math.sqrt(rand())
        fork(out * Math.cos(a), 0.05, 0.8 * out * Math.sin(a), a, 1.4 - 16 * out * rand(), 0.03, 2)
      }
      g = moss.finish(new Group())
    } else if (thing === 'bowl') g = porridge(p, true)
    else if (thing === 'carving') {
      // Held in profile.
      g = carving(p)
      g.children[0].rotation.y = 1.15
    }
    else g = wrap(thing)
    g.visible = false
    rig.add(g)
    parcel.set(thing, g)
  }
  const blade = new Batch()
  blade.stick(p.ash, [0, 0.21, 0.15], [0, -0.46, -0.75], 0.021)
  blade.stick(p.linenDark, [0, 0.13, 0.042], [0, 0.225, 0.17], 0.0235)
  blade.oval(p.linenDark, 0, 0.226, 0.171, 0.0235, 0.0235, 0.0235, 20)
  blade.board(p.red, 0, -0.519, -0.82, 0.44, 0.035, 0.364, 0.018, 0, -0.46)
  blade.board(p.nickel, 0, -0.606, -0.994, 0.445, 0.022, 0.048, 0.005, 0, -0.46)
  for (const i of [-1, 1]) blade.board(p.red, i * 0.218, -0.473, -0.829, 0.016, 0.094, 0.355, 0.008, 0, -0.46)
  for (const i of [-1, 0, 1])
    blade.board(p.iron, i * 0.107, -0.497, -0.82, 0.015, 0.02, 0.299, 0.006, 0, -0.46)
  blade.finish(tool, false)
  const load = new Batch()
  for (let i = 0; i < 7; i++)
    load.oval(p.snow, 0.1 * Math.sin(i * 7), -0.43, -0.834 + 0.053 * Math.cos(i * 2), 0.103, 0.061, 0.078)
  const powder = load.finish(tool, false)
  // Bamboo poles with a leather strap and a basket above the tip.
  const poles = [-1, 1].map((sign) => {
    const b = new Batch()
    b.stick(p.ash, [0, -1.21, 0], [0, 0.02, 0], 0.0075, 0.0105)
    b.stick(p.linenDark, [0, -0.07, 0], [0, 0.075, 0], 0.0165, 0.0155)
    b.oval(p.graphite, 0, 0.08, 0, 0.019, 0.011, 0.019, 14)
    b.stick(p.nickel, [0, -1.27, 0], [0, -1.2, 0], 0.003, 0.0055)
    for (let i = 0; i < 16; i++) {
      const [a, c] = [i, i + 1].map((k) => (k * Math.PI) / 8)
      b.stick(p.dark, [0.052 * Math.sin(a), -1.14, 0.052 * Math.cos(a)], [0.052 * Math.sin(c), -1.14, 0.052 * Math.cos(c)], 0.004)
      if (i % 4 === 0) b.stick(p.dark, [0, -1.13, 0], [0.052 * Math.sin(a), -1.14, 0.052 * Math.cos(a)], 0.003)
    }
    const pole = b.finish(rig, false)
    return { pole, sign }
  })
  let beat = 0,
    drive = 0
  // The arm opposite the leading ski swings forward and plants the pole.
  function skiing(view: View, dt: number) {
    const phase = view.stride ?? 0
    const pace = Math.abs(Math.atan2(Math.sin(phase - beat), Math.cos(phase - beat))) / Math.max(dt, 0.001)
    beat = phase
    drive += (Math.min(1, pace / 2.4) - drive) * (1 - Math.exp(-dt * 5))
    const still = view.speed < 0.3 ? 1 : 0
    const upright = Math.min(0, view.pitch + 0.42) * 0.8
    for (const { pole, sign } of poles) {
      const swing = -Math.sin(phase) * drive * sign
      const plant = Math.max(0, Math.cos(phase) * sign) * drive
      const glide = (1 - drive) * (1 - still)
      pole.position.set(
        sign * (0.3 - 0.03 * swing),
        -0.43 + 0.05 * swing * swing + 0.03 * plant - 0.03 * glide,
        -0.67 - 0.2 * swing + 0.1 * glide,
      )
      const lean = upright + 0.12 + 0.36 * drive - 0.36 * swing + 0.75 * glide
      pole.rotation.set(-lean, 0, sign * 0.07, 'YXZ')
      const hand = sign < 0 ? grip.left : grip.right
      hand.elbowOffset.set(sign * 0.06, -0.05, 0.05)
      hand.hold(pole.position.toArray(), [-lean, 0, sign * 0.07], 0.06)
    }
  }
  const axe = new Group()
  rig.add(axe)
  const balls = snowballs(scene, p)
  const figure = snowman(scene, p, world, knit(p))
  const snowball = balls.ball()
  rig.add(snowball)
  world.splat = balls.stick
  const hatchet = new Batch()
  hatchet.stick(p.ash, [0, -0.36, 0], [0.006, 0.1, 0], 0.0155, 0.0175)
  hatchet.stick(p.ash, [0.006, 0.08, 0], [0, 0.47, 0], 0.0145, 0.0155)
  // The forged cheek narrows from the eye to a flared, ground edge.
  const forged = p.iron.clone()
  forged.color.set('#77787c')
  forged.metalness = 0.35
  forged.roughness = 0.52
  const ground = p.nickel.clone()
  ground.color.set('#c9ccd0')
  ground.metalness = 0.55
  for (const [from, to, m] of [
    [0, 0.86, forged],
    [0.86, 1, ground],
  ] as const) {
    const head = new PlaneGeometry(1, 1, 8, 24),
      at = head.attributes.position
    for (let i = 0; i < at.count; i++) {
      const f = from + (to - from) * (at.getX(i) + 0.5),
        a = at.getY(i) * Math.PI * 2
      const side = Math.sin(a),
        tall = Math.cos(a)
      const thick = 0.0205 * (1 - f) ** 0.8 + 0.0009,
        reach = 0.031 + 0.021 * f ** 2.2
      at.setXYZ(
        i,
        0.036 - 0.122 * f - 0.008 * f * (1 - tall * tall),
        0.418 + reach * Math.sign(tall) * Math.abs(tall) ** 0.5 - 0.007 * f * f,
        thick * Math.sign(side) * Math.abs(side) ** 0.5,
      )
    }
    m.side = DoubleSide
    hatchet.add(head.computeVertexNormals(), m, 0, 0, 0)
  }
  hatchet.box(forged, 0.034, 0.418, 0, 0.006, 0.06, 0.039)
  hatchet.finish(axe, false)
  const point = new Vector3()
  // Draw back over the right shoulder, cut, rest in the wood, pull free.
  let slide = 0
  const poses = {
    rest: [0.27, -0.29, -0.55, -0.42, 0.3, 0.32],
    side: [0.42, -0.1, -0.42, 0.35, 0.25, -0.95],
    bite: [0.05, -0.2, -0.66, -0.55, -0.35, 1.12],
    lift: [0.17, 0.13, -0.42, 0.95, 0.06, -0.12],
    drop: [0.05, -0.3, -0.62, -1.15, 0.05, 0.06],
  }
  const ray = new Vector3(),
    shaft = new Vector3(),
    edge = new Vector3(),
    flat = new Vector3()
  // Blade first into the bark: the handle comes in from the right and the
  // edge points into the trunk. The whole axe is then pushed out along the
  // view until the blade is where the wood is, which hides the buried edge.
  function strike([x, y, z]: Point) {
    camera.updateWorldMatrix(true, false)
    rig.updateWorldMatrix(false, false)
    rig.worldToLocal(ray.set(x, y, z))
    const depth = ray.length()
    ray.multiplyScalar(1 / Math.max(0.01, depth))
    if (ray.z > -0.3) return
    const near = 0.78
    shaft.set(-0.8, 0.34, -0.42).normalize()
    edge.copy(ray)
    edge.sub(flat.copy(shaft).multiplyScalar(edge.dot(shaft))).normalize()
    flat.set(-edge.x, -edge.y, -edge.z).cross(shaft)
    const pitch = Math.asin(clamp(-flat.y, -1, 1))
    ray.multiplyScalar(near)
    // From the middle of the edge back to the grip.
    ray.sub(point.copy(shaft).multiplyScalar(0.47)).sub(point.copy(edge).multiplyScalar(0.086))
    return {
      pose: [ray.x, ray.y, ray.z, pitch, Math.atan2(flat.x, flat.z), Math.atan2(-edge.y, shaft.y)],
      reach: (depth + 0.07) / near,
    }
  }
  function swingAxe(u: number, busy: boolean, sideways: boolean, mark?: Point) {
    const ease = (a: number, b: number) => {
      const t = clamp((u - a) / (b - a), 0, 1)
      return t * t * (3 - 2 * t)
    }
    const back = busy ? ease(0, 0.36) : 0,
      cut = busy ? clamp((u - 0.38) / 0.12, 0, 1) ** 2 : 0,
      home = busy ? ease(0.62, 1) : 1
    slide = back * (1 - cut)
    const hit = busy && sideways && mark ? strike(mark) : undefined
    const high = sideways ? poses.side : poses.lift,
      low = hit?.pose ?? (sideways ? poses.bite : poses.drop)
    const v = poses.rest.map((r, i) => {
      const a = r + (high[i] - r) * back
      const b = a + (low[i] - a) * cut
      return busy ? b + (r - b) * home : r
    })
    axe.position.set(v[0], v[1], v[2])
    axe.rotation.set(v[3], v[4], v[5], 'YXZ')
    return 1 + ((hit?.reach ?? 1) - 1) * cut * (1 - home) ** 2
  }
  return (
    stay: Stay,
    s: Evening,
    t: number,
    dt: number,
    view: View | undefined,
    photo: boolean,
    grasp?: Grip,
    alpha = 1,
    acting = false,
  ) => {
    wet(stay, alpha)
    boots(stay.boots, view)
    rack(stay.glovesOff, grasp?.fixture === 'gloves' ? grasp.progress : undefined, photo)
    const handles = room.update(dt, stay.drawer, stay.cupboard)
    const angle = forest.update(dt, stay.door)
    reach()
    // Circle the spoon below the rim only after the hand reaches the handle.
    const snowy = lumi.update(t, dt, stay.lumi, view, grasp)
    if (grasp?.fixture === 'lumi' && view && !photo) reach(snowy, grasp.progress, 'knob', Math.PI)
    const stirring = grasp?.fixture === 'stir'
    const phase = stirring ? clamp((grasp.progress - 0.4) / 0.34, 0, 1) : 0
    const spin = phase * phase * (3 - 2 * phase) * Math.PI * 2
    spoon.visible = stay.dish >= 0
    if (spoon.visible) {
      const x = 0.058 * Math.sin(spin),
        z = 0.058 * Math.cos(spin)
      spoon.position.set(x, 0.082 + 0.008 * Math.sin(2 * spin), z)
      if (stirring && view && !photo)
        reach([2.182 + x, 1.548 + spoon.position.y, -1.623 + z], grasp.progress, 'spoon')
      flow += (Math.sin(phase * Math.PI) * 4.4 - flow) * (1 - Math.exp(-dt * 2.9))
      swirl += dt * flow
    } else {
      flow = 0
      swirl = 0
    }
    if (grasp?.fixture && grasp.fixture !== 'gloves' && grasp.fixture !== 'stir' && grasp.fixture !== 'lumi' && view && !photo) {
      const f = grasp.fixture
      if (f === 'door') {
        const vx = forestCabin.x + 0.65,
          vz = forestCabin.z - 2.043
        const c = Math.cos(angle),
          s = Math.sin(angle)
        const side = Math.sign((view.z - vz) * c + (view.x - vx) * s) * 0.119
        reach(
          [vx - 1.123 * c + side * s, forestCabin.floor + 1.069, vz + 1.123 * s + side * c],
          grasp.progress,
          'lever',
          angle,
        )
      } else
        reach(
          handles[f],
          grasp.progress,
          'knob',
          f === 'cupboard' ? Math.PI - 1.49 * Number(stay.cupboard) : Math.PI,
        )
    }
    entrance.pos = cabinDoorTarget(stay.door)
    entrance.half = stay.door ? [0.069, 1.06, 0.65] : [0.65, 1.06, 0.06]
    drawer.pos = stay.drawer ? drawerTargetOpen : drawerTarget
    cupboard.pos = stay.cupboard ? cupboardTargetOpen : cupboardTarget
    if (!world.focusExtra || lastStay !== stay) {
      lastStay = stay
      world.focusExtra = () => [...targets, stay.snowman.target, ...stay.targets, ...streetTargets, ...within(stay.inside ?? visiting.open)]
    }
    for (const key of ['wood', 'coffee', 'lamp', 'water'] as const) {
      const m = stay.renderPose(key, alpha),
        o = places[key]
      o.visible = !!m
      if (!m) continue
      const taking = grasp?.slot === key && view && !photo
      const near = taking ? grasp!.near : 0
      const size = 1 + (restScale(key) - 1) * near
      const [x, y, z] = modelOrigin(key, m)
      const baseY = y + modelLift(key, m) + (key === 'wood' ? 0.057 : key === 'coffee' ? 0.055 : 0)
      let yaw = m.yaw
      o.position.set(x, baseY, z)
      if (near > 0 && view) {
        const from = restPose(key, camera, m.quantity)
        o.position.set(
          x + (from[0] - x) * near,
          baseY + (from[1] - baseY) * near + 0.074 * near * (1 - near),
          z + (from[2] - z) * near,
        )
        const delta = view.yaw + { wood: 0.72, coffee: -0.12, water: -0.25, lamp: -0.37 }[key] - m.yaw
        yaw += near * Math.atan2(Math.sin(delta), Math.cos(delta))
      }
      o.scale.setScalar(size)
      if (key === 'wood') o.rotation.set(m.pitch, m.yaw, m.roll, 'YXZ')
      else orientVessel(o.quaternion, m)
      if (near > 0) o.quaternion.slerpQuaternions(o.quaternion, restRotation(key, camera), near)
      if (taking && grasp.released) {
        const release = grasp.released
        const [x, y, z] = modelOrigin(key, release),
          [vx, vy, vz] = release.velocity
        const follow =
          Math.min(0.052, 0.086 / (0.01 + Math.hypot(vx, vy, vz))) *
          (1 - Math.exp(-Math.max(0, grasp.progress - 0.745) * 38))
        const offset = modelLift(key, release) + (key === 'wood' ? 0.057 : key === 'coffee' ? 0.055 : 0)
        reach(
          [x + follow * vx, y + offset + follow * vy, z + follow * vz],
          grasp.progress,
          key,
          release.yaw,
          1,
          release.pitch,
          release.roll,
          key === 'wood' ? undefined : orientVessel(releaseRotation, release),
          release.quantity,
        )
      } else if (taking)
        reach(
          o.position.toArray(),
          grasp!.progress,
          key,
          yaw,
          size,
          m.pitch * (1 - near),
          m.roll * (1 - near),
          o.quaternion,
          m.quantity,
        )
      if (key === 'water' || key === 'coffee') {
        const wave = liquids[key]
        wave.update(m, dt, stay.placed[key])
        const surface = key === 'water' ? pail.surface : cup.surface
        surface.visible = wave.level > 0.025
        surface.rotation.set(wave.xAngle, 0, wave.zAngle)
        const taper = key === 'water' ? 0.939 + 0.018 * wave.level : 0.978 + 0.006 * wave.level
        surface.scale.set(taper / Math.cos(wave.zAngle), 1, taper / Math.cos(wave.xAngle))
        surface.position.y = key === 'water' ? 0.095 + 0.025 * wave.level : -0.039 + 0.026 * wave.level
      }
      if (key === 'water') {
        pail.clock.value = t
      }
      if (key === 'coffee') {
        cup.steam(t, s.stale ? 0 : 0.114 * liquids.coffee.level)
      }
    }
    oil.intensity = stay.placed.lamp ? 1.81 : 0
    if (stay.placed.lamp) {
      oil.position
        .set(0, 0.14 * lamp.body.scale.y, 0)
        .applyQuaternion(lamp.body.quaternion)
        .add(lamp.body.position)
      lamp.burn(t)
    }
    recipes.forEach((food, i) => {
      food.visible = i === stay.dish
      food.position.y = 0.002 * Math.sin(t * 3)
      food.rotation.y = swirl
      food.rotation.x = flow * 0.005 * Math.sin(t * 6)
    })
    steam(t, stay.dish < 0 ? 0 : Math.min(0.59, stay.simmer * 0.05, s.fuel.hearth * 0.15))
    sweater.visible =
      !!view &&
      !photo &&
      view.mode === 'walk' &&
      view.pitch < -0.41 &&
      deckHeight(view.x, view.z) === undefined &&
      stay.gear !== 'foot'
    if (sweater.visible && view) {
      const { x, z, yaw } = view
      sweater.position.set(x + 0.193 * Math.sin(yaw), floor(x, z), z + 0.193 * Math.cos(yaw))
      sweater.rotation.y = yaw
    }
    const onKick = !!view && !photo && view.mode === 'walk' && stay.gear === 'kick' && deckHeight(view.x, view.z) === undefined
    kicker.visible = onKick
    for (const { id, g } of cargo) g.visible = freight.now[id] === Step.carried
    if (onKick && view) {
      const phase = view.stride ?? 0
      const pace = Math.abs(Math.atan2(Math.sin(phase - lastStride), Math.cos(phase - lastStride))) / Math.max(dt, 0.001)
      lastStride = phase
      kicks += (Math.min(1, pace / 1.6) - kicks) * (1 - Math.exp(-dt * 6))
      const sin = Math.sin(view.yaw),
        cos = Math.cos(view.yaw)
      const heights = [0.5, -0.4, -1.25].map((k) => settledSnow(view.x + sin * k, view.z + cos * k, track(view.x + sin * k, view.z + cos * k), 0.5).y)
      const rake = (heights[0] - heights[2]) / 1.75
      const middle = Math.max(heights[0] - 0.5 * rake, heights[1] + 0.4 * rake, heights[2] + 1.25 * rake)
      kicker.position.set(view.x, middle, view.z)
      // The bar is turned into the bend, the sled tips a little with it.
      const lean = view.lean ?? 0
      kicker.rotation.set(-Math.atan(rake), view.yaw - 0.09 * lean, -0.075 * lean * Math.min(1, view.speed / 2), 'YXZ')
    }
    for (const [i, set] of shoeKit.entries())
      for (const { body, sign, shin, thigh } of set) {
        body.visible =
          !!view &&
          !photo &&
          view.mode === 'walk' &&
          view.pitch < -0.41 &&
          deckHeight(view.x, view.z) === undefined &&
          stay.gear === (['shoe', 'ski', 'kick'] as const)[i]
        if (!body.visible || !view) continue
        const a = view.yaw,
          // On the kick sled the right boot rests on its runner while the
          // left one reaches far ahead and pushes back.
          step = i === 2 ? (sign < 0 ? Math.sin(2 * (view.stride ?? 0)) * kicks : 0) : Math.sin(view.stride ?? 0) * Math.min(1, view.speed / 2.2) * sign
        const side = i === 2 ? sign * (sign < 0 ? kick.track - 0.05 * kicks : kick.track) : sign * 0.129,
          z = i === 2 ? (sign < 0 ? 0.36 * step + 0.02 : 0.03) : step * 0.193 - 0.071
        const x = view.x + side * Math.cos(a) + z * Math.sin(a),
          pz = view.z - side * Math.sin(a) + z * Math.cos(a)
        body.position.set(x, floor(x, pz) + 0.026 + (i ? 0.014 : 0.12) * Math.max(0, step), pz)
        // Lay the ski over the drawn snow: fit its pitch and roll, then lift
        // it clear of the highest ripple below.
        const drawn = (px: number, qz: number) => settledSnow(px, qz, track(px, qz), 0.5).y
        const sin = Math.sin(a),
          cos = Math.cos(a)
        const span = i === 1 ? 0.9 : 0.36
        const heights = ripples.map((k) => drawn(x + sin * span * k, pz + cos * span * k))
        let rake = 0,
          middle = 0
        ripples.forEach((k, j) => {
          rake += (heights[j] * k) / (ripplePower * span)
          middle += heights[j] / ripples.length
        })
        const clear = Math.max(...heights.map((h, j) => h - middle - rake * span * ripples[j]))
        body.position.y += middle + clear - floor(x, pz) - 0.008
        if (i === 2) {
          // The free boot swings low over the snow and strikes it going back.
          const air = sign < 0 ? Math.max(0, Math.cos(2 * (view.stride ?? 0))) * kicks : 0
          body.position.y += (sign > 0 ? kick.deck : kick.deck * (1 - kicks)) + 0.07 * air - 0.12 * Math.max(0, step)
        }
        const slope = Math.atan(rake)
        const cross = Math.atan((drawn(x + cos * 0.2, pz - sin * 0.2) - drawn(x - cos * 0.2, pz + sin * 0.2)) / 0.4)
        body.rotation.set(-slope, a - sign * 0.031, cross * 0.8, 'YXZ')
        // Solve the two-link knee in the sagittal plane. The fixed hip moves
        // relative to each sliding boot, with flexion on the lifted stride.
        const rise = 0.773 - (body.position.y - floor(view.x, view.z)) + 0.011
        const offset = 0.149 - z
        const reach = Math.min(0.821, Math.hypot(rise, offset))
        const bend = Math.acos(clamp((reach * reach + 0.366 ** 2 - 0.462 ** 2) / (0.732 * reach), -1, 1))
        const shinAngle = slope + Math.atan2(offset, rise) - bend
        const thighAngle = shinAngle + bend + Math.asin((0.366 / 0.462) * Math.sin(bend))
        shin.rotation.x = shinAngle
        thigh.position.set(0, 0.194 + 0.366 * Math.cos(shinAngle), 0.015 + 0.366 * Math.sin(shinAngle))
        thigh.rotation.x = thighAngle
      }
    const poling =
      !!view && stay.gear === 'ski' && !stay.tool && !acting && !s.held && !s.lamp && deckHeight(view.x, view.z) === undefined
    const steering = onKick && !stay.tool && !acting && !s.held && !s.lamp
    balls.update(stay.snowballs, alpha)
    figure(stay.snowman)
    const pushing = !!view && stay.snowman.rolling && !acting && !photo
    const { formed, forming, arm } = stay.snowballs
    const lobbing = !!view && !pushing && !stay.tool && !acting && !s.held && (forming || formed > 0 || arm > 0)
    snowball.visible = lobbing && formed > 0
    // While it is still in the hands it cannot stand on the boards.
    brownie(t, !!stay.pass && (stay.pass.thing === 'bowl' ? stay.pass.time < 0.8 * passing : stay.pass.thing === 'carving'))
    if (stay.errands.gift === 3) mobile.update(t)
    mobile.root.visible = stay.errands.gift === 3
    const { pass } = stay
    // Both hands rest on the keys while the hymn runs and one stands there.
    const playing = !!view && stay.hymn > 0.4 && !pass && !stay.tool && !acting && !s.held && !s.lamp && Math.hypot(view.x - bench[0], view.z - bench[2]) < 1.25
    const handing = !!view && !!pass && !stay.tool && !acting && !s.held && !s.lamp
    for (const [thing, g] of parcel) g.visible = handing && pass.thing === thing
    rig.visible = !!view && !grasp && (!!stay.tool || poling || steering || lobbing || pushing || handing || playing) && !stay.meal && !photo && view.mode === 'walk'
    for (const { pole } of poles) pole.visible = poling
    if (!rig.visible || !view) return places
    // Past a glance down the arms follow the eyes, elbows out of the frame.
    rig.rotation.x = poling ? -Math.max(-0.42, view.pitch) * 0.8 : 0
    if (poling) {
      tool.visible = axe.visible = false
      skiing(view, dt)
      return places
    }
    if (handing) {
      tool.visible = axe.visible = false
      for (const { pole } of poles) pole.visible = false
      // Taking is giving, played backwards.
      const u = Math.min(1, (pass.time + alpha / 60) / passing),
        way = pass.give ? u : 1 - u
      const raise = smooth(0, 0.42, way),
        out = smooth(0.4, 0.66, way),
        leave = smooth(0.72, 1, way)
      const broad = Math.max(0, wide[pass.thing] - 0.2)
      const low = pass.thing === 'candle' ? 0.14 : pass.thing === 'lichen' ? 0.02 : 0.4 * broad
      const y = -0.72 + 0.44 * raise - low * out,
        z = -0.5 - 0.16 * raise - 0.2 * out - 1.1 * broad
      const g = parcel.get(pass.thing)!
      g.position.set(0, y - 0.05 - 0.6 * broad - 0.02 * leave, z - 0.12 * leave)
      g.rotation.x = pass.thing === 'letter' ? 0.9 : 0.1
      g.rotation.y = 0.12 * Math.sin(3 * u)
      g.visible = way < 0.8
      const side = wide[pass.thing] / 2 + 0.02 + 0.09 * leave
      grip.right.elbowOffset.set(0.04, 0, 0)
      grip.left.elbowOffset.set(-0.04, 0, 0)
      grip.right.hold([side, y - 0.34 * leave, z + 0.03 + 0.12 * leave], [0.5, 0.35, 0.75], 0.42 + 0.3 * leave)
      grip.left.hold([-side, y - 0.34 * leave, z + 0.03 + 0.12 * leave], [0.5, -0.35, -0.75], 0.42 + 0.3 * leave)
      return places
    }
    if (playing) {
      tool.visible = axe.visible = false
      for (const { pole } of poles) pole.visible = false
      camera.updateWorldMatrix(true, false)
      // The left hand holds long chords, the right one walks with the tune.
      const beat = t * 1.39
      for (const [i, hand] of [grip.right, grip.left].entries()) {
        const d = i ? -1 : 1
        const step = Math.floor(i ? beat / 2 : beat),
          into = (i ? beat / 2 : beat) - step
        const place = (n: number) => 0.05 * Math.sin(n * 2.4 + 3 * i) + 0.025 * Math.sin(n * 5.1)
        const slide = place(step) + (place(step + 1) - place(step)) * smooth(0.78, 1, into)
        const lift = 0.022 * smooth(0.74, 0.86, into) * (1 - smooth(0.92, 1, into)) + 0.4 * (1 - Math.min(1, stay.hymn - 0.4 > 0 ? Math.min(1, (52 - stay.hymn) / 0.7) : 0)) * -1
        const along = d * 0.17 + slide
        point.set(bench[0] + along * bench[3], bench[1] + 0.035 + lift, bench[2] + along * bench[4])
        hand.elbowOffset.set(0, 0, 0)
        camera.worldToLocal(point)
        // Palms down, whichever way the head is tilted.
        hand.hold(point.toArray(), [-0.05 - view.pitch, 0, d * 1.57], 0.72 + 0.1 * Math.sin(3 * into))
      }
      return places
    }
    if (pushing) {
      tool.visible = axe.visible = false
      for (const { pole } of poles) pole.visible = false
      const { x, z, r } = stay.snowman.ball!
      camera.updateWorldMatrix(true, false)
      rig.updateWorldMatrix(false, false)
      // Flat on the near side of the ball. Far down the arms only point the
      // way, or they would have to be as long as the body.
      const dx = view.x - x,
        dz = view.z - z,
        d = Math.hypot(dx, dz) || 1
      const push = 0.012 * Math.sin(t * 5.2)
      for (const [i, hand] of [grip.right, grip.left].entries()) {
        const side = i ? -1 : 1
        rig.worldToLocal(point.set(x + (dx / d) * r * 0.72 + side * (dz / d) * r * 0.5, floor(x, z) + r * 1.45, z + (dz / d) * r * 0.72 - side * (dx / d) * r * 0.5))
        const far = point.length()
        point.multiplyScalar(Math.min(1, 0.74 / far))
        const wide = Math.max(0.095, Math.abs(point.x))
        hand.elbowOffset.set(side * 0.05, 0, 0)
        hand.hold([side * wide, point.y + side * push, point.z + 0.02], [0.35, side * 0.12, side * 0.3], 0.12)
      }
      return places
    }
    if (lobbing) {
      tool.visible = axe.visible = false
      for (const { pole } of poles) pole.visible = false
      // Pressed between both palms, then ready beside the shoulder.
      const cup = 1 - smooth(0.7, 1, formed),
        pat = forming ? Math.abs(Math.sin(formed * pressing * 14)) : 0
      const u = arm ? 1 - arm / throwing : 0,
        back = smooth(0, 0.12, u) * (1 - smooth(0.12, 0.42, u)),
        out = smooth(0.12, 0.42, u) * (1 - smooth(0.55, 1, u))
      const x = arm ? 0.34 - 0.2 * out : 0.02 * cup + 0.33 * (1 - cup),
        y = arm ? -0.3 + 0.24 * back + 0.12 * out - 0.4 * smooth(0.6, 1, u) : -0.36 - 0.05 * (1 - cup) + 0.02 * pat,
        z = arm ? -0.62 + 0.3 * back - 0.42 * out : -0.68
      grip.right.elbowOffset.set(0.04, 0, 0)
      grip.left.elbowOffset.set(-0.04, 0, 0)
      grip.right.hold([x + 0.085 + 0.02 * pat, y - 0.035, z + 0.03], [0.5 - 0.9 * out, 0.35 * cup, 0.55 * cup + 0.2], arm > 0 && u > 0.2 ? 0.75 : 0.42)
      if (cup > 0.01) grip.left.hold([x - 0.085 - 0.02 * pat - 0.4 * (1 - cup), y - 0.035 - 0.35 * (1 - cup), z + 0.03], [0.5, -0.35, -0.75], 0.42)
      snowball.position.set(x, y + 0.045, z - 0.03)
      snowball.scale.setScalar(0.45 + 0.55 * Math.min(1, formed * 1.3))
      return places
    }
    if (steering) {
      tool.visible = axe.visible = false
      // Both fists stay on the bar, wherever the eyes are.
      camera.updateWorldMatrix(true, false)
      for (const [i, hand] of [grip.right, grip.left].entries()) {
        const d = i ? -1 : 1
        point.set(d * kick.half, kick.bar[1], kick.bar[2])
        kicker.updateWorldMatrix(true, false)
        camera.worldToLocal(kicker.localToWorld(point))
        shaft.set(d * kick.half + 1, kick.bar[1], kick.bar[2])
        camera.worldToLocal(kicker.localToWorld(shaft)).sub(point)
        hand.elbowOffset.set(0, 0, 0)
        hand.hold(point.toArray(), alignGrip(shaft, d * 1.45), 0.03)
      }
      return places
    }
    for (const hand of [grip.right, grip.left]) hand.elbowOffset.set(0, 0, 0)
    tool.visible = stay.shovel
    axe.visible = !stay.shovel
    const lift = stay.shovel ? undefined : world.timber?.lifts[0]
    if (lift && lift.age < 0.8) {
      // The axe leans on the stem while both arms take the weight.
      const { up, over } = lifting(lift.age)
      const drop = smooth(0.62, 0.8, lift.age)
      axe.visible = false
      for (const [i, hand] of [grip.right, grip.left].entries()) {
        const d = i ? -1 : 1
        hand.hold(
          [d * 0.125, carried[1] - 0.125 - 0.4 * (1 - up) + 0.1 * over - 0.55 * drop, carried[2] - 0.005 - 0.3 * over],
          [0.235, 0.17 * d, -d * 1.32],
          0.34 + 0.3 * over,
        )
      }
      return places
    }
    if (axe.visible) {
      const reach = swingAxe(1 - stay.chopping, stay.chopping > 0, stay.sideways, stay.mark)
      for (const [i, hand] of [grip.right, grip.left].entries()) {
        point
          .set(0, i ? -0.29 : -0.03 - 0.12 * slide, 0)
          .applyQuaternion(axe.quaternion)
          .add(axe.position)
        const { x, y, z } = axe.rotation
        hand.hold(point.toArray(), [x, y, z], 0)
      }
      axe.scale.setScalar(reach)
      axe.position.multiplyScalar(reach)
      return places
    }
    const u = stay.digging,
      cut = Math.sin(Math.PI * u),
      toss = Math.max(0, Math.sin(2 * Math.PI * u))
    // At rest the shaft crosses the body with the blade low on the left.
    const rest = (1 - smooth(0, 0.22, u ? 1 - u : 0)) + smooth(0.8, 1, u ? 1 - u : 0)
    tool.position.set(
      0.178 - 0.13 * cut - 0.265 * toss + 0.06 * rest,
      -0.252 + 0.19 * toss - 0.06 * rest,
      -0.476 - 0.203 * cut - 0.06 * rest,
    )
    tool.rotation.set(0.301 + 0.24 * cut + 0.44 * toss + 0.12 * rest, -0.08 + 0.47 * toss + 0.72 * rest, 0.19 - 0.95 * toss)
    powder.visible = u < 0.542 && u > 0.166
    for (const [i, hand] of [grip.right, grip.left].entries()) {
      point
        .set(0, i ? -0.114 : 0.157, i ? -0.283 : 0.076)
        .applyQuaternion(tool.quaternion)
        .add(tool.position)
      // Both fists close around the shaft and turn with it.
      shaft.set(0, 0.597, 0.802).applyQuaternion(tool.quaternion)
      hand.hold(point.toArray(), alignGrip(shaft, i ? 1.4 : -1.4), 0.03)
    }
    return places
  }
}
