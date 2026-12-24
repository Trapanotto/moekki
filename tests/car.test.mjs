import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, houses } from '../game/village.ts'
import { laneOffset, roadHalf } from '../game/region.ts'

test('parked cars keep the road free and stand clear of the houses', () => {
  for (const c of cars) {
    for (const [e, s] of [[2.3, 0.85], [2.3, -0.85], [-2.3, 0.85], [-2.3, -0.85]]) {
      const x = c.x + Math.sin(c.yaw) * e + Math.cos(c.yaw) * s,
        z = c.z + Math.cos(c.yaw) * e - Math.sin(c.yaw) * s
      assert.ok(laneOffset(x, z) > roadHalf, `${c.paint} stands ${laneOffset(x, z).toFixed(2)} m from the middle of the road`)
      for (const h of houses) {
        const side = h.turn % 2 === 1
        const inside = Math.abs(x - h.x) < (side ? h.d : h.w) / 2 && Math.abs(z - h.z) < (side ? h.w : h.d) / 2
        assert.ok(!inside, `${c.paint} stands in ${h.id}`)
      }
    }
  }
})
