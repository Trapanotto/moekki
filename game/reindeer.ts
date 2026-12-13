import { smoothstep } from './engine/math.ts'
import type { Weather } from './weather.ts'

export const pasture = { x: 4.5, z: 11.7 }

// The cow and calf browse along the same contour, roughly two metres apart.
export function reindeerPosition(distance: number) {
  const a = distance / 1.475
  return {
    x: pasture.x - 1.61 * Math.sin(a) + 0.061 * (Math.cos(2 * a) - 1),
    z: pasture.z - 1.32 * Math.cos(a) + 0.066 * (1 - Math.cos(2 * a)),
    yaw: Math.atan2(
      -1.32 * Math.sin(a) - 0.132 * Math.sin(2 * a),
      -1.61 * Math.cos(a) - 0.122 * Math.sin(2 * a),
    ),
  }
}

export function herd() {
  let distance = 0,
    speed = 0,
    pause = 10,
    next = 2.48,
    alert = 0
  const animals = [reindeerPosition(0), reindeerPosition(-2.16)]
  return (dt: number, viewer: { x: number; z: number }, weather?: Weather, viewerSpeed = 0) => {
    const storm = smoothstep(weather?.cover ?? 0, 0.53, 0.91)
    const night = weather?.light.midnight ?? 0
    const rush = smoothstep(viewerSpeed, 1.25, 4.0)
    let near = Infinity,
      ahead = Infinity
    for (const { x, z, yaw } of animals) {
      const dx = viewer.x - x,
        dz = viewer.z - z
      near = Math.min(near, Math.hypot(dx, dz))
      ahead = Math.min(ahead, Math.hypot(dx - Math.cos(yaw), dz + Math.sin(yaw)))
    }
    alert = near < 1.6 + 1.66 * rush ? 2.6 : Math.max(0, alert - dt)
    pause = alert ? 0 : Math.max(0, pause - dt)
    // Leave a gap at the muzzle if someone is standing across the route.
    const target =
      (alert ? 1.05 + 0.28 * rush : pause ? 0 : 0.51 - 0.103 * storm) * smoothstep(ahead, 0.86, 1.48)
    speed += (target - speed) * (1 - Math.exp(-dt * (ahead < 1.3 ? 9 : 4)))
    const proposed = distance + speed * dt
    // Never move a collision box over the viewer when rounding a bend.
    const blocked = animals.some((_, i) => {
      const scale = i ? 0.716 : 1
      const { x, z, yaw } = reindeerPosition(proposed - i * 2.16)
      const dx = viewer.x - (x + 0.12 * scale * Math.cos(yaw))
      const dz = viewer.z - (z - 0.12 * scale * Math.sin(yaw))
      return Math.max(Math.abs(dx), Math.abs(dz)) < 0.38 * scale + 0.22
    })
    if (blocked) speed = 0
    else distance = proposed
    if (distance >= next) {
      next += 2.6 + 0.54 * Math.sin(next * 1.2)
      const besideBrush = animals[0].z > pasture.z + 0.12
      if (!alert) pause = besideBrush ? 10 + night * 12 + storm * 15 : 9.8 + 2.4 * Math.sin(next) - storm * 3
    }
    for (let i = 0; i < animals.length; i++) {
      const q = reindeerPosition(distance - 2.16 * i)
      q.yaw = animals[i].yaw + Math.atan2(Math.sin(q.yaw - animals[i].yaw), Math.cos(q.yaw - animals[i].yaw))
      animals[i] = q
    }
    const attention = 1 - smoothstep(near, 2.35 + 0.78 * rush, 5 + 1.52 * rush)
    const resting = smoothstep(pause, 9.5, 14) * (1 - attention) * Math.max(storm, night)
    return { animals, distance, speed, pause, attention, resting }
  }
}
