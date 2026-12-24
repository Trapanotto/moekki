// Rebuild procedural hand textures and static room occlusion after art or
// geometry changes. This is an authoring step, not a requirement for users.
import { chromium } from '../tests/browser.mjs'
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [
    {
      name: 'texture-workbench',
      configureServer(s) {
        s.middlewares.use('/workshop', (_req, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><title>Texture workshop</title>')
        })
      },
    },
  ],
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined),
  })
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  page.on('pageerror', (e) => console.error(e.message))
  const root = server.resolvedUrls.local[0]
  await page.goto(root + 'workshop')
  const textiles = await page.evaluate(async () => {
    const { wool, hide } = await import('/scripts/fibres.ts')
    return [wool(), hide(false), hide(true)].map((c) => c.toDataURL('image/webp', 0.975))
  })
  for (const [i, name] of ['villa', 'nahka', 'sormet'].entries()) {
    if (!textiles[i].startsWith('data:image/webp;')) throw Error('WebP encoder unavailable')
    const data = Buffer.from(textiles[i].split(',')[1], 'base64')
    await writeFile('public/' + name + '.webp', data)
    console.log(name, data.length)
  }
  if (!process.argv.includes('--textiles')) {
    await page.goto(root + '?inspect&bake')
    await page.waitForFunction(() => window.inspectGame?.world.fields, undefined, { timeout: 70000 })
    const mask = await page.evaluate(() => {
      const fields = window.inspectGame.world.fields
      return ['cabinField', 'saunaField', 'shoreField'].map((key) => {
        const { data } = fields[key].value
        const packed = new Uint8Array(data.length / 8)
        for (let i = 0; i < data.length; i++) if (data[i]) packed[i >> 3] |= 1 << (i & 7)
        let s = ''
        for (let i = 0; i < packed.length; i += 8192)
          s += String.fromCharCode(...packed.subarray(i, i + 8192))
        return btoa(s)
      })
    })
    const data = gzipSync(Buffer.concat(mask.map((s) => Buffer.from(s, 'base64'))), { level: 9 })
    await writeFile('public/varjo.bin', data)
    console.log('varjo', data.length)
  }
} finally {
  await browser?.close()
  await server.close()
}
