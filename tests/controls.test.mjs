import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bindings } from '../game/controls.ts'
test('remapping swaps conflicts, releases an obsolete key and survives reload', () => {
  const keys = new Bindings()
  keys.assign('E', 'K')
  assert.equal(keys.translate('KeyE'), 'KeyK')
  assert.equal(keys.translate('KeyK'), 'KeyE')
  keys.assign('E', 'U')
  assert.equal(keys.translate('KeyK'), '')
  assert.equal(keys.translate('ArrowRight'), 'ArrowRight')
  assert.equal(new Bindings(keys.keys).labels('E benutzen · K Karte'), 'U benutzen · E Karte')
  assert.equal(new Bindings({ ...keys.keys, F: 'E' }).translate('KeyE'), 'KeyE')
})
