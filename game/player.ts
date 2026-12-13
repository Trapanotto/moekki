import { contact, duration, smooth, type Gesture } from './gesture.ts'
import { CameraSpring } from './camera.ts'
import { Snowmobile } from './snowmobile.ts'
import { inReach, isBoardwalk, landing, navigable, docked } from './region.ts'
import { Fishing, type FishingEvent } from './fishing.ts'
import {
  commit,
  plan,
  prompt,
  remember,
  type Anchor,
  type Evening,
  type Held,
  type Intent,
  type Slot,
  type Target,
  type Variant,
} from './evening.ts'
import {
  clamp,
  eye,
  floor,
  homes,
  onPier,
  deckHeight,
  seats,
  start,
  support,
  targets,
  type Grounds,
  type Point,
} from './grounds.ts'
import type { View } from './world/scene.ts'

const walkSpeed = 2.42,
  runSpeed = 4.52
export type TravelMode = 'foot' | 'ski' | 'shoe'
const strideSpeed: Record<TravelMode, number> = { foot: 1, ski: 2, shoe: 0.88 }
const seatAngles = {
  shelter: [-0.28, 0.09],
  ridge: [0.08, -0.16],
  jetty: [0.39, 0.12],
  bench: [1.47, -0.24],
  pier: [0, 0.215],
  log: [-1.55, -0.15],
  chair: [0.01, -0.19],
}
export type Step = (x: number, z: number, yaw: number, left: boolean, wood: boolean, effort: number) => void
export type Action = (id: Target, variant?: Variant) => void | (() => void)
const mooring = (): Point => [targets.boat![0], targets.boat![2], 0]
const approach = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-dt * k))

