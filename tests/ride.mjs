import { chromium } from './browser.mjs'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { controls } from './cabin.mjs'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const { shot, press, ready, go, loc, focus } = controls(page, server)
  const pose = () =>
    page.evaluate(() => ({
      ...window.inspectGame.player.sled.pose,
      mode: window.inspectGame.player.view.mode,
    }))
  const checkGL = async () =>
    assert.equal(
      await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getError()),
      0,
    )
  await go()
  await page.click('#start')
  await page.waitForSelector('#hud')
  const start = await pose()
  await page.evaluate(() => {
    const { player: p } = window.inspectGame,
      m = p.sled.pose,
      v = p.view
    v.yaw = Math.atan2(v.x - m.x, v.z - m.z)
    v.pitch = Math.atan2(m.y + 0.77 - v.y, Math.hypot(v.x - m.x, v.z - m.z))
  })
  await shot('kelkka-view')
  const c = Math.cos(start.yaw),
    s = Math.sin(start.yaw)
  await loc(start.x + c * 2.65, start.z - s * 2.65)
  await focus('snowmobile', [start.x, start.y + 0.66, start.z])
  await shot('kelkka-side')
  await press('e')
  await ready()
  assert.equal((await pose()).mode, 'ride')
  await shot('kelkka-ride', 450)
  await page.evaluate(() => {
    window.inspectGame.player.view.pitch = -0.54
  })
  await shot('kelkka-grip')
  await checkGL()
  await press('p')
  await shot('kelkka-photo', 150)
  await press('p')
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectGame.player.sled.pose.distance > 1.04, undefined, {
    timeout: 3200,
  })
  await page.keyboard.down('a')
  await page.waitForTimeout(245)
  await page.keyboard.up('a')
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.inspectGame.player.sled.pose.speed === 0)
  await page.keyboard.up('Space')
  const arrived = await pose()
  assert.ok(Math.hypot(arrived.x - start.x, arrived.z - start.z) > 1)
  await press('e')
  await ready()
  assert.equal((await pose()).mode, 'walk')
  await shot('kelkka-rest')
  const tracks = await page.evaluate(() => window.inspectGame.world.exportTracks())
  assert.ok(tracks.some((m) => m[5] === 7) && tracks.some((m) => m[5] === 8))
  await checkGL()
  await go()
  const loaded = await pose()
  assert.ok(Math.hypot(loaded.x - arrived.x, loaded.z - arrived.z) < 0.001)
  assert.equal(loaded.speed, 0)
  assert.equal(loaded.mode, 'walk')
  assert.deepEqual(errors, [])
  console.log(
    'Passed mounting, photo, moving, braking, dismount, track marks and reloading the parked snowmobile.',
  )
} finally {
  await browser?.close()
  await server.close()
}
