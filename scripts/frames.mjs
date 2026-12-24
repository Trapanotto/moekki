// Compare production builds with the same fresh browser, quality and route.
// If a second dist folder is given, run it first for an adjacent baseline.
import { chromium } from '../tests/browser.mjs'
import { preview } from 'vite'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

async function measure(folder) {
  const outDir = resolve(folder)
  assert.ok(existsSync(resolve(outDir, 'index.html')), 'Build the game before measuring ' + folder)
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    })
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    page.setDefaultTimeout(60000)
    const issues = []
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('requestfailed', (r) => issues.push(r.url().slice(0, 100)))
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    const ready = async () => {
      await page.waitForSelector('#start:enabled')
      return await page.evaluate(() =>
        Math.round(performance.getEntriesByName('moekki-ready').at(-1).startTime),
      )
    }
    const cold = await ready()
    const info = await page.evaluate(() => {
      const canvas = document.getElementById('lake'),
        gl = canvas.getContext('webgl2')
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
        width: canvas.width,
        height: canvas.height,
        quality: document.getElementById('quality').value,
        hdr: !!gl.getExtension('EXT_color_buffer_float'),
      }
    })
    console.log(folder, browser.version(), info)
    await page.waitForTimeout(500)
    const records = []
    async function sample(name, ms) {
      const times = await page.evaluate(async (duration) => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve)),
          out = []
        let last = await frame(),
          start = last
        while (last - start < duration) {
          const t = await frame()
          out.push(t - last)
          last = t
        }
        return out
      }, ms)
      times.sort((a, b) => a - b)
      const pct = (f) => Math.round(times[Math.ceil(times.length * f) - 1] * 10) / 10
      records.push({
        name,
        fps: +((1000 * times.length) / times.reduce((a, b) => a + b, 0)).toFixed(1),
        median: pct(0.5),
        p95: pct(0.95),
        p99: pct(0.99),
        worst: pct(1),
        over33: times.filter((t) => t > 33.4).length,
      })
    }
    await sample('title', 1800)
    await page.click('#start')
    await sample('entry', 1750)
    await page.keyboard.press('l')
    await sample('lantern', 1180)
    await page.keyboard.down('g')
    await sample('grip', 1000)
    assert.match(await page.innerText('#prompt'), /anstoßen/i)
    await page.keyboard.press('q')
    await page.keyboard.up('g')
    await page.keyboard.press('l')
    await page.keyboard.down('w')
    await sample('walk', 3150)
    await page.keyboard.up('w')
    assert.equal(
      await page.evaluate(() => document.getElementById('lake').getContext('webgl2').getError()),
      0,
    )
    console.table(records)
    await page.reload({ waitUntil: 'domcontentloaded' })
    const warm = await ready()
    console.log({ cold, warm })
    assert.deepEqual(issues, [])
  } finally {
    await browser?.close()
    await server.close()
  }
}
if (process.argv[2]) await measure(process.argv[2])
await measure('dist')
