import { clamp } from './grounds.ts'
import type { View } from './world/scene.ts'

export const factoryOptics = {
  exposure: 0,
  distortion: 100,
  sharpness: 95,
  movement: 68,
  shafts: true,
  bounce: true,
  reflections: true,
  glare: true,
  autoExposure: true,
}
export type Optics = typeof factoryOptics

// The sensor needs room outside the delivered frame. Keep the centre scale
// invariant as the strength changes. At the corners the radial factor is 1.
export function sensorFov(fov: number, strength: number) {
  if (!strength) return fov
  return (Math.atan(Math.tan((fov * Math.PI) / 360) / (1 - 0.103 * strength)) * 360) / Math.PI
}

// Exact critically damped response for a held target. Position and velocity
// stay continuous on a new heel strike, a turn or a sudden stop at a wall.
export class CameraSpring {
  private rate: number
  private position = 0
  private velocity = 0
  constructor(rate: number) {
    this.rate = rate
  }
  reset() {
    this.position = this.velocity = 0
  }
  follow(target: number, dt: number) {
    if (dt === 0) return this.position
    const displacement = this.position - target
    const rate = this.rate
    const decay = Math.exp(-rate * dt)
    const j = this.velocity + rate * displacement
    this.position = target + (displacement + j * dt) * decay
    this.velocity = (this.velocity - rate * j * dt) * decay
    // At rest the lake reflection can reuse the identical view matrix.
    if (!target && Math.abs(this.position) + Math.abs(this.velocity) < 1e-6) this.reset()
    return this.position
  }
}

// The camera follows the rib cage and the neck at different rates. Their
// relative motion gives a brief nod on acceleration, then a level horizon
// at constant speed. Neither filter runs on the player's actual mouse aim.
export function shoulderCamera() {
  const bank = new CameraSpring(19)
  const chest = new CameraSpring(27)
  const neck = new CameraSpring(11)
  const pace = new CameraSpring(7.5)
  return (view: View | undefined, dt: number, strength: number) => {
    if (!view || !strength || view.mode !== 'walk') {
      bank.reset()
      chest.reset()
      neck.reset()
      pace.reset()
      return { roll: 0, pitch: 0, widen: 0 }
    }
    const c = Math.cos(view.yaw),
      s = Math.sin(view.yaw)
    const vx = view.vx ?? 0,
      vz = view.vz ?? 0
    const side = clamp((vx * c - vz * s) / 2.42, -1, 1)
    const forward = clamp(-(vx * s + vz * c) / 2.42, -1.45, 1.45)
    const turn = Math.tanh((view.turnRate ?? 0) / 2.3)
    const stride = view.stride ?? 0
    const walking = clamp(view.speed / 2.42, 0, 1)
    const running = clamp((view.speed - 2.42) / 2.1, 0, 1)
    // The trunk shifts toward the planted foot. During a sideways step
    // most of that transfer already happens along the direction of travel.
    const weight = (0.009 + 0.005 * running) * (1 - 0.59 * side * side) * Math.sin(stride + 0.13)
    const steering = (0.016 + 0.007 * running) * turn - 0.011 * side
    const roll = bank.follow(walking * (steering + weight), dt)
    const lag = chest.follow(forward, dt) - neck.follow(forward, dt)
    const extension = pace.follow(view.sprint ?? 0, dt)
    return {
      roll: roll * strength,
      pitch: lag ? -0.012 * strength * lag : 0,
      widen: 2.25 * strength * extension * extension,
    }
  }
}
