import test from 'node:test'
import assert from 'node:assert/strict'
import { stickKeys } from '../game/touch.ts'

test('the thumb stick has a rest zone, eight directions and a running rim', () => {
  assert.deepEqual(stickKeys(0.1, -0.1), [])
  assert.deepEqual(stickKeys(0, -0.6), ['KeyW'])
  assert.deepEqual(stickKeys(0.5, 0.5), ['KeyS', 'KeyD'])
  assert.deepEqual(stickKeys(-0.6, 0), ['KeyA'])
  assert.deepEqual(stickKeys(0, -1), ['KeyW', 'ShiftLeft'])
})
