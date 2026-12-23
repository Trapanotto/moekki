// The game on an emulated phone: loading, thumb stick, looking and buttons.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
})
try {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  assert.equal(await page.isVisible('#menu'), false, 'the title screen waits for the loading bar')
  await page.waitForSelector('#start:enabled', { timeout: 55000 })
  assert.equal(await page.getAttribute('#progress', 'aria-valuenow'), '100')
  assert.equal(await page.inputValue('#quality'), 'eco')
  const folder = process.env.SHOTS
  const shot = async (name) => folder && (await page.screenshot({ path: folder + '/' + name + '.jpg' }))
  await page.waitForTimeout(700)
  await shot('1menu')
  await page.tap('#start')
  await page.waitForSelector('#touch', { state: 'attached' })
  assert.equal(await page.isVisible('#stick'), true)
  const cdp = await context.newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
    })
  const view = () =>
    page.evaluate(() => {
      const { x, z, yaw } = window.inspectGame.player.view
      return { x, z, yaw }
    })
  const box = await page.locator('#stick').boundingBox()
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2
  const before = await view()
  // Walk with one thumb and look around with the other at the same time.
  await touch('touchStart', [cx, cy, 1])
  await touch('touchMove', [cx, cy - 45, 1])
  await touch('touchStart', [cx, cy - 45, 1], [500, 120, 2])
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', [cx, cy - 45, 1], [500 + i * 6, 120, 2])
    await page.waitForTimeout(90)
  }
  await shot('2walk')
  const after = await view()
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 0.25, 'the stick walks')
  assert.ok(Math.abs(after.yaw - before.yaw) > 0.05, 'the second finger looks around')
  await touch('touchEnd')
  await page.waitForTimeout(150)
  assert.equal(await page.evaluate(() => window.inspectGame.player.keys.size), 0, 'released keys')
  await page.tap('[data-code=KeyX]')
  await page.waitForSelector('#gear:not([hidden])')
  await shot('3gear')
  await page.tap('#return')
  await page.waitForSelector('#hud:not([hidden])')
  await page.tap('#pause')
  await page.waitForSelector('#start:visible')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.tap('#start')
  await page.waitForTimeout(500)
  await shot('4portrait')
  assert.deepEqual(errors, [])
  console.log('Passed loading bar, thumb stick, looking, gear, pause and portrait on an emulated phone.')
} finally {
  await browser.close()
  await server.close()
}
