import { chromium } from './browser.mjs'
import { preview } from 'vite'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const server = await preview({ base: '/moekki/', preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  for (const url of [server.resolvedUrls.local[0], pathToFileURL('dist/Moekki.html').href]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    page.setDefaultTimeout(18000)
    const problems = []
    page.on('requestfailed', (r) => problems.push(r.url().slice(0, 100)))
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('Ton konnte nicht geladen werden'))
        problems.push(msg.text())
    })
    if (url.startsWith('file:')) await page.context().setOffline(true)
    await page.goto(url)
    await page.waitForSelector('#start:enabled', { timeout: 40000 })
    await page.evaluate(() => document.fonts.ready)
    assert.ok(
      await page.evaluate(
        () => !window.inspectGame && document.fonts.check('500 120px "Cormorant Garamond"'),
      ),
    )
    if (url.startsWith('file:'))
      assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').length), 0)
    await page.click('#start')
    await page.waitForSelector('#hud')
    assert.equal(await page.getAttribute('#audio', 'aria-label'), 'Ton ausschalten')
    await page.keyboard.press('i')
    await page.waitForSelector('#pack')
    await page.waitForFunction(() => document.querySelector('#model').width > 300)
    assert.equal(
      await page.evaluate(() => document.querySelector('#model').getContext('webgl2').getError()),
      0,
    )
    await page.keyboard.press('i')
    await page.waitForSelector('#hud')
    await page.keyboard.press('l')
    await page.waitForFunction(() => document.getElementById('bag').textContent.includes('Laterne'))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#menu')
    assert.equal(
      await page.evaluate(() => document.querySelector('#lake').getContext('webgl2').getError()),
      0,
    )
    // Also run the standalone version with float render targets unavailable.
    if (url.startsWith('file:'))
      await page.addInitScript(() => {
        const gl = WebGL2RenderingContext.prototype
        const get = gl.getExtension
        gl.getExtension = function (name) {
          if (name === 'EXT_color_buffer_float') return null
          return get.call(this, name)
        }
      })
    await page.reload()
    await page.waitForSelector('#start:enabled', { timeout: 40000 })
    assert.equal(await page.innerText('#start span'), 'Fortsetzen')
    await page.keyboard.press('v')
    await page.waitForSelector('#camera')
    assert.equal(await page.isDisabled('#distortion'), url.startsWith('file:'))
    await page.uncheck('#reflections')
    await page.fill('#exposure', '0.3')
    await page.keyboard.press('v')
    assert.equal(
      await page.evaluate(() => document.querySelector('#lake').getContext('webgl2').getError()),
      0,
    )
    assert.deepEqual(problems, [])
    console.log('OK', url)
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
