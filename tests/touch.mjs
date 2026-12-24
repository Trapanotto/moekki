// The game on an emulated phone: loading, stick, and every group of buttons.
import { chromium } from './browser.mjs'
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
  const player = (f, arg) => page.evaluate(f, arg)
  const button = (id) => page.locator(`#actions button[data-id=${id}]`)
  const middle = async (locator) => {
    const b = await locator.boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const verbs = () => page.locator('#actions button:not([hidden])').allInnerTexts()
  const before = await view()
  // Walk with one thumb and look around with the other at the same time. The
  // stick comes to the thumb, it need not land on the drawn circle.
  const [cx, cy] = [190, 250]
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
  // A gentle push is a slow walk.
  await touch('touchMove', [cx, cy - 16, 1], [548, 120, 2])
  await page.waitForTimeout(500)
  assert.ok((await player(() => window.inspectGame.player.view.speed)) < 1.6, 'a gentle push walks slowly')
  await touch('touchEnd')
  await page.waitForTimeout(150)
  assert.deepEqual(
    await player(() => [window.inspectGame.player.keys.size, window.inspectGame.player.stick.y]),
    [0, 0],
    'released stick',
  )
  assert.deepEqual(await verbs(), ['Springen', 'Schneeball'], 'only what makes sense while walking')

  // Lantern, equipment and photo sit behind one button.
  const extra = async (key) => {
    await page.tap('#more')
    await page.tap(`#extras [data-key=${key}]`)
  }
  await extra('KeyL')
  await page.waitForFunction(() => window.inspectGame.player.s.lamp)
  await page.waitForFunction(() => window.inspectGame.player.timer <= 0)
  await extra('KeyL')
  await page.waitForFunction(() => !window.inspectGame.player.s.lamp)
  await page.waitForFunction(() => window.inspectGame.player.timer <= 0)
  await extra('KeyX')
  await page.waitForSelector('#gear:not([hidden])')
  await shot('3gear')
  await page.tap('[data-tool=axe]')
  await button('stow').waitFor({ state: 'visible' })
  assert.doesNotMatch(await page.innerText('#toast'), /\b[EX]\b/, 'no keys in the messages')
  await button('stow').tap()
  await button('stow').waitFor({ state: 'hidden' })

  await extra('KeyP')
  await page.waitForSelector('#photo:not([hidden])')
  assert.equal(await page.isVisible('#stick'), false)
  await shot('5photo')
  const wide = await player(() => window.inspectGame.player.view.fov)
  await touch('touchStart', [380, 200, 1], [460, 200, 2])
  await touch('touchMove', [340, 200, 1], [500, 200, 2])
  await touch('touchEnd')
  assert.ok((await player(() => window.inspectGame.player.view.fov)) < wide - 5, 'two fingers zoom')
  const download = page.waitForEvent('download')
  await page.tap('#photo .shutter')
  assert.match((await download).suggestedFilename(), /^Mökki-\d+\.png$/)
  await page.tap('#photo .done')
  await page.waitForSelector('#hud:not([hidden])')
  await page.locator('#photo').waitFor({ state: 'hidden' })

  // Snowmobile: mount, throttle and steer with two thumbs, brake, dismount.
  await player(async () => {
    const { floor, eye } = await import('/game/grounds.ts')
    const { player: p } = window.inspectGame,
      m = p.sled.pose,
      v = p.view
    v.x = m.x + Math.cos(m.yaw) * 2.65
    v.z = m.z - Math.sin(m.yaw) * 2.65
    v.y = floor(v.x, v.z) + eye
    v.yaw = Math.atan2(v.x - m.x, v.z - m.z)
    v.pitch = Math.atan2(m.y + 0.66 - v.y, Math.hypot(v.x - m.x, v.z - m.z))
    p.stop()
  })
  await button('main').tap()
  await button('gas').waitFor({ state: 'visible' })
  const gas = await middle(button('gas'))
  await page.waitForTimeout(300)
  await touch('touchStart', [...gas, 1])
  await touch('touchStart', [...gas, 1], [150, 300, 2])
  await touch('touchMove', [gas[0], gas[1] - 40, 1], [135, 300, 2])
  await page.waitForTimeout(700)
  await shot('6ride')
  const ride = await player(() => ({
    speed: window.inspectGame.player.sled.pose.speed,
    steer: window.inspectGame.player.sled.pose.steer,
    keys: [...window.inspectGame.player.keys].sort(),
  }))
  assert.ok(ride.speed > 0.8, 'the throttle drives: ' + ride.speed)
  assert.ok(ride.steer > 0.02 && ride.steer < 0.4, 'the stick steers gradually: ' + ride.steer)
  assert.deepEqual(ride.keys, ['KeyW', 'ShiftLeft'], 'sliding up is full throttle')
  await touch('touchEnd')
  const brake = await middle(button('brake'))
  await touch('touchStart', [...brake, 1])
  await button('leave').waitFor({ state: 'visible' })
  await touch('touchEnd')
  await button('leave').tap()
  await page.waitForFunction(() => window.inspectGame.player.view.mode === 'walk')
  await page.waitForFunction(() => window.inspectGame.player.timer <= 0)

  // Fishing with a single button that changes its verb.
  await player(async () => {
    const { targets, floor, eye } = await import('/game/grounds.ts')
    const v = window.inspectGame.player.view,
      [x, y, z] = targets.pier
    Object.assign(v, { x: x + 0.6, z: z + 1.4, y: floor(x + 0.6, z + 1.4) + eye })
    v.yaw = Math.atan2(v.x - x, v.z - z)
    v.pitch = Math.atan2(y - v.y, Math.hypot(v.x - x, v.z - z))
    window.inspectGame.player.stop()
  })
  await button('main').tap()
  await page.waitForFunction(() => window.inspectGame.player.view.mode === 'pier')
  await page.waitForFunction(() => window.inspectGame.player.timer <= 0)
  await page.locator('#actions button', { hasText: 'Auswerfen' }).tap()
  await page.waitForFunction(() => window.inspectGame.player.fishing.phase === 'cast')
  // Do not wait for a fish. Skip to the bite, then play the strike for real.
  await player(() => Object.assign(window.inspectGame.player.fishing, { phase: 'bite', elapsed: 0 }))
  await page.locator('#actions button', { hasText: 'Anschlagen' }).waitFor()
  const rod = await middle(button('main'))
  await touch('touchStart', [...rod, 1])
  await page.waitForFunction(() => window.inspectGame.player.fishing.phase === 'fight')
  await page.waitForTimeout(120)
  assert.ok(await player(() => window.inspectGame.player.keys.has('KeyR')), 'the button reels while held')
  await shot('7fight')
  await touch('touchEnd')
  await player(() => window.inspectGame.player.fishing.reset())
  await button('stand').tap()
  await page.waitForFunction(() => window.inspectGame.player.view.mode === 'walk')
  await page.tap('#pause')
  await page.waitForSelector('#start:visible')
  // The whole menu fits a small phone.
  await page.setViewportSize({ width: 667, height: 375 })
  await page.waitForTimeout(200)
  await shot('8pause')
  for (const id of ['start', 'openPack', 'journal', 'reset']) {
    const b = await page.locator('#' + id).boundingBox()
    assert.ok(b.y >= 0 && b.y + b.height <= 375 && b.height >= 44, id + ' is within reach')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.tap('#start')
  await page.waitForTimeout(500)
  await shot('4portrait')
  assert.deepEqual(errors, [])
  console.log('Passed loading bar, stick, looking, lantern, gear, photo, snowmobile, fishing, menu and portrait on an emulated phone.')
} finally {
  await browser.close()
  await server.close()
}
