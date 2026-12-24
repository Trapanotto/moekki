import {
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Renderer,
  Scene,
} from '../engine/index.ts'
import { parting } from './woodlight.ts'
import { vapor } from './hearth.ts'
import { clamp, Grounds, inHome, start, floor, eye, type Point } from '../grounds.ts'
import type { Evening, Held, Mode } from '../evening.ts'
import type { Weather } from '../weather.ts'
import { mealTime, type Stay } from '../life.ts'
import type { Grip } from '../grasp.ts'
import { propLights } from './propLight.ts'
import { belongings } from './belongings.ts'
import { staticFields } from '../engine/staticFields.ts'
import { arrivalLight, lightRooms, roomShader } from './lighting.ts'
import { breath } from './breath.ts'
import { rituals } from './rituals.ts'
import { carryHands } from './carry.ts'
import { fishingGear } from './fishing.ts'
import { cabinRadio } from './radio.ts'
import { reindeer } from './reindeer.ts'
import type { Fishing } from '../fishing.ts'
import { envelope, type Gesture } from '../gesture.ts'
import { motes } from './motes.ts'
import { film } from './film.ts'
import { understory } from './understory.ts'
import { wildlife } from './wildlife.ts'
import { swimmer } from './swimmer.ts'
import { terrainLoad } from './terrainLoad.ts'
import { houseAt } from '../interiors.ts'
import { koskela } from './koskela.ts'
import { grove, snowAtlas } from './grove.ts'
import { factoryOptics, sensorFov, shoulderCamera } from '../camera.ts'
import { heavens, lunarAxis } from './polar.ts'
import { starlight } from './stars.ts'
import { woodlight } from './woodlight.ts'
import { lodge } from './lodge.ts'
import { firewoodStores } from './firewood.ts'
import { shoreLife } from './shore.ts'
import { handled, light, palette, textures } from './kit.ts'
import { snowmobile } from './snowmobile.ts'
import { sleighRide } from './sleigh.ts'
import { parking, type Sled } from '../snowmobile.ts'
export type View = {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  fov: number
  mode: Mode | 'ride'
  sled?: Sled
  boat: Point
  // How far the reindeer has come on her round.
  sleigh?: number
  treat?: number
  speed: number
  stride?: number
  stroke?: number
  sprint?: number
  vx?: number
  vz?: number
  turnRate?: number
  lean?: number
  fade?: number
  // How firmly both hands hold the rails of the bathing ladder.
  climb?: number
}
// Whether the browser can draw into a deep colour buffer.
function deep() {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  const gl = probe.getContext('webgl2')
  const hdr = !!gl?.getExtension('EXT_color_buffer_float')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return hdr
}
export async function landscape(canvas: HTMLCanvasElement, phase?: (share: number, message?: string) => void, high = true) {
  const stage = async (share: number, message: string) => {
    phase?.(share, message)
    // Paint progress between expensive synchronous construction batches.
    await new Promise<void>((resolve) => setTimeout(resolve, 1))
  }
  phase?.(0.02, 'Texturen werden geladen')
  const field = terrainLoad()
  const masks = staticFields()
  const renderer = new Renderer({
    canvas,
    // The scene is smoothed in its own target. The canvas gets the result.
    antialias: !deep(),
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.toneMappingExposure = 0.93
  renderer.shadowMap.needsUpdate = true
  const scene = new Scene()
  Object.assign(scene.lighting, roomShader)
  scene.fog = new FogExp2(0x365575, 0.018)
  const camera = new PerspectiveCamera(60, 1, 0.035, 420)
  const screen = film(renderer, camera)
  screen.resize(high)
  screen.reserve()
  screen.surroundings.attach(scene)
  const maps = textures()
  const optics = { ...factoryOptics }
  const shoulder = shoulderCamera()
  const lens = {
    optics,
    hdr: renderer.device.targets.hdr,
    ev: 0,
    aperture: 0,
    get available() {
      return fine && renderer.device.targets.hdr
    },
  }
  const moon = new DirectionalLight(0xbfdbff, 1.32)
  moon.position.set(...lunarAxis).multiplyScalar(30)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 0.1, far: 63 })
  moon.shadow.normalBias = 0.026
  moon.shadow.bias = -0.00018
  moon.shadow.radius = 4.5
  const ambient = new HemisphereLight(0x9dbeff, 0x4f5874, 1.12)
  const duskMoon = new Color(0xbfdbff),
    dayMoon = new Color(0xf1e2e4),
    winterDawn = new Color(0xbfc2d6)
  const skyBlue = new Color(0x9dbeff),
    skyDay = new Color(0xc6dcff)
  const night = new Color(0x365575),
    whiteout = new Color(0x6685a4)
  scene.add(ambient, moon)
  await stage(0.08, 'Materialien werden vorbereitet')
  const materials = palette(maps)
  scene.standardFinish = materials.standardFinish
  const atlas = snowAtlas(materials)
  renderer.queueMaterial(scene, materials.iron, !lens.hdr, lens.hdr ? arrivalLight : undefined)
  renderer.queueMaterial(scene, atlas.mat, !lens.hdr)
  screen.queue()
  // The close-up models already use the costly wood, brass, fabric and
  // liquid shaders. Link them while the CPU grows the forest.
  const carry = carryHands(camera, materials)
  renderer.queue(scene, !lens.hdr, camera)
  await stage(0.14, 'Wald entsteht')
  const grounds = new Grounds()
  camera.layers.enable(1)
  const sky = heavens(scene, maps.sky)
  const stars = starlight(scene)
  const grass = understory(scene, materials, atlas)
  renderer.queue(scene, !lens.hdr)
  renderer.stageGeometry(scene)
  const tracks = await grove(scene, grounds, maps, materials, await field, atlas, (share) =>
    stage(0.18 + 0.22 * share, 'Bäume werden gepflanzt'),
  )
  renderer.queue(scene, !lens.hdr)
  await stage(0.42, 'Tiere kommen ans Ufer')
  const animals = wildlife(scene, tracks.animal, tracks.bunny)
  renderer.queue(scene, !lens.hdr)
  renderer.stageGeometry(scene)
  await stage(0.46, 'Hütten werden eingerichtet')
  const built = scene.children.length
  const house = lodge(scene, materials, 'cabin')
  const steamHouse = lodge(scene, materials, 'sauna')
  const homestead = [...scene.children.slice(built), ...tracks.crowns]
  const town = koskela(scene, materials, grounds, atlas.mat)
  const yard = shoreLife(scene, materials, grounds)
  renderer.queue(scene, !lens.hdr)
  renderer.stageGeometry(scene)
  await stage(0.56, 'Licht wird berechnet')
  const lamp = light(scene, 0, 0, 0, 0, 5.8)
  lamp.radius = 0.48
  const exhale = breath(scene, camera)
  const dust = motes(scene)
  const bathe = swimmer(camera, materials)
  const aura = new Group()
  scene.add(aura)
  const haze = vapor(aura, [0, 0, 0], 0.62, 0.5, 0xdfe6ee)
  const animate = rituals(camera, materials, yard, house, steamHouse)
  const receiver = cabinRadio(scene, materials)
  const herd = reindeer(scene, materials, grounds)
  const sleigh = sleighRide(scene, materials, grounds)
  const angling = fishingGear(scene, camera, materials)
  const machine = snowmobile(scene, materials, camera)
  const stores = firewoodStores(scene, materials, grounds, machine.body)
  grounds.timber = tracks.timber
  tracks.timber.eyes = camera
  const home = belongings(scene, camera, materials, grounds)
  scene.add(camera)
  handled(scene, materials.iron.bumpMap!)
  renderer.queue(scene, !lens.hdr)
  await stage(0.64, 'Schatten werden vorbereitet')
  for (const job of await maps.ready) if (job.status === 'rejected') throw job.reason
  const bounce = lightRooms(scene, house, steamHouse, yard.structures, await masks)
  screen.surroundings.attach(scene)
  const cast = propLights(scene)
  let parted = 0
  let oldDoors = '',
    fine = true,
    shadowsAt = 0,
    adaptation = 0
  function resize(high = fine, pixels = high ? 3350000 : 980000) {
    fine = high
    renderer.shadowMap.animate = high
    renderer.light = !high
    const w = innerWidth,
      h = innerHeight
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(pixels / (w * h))))
    renderer.setSize(w, h)
    sky.quality(fine)
    screen.resize(fine)
  }
  function render(
    s: Evening,
    t: number,
    dt: number,
    weather: Weather,
    fishing: Fishing,
    view: View | undefined,
    action: Gesture | undefined,
    photo: boolean,
    held: Held | null,
    stay: Stay,
    grip?: Grip,
    alpha = 1,
    parked: Sled = parking,
  ) {
    const opacity = view?.fade ? String(1 - view.fade) : ''
    if (canvas.style.opacity !== opacity) canvas.style.opacity = opacity
    const { x, z, yaw, pitch } = start
    const pos = view ?? {
      x,
      y: floor(x, z) + eye,
      z,
      yaw,
      pitch,
    }
    camera.position.set(pos.x, pos.y, pos.z)
    const motion = shoulder(
      view,
      dt,
      photo || fishing.active ? 0 : optics.movement * 0.01,
      !!grip || !!action,
    )
    camera.rotation.set(pos.pitch + motion.pitch, pos.yaw, motion.roll, 'YXZ')
    // A short, eased glance keeps the bowl and the receiving surface in
    // the same frame. Never alter the aim used for interactions.
    if (action && view && !photo && optics.movement > 0) {
      const { id, progress } = action
      const move = envelope(progress, 0.29, 0.69)
      const target =
        id === 'ladle'
          ? [-13.762, 1.836, -3.35]
          : id === 'water'
            ? [-9.5, 0.42, -10.85]
            : id === 'chop'
              ? [0.47, 1.36, 5.25]
              : undefined
      if (target) {
        const dx = pos.x - target[0],
          dz = pos.z - target[2]
        const angle = Math.atan2(dx, dz) - pos.yaw
        const offset = Math.atan2(Math.sin(angle), Math.cos(angle))
        const tilt = Math.atan2(target[1] - pos.y, Math.hypot(dx, dz)) - pos.pitch
        const follow =
          move * Math.min(1, optics.movement * 0.01) * clamp((1.6 - Math.hypot(tilt, offset)) * 2, 0, 1)
        camera.rotation.x += follow * tilt
        camera.rotation.y += follow * offset
      }
    }
    // Look down to the notch while the axe is on its way.
    if (view && stay.chopping > 0 && stay.mark && !photo && optics.movement > 0) {
      const [x, y, z] = stay.mark
      const down = Math.atan2(y - pos.y, Math.hypot(pos.x - x, pos.z - z)) + 0.2
      camera.rotation.x += Math.min(0, down - pos.pitch) * envelope(1 - stay.chopping, 0.36, 0.6) * optics.movement * 0.01
    }
    if (view && grip && !photo && optics.movement > 0) {
      const u = grip.progress
      const lean = envelope(u, 0.43, 0.61) * optics.movement * 0.01
      const bow = grip.source
        ? Math.min(0.106, Math.max(0, -view.pitch - 0.15) * 0.135)
        : grip.fixture
          ? 0.032
          : 0.017
      camera.position.y -= bow * lean
      camera.position.x -= Math.sin(view.yaw) * 0.033 * lean
      camera.position.z -= Math.cos(view.yaw) * 0.033 * lean
    }
    const fov = sensorFov((view?.fov ?? 64) + motion.widen, lens.hdr ? optics.distortion * 0.01 : 0)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const indoor =
      inHome(pos.x, pos.z, 'cabin') ||
      inHome(pos.x, pos.z, 'sauna') ||
      (Math.abs(pos.x + 26) < 2.56 && pos.z > 88.92 && pos.z < 93.1) ||
      !!houseAt(pos.x, pos.z)
    const relight = (lights: number) => {
      const map = renderer.shadowMap
      map.needsUpdate = lights === -1 || map.needsUpdate === true ? true : Number(map.needsUpdate) | lights
    }
    const doors = String(s.door.cabin) + s.door.sauna
    if (doors !== oldDoors) {
      oldDoors = doors
      shadowsAt = t + 0.57
      renderer.shadowMap.needsUpdate = true
    }
    if (shadowsAt > 0 && t >= shadowsAt) {
      renderer.shadowMap.needsUpdate = true
      shadowsAt = 0
    }
    // Follow the flame along the player's left side. The real lamp hangs
    // outside the scaled close-up rig, at about elbow height.
    lamp.position.set(-0.255, -0.166, -0.42).applyQuaternion(camera.quaternion).add(camera.position)
    lamp.intensity =
      view && view.mode !== 'dip' && view.mode !== 'ride' && view.mode !== 'sleigh' && s.lamp
        ? 3.85 + 0.135 * Math.sin(t * 8.7) + 0.069 * Math.sin(t * 13.2)
        : 0
    sky.reflections.value = optics.reflections
    sky.update(
      t,
      view?.mode === 'pier' || view?.mode === 'jetty',
      weather,
      view?.boat,
      view?.mode === 'float' ? view.speed : 0,
      s.fuel.pit,
    )
    stars(t, weather.light.local, weather.light.blue, weather.cover, photo ? -1 : stay.gaze, dt)
    animals(t, dt, camera.position, weather, tracks.markAnimal, view?.speed ?? 0)
    const nearby = herd(t, dt, camera.position, weather.wind, weather, tracks.markAnimal, view?.speed ?? 0)
    receiver(s.radio, t, dt)
    sleigh(t, dt, camera.position, weather, view?.sleigh ?? 0, view?.mode === 'sleigh', photo, tracks.markAnimal, view?.treat)
    const riding = view?.mode === 'ride'
    machine(view?.sled ?? parked, t, dt, riding, photo)
    // A round in the arms is not on the load yet.
    const lifts = tracks.timber.lifts.length
    const lights = stores(lifts ? { rack: s.rack, rounds: s.rounds, load: s.load - lifts } : s)
    if (lights) relight(lights)
    // Whoever stands before a trunk with the axe has the low boughs aside.
    const cutting = !photo && stay.tool === 'axe' && !!view && (!!tracks.timber.aim(view.x, view.z, view.yaw) || tracks.timber.busy(view.x, view.z))
    parted += ((cutting ? 1 : 0) - parted) * (1 - Math.exp(-(cutting ? 6 : 1.5) * dt))
    parting.value = parted
    if (tracks.animate(t, weather, pos.x, pos.z, s.fuel.pit, dt, riding ? view?.sled : undefined)) relight(1)
    grass(t, weather.wind)
    town(t, pos.x, pos.y, pos.z, weather)
    // Beyond the forest nobody sees the yard.
    const remote = pos.x > 150 && pos.z > 4
    if (homestead[0].visible === remote) {
      for (const node of homestead) node.visible = !remote
      if (!remote) relight(-1)
    }
    const veil = weather.cover ** 2
    const aurora = (0.5 + 0.32 * Math.sin(0.065 * t) + 0.18 * Math.sin(0.17 * t) + weather.storm * (2.1 + 0.5 * Math.sin(1.3 * t) * Math.sin(0.41 * t))) * (1 - veil) * (1 - weather.light.blue)
    const { blue, peach, midnight } = weather.light
    ambient.color.lerpColors(skyBlue, skyDay, blue)
    ambient.color.r += peach * 0.13
    ambient.color.b -= peach * 0.12
    moon.color.lerpColors(duskMoon, dayMoon, blue + peach * 0.33)
    ambient.color.g += 0.059 * aurora
    ambient.color.r -= 0.014 * aurora
    ambient.intensity = (0.773 + veil * 0.69) * (1 - 0.32 * midnight) + blue * 1.38 + peach * 0.15
    moon.intensity = (4.35 - veil * 3.82) * (1 - 0.48 * midnight - 0.5 * blue)
    // Twilight comes from half the sky and leaves only broad, faint shadows.
    moon.shadow.radius = 4.5 + 17 * blue
    if (scene.fog instanceof FogExp2) {
      // Dry arctic air. The far shore keeps its contrast until snow moves in.
      scene.fog.density = 0.0044 - 0.0009 * blue + veil * 0.0537
      scene.fog.color.lerpColors(night, whiteout, veil)
      scene.fog.color.lerpColors(scene.fog.color, winterDawn, 0.74 * blue + 0.22 * peach)
      scene.fog.color.multiplyScalar(1 - 0.31 * midnight)
      scene.fog.density += 0.0008 * peach
    }
    const lift = 1 - 0.3 * midnight + 0.95 * blue + 0.1 * veil
    woodlight.value.set(lift * (1 + 0.24 * blue + 0.13 * peach), lift * (1 + 0.1 * blue), lift * (1 - 0.07 * peach))
    house(s, t, dt, weather.wind, action, weather.light.frost, stay.dish >= 0 ? stay.simmer : 0, stay.time(s))
    steamHouse(s, t, dt, weather.wind, action, weather.light.frost)
    yard.update(s, t, weather.wind, action)
    yard.boat(...(view?.boat ?? ([-10.25, -12.74, 0] as Point)), t, view?.mode === 'float' ? view.speed : 0)
    sky.disturbances.update(
      t,
      yard.boat.oars,
      view?.mode === 'float' ? view.speed : 0,
      view?.mode === 'dip' && [view.x, view.z],
      action?.id === 'water' && action.progress > 0.35 && action.progress < 0.65,
    )
    bounce(t, s.fuel.pit, s.fuel.kiuas, s.fuel.hearth, fine, optics.bounce, s.steam, stay.door, s.candle)
    const eating = stay.meal > 0 ? { time: mealTime - stay.meal, dish: stay.served } : undefined
    animate(s, t, dt, view, action, riding || photo || fishing.active || !!grip, eating)
    carry(
      view,
      t,
      dt,
      s,
      held,
      !view ||
        !!grip ||
        photo ||
        riding ||
        !!stay.tool ||
        !!eating ||
        fishing.active ||
        view.mode === 'dip' ||
        view.mode === 'float',
      action,
    )
    bathe(view, t, dt, photo)
    // Steam comes off somebody who walks out of the sauna into the frost.
    const bare = view && !photo && !indoor && view.mode === 'walk' ? stay.glow * Math.min(1, -weather.light.frost / 8) : 0
    aura.position.set(pos.x - 0.55 * Math.sin(pos.yaw), pos.y - 0.95, pos.z - 0.55 * Math.cos(pos.yaw))
    haze(t, 0.62 * bare * (1 - 0.7 * Math.min(1, (view?.speed ?? 0) / 3)), weather.wind)
    cast(stay, home(stay, s, t, dt, view, photo, grip, alpha, !!action))
    dust(t, pos.x, pos.z, lens.available && optics.shafts)
    exhale(view, dt, weather.wind, photo || (indoor && !(s.warmth < 9 && inHome(pos.x, pos.z, 'cabin'))) || fishing.active || !!action || !fine, s.lamp)
    if (view) angling(fishing, t, view)
    renderer.info.reset()
    adaptation += (Number(indoor) - adaptation) * (1 - Math.exp(-dt * (indoor ? 2.4 : 4)))
    renderer.toneMappingExposure =
      (0.88 + 0.163 * (!optics.autoExposure ? 0 : adaptation)) *
      2 ** (optics.exposure + (photo ? lens.ev : 0))
    screen.render(
      scene,
      weather.cover,
      weather.travel,
      s.fuel.pit,
      photo ? lens.aperture : 0,
      optics,
      !photo && !!view,
      t,
      dt,
      photo,
      inHome(pos.x, pos.z, 'cabin')
        ? 'cabin'
        : inHome(pos.x, pos.z, 'sauna')
          ? 'sauna'
          : houseAt(pos.x, pos.z)
            ? 'cabin'
            : indoor
            ? 'refuge'
            : 'outdoors',
    )
    return nearby
  }
  return {
    resize,
    lens,
    materials,
    // Where the fox and the hare are, as x and y of a vector.
    guests: { fox: tracks.animal, hare: tracks.bunny },
    fields: import.meta.env.DEV ? scene.lighting.uniforms : undefined,
    prepare: async () => {
      // Linking and uploading overlap. Each counts what it has finished.
      let linked = 0,
        uploaded = 0
      const report = () => phase?.(0.66 + 0.22 * linked + 0.08 * uploaded, 'Oberflächen werden geladen')
      await Promise.all([
        screen.prepare(scene, (share) => {
          linked = share
          report()
        }),
        renderer.preload(scene, (share) => {
          uploaded = share
          report()
        }),
      ])
      await stage(0.96, 'Erstes Bild entsteht')
    },
    render,
    ...tracks,
    ripple: (x: number, z: number, t: number, strength: number) => sky.disturbances.add(x, z, t, strength),
    grounds,
    scene,
    stats: () => ({ ...renderer.info.render, ...renderer.info.memory }),
  }
}
