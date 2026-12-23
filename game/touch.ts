// A thumb stick, a surface to look around and a few buttons. They press the
// same keys as a keyboard, so every action keeps its single code path.
type Host = {
  press(code: string, down: boolean): void
  look(dx: number, dy: number): void
}
// Which movement keys a stick at this offset holds down. The offset is
// relative to the reach of the stick. A push to the rim walks faster.
export function stickKeys(x: number, y: number) {
  const keys: string[] = []
  const reach = Math.hypot(x, y)
  if (reach < 0.24) return keys
  const a = x / reach,
    b = y / reach
  if (b < -0.38) keys.push('KeyW')
  if (b > 0.38) keys.push('KeyS')
  if (a < -0.38) keys.push('KeyA')
  if (a > 0.38) keys.push('KeyD')
  if (reach > 0.94) keys.push('ShiftLeft')
  return keys
}
export function touchControls(canvas: HTMLCanvasElement, host: Host) {
  const pad = document.getElementById('touch')!,
    stick = document.getElementById('stick')!,
    knob = stick.firstElementChild as HTMLElement
  let active = false,
    held: string[] = [],
    thumb = -1,
    finger = -1,
    x = 0,
    y = 0
  const hold = (keys: string[]) => {
    for (const k of held) if (!keys.includes(k)) host.press(k, false)
    for (const k of keys) if (!held.includes(k)) host.press(k, true)
    held = keys
  }
  const show = () => {
    if (active) return
    active = true
    pad.hidden = false
    document.body.classList.add('touch')
  }
  const steer = (e: PointerEvent) => {
    const box = stick.getBoundingClientRect(),
      reach = box.width * 0.42
    let dx = (e.clientX - box.left - box.width / 2) / reach,
      dy = (e.clientY - box.top - box.height / 2) / reach
    const len = Math.max(1, Math.hypot(dx, dy))
    dx /= len
    dy /= len
    knob.style.transform = `translate(${dx * reach}px,${dy * reach}px)`
    hold(stickKeys(dx, dy))
  }
  const rest = () => {
    thumb = -1
    knob.style.transform = ''
    hold([])
  }
  window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && show(), true)
  // Without this the browser repeats every touch as a mouse click.
  for (const el of [canvas, pad]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })
  stick.addEventListener('pointerdown', (e) => {
    thumb = e.pointerId
    stick.setPointerCapture(thumb)
    steer(e)
  })
  stick.addEventListener('pointermove', (e) => e.pointerId === thumb && steer(e))
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    stick.addEventListener(name, (e) => e.pointerId === thumb && rest())
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || finger >= 0) return
    finger = e.pointerId
    x = e.clientX
    y = e.clientY
    canvas.setPointerCapture(finger)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return
    host.look(e.clientX - x, e.clientY - y)
    x = e.clientX
    y = e.clientY
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, (e) => {
      if (e.pointerId === finger) finger = -1
    })
  for (const b of pad.querySelectorAll<HTMLButtonElement>('[data-code]')) {
    const code = b.dataset.code!
    let id = -1
    b.addEventListener('pointerdown', (e) => {
      id = e.pointerId
      b.setPointerCapture(id)
      b.classList.add('down')
      host.press(code, true)
    })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      b.addEventListener(name, (e) => {
        if (e.pointerId !== id) return
        id = -1
        b.classList.remove('down')
        host.press(code, false)
      })
  }
  return {
    get active() {
      return active
    },
    show,
    rest,
  }
}
