import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { paths, forestCabin } from '../game/region.ts'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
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
  const shot = async (name) => {
    if (!process.env.MOKKI_STILLS) return
    await page.waitForTimeout(375)
    await page.screenshot({ path: join(process.env.MOKKI_STILLS, name + '.jpg'), quality: 93 })
  }
  const press = (k) => page.keyboard.press(k)
  const ready = () => page.waitForFunction(() => window.inspectGame?.player.timer <= 0)
  const go = async () => {
    await page.goto(server.resolvedUrls.local[0] + '?inspect')
    await page.waitForSelector('#start:enabled', { timeout: 55000 })
  }
  const loc = async (x, z, yaw = 0, pitch = 0) =>
    page.evaluate(
      async ({ x, z, yaw, pitch }) => {
        const p = window.inspectGame.player
        const { floor, eye } = await import('/game/grounds.ts')
        Object.assign(p.view, { x, z, y: floor(x, z) + eye, yaw, pitch })
        p.stop()
      },
      { x, z, yaw, pitch },
    )
  const focus = async (id, target) => {
    await ready()
    const result = await page.evaluate(
      ({ id, target }) => {
        const { player: p, world } = window.inspectGame
        const all = world.grounds.focusExtra(p.s)
        const [x, y, z] = target ?? all.find((t) => t.id === id).pos
        const v = p.view
        v.yaw = Math.atan2(v.x - x, v.z - z)
        v.pitch = Math.atan2(y - v.y, Math.hypot(x - v.x, z - v.z))
        return p.extraFocus() ?? p.focus()
      },
      { id, target },
    )
    assert.equal(result, id, 'aim for ' + id + ' found ' + String(result))
  }
  async function path(points) {
    await page.evaluate((points) => {
      const p = window.inspectGame.player,
        v = p.view
      for (const [x, z] of points) {
        p.keys.add('KeyW')
        for (let i = 0; i < 850 && Math.hypot(v.x - x, v.z - z) > 0.055; i++) {
          v.yaw = Math.atan2(v.x - x, v.z - z)
          p.update(1 / 60, 0.68)
        }
        p.stop()
        if (Math.hypot(v.x - x, v.z - z) > 0.07) throw Error('Blocked at ' + [v.x, v.z] + ' toward ' + [x, z])
      }
    }, points)
  }
  await go()
  await page.click('#start')
  await page.waitForSelector('#hud')
  await press('h')
  if (process.env.MOKKI_STILLS)
    await page.evaluate(() => {
      const { ctx, main } = window.inspectGame.audio
      const stream = ctx.createMediaStreamDestination()
      main.connect(stream)
      const recorder = new MediaRecorder(stream.stream)
      const chunks = []
      recorder.ondataavailable = (e) => chunks.push(e.data)
      window.finishRecording = () =>
        new Promise((resolve) => {
          recorder.onstop = async () => {
            main.disconnect(stream)
            resolve([...new Uint8Array(await new Blob(chunks).arrayBuffer())])
          }
          recorder.stop()
        })
      recorder.start()
    })
  await shot('winter-hof')
  await press('h')
  await press('x')
  await page.click('[data-tool=shovel]')
  await page.evaluate(() => (window.inspectGame.player.view.pitch = -0.86))
  await press('e')
  await page.waitForTimeout(530)
  await shot('winter-schaufel')
  await page.waitForTimeout(710)
  assert.ok(await page.evaluate(() => window.inspectGame.stay.notes.includes('shovel')))
  await press('x')
  await page.click('[data-tool=ski]')
  await page.evaluate(() => (window.inspectGame.player.view.pitch = -1.34))
  await shot('winter-ski')
  if (process.env.MOKKI_STILLS) {
    await page.evaluate(() => (window.inspectGame.player.view.pitch = -1.43))
    await shot('winter-skitief')
    await page.evaluate(() => (window.inspectGame.player.view.pitch = -1.03))
    await shot('winter-skiblick')
    await page.evaluate(() => (window.inspectGame.player.view.pitch = -1.34))
  }
  await press('x')
  await page.click('[data-tool=shoe]')
  await shot('winter-schneeschuh')
  await press('x')
  await page.click('[data-tool=ski]')
  await page.keyboard.down('w')
  await page.waitForTimeout(320)
  await page.keyboard.up('w')
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => window.inspectGame.player.travel), 'ski')
  await press('x')
  await page.click('[data-tool=foot]')
  await loc(4.8, 1.04, 0, 0)
  await page.evaluate(() => {
    const s = window.inspectGame.player.s
    Object.assign(s, { coffee: 3, held: 'coffee', fish: 1 })
    s.fuel.hearth = 120
  })
  await focus('drawer')
  await press('e')
  await page.waitForTimeout(430)
  await shot('winter-kommode')
  assert.ok(await page.evaluate(() => window.inspectGame.stay.drawer))
  await focus('cupboard')
  await press('e')
  await page.waitForTimeout(460)
  assert.ok(await page.evaluate(() => window.inspectGame.stay.cupboard))
  await loc(4.63, 0.78, -1.12, -0.66)
  await press('g')
  const cup = await page.evaluate(() => window.inspectGame.stay.placed.coffee)
  assert.ok(cup && cup.quantity === 3 && cup.pos[1] > 1)
  await shot('winter-tasse')
  if (process.env.MOKKI_STILLS) {
    const samples = await page.evaluate(() => window.finishRecording())
    await writeFile(join(process.env.MOKKI_STILLS, 'winter-audio.webm'), Buffer.from(samples))
  }
  await press('i')
  await page.click('[data-slot=coffee]')
  assert.ok(await page.isDisabled('#equip'))
  assert.match(await page.innerText('#advice'), /aufnehmen/)
  await press('Tab')
  await loc(2.77, -0.45)
  await focus('cook')
  await press('e')
  await page.waitForSelector('#supper', { timeout: 2000 })
  await page.click('#soup')
  assert.equal(await page.evaluate(() => window.inspectGame.player.s.fish), 0)
  await page.evaluate(() => window.inspectGame.stay.advance(window.inspectGame.player.s, 22))
  await press('h')
  await shot('winter-suppe')
  await press('h')
  await press('e')
  assert.ok(await page.evaluate(() => window.inspectGame.stay.notes.includes('dinner')))
  await loc(4.77, -0.6)
  await focus('sleep')
  await press('e')
  await page.click('#morning')
  await page.waitForFunction(() => window.inspectGame.stay.black === 0)
  assert.equal(await page.evaluate(() => window.inspectGame.weather.light.day), 2)
  await shot('winter-morgen')
  await press('Escape')
  await go()
  await page.click('#resumeAt')
  await page.waitForSelector('#hud')
  assert.ok(await page.evaluate(() => window.inspectGame.stay.drawer && window.inspectGame.stay.cupboard))
  assert.deepEqual(await page.evaluate(() => window.inspectGame.stay.placed.coffee), cup)
  assert.ok(await page.evaluate(() => window.inspectGame.world.exportTracks().some((m) => m[3] > 0)))
  await loc(4.63, 0.78)
  await focus('coffee-placed')
  await press('e')
  assert.equal(await page.evaluate(() => window.inspectGame.player.s.coffee), 3)
  await press('3')
  await loc(-7.253, 7.812, -0.488, -0.035)
  await press('h')
  await shot('winter-licht')
  await path([[-7.33, 9.71], paths[2][0], ...paths[3], ...paths[1].slice(6, 10), ...paths[4].slice(0, -1)])
  await page.evaluate(() => {
    window.inspectGame.player.view.yaw = Math.PI + 0.085
    window.inspectGame.player.view.pitch = 0.065
  })
  await shot('winter-anreise')
  await page.evaluate(() => (window.inspectGame.player.view.pitch = 0))
  await path([paths[4].at(-1)])
  await focus('door')
  await shot('winter-kaarna')
  await press('e')
  await page.waitForTimeout(870)
  await path([[forestCabin.x, forestCabin.z]])
  await page.evaluate(() => {
    window.inspectGame.player.view.pitch = -0.12
    window.inspectGame.player.view.yaw = 2.16
  })
  await shot('winter-ofen')
  await focus('refuge')
  await shot('winter-waldhuette')
  await press('e')
  await page.click('#evening')
  await page.waitForFunction(() => window.inspectGame.stay.black === 0)
  await path([
    [forestCabin.x, 87.46],
    paths[4].at(-2),
    ...paths[5].slice(0, -1).reverse(),
    ...paths[1].slice(0, 3).reverse(),
    ...paths[0].slice(0, 5).reverse(),
    [-7.33, 9.71],
  ])
  assert.ok(await page.evaluate(() => window.inspectGame.stay.notes.includes('refuge')))
  await loc(-8.02, -8.3, 0, 0.17)
  await shot('winter-steg')
  assert.equal(await page.evaluate(() => document.getElementById('lake').getContext('webgl2').getError()), 0)
  assert.deepEqual(errors, [])
  console.log('Passed gear, snow, drawer, placement, cooking, rest, reload, hut and both forest trails.')
} finally {
  await browser?.close()
  await server.close()
}
