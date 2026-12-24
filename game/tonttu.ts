// The elf of the sauna. On Christmas Eve he gets a bowl of porridge on the
// doorstep. He eats it once nobody is near and leaves something in return.
import { homes, type FocusTarget } from './grounds.ts'

export const Visit = { none: 0, saved: 1, out: 2, been: 3, thanked: 4 } as const
export type Visit = (typeof Visit)[keyof typeof Visit]
// On the boards of the porch, below the window of the sauna.
export const step = { x: homes.sauna.x + 0.98, y: homes.sauna.floor, z: homes.sauna.z + homes.sauna.d / 2 + 0.72 }
export const tonttuTarget: FocusTarget = { id: 'tonttu', pos: [step.x, step.y + 0.09, step.z], half: [0.22, 0.13, 0.2], range: 2.9 }
// He is shy, and slow to make up his mind: two hours of the evening.
export const shy = 13
export const patience = 300
export const elf: { now: Visit } = { now: 0 }
// Small steps lead from the porch into the open snow and simply end there.
export const steps = (() => {
  const list: { x: number; z: number; yaw: number; side: number }[] = []
  let x = step.x + 0.35,
    z = step.z + 1,
    yaw = 0.2
  for (let i = 0; i < 46; i++) {
    yaw = 0.35 + 0.55 * Math.sin(i * 0.13) + 0.1 * Math.sin(i * 0.9)
    x += Math.sin(yaw) * 0.17
    z += Math.cos(yaw) * 0.17
    list.push({ x, z, yaw, side: i % 2 ? 1 : -1 })
  }
  return list
})()
