import './ui.css'
import { factoryOptics, type Optics } from './camera.ts'
import './pack.css'
import { pack, carried, slotKey } from './pack.ts'
import { album, locationName } from './album.ts'
import { Weather, skies, type Sky } from './weather.ts'
import { survey } from './survey.ts'
import { chart } from './chart.ts'
import { arrive, tick, restore, encode, moments, type Memory, type Slot } from './evening.ts'
import { clamp, inHome } from './grounds.ts'
import { Player } from './player.ts'
import { Soundscape, loadRecordings } from './sound.ts'
import { landscape } from './world/scene.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = get<HTMLCanvasElement>('lake')
const start = get<HTMLButtonElement>('start')
const title = start.querySelector('span')!
const menu = get('menu'),
  hud = get('hud'),
  details = get('details')
const prompt = get('prompt'),
  label = prompt.querySelector('span')!
const volume = get<HTMLInputElement>('volume'),
  sense = get<HTMLInputElement>('sense')
const forecast = get<HTMLSelectElement>('forecast')
const weather = new Weather()
const pace = get<HTMLInputElement>('pace')
const snow = get<HTMLInputElement>('snow'),
  quality = get<HTMLSelectElement>('quality')
const hints = get<HTMLInputElement>('hints')
const gameKey = 'inari.evening.1',
  optionsKey = 'inari.options.1'
