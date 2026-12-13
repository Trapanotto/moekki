import { Euler, Quaternion, Vector3 } from '../engine/math.ts'
import { clamp, type Point } from '../grounds.ts'
import { smooth } from '../gesture.ts'
import type { Slot } from '../evening.ts'

export type ReachKind = Slot | 'spoon' | 'knob' | 'lever' | 'press'
export const mugGrip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.27)
// The straight lower part of the bail, clear of the top band of the pail.
export const brace: Point = [-0.126, 0.228, 0.003]
export function loaded(quantity: number) {
  return quantity >= 3
}
// Relative load on the gripping arm, after sharing a heavy pail across
// both wrists. This affects anticipation and muscle tone, never the anchor.
export function handLoad(kind: ReachKind | null, quantity = 0) {
  switch (kind) {
    case 'water':
      return 0.38 + 0.2 * clamp(quantity, 0, 3)
    case 'wood':
      return 0.58
    case 'coffee':
      return 0.17 + 0.052 * clamp(quantity, 0, 3)
    case 'lamp':
      return 0.46
    default:
      return 0
  }
}
export function braceRotation(attitude: Quaternion) {
  const along = new Vector3(0.209, 0.978, 0).applyQuaternion(attitude)
  return alignGrip(along, -0.22)
}
export function lampRotation(attitude: Quaternion) {
  return alignGrip(new Vector3(1, 0, 0).applyQuaternion(attitude), -1.54)
}
// Offsets are in the object's own frame and metres. Refer to this table
// both during the handoff and while holding the prop in front of the lens.
export const grips: Record<ReachKind, Point> = {
  coffee: [0.108, 0.002, 0.003],
  water: [0, 0.3, 0],
  lamp: [0, 0.526, 0],
  wood: [0.11, -0.028, 0.044],
  spoon: [0.056, 0.205, 0.1136],
  knob: [0, 0, 0],
  lever: [0, 0, 0],
  press: [0, 0, 0],
}

export function contactPoint(
  target: Point,
  kind: ReachKind,
  yaw: number,
  scale: number,
  side = 1,
  pitch = 0,
  roll = 0,
  attitude?: Quaternion,
) {
  const [u, h, v] = kind === 'water' && side < 0 ? brace : grips[kind]
  const x = kind === 'wood' ? u * side : u
  const rotation = attitude ?? new Quaternion().fromEuler(new Euler(pitch, yaw, roll, 'YXZ'))
  return new Vector3(x, h, v)
    .multiplyScalar(scale)
    .applyQuaternion(rotation)
    .add(new Vector3(...target))
}

// The fingertips spread before the wrist arrives, then close on the
// moving contact. On release, extension leads withdrawal of the arm.
export function contactPhase(t: number) {
  const approach = smooth(0.018, 0.397, t)
  const release = smooth(0.754, 0.99, t)
  const amount = approach * (1 - release)
  const close = smooth(0.248, 0.4, t) * (1 - smooth(0.72, 0.848, t))
  const prepare = smooth(0.03, 0.222, t) * (1 - smooth(0.841, 0.982, t))
  const spread = (0.34 + 0.464 * prepare) * (1 - close)
  const delay = close * (1 - close) * (t < 0.55 ? 0.338 : -0.267)
  const arc = 4 * amount * (1 - amount)
  return { amount, spread, close, delay, arc }
}

// The thumb points along the local Y axis of the handle. Keep the back of
// the knuckles facing away from the wrist while following a moving handle.
export function alignGrip(axis: Vector3, twist: number) {
  const base = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), twist)
  const up = new Vector3(0, 1, 0).applyQuaternion(base)
  const direction = axis.clone().normalize()
  if (direction.dot(up) < 0) direction.multiplyScalar(-1)
  return base.premultiply(new Quaternion().setFromUnitVectors(up, direction))
}

// Solve the elbow circle in camera space. The elbow pole is slightly
// outboard, with the shoulder protracting as the arm reaches full extension.
export function elbowJoint(wrist: Vector3, side: number, offset: Vector3) {
  const shoulder = new Vector3(0.205 * side, -0.186, 0.072).add(offset)
  const extensionBias = smooth(0.39, 0.88, wrist.distanceTo(shoulder))
  shoulder.z -= 0.073 * extensionBias
  shoulder.x -= side * 0.022 * extensionBias
  shoulder.y += 0.025 * extensionBias
  const reach = wrist.clone().sub(shoulder)
  const length = Math.max(0.085, reach.length())
  reach.normalize()
  // At full extension the chest leans towards the object. A soft limit
  // preserves the length of both links without snapping the elbow straight.
  const d = 0.5 * (length + 0.629 - Math.hypot(length - 0.629, 0.047))
  shoulder.add(reach.clone().multiplyScalar(length - d))
  const upper = 0.34
  const lower = 0.31
  const along = (upper * upper - lower * lower + d * d) / (2 * d)
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
  const pole = new Vector3(side * (0.59 + 0.23 * extensionBias), -1, 0.12)
  pole.sub(reach.clone().multiplyScalar(pole.dot(reach))).normalize()
  const elbow = shoulder.add(reach.multiplyScalar(along)).add(pole.multiplyScalar(bend))
  // Keep the top of the sleeve below the lower frustum plane at full reach.
  const ceiling = 0.79 * elbow.z - 0.116
  // A smooth minimum avoids a bump as the elbow reaches the frame edge.
  elbow.y = 0.5 * (elbow.y + ceiling - Math.hypot(elbow.y - ceiling, 0.062))
  return elbow
}

// The view rig is near the lens. Restore the grip's real depth for depth
// testing against the tool, preserving a comfortable apparent arm length.
export function approachGrip(grip: Vector3, side: number, amount: number, retreat = false, load = 0) {
  const contact = clamp(amount, 0, 1)
  const distance = Math.max(1, grip.length() / 0.738)
  const depth = 1 + (distance - 1) * contact
  const arc = 4 * contact * (1 - contact)
  const point = new Vector3(side * 0.277, -0.48, -0.29).lerp(
    grip.clone().multiplyScalar(1 / distance),
    contact,
  )
  point.x += ((retreat ? 0.093 : 0.052) + load * 0.036) * side * arc
  point.y += (retreat ? 0.031 - 0.046 * load : 0.084 + 0.041 * load) * arc
  point.z += (retreat ? 0.018 + 0.011 * load : -0.051 + 0.023 * load) * arc
  return { point, depth }
}
