// A floating thumb stick, a surface to look around and the few buttons that
// make sense right now. Buttons press the same keys as a keyboard, so every
// action keeps its single code path. The game describes the situation once
// per frame, everything about fingers stays in here.
import { type Button, layout, type Situation, stickVector, waiting } from './thumbs.ts'

type Host = {
  press(code: string, down: boolean, key?: string): void
  act(name: string): void
  look(dx: number, dy: number): void
  pinch(ratio: number): void
}
const lost = ['pointerup', 'pointercancel', 'lostpointercapture'] as const

export function touchControls(canvas: HTMLCanvasElement, host: Host) {
  const get = (id: string) => document.getElementById(id)!
  const pad = get('touch'),
    stick = get('stick'),
    knob = stick.firstElementChild as HTMLElement,
    actions = get('actions'),
    more = get('more'),
    extras = get('extras'),
    photo = get('photo')
  const push = { x: 0, y: 0 }
  let active = false,
    steering = true,
    thumb = -1,
    finger = -1,
    x = 0,
    y = 0,
    originX = 0,
    originY = 0
  const show = () => {
    if (active) return
    active = true
    pad.hidden = false
    document.body.classList.add('touch')
  }
  const fold = (open: boolean) => {
    extras.hidden = !open
    more.setAttribute('aria-expanded', String(open))
  }
  const steer = (e: PointerEvent) => {
    const reach = stick.offsetWidth * 0.42
    let dx = (e.clientX - originX) / reach,
      dy = (e.clientY - originY) / reach
    const len = Math.max(1, Math.hypot(dx, dy))
    dx /= len
    dy /= len
    if (stick.classList.contains('wide')) dy = 0
    knob.style.transform = `translate(${dx * reach}px,${dy * reach}px)`
    Object.assign(push, stickVector(dx, dy))
  }
  const release = () => {
    thumb = -1
    knob.style.transform = stick.style.transform = ''
    stick.classList.remove('held')
    push.x = push.y = 0
  }
  window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && show(), true)
  // Without this the browser repeats every touch as a mouse click.
  for (const el of [canvas, pad]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })

  // The stick appears under the thumb, wherever it lands in the left part.
  const grab = (e: PointerEvent) => {
    thumb = e.pointerId
    stick.style.transform = ''
    const box = stick.getBoundingClientRect(),
      half = box.width / 2
    originX = Math.max(half + 8, Math.min(innerWidth * 0.4, e.clientX))
    originY = Math.max(innerHeight * 0.3, Math.min(innerHeight - half - 8, e.clientY))
    stick.style.transform = `translate(${originX - box.left - half}px,${originY - box.top - half}px)`
    stick.classList.add('held')
    steer(e)
  }
  const spread = new Map<number, [number, number]>()
  const gap = () => {
    const [a, b] = [...spread.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    fold(false)
    canvas.setPointerCapture(e.pointerId)
    if (!photo.hidden && spread.size < 2) spread.set(e.pointerId, [e.clientX, e.clientY])
    if (steering && thumb < 0 && e.clientX < innerWidth * 0.4 && e.clientY > innerHeight * 0.22) {
      grab(e)
      return
    }
    if (finger >= 0) return
    finger = e.pointerId
    x = e.clientX
    y = e.clientY
  })
  canvas.addEventListener('pointermove', (e) => {
    if (spread.size === 2 && spread.has(e.pointerId)) {
      const before = gap()
      spread.set(e.pointerId, [e.clientX, e.clientY])
      if (before > 20) host.pinch(gap() / before)
      x = e.clientX
      y = e.clientY
      return
    }
    if (spread.has(e.pointerId)) spread.set(e.pointerId, [e.clientX, e.clientY])
    if (e.pointerId === thumb) steer(e)
    if (e.pointerId !== finger) return
    host.look(e.clientX - x, e.clientY - y)
    x = e.clientX
    y = e.clientY
  })
  for (const name of lost)
    canvas.addEventListener(name, (e) => {
      spread.delete(e.pointerId)
      if (e.pointerId === thumb) release()
      if (e.pointerId === finger) finger = -1
    })

  const tap = (code: string, key?: string) => {
    host.press(code, true, key)
    host.press(code, false, key)
  }
  // One button lives as long as its identity. Its verb and key may change
  // under the thumb, the key that went down is the one that comes up.
  const made = new Map<string, { el: HTMLButtonElement; set(b: Button | undefined): void; up(): void }>()
  const make = (id: string) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.innerHTML = '<svg aria-hidden="true"><use /></svg><span></span>'
    const use = el.querySelector('use')!,
      text = el.querySelector('span')!
    let now: Button | undefined,
      pointer = -1,
      code = '',
      timer = 0,
      sure = 0,
      startY = 0,
      lastX = 0,
      lastY = 0,
      lifted = false
    const lift = (on: boolean) => {
      if (on === lifted) return
      lifted = on
      el.classList.toggle('full', on)
      host.press('ShiftLeft', on)
    }
    const up = () => {
      if (pointer < 0) return
      pointer = -1
      clearInterval(timer)
      el.classList.remove('down')
      lift(false)
      if (code) host.press(code, false)
      code = ''
    }
    el.addEventListener('pointerdown', (e) => {
      if (pointer >= 0 || !now) return
      pointer = e.pointerId
      el.setPointerCapture(pointer)
      el.classList.add('down')
      startY = lastY = e.clientY
      lastX = e.clientX
      fold(false)
      if (now.confirm && performance.now() > sure) {
        sure = performance.now() + 3000
        text.textContent = now.confirm
        const label = now.label
        setTimeout(() => {
          if (now?.label === label) text.textContent = label
        }, 3000)
        return
      }
      sure = 0
      if (now.act) {
        const act = now.act
        host.act(act)
        if (now.repeat) timer = window.setInterval(() => host.act(act), 170)
      } else if (now.code && now.brief) tap(now.code)
      else if (now.code) {
        code = now.code
        host.press(code, true)
      }
    })
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointer) return
      // Slide up on the throttle for full power. From any other button the
      // same thumb can keep looking around.
      if (now?.lift) lift(startY - e.clientY > (lifted ? 14 : 26))
      else host.look(e.clientX - lastX, e.clientY - lastY)
      lastX = e.clientX
      lastY = e.clientY
    })
    for (const name of lost) el.addEventListener(name, (e) => {
        if (e.pointerId === pointer) up()
      })
    // Screen readers and switches click without a finger.
    el.addEventListener('click', (e) => {
      if (e.detail || !now) return
      if (now.act) host.act(now.act)
      else if (now.code) tap(now.code)
    })
    actions.append(el)
    const entry = {
      el,
      up,
      set(b: Button | undefined) {
        if (!b) up()
        now = b
        el.hidden = !b
        if (!b) return
        el.className = `at-${b.at} ${b.tone ?? ''} ${b.dim ? 'dim' : ''} ${b.label.length > 9 ? 'long' : ''} ${pointer >= 0 ? 'down' : ''} ${lifted ? 'full' : ''}`
        el.dataset.id = b.id
        el.dataset.code = b.code ?? ''
        use.setAttribute('href', '#' + b.icon)
        text.textContent = b.label
        sure = 0
      },
    }
    made.set(id, entry)
    return entry
  }
  more.addEventListener('click', () => fold(!!extras.hidden))
  for (const b of document.querySelectorAll<HTMLButtonElement>('#extras button, #photo button'))
    b.addEventListener('click', () => {
      fold(false)
      tap(b.dataset.key!, b.dataset.char)
    })
  photo.addEventListener('touchstart', (e) => e.target === photo && e.preventDefault(), { passive: false })

  let last: Button[] = [],
    seen = ''
  function update(s: Situation) {
    if (!active) return
    photo.hidden = !s.photo
    if (!s.photo) spread.clear()
    const buttons = s.photo ? [] : s.busy ? waiting(last, s.cancel) : layout(s)
    if (!s.photo && !s.busy) last = buttons
    const key = JSON.stringify(buttons) + s.photo + s.mode + s.phase
    if (key === seen) return
    seen = key
    steering = !s.photo && (s.mode === 'walk' || s.mode === 'dip' || s.mode === 'float' || s.mode === 'ride')
    if (!steering) release()
    stick.hidden = !steering
    stick.classList.toggle('wide', s.mode === 'ride')
    get('extraGear').hidden = get('extraLamp').hidden = s.mode !== 'walk'
    const wanted = new Map(buttons.map((b) => [b.id, b]))
    for (const [id, entry] of made) if (!wanted.has(id)) entry.set(undefined)
    for (const [id, b] of wanted) (made.get(id) ?? make(id)).set(b)
  }
  return {
    get active() {
      return active
    },
    push,
    show,
    update,
    rest() {
      release()
      finger = -1
      spread.clear()
      photo.hidden = true
      fold(false)
      for (const { up } of made.values()) up()
      seen = ''
    },
  }
}
