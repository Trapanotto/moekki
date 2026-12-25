import { handheld } from './device.ts'
import { touchControls } from './touch.ts'
import { fingerWords, reports, verb } from './thumbs.ts'
import './ui.css'
import { Grasp } from './grasp.ts'
import { Course, allKinds, allStars, charted, guestbook, hutlines, landed, lapped, leapt, lines, reply, sign, stopwatch, summary } from './records.ts'
import { figures, gazed } from './stars.ts'
import { chapters } from './library.ts'
import { forestCabin } from './region.ts'
import { boltAt, notchHeight, recall, type Cut } from './timber.ts'
import { agenda, carried as errandsOut } from './errands.ts'
import { places } from './graveyard.ts'
import { refusal } from './snowball.ts'
import { street, streetTargets } from './interiors.ts'
const singers = streetTargets[street.findIndex((p) => p.choir) + 1]
import { nudge } from './world/himmeli.ts'
import { Stay, bedside, dishes, idea, memories, passing, verses } from './life.ts'
import { winter } from './almanac.ts'
import { monitor, Resolution, FrameClock } from './budget.ts'
import { factoryOptics, type Optics } from './camera.ts'
import './pack.css'
import './touch.css'
import { controls } from './controls.ts'
import { pack, carried, slotKey } from './pack.ts'
import { album, locationName } from './album.ts'
import { Weather, skies, type Sky } from './weather.ts'
import { survey } from './survey.ts'
import { chart } from './chart.ts'
import { minimap } from './minimap.ts'
import {
  arrive,
  tick,
  restore,
  encode,
  act,
  hot,
  maxWood,
  moments,
  rackSize,
  sledSize,
  stack,
  unload,
  yardSize,
  type Slot,
} from './evening.ts'
import { clamp, deckHeight, floor, inHome, yardX, yardZ } from './grounds.ts'
import { Player } from './player.ts'
import { Soundscape, loadRecordings, roomAt } from './sound.ts'
import { landscape } from './world/scene.ts'
import type { Burst } from './world/burst.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = get<HTMLCanvasElement>('lake')
const start = get<HTMLButtonElement>('start')
const title = start.querySelector('span')!
const menu = get('menu'),
  hud = get('hud'),
  around = minimap(document.querySelector<HTMLCanvasElement>('#minimap canvas')!),
  details = get('details')
const prompt = get('prompt'),
  label = prompt.querySelector('span')!
const volume = get<HTMLInputElement>('volume'),
  sense = get<HTMLInputElement>('sense')
const clockRate = get<HTMLSelectElement>('clockRate')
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
// Phones mostly wait for draw calls. Fewer pixels only blur their picture.
const adaptive = new Resolution(handheld ? 0.72 : 0.55)
const clock = new FrameClock()
const gameKey = 'inari.evening.1',
  optionsKey = 'inari.options.1'
