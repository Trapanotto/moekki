import { Group, type PerspectiveCamera } from '../engine/index.ts'
import { smooth } from '../gesture.ts'
import type { Palette } from './kit.ts'
import { skin } from './gloves.ts'
import { bareArms, hands, prepareBareHands, type HandMaps } from './hands.ts'
import type { View } from './scene.ts'
import { Quaternion, Vector3 } from '../engine/index.ts'
import { rungGrip } from '../player.ts'
import { alignGrip, approachGrip } from './grasp.ts'

const scale = 0.86
const water = 0.1
// Two bare arms doing the breaststroke that already moves the swimmer.
export function swimmer(camera: PerspectiveCamera, p: Palette) {
  let arms: ReturnType<typeof hands> | undefined,
    maps: Partial<HandMaps> = {},
    prep: ReturnType<typeof prepareBareHands> | undefined,
    done = false
  const rig = new Group()
  rig.scale.setScalar(scale)
  rig.visible = false
  camera.add(rig)
  // One step for each frame on the way down the pier.
  const stage = () => {
    if (!maps.palm) maps.palm = skin(false)
    else if (!maps.fingers) maps.fingers = skin(true)
    else if (!done) {
      prep ??= prepareBareHands(p, maps as HandMaps)
      done = !!prep.next().done
    } else {
      arms = hands(rig, bareArms(p))
      rig.traverse((o) => o.layers.set(1))
    }
  }
  let on = 0,
    effort = 0
  const axis = new Vector3(),
    turned = new Quaternion(),
    grip = new Vector3()
  // Wet palms around the iron rails.
  const climb = (view: View, amount: number) => {
    rig.rotation.x = 0
    rig.scale.setScalar(0.43)
    camera.updateWorldMatrix(true, true)
    const q = camera.quaternion
    turned.set(-q.x, -q.y, -q.z, q.w)
    for (const side of [-1, 1]) {
      const hand = side < 0 ? arms!.left : arms!.right
      // Facing the pier, the right hand holds the northern rail.
      const [x, y, z] = rungGrip(-side, view.y)
      const bend = Math.max(0, Math.min(1, (y - 0.594) / 0.274))
      rig.worldToLocal(grip.set(x, y, z))
      if (grip.z > -0.09) {
        hand.hide()
        continue
      }
      const { point, depth } = approachGrip(grip, side, amount, amount < 1 && view.mode === 'walk')
      // Upright on the post, along the bend further up.
      axis.set(-bend, Math.sqrt(1 - bend * bend) + 0.001, 0).applyQuaternion(turned)
      hand.elbowOffset.set(side * 0.05 * amount, -0.02, 0)
      hand.hold(point.toArray(), alignGrip(axis, -side * 0.35), 0.5 * (1 - amount) + 0.018, 0.2, 0, depth, 'lever')
    }
  }
  return (view: View | undefined, t: number, dt: number, hidden: boolean) => {
    const swimming = view?.mode === 'dip'
    if (view?.climb && !hidden && arms) {
      on = 0
      rig.visible = true
      climb(view, view.climb)
      return
    }
    rig.scale.setScalar(scale)
    if (!arms && view && (swimming || (view.x < -5 && view.x > -11.5 && view.z < -5 && view.z > -16))) {
      if (swimming) while (!arms) stage()
      else stage()
    }
    // Bare arms push off once the shoulders are under water.
    on = swimming && view.y < 0.75 ? Math.min(1, on + dt * 1.4) : 0
    rig.visible = !!arms && on > 0 && !hidden && !view?.fade
    if (!rig.visible || !arms || !view) return
    // The body lies in the water however far the head looks up or down.
    rig.rotation.x = -view.pitch * 0.85
    // Looking straight down, the arms trail in the dark water at the sides.
    const sink = smooth(0.42, 0.78, -view.pitch)
    if (sink === 1) rig.visible = false
    const surface = (water - view.y) / scale
    effort += (Math.min(1, view.speed / 0.7) - effort) * (1 - Math.exp(-dt * 3))
    const u = view.stroke ?? 0
    // Glide, sweep apart, gather under the chin and reach out again.
    const out = smooth(0.2, 0.5, u) * (1 - smooth(0.52, 0.76, u))
    const near = smooth(0.42, 0.74, u) * (1 - smooth(0.8, 0.99, u))
    for (const sign of [-1, 1]) {
      const scull = Math.sin(t * 2.1 + sign * 0.4),
        turn = Math.cos(t * 2.1 + sign * 0.4)
      const x = 0.07 + 0.29 * out + 0.03 * near,
        y = 0.03 - 0.055 * out - 0.03 * near,
        z = -0.68 + 0.14 * out + 0.25 * near
      const idleX = 0.27 + 0.05 * scull,
        idleY = -0.02 + 0.014 * turn,
        idleZ = -0.5 + 0.035 * turn
      const k = effort
      const hand = sign < 0 ? arms.left : arms.right
      hand.elbowOffset.set(sign * 0.12 * out * k, -0.02, 0)
      hand.hold(
        [
          sign * (idleX + (x - idleX) * k),
          surface + idleY + (y - idleY) * k - 0.35 * (1 - smooth(0, 1, on)) - 0.4 * sink,
          idleZ + (z - idleZ) * k,
        ],
        [
          0.1 - 0.12 * near * k,
          -sign * (0.12 + (0.55 * out - 0.35 * near) * k),
          sign * (1.45 - (0.5 * out + 0.35 * near) * k - 0.16 * scull * (1 - k)),
        ],
        0.93,
        0.12,
        0.02 * scull,
      )
    }
  }
}
