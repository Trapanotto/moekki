import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '../game/engine/index.ts'
import { grid, accumulate, motionBlur } from '../game/world/temporal.ts'
import { faceView, places } from '../game/world/environment.ts'

test('sub-pixel offsets stay inside the pixel and cover all of its quarters', () => {
  assert.equal(grid.length, 8)
  const quarters = new Set()
  for (const [x, y] of grid) {
    assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5)
    quarters.add(`${x < 0}${y < 0}`)
  }
  assert.equal(quarters.size, 4)
  const mean = (i) => grid.reduce((sum, p) => sum + p[i], 0) / grid.length
  assert.ok(Math.abs(mean(0)) < 0.07 && Math.abs(mean(1)) < 0.07)
})

test('accumulation and motion blur follow the same velocity', () => {
  for (const pass of [accumulate, motionBlur]) assert.match(pass, /pathOf\(/)
})

test('the six faces of a light probe look outwards from one point in every direction', () => {
  assert.deepEqual([...places], ['outdoors', 'cabin', 'sauna', 'refuge'])
  const at = new Vector3(3, 2, -5)
  const seen = new Set()
  for (let i = 0; i < 6; i++) {
    const view = faceView(i, at)
    const centre = at.clone().applyMatrix4(view)
    assert.ok(Math.hypot(centre.x, centre.y, centre.z) < 1e-6)
    const e = view.elements
    const forward = [-e[2], -e[6], -e[10]].map(Math.round)
    assert.equal(forward.filter(Boolean).length, 1)
    seen.add(forward.map((n) => n + 0).join())
  }
  assert.equal(seen.size, 6)
})
