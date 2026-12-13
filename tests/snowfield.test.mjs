import test from 'node:test'
import assert from 'node:assert/strict'
import { snowfield, terrain, columns } from '../game/world/snowfield.ts'

test('Worker snow buffers keep winding and dimensions and are used without copying', () => {
  const grid = snowfield()
  const n = grid.position.length / 3
  assert.equal(n % (columns + 1), 0)
  assert.equal(grid.indices.length, columns * (n / (columns + 1) - 1) * 6)
  assert.deepEqual(Array.from(grid.indices.subarray(0, 6)), [0, columns + 1, 1, 1, columns + 1, columns + 2])
  assert.equal(grid.indices.at(-1), n - 1)
  const geo = terrain(grid)
  assert.equal(geo.index.array, grid.indices)
  for (const key of ['position', 'normal', 'uv', 'color']) {
    assert.equal(geo.attributes[key].count, n)
    assert.equal(geo.attributes[key].array, grid[key])
    assert.ok(grid[key].every(Number.isFinite))
  }
  assert.ok(grid.normal[1] > 0.5)
  assert.ok(grid.seed > 0 && grid.seed < 4294967296)
})
