import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Renderer,
  Scene,
  UnlitMaterial,
} from '../engine/index.ts'
import type { Evening, Slot } from '../evening.ts'
import { clamp } from '../grounds.ts'
import { bucket, coffee, firewood } from './carry.ts'
import { light, type Palette } from './kit.ts'
import { stormlight } from './stormlight.ts'

// Independent, lazy turntable so opening the pack never alters the lake's
// exposure, simulation, depth textures or shadow cache.
export function inspection(canvas: HTMLCanvasElement, materials: Palette) {
  const renderer = new Renderer({ canvas, alpha: true, antialias: true, shadows: [768, 1] })
  renderer.device.targets.clearAlpha = 0
  renderer.toneMappingExposure = 1.06
  const scene = new Scene()
  scene.standardFinish = materials.standardFinish
  scene.lighting.shade = 'illuminate(surfaceNormal,eye,false,vec3(0.),vec3(0.));'
  const camera = new PerspectiveCamera(27, 1, 0.04, 6)
  const key = new DirectionalLight(0xffebca, 2.13)
  key.position.set(-1, 1.7, 1.55)
  Object.assign(key.shadow.camera, { right: 0.47, top: 0.47, near: 1, far: 4 })
  key.shadow.normalBias = 0.00068
  key.shadow.bias = -0.00028
  key.shadow.radius = 2.6
  const rim = light(scene, 0.43, 0.38, -0.48, 1.78, 2.5, 0x95caff)
  light(scene, -0.54, -0.14, -0.11, 0.63, 1.4, 0xffb775)
  const rotation = new Group()
  const models = { wood: new Group(), water: new Group(), coffee: new Group(), lamp: new Group() }
  for (const model of Object.values(models)) rotation.add(model)
  scene.add(camera, key, new HemisphereLight(0xc5dbff, 0x967a69, 1.02), rotation)
  const lamp = stormlight(models.lamp, materials)
  lamp.body.position.y = -0.26
  const oil = light(models.lamp, 0, -0.11, 0.007, 0.16, 0.57, 0xff8a24)
  const water = bucket(models.water, materials)
  water.body.position.y = -0.15
  models.water.scale.setScalar(1.57)
  const mug = coffee(models.coffee, materials)
  mug.cup.position.x = -0.012
  models.coffee.scale.setScalar(3.41)
  const logs = Array.from({ length: 4 }, (_, i) => {
    const log = firewood(models.wood, materials)
    log.rotation.x = (i < 2 ? 0 : Math.PI) - 0.029
    log.rotation.y = (i % 2 ? Math.PI : 0) + Math.sin(11 * i) * 0.018
    return log
  })
  models.wood.scale.setScalar(1.21)
  rotation.traverse((m) => {
    if (m instanceof Mesh && !Array.isArray(m.material))
      m.castShadow = !m.material.transparent && !(m.material instanceof UnlitMaterial)
  })
  let selected: Slot = 'lamp',
    pitch = 0.13,
    yaw = 0.29,
    targetYaw = yaw,
    targetPitch = pitch,
    age = 0,
    hold = 0
  let grab: number | undefined,
    lastX = 0,
    lastY = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function turn(dx: number, dy: number) {
    targetYaw += dx
    targetPitch = clamp(targetPitch + dy, -0.77, 1.12)
    hold = 4
  }
  canvas.onpointerdown = (e) => {
    grab = e.pointerId
    canvas.setPointerCapture(grab)
    lastX = e.clientX
    lastY = e.clientY
  }
  canvas.onpointermove = (e) => {
    if (grab !== e.pointerId) return
    turn((e.clientX - lastX) * 0.014, (e.clientY - lastY) * 0.009)
    lastX = e.clientX
    lastY = e.clientY
  }
  canvas.onlostpointercapture = () => {
    grab = undefined
  }
  function select(slot: Slot, s: Evening) {
    selected = slot
    for (const [key, m] of Object.entries(models)) m.visible = slot === key
    age = hold = 0
    yaw = targetYaw = { wood: -0.56, water: 0.38, coffee: -0.22, lamp: 0.36 }[slot]
    pitch = targetPitch = { wood: 0.42, water: 0.49, coffee: 0.36, lamp: 0.12 }[slot]
    const n = Math.max(1, s.wood)
    logs.forEach((log, i) => {
      log.visible = i < n
      const pair = n === 2 || n === 4 || (n === 3 && i < 2)
      log.position.set(
        (i - 1.5) * 0.013,
        n < 3 ? 0.012 : i < 2 ? -0.022 : 0.022,
        pair ? (i % 2 ? -0.063 : 0.063) : 0,
      )
    })
    mug.surface.visible = !!s.coffee
    mug.surface.position.y = -0.039 + 0.026 * s.coffee
    water.surface.visible = !!s.water
    water.surface.position.y = 0.095 + s.water * 0.025
  }
  function paint(t: number, dt: number, s: Evening) {
    const ratio = Math.min(2, Math.max(1.35, devicePixelRatio))
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      camera.position.z = 1.42 / Math.min(1, w / h)
    }
    age += dt
    hold -= dt
    if (!reduced.matches && grab === undefined && hold <= 0) targetYaw += dt * 0.108
    const k = 1 - Math.exp(-19 * dt)
    yaw += (targetYaw - yaw) * k
    pitch += (targetPitch - pitch) * k
    rotation.rotation.set(pitch, yaw, 0)
    rotation.scale.setScalar(reduced.matches ? 1 : 1 - 0.11 * Math.exp(-11 * age))
    water.clock.value = t
    lamp.burn(t, s.lamp)
    oil.intensity = s.lamp ? 0.142 + 0.018 * Math.sin(8.7 * t) : 0
    rim.intensity = selected === 'lamp' ? 2.19 : 1.21
    if (selected === 'coffee') mug.steam(t, s.stale ? 0 : s.coffee * 0.132)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
  }
  return { turn, select, paint, prepare: () => renderer.compileAsync(scene) }
}
