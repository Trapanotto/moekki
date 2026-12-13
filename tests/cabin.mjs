import assert from 'node:assert/strict'
import { join } from 'node:path'
export function controls(page, server) {
  const shot = async (name, wait = 375) => {
    if (!process.env.MOKKI_STILLS) return
    await page.waitForTimeout(wait)
    await page.screenshot({
      path: join(process.env.MOKKI_STILLS, name + '.jpg'),
      quality: 94,
      style: '#hud{visibility:hidden!important}',
    })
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
  const handsFree = () =>
    page.waitForFunction(() => !window.inspectGame.grasp.active, undefined, { timeout: 3000 })
  return { shot, press, ready, go, loc, focus, handsFree }
}
