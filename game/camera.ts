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

// The rig rolls about the line of sight. Do not filter mouse input or
// introduce a second oscillator on top of the walker's actual gait.
export function shoulderCamera() {
  let lean = 0,
    speed = 0
  return (view: View | undefined, dt: number, strength: number) => {
    if (!view || !strength || view.mode !== 'walk') {
      speed = lean = 0
      return { roll: 0, widen: 0 }
    }
    const side = (view.vx ?? 0) * Math.cos(view.yaw) - (view.vz ?? 0) * Math.sin(view.yaw)
    const turn = clamp((view.turnRate ?? 0) / 3, -1, 1)
    const stride = view.stride ?? 0
    const cadence = clamp(view.speed / 1.95, 0, 1)
    const roll =
      0.011 * turn -
      0.009 * clamp(side / 2, -1, 1) +
      cadence * (0.0066 * Math.sin(stride - 0.22) + 0.0011 * Math.sin(2 * stride + 0.56))
    lean += (roll - lean) * -Math.expm1(-12 * dt)
    speed += (clamp((view.speed - 1.6) / 2, 0, 1) - speed) * -Math.expm1(-4 * dt)
    return { roll: lean * strength, widen: 2.6 * strength * speed * speed }
  }
}