export class Player {
  readonly sled: Snowmobile
  private mountSide = 1
  view: View = {
    ...start,
    y: floor(start.x, start.z) + eye,
    speed: 0,
    mode: 'walk',
    fov: 64,
    boat: mooring(),
  }
  pace = 1
  travelMode: TravelMode = 'foot'
  get travel(): TravelMode {
    const { mode, x, z } = this.view
    return mode === 'walk' && deckHeight(x, z) === undefined ? this.travelMode : 'foot'
  }
  keys = new Set<string>()
  world: Grounds
  s: Evening
  step: Step
  effect: Action
  timer = 0
  private action?: Intent
  private pending?: { origin: Anchor; cancel?: () => void }
  private notice?: string
  private onCommit: (message?: string) => void
  gesture(alpha = 1): Gesture | undefined {
    if (!this.action || this.timer <= 0) return
    return {
      ...this.action,
      progress: clamp(1 - (this.timer + (1 - alpha) / 60) / duration(this.action), 0, 1),
      committed: !this.pending,
    }
  }
  get held(): Held {
    return this.s.lamp ? null : this.s.held
  }
  get equipped(): Slot | null {
    return this.s.lamp ? 'lamp' : this.held
  }
  unavailable(item: Slot) {
    if (this.photo) return 'Verlasse zuerst den Fotomodus.'
    if (this.fishing.active) return 'Die Hände sind an der Angel.'
    if (this.view.mode === 'dip') return 'Steige zuerst aus dem See.'
    if (this.view.mode === 'float') return 'Lege zuerst am Steg an.'
    if (this.view.mode === 'ride') return 'Steige zuerst vom Schneemobil ab.'
    if (this.timer > 0) return 'Beende zuerst die Bewegung.'
    if (item === 'wood' && !this.s.wood) return 'Spalte Holz am Hackklotz vor der Hütte.'
    if (item === 'water' && !this.s.water) return 'Fülle den Eimer am Steg.'
    if (item === 'coffee' && !this.s.coffee) return 'Schenke dir am Lagerfeuer Kaffee ein.'
  }
  equip(item: Slot) {
    const reason = this.unavailable(item)
    if (reason) return reason
    if (item === 'lamp') return this.interact('lamp')
    const next = this.equipped === item ? null : item
    if (this.s.lamp) this.interact('lamp')
    this.s.held = next
  }
  photo = false
  private transfer?: { from: View; time: number; far?: boolean }
  private home?: Anchor
  private departing = false
  private oldBoat: Point = mooring()
  private rise = 0
  private turn = 0
  private tilt = 0
  private ax = 0
  private az = 0
  private yawInput = 0
  private turnRate = 0
  private vx = 0
  private vz = 0
  private incline = 0
  private phase = 0.5
  private lastPhase = 0.5
  private vertical = new CameraSpring(27)
  private lateralX = new CameraSpring(19)
  private lateralZ = new CameraSpring(19)
  private focusWeight = new CameraSpring(28)
  private groundLead = new CameraSpring(15)
  private sampleTime = 0
  private lift = 0
  private swayX = 0
  private swayZ = 0
  private left = false
  private previous = {
    x: this.view.x,
    y: this.view.y,
    z: this.view.z,
    lift: 0,
    swayX: 0,
    swayZ: 0,
    liftRate: 0,
    swayRateX: 0,
    swayRateZ: 0,
    rise: 0,
    vx: 0,
    vz: 0,
    turnRate: 0,
  }
  saved = { x: start.x, z: start.z, yaw: start.yaw, pitch: start.pitch }
  rowing = 0
  fishing: Fishing
  private aim = 0
  private lower = 0
  constructor(
    s: Evening,
    world: Grounds,
    step: Step,
    effect: Action,
    angling: (key: FishingEvent) => void = () => {},
    onCommit: (message?: string) => void = () => {},
  ) {
    this.fishing = new Fishing((key) => {
      if (key === 'release') remember(this.s, 'fish')
      angling(key)
    })
    this.world = world
    this.s = s
    this.sled = new Snowmobile(world, s, (exit) => {
      if (this.view.mode !== 'walk' || !this.sled?.contains(this.view.x, this.view.z)) return
      Object.assign(this.view, exit, { y: floor(exit.x, exit.z) + eye })
      this.stop()
    })
    this.view.sled = this.sled.pose
    this.step = step
    this.effect = effect
    this.onCommit = onCommit
  }
  anchor(): Anchor {
    if (this.view.mode === 'ride') return this.sled.exit(this.mountSide) ?? this.saved
    const { x, z, yaw, pitch } = this.view.mode === 'walk' ? this.view : this.saved
    return { x, z, yaw, pitch }
  }
  stop() {
    this.keys.clear()
    this.rise = this.turn = this.tilt = 0
    this.ax = this.az = this.yawInput = this.turnRate = 0
    this.vx = this.vz = this.lift = this.swayX = this.swayZ = this.incline = 0
    this.sampleTime = 0
    this.vertical.reset()
    this.lateralX.reset()
    this.lateralZ.reset()
    this.focusWeight.reset()
    this.groundLead.reset()
    if (this.view.mode === 'walk') this.view.speed = 0
    this.rememberPose()
  }
  private rememberPose() {
    const { x, y, z } = this.view
    this.lastPhase = this.phase + Number(this.left)
    this.oldBoat = this.view.boat
    if (this.view.mode === 'ride') this.sled.snapshot()
    this.previous = {
      x,
      y,
      z,
      lift: this.lift,
      swayX: this.swayX,
      swayZ: this.swayZ,
      liftRate: this.vertical.speed,
      swayRateX: this.lateralX.speed,
      swayRateZ: this.lateralZ.speed,
      rise: this.rise,
      vx: this.vx,
      vz: this.vz,
      turnRate: this.turnRate,
    }
  }
  // Smooth the fixed 60 Hz walk between frames. The mouse stays immediate and
  // cosmetic head motion never affects movement, saves or interaction range.
  renderView(alpha: number): View {
    const v = this.view
    const prev = this.previous
    const blend = (a: number, b: number) => a + (b - a) * alpha
    // Hermite tangents are actual spring velocities. Preserve the slope
    // through tick boundaries at 90/144/240 Hz, even during a heel strike.
    const head = (a: number, b: number, va: number, vb: number) => {
      if (this.photo || !this.sampleTime) return 0
      const u = alpha * (1 - alpha),
        d = b - a
      return blend(a, b) + u * ((1 - alpha) * (va * this.sampleTime - d) - alpha * (vb * this.sampleTime - d))
    }
    // Ease the travelled segment through starts and turns as well. At a
    // collision discard the incoming tangent so the lens cannot overshoot
    // into the wall. With motion disabled keep exact linear interpolation.
    const path = (a: number, b: number, va: number, vb: number) => {
      if (this.photo || !this.sampleTime || a === b) return blend(a, b)
      const d = (b - a) / this.sampleTime
      return head(a, b, d * clamp(va / d, 0, 2), d * clamp(vb / d, 0, 2))
    }
    const yaw = v.yaw + (1 - alpha) * this.turn
    const cycle = this.phase + Number(this.left)
    const view: View = {
      ...v,
      vx: blend(prev.vx, this.vx),
      vz: blend(prev.vz, this.vz),
      turnRate: blend(prev.turnRate, this.turnRate),
      stride: Math.PI * blend(this.lastPhase, cycle + (cycle < this.lastPhase ? 2 : 0)),
      yaw,
      pitch: v.pitch + (1 - alpha) * this.tilt,
      x:
        path(prev.x, v.x, prev.vx, this.vx) +
        head(prev.swayX, this.swayX, prev.swayRateX, this.lateralX.speed),
      y:
        this.sampleTime && !this.photo
          ? head(
              prev.y + prev.lift,
              v.y + this.lift,
              prev.rise + prev.liftRate,
              this.rise + this.vertical.speed,
            )
          : blend(prev.y, v.y),
      z:
        path(prev.z, v.z, prev.vz, this.vz) +
        head(prev.swayZ, this.swayZ, prev.swayRateZ, this.lateralZ.speed),
    }
    if (v.mode === 'walk') {
      view.speed = Math.hypot(view.vx!, view.vz!)
      // Widen the lens only above this player's chosen walking speed.
      const cruising = walkSpeed * this.pace
      // Transferring off skis onto a pier can briefly carry excess speed.
      // Neither that nor a downhill glide should zoom the lens on its own.
      view.sprint =
        this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
          ? clamp((view.speed / strideSpeed[this.travel] - cruising) / (runSpeed - cruising), 0, 1)
          : 0
    }
    if (v.mode === 'float') {
      const [x, z, yaw] = this.oldBoat
      view.boat = [blend(x, v.boat[0]), blend(z, v.boat[1]), blend(yaw, v.boat[2])]
      view.x = view.boat[0] + 0.863 * Math.sin(view.boat[2])
      view.z = view.boat[1] + 0.863 * Math.cos(view.boat[2])
      view.yaw += view.boat[2] - v.boat[2]
    }
    if (v.mode === 'ride') {
      const sled = this.sled.sample(alpha)
      view.sled = sled
      Object.assign(view, this.sled.eye(sled))
      view.yaw += sled.yaw - this.sled.pose.yaw
      view.pitch += (sled.pitch - this.sled.pose.pitch) * 0.61
      view.speed = Math.abs(sled.speed)
    }
    if ((v.mode === 'pier' || v.mode === 'jetty') && this.aim > 0) {
      const line = smooth(0, 1, this.aim)
      const delta = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw))
      view.yaw -= delta * line
      view.pitch += (-0.24 - 0.48 * smooth(0, 1, this.lower) - view.pitch) * line
    }
    const tr = this.transfer
    if (tr) {
      const t = smooth(0, 0.57, tr.time + (alpha - 1) / 60)
      // Returning from open water is a cut at black. Interpolating tens
      // of metres in half a second would race the camera across the lake.
      if (tr.far) {
        const fade = smooth(0, 0.38, t) * (1 - smooth(0.62, 1, t))
        return { ...(t < 0.5 ? tr.from : view), fade }
      }
      const diff = tr.from.yaw - view.yaw
      view.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - t)
      for (const key of ['x', 'y', 'z', 'pitch'] as const) view[key] += (tr.from[key] - view[key]) * (1 - t)
    }
    return view
  }
  private watching = 0
  private skyTime = 0
  observeSky(cover: number, dt: number) {
    const v = this.view
    if (this.s.memories.includes('sky')) return false
    const looking =
      (v.mode === 'pier' ||
        v.mode === 'jetty' ||
        (v.mode === 'walk' && (onPier(v.x, v.z) || (v.z > -40 && isBoardwalk(v.x, v.z))))) &&
      !this.fishing.active &&
      !this.transfer &&
      cover < 0.68 &&
      Math.cos(v.yaw) > 0.34 &&
      v.pitch > 0.1
    this.skyTime = looking ? this.skyTime + dt : 0
    if (this.skyTime < 1.25) return false
    remember(this.s, 'sky')
    return true
  }
  // Watch a moving animal for a moment. Crossing its path or standing on
  // the far side of a cabin does not create a journal entry.
  observe(animals: readonly { x: number; z: number }[], dt: number) {
    const v = this.renderView(1)
    if (this.s.memories.includes('reindeer') || v.mode !== 'walk') return false
    const found = animals.some((a) => {
      const dx = a.x - v.x,
        dz = a.z - v.z,
        dy = floor(a.x, a.z) + 0.91 - v.y
      const d = Math.hypot(dx, dy, dz)
      const aim = -(Math.sin(v.yaw) * dx + Math.cos(v.yaw) * dz) * Math.cos(v.pitch) + dy * Math.sin(v.pitch)
      return (
        d < 7.8 &&
        aim > d * Math.cos((v.fov * Math.PI) / 550) &&
        this.world.visible(v.x, v.z, a.x, a.z, this.s, 'reindeer')
      )
    })
    this.watching = found ? this.watching + dt : 0
    if (this.watching < 1.25) return false
    remember(this.s, 'reindeer')
    return true
  }
  fish() {
    const { mode } = this.view
    if (this.photo || this.timer > 0 || (mode !== 'pier' && mode !== 'jetty')) return
    this.fishing.press(mode, this.s.fish < 3)
  }
  keepFish() {
    if (this.photo || this.timer > 0 || this.s.fish >= 3 || !this.fishing.keep()) return false
    this.s.fish++
    remember(this.s, 'fish')
    this.onCommit('Fisch für die Hütte · ' + this.s.fish + ' / 3')
    return true
  }
  look(dx: number, dy: number) {
    if (this.fishing.active) return
    if (this.transfer) {
      this.transfer.from.yaw -= dx
      this.transfer.from.pitch = clamp(this.transfer.from.pitch - dy, -1.48, 1.48)
    }
    this.yawInput -= dx
    if (this.view.mode === 'ride') {
      const yaw = this.sled.yaw
      this.view.yaw = yaw + clamp(this.view.yaw - yaw - dx, -2.16, 2.16)
      this.view.pitch = clamp(this.view.pitch - dy, -1.13, 1.04)
    } else {
      this.view.yaw -= dx
      this.view.pitch = clamp(this.view.pitch - dy, -1.48, 1.48)
    }
  }
  focus() {
    const { x, y, z, yaw, pitch } = this.view
    return this.world.focus(this.s, x, y, z, yaw, pitch)
  }
  extraFocus() {
    const { x, y, z, yaw, pitch, mode } = this.view
    if (mode !== 'walk' || this.timer > 0 || this.photo) return
    const id = this.world.aim(this.s, x, y, z, yaw, pitch)
    if (id && !Object.hasOwn(targets, id)) return id
  }
  label() {
    if (this.timer > 0) return ''
    const mode = this.view.mode
    if (mode === 'float') return this.canLand() ? 'An der Insel anlegen' : 'Zurück zum Hüttensteg'
    if (mode === 'dip') return 'Aus dem See steigen'
    if (mode === 'ride')
      return Math.abs(this.sled.pose.speed) > 0.25 ? 'Zum Absteigen anhalten' : 'Vom Schneemobil absteigen'
    if (mode !== 'walk') return 'Aufstehen'
    const id = this.focus()
    return id ? prompt(this.s, id) : ''
  }
  private canLand() {
    return !this.departing && inReach(this.view.boat[0], this.view.boat[1])
  }
  mount() {
    const v = this.view
    if (this.extraFocus() !== 'snowmobile' || this.fishing.active || this.transfer) return
    const m = this.sled.pose
    for (let i = 1; i < 12; i++) {
      const t = i / 12
      if (this.world.blocked(v.x + (m.x - v.x) * t, v.z + (m.z - v.z) * t, this.s, true))
        return 'Tritt näher an den Sitz heran.'
    }
    this.mountSide = (v.x - m.x) * Math.cos(m.yaw) - (v.z - m.z) * Math.sin(m.yaw)
    if (!this.sled.exit(this.mountSide)) return 'Neben dem Sitz ist zu wenig Platz.'
    this.saved = this.anchor()
    this.transfer = { from: this.renderView(1), time: 0 }
    this.action = undefined
    this.stop()
    this.s.lamp = false
    this.s.held = null
    this.sled.stop()
    v.mode = 'ride'
    Object.assign(v, this.sled.eye())
    v.yaw = m.yaw
    v.pitch = -0.18 + 0.61 * m.pitch
    v.speed = 0
    this.timer = 0.6
    return 'W Gas · S bremsen und zurück · A D lenken · Leertaste anhalten'
  }
  leave() {
    const v = this.view
    const from = this.renderView(1)
    if (v.mode === 'ride') {
      if (Math.abs(this.sled.pose.speed) > 0.25) return 'Halte vor dem Absteigen an.'
      const where = this.sled.exit(this.mountSide)
      if (!where) return 'Kein Platz zum Absteigen. Fahre ein Stück weiter.'
      this.saved = where
      this.sled.stop()
    }
    this.fishing.reset()
    this.aim = this.lower = 0
    if (v.mode === 'float') {
      if (this.canLand()) {
        this.home = this.saved
        this.saved = { x: landing.x, z: landing.z - 1.1, yaw: 0, pitch: 0.02 }
        v.boat = [docked.x, docked.z, Math.PI]
      } else {
        this.saved = this.home ?? this.saved
        this.home = undefined
        v.boat = mooring()
      }
      this.departing = false
    }
    const far = v.mode === 'float' && Math.hypot(from.x - this.saved.x, from.z - this.saved.z) > 4
    this.transfer = { from, time: 0, far }
    Object.assign(v, this.saved)
    v.y = floor(v.x, v.z) + eye
    v.mode = 'walk'
    this.rowing = 0
    this.stop()
  }
  interact(shortcut?: 'sip' | 'lamp') {
    const v = this.view
    if (this.photo || this.timer > 0) return
    if (v.mode === 'ride' && shortcut) return 'Steige zuerst vom Schneemobil ab.'
    if (!shortcut && v.mode === 'walk' && this.extraFocus() === 'snowmobile') return this.mount()
    if (!shortcut && v.mode !== 'walk') {
      if (v.mode === 'dip') this.effect('ladder')
      this.action = undefined
      const vehicle = v.mode === 'ride'
      const reason = this.leave()
      if (reason) return reason
      this.timer = vehicle || this.transfer?.far ? 0.6 : 0.22
      return
    }
    if (shortcut && this.fishing.active) return 'Die Hände sind an der Angel.'
    if (shortcut === 'lamp' && v.mode === 'float') return 'Lege zuerst am Steg an.'
    if (shortcut && v.mode === 'dip') return 'Steige zuerst aus dem See.'
    const id = shortcut ?? this.focus()
    if (!id) return
    if (id === 'cabin' || id === 'sauna') {
      const h = homes[id]
      if (
        !this.s.door[id] &&
        Math.abs(v.x - h.x + 0.636) < 0.27 &&
        Math.abs(v.z - h.z - h.d / 2 - 0.69) < 0.78
      )
        return 'Lass etwas Platz für die Tür.'
      if (this.s.door[id] && Math.abs(v.z - h.z - h.d / 2) < 0.34 && Math.abs(v.x - h.x) < 0.87)
        return 'Tritt einen Schritt aus dem Türrahmen.'
    }
    const intent = plan(this.s, id)
    if (typeof intent === 'string') return intent
    this.action = intent
    this.timer = duration(intent)
    if (contact(intent) > 0) {
      const cancel = this.effect(intent.id, intent.variant)
      this.pending = { origin: this.anchor(), cancel: typeof cancel === 'function' ? cancel : undefined }
      return
    }
    const out = commit(this.s, intent)
    this.effect(intent.id)
    if (out.mode) {
      this.transfer = { from: this.renderView(1), time: 0 }
      this.saved = this.anchor()
      this.stop()
      v.mode = out.mode
      v.speed = 0
      if (v.mode === 'float') {
        this.departing = v.z < -40
        v.yaw = v.boat[2]
        v.pitch = -0.177
        return this.departing
          ? 'Nach Süden zur Hütte · E direkt zurück'
          : 'W S rudern · A D steuern · Geradeaus zur Insel'
      }
      if (v.mode === 'dip') {
        v.yaw = -0.26
        v.pitch = 0.12
        return 'Ein klarer, kalter Augenblick'
      }
      if (v.mode !== 'walk') [v.yaw, v.pitch] = seatAngles[v.mode]
    }
    return out.message
  }
  cancel() {
    if (!this.pending) return false
    this.pending.cancel?.()
    this.action = this.pending = undefined
    this.timer = 0
    return true
  }
  private advanceGesture(dt: number) {
    const a = this.action
    this.timer = Math.max(0, this.timer - dt)
    if (!a) return
    if (this.pending) {
      const { x, z, yaw, pitch } = this.pending.origin
      const v = this.view
      // The cup follows the player. Other implements stay at their station.
      if (
        a.id !== 'sip' &&
        (Math.hypot(v.x - x, v.z - z) > 0.67 ||
          Math.cos(yaw - v.yaw) < 0.49 ||
          Math.abs(pitch - v.pitch) > 1.01)
      ) {
        this.cancel()
        return
      }
      if (duration(a) - this.timer + 1e-9 >= contact(a)) {
        this.pending = undefined
        this.notice = commit(this.s, a).message
        this.onCommit()
      }
    }
    if (this.timer === 0) {
      this.action = undefined
      if (this.notice) {
        const message = this.notice
        this.notice = undefined
        this.onCommit(message)
      }
    }
  }
  update(dt: number, motion: boolean | number, gripping = false) {
    const sway = Number(motion)
    this.rememberPose()
    if (this.transfer) {
      this.transfer.time += dt
      if (this.transfer.time > 0.6) this.transfer = undefined
    }
    this.advanceGesture(dt)
    const v = this.view,
      k = (code: string) => Number(this.keys.has(code))
    this.turn = (k('ArrowRight') - k('ArrowLeft')) * dt * 1.55
    this.tilt = (k('ArrowDown') - k('ArrowUp')) * dt * 1.24
    // Give the player time to compose a photograph before releasing the fish.
    if (!this.photo) this.fishing.update(dt)
    this.aim = clamp(this.aim + (this.fishing.active ? dt / 0.65 : -dt / 0.67), 0, 1)
    this.lower = clamp(this.lower + (this.fishing.phase === 'release' ? dt / 0.75 : -dt / 0.71), 0, 1)
    if (this.fishing.active) this.turn = this.tilt = 0
    const oldPitch = v.pitch
    const oldYaw = v.yaw
    this.look(this.turn, this.tilt)
    // Interpolate only the rotation that survived the pitch limit.
    // A held arrow key must not replay a clipped delta every frame.
    this.tilt = oldPitch - v.pitch
    if (v.mode === 'ride') this.turn = oldYaw - v.yaw
    // The shoulders and wrists respond to this signal. Mouse aim is immediate.
    this.turnRate = approach(this.turnRate, clamp(this.yawInput / Math.max(dt, 1e-5), -9, 9), 18, dt)
    this.yawInput = 0
    const h = k('KeyD') - k('KeyA'),
      f = k('KeyW') - k('KeyS')
    if (v.mode === 'ride') {
      const m = this.sled.pose
      const yaw = m.yaw,
        pitch = m.pitch,
        x = v.x,
        z = v.z
      if (!this.transfer && !this.photo) {
        this.sled.advance(
          dt,
          f,
          -h,
          !!k('Space') || !!(k('KeyW') && k('KeyS')),
          !!(k('ShiftLeft') || k('ShiftRight')),
        )
      }
      v.yaw += m.yaw - yaw
      v.pitch = clamp(v.pitch + 0.61 * (m.pitch - pitch), -1.13, 1.04)
      Object.assign(v, this.sled.eye())
      this.vx = dt > 0 ? (v.x - x) / dt : 0
      this.vz = dt > 0 ? (v.z - z) / dt : 0
      v.speed = Math.abs(m.speed)
      return
    }
    if (v.mode === 'float') {
      let [x, z, yaw] = v.boat
      yaw -= h * dt * 1.23
      v.yaw -= h * dt * 1.23
      this.rowing = approach(this.rowing, f * 2.76, 2.7, dt)
      const nx = x - Math.sin(yaw) * dt * this.rowing,
        nz = z - Math.cos(yaw) * dt * this.rowing
      if (!inReach(x, z)) this.departing = false
      if (navigable(nx, nz)) {
        x = nx
        z = nz
      } else this.rowing = 0
      v.boat = [x, z, yaw]
      v.speed = Math.abs(this.rowing) / 2.76
      v.x = x
      v.z = z
      v.y = 1.12 + sway * 0.028 * Math.sin(this.s.seconds * 1.91)
      return
    }
    if (v.mode !== 'walk') {
      const [x, y, z] = v.mode === 'dip' ? [-6.21, 0.37, -12.68] : seats[v.mode]
      v.x = approach(v.x, x, 9, dt)
      v.z = approach(v.z, z, 9, dt)
      v.y = approach(v.y, y + (v.mode === 'dip' ? sway * 0.036 * Math.sin(this.s.seconds * 2) : 0), 9, dt)
      return
    }
    const len = Math.hypot(f, h)
    const fast = k('ShiftLeft') || k('ShiftRight')
    const travel = this.travel
    const skiing = travel === 'ski'
    const speedScale = strideSpeed[travel]
    const drive = (speedScale * (fast ? runSpeed : walkSpeed * this.pace)) / (len || 1)
    const grade = skiing && f > 0 ? this.incline : 0
    const forward = f * drive * (f < 0 ? (skiing ? 0.34 : 0.76) : 1 - 0.41 * grade),
      side = h * drive * (skiing ? 0.37 : 0.87)
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw)
    const targetX = side * c - forward * s,
      targetZ = -forward * c - side * s
    // Analytic critically damped velocity response. Carry acceleration
    // through turns and pace changes instead of kicking on the first frame.
    const reverse = this.vx * targetX + this.vz * targetZ < 0
    // Poles build momentum over several frames. After the last push a
    // damped glide continues, with active counter-steering for braking.
    const planting = this.pending && this.action?.id !== 'sip'
    const glide = planting ? 37 : 6.5 + 2.3 * this.incline
    const frequency = skiing ? (!len ? glide : reverse ? 15 : 9) : !len ? 55.5 : reverse ? 30 : fast ? 22 : 24
    const easing = Math.exp(-frequency * dt)
    const dx = this.vx - targetX,
      dz = this.vz - targetZ
    const jx = this.ax + frequency * dx,
      jz = this.az + frequency * dz
    this.vx = targetX + (dx + jx * dt) * easing
    this.vz = targetZ + (dz + jz * dt) * easing
    this.ax = (this.ax - jx * frequency * dt) * easing
    this.az = (this.az - jz * frequency * dt) * easing
    if (!len && Math.hypot(this.vx, this.vz) < 0.009) this.vx = this.vz = this.ax = this.az = 0

    const { x, z } = v
    // Brake the component pointing into the obstacle over the last few
    // centimetres. Leave the tangential component free for sliding.
    const horizon = 0.078
    if (Math.abs(this.vx) > 0.18 && this.world.blocked(x + this.vx * horizon, z, this.s)) this.vx *= 0.72
    if (Math.abs(this.vz) > 0.18 && this.world.blocked(x, z + this.vz * horizon, this.s)) this.vz *= 0.72
    const nx = x + this.vx * dt,
      nz = z + this.vz * dt
    const hitX = this.world.blocked(nx, z, this.s)
    const hitZ = this.world.blocked(hitX ? x : nx, nz, this.s)
    // Don't drift along a wall when pressing almost squarely into it.
    // Tangential movement and explicit strafing still slide along the wall.
    const pressingDoor =
      hitZ &&
      Object.entries(homes).some(
        ([id, house]) =>
          !this.s.door[id as keyof typeof homes] &&
          Math.abs(x - house.x) < 0.81 &&
          Math.abs(z - house.z - house.d / 2) < 0.43,
      )
    const stopAtWall = !h && pressingDoor && Math.abs(targetX) < Math.abs(targetZ) * 0.2
    if (hitX || stopAtWall) this.vx = this.ax = 0
    else v.x = nx
    if (hitZ || stopAtWall) this.vz = this.az = 0
    else v.z = nz
    const dist = Math.hypot(v.x - x, v.z - z)
    v.speed = dt > 0 ? dist / dt : 0
    const effort = v.speed / speedScale
    const walk = clamp(effort / walkSpeed, 0, 1)
    const run = clamp((effort - walkSpeed) / (runSpeed - walkSpeed), 0, 1)
    // One phase per footfall. Distance, not the key state, drives heel strikes.
    const along = -(s * this.vx + c * this.vz),
      across = c * this.vx - s * this.vz
    const transverse = Math.abs(across) / Math.max(0.01, v.speed)
    const reverseShare = clamp(-along / Math.max(0.01, v.speed), 0, 1)
    const stride = skiing ? 1.7 + 1.31 * walk + 1.55 * run : 0.77 + 0.34 * walk + 0.45 * run
    const stepLength =
      stride *
      (1 -
        (skiing ? 0.115 : 0.153) * transverse * transverse -
        (skiing ? 0 : 0.109 * reverseShare * reverseShare))
    const advance = dist / stepLength
    this.phase += advance
    if (this.phase >= 1) {
      this.phase -= 1
      this.left = !this.left
      // A heel can land between simulation samples. Place the print on
      // the travelled segment, on the surface actually under that heel.
      const post = clamp(this.phase / advance, 0, 1)
      const footX = v.x + (x - v.x) * post,
        footZ = v.z + (z - v.z) * post
      const toe = Math.atan2(-across, Math.max(0.01, Math.abs(along)))
      const bearing =
        v.yaw + this.turn * post + (0.31 - 0.13 * reverseShare) * toe + (this.left ? 0.074 : -0.074)
      this.step(
        footX,
        footZ,
        bearing,
        this.left,
        deckHeight(footX, footZ) !== undefined,
        0.8 * walk + 0.2 * run,
      )
    }
    if (this.photo || !sway) {
      this.vertical.reset()
      this.lateralX.reset()
      this.lateralZ.reset()
      this.focusWeight.reset()
      this.sampleTime = this.lift = this.swayX = this.swayZ = 0
    } else {
      // The head follows weight transfer across the stance foot. Its vertical
      // motion lags the hips, reaching the low point shortly after contact.
      // Both settle from their current velocity when a step ends mid-stride.
      const angle = Math.PI * (this.phase + Number(this.left))
      this.sampleTime = dt
      const steady = this.focusWeight.follow(Number(gripping || !!this.action), dt)
      const load = sway * smooth(0, 1, walk) * (1 - 0.8 * steady) * (1 - 0.16 * reverseShare)
      const heel = angle * 2 + 0.75
      const compression =
        -0.904 * Math.cos(heel) - 0.096 * Math.cos(2 * heel - 0.24) + 0.031 * Math.sin(angle)
      this.lift = this.vertical.track(compression * (0.0138 + 0.005 * run) * load * (skiing ? 0.36 : 1), dt)
      const shift =
        (Math.sin(angle + 0.674) + 0.05 * Math.sin(3 * angle + 0.2)) * (1 - 0.72 * transverse * transverse)
      const offset = shift * (0.0134 + 0.003 * run) * load * (skiing ? 1.22 : 1)
      // Move the weight in world space. A sudden free-look turn must
      // rotate the gaze without pivoting the head around a planted foot.
      this.swayX = this.lateralX.track(offset * c, dt)
      this.swayZ = this.lateralZ.track(-offset * s, dt)
    }
    // A wider support area keeps frozen ripples out of the camera. A damped
    // spring then follows real changes in height without a kick at the first tread.
    const h0 = floor(v.x, v.z)
    if (v.speed === 0 && this.rise === 0 && v.y === h0 + eye) return
    const west = support(v.x - 0.48, v.z),
      east = support(v.x + 0.48, v.z)
    const north = support(v.x, v.z - 0.48),
      south = support(v.x, v.z + 0.48)
    const area = (west + east + north + south) * 0.25
    // At ski speeds the usual spring lag can put the eye almost a metre
    // below the intended height on a climb. Feed the local rate of ascent
    // into the spring, filtering out the small ripples in the snow.
    const ascent = ((east - west) * this.vx + (south - north) * this.vz) / 0.96
    const slope = clamp(ascent / Math.max(1, v.speed), -0.54, 0.83)
    const hill = Math.sign(slope) * Math.max(0, Math.abs(slope) - 0.21)
    this.incline = skiing ? approach(this.incline, hill, 6, dt) : 0
    const frequencyY = 10 + (skiing ? 1.47 * v.speed : 0.79 * Math.max(0, v.speed - walkSpeed))
    // Dampen the anticipation of a change in grade. A single stair or
    // ripple cannot kick the eye up like a sustained climbing slope.
    const anticipation = this.groundLead.track(clamp((0.72 * ascent) / frequencyY, -0.096, 0.123), dt)
    const lead = skiing ? clamp((1.67 * ascent) / frequencyY, -0.71, 0.71) : anticipation
    const target = eye + support(v.x, v.z) * 0.32 + area * 0.68 + lead
    const delta = v.y - target,
      decay = Math.exp(-frequencyY * dt),
      j = this.rise + frequencyY * delta
    this.rise = (this.rise - frequencyY * j * dt) * decay
    v.y = target + (delta + j * dt) * decay
  }
}
