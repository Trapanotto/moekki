import { clamp } from './grounds.ts'
import type { View } from './world/scene.ts'

export const factoryOptics = {
  exposure: 0,
  distortion: 100,
  sharpness: 95,
  movement: 68,
  blur: 40,
  smoothing: true,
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
  private priorTarget?: number
  get speed() {
    return this.velocity
  }
  constructor(rate: number) {
    this.rate = rate
  }
  reset() {
    this.position = this.velocity = 0
    this.priorTarget = undefined
  }
  // Integrate the ramp between successive samples analytically. A render
  // frame taking 50 ms now follows the same input as six short frames.
  track(target: number, dt: number) {
    if (dt <= 0) return this.position
    const start = this.priorTarget ?? target
    this.priorTarget = target
    return this.advance(start, dt, (target - start) / dt)
  }
  follow(target: number, dt: number) {
    if (dt <= 0) return this.position
    this.priorTarget = target
    return this.advance(target, dt, 0)
  }
  private advance(start: number, dt: number, slope: number) {
    const displacement = this.position - start
    const rate = this.rate
    const decay = Math.exp(-rate * dt)
    const j = this.velocity + rate * displacement
    this.position = start + (displacement + j * dt) * decay
    this.velocity = (this.velocity - rate * j * dt) * decay
    if (slope) {
      const u = rate * dt
      // Series around zero prevents cancellation at sub-millisecond dt.
      this.position +=
        slope * dt * (u < 0.001 ? u * u * (1 / 6 - u / 12) : 1 + decay + (2 * Math.expm1(-u)) / u)
      this.velocity += slope * (u < 0.001 ? u * u * (0.5 - u / 3) : 1 - (1 + u) * decay)
    }
    // At rest the lake reflection can reuse the identical view matrix.
    if (!start && !slope && Math.abs(this.position) + Math.abs(this.velocity) < 1e-7)
      this.position = this.velocity = 0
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
  const focus = new CameraSpring(28)
  return (view: View | undefined, dt: number, strength: number, gripping = false) => {
    if (!view || !strength || view.mode !== 'walk') {
      bank.reset()
      chest.reset()
      neck.reset()
      pace.reset()
      focus.reset()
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
    const weight = (0.0066 + 0.0035 * running) * (1 - 0.64 * side * side) * Math.sin(stride + 0.31)
    const steering = -0.022 * (view.lean ?? 0) + (0.012 + 0.005 * running) * turn * Math.tanh(1.6 * forward) - 0.0088 * side
    const roll = bank.track(walking * (steering + weight), dt)
    const lag = chest.track(forward, dt) - neck.track(forward, dt)
    const extension = pace.track(view.sprint ?? 0, dt)
    // Stabilise the gaze while a tool is in use. Keep the mouse entirely
    // separate so precision interaction and turning never fight a spring.
    const steady = strength * (1 - 0.84 * focus.follow(Number(gripping), dt))
    return {
      roll: roll * steady,
      pitch: lag ? -0.011 * steady * lag : 0,
      widen: 1.9 * steady * extension * extension,
    }
  }
}
