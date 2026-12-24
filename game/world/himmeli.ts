import { Group } from '../engine/index.ts'
import { Batch, plain } from './kit.ts'

// Set by a hand that touches the straws.
let touched = false
export const nudge = () => void (touched = true)
type V3 = [number, number, number]
// A himmeli, the straw mobile that hangs over Finnish tables at Christmas.
// Rye straws on a thread make octahedra, each turning on its own.
export function himmeli() {
  const straw = plain('#d8b061'),
    thread = plain('#8d3a2e')
  straw.roughness = 0.42
  const crystal = (into: Group, r: number, h: number, thick: number, hang: number) => {
    const g = new Group(),
      b = new Batch()
    const rim: V3[] = [0, 1, 2, 3].map((i) => [r * Math.cos((i * Math.PI) / 2), -hang - h, r * Math.sin((i * Math.PI) / 2)])
    const top: V3 = [0, -hang, 0],
      foot: V3 = [0, -hang - 2 * h, 0]
    // Every straw ends a little short of the knot, the thread shows there.
    const stalk = (a: V3, c: V3) => {
      const at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]
      b.stick(straw, at(0.035), at(0.965), thick, thick, 7)
      b.stick(thread, a, c, 0.0007, 0.0007, 4)
    }
    rim.forEach((p, i) => {
      stalk(top, p)
      stalk(p, rim[(i + 1) % 4])
      stalk(p, foot)
    })
    if (hang) b.stick(thread, [0, 0, 0], top, 0.0008, 0.0008, 4)
    b.finish(g)
    into.add(g)
    return { g, rim, foot }
  }
  const root = new Group()
  const heart = crystal(root, 0.15, 0.17, 0.0032, 0.34)
  const small: Group[] = []
  const hung = (at: V3, r: number, hang: number) => {
    const { g } = crystal(heart.g, r, r * 1.12, 0.0022, hang)
    g.position.set(...at)
    small.push(g)
  }
  for (const p of heart.rim) hung(p, 0.058, 0.035)
  hung(heart.foot, 0.078, 0.03)
  hung([0, -0.36, 0], 0.052, 0.05)
  // The heat of the room keeps it moving, a nudge lets it spin.
  let angle = 0,
    speed = 0,
    before = 0
  return {
    root,
    update(t: number) {
      const dt = Math.min(0.1, Math.max(0, t - before))
      before = t
      if (touched) speed = speed > 0 ? -2.4 : 2.4
      touched = false
      speed += (0.13 * Math.sin(t * 0.21) - speed) * (1 - Math.exp(-dt * 0.42))
      angle += speed * dt
      heart.g.rotation.set(0.012 * Math.sin(t * 0.9) + 0.02 * speed * Math.sin(t * 2.1), angle, 0.012 * Math.cos(t * 0.77))
      small.forEach((g, i) => g.rotation.set(0.03 * Math.sin(t * 1.3 + i), -1.7 * angle + 0.5 * Math.sin(t * 0.37 + 2 * i), 0.06 * speed * Math.cos(t * 1.9 + i)))
    },
  }
}
