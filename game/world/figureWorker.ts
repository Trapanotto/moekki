import { shapes, skinned, type Slot } from './anatomy.ts'
import type { Look, Pose } from '../interiors.ts'
// One part of one person at a time.
self.onmessage = (e: MessageEvent<{ look: Look; pose: Pose; slot: Slot }>) => {
  const { look, pose, slot } = e.data
  const shape = shapes(look, pose)[slot]!
  const work = skinned(shape)
  let step = work.next()
  while (!step.done) step = work.next()
  const skin = step.value
  self.postMessage({ key: shape.key, skin }, { transfer: [skin.position.buffer, skin.normal.buffer, skin.shade.buffer, skin.index.buffer, ...(skin.uv ? [skin.uv.buffer] : []), ...(skin.image ? [skin.image.buffer] : [])] })
}
