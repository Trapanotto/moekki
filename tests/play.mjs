import { controls } from './cabin.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { paths, docked } from '../game/region.ts'
import { targets, start } from '../game/grounds.ts'

// The inspection hook exists only on Vite's development server. Drive the same
// fixed-step walker as the keyboard, including every collision along each route.
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const { shot } = controls(page, server)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  page.setDefaultTimeout(15000)
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  await page.waitForSelector('#start:enabled', { timeout: 40000 })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelectorAll('[id]').length ===
        new Set([...document.querySelectorAll('[id]')].map((x) => x.id)).size,
    ),
    true,
  )
  console.log(
    'Opening scene',
    await page.evaluate(async () => {
      const frames = []
      for (let i = 0; i < 24; i++) frames.push(await new Promise(requestAnimationFrame))
      const times = frames
        .slice(1)
        .map((f, i) => f - frames[i])
        .sort((a, b) => a - b)
      return { ...window.inspectGame.stats(), medianMs: times[11] }
    }),
  )
  const glCheck = async () => {
    const error = await page.evaluate(() => document.querySelector('#lake').getContext('webgl2').getError())
    assert.equal(error, 0, 'WebGL 2 draw calls should succeed')
  }
  await glCheck()
  const press = (key) => page.keyboard.press(key)
  const mode = () => page.evaluate(() => window.inspectGame.player.view.mode)
  const state = () => page.evaluate(() => window.inspectGame.player.s)
  const ready = () => page.waitForFunction(() => window.inspectGame.player.timer <= 0)
  async function walk(...points) {
    await page.evaluate((points) => {
      const p = window.inspectGame.player,
        v = p.view
      if (v.mode !== 'walk') throw Error('Walking while ' + v.mode)
      for (const [x, z] of points) {
        p.keys.add('KeyW')
        for (let i = 0; i < 500 && Math.hypot(v.x - x, v.z - z) > 0.045; i++) {
          v.yaw = Math.atan2(v.x - x, v.z - z)
          p.update(1 / 60, false)
        }
        p.keys.clear()
        if (Math.hypot(v.x - x, v.z - z) > 0.05)
          throw Error('Obstruction at ' + [v.x, v.z] + ' towards ' + [x, z])
      }
      for (let i = 0; i < 24; i++) p.update(1 / 60, false)
    }, points)
  }
  async function use(id, at = targets[id]) {
    await ready()
    const focus = await page.evaluate(([x, y, z]) => {
      const p = window.inspectGame.player,
        v = p.view
      v.yaw = Math.atan2(v.x - x, v.z - z)
      v.pitch = Math.atan2(y - v.y, Math.hypot(v.x - x, v.z - z))
      return p.focus()
    }, at)
    assert.equal(focus, id)
    await press('e')
  }
  await page.click('[data-panel=guide]')
  await page.click('#configureKeys')
  await page.click('#keyList button[aria-label^="Benutzen"]')
  await press('u')
  assert.equal(await page.innerText('#prompt kbd'), 'U')
  await page.click('#resetKeys')
  await page.click('#return')
  await page.click('#return')
  await page.click('[data-panel=options]')
  await page.click('#openCamera')
  await page.waitForSelector('#camera')
  assert.equal(await page.inputValue('#distortion'), '100')
  await page.fill('#exposure', '-0.4')
  await page.fill('#movement', '0')
  await page.fill('#distortion', '0')
  await page.fill('#sharpness', '70')
  for (const id of ['shafts', 'autoExposure', 'glare', 'bounce', 'reflections']) await page.uncheck('#' + id)
  await glCheck()
  await page.click('#return')
  await page.waitForSelector('#options')
  await page.selectOption('#forecast', 'squall')
  await page.waitForFunction(() => window.inspectGame.weather.cover > 0.75)
  const depth = await page.evaluate(() => window.inspectGame.weather.depth)
  await page.selectOption('#forecast', 'clear')
  await page.waitForFunction(() => window.inspectGame.weather.cover < 0.15)
  assert.ok((await page.evaluate(() => window.inspectGame.weather.depth)) > depth)
  await page.selectOption('#forecast', 'flurries')
  await page.selectOption('#quality', 'eco')
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await glCheck()
  assert.equal(await page.isDisabled('#shafts'), true)
  await page.fill('#snow', '25')
  await page.fill('#pace', '105')
  await page.fill('#pace', '100')
  await page.fill('#angle', '70')
  await page.check('#diagnostics')
  await page.selectOption('#quality', 'high')
  await page.click('#return')
  await page.click('#start')
  await page.waitForSelector('#hud')
  await page.waitForFunction(() => window.inspectGame.audio?.ctx.state === 'running')
  await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('FPS'))
  assert.equal(await page.evaluate(() => window.inspectGame.player.view.fov), 70)
  await press('Tab')
  await page.waitForSelector('#pack')
  await press('Tab')
  await page.waitForSelector('#hud')
  const level = () =>
    page.evaluate(async () => {
      const { audio } = window.inspectGame
      const meter = audio.ctx.createAnalyser()
      audio.main.connect(meter)
      await new Promise((resolve) => setTimeout(resolve, 310))
      const signal = new Float32Array(meter.fftSize)
      meter.getFloatTimeDomainData(signal)
      audio.main.disconnect(meter)
      return Math.max(...signal.map(Math.abs))
    })
  assert.ok((await level()) > 0.0005)
  await press('m')
  assert.ok((await level()) < 0.001)
  await press('m')
  assert.ok((await level()) > 0.0005)
  const position = () => page.evaluate(() => window.inspectGame.player.anchor())
  await press('v')
  await page.waitForSelector('#camera')
  const pausedForCamera = await state()
  assert.equal(await page.isDisabled('#shafts'), false)
  assert.equal(await page.inputValue('#exposure'), '-0.4')
  await page.click('#defaultCamera')
  assert.equal(await page.inputValue('#exposure'), '0')
  assert.equal(await page.inputValue('#distortion'), '100')
  for (const id of ['shafts', 'autoExposure', 'glare', 'bounce', 'reflections'])
    assert.equal(await page.isChecked('#' + id), true)
  await page.fill('#movement', '59')
  assert.deepEqual(await state(), pausedForCamera)
  await press('v')
  await page.waitForSelector('#hud')
  await glCheck()
  assert.deepEqual(await position(), start)
  await press('i')
  await page.waitForSelector('#pack')
  await press('1')
  assert.ok(await page.isDisabled('#equip'))
  assert.match(await page.innerText('#advice'), /Hackklotz/)
  await press('4')
  assert.ok(await page.isEnabled('#equip'))
  assert.equal(await page.innerText('#itemName'), 'Sturmlaterne')
  const openedAt = (await state()).seconds
  const model = page.locator('#model')
  const modelBox = await model.boundingBox()
  const preview = await model.screenshot()
  await page.mouse.move(modelBox.x + modelBox.width * 0.45, modelBox.y + modelBox.height * 0.45)
  await page.mouse.down()
  await page.mouse.move(modelBox.x + modelBox.width * 0.75, modelBox.y + modelBox.height * 0.57, { steps: 7 })
  await page.mouse.up()
  await press('ArrowLeft')
  assert.ok(!(await model.screenshot()).equals(preview))
  assert.equal((await state()).seconds, openedAt)
  assert.equal(await page.evaluate(() => document.getElementById('model').getContext('webgl2').getError()), 0)
  await page.click('#equip')
  await page.waitForSelector('#hud')
  await ready()
  assert.ok((await state()).lamp)
  await press('4')
  await ready()
  assert.equal((await state()).lamp, false)
  await page.keyboard.down('w')
  const walkTimes = await page.evaluate(async () => {
    const frames = []
    for (let i = 0; i < 25; i++) frames.push(await new Promise(requestAnimationFrame))
    return frames
      .slice(1)
      .map((f, i) => f - frames[i])
      .sort((a, b) => a - b)
  })
  console.log('Walking frame intervals (ms)', { median: walkTimes[11], p95: walkTimes[22] })
  await page.waitForFunction((z) => window.inspectGame.player.view.z < z - 1.5, start.z)
  await page.keyboard.up('w')
  await page.waitForFunction(() => window.inspectGame.player.view.speed === 0)
  await walk([-6.24, 6.68], [-3.31, 6.72], [0.25, 6.75])
  await use('chop')
  await press('q')
  await ready()
  assert.equal((await state()).wood, 0)
  await use('chop')
  await ready()
  assert.equal((await state()).wood, 2)
  await ready()
  assert.equal((await state()).held, 'wood')
  await press('Tab')
  await page.waitForSelector('#pack')
  assert.equal(await page.innerText('#equip'), 'Verstauen')
  await press('e')
  await page.waitForSelector('#hud')
  assert.equal((await state()).held, null)
  await press('1')
  assert.equal((await state()).held, 'wood')
  assert.equal((await state()).wood, 2)
  await walk([3, 6.75], [4.48, 7.76])
  await page.evaluate(() => {
    const player = window.inspectGame.player
    player.view.yaw = Math.PI
    player.view.pitch = -0.11
  })
  await page.waitForFunction(() => window.inspectGame.player.s.memories.includes('reindeer'))
  await walk([4, 4.42])
  await use('cabin')
  await ready()
  assert.equal((await state()).door.cabin, true)
  await walk([4, -0.58])
  await use('radio')
  await ready()
  assert.equal((await state()).radio, 1)
  await ready()
  assert.ok((await level()) > 0.0005)
  await use('radio')
  await ready()
  assert.equal((await state()).radio, 2)
  await use('hearth')
  await ready()
  assert.equal((await state()).fuel.hearth, 0)
  await use('hearth')
  await ready()
  assert.ok((await state()).fuel.hearth > 0)
  await walk([4, 4.82], [-1.15, 4.39], [-2.7, 3.1])
  await walk([-5.67, 3.16], [-7.21, -0.74], [-8.2, -4], [-8.2, -9.2])
  await use('water')
  assert.equal((await state()).water, 0)
  await ready()
  assert.equal((await state()).water, 3)
  assert.equal((await state()).held, 'water')
  await walk([-8.2, -11.92])
  let pictureOfCatch
  for (const [id, expected] of [
    ['pier', 'pier'],
    ['ladder', 'dip'],
    ['boat', 'float'],
  ]) {
    await use(id)
    assert.equal(await mode(), expected)
    if (id === 'pier') {
      await ready()
      await page.waitForFunction(() => window.inspectGame.player.s.memories.includes('sky'))
      await press('r')
      const phase = (key) =>
        page.waitForFunction((key) => window.inspectGame.player.fishing.phase === key, key)
      await phase('wait')
      await press('j')
      await page.waitForSelector('#diary')
      const elapsed = () => page.evaluate(() => window.inspectGame.player.fishing.seconds)
      const before = await elapsed()
      await page.waitForTimeout(280)
      assert.equal(await elapsed(), before)
      await press('j')
      await phase('bite')
      await page.keyboard.down('r')
      assert.equal(await page.evaluate(() => window.inspectGame.player.fishing.phase), 'fight')
      await page.waitForSelector('#gauge:not([hidden])')
      // Hold R, but let go whenever the fish runs.
      await page.evaluate(
        () =>
          new Promise((done) => {
            const { player: p } = window.inspectGame
            const crank = () => {
              const { phase, running } = p.fishing
              if (phase !== 'fight') return done()
              if (running) p.keys.delete('KeyR')
              else p.keys.add('KeyR')
              requestAnimationFrame(crank)
            }
            crank()
          }),
      )
      await page.keyboard.up('r')
      await phase('catch')
      await press('p')
      const pose = await elapsed()
      await press('b')
      const hdr = await page.evaluate(
        () => !!document.querySelector('#lake').getContext('webgl2').getExtension('EXT_color_buffer_float'),
      )
      assert.match(await page.innerText('#lens'), hdr ? /Fokus/ : /HDR/)
      await press('=')
      assert.match(await page.innerText('#lens'), /\+0,25 EV/)
      await page.waitForTimeout(120)
      await glCheck()
      const picture = page.waitForEvent('download')
      await press('Enter')
      pictureOfCatch = await picture
      assert.equal(await elapsed(), pose)
      await press('p')
      await press('r')
      await phase('idle')
      assert.ok((await state()).memories.includes('fish'))
      await glCheck()
    }
    if (id === 'boat') {
      await page.keyboard.down('w')
      await page.waitForFunction(() => window.inspectGame.player.view.z < -13.32)
      await page.keyboard.up('w')
      await page.evaluate(() => {
        const p = window.inspectGame.player
        p.keys.add('KeyW')
        for (let i = 0; i < 1900; i++) p.update(1 / 60, false)
        p.keys.clear()
      })
      await ready()
      await press('e')
      await ready()
      assert.equal(await mode(), 'walk')
      assert.ok((await position()).z < -112)
      await walk([-8.2, -125], [-8.2, -115])
      await use('boat', [docked.x, 0.56, docked.z])
      assert.equal(await mode(), 'float')
    }
    await ready()
    await press('e')
    if ((await mode()) === 'float') {
      // Only a second press gives up a crossing.
      assert.match(await page.innerText('#toast'), /Noch einmal E/)
      await press('e')
    }
    assert.equal(await mode(), 'walk')
  }
  await walk([-8.2, -1.01], [-2.2, -2.58])
  assert.equal((await state()).door.sauna, true)
  await walk([-2.2, -5.75])
  await use('sauna', [-2.84, 1.54, -3.41])
  await ready()
  await use('kiuas')
  await ready()
  assert.equal((await state()).fuel.kiuas, 0)
  await use('kiuas')
  await ready()
  assert.ok((await state()).fuel.kiuas > 0)
  await press('j')
  await page.waitForSelector('#diary')
  await page.waitForFunction(() => window.inspectGame.audio.ctx.state === 'suspended')
  const weather = () => page.evaluate(() => window.inspectGame.weather)
  const still = await weather()
  const paused = await state()
  await page.waitForTimeout(200)
  assert.deepEqual(await state(), paused)
  assert.deepEqual(await weather(), still)
  await press('j')
  await page.waitForSelector('#hud')
  await page.waitForFunction(() => window.inspectGame.player.s.heat >= 60, undefined, { timeout: 45000 })
  await use('ladle')
  await shot('talvi-pour', 835)
  await ready()
  await shot('talvi-steam', 120)
  assert.equal((await state()).water, 2)
  await page.waitForFunction(() => window.inspectGame.player.s.heat >= 60)
  await walk([-1.8, -5.95])
  await use('vihta')
  await ready()
  await use('bench')
  assert.equal(await mode(), 'bench')
  await ready()
  await press('e')
  await walk([-2.2, -5.7])
  await use('sauna')
  await ready()
  await walk([-2.2, -2.57], [-1.26, 0.1], [-1.27, 3.1], [-2.7, 3.07])
  await use('coffee')
  await ready()
  await page.waitForFunction(() => window.inspectGame.player.s.brew >= 7)
  await use('coffee')
  await ready()
  await page.waitForFunction(() => window.inspectGame.player.s.brew >= 14)
  await use('coffee')
  await page.waitForFunction(() => window.inspectGame.player.gesture()?.progress > 0.36)
  await press('f')
  assert.equal((await state()).coffee, 0)
  assert.doesNotMatch(await page.innerText('#toast'), /F zum Trinken/)
  await ready()
  assert.equal((await state()).coffee, 3)
  await press('f')
  await ready()
  assert.deepEqual(
    new Set((await state()).memories),
    new Set(['wood', 'sky', 'fire', 'row', 'steam', 'coffee', 'swim', 'radio', 'reindeer', 'fish', 'vihta']),
  )
  await press('p')
  assert.ok(await page.isHidden('#hud'))
  const download = page.waitForEvent('download')
  await press('Enter')
  assert.match((await download).suggestedFilename(), /^Mökki-\d+\.png$/)
  await press('p')
  assert.ok(await page.isVisible('#hud'))
  await press('Escape')
  await page.waitForSelector('#menu')
  const saved = await state()
  const anchor = await position()
  await page.click('#start')
  assert.deepEqual(await position(), anchor)
  await press('Escape')
  await page.waitForSelector('#menu')
  const pausedAgain = await state()
  await glCheck()
  await page.reload()
  await page.waitForSelector('#start:enabled', { timeout: 40000 })
  assert.deepEqual((await state()).memories, saved.memories)
  assert.deepEqual(await state(), pausedAgain)
  assert.deepEqual(await position(), start)
  assert.equal((await state()).radio, 2)
  await page.click('#journal')
  await page.click('#toAlbum')
  await page.waitForFunction(() => document.getElementById('print').naturalWidth === 1280)
  assert.equal(await page.innerText('#pageCount'), '1 / 2')
  await press('ArrowRight')
  assert.equal(await page.innerText('#pageCount'), '2 / 2')
  assert.match(
    await page.innerText('#sceneName'),
    /^(Ein Barsch|Eine Forelle|Eine Maräne) am (Hüttensteg|Oststeg)$/,
  )
  await page.click('#return')
  await page.waitForSelector('#diary')
  await page.click('#return')
  // A saved interior position used to put returning players back inside.
  await page.click('#start')
  await walk([-6.24, 6.68], [-3.31, 6.72], [3.04, 6.75], [4, 4.52], [4, 1.65])
  await press('Escape')
  await page.waitForSelector('#menu')
  const indoors = await state()
  await page.reload()
  await page.waitForSelector('#start:enabled', { timeout: 40000 })
  assert.deepEqual(await state(), indoors)
  assert.deepEqual(await position(), start)
  assert.equal(await page.inputValue('#movement'), '59')
  assert.equal(await page.inputValue('#snow'), '25')
  assert.equal(await page.inputValue('#forecast'), 'flurries')
  await page.click('#reset')
  await page.click('#confirm')
  assert.deepEqual((await state()).memories, [])
  assert.deepEqual(await position(), start)
  await press('k')
  await page.waitForSelector('#survey')
  await press('k')
  await page.waitForSelector('#hud')
  // Keep the surveyed walking loop clear in the actual populated scene.
  async function restAt(id) {
    await use(id)
    assert.equal(await mode(), id)
    await ready()
    await press('e')
    await ready()
  }
  await walk([-7.33, 9.71], ...paths[0])
  await restAt('shelter')
  await walk(...paths[0].slice(4).reverse(), ...paths[1].slice(0, 9))
  await restAt('ridge')
  await walk(...paths[1].slice(9), ...paths[2].slice(-3), [49, -7.7])
  await restAt('jetty')
  await walk(...paths[2].slice().reverse())
  await glCheck()
  await press('j')
  await page.click('#toAlbum')
  await page.waitForFunction(() => document.getElementById('print').naturalWidth === 1280)
  assert.equal(await page.innerText('#pageCount'), '1 / 2')
  await press('ArrowLeft')
  assert.match(
    await page.innerText('#sceneName'),
    /^(Ein Barsch|Eine Forelle|Eine Maräne) am (Hüttensteg|Oststeg)$/,
  )
  const duplicate = page.waitForEvent('download')
  await page.click('#copy')
  assert.equal((await duplicate).suggestedFilename(), pictureOfCatch.suggestedFilename())
  await glCheck()
  assert.deepEqual(errors, [])
  console.log(
    'Passed island landing, return crossing, hiking loop, map, journal entries, fishing, radio, photo album, pause, graphics, reload and reset',
  )
} finally {
  await browser?.close()
  await server.close()
}
