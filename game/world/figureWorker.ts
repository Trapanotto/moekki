import { shapes, skinned, type Slot } from './anatomy.ts'
import type { Look, Pose } from '../interiors.ts'
// One person after the other. Skins that were sent before are not repeated.
const sent = new Set<string>()
self.onmessage = (e: MessageEvent<{ look: Look; pose: Pose }>) => {
  const { look, pose } = e.data
  const all = shapes(look, pose)
  for (const slot of Object.keys(all) as Slot[]) {
    const shape = all[slot]
    if (!shape || sent.has(shape.key)) continue
    sent.add(shape.key)
    const work = skinned(shape)
    let step = work.next()
    while (!step.done) step = work.next()
    const skin = step.value
    self.postMessage({ key: shape.key, skin }, { transfer: [skin.position.buffer, skin.normal.buffer, skin.shade.buffer, skin.index.buffer] })
  }
}
