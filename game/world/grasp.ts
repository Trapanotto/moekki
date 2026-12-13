import { Quaternion, Vector3 } from '../engine/math.ts'
import { clamp } from '../grounds.ts'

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
  const reach = wrist.clone().sub(shoulder)
  const d = Math.max(0.085, reach.length())
  reach.normalize()
  const extension = Math.max(0, d - 0.631)
  const upper = 0.34 + extension * 0.58
  const lower = 0.31 + extension * 0.42
  const along = (upper * upper - lower * lower + d * d) / (2 * d)
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
  const pole = new Vector3(side * 0.52, -1, 0.06)
  pole.sub(reach.clone().multiplyScalar(pole.dot(reach))).normalize()
  const elbow = shoulder.add(reach.multiplyScalar(along)).add(pole.multiplyScalar(bend))
  // Keep the top of the sleeve below the lower frustum plane at full reach.
  elbow.y = Math.min(elbow.y, 0.79 * elbow.z - 0.116)
  return elbow
}

// The view rig is near the lens. Restore the grip's real depth for depth
// testing against the tool, preserving a comfortable apparent arm length.
export function approachGrip(grip: Vector3, side: number, amount: number) {
  const contact = clamp(amount, 0, 1)
  const distance = Math.max(1, grip.length() / 1.023)
  const depth = 1 + (distance - 1) * contact
  const arc = 4 * contact * (1 - contact)
  const point = new Vector3(side * 0.277, -0.48, -0.29).lerp(
    grip.clone().multiplyScalar(1 / distance),
    contact,
  )
  point.x += 0.052 * side * arc
  point.y += 0.061 * arc
  point.z -= 0.057 * arc
  return { point, depth }
}
