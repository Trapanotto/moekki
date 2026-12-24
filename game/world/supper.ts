import { Group, Vector3 } from '../engine/index.ts'
import { envelope, smooth } from '../gesture.ts'
import { helping, mealTime } from '../life.ts'
import { Batch, plain, sequence, type Palette } from './kit.ts'
import { vapor } from './hearth.ts'
import type { hands } from './hands.ts'

const pinch = new Vector3()
type Hands = ReturnType<typeof hands>
// A birch bowl in the left hand and three spoonfuls with the right.
export function supper(rig: Group, p: Palette, { left, right }: Hands) {
  const bowl = new Group(),
    spoon = new Group()
  rig.add(bowl, spoon)
  const b = new Batch()
  b.turn(
    p.ash,
    0,
    0,
    0,
    [
      [0, 0],
      [0.034, 0],
      [0.038, 0.004],
      [0.062, 0.024],
      [0.078, 0.052],
      [0.081, 0.067],
      [0.079, 0.07],
      [0.075, 0.067],
      [0.072, 0.052],
      [0.056, 0.027],
      [0.032, 0.011],
      [0, 0.009],
    ],
    64,
  )
  b.finish(bowl, false)
  const s = new Batch()
  s.oval(p.pine, 0, 0, 0, 0.016, 0.006, 0.022, 20)
  s.stick(p.pine, [0.004, 0.002, 0.016], [0.034, 0.062, 0.122], 0.0044, 0.0058, 12)
  s.oval(p.pine, 0.034, 0.062, 0.122, 0.0062, 0.0062, 0.0062, 12)
  s.finish(spoon, false)
  const foods = [0, 1].map((fish) => {
    const full = new Batch(),
      bite = new Batch(),
      rnd = sequence(77 + fish)
    const cream = plain(fish ? '#f2c87f' : '#d4af78')
    const bits = (
      fish ? ['#fc944c', '#fff3c2', '#cf752e', '#547341'] : ['#f2d9b1', '#caa77c', '#a75d35', '#933647']
    ).map(plain)
    full.pole(cream, 0, 0, 0, 0.0705, 0.003, 0, 0, 0.066, 48)
    for (let i = 0; i < 40; i++) {
      const r = Math.sqrt(rnd()) * 0.061,
        a = rnd() * 6.28,
        w = (0.002 + rnd() ** 3 * 0.007) * (fish ? 1 : 0.65)
      full.oval(bits[i % 4], r * Math.cos(a), 0.0018, r * Math.sin(a), w, w * 0.45, w * 0.8, 8)
    }
    bite.oval(cream, 0, 0.004, 0, 0.013, 0.005, 0.018, 16)
    bite.oval(bits[fish], 0.003, 0.008, 0.002, 0.006, 0.004, 0.005, 10)
    return { full: full.finish(bowl, false), bite: bite.finish(spoon, false) }
  })
  const steam = vapor(bowl, [0, 0.07, 0], 0.07, 0.16, 0xffeddb)
  for (const g of [bowl, spoon]) g.traverse((o) => o.layers.set(1))
  bowl.visible = spoon.visible = false
  return (t: number, time: number, dish: number, sway: number) => {
    const on = time > 0 && time < mealTime
    bowl.visible = spoon.visible = on
    if (!on) return
    const up = envelope(time / mealTime, 0.13, 0.88)
    const breath = sway + 0.002 * Math.sin(t * 1.7)
    bowl.position.set(-0.055, -0.205 - 0.3 * (1 - up) + breath, -0.43)
    bowl.rotation.set(0.12 + 0.02 * Math.sin(t * 1.3), 0, 0.05)
    // Each spoonful leaves its share of the bowl.
    const { count, share } = helping(time)
    const taken = count - 1 + smooth(0.2, 0.34, share)
    const level = 0.054 - 0.0125 * Math.max(0, taken)
    for (const [i, { full, bite }] of foods.entries()) {
      full.visible = i === dish
      full.position.y = level
      full.scale.setScalar(0.52 + 0.48 * ((level - 0.012) / 0.042) ** 0.6)
      bite.visible = i === dish && count > 0 && share > 0.24 && share < 0.66
    }
    steam(t, 0.3 * up)
    const lift = smooth(0.32, 0.58, share) * (1 - smooth(0.7, 0.96, share))
    const dip = envelope(share / 0.4, 0.45, 0.62)
    spoon.position.set(
      -0.035 + 0.045 * lift + 0.012 * dip + 0.055 * (1 - Math.max(dip, lift)),
      bowl.position.y + 0.105 + 0.045 * lift - (0.044 + 0.054 - level) * dip,
      -0.425 + 0.165 * lift,
    )
    spoon.rotation.set(-0.12 * dip + 0.42 * lift, 0.5 + 0.35 * lift, 0)
    spoon.updateWorldMatrix(true, false)
    left.elbowOffset.set(-0.08, -0.03, 0.02)
    // The bowl rests in the open palm, thumb and little finger at its sides.
    left.hold([bowl.position.x, bowl.position.y - 0.012, bowl.position.z + 0.03], [0.235, -0.17, 1.45], 0.45)
    right.elbowOffset.set(0.09, 0.02 * lift, 0)
    const grip = spoon.localToWorld(pinch.set(0.029, 0.052, 0.104))
    rig.worldToLocal(grip)
    right.hold(grip.toArray(), [0.2 + 0.25 * lift, 0.35, 0.5], 0.08, 0.2, 0, 1, 'spoon')
  }
}
