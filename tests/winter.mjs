import { chromium } from './browser.mjs'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

import { targets } from '../game/grounds.ts'
import { controls } from './cabin.mjs'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const { shot, press, ready, go, loc, focus, handsFree } = controls(page, server)

  await go()
  await page.click('[data-panel=options]')
  await page.selectOption('#clockRate', '0.25')
  await press('Escape')
  await page.click('#start')
  await page.waitForSelector('#hud')
  await press('h')
  await shot('talvi-start', 780)
  const setup = (data) => page.evaluate((data) => Object.assign(window.inspectGame.player.s, data), data)
  await loc(5.43, 1.16)
  await focus('gloves')
  await press('e')
  await shot('talvi-gloves', 1110)
  await handsFree()
  await shot('talvi-shelf')
  assert.ok(await page.evaluate(() => window.inspectGame.stay.glovesOff))
  await setup({ wood: 2, held: 'wood' })
  await loc(2.65, -0.39)
  await focus('hearth', targets.hearth)
  await press('e')
  await shot('talvi-wood', 460)
  await ready()
  assert.ok(await page.evaluate(() => window.inspectGame.player.s.laid.hearth))
  await press('e')
  await shot('talvi-fire', 632)
  await ready()
  await loc(2.7, -0.65)
  await focus('cook')
  await press('e')
  await page.click('#oats', { timeout: 3000 })
  await press('e')
  await shot('talvi-stir', 1140)
  await handsFree()
  assert.ok(await page.evaluate(() => window.inspectGame.stay.notes.includes('stir')))
  await shot('talvi-cook')
  await loc(4.55, 1.52, -1.05, -0.34)
  await setup({ water: 3, held: 'water' })
  await shot('talvi-bucket', 790)
  await page.keyboard.down('g')
  await page.waitForFunction(() => window.inspectGame.stay.holding === 'water')
  await shot('talvi-two', 360)
  await press('q')
  await page.keyboard.up('g')
  await handsFree()
  assert.equal(await page.evaluate(() => window.inspectGame.player.s.water), 3)
  await setup({ held: 'coffee', coffee: 3 })
  await loc(4, 0.93, 0.42, -0.55)
  await page.keyboard.down('g')
  await page.waitForFunction(() => window.inspectGame.grasp.active?.kind === 'move')
  await page.waitForTimeout(275)
  await press('Shift+e')
  await page.keyboard.up('g')
  await handsFree()
  await page.waitForFunction(() => window.inspectGame.stay.spills.length > 0, undefined, { timeout: 3000 })
  await shot('talvi-spill')
  await page.waitForTimeout(850)
  const quantity = await page.evaluate(() => window.inspectGame.stay.placed.coffee.quantity)
  assert.ok(quantity < 3)
  await loc(4.21, 1.76, 0.27, -0.14)
  await shot('talvi-house', 780)
  assert.ok(
    await page.evaluate(() => {
      const { stay, player } = window.inspectGame
      return Math.abs(stay.time(player.s) * 4 - player.s.seconds) < 0.01
    }),
  )
  await press('Escape')
  await go()
  assert.equal(await page.inputValue('#clockRate'), '0.25')
  assert.ok(await page.evaluate(() => window.inspectGame.stay.glovesOff))
  assert.equal(await page.evaluate(() => window.inspectGame.stay.placed.coffee.quantity), quantity)
  await page.click('#start')
  await page.waitForSelector('#hud')
  await loc(5.43, 1.16)
  await focus('gloves')
  await press('e')
  await handsFree()
  assert.equal(await page.evaluate(() => window.inspectGame.stay.glovesOff), false)
  assert.equal(await page.evaluate(() => document.querySelector('#lake').getContext('webgl2').getError()), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Passed glove removal and recovery, stove, stirring, two-handed carry, spill, slow clock and reload.',
  )
} finally {
  await browser?.close()
  await server.close()
}
