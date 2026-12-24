// The firewood cycle: fell, load, haul, split, stack, then a cold and a warm night.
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const { shot, press, ready, go, loc, focus } = controls(page, server)
  const state = () => page.evaluate(() => structuredClone(window.inspectGame.player.s))
  await go()
  await page.click('#start')
  // Stand in front of a tree in the forest with the snowmobile parked close by.
  const found = await page.evaluate(async () => {
    const { floor, eye } = await import('/game/grounds.ts')
    const { player: p, stay, world } = window.inspectGame
    stay.tool = 'axe'
    for (let r = 20; r < 60; r += 0.7)
      for (let a = 0; a < 6.28; a += 0.03) {
        const x = Math.sin(a) * r,
          z = 20 + Math.cos(a) * r
        const aim = z > 16 && !p.world.blocked(x, z, p.s) && world.timber.aim(x, z, 0)
        if (!aim || aim.cut) continue
        Object.assign(p.view, { x, z, y: floor(x, z) + eye, yaw: 0, pitch: -0.1 })
        p.stop()
        for (const dx of [4, -4])
          for (const dz of [3, -1, 6])
            if (!p.world.blocked(x + dx, z + dz, p.s)) {
              Object.assign(p.sled.pose, { x: x + dx, z: z + dz })
              p.sled.stop()
              return true
            }
      }
  })
  assert.ok(found)
  for (let i = 0; i < 40 && (await state()).load < 2; i++) {
    // Follow the trunk once it lies on the ground.
    await page.evaluate(() => {
      const { player: p, world } = window.inspectGame
      const c = world.timber.cuts[0]
      if (c?.stage !== 'down' && c?.stage !== 'bolts') return
      const x = c.trunk.x - Math.sin(c.yaw) * 1.2,
        z = c.trunk.z - Math.cos(c.yaw) * 1.2
      p.view.x = x + Math.cos(c.yaw)
      p.view.z = z - Math.sin(c.yaw)
      p.view.yaw = Math.atan2(p.view.x - x, p.view.z - z)
    })
    await press('e')
    // Both arms carry a round before the axe swings again.
    await page.waitForFunction(
      () => !window.inspectGame.stay.chopping && !window.inspectGame.world.timber.lifts.length,
    )
  }
  assert.equal((await state()).load, 2, 'rounds go onto the snowmobile')
  assert.equal((await state()).wood, 0)
  await shot('holz-schlitten')
  // Home again. Getting off next to the block unloads.
  const pose = await page.evaluate(() => {
    const { player: p, stay } = window.inspectGame
    stay.tool = undefined
    Object.assign(p.sled.pose, { x: -1, z: 9.5 })
    p.sled.stop()
    return { ...p.sled.pose }
  })
  await loc(pose.x + Math.cos(pose.yaw) * 1.7, pose.z - Math.sin(pose.yaw) * 1.7)
  await focus('snowmobile', [pose.x, pose.y + 0.6, pose.z])
  const rounds = (await state()).rounds
  await press('e')
  await ready()
  assert.equal(await page.evaluate(() => window.inspectGame.player.view.mode), 'ride')
  await press('e')
  await ready()
  assert.equal((await state()).load, 0)
  assert.equal((await state()).rounds, rounds + 2)
  await loc(0.25, 6.62)
  await focus('chop', [0.25, 1.02, 5.25])
  await press('e')
  await ready()
  assert.deepEqual([(await state()).rounds, (await state()).wood], [rounds + 1, 2])
  await shot('holz-hof')
  await loc(3.4, -0.4)
  await focus('rack')
  const rack = (await state()).rack
  await press('e')
  assert.deepEqual([(await state()).rack, (await state()).wood], [rack + 2, 0])
  await press('e')
  assert.equal((await state()).wood, 4)
  await press('e')
  await shot('holz-korb')
  const night = async (store) => {
    await page.evaluate((n) => {
      const { player: p, stay } = window.inspectGame
      p.s.rack = n
      p.s.fuel.hearth = 150
      // Always go to bed at six in the evening.
      p.s.seconds += (3600 - (stay.time(p.s) % 3600)) % 3600
    }, store)
    await loc(4.9, -0.8)
    await focus('sleep')
    await press('e')
    const promise = await page.innerText('#bedtime')
    await page.click('#morning')
    await page.waitForFunction(() => window.inspectGame.stay.wake && !window.inspectGame.stay.black && !window.inspectGame.player.rising)
    return [promise, await page.evaluate(() => window.inspectGame.player.chill), await state()]
  }
  const [warn, cold, morning] = await night(1)
  assert.match(warn, /reicht bis etwa/)
  assert.ok(cold > 0.4 && morning.warmth < 9)
  assert.equal(await page.isVisible('#gauge'), true, 'the chill shows after a cold night')
  const [promise, warm, cosy] = await night(12)
  assert.match(promise, /bis zum Morgen/)
  assert.ok(warm === 0 && cosy.warmth >= 15 && cosy.rack === 2)
  await press('j')
  assert.match(await page.innerText('#stores'), /Holzkorb 2 \/ 14/)
  assert.match(await page.innerText('#moments'), /Warm durch die Polarnacht/)
  assert.deepEqual(errors, [])
  console.log('Passed felling, loading, hauling, splitting, stacking, a cold and a warm night.')
} finally {
  await browser?.close()
  await server.close()
}