const defaults = {
  volume: 65,
  pace: 100,
  forecast: 'cycle',
  sense: 100,
  snow: 72,
  camera: { ...factoryOptics },
  hints: true,
  quality: 'high',
  muted: false,
}
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    get('saveinfo').textContent =
      'Lokaler Speicher ist nicht verfügbar. Dieser Abend bleibt nur im offenen Tab.'
  }
}
function configure() {
  try {
    const values = JSON.parse(read(optionsKey) ?? '{}')
    if (values.motionVersion === 2 && values.sway === false) defaults.camera.movement = 0
    for (const k of Object.keys(factoryOptics) as (keyof Optics)[]) {
      const val = values.camera?.[k]
      if (typeof val === typeof factoryOptics[k]) Object.assign(defaults.camera, { [k]: val })
    }
    for (const k of ['volume', 'pace', 'sense', 'snow', 'hints', 'muted', 'forecast', 'quality'] as const) {
      if (typeof values[k] === typeof defaults[k]) Object.assign(defaults, { [k]: values[k] })
    }
  } catch {
    /* Invalid settings fall back to the factory values. */
  }
  volume.value = String(defaults.volume)
  pace.value = String(defaults.pace)
  forecast.value = skies.includes(defaults.forecast as Sky) ? defaults.forecast : 'cycle'
  snow.value = String(defaults.snow)
  sense.value = String(defaults.sense)
  hints.checked = defaults.hints
  quality.value = defaults.quality === 'eco' ? 'eco' : 'high'
}
function fail(message: string) {
  const notice = get('problem')
  notice.hidden = false
  notice.textContent = message
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  fail('Die Grafikverbindung wurde unterbrochen. Lade die Seite neu, um den Abend fortzusetzen.')
})
async function run() {
  configure()
  const [world, bank] = await Promise.all([
    landscape(canvas),
    loadRecordings().catch((error) => {
      console.warn('Ton konnte nicht geladen werden', error)
      return null
    }),
  ])
  let audio: Soundscape | undefined,
    playing = false,
    entered = false
  let muted = defaults.muted,
    drag = false,
    locked = false,
    panel = '',
    fromGame = false
  let toastEnd = 0,
    tipEnd = 0,
    frameTime = 0,
    accumulator = 0,
    lastSave = 0,
    visualTime = 0
  let state = restore(read(gameKey)),
    saved = !!state
  const makePlayer = () =>
    new Player(
      state ?? arrive(),
      world.grounds,
      (x, z, yaw, left, wood, effort) => {
        if (!wood) world.stamp(x, z, yaw, left)
        audio?.step(wood, effort, left)
      },
      (key) => audio?.effect(key, player.s, player.view),
      (key) => {
        audio?.angling(key)
        if (key === 'release') save()
      },
    )
  let player: Player = makePlayer()
  const pictures = album()
  function equip(slot: Slot) {
    const hint = player.equip(slot)
    if (hint) toast(hint)
    else if (slot !== 'lamp') audio?.handle(player.held)
    save()
  }
  const backpack = pack(
    world.materials,
    () => player,
    (item) => {
      begin()
      equip(item)
    },
  )
  const bag = get('bag'),
    bagText = bag.querySelector('span')!
  let takePhoto = false
  const lens = world.lens
  const optics = lens.optics
  let cameraParent = ''
  function cameraControls(settings: Optics) {
    for (const key of Object.keys(factoryOptics) as (keyof Optics)[]) {
      const input = get<HTMLInputElement>(key)
      const value = settings[key]
      if (typeof value === 'boolean') input.checked = value
      else input.value = String(value)
      const sync = () => {
        if (input.type === 'checkbox') Object.assign(optics, { [key]: input.checked })
        else {
          const n = input.valueAsNumber
          Object.assign(optics, { [key]: n })
          const output = input.nextElementSibling as HTMLOutputElement
          output.value =
            key === 'exposure' ? (n > 0 ? '+' : '') + n.toFixed(1).replace('.', ',') + ' EV' : n + ' %'
          input.setAttribute('aria-valuetext', output.value)
        }
      }
      sync()
      input.oninput = () => {
        sync()
        redraw = true
        preferences()
      }
    }
  }
  cameraControls(defaults.camera)
  get('defaultCamera').onclick = () => {
    cameraControls(factoryOptics)
    preferences()
    redraw = true
  }
  let meterTimeout = 0
  function meter(message: string) {
    const el = get('lens')
    el.textContent = message
    el.hidden = false
    clearTimeout(meterTimeout)
    meterTimeout = window.setTimeout(() => {
      el.hidden = true
    }, 1800)
  }
  function save() {
    if (!entered) return
    store(gameKey, encode(player.s))
    saved = true
    lastSave = player.s.seconds
  }
  function updateVolume() {
    audio?.volume(muted || document.hidden || (!playing && entered) ? 0 : volume.valueAsNumber / 100)
    get('audio')
      .querySelector('use')!
      .setAttribute('href', muted ? '#mute' : '#sound')
    get('audio').setAttribute('aria-label', muted ? 'Ton einschalten' : 'Ton ausschalten')
  }
  function sound() {
    try {
      if (!bank) throw Error('Audio unavailable')
      audio ??= new Soundscape(bank)
      audio.update(player.view, player.s, visualTime)
      void audio.ctx.resume().catch(() => {})
    } catch {
      muted = true
    }
    updateVolume()
  }
  function preferences() {
    updateVolume()
    store(
      optionsKey,
      JSON.stringify({
        volume: volume.valueAsNumber,
        sense: sense.valueAsNumber,
        pace: pace.valueAsNumber,
        forecast: forecast.value,
        snow: snow.valueAsNumber,
        camera: optics,
        hints: hints.checked,
        quality: quality.value,
        muted,
      }),
    )
  }
  function toggleSound() {
    muted = !muted
    if (!muted) sound()
    preferences()
  }
  function resize() {
    world.resize(quality.value === 'high')
    for (const key of ['autoExposure', 'shafts', 'glare'])
      get<HTMLInputElement>(key).disabled = !lens.available
    for (const key of ['distortion', 'sharpness']) get<HTMLInputElement>(key).disabled = !lens.hdr
    const note = get('cameraInfo')
    note.hidden = lens.available
    note.textContent = lens.hdr
      ? 'Die drei Lichteffekte sind mit Grafik auf „Hoch“ verfügbar.'
      : 'Dieser Browser unterstützt die erweiterten HDR-Effekte nicht.'
    redraw = true
  }
  function toast(message?: string) {
    if (!message) return
    get('toast').textContent = message
    toastEnd = player.s.seconds + 3.7
  }
  function inventory() {
    const s = player.s
    return [
      s.wood ? 'Holz × ' + s.wood : '',
      s.water ? 'Wasser × ' + s.water : '',
      s.coffee ? 'Kaffee · F' : '',
      s.lamp ? 'Laterne · L' : '',
    ]
      .filter(Boolean)
      .join('    /    ')
  }
  function home() {
    title.textContent = saved ? 'Fortsetzen' : 'Abend beginnen'
    get('subtitle').textContent = entered ? 'Pause am See' : 'Winter in Lappland'
    get('openPack').hidden = !entered
    get('journal').hidden = get('reset').hidden = !saved
    menu.classList.toggle('saved', saved)
  }
  function showPanel(id: string) {
    if (panel === 'album' && id !== 'album') pictures.close()
    if (id === 'camera') cameraParent = panel
    panel = id
    if (id === 'album') void pictures.open()
    menu.classList.toggle('sub', !!id)
    details.hidden = !id
    for (const section of details.querySelectorAll('section')) section.hidden = section.id !== id
    const map = get<HTMLCanvasElement>('chart')
    map.hidden = id !== 'diary'
    if (id === 'region') {
      survey(get<HTMLCanvasElement>('survey'), player.view)
      get('where').textContent = locationName(player.view)
    }
    if (id === 'pack') backpack.open()
    if (id === 'diary') {
      if (Math.abs(player.view.x) > 15 || Math.abs(player.view.z) > 16) survey(map, player.view)
      else chart(map, player.view)
      get('moments').replaceChildren(
        ...(Object.keys(moments) as Memory[]).map((k) => {
          const row = document.createElement('p')
          row.textContent = moments[k]
          if (player.s.memories.includes(k)) row.className = 'seen'
          return row
        }),
      )
      get('inventory').textContent = inventory() || 'Am Hackklotz vor der Hütte kannst du Holz spalten.'
    }
    if (id && id !== 'pack') get('return').focus()
  }
  function capture() {
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return
    try {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {})
    } catch {
      /* Mouse drag still works. */
    }
  }
  function begin() {
    if (!entered) {
      tipEnd = player.s.seconds + 11
      entered = true
      player.view.fov = 64
    }
    player.pace = pace.valueAsNumber * 0.01
    playing = true
    fromGame = false
    showPanel('')
    menu.hidden = true
    hud.hidden = player.photo
    player.stop()
    sound()
    save()
    capture()
  }
  function pause(target: 'camera' | 'region' | 'pack' | 'diary' | '' = '') {
    if (!playing) return
    playing = false
    get('lens').hidden = true
    drag = false
    player.stop()
    menu.hidden = false
    hud.hidden = true
    save()
    home()
    updateVolume()
    if (audio) void audio.ctx.suspend().catch(() => {})
    // An intentional release belongs to this pause, even if the user
    // closes the pack or map before the asynchronous change event.
    locked = false
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    fromGame = !!target
    if (target) showPanel(target)
    else start.focus({ preventScroll: true })
  }
  function back() {
    if (panel === 'camera' && cameraParent === 'options') {
      showPanel('options')
      get('openCamera').focus()
      return
    }
    if (panel === 'album') {
      showPanel('diary')
      get('toAlbum').focus()
      return
    }
    if (fromGame) begin()
    else {
      showPanel('')
      start.focus({ preventScroll: true })
    }
  }
  function use(key?: 'sip' | 'lamp') {
    toast(player.interact(key))
    save()
  }
  get('audio').onclick = toggleSound
  get('pause').onclick = () => pause()
  bag.onclick = () => pause('pack')
  start.onclick = begin
  get('return').onclick = back
  get('reset').onclick = () => showPanel('restart')
  get('confirm').onclick = () => {
    state = null
    player = makePlayer()
    entered = false
    toastEnd = 0
    accumulator = 0
    world.resetTracks()
    audio?.reset()
    begin()
  }
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-panel]'))
    el.onclick = () => showPanel(el.dataset.panel!)
  for (const el of [volume, pace, forecast, sense, snow, hints, quality])
    el.oninput = () => {
      if (el === quality) resize()
      if (el === volume) {
        muted = false
        sound()
      }
      preferences()
    }
  window.addEventListener('resize', resize)
  window.addEventListener('blur', () => pause())
  window.addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    updateVolume()
  })
  document.addEventListener('pointerlockchange', () => {
    const was = locked
    locked = document.pointerLockElement === canvas
    if (locked && !playing) {
      locked = false
      document.exitPointerLock()
    } else if (was && !locked && playing) pause()
    else if (!was && !locked && playing) capture()
  })
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.code === 'KeyV') {
      if (playing) pause('camera')
      else if (panel === 'camera') back()
      else if (!panel || panel === 'options') showPanel('camera')
      return
    }
    if (!playing) {
      if (e.code === 'KeyK' && (panel === 'region' || panel === 'diary')) {
        if (panel === 'diary') showPanel('region')
        else back()
        return
      }
      if (panel === 'pack') {
        if (e.code === 'KeyI') {
          e.preventDefault()
          back()
          return
        }
        if (backpack.key(e.code)) {
          e.preventDefault()
          return
        }
      }
      if (panel === 'album' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault()
        pictures.flip(e.code === 'ArrowLeft' ? -1 : 1)
        return
      }
      if (e.code === 'Escape' || (fromGame && panel !== 'pack' && e.code === 'KeyJ')) {
        if (panel) back()
        else if (entered) begin()
      }
      return
    }
    if (e.code === 'Escape') {
      pause()
      return
    }
    if (e.code === 'KeyK') {
      pause('region')
      return
    }
    if (e.code === 'KeyJ') {
      pause('diary')
      return
    }
    if (player.photo) {
      if (e.code === 'KeyB') {
        lens.aperture = lens.available && !lens.aperture ? 0.016 : 0
        meter(
          !lens.available
            ? 'Fotoblende benötigt hohe Qualität und HDR'
            : lens.aperture
              ? 'Offene Blende · Fokus in der Bildmitte'
              : 'Geschlossene Blende · Landschaft',
        )
        return
      }
      const direction = e.key === '+' || e.key === '=' ? 1 : e.key === '-' ? -1 : 0
      if (direction) {
        lens.ev = clamp(lens.ev + direction * 0.25, -2, 2)
        meter('Belichtung  ' + (lens.ev > 0 ? '+' : '') + lens.ev.toFixed(2).replace('.', ',') + ' EV')
        return
      }
    }
    if (e.code === 'Enter' && player.photo) {
      takePhoto = true
      return
    }
    if (e.code === 'KeyP') {
      player.photo = !player.photo
      lens.ev = lens.aperture = 0
      get('lens').hidden = true
      hud.hidden = player.photo
      player.view.fov = player.photo && !player.fishing.active ? 54 : 64
      return
    }
    if (e.code === 'KeyM') {
      toggleSound()
      toast(muted ? 'Ton aus' : 'Ton an')
      return
    }
    if (!player.photo && (e.code === 'KeyI' || e.code === 'Tab')) {
      e.preventDefault()
      pause('pack')
      return
    }
    const slot = slotKey(e.code)
    if (slot && !player.photo) {
      equip(slot)
      return
    }
    if (e.code === 'KeyE') use()
    else if (e.code === 'KeyR') player.fish()
    else if (e.code === 'KeyF') use('sip')
    else if (e.code === 'KeyL') use('lamp')
    else {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
      player.keys.add(e.code)
    }
  })
  window.addEventListener('keyup', (e) => player.keys.delete(e.code))
  canvas.onmousedown = (e) => {
    if (!playing) return
    if (locked && e.button === 0) use()
    else {
      drag = true
      capture()
    }
  }
  window.addEventListener('mouseup', () => (drag = false))
  window.addEventListener('mousemove', (e) => {
    if (playing && (locked || drag)) {
      const rate = (sense.valueAsNumber * 0.000021 * player.view.fov) / 64
      player.look(e.movementX * rate, e.movementY * rate)
    }
  })
  canvas.onwheel = (e) => {
    if (playing && player.photo) player.view.fov = clamp(player.view.fov + e.deltaY * 0.056, 24, 84)
  }
  function display() {
    const v = player.view,
      s = player.s
    const inside = inHome(v.x, v.z, 'sauna')
    get('mist').style.opacity = String(
      inside && s.steam < 8.17 ? Math.min(0.64, s.steam * 0.117) : v.mode === 'dip' ? 0.32 : 0,
    )
    if (player.photo) return
    const angling = v.mode === 'pier'
    const action = player.label()
    const rodHint = angling && (!player.timer || player.fishing.active) ? player.fishing.label() : ''
    const rod = get('rod')
    if (rod.textContent !== rodHint) rod.textContent = rodHint
    rod.classList.toggle('bite', player.fishing.phase === 'bite')
    get('reticle').hidden = player.fishing.active || player.timer > 0
    prompt.hidden = !action
    if (label.textContent !== action) label.textContent = action
    get('reticle').classList.toggle('active', !!action)
    const hint =
      !hints.checked || angling || s.seconds < toastEnd
        ? ''
        : s.seconds < tipEnd && s.seconds >= tipEnd - 6
          ? 'WASD gehen   ·   Maus umsehen   ·   E benutzen   ·   I Rucksack   ·   J Tagebuch   ·   K Karte   ·   Esc Pause'
          : v.mode === 'walk' && !action && inside
            ? 'Aufguss am Eimer   ·   ' + Math.round(s.heat) + ' °C'
            : ''
    if (get('tip').textContent !== hint) get('tip').textContent = hint
    const item = carried(player)
    bag.hidden = !hints.checked && !item
    if (bagText.textContent !== item) bagText.textContent = item
    if (s.seconds >= toastEnd && get('toast').textContent) get('toast').textContent = ''
  }
  let lastPaint = 0,
    redraw = true
  const step = 1 / 60
  function draw(now: number) {
    const dt = Math.min(0.16, Math.max(0, (now - frameTime) * 0.001))
    frameTime = now
    if (!document.hidden && panel === 'pack') backpack.draw(now * 0.001, dt)
    if (!document.hidden && (playing || !entered || (panel !== 'pack' && now - lastPaint > 140) || redraw)) {
      redraw = false
      lastPaint = now
      if (playing) {
        accumulator += dt
        while (accumulator >= step) {
          tick(player.s, step)
          player.update(step, optics.movement * 0.01)
          accumulator -= step
        }
        if (player.s.seconds - lastSave >= 6) save()
        display()
        audio?.update(player.view, player.s, visualTime, weather.wind)
      }
      if (playing || !entered) {
        visualTime += dt
        weather.advance(visualTime, dt, forecast.value as Sky, snow.valueAsNumber * 0.01)
      }
      const nearby = world.render(
        player.s,
        visualTime,
        playing || !entered ? dt : 0,
        weather,
        player.fishing,
        entered ? player.renderView(accumulator / step) : undefined,
        player.gesture(accumulator / step),
        player.photo,
        player.held,
      )
      if (playing && player.observe(nearby, dt)) {
        save()
        if (!player.photo && hints.checked) toast('Im Tagebuch · Rentiere am Waldrand')
      }
      if (takePhoto) {
        takePhoto = false
        const caption = player.fishing.phase === 'catch' ? 'Ein Barsch am Steg' : locationName(player.view),
          stamp = Date.now()
        canvas.toBlob((blob) => {
          if (!blob) return
          const link = document.createElement('a')
          link.href = URL.createObjectURL(blob)
          link.download = 'Mökki-' + stamp + '.png'
          pictures.save({ image: blob, caption, stamp })
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 60000)
        })
      }
    }
    requestAnimationFrame(draw)
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('inspect')) {
    Object.assign(window, {
      inspectGame: {
        get player() {
          return player
        },
        get audio() {
          return audio
        },
        weather,
        stats: world.stats,
      },
    })
  }
  resize()
  title.textContent = 'Licht wird vorbereitet'
  await world.prepare()
  updateVolume()
  draw(performance.now())
  home()
  start.disabled = false
}
run().catch((error) => {
  console.error(error)
  fail(
    'Mökki braucht WebGL 2 und die lokalen Spieldateien. Prüfe die Hardwarebeschleunigung und lade die Seite neu.',
  )
})