const defaults = {
  volume: 65,
  pace: 100,
  clockRate: '1',
  forecast: 'cycle',
  sense: 100,
  snow: 72,
  camera: { ...factoryOptics },
  hints: true,
  quality: handheld ? 'eco' : 'high',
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
      'clockRate',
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
  clockRate.value = ['1', '0.5', '0.25'].includes(defaults.clockRate) ? defaults.clockRate : '1'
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
function pixelBudget() {
  return quality.value === 'native'
    ? 8294400
    : quality.value === 'medium'
      ? 1650000
      : quality.value === 'eco'
        ? 980000
        : 3350000
}
// The share only ever grows, so parallel jobs cannot pull the bar back.
let loaded = 0
function progress(share: number, message?: string) {
  loaded = Math.max(loaded, Math.min(1, share))
  const percent = Math.floor(loaded * 100 + 1e-6)
  const bar = get('progress')
  get('percent').textContent = String(percent)
  bar.setAttribute('aria-valuenow', String(percent))
  bar.querySelector('i')!.style.transform = `translateX(${percent - 100}%)`
  if (message) get('phase').textContent = message
}
async function run() {
  configure()
  try {
    recall(JSON.parse(read(gameKey) ?? 'null')?.felled)
  } catch {
    /* A damaged evening starts afresh further down. */
  }
  // Resizing a canvas after linking starts can drain the entire GL submission queue.
  const ratio = Math.min(devicePixelRatio, Math.sqrt(pixelBudget() / (innerWidth * innerHeight)))
  canvas.width = Math.max(1, Math.floor(innerWidth * ratio))
  canvas.height = Math.max(1, Math.floor(innerHeight * ratio))
  let audio: Soundscape | undefined
  const [world, bank] = await Promise.all([
    landscape(
      canvas,
      progress,
      quality.value !== 'eco',
    ),
    loadRecordings()
      .then((bank) => {
        // Build the mixer and the room impulses during loading. Playback still
        // starts exclusively on a user gesture, even if autoplay is allowed.
        try {
          audio = new Soundscape(bank)
          void audio.ctx.suspend().catch(() => {})
        } catch {
          /* Some platforms require a gesture even for construction. */
        }
        return bank
      })
      .catch((error) => {
        console.warn('Ton konnte nicht geladen werden', error)
        return null
      }),
  ])
  let playing = false,
    entered = false
  let muted = defaults.muted,
    drag = false,
    locked = false,
    panel = '',
    fromGame = false
  let toastEnd = 0,
    noted = false,
    murmur = false,
    away = false,
    soaked = false,
    tingled = false,
    tipEnd = 0,
    tolled = false,
    frameTime = 0,
    accumulator = 0,
    lastSave = 0,
    visualTime = 0
  const raw = read(gameKey)
  // Lines for the diary wait here until the message about the action is gone.
  const entries: string[] = []
  const known = new Set<string>()
  const course = new Course()
  let diaryTip = 0,
    walked = 0
  let state = restore(raw),
    saved = !!state
  const previous = state ? JSON.parse(raw!) : {}
  let stay = Stay.restore(previous.stay, state ?? arrive())
  weather.restore(previous.weather, state ? stay.time(state) : 0, forecast.value as Sky)
  if (previous.tracks) world.restoreTracks(previous.tracks, weather.depth, previous.snowCover)
  if (Number.isFinite(previous.time) && previous.time >= 0 && previous.time < 1e9) visualTime = previous.time
  const makePlayer = () =>
    new Player(
      state ?? arrive(),
      world.grounds,
      (x, z, yaw, left, wood, effort) => {
        if (!wood) world.stamp(x, z, yaw, left, player.travel)
        // Every kick throws a little snow back past the boot.
        if (player.travel === 'kick' && effort > 0.3) {
          const back = player.view.yaw
          world.burst('powder', x + 0.3 * Math.sin(back) - 0.2 * Math.cos(back), floor(x, z) + 0.03, z + 0.3 * Math.cos(back) + 0.2 * Math.sin(back), 0.12 + 0.1 * effort)
        }
        const wet = stay.boots.step(x, z, yaw, left, wood, weather.depth)
        audio?.step(wood, effort, left, player.travel, x, z, weather.depth, wet)
        if (player.travel !== 'foot' && ++stay.walk > 9) stay.remember(player.travel)
      },
      (key, variant) => audio?.effect(key, player.s, player.view, variant),
      (key) => {
        audio?.angling(key)
        if (key === 'catch') {
          const { kind, length } = player.fishing
          toast(landed(stay.records, kind, length))
          if (allKinds(stay.records)) stay.remember('species')
        }
        if (key === 'release' || key === 'catch') save()
      },
      (message) => {
        toast(message)
        save()
      },
    )
  let player: Player = makePlayer()
  let dripping = 0
  const nearSled = (kind: Burst, power: number, reach: number) => {
    const { x, y, z, yaw } = player.sled.pose
    world.burst(kind, x - Math.sin(yaw) * reach, y, z - Math.cos(yaw) * reach, power, yaw)
  }
  function wire() {
    player.cue = (kind, power) => {
      const { x, z, yaw } = player.view
      audio?.event(kind, power)
      switch (kind) {
        case 'land':
          if (deckHeight(x, z) === undefined) world.burst('powder', x, floor(x, z), z, clamp(power / 6, 0.3, 1))
          break
        case 'splash':
          world.burst('splash', x, 0, z, clamp(power / 4.5, 0.5, 1.25))
          for (const [i, strength] of [2.2, 1.6, 1].entries()) world.ripple(x, z, visualTime + i * 0.21, strength)
          stay.shovel = false
          stay.remember('leap')
          toast('W A S D schwimmen · E an der Leiter oder am Ufer')
          save()
          break
        case 'stroke':
          world.ripple(x - Math.sin(yaw) * 0.45, z - Math.cos(yaw) * 0.45, visualTime, 0.8 * power)
          world.burst('drip', x - Math.sin(yaw) * 0.6, 0, z - Math.cos(yaw) * 0.6, power * 0.8)
          break
        case 'numb':
          toast('Zu kalt. Du rettest dich auf den Steg. Wärm dich am Feuer oder in der Sauna auf.')
          break
        case 'bump':
          nearSled('powder', clamp(power / 8, 0.3, 1.2), 1.3)
          break
        case 'touchdown':
          nearSled('powder', clamp(power / 3, 0.4, 1.7), 0.4)
          if (player.sled.leap > 3.5) toast(leapt(stay.records, player.sled.leap))
          if (power > 1.4) stay.remember('flight')
          save()
      }
    }
  }
  wire()
  const liftedFrom = (cut: Cut): [number, number, number] => {
    const { trunk, yaw, piece } = world.timber.lifts.at(-1)!
    const d = boltAt(piece)
    const x = cut.trunk.x - Math.sin(yaw) * d,
      z = trunk.z - Math.cos(yaw) * d
    return [x, floor(x, z), z]
  }
  world.timber.onEvent = (kind, cut, power) => {
    const { x, z, h, r } = cut.trunk
    const v = player.view
    const ground = floor(x, z)
    const range = Math.hypot(v.x - x, v.z - z)
    if (kind === 'lift') audio?.handle('wood')
    else audio?.event('tree-' + kind, kind === 'thud' ? power : 1)
    const along = (d: number) => [x - Math.sin(cut.yaw) * d, z - Math.cos(cut.yaw) * d] as const
    if (kind === 'lift') world.burst('powder', ...liftedFrom(cut), 0.7)
    else if (kind === 'chop') {
      world.burst('chips', x + Math.sin(v.yaw) * r, ground + notchHeight, z + Math.cos(v.yaw) * r, 1, v.yaw)
      if (cut.trunk.wood !== 'birch' || cut.hits < 3)
        world.burst('crown', x, ground + Math.min(h * 0.42, 3.6), z, cut.hits < 3 ? 1 : 0.45)
    } else if (kind === 'crack') world.burst('crown', x, ground + h * 0.45, z, 2.2)
    else if (kind === 'thud') {
      const force = clamp(power / 14, 0.15, 1.3)
      for (let d = 1.2; d < h; d += 1.15) {
        const [px, pz] = along(d)
        world.burst('powder', px, floor(px, pz), pz, force)
      }
      player.jolt((2.2 * force) / (1 + range * 0.12))
      if (power > 6) {
        stay.remember('fell')
        toast('Der Baum liegt. Entaste den Stamm mit E.')
        save()
      }
    } else {
      const d = clamp(-(v.x - x) * Math.sin(cut.yaw) - (v.z - z) * Math.cos(cut.yaw), 0.6, h * 0.75)
      const [px, pz] = along(d)
      world.burst('chips', px, floor(px, pz) + 0.3, pz, 1, v.yaw)
      world.burst('powder', px, floor(px, pz), pz, 0.35)
      world.burst('crown', px, floor(px, pz) + 0.6, pz, 0.8)
    }
  }
  const treeInReach = () => {
    const v = player.view
    return stay.tool === 'axe' && v.mode === 'walk' && !player.timer && !player.aloft
      ? world.timber.aim(v.x, v.z, v.yaw)
      : undefined
  }
  // Without the axe an unfinished trunk still tells what it is.
  const trunkInReach = () => {
    const v = player.view
    return !stay.tool && !player.s.held && v.mode === 'walk' && !player.timer && !player.aloft
      ? !!world.timber.aim(v.x, v.z, v.yaw)?.cut
      : false
  }
  // The snowmobile takes whole rounds if it stands next to the trunk.
  const sledNear = () =>
    player.s.load < sledSize &&
    Math.hypot(player.sled.pose.x - player.view.x, player.sled.pose.z - player.view.z) < 11
  const cargo = (): [number, number, number] => {
    const { x, y, z, yaw } = player.sled.pose
    return [x + Math.sin(yaw) * 1.06, y + 0.8, z + Math.cos(yaw) * 1.06]
  }
  function dismounted() {
    const { x, z } = player.sled.pose
    if (!player.s.load || Math.hypot(x - yardX, z - yardZ) > 15) return
    const n = unload(player.s)
    if (!n) {
      toast('Am Hackklotz ist kein Platz mehr. Spalte zuerst etwas Holz.')
      return
    }
    stay.remember('haul')
    audio?.handle('wood')
    toast((n === 1 ? 'Ein Stammstück' : n + ' Stammstücke') + ' am Hackklotz abgeladen')
  }
  function chop() {
    const aim = treeInReach()
    if (!aim || world.timber.lifts.length) return
    const hauling = aim.cut?.stage === 'bolts' && sledNear()
    const result = world.timber.strike(aim, player.view.yaw, hauling || player.s.wood <= maxWood - 2, hauling ? cargo() : undefined)
    if (result === 'full')
      toast(
        player.s.load >= sledSize
          ? 'Arme und Schneemobil sind voll. Bring das Holz zur Hütte.'
          : 'Die Arme sind voll. Park das Schneemobil neben dem Stamm und lade auf.',
      )
    else player.jolt(0.35)
    if (result === 'wood' && hauling) {
      player.s.load++
      toast('Aufgeladen · ' + player.s.load + ' / ' + sledSize)
    } else if (result === 'wood') {
      player.s.wood += 2
      toast('Holz × ' + player.s.wood)
    } else if (result === 'limb') {
      // Snow and needles fly while the crown comes apart.
      const { trunk, yaw } = aim.cut!
      for (let d = 1; d < trunk.h * 0.9; d += 1.1) {
        const px = trunk.x - Math.sin(yaw) * d,
          pz = trunk.z - Math.cos(yaw) * d
        world.burst('powder', px, floor(px, pz) + 0.2, pz, 0.8)
        world.burst('crown', px, floor(px, pz) + 0.7, pz, 0.6)
      }
      toast('Der Stamm ist zersägt. Spalte die Stücke mit E.')
    }
    save()
  }
  world.timber.restore(previous.felled)
  if (previous.sled) player.sled.restore(previous.sled)
  const grasp = new Grasp(toast, save, (id, item) => audio?.detail(id, item))
  const contact: import('./physics.ts').Contact = (slot, surface, speed, pos) =>
    audio?.contact(slot, surface, speed, pos, player.view, stay.placed[slot]?.quantity ?? 0, player.s.door)
  player.travelMode = stay.gear
  const bindings = controls(() => player.stop())
  const steering = [
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight',
  ]
  let minimal = false
  // The same message for a keyboard or for fingers.
  const worded = (message: string) => (touch.active ? fingerWords(message) : bindings.text(message))
  const pictures = album((message) => worded(message))
  function equip(slot: Slot) {
    if (stay.digging || stay.chopping || stay.black || grasp.active) return
    const location = stay.locate(slot, player)
    if (location) {
      toast(location)
      return
    }
    const hint = player.equip(slot)
    if (hint) toast(hint)
    else {
      stay.tool = undefined
      if (slot !== 'lamp') audio?.handle(player.held)
    }
    save()
  }
  const backpack = pack(
    world.materials,
    () => player,
    (item) => {
      begin()
      equip(item)
    },
    (item) => stay.locate(item, player),
    (message) => worded(message),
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
    if (player.view.mode === 'walk' || player.view.mode === 'ride') stay.anchor = player.anchor()
    if (player.view.mode !== 'float') stay.boat = player.tiedAt
    store(
      gameKey,
      JSON.stringify({
        ...JSON.parse(encode(player.s)),
        stay: stay.serialize(),
        felled: world.timber.serialize(),
        tracks: world.exportTracks(),
        sled: player.sled.serialize(),
        weather: weather.snapshot(),
        snowCover: world.snowCover,
        time: visualTime,
      }),
    )
    saved = true
    lastSave = player.s.seconds
  }
  function updateVolume() {
    audio?.mix(nature.valueAsNumber / 100, effects.valueAsNumber / 100, music.valueAsNumber / 100)
    const share = playing || !entered ? 1 : murmur ? 0.6 : 0
    audio?.volume(muted || document.hidden || (away && !playing) ? 0 : (share * volume.valueAsNumber) / 100)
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
        clockRate: clockRate.value,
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
  // A phone also lowers the resolution of the light mode when it gets warm.
  const scaled = () => quality.value === 'adaptive' || (handheld && quality.value === 'eco')
  function resize() {
    const cap = pixelBudget()
    const pixels =
      scaled()
        ? Math.min(innerWidth * innerHeight * devicePixelRatio ** 2, cap) * adaptive.scale ** 2
        : cap
    world.resize(quality.value !== 'eco', pixels)
    for (const key of ['autoExposure', 'shafts', 'glare', 'blur', 'smoothing'])
      get<HTMLInputElement>(key).disabled = !lens.available
    for (const key of ['distortion', 'sharpness']) get<HTMLInputElement>(key).disabled = !lens.hdr
    const note = get('cameraInfo')
    note.hidden = lens.available
    note.textContent = lens.hdr
      ? 'Diese Effekte benötigen mindestens die mittlere Grafikstufe.'
      : 'Dieser Browser unterstützt die erweiterten HDR-Effekte nicht.'
    redraw = true
  }
  function toast(message?: string, note = false) {
    if (!message) return
    get('toast').textContent = note ? message : worded(message)
    get('toast').classList.toggle('note', note)
    noted = note
    toastEnd = player.s.seconds + (note ? 4 : 3.7)
  }
  // Keep a constellation in the middle of the view and it gets its name.
  const stillness = { x: 0, y: 0 }
  let gazing = -1,
    gazeTime = 0,
    named = -1
  function stargaze(dt: number) {
    const v = player.view
    const { local, blue } = weather.light
    const outdoors = v.mode !== 'ride' && v.mode !== 'dip' && !roomAt(v.x, v.z)
    const clear = blue < 0.25 && weather.cover < 0.34
    const i =
      playing && outdoors && clear && v.pitch > 0.12 && !player.photo && !player.fishing.active
        ? gazed(local, v.yaw, v.pitch)
        : -1
    if (i !== gazing) gazeTime = 0
    gazing = i
    if (i < 0) {
      stay.gaze = -1
      if (v.pitch < 0.08) named = -1
      return
    }
    gazeTime += dt
    if (gazeTime > 0.6) stay.gaze = i
    if (gazeTime < 1.9 || named === i) return
    named = i
    const { name, line } = figures[i]
    if (charted(stay.records, i)) {
      toast(name + ' · ' + line, true)
      if (allStars(stay.records)) stay.remember('stars')
      save()
    } else toast(name, true)
  }
  // The one minute of the night for which people run outside.
  let burst = 0,
    watched = 0
  function revontulet(dt: number) {
    if (!playing) return
    const v = player.view
    const on = weather.storm > 0.3 && weather.light.blue < 0.3
    if (!on) return void (burst = watched = 0)
    const outside = !roomAt(v.x, v.z)
    if (!burst || (burst === 1 && outside)) {
      if (!stay.black) toast(outside ? 'Der Himmel reißt auf. Schau nach oben!' : 'Draußen flackert grünes Licht über den Schnee.')
      burst = outside ? 2 : 1
    }
    if (outside && v.pitch > 0.12) watched += dt
    if (watched > 3 && !stay.notes.includes('storm')) {
      stay.remember('storm')
      toast('Revontulet · Ein Fuchs streift mit dem Schweif durch den Schnee, und die Funken fliegen bis zum Himmel.')
      save()
    }
  }
  const page = 'Im Tagebuch · '
  const written = () => [...player.s.memories, ...stay.notes]
  // Every new page of the diary announces itself with a stroke of the pencil.
  function chronicle() {
    const pages = written()
    if (pages.length !== known.size) {
      const titles: Record<string, string> = { ...moments, ...memories }
      const all = Object.keys(titles).length
      for (const id of pages)
        if (!known.has(id)) {
          known.add(id)
          entries.push(page + titles[id])
          if (id === 'coffee') diaryTip = player.s.seconds + 26
          if (known.size === 10) entries.push('Der Abend füllt sich.')
          if (known.size === 20) entries.push('Du kennst den See nun gut.')
          if (known.size === all) entries.push('Ein ganzer Winter in einem Buch.')
        }
      save()
    }
    if (!hints.checked) entries.length = 0
    // A note may follow a short message early, but never cut off another one.
    const free = toastEnd - (noted ? 0 : 1.6)
    const busy = player.timer > 0 && !player.fishing.active
    if (!entries.length || busy || player.s.seconds < free || player.photo || minimal || grasp.active || stay.black) return
    // Several pages written at once share one note.
    const fresh = entries.filter((line) => line.startsWith(page))
    if (fresh.length > 1 && entries[0].startsWith(page)) {
      const rest = entries.filter((line) => !line.startsWith(page))
      const more = fresh.length - 2
      toast(
        page + fresh.slice(-2).map((line) => line.slice(page.length)).join(' · ') + (more ? ' · und ' + more + ' mehr' : ''),
        true,
      )
      entries.splice(0, entries.length, ...rest)
    } else toast(entries.shift(), true)
    audio?.detail('note')
  }
  function inventory() {
    const s = player.s
    return [
      s.wood ? 'Holz × ' + s.wood : '',
      s.water ? 'Wasser × ' + s.water : '',
      s.fish ? 'Fisch × ' + s.fish : '',
      stay.dish >= 0 ? dishes[stay.dish] : '',
      s.coffee ? 'Kaffee × ' + s.coffee : '',
      s.lamp ? worded('Laterne · L') : '',
    ]
      .filter(Boolean)
      .join('    /    ')
  }
  function home() {
    title.textContent = saved ? 'Fortsetzen' : 'Abend beginnen'
    get('subtitle').textContent = entered ? 'Pause am See' : 'Winter in Lappland'
    get('openPack').hidden = !entered
    get('resumeAt').hidden =
      entered ||
      !stay.anchor ||
      stay.away ||
      Math.hypot(stay.anchor.x - player.view.x, stay.anchor.z - player.view.z) < 0.6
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
      survey(get<HTMLCanvasElement>('survey'), player.view, errandsOut(stay.errands))
      get('where').textContent = locationName(player.view)
    }
    if (id === 'pack') backpack.open()
    if (id === 'gear')
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-tool]'))
        b.setAttribute('aria-pressed', String(b.dataset.tool === (stay.tool ?? stay.gear)))
    if (id === 'diary') {
      diaryTip = -1
      const sky = winter(stay.time(player.s))
      get('dayInfo').textContent = 'Tag ' + sky.day + ' · ' + sky.clock + ' · ' + sky.frost + ' °C'
      const s = player.s
      get('idea').textContent = idea(s, stay)
      const jobs = agenda(stay.errands)
      get('errands').hidden = !jobs.length
      const heading = document.createElement('p')
      heading.className = 'kicker'
      heading.textContent = 'Besorgungen'
      get('errands').replaceChildren(
        heading,
        ...jobs.map((line) => {
          const row = document.createElement('p')
          row.className = 'note'
          row.textContent = line
          return row
        }),
      )
      get('stores').textContent =
        'Hütte ' + Math.round(s.warmth) + ' °C   ·   Holzkorb ' + s.rack + ' / ' + rackSize +
        '   ·   Hackklotz ' + s.rounds + ' / ' + yardSize + (s.load ? '   ·   Schneemobil ' + s.load : '')
      if (Math.abs(player.view.x) > 15 || Math.abs(player.view.z) > 16) survey(map, player.view, errandsOut(stay.errands))
      else chart(map, player.view)
      const seen = written() as string[]
      const titles = Object.entries({ ...moments, ...memories })
      get('seenCount').textContent = seen.length + ' von ' + titles.length + ' Augenblicken erlebt'
      get('records').textContent = summary(stay.records)
      get('moments').replaceChildren(
        ...titles.map(([k, title]) => {
          const row = document.createElement('p')
          row.textContent = title
          if (seen.includes(k)) row.className = 'seen'
          return row
        }),
      )
      get('inventory').textContent =
        worded(inventory()) || 'Am Hackklotz vor der Hütte kannst du Holz spalten.'
    }
    if (id === 'reading') turnPage(0)
    if (id === 'logbook') guests(player.view.z > 0)
    if (id && id !== 'pack') get('return').focus()
  }
  function turnPage(step: number) {
    const r = stay.records
    r.chapter = (r.chapter + step + chapters.length) % chapters.length
    const { title, text } = chapters[r.chapter]
    get('chapterTitle').textContent = title
    get('chapterText').textContent = text
    stay.remember('chapter')
    if (step) audio?.detail('page')
    cup()
  }
  function cup() {
    const { coffee } = player.s
    get('sipReading').hidden = !coffee
    get('sipReading').textContent =
      (touch.active ? '' : bindings.text('F · ')) + 'Einen Schluck trinken' + (coffee > 1 ? ' · noch ' + coffee : '')
  }
  function sipReading() {
    if (!player.s.coffee) return
    player.savour(act(player.s, 'sip').message)
    audio?.effect('sip', player.s, player.view)
    save()
    cup()
    if (!player.s.coffee) get('return').focus()
  }
  function guests(hut = false) {
    const today = winter(stay.time(player.s)).day
    const signed = stay.records.signed === today
    get('bookTitle').textContent = hut ? 'Hüttenbuch Kaarna' : 'Leuchtturmbuch'
    get('entries').replaceChildren(
      ...(hut ? hutlines(stay.records, stay.notes) : [...guestbook, ...stay.records.log, ...reply(stay.records, today)]).map((line) => {
        const row = document.createElement('p')
        row.textContent = line
        return row
      }),
    )
    get('lines').hidden = hut || signed
    get('signed').hidden = hut || !signed
  }
  get('nextChapter').onclick = () => turnPage(1)
  get('sipReading').onclick = sipReading
  for (const line of lines) {
    const button = document.createElement('button')
    button.className = 'option'
    button.textContent = '„' + line + '“'
    button.onclick = () => enlist(line)
    get('lines').append(button)
  }
  function enlist(line: string) {
    const now = winter(stay.time(player.s))
    const sky =
      weather.density > 0.35
        ? 'Schneefall'
        : weather.cover > 0.62
          ? 'Bedeckt'
          : now.blue < 0.4
            ? 'Nordlicht'
            : 'Klarer Himmel'
    if (sign(stay.records, now.day, now.clock, now.frost, sky, line)) {
      stay.remember('logbook')
      audio?.detail('note')
      save()
    }
    guests()
    get('return').focus()
  }
  function capture() {
    if (touch.active || document.pointerLockElement === canvas || !canvas.requestPointerLock) return
    try {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {})
    } catch {
      /* Mouse drag still works. */
    }
  }
  function begin() {
    if (!entered) {
      tipEnd = player.s.seconds + 14
      walked = 0
      known.clear()
      for (const id of written()) known.add(id)
      entries.length = diaryTip = 0
      entered = true
      player.view.fov = angle.valueAsNumber
    }
    if (!player.photo) player.view.fov = angle.valueAsNumber
    player.pace = pace.valueAsNumber * 0.01
    clock.reset()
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
  function pause(target: 'camera' | 'region' | 'pack' | 'diary' | 'gear' | 'supper' | 'sleep' | 'reading' | 'logbook' | '' = '') {
    if (!playing) return
    if (grasp.active?.device && grasp.active.kind !== 'withdraw') grasp.cancel(stay, player)
    playing = false
    touch.rest()
    get('lens').hidden = true
    drag = false
    player.stop()
    menu.hidden = false
    hud.hidden = true
    save()
    home()
    // A book does not silence the fire.
    murmur = target === 'reading' || target === 'logbook'
    updateVolume()
    if (audio && !murmur) void audio.ctx.suspend().catch(() => {})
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
  // Hold an object freely, with the right mouse button or a tap.
  function seize() {
    if (
      player.timer ||
      player.photo ||
      stay.black ||
      stay.digging ||
      stay.chopping ||
      player.view.mode !== 'walk' ||
      grasp.active
    )
      return false
    grasp.begin(stay, player, 'mouse')
    return true
  }
  let aside: { z: number; at: number; time: number } | undefined,
    stuck = 0
  // Clear the arc of Kaarna's door, then open or close it.
  function stepAside(dt: number) {
    if (!aside) return
    const v = player.view,
      left = aside.z - aside.at
    aside.time += dt
    // Somebody already pressing forward must not undo the step.
    const z = aside.at + clamp(left, -2.1 * dt, 2.1 * dt)
    if (v.mode !== 'walk' || aside.time > 1.1 || world.grounds.blocked(v.x, z, player.s)) {
      aside = undefined
      toast('Tritt einen Schritt aus dem Türbogen.')
    } else if (Math.abs(left) < 0.01) {
      aside = undefined
      grasp.fixture('door')
    } else v.z = aside.at = z
  }
  let rest: 'sleep' | 'refuge' = 'sleep',
    destination = 9
  const fade = get('sleepFade')
  // The first press makes a snowball, the second one throws it.
  function lob() {
    const v = player.view,
      { snowballs } = stay
    if (v.mode !== 'walk' || player.photo || player.timer || grasp.active) return
    if (stay.tool || player.equipped) return toast('Für einen Schneeball brauchst du freie Hände.')
    if (snowballs.formed === 1) {
      const why = refusal(v.x, v.z)
      if (why === 'Nicht hier.') {
        snowballs.drop()
        return toast(why)
      }
      if (snowballs.toss([v.x, v.y, v.z], v.yaw, v.pitch)) audio?.detail('throw')
      return
    }
    const why = refusal(v.x, v.z)
    if (why) return toast(why)
    if (snowballs.forming || snowballs.arm) return
    snowballs.begin()
    audio?.detail('press')
    if (!snowballs.thrown && hints.checked) toast('Zielen und mit F werfen.')
  }
  function battle(dt: number) {
    const v = player.view,
      { snowballs } = stay
    if (v.mode !== 'walk' || stay.tool || player.equipped) snowballs.drop()
    for (const hit of snowballs.step(dt, player.world, player.s, streetTargets, v)) {
      const far = Math.hypot(hit.pos[0] - v.x, hit.pos[2] - v.z)
      audio?.detail('splat', clamp(1.1 - far / 22, 0.12, 1))
      if (hit.kind === 'water') {
        world.burst('drip', hit.pos[0], 0, hit.pos[2], 1.4)
        world.ripple(hit.pos[0], hit.pos[2], visualTime, 0.8)
      } else world.burst('powder', hit.pos[0], hit.pos[1], hit.pos[2], hit.kind === 'player' ? 0.7 : 0.42)
      if (hit.kind === 'wall') player.world.splat?.(hit)
      if (hit.kind === 'person') {
        const line = snowballs.answer(hit.id!)
        if (line) toast(line)
        stay.address(hit.id!)
      }
      if (hit.kind === 'player') {
        stay.remember('snowball')
        toast('Niilo · „Treffer! Eins zu eins!“')
        save()
      }
    }
  }
  function advanceStay(dt: number) {
    battle(dt)
    if (stay.pass && (stay.pass.time += dt) >= passing) stay.pass = undefined
    const v = player.view
    player.woollen = stay.woollen
    const singing = stay.hymn > 0.1
    const moved = stay.doors(v.x, v.z, dt)
    if (stay.haunt(player.s, v.x, v.z)) save()
    const { snowman } = stay
    if (snowman.rolling && (v.mode !== 'walk' || stay.tool || player.equipped || player.travel !== 'foot')) snowman.drop()
    const rolled = player.photo ? undefined : snowman.step(dt, player.world, player.s, v)
    player.load = snowman.load
    if (rolled?.fresh) {
      // A handful leaves no lane yet.
      if (snowman.ball!.r > 0.19) world.drawClear(rolled.x, rolled.z, rolled.yaw, clamp(snowman.ball!.r * 0.72, 0.25, 0.31))
      audio?.detail('roll', snowman.ball!.r)
    }
    if (singing && !stay.hymn) audio?.detail('organ', false)
    if (stay.choir) {
      const [sx, , sz] = singers.pos
      const far = Math.hypot(sx - v.x, sz - v.z)
      if (stay.listen(dt, far)) audio?.carollers(false)
      else audio?.choirAt(far, ((sx - v.x) * Math.cos(v.yaw) - (sz - v.z) * Math.sin(v.yaw)) / Math.max(0.1, far), !!stay.inside)
    }
    if (moved) audio?.detail('door', moved === 'shut' ? false : undefined)
    if (stay.digging > 0) {
      const prev = stay.digging
      stay.digging = Math.max(0, prev - dt / 1.12)
      if (prev > 0.5 && stay.digging <= 0.5) {
        if (world.drawClear(v.x - Math.sin(v.yaw) * 1.05, v.z - Math.cos(v.yaw) * 1.05, v.yaw, 0.53)) {
          stay.remember('shovel')
          audio?.detail('shovel')
          save()
        } else toast('Hier liegt kein lockerer Schnee.')
      }
    }
    if (stay.chopping > 0) {
      const prev = stay.chopping
      stay.chopping = Math.max(0, prev - dt / 0.86)
      if (prev > 0.5 && stay.chopping <= 0.5) chop()
    }
    world.timber.update(dt)
    if (!stay.black) return
    stay.black = Math.max(0, stay.black - dt)
    fade.hidden = !stay.black
    fade.style.opacity = String(Math.min(1, stay.black / 0.82, (2.8 - stay.black) / 0.74))
    if (!stay.wake && stay.black < 1.54) {
      stay.wake = true
      const embers = player.s.fuel.pit
      const elapsed = stay.sleep(player.s, rest, destination)
      const ferried = player.returnBoat()
      world.snowCover.overnight(weather, embers, elapsed)
      soaked = false
      player.stop()
      if (rest === 'refuge') player.wake([forestCabin.x - 1.8, forestCabin.floor + 1.05, forestCabin.z + 1.25], -0.25, -1.2)
      else player.wake([6.42, 1.82, -1.93], 1.75, 1.2)
      visualTime += elapsed
      weather.depth += weather.density * elapsed * 0.00041
      weather.advance(visualTime, 6, forecast.value as Sky, snow.valueAsNumber / 100, stay.time(player.s))
      get('toast').textContent = ''
      if (rest === 'refuge') player.chill = 0
      else if (!stay.woke) player.chill *= 0.3
      if (stay.woke === 'unlit') {
        player.chill = Math.max(player.chill, 0.55)
        toast('Ohne Feuer ist die Hütte ausgekühlt · ' + Math.round(player.s.warmth) + ' °C')
      } else if (stay.woke === 'cold') {
        player.chill = Math.max(player.chill, 0.55)
        toast('Das Feuer ist ausgegangen · ' + Math.round(player.s.warmth) + ' °C in der Hütte')
      } else if (stay.woke === 'warm') {
        player.chill = 0
        toast('Der Kamin hat dich warm gehalten · ' + Math.round(player.s.warmth) + ' °C')
      }
      // The screen is still dark. Leave time to read it in the light.
      if (stay.woke) {
        noted = true
        toastEnd += 1
      }
      const { frost } = winter(stay.time(player.s))
      const morning = ferried
        ? 'Das Boot liegt wieder am Steg. Danke, Nachbar.'
        : weather.density > 0.35
          ? 'Über Nacht ist Schnee gefallen. Deine Spuren sind fort.'
          : rest === 'refuge'
            ? 'Rauch steht über Kaarna. Der See liegt still unter dir.'
          : rest === 'sleep' && player.s.fuel.hearth
            ? 'Im Ofen glimmt noch ein Scheit.'
            : weather.cover < 0.45
              ? 'Klarer Morgen, ' + String(frost).replace('-', '−') + ' °C. Der See raucht.'
              : ''
      if (destination === 9 && morning) entries.push(morning)
      fade.firstElementChild!.textContent = destination === 9 ? 'Hyvää huomenta' : 'Hyvää iltaa'
      audio?.detail('wake')
      save()
    }
  }
  // Roll, lift or dress the snowman.
  function shape() {
    const { snowman } = stay
    if (snowman.lift) return
    if (stay.tool || player.equipped) return toast('Zum Kugelnrollen brauchst du beide Hände.')
    if (player.travel !== 'foot') return toast('Stell erst ' + (player.travel === 'kick' ? 'den Tretschlitten' : player.travel === 'ski' ? 'die Ski' : 'die Schneeschuhe') + ' weg.')
    const { level } = snowman,
      had = snowman.ball
    const line = stay.build(player.world, player.s, player.view)
    if (line) toast(line)
    if (snowman.level > level) audio?.detail('lumi')
    else if (snowman.ball !== had) audio?.detail('press')
    save()
  }
  function use(key?: 'sip' | 'lamp' | 'ladle') {
    if (player.photo || stay.black || stay.digging || stay.chopping || player.rising || grasp.active) return
    const { snowman } = stay
    if (!key && snowman.rolling) return shape()
    const id = !key && player.extraFocus()
    if (id) {
      const favour = stay.favour(id)
      if (favour) {
        if (favour.sound) audio?.detail(favour.sound, favour.sound === 'pickup' ? 'wood' : undefined)
        toast(favour.line)
        if (favour.warm) {
          player.chill = 0
          player.eat(favour.warm)
        }
        save()
        return
      }
      if (id === 'snowmobile') {
        const message = player.mount()
        if (player.view.mode === 'ride') stay.shovel = false
        toast(message)
      } else if (id === 'tahti') {
        if (stay.pass) return
        if (player.sleigh.feed()) {
          stay.pass = { thing: 'lichen', give: true, time: 0 }
          audio?.detail('straw')
          toast('Weiche Nüstern, ein Rupfen, und die Flechte ist weg. Jetzt läuft sie noch lieber.')
        } else {
          audio?.detail('press')
          toast(stay.scratch())
        }
        return
      } else if (id === 'sleigh') {
        const message = player.board()
        if (player.view.mode === 'sleigh') {
          stay.shovel = false
          stay.tool = undefined
        }
        toast(message)
      } else if (id.endsWith('-placed')) {
        stay.shovel = false
        grasp.take(id, player)
        return
      } else if (id === 'rack') {
        const wood = player.s.wood
        toast(stack(player.s))
        if (player.s.wood > wood) stay.tool = undefined
        if (player.s.wood !== wood) audio?.handle('wood')
        if (player.s.rack >= 10) stay.remember('stocked')
      } else if (id === 'sleep' || id === 'refuge') {
        rest = id
        get('bedtime').textContent =
          winter(stay.time(player.s)).clock +
          ' Uhr · ' +
          (id === 'sleep'
            ? bedside(player.s, stay.time(player.s))
            : 'Deine Sachen bleiben, wo du sie hingelegt hast.')
        pause('sleep')
        return
      } else if (id === 'cook') {
        // The second press after a meal should not open the recipes again.
        if (stay.meal) return
        if (stay.dish >= 0) {
          if (stay.simmer < 22 && player.s.fuel.hearth) {
            grasp.fixture('stir')
            return
          }
          const comfort = stay.dish ? 0.4 : 0.2
          toast(stay.eat(player.s))
          if (stay.dish < 0) {
            audio?.detail('eat')
            player.eat(comfort)
            entries.push('Satt und warm. Die Kälte lässt dir jetzt mehr Zeit.')
          }
        } else if (!player.s.fuel.hearth) toast('Zünde zuerst das Feuer im Kamin an.')
        else {
          get('ingredients').textContent = player.s.fish
            ? 'Frischer Fisch × ' + player.s.fish + ' · Kartoffeln, Sahne und Dill'
            : 'Für die Suppe fehlt ein Fisch. Angle am Hüttensteg oder Oststeg.'
          get<HTMLButtonElement>('soup').disabled = !player.s.fish
          pause('supper')
          return
        }
      } else if (id === 'tea') {
        if (stay.meal) return
        toast(stay.tea())
        audio?.detail('tea')
        player.chill = 0
        player.eat(0.2)
        save()
        return
      } else if (id === 'vigil') {
        if (stay.vigil < places.length) audio?.detail('candle')
        toast(stay.remind())
        save()
        return
      } else if (id === 'snowman') return shape()
      else if (id === 'tonttu') {
        const said = stay.elfin(player.s)
        if (!said) return
        if (stay.pass?.time === 0) audio?.detail('pickup')
        toast(said)
        save()
        return
      } else if (id === 'himmeli') {
        nudge()
        audio?.detail('straw')
        toast('Die Halme klappern leise und drehen sich.')
        return
      } else if (id === 'beacon') {
        audio?.detail('locked')
        toast('Abgeschlossen. Der Wärter kommt im Mai wieder.')
        return
      } else if (id.startsWith('guest-') || id.startsWith('thing-')) {
        const said =
          id === 'thing-coffee'
            ? stay.visit('visit-cafe')
            : id === 'thing-rope'
              ? stay.visit('visit-church')
              : id === 'thing-organ'
                ? stay.play()
              : id === 'thing-sweets'
                ? { line: 'Blätterteig, Pflaumenmus und Puderzucker. Der Joulutorttu ist noch lauwarm.', warm: 0.2, sound: 'cup' }
                : id === 'thing-candle'
                  ? { line: 'Eine Kerze mehr brennt für jemanden, der heute nicht hier ist.', warm: undefined, sound: 'match' }
                  : stay.talkTo(id)
        if (!said) return
        if (id === 'thing-coffee') audio?.detail('tea')
        else if (id === 'thing-rope') audio?.detail('bell')
        else if (id === 'thing-organ') audio?.detail('organ', stay.hymn > 0)
        else if (id === 'thing-candle') audio?.detail('candle')
        else if (stay.choir === verses) audio?.carollers(true)
        else if (id === 'thing-sweets') audio?.detail('eat')
        toast(said.line)
        if (said.warm) {
          player.chill = 0
          player.eat(said.warm)
        }
        save()
        return
      } else if (id.startsWith('visit-') && id !== 'visit-post') {
        const out = stay.enter(id, player.view.x, player.view.z)
        if (!out) return
        if (out.sound) audio?.detail(out.sound, out.shut ? false : undefined)
        if (out.line) toast(out.line)
        return
      } else if (id.startsWith('visit-')) {
        const call = stay.visit(id)
        if (!call) return
        audio?.detail(call.sound)
        toast(call.line)
        if (call.warm) {
          player.chill = 0
          player.eat(call.warm)
        }
        save()
        return
      } else if (id === 'logbook' || id === 'hutbook') {
        pause('logbook')
        return
      } else if (id === 'drawer' || id === 'cupboard' || id === 'door' || id === 'gloves' || id === 'lumi') {
        const v = player.view
        // The leaf swings out over the veranda. Whoever stands there takes a
        // step back first.
        if (id === 'door' && Math.abs(v.x + 26) < 1 && v.z > 87.38 && v.z < 89.29) {
          player.stop()
          aside = { z: v.z > 88.72 ? 89.42 : 87.34, at: v.z, time: 0 }
          return
        }
        grasp.fixture(id)
        return
      }
      save()
      return
    }
    // The hands hold a bowl or a mug.
    if (stay.tool && stay.meal && !key && !player.focus()) return
    if (stay.shovel && !key && !player.focus() && !player.timer && player.view.mode === 'walk') {
      stay.digging = 1
      return
    }
    // Both arms are still busy with the last round.
    if (stay.tool === 'axe' && !key && !player.focus() && world.timber.lifts.length) return
    if (stay.tool === 'axe' && !key && !player.focus() && !player.timer && player.view.mode === 'walk') {
      const aim = treeInReach()
      stay.chopping = 1
      stay.sideways = !aim?.cut || aim.cut.stage === 'notch'
      stay.mark = undefined
      if (aim && stay.sideways) {
        const { x, z, r } = aim.trunk
        const { view } = player
        const a = Math.atan2(view.x - x, view.z - z)
        stay.mark = [x + Math.sin(a) * r, floor(x, z) + notchHeight, z + Math.cos(a) * r]
      }
      if (!aim) toast('Stell dich dicht vor einen Baum im Wald.')
      return
    }
    if (!key && !player.focus() && !player.extraFocus() && trunkInReach()) {
      toast(touch.active ? 'Die Axt liegt unter „Mehr“ bei der Ausrüstung.' : 'X   ·   Nimm die Axt aus der Ausrüstung.')
      return
    }
    const target = key === 'sip' ? 'coffee' : (key ?? player.focus())
    if ((target === 'water' || target === 'lamp' || target === 'coffee') && stay.placed[target]) {
      toast(stay.locate(target, player))
      return
    }
    const { tool } = stay
    if (target) stay.tool = undefined
    const riding = player.view.mode === 'ride'
    toast(player.interact(key))
    // A refusal leaves the axe or the shovel where it was.
    if (!player.gesture(1) && player.view.mode === 'walk' && !player.s.held && !player.s.lamp) stay.tool = tool
    if (riding && player.view.mode !== 'ride') dismounted()
    save()
  }
  get('resumeAt').onclick = () => {
    if (!stay.resume(player)) {
      get('resumeAt').hidden = true
      begin()
      toast('Der letzte Standort ist versperrt. Du stehst wieder am Hof.')
      return
    }
    begin()
  }
  for (const name of ['morning', 'evening']) {
    get(name).onclick = () => {
      destination = name === 'morning' ? 9 : 18
      stay.black = 2.8
      stay.wake = false
      fade.firstElementChild!.textContent = 'Hyvää yötä'
      begin()
      audio?.detail('sleep')
    }
  }
  for (const name of ['oats', 'soup']) {
    get(name).onclick = () => {
      begin()
      toast(stay.cook(player.s, name === 'oats' ? 0 : 1))
      audio?.detail('cook')
      save()
    }
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
    b.onclick = () => {
      const tool = b.dataset.tool!
      stay.tool = tool === 'shovel' || tool === 'axe' ? tool : undefined
      stay.digging = stay.chopping = 0
      if (stay.tool) {
        player.s.held = null
        player.s.lamp = false
      }
      stay.gear = tool === 'ski' || tool === 'shoe' || tool === 'kick' ? tool : 'foot'
      stay.walk = 0
      player.travelMode = stay.gear
      if (stay.gear === 'kick') player.stepOn()
      begin()
      toast(
        stay.shovel
          ? 'E · Schnee räumen · X · Ausrüstung'
          : stay.tool
            ? 'E · Baum fällen · X · Ausrüstung'
            : stay.gear === 'kick'
              ? 'W · Abstoßen · A D · Lenken · F · Klingeln'
              : b.firstChild!.textContent!,
      )
      audio?.detail(tool)
    }
  }
  get('audio').onclick = toggleSound
  get('pause').onclick = () => pause()
  bag.onclick = () => pause('pack')
  get('minimap').onclick = () => pause('region')
  prompt.onclick = () => touch.active && playing && use()
  start.onclick = begin
  get('return').onclick = back
  get('reset').onclick = () => showPanel('restart')
  get('confirm').onclick = () => {
    aside = undefined
    state = null
    grasp.active = undefined
    stay = new Stay()
    visualTime = 0
    weather.restore(null)
    toastEnd = 0
    minimal = false
    get('sleepFade').hidden = true
    world.regrow()
    player = makePlayer()
    wire()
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
    clockRate,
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
  window.addEventListener('blur', () => {
    away = true
    pause()
    updateVolume()
  })
  window.addEventListener('focus', () => {
    away = false
    updateVolume()
  })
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
    if (document.body.classList.contains('loading')) return
    if (bindings.capture(e)) return
    const code = bindings.code(e.code)
    if (playing && stay.black && code !== 'Escape' && code !== 'KeyK') return
    if (code === 'KeyV') {
      if (playing) pause('camera')
      else if (panel === 'camera') back()
      else if (!panel || panel === 'options') showPanel('camera')
      return
    }
    if (!playing) {
      if (code === 'KeyX' && panel === 'gear') {
        back()
        return
      }
      if (code === 'KeyM' && (panel === 'region' || panel === 'diary')) {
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
      if (panel === 'reading' && ['KeyR', 'ArrowLeft', 'ArrowRight', 'KeyF'].includes(code)) {
        e.preventDefault()
        if (e.repeat) return
        if (code === 'KeyF') sipReading()
        else turnPage(code === 'ArrowLeft' ? -1 : 1)
        return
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
    if (grasp.active) {
      if (code === 'KeyQ') grasp.cancel(stay, player)
      if (code === 'KeyE') grasp.nudge(stay, player, e.shiftKey)
      if (
        steering.includes(code)
      )
        player.keys.add(code)
      if (code === 'Tab') e.preventDefault()
      return
    }
    if (code === 'KeyM') {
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
    if (code === 'KeyK') {
      toggleSound()
      toast(muted ? 'Ton aus' : 'Ton an')
      return
    }
    if (!player.photo && (code === 'KeyI' || code === 'Tab')) {
      e.preventDefault()
      pause('pack')
      return
    }
    if (stay.black) return
    if ((stay.digging || stay.chopping) && code !== 'KeyQ' && !steering.includes(code)) return
    if (!player.photo && code === 'KeyX' && player.view.mode === 'walk' && !player.timer) {
      pause('gear')
      return
    }
    if (!player.photo && code === 'KeyG' && !player.timer && player.view.mode === 'walk') {
      grasp.begin(stay, player, 'keyboard')
      return
    }
    const slot = slotKey(code)
    if (slot && !player.photo) {
      equip(slot)
      return
    }
    if (code === 'KeyQ') {
      if (stay.digging || stay.chopping) {
        stay.digging = stay.chopping = 0
        return
      }
      if (player.cancel()) toast('Handgriff abgebrochen')
    } else if (code === 'KeyE') use()
    else if (code === 'KeyR' && !player.photo && (player.view.mode === 'sofa' || player.view.mode === 'chair')) {
      audio?.detail('page')
      pause('reading')
    } else if (code === 'KeyR' && player.view.mode === 'bench') use('ladle')
    else if (code === 'KeyR') {
      player.keys.add(code)
      player.fish()
    }
    else if (code === 'KeyF') {
      if (player.keepFish()) return
      if (player.equipped === 'coffee') use('sip')
      else if (player.travel === 'kick') audio?.detail('ring')
      else lob()
    } else if (code === 'KeyL') use('lamp')
    else {
      if (code.startsWith('Arrow') || code === 'Space') e.preventDefault()
      if (code) player.keys.add(code)
      if (code === 'Space') player.jump()
    }
  })
  window.addEventListener('keyup', (e) => {
    const code = bindings.code(e.code)
    if (code === 'KeyG') grasp.up('keyboard')
    player.keys.delete(code)
  })
  const touch = touchControls(canvas, {
    press(code, down, char) {
      const key = code.startsWith('Key') ? 'Key' + bindings.key(code[3]) : code
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: key, key: char ?? '' }))
    },
    act(name) {
      if (!playing) return
      if (name === 'seize') seize()
      else if (name === 'release') grasp.up('mouse')
      else if (name === 'turn') grasp.wheel(1, true)
      else if (name === 'near') grasp.wheel(-90, false)
      else if (name === 'far') grasp.wheel(90, false)
      else if (name === 'stow' && !stay.digging && !stay.chopping) stay.tool = undefined
    },
    pinch(ratio) {
      if (playing && player.photo) player.view.fov = clamp(player.view.fov / ratio, 24, 84)
    },
    look(dx, dy) {
      if (!playing) return
      const rate = (sense.valueAsNumber * 0.00005 * player.view.fov) / 64
      player.look(dx * rate, dy * rate * (vertical.checked ? -1 : 1))
    },
  })
  if (handheld) touch.show()
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onmousedown = (e) => {
    if (!playing) return
    if (e.button === 2 && seize()) {
      if (!locked) drag = true
      return
    }
    if (e.button === 0 && grasp.active) {
      grasp.nudge(stay, player, e.shiftKey)
      return
    }
    if (locked && e.button === 0) use()
    else {
      drag = true
      capture()
    }
  }
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) grasp.up('mouse')
    drag = false
  })
  window.addEventListener('mousemove', (e) => {
    if (playing && (locked || drag)) {
      const rate = (sense.valueAsNumber * 0.000021 * player.view.fov) / 64
      player.look(e.movementX * rate, e.movementY * rate * (vertical.checked ? -1 : 1))
    }
  })
  canvas.onwheel = (e) => {
    if (playing && grasp.active?.device) {
      e.preventDefault()
      // Some systems turn the wheel sideways while Shift is held.
      grasp.wheel(e.deltaY || e.deltaX, e.shiftKey)
      return
    }
    if (playing && player.photo) player.view.fov = clamp(player.view.fov + e.deltaY * 0.056, 24, 84)
  }
  // First the keys, then the coffee over the fire, then the diary.
  function advice() {
    const s = player.s
    if (player.view.mode !== 'walk') return ''
    if (s.seconds < tipEnd - 13) return ''
    if (s.seconds < tipEnd && walked < 1.6) return touch.active
        ? 'Links ziehen zum Gehen   ·   Rechts ziehen zum Umsehen'
        : 'W A S D gehen   ·   Maus umsehen   ·   E benutzen'
    if (player.view.x > 168 && !stay.notes.includes('koskela')) {
      stay.remember('koskela')
      toast('Koskela · Im Café brennt Licht, und die Kirche steht am Ende der Straße.')
    }
    // The bells of the Christmas peace carry over the lake on the first evening.
    if (!tolled && s.seconds > 95 && s.seconds < 900 && !stay.notes.includes('koskela') && player.view.x < 60 && player.view.mode === 'walk' && !player.focus() && !player.timer) {
      tolled = true
      audio?.detail('peal')
      toast('Von Osten läutet es über den See. In Koskela beginnt der Weihnachtsfriede.')
    }
    const tip = diaryTip || (s.memories.length < 5 ? tipEnd + 170 : 0)
    if (s.seconds < tip && s.seconds > tip - 20)
      return touch.active
        ? 'Unter „Mehr“ findest du im Tagebuch Ideen für den Abend.'
        : 'J   ·   Im Tagebuch stehen Ideen für den Abend.'
    if (s.memories.length < 3 && !s.memories.includes('coffee') && s.kettle === 'empty' && s.fuel.pit && !player.focus() &&
      Math.hypot(player.view.x + 2.7, player.view.z - 1.2) < 16 && deckHeight(player.view.x, player.view.z) === undefined)
      return 'Über dem Feuer hängt die Kaffeekanne. ' +
        (touch.active ? 'Geh dicht ans Feuer und schau sie an.' : 'Geh dicht ans Feuer, schau sie an und drücke E.')
    if (!s.memories.includes('coffee') && s.memories.length < 3 && s.kettle === 'empty' && !s.fuel.pit && !player.focus() && !stay.tool &&
      Math.hypot(player.view.x + 2.7, player.view.z - 1.2) < 16 && deckHeight(player.view.x, player.view.z) === undefined)
      return s.laid.pit
        ? 'Das Holz liegt bereit. Zünde es an der Feuerstelle an.'
        : 'Das Feuer ist aus. ' +
          (s.wood
            ? 'Leg an der Feuerstelle ein Scheit nach.'
            : s.rounds
              ? 'Am Hackklotz vor der Hütte spaltest du neues Holz.'
              : 'Hol mit Axt und Schneemobil neues Holz aus dem Wald.')
    if (s.seconds < tipEnd && !touch.active)
      return 'Leertaste springen   ·   I Rucksack   ·   X Ausrüstung   ·   J Tagebuch   ·   M Karte   ·   Esc Pause'
    return ''
  }
  function display() {
    const v = player.view,
      s = player.s
    const inside = inHome(v.x, v.z, 'sauna')
    get('mist').style.opacity = String(
      inside && s.steam < 8.17 ? Math.min(0.16, s.steam * 0.03) : v.mode === 'dip' ? 0.16 + 0.55 * player.chill ** 2 : 0,
    )
    get('under').style.opacity = String(v.mode === 'dip' ? clamp((0.1 - v.y) * 7, 0, 1) : 0)
    const { fishing } = player
    const fight = fishing.phase === 'fight',
      cold = v.mode === 'dip' || (v.mode === 'walk' && player.chill > 0.12)
    const gauge = get('gauge')
    gauge.hidden = !fight && !cold
    if (!gauge.hidden) {
      const load = fight ? fishing.tension : player.chill
      gauge.className = (fight ? 'line' : 'cold') + (load > (fight ? 0.78 : 0.75) ? ' high' : '')
      gauge.style.setProperty('--load', clamp(load, 0, 1).toFixed(3))
      const caption = fight ? 'Schnur · noch ' + Math.max(1, Math.round(fishing.line * 9)) + ' m' : 'Kälte'
      if (gauge.firstElementChild!.textContent !== caption) gauge.firstElementChild!.textContent = caption
    }
    const situation = (action = '', moving = false, loose = false) => ({
      photo: player.photo,
      mode: v.mode,
      busy:
        stay.black > 0 ||
        stay.digging > 0 ||
        stay.chopping > 0 ||
        (!!grasp.active && !moving) ||
        (player.timer > 0 && !fishing.active),
      cancel: stay.digging > 0 || stay.chopping > 0 || player.gesture()?.committed === false,
      moving,
      action,
      held: player.equipped,
      coffee: player.equipped === 'coffee' && s.coffee > 0,
      tool: stay.tool,
      loose,
      phase: fishing.phase,
      running: fishing.running,
      room: s.fish < 3,
      speed: player.sled.pose.speed,
      ashore: action.endsWith(' anlegen'),
      snow: player.travel === 'kick' && !stay.tool ? ('bell' as const) : stay.snowballs.formed || stay.snowballs.forming ? ('ball' as const) : refusal(v.x, v.z) ? undefined : ('loose' as const),
    })
    if (player.photo) {
      touch.update(situation())
      return
    }
    const angling = v.mode === 'pier' || v.mode === 'jetty'
    const extra = player.extraFocus()
    const chance = treeInReach()
    if (extra === 'logbook') stay.signedToday = stay.records.signed === winter(stay.time(s)).day
    const moving = grasp.active?.kind === 'move' && !!stay.holding
    if (moving && get('toast').textContent) get('toast').textContent = ''
    const action = stay.snowman.rolling
      ? stay.snowman.label()
      : grasp.active
      ? moving
        ? 'Sanft anstoßen'
        : ''
      : extra
        ? extra === 'snowmobile'
          ? 'Auf das Schneemobil steigen'
          : extra === 'rack'
            ? 'Holzkorb ' + s.rack + ' / ' + rackSize +
              (s.wood && s.rack < rackSize ? ' · Scheite einlegen' : !s.wood && s.rack ? ' · Holz nehmen' : '')
          : stay.label(extra) + (extra.endsWith('-placed') && !touch.active ? ' · Rechte Maustaste halten zum Bewegen' : '')
        : player.label() ||
          (stay.shovel && !player.timer && v.mode === 'walk' ? 'Schnee räumen' : '') ||
          (chance && !stay.chopping
            ? chance.cut?.stage === 'bolts' && sledNear()
              ? 'Auf das Schneemobil laden · noch ' + chance.cut.bolts
              : world.timber.label(chance)
            : trunkInReach()
              ? 'Angefangener Stamm · Axt nötig'
              : '')
    around(v, () => errandsOut(stay.errands), performance.now())
    const rodHint =
      angling && (!player.timer || player.fishing.active) ? worded(player.fishing.label()) : ''
    const rod = get('rod')
    if (rod.textContent !== rodHint) rod.textContent = rodHint
    rod.classList.toggle('bite', fishing.phase === 'bite' || (fight && fishing.running))
    get('reticle').hidden = player.fishing.active || player.timer > 0 || !!grasp.active
    prompt.classList.toggle('riding', v.mode === 'ride' || v.mode === 'sleigh')
    touch.update(situation(action, moving, !!extra?.endsWith('-placed')))
    // On a phone the button already says it. Keep the line for the rest.
    prompt.hidden = !action || (touch.active && (moving || v.mode !== 'walk' || verb(action) === action))
    if (label.textContent !== action) label.textContent = action
    // Lines that only report something get no key.
    label.previousElementSibling!.toggleAttribute('hidden', reports(action))
    prompt.classList.toggle('low', player.equipped === 'wood' && !stay.tool)
    get('reticle').classList.toggle('active', !!action)
    const hint =
      moving && hints.checked && !touch.active
        ? bindings.text(
            'Mausrad Abstand   ·   Umschalt + Mausrad drehen   ·   Umschalt + E kräftig anstoßen   ·   Q zurück',
          )
        : hints.checked && v.mode === 'ride' && course.time > 0 && s.seconds >= toastEnd
          ? 'Durch Moor und Wald   ·   ' + stopwatch(course.time) + (stay.records.lap ? '   ·   Bestzeit ' + stopwatch(stay.records.lap) : '')
        : !hints.checked || angling || s.seconds < toastEnd
          ? ''
          : touch.active && v.mode !== 'walk' && (v.mode !== 'bench' || (s.water > 0 && s.heat >= hot))
            ? ''
          : v.mode === 'dip'
            ? bindings.text('W A S D schwimmen   ·   Umschalt kräftiger   ·   E an der Leiter oder am Ufer aussteigen')
            : v.mode === 'sleigh'
            ? v.speed > 0.3 ? '' : bindings.text('W „Hopp, Tähti!“   ·   S anhalten   ·   E aussteigen')
            : v.mode === 'ride'
            ? bindings.text(
                'W Gas   ·   S zurück   ·   A D lenken   ·   Umschalt schneller   ·   Leertaste bremsen',
              )
            : v.mode === 'sofa' || v.mode === 'chair'
              ? bindings.text('R Ein Buch aufschlagen   ·   E Aufstehen')
            : v.mode === 'bench'
              ? !s.water
                ? stay.placed.water?.quantity
                  ? 'Nimm zuerst den Eimer auf.'
                  : 'Der Eimer ist leer. Wasser gibt es am Steg.'
                : 'Sauna ' + Math.round(s.heat) + ' °C   ·   ' +
                  (s.heat < hot ? 'bereit ab ' + hot + ' °C' : bindings.text('R Aufguss   ·   E Aufstehen'))
            : advice()
              ? worded(advice())
              : v.mode === 'walk' && !action && inside
                ? 'Sauna ' + Math.round(s.heat) + ' °C   ·   ' +
                  (!s.water ? (stay.placed.water?.quantity ? 'Nimm den Eimer auf' : 'Wasser am Steg holen') : s.heat < hot ? 'bereit ab ' + hot + ' °C' : 'Aufguss am Eimer')
                : v.mode === 'walk' && !action && inHome(v.x, v.z, 'cabin')
                  ? 'Hütte ' + Math.round(s.warmth) + ' °C   ·   Holzkorb ' + s.rack + ' / ' + rackSize
                  : ''
    if (get('tip').textContent !== hint) get('tip').textContent = hint
    const heldItem = carried(player)
    const item =
      heldItem && hints.checked && v.mode === 'walk' && !player.timer && !touch.active
        ? heldItem + bindings.text('  ·  G abstellen oder halten')
        : heldItem
    bag.hidden = !hints.checked && !item
    if (bagText.textContent !== item) bagText.textContent = item
    if (s.seconds >= toastEnd && get('toast').textContent) get('toast').textContent = ''
  }
  let lastPaint = 0,
    redraw = true
  const step = 1 / 60
  function draw(now: number) {
    const elapsed = Math.min(0.16, Math.max(0, (now - frameTime) * 0.001))
    const dt = playing ? clock.advance(elapsed) : elapsed
    frameTime = now
    if (!document.hidden && panel === 'pack') backpack.draw(now * 0.001, dt)
    if (!document.hidden && (playing || !entered || (panel !== 'pack' && now - lastPaint > 140) || redraw)) {
      redraw = false
      lastPaint = now
      if (playing) {
        accumulator += dt
        player.stick = stay.black ? stillness : touch.push
        while (accumulator >= step) {
          stay.advance(player.s, step, Number(clockRate.value))
          advanceStay(step)
          grasp.tick(stay, player, step)
          const lastSpill = stay.spills.at(-1)
          stay.physics(player, step, contact)
          const spill = stay.spills.at(-1)
          if (spill && spill !== lastSpill) {
            audio?.spill(spill.vessel, spill.origin, player.view)
            if (hints.checked) toast(spill.vessel === 'coffee' ? 'Kaffee verschüttet' : 'Wasser verschüttet')
            save()
          }
          tick(player.s, step, weather.wind)
          player.update(step, optics.movement * 0.01, !!grasp.active)
          stepAside(step)
          if (player.view.mode === 'walk' && player.view.speed > 0.5) walked += step
          if (player.view.mode === 'ride' && player.photo) {
            // The clock waits for the photographer.
          } else if (player.view.mode === 'ride') {
            const { x, z, speed } = player.sled.pose
            const mark = course.update(x, z, Math.abs(speed), step)
            // Full throttle against a trunk leads nowhere.
            stuck = Math.abs(speed) < 0.12 && player.keys.has('KeyW') ? stuck + step : 0
            if (stuck > 1) {
              stuck = -5
              toast('Festgefahren · S halten und zurücksetzen')
            }
            if (course.split) toast(course.split + ' · ' + stopwatch(course.time))
            if (mark === 'start') toast('Die Uhr läuft · Durch Moor und Wald')
            else if (mark) {
              toast(lapped(stay.records, mark, x < 0))
              stay.remember('trail')
              save()
            }
          } else course.reset()
          stay.lichen = player.sleigh.fed
          if (player.arrived) {
            player.arrived = false
            stay.remember('sleigh')
            toast('Tähti schnaubt und bleibt vor ihrem Schild stehen. W   ·   Noch eine Runde')
            save()
          }
          if (player.view.mode === 'dip') soaked = true
          const hearth = player.s.heat >= hot && inHome(player.view.x, player.view.z, 'sauna')
          if (!hearth) tingled = false
          else if (soaked && !tingled && player.chill > 0.3) {
            tingled = true
            soaked = false
            stay.remember('contrast')
            toast('Die Haut prickelt. Draußen dampft der See.')
          }
          world.trailStep(
            player.view.x,
            player.view.z,
            player.view.mode === 'sleigh' ? player.sleigh.eye().yaw : player.view.yaw,
            player.view.mode === 'sleigh' ? 'sleigh' : player.view.mode === 'walk' ? player.travel : undefined,
          )
          accumulator -= step
        }
        if (player.s.seconds - lastSave >= 6) save()
        chronicle()
        display()
      }
      if (playing || (murmur && entered && !away)) {
        audio?.update(player.view, player.s, visualTime, weather.wind)
        audio?.ambience(
          weather.light.local,
          weather.wind,
          player.view,
          stay.door,
          stay.dish >= 0 && player.s.fuel.hearth > 0,
          player.travel,
        )
      }
      if (playing || !entered) {
        visualTime += dt
        weather.advance(visualTime, dt, forecast.value as Sky, snow.valueAsNumber * 0.01, stay.time(player.s))
      }
      player.fishing.conditions(weather.light.local, weather.cover, weather.wind)
      const conditions = weather.light.clock + ' · ' + weather.light.frost + ' °C'
      if (!playing && get('conditions').textContent !== conditions) get('conditions').textContent = conditions
      stats.hidden = !diagnostics.checked || !playing || player.photo || minimal
      if (playing && !player.photo && scaled() && adaptive.sample(elapsed)) resize()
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
        stay,
        grasp.sample(accumulator / step),
        accumulator / step,
        player.sled.pose,
      )
      timing.end(elapsed)
      if (playing && player.observeSky(Math.max(weather.light.blue, weather.cover), dt)) {
        save()
      }
      stargaze(dt)
      revontulet(dt)
      if (playing) {
        const room = roomAt(player.view.x, player.view.z)
        const hot = room === 'sauna' ? clamp((player.s.heat - 45) / 25, 0, 1) : 0
        stay.bask(dt, hot, !room && player.view.mode !== 'dip')
        if (player.view.mode === 'dip') stay.glow = Math.max(0, stay.glow - dt / 40)
        // Whoever comes out of the lake drips for a while.
        const before = dripping
        dripping = player.view.mode === 'dip' ? 6 : Math.max(0, dripping - dt)
        if (dripping && player.view.mode === 'walk' && Math.floor(before * 5) !== Math.floor(dripping * 5)) {
          const { x, z } = player.view
          world.burst('trickle', x, floor(x, z), z, (dripping / 6) ** 2)
        }
      }
      if (playing && player.observe(nearby, dt)) {
        save()
      }
      const { fox, hare } = world.guests
      const met = playing && {
        fox: player.spot('fox', fox.x, fox.y, dt),
        hare: player.spot('hare', hare.x, hare.y, dt),
      }
      for (const kind of ['fox', 'hare'] as const)
        if (met && met[kind] && !stay.notes.includes(kind)) stay.remember(kind)
      if (takePhoto) {
        takePhoto = false
        meter('Im Fotoalbum gespeichert')
        const caption = player.fishing.phase === 'catch' ? player.fishing.caption : met && met.fox ? memories.fox : met && met.hare ? memories.hare : locationName(player.view),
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
        guests: world.guests,
        stats: world.stats,
        get stay() {
          return stay
        },
        world,
        grasp,
      },
    })
  }
  resize()
  // Creating a second context during linking can force a cross-context GL sync.
  await world.prepare()
  void backpack.prepare()
  updateVolume()
  draw(performance.now())
  home()
  // Let the light probes and the accumulated picture settle out of sight.
  const settle = 14
  for (let i = 1; i <= settle; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    if (quality.value === 'eco' && i > 3) break
    progress(0.96 + (0.04 * i) / settle)
  }
  // Show the full bar for a moment before the title screen takes over.
  progress(1)
  await new Promise((resolve) => setTimeout(resolve, 220))
  start.disabled = false
  document.body.classList.remove('loading')
  performance.mark('moekki-ready')
}
run().catch((error) => {
  console.error(error)
  fail(
    'Mökki braucht WebGL 2 und die lokalen Spieldateien. Prüfe die Hardwarebeschleunigung und lade die Seite neu.',
  )
})
