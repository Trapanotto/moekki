import './ui.css'
import { monitor, Resolution } from './budget.ts'
import { factoryOptics, type Optics } from './camera.ts'
import './pack.css'
import { controls } from './controls.ts'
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
const music = get<HTMLInputElement>('music'),
  nature = get<HTMLInputElement>('nature'),
  effects = get<HTMLInputElement>('effects')
const diagnostics = get<HTMLInputElement>('diagnostics')
const vertical = get<HTMLInputElement>('vertical')
const angle = get<HTMLInputElement>('angle')
const adaptive = new Resolution()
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
  vertical: false,
  angle: 64,
  diagnostics: false,
  music: 100,
  nature: 100,
  effects: 100,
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
    for (const k of [
      'volume',
      'pace',
      'sense',
      'snow',
      'hints',
      'muted',
      'forecast',
      'quality',
      'vertical',
      'angle',
      'diagnostics',
      'music',
      'nature',
      'effects',
    ] as const) {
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
  quality.value = ['adaptive', 'high', 'native', 'eco', 'medium'].includes(defaults.quality)
    ? defaults.quality
    : 'high'
  vertical.checked = defaults.vertical
  angle.value = String(defaults.angle)
  diagnostics.checked = defaults.diagnostics
  for (const k of ['music', 'nature', 'effects'] as const)
    get<HTMLInputElement>(k).value = String(defaults[k])
}
function fail(message: string) {
  const notice = get('problem')
  notice.hidden = false
  notice.textContent = message
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  fail('Die Grafikverbindung wurde unterbrochen. Mökki wartet auf die Grafikkarte …')
})
canvas.addEventListener('webglcontextrestored', () => {
  // Rebuild the WebGL resource graph after the driver has recovered.
  location.reload()
})
async function run() {
  configure()
  const [world, bank] = await Promise.all([
    landscape(canvas, (phase) => {
      title.textContent = phase
    }),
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
      (key, variant) => audio?.effect(key, player.s, player.view, variant),
      (key) => {
        audio?.angling(key)
        if (key === 'release') save()
      },
      (message) => {
        toast(message)
        save()
      },
    )
  let player: Player = makePlayer()
  const bindings = controls(() => player.stop())
  let minimal = false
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
  const stats = get('stats')
  const timing = monitor(canvas, stats, world.stats)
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
    audio?.mix(nature.valueAsNumber / 100, effects.valueAsNumber / 100, music.valueAsNumber / 100)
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
  function updateAngle() {
    angle.nextElementSibling!.textContent = angle.value + '°'
  }
  updateAngle()
  function preferences() {
    updateAngle()
    updateVolume()
    store(
      optionsKey,
      JSON.stringify({
        music: music.valueAsNumber,
        nature: nature.valueAsNumber,
        effects: effects.valueAsNumber,
        angle: angle.valueAsNumber,
        vertical: vertical.checked,
        diagnostics: diagnostics.checked,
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
    const cap =
      quality.value === 'native'
        ? 8294400
        : quality.value === 'medium'
          ? 1650000
          : quality.value === 'eco'
            ? 980000
            : 3350000
    const pixels =
      quality.value === 'adaptive'
        ? Math.min(innerWidth * innerHeight * devicePixelRatio ** 2, cap) * adaptive.scale ** 2
        : cap
    world.resize(quality.value !== 'eco', pixels)
    for (const key of ['autoExposure', 'shafts', 'glare'])
      get<HTMLInputElement>(key).disabled = !lens.available
    for (const key of ['distortion', 'sharpness']) get<HTMLInputElement>(key).disabled = !lens.hdr
    const note = get('cameraInfo')
    note.hidden = lens.available
    note.textContent = lens.hdr
      ? 'Diese drei Lichteffekte benötigen mindestens die mittlere Grafikstufe.'
      : 'Dieser Browser unterstützt die erweiterten HDR-Effekte nicht.'
    redraw = true
  }
  function toast(message?: string) {
    if (!message) return
    get('toast').textContent = bindings.text(message)
    toastEnd = player.s.seconds + 3.7
  }
  function inventory() {
    const s = player.s
    return [
      s.wood ? 'Holz × ' + s.wood : '',
      s.water ? 'Wasser × ' + s.water : '',
      s.coffee ? 'Kaffee × ' + s.coffee : '',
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
    if (id === 'mapping') bindings.refresh()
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
      player.view.fov = angle.valueAsNumber
    }
    if (!player.photo) player.view.fov = angle.valueAsNumber
    player.pace = pace.valueAsNumber * 0.01
    playing = true
    fromGame = false
    showPanel('')
    menu.hidden = true
    hud.hidden = player.photo || minimal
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
    if (!target) void backpack.prepare()
    fromGame = !!target
    if (target) showPanel(target)
    else start.focus({ preventScroll: true })
  }
  function back() {
    if (panel === 'mapping') {
      showPanel('guide')
      get('configureKeys').focus()
      return
    }
    if (panel === 'soundMix') {
      showPanel('options')
      get('mix').focus()
      return
    }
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
  for (const el of [
    volume,
    pace,
    forecast,
    sense,
    snow,
    hints,
    quality,
    vertical,
    angle,
    diagnostics,
    music,
    nature,
    effects,
  ])
    el.oninput = () => {
      if (el === quality) {
        adaptive.reset()
        resize()
      }
      if (el === volume) {
        muted = false
        sound()
      }
      preferences()
    }
  window.addEventListener('resize', resize)
  window.addEventListener('blur', () => pause())
  canvas.addEventListener('webglcontextlost', () => {
    pause()
    save()
  })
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
    if (bindings.capture(e)) return
    const code = bindings.code(e.code)
    if (code === 'KeyV') {
      if (playing) pause('camera')
      else if (panel === 'camera') back()
      else if (!panel || panel === 'options') showPanel('camera')
      return
    }
    if (!playing) {
      if (code === 'KeyK' && (panel === 'region' || panel === 'diary')) {
        if (panel === 'diary') showPanel('region')
        else back()
        return
      }
      if (panel === 'pack') {
        if (code === 'KeyI' || code === 'Tab') {
          e.preventDefault()
          back()
          return
        }
        if (backpack.key(code)) {
          e.preventDefault()
          return
        }
      }
      if (panel === 'album' && (code === 'ArrowLeft' || code === 'ArrowRight')) {
        e.preventDefault()
        pictures.flip(code === 'ArrowLeft' ? -1 : 1)
        return
      }
      if (code === 'Escape' || (fromGame && panel !== 'pack' && code === 'KeyJ')) {
        if (panel) back()
        else if (entered) begin()
      }
      return
    }
    if (code === 'Escape') {
      pause()
      return
    }
    if (code === 'KeyK') {
      pause('region')
      return
    }
    if (code === 'KeyJ') {
      pause('diary')
      return
    }
    if (player.photo) {
      if (code === 'KeyB') {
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
    if (code === 'Enter' && player.photo) {
      takePhoto = true
      return
    }
    if (code === 'KeyH' && !player.photo) {
      minimal = !minimal
      hud.hidden = minimal
      return
    }
    if (code === 'KeyP') {
      player.photo = !player.photo
      lens.ev = lens.aperture = 0
      get('lens').hidden = true
      hud.hidden = player.photo || minimal
      player.view.fov = player.photo && !player.fishing.active ? 54 : angle.valueAsNumber
      return
    }
    if (code === 'KeyM') {
      toggleSound()
      toast(muted ? 'Ton aus' : 'Ton an')
      return
    }
    if (!player.photo && (code === 'KeyI' || code === 'Tab')) {
      e.preventDefault()
      pause('pack')
      return
    }
    const slot = slotKey(code)
    if (slot && !player.photo) {
      equip(slot)
      return
    }
    if (code === 'KeyQ') {
      if (player.cancel()) toast('Handgriff abgebrochen')
    } else if (code === 'KeyE') use()
    else if (code === 'KeyR') player.fish()
    else if (code === 'KeyF') use('sip')
    else if (code === 'KeyL') use('lamp')
    else {
      if (code.startsWith('Arrow') || code === 'Space') e.preventDefault()
      if (code) player.keys.add(code)
    }
  })
  window.addEventListener('keyup', (e) => player.keys.delete(bindings.code(e.code)))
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
      player.look(e.movementX * rate, e.movementY * rate * (vertical.checked ? -1 : 1))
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
    const rodHint =
      angling && (!player.timer || player.fishing.active) ? bindings.text(player.fishing.label()) : ''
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
          ? bindings.text(
              'W A S D gehen   ·   Maus umsehen   ·   E benutzen   ·   I Rucksack   ·   J Tagebuch   ·   K Karte   ·   Esc Pause',
            )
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
          tick(player.s, step, weather.wind)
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
      stats.hidden = !diagnostics.checked || !playing || player.photo || minimal
      if (playing && !player.photo && quality.value === 'adaptive' && adaptive.sample(dt)) resize()
      timing.begin()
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
      timing.end(dt)
      if (playing && player.observeSky(weather.cover, dt)) {
        save()
        if (!player.photo && hints.checked) toast('Im Tagebuch · Nordlicht über dem Steg')
      }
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
  // Queue the four inspectable models concurrently with the main program links.
  void backpack.prepare()
  await world.prepare()
  updateVolume()
  draw(performance.now())
  home()
  start.disabled = false
  performance.mark('moekki-ready')
  get('arrival').classList.add('ready')
}
run().catch((error) => {
  console.error(error)
  fail(
    'Mökki braucht WebGL 2 und die lokalen Spieldateien. Prüfe die Hardwarebeschleunigung und lade die Seite neu.',
  )
})
