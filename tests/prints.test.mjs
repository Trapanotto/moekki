import test from 'node:test'
import assert from 'node:assert/strict'
import { SnowMarks, townSheet, tracked } from '../game/world/snowprint.ts'
import { village } from '../game/region.ts'
import { climbTime, ladderRail, rungGrip } from '../game/player.ts'

test('footprints are kept in the village and on the road to it', () => {
  const marks = new SnowMarks(() => {})
  assert.ok(marks.add(200, 40, 0.3))
  assert.ok(marks.add(townSheet.seam, 32, 0.3))
  assert.ok(!marks.add(140, 70, 0))
  const copy = new SnowMarks(() => {})
  assert.ok(copy.restore(marks.export()))
  assert.equal(copy.strokes.length, 2)
  // The sheet covers every place where somebody can leave a mark.
  for (let x = townSheet.seam; x < village.x1; x += 2)
    for (let z = 2; z < village.z1; z += 2)
      if (tracked(x, z, 0.25)) {
        const u = (x - townSheet.x) * townSheet.density,
          v = (z - townSheet.z) * townSheet.density
        assert.ok(u > 20 && v > 20 && u < townSheet.width - 20 && v < townSheet.height - 20)
      }
})

test('hands move up the bathing ladder without letting go of the rail', () => {
  assert.ok(climbTime < 2.5)
  for (const side of [-1, 1]) {
    let last = rungGrip(side, 0.2)
    for (let y = 0.2; y <= 2.1; y += 0.01) {
      const at = rungGrip(side, y)
      assert.ok(Math.hypot(...at.map((v, i) => v - last[i])) < 0.05)
      // Up the post, then over the bend towards the boards.
      assert.ok(at[0] <= last[0] + 1e-9 && at[1] < 0.9)
      last = at
    }
    assert.ok(Math.abs(ladderRail(side, 0.45)[1] - 0.594) < 1e-9)
  }
})
