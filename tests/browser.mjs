import { chromium as real } from 'playwright'

// Tests must never catch the pointer of the person at this computer. The page
// gets a stand-in that reports the same states and events as the real lock.
export const freePointer = () => {
  let held = null
  const tell = () => document.dispatchEvent(new Event('pointerlockchange'))
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held })
  Element.prototype.requestPointerLock = function () {
    held = this
    queueMicrotask(tell)
    return Promise.resolve()
  }
  Document.prototype.exitPointerLock = () => {
    if (!held) return
    held = null
    queueMicrotask(tell)
  }
}
export const chromium = {
  async launch(options) {
    const browser = await real.launch(options)
    const open = browser.newContext.bind(browser)
    browser.newContext = async (o) => {
      const context = await open(o)
      await context.addInitScript(freePointer)
      return context
    }
    browser.newPage = async (o) => (await browser.newContext(o)).newPage()
    return browser
  },
}
