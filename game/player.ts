import { Sleigh } from './sleigh.ts'
import { houseAt } from './interiors.ts'
import { contact, duration, smooth, type Gesture } from './gesture.ts'
import { CameraSpring } from './camera.ts'
import { gait } from './thumbs.ts'
import { Snowmobile } from './snowmobile.ts'
import { pathDistance, ploughed, roadDistance, coast, cove, forestCabin, inReach, isBoardwalk, isleRadius, landing, navigable, docked, eastBerth, atEast, openWater, waterLimit, northLimit } from './region.ts'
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
  dockX,
  eye,
  floor,
  homes,
  inHome,
  pitX,
  pitZ,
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
export type TravelMode = 'foot' | 'ski' | 'shoe' | 'kick'
const strideSpeed: Record<TravelMode, number> = { foot: 1, ski: 2, shoe: 0.88, kick: 2.2 }
// Off the paths boots sink in, snowshoes carry. The yard is trodden.
export function deepSnow(x: number, z: number) {
  if (z < -40 || deckHeight(x, z) !== undefined) return 0
  return clamp((Math.hypot(x, z) - 17) / 7, 0, 1) * clamp((Math.min(pathDistance(x, z), ploughed(x, z)) - 1.7) / 2.2, 0, 1)
}
export type Berth = 'home' | 'isle' | 'east'
const seatAngles = {
  shelter: [-0.28, 0.09],
  ridge: [0.08, -0.16],
  jetty: [0.39, 0.12],
  bench: [1.47, -0.24],
  pier: [0, 0.215],
  log: [-1.55, -0.15],
  chair: [0.01, -0.19],
  sofa: [0, 0.02],
}
export type Step = (x: number, z: number, yaw: number, left: boolean, wood: boolean, effort: number) => void
// Movement events for sound and particles. Power is an impact speed in m/s.
export type Cue = 'jump' | 'land' | 'splash' | 'stroke' | 'numb' | 'bump' | 'touchdown'
const gravity = 9.81
const leap: Record<TravelMode, number> = { foot: 3.15, ski: 2.6, shoe: 2.5, kick: 2.4 }
const floating = 0.37
export const ladderFoot = { x: -6.21, z: -12.68 }
export const climbTime = 1.8
// The rails of the ladder: two posts in the water that bend over to the
// boards. Zero is the foot of a post, one the end of the bend.
export function ladderRail(side: number, along: number): Point {
  const z = -12.65 + side * 0.328
  const bent = clamp((along - 0.45) / 0.55, 0, 1) * 1.9
  return along < 0.45
    ? [-6.76, 0.594 - 0.5 * (1 - along / 0.45), z]
    : [-7.034 + 0.274 * Math.cos(bent), 0.594 + 0.274 * Math.sin(bent), z]
}
// Hand over hand. Each palm rests on the rail while the other one moves on.
export function rungGrip(side: number, eyeHeight: number): Point {
  const s = clamp((eyeHeight - 0.2) / 1.5, 0, 1) * 3 + (side > 0 ? 0.5 : 0)
  const n = Math.floor(s)
  return ladderRail(side, clamp((n + smooth(0.45, 1, s - n) - 0.2) / 3.1 + 0.16, 0.12, 0.96))
}
// Any lake surface a jumping player can fall into, right up to the piles.
const overWater = (x: number, z: number) =>
  z < coast(x) - 1 &&
  Math.abs(x) < waterLimit &&
  z > -northLimit &&
  isleRadius(x, z) > 1.03 &&
  deckHeight(x, z) === undefined
export type Action = (id: Target, variant?: Variant) => void | (() => void)
const mooring = (): Point => [targets.boat![0], targets.boat![2], 0]
const approach = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-dt * k))

export class Player {
  readonly sled: Snowmobile
  readonly sleigh = new Sleigh()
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
  // What is left of the walking speed behind something heavy.
  load = 1
  travelMode: TravelMode = 'foot'
  // One steps onto the runners and looks at the bar for a moment.
  stepOn() {
    this.mounting = 0.9
  }
  get travel(): TravelMode {
    const { mode, x, z } = this.view
    return mode === 'walk' && deckHeight(x, z) === undefined ? this.travelMode : 'foot'
  }
  keys = new Set<string>()
  // A thumb stick pushes gradually. x points right, y forward.
  stick = { x: 0, y: 0 }
  world: Grounds
  s: Evening
  step: Step
  effect: Action
  timer = 0
  private action?: Intent
  private pending?: { origin: Anchor; cancel?: () => void }
  // A round in the sleigh has just ended. Whoever reads this clears it.
  arrived = false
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
    if (this.view.mode === 'sleigh') return 'Steige zuerst aus dem Schlitten.'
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
  private transfer?: { from: View; time: number; far?: boolean; hold?: number; span?: number; rungs?: 'up' | 'down' }
  // Seconds left in which a second press gives up the crossing.
  private turningBack = 0
  private drifting = 0
  private home?: Anchor
  private departing = false
  private oldBoat: Point = mooring()
  private rise = 0
  private turn = 0
  private tilt = 0
  private ax = 0
  private az = 0
  private yawInput = 0
  // How far the rider leans into a turn of the kick sled, right is positive.
  private lean = 0
  // Seconds the gaze still takes to settle on the bar after stepping on.
  private mounting = 0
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
  cue: (kind: Cue, power: number) => void = () => {}
  aloft = false
  chill = 0
  // The stroke runs from the glide (0) through the pull to the recovery (1).
  stroke = 0
  private lastStroke = 0
  private wading = false
  private drop = 0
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
  private glide = 0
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
    world.sleigh = [this.sleigh.target, this.sleigh.muzzle]
    this.sled.cue = (kind, power) => this.cue(kind, power)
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
    this.ax = this.az = this.yawInput = this.turnRate = this.lean = 0
    this.vx = this.vz = this.lift = this.swayX = this.swayZ = this.incline = 0
    this.sampleTime = 0
    this.vertical.reset()
    this.lateralX.reset()
    this.lateralZ.reset()
    this.focusWeight.reset()
    this.groundLead.reset()
    this.drop = 0
    if (this.view.mode === 'walk') this.view.speed = 0
    this.rememberPose()
  }
  jump() {
    const v = this.view
    if (v.mode !== 'walk' || this.aloft || this.photo || this.timer > 0 || this.transfer) return false
    // Knees still bent from a landing cannot push off again.
    if (Math.abs(this.rise) > 1.4) return false
    this.aloft = true
    this.drop = leap[this.travel]
    this.cue('jump', this.drop)
    return true
  }
  // A blow or a falling trunk shakes the eye through the same knee spring.
  jolt(power: number) {
    if (this.view.mode === 'walk' && !this.aloft) this.rise -= power
  }
  private touchdown(speed: number) {
    this.aloft = false
    // The spring that carries the eye absorbs the fall with bent knees.
    this.rise = -Math.min(3.4, speed * 0.62)
    const { x, z, yaw } = this.view
    const wood = deckHeight(x, z) !== undefined
    for (const left of [true, false]) {
      const side = left ? -0.13 : 0.13
      this.step(x + side * Math.cos(yaw), z - side * Math.sin(yaw), yaw, left, wood, clamp(speed / 5, 0.5, 1))
    }
    this.cue('land', speed)
  }
  private plunge() {
    const v = this.view
    const speed = -this.drop
    this.pending = this.action = undefined
    this.timer = 0
    this.saved = { x: dockX + 0.3, z: -11.7, yaw: v.yaw, pitch: 0 }
    this.aloft = this.wading = false
    this.s.lamp = false
    this.s.held = null
    this.vx *= 0.34
    this.vz *= 0.34
    this.drop = -Math.min(5.2, speed)
    this.rise = this.lift = this.swayX = this.swayZ = this.sampleTime = 0
    this.stroke = 0
    v.mode = 'dip'
    v.speed = 0
    remember(this.s, 'swim')
    this.chill = Math.min(0.9, this.chill + 0.06)
    this.cue('splash', speed)
  }
  // Where can a swimmer stand up? The ladder, or any low snowy bank.
  landfall(): Anchor | undefined {
    const v = this.view
    if (this.wading || Math.hypot(v.x - ladderFoot.x, v.z - ladderFoot.z) < 2.9) return this.saved
    let best: Anchor | undefined,
      near = Infinity
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10
      for (let r = 0.9; r <= 3.5; r += 0.2) {
        const x = v.x - Math.sin(a) * r,
          z = v.z - Math.cos(a) * r
        if (onPier(x, z) || this.world.blocked(x, z, this.s) || floor(x, z) > 1.1) continue
        if (r < near) {
          near = r
          best = { x: x - Math.sin(a) * 0.3, z: z - Math.cos(a) * 0.3, yaw: a, pitch: -0.05 }
          if (this.world.blocked(best.x, best.z, this.s)) Object.assign(best, { x, z })
        }
        break
      }
    }
    return best
  }
  private swim(dt: number, forward: number, side: number, fast: boolean, sway: number) {
    const v = this.view
    const len = Math.hypot(forward, side)
    this.chill += (dt / (fast ? 62 : 84)) * (this.fed ? 1 - this.comfort : 1)
    if (this.wading) {
      if (!len || this.transfer) {
        v.x = approach(v.x, ladderFoot.x, 9, dt)
        v.z = approach(v.z, ladderFoot.z, 9, dt)
        v.y = approach(v.y, floating + sway * 0.036 * Math.sin(this.s.seconds * 2), 9, dt)
        return this.numb()
      }
      this.wading = false
      this.drop = 0
    }
    // A breaststroke surges with the kick, then glides.
    const before = this.lastStroke = this.stroke
    if (len) this.stroke += dt * (fast ? 0.86 : 0.61) * (1 - 0.25 * this.chill)
    else if (this.stroke % 1 > 0.02) this.stroke += dt * 0.7
    if (Math.floor(before + 0.62) !== Math.floor(this.stroke + 0.62)) this.cue('stroke', fast ? 1.4 : 1)
    this.stroke %= 1
    const surge = 0.6 + 0.85 * Math.sin(Math.PI * this.stroke) ** 2
    const pace = ((fast ? 1.62 : 1.08) * (1 - 0.3 * this.chill) * surge) / Math.max(1, len)
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw)
    const back = forward < 0 ? 0.6 : 1
    const goalX = (side * 0.7 * c - forward * back * s) * pace,
      goalZ = (-forward * back * c - side * 0.7 * s) * pace
    const grip = len ? 2.6 : 0.95
    this.vx = approach(this.vx, goalX, grip, dt)
    this.vz = approach(this.vz, goalZ, grip, dt)
    const [bx, bz] = v.boat
    const free = (x: number, z: number) =>
      openWater(x, z) && (Math.abs(x - bx) > 0.98 || Math.abs(z - bz) > 2.05)
    const x = v.x + this.vx * dt,
      z = v.z + this.vz * dt
    if (!free(v.x, v.z)) {
      // Slipped in beside a pile or a boat. Float out into clear water.
      let found = false
      for (let r = 0.2; r < 3 && !found; r += 0.2)
        for (let i = 0; i < 16 && !found; i++) {
          const a = (i * Math.PI) / 8
          const px = v.x + Math.sin(a) * r,
            pz = v.z + Math.cos(a) * r
          if (!free(px, pz)) continue
          found = true
          const step = Math.min(r, dt * 1.7) / r
          v.x += (px - v.x) * step
          v.z += (pz - v.z) * step
        }
      this.vx *= 0.9
      this.vz *= 0.9
    } else {
      if (free(x, v.z)) v.x = x
      else this.vx = 0
      if (free(v.x, z)) v.z = z
      else this.vz = 0
    }
    v.speed = Math.hypot(this.vx, this.vz)
    // Buoyancy pulls a diver back up, water drags on every movement.
    const wave = sway * (0.034 * Math.sin(this.s.seconds * 2) + 0.045 * Math.sin(2 * Math.PI * this.stroke - 0.6) * Number(!!len))
    this.drop += ((floating + wave - v.y) * 11 - this.drop * 3.9) * dt
    v.y += this.drop * dt
    this.numb()
  }
  private numb() {
    if (this.chill < 1) return
    this.chill = 0.96
    const { x, z } = { x: dockX, z: -11.2 }
    this.saved = { x, z, yaw: Math.atan2(x + 2.2, z + 4), pitch: -0.02 }
    this.withdraw(true)
    this.timer = 0.6
    this.cue('numb', 1)
  }
  // Thick socks from Koskela.
  woollen = false
  // A warm meal holds off the cold for five minutes.
  fed = 0
  private comfort = 0
  eat(comfort: number) {
    this.comfort = this.fed ? Math.max(this.comfort, comfort) : comfort
    this.fed = 300
  }
  private thaw(dt: number) {
    if (!this.chill) return
    const { x, z } = this.view,
      { fuel, heat } = this.s
    const warm =
      (inHome(x, z, 'sauna') && heat > 35) ||
      (inHome(x, z, 'cabin') && fuel.hearth > 0) ||
      !!houseAt(x, z) ||
      // Kaarna's small stove never goes out.
      (Math.abs(x - forestCabin.x) < forestCabin.w / 2 && Math.abs(z - forestCabin.z) < forestCabin.d / 2) ||
      (Math.hypot(x - pitX, z - pitZ) < 3.6 && fuel.pit > 0)
    this.chill = Math.max(0, this.chill - (this.woollen || this.view.mode === 'sleigh' ? 2 * dt : dt) / (warm ? 14 : inHome(x, z, 'cabin') ? 45 : 110))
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
      lean: this.lean,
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
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        Math.hypot(this.stick.x, this.stick.y) > 0.84
          ? clamp((view.speed / strideSpeed[this.travel] - cruising) / (runSpeed - cruising), 0, 1)
          : 0
    }
    if (v.mode === 'dip') {
      const step = this.stroke - this.lastStroke
      view.stroke = (this.stroke - (step < -0.5 ? step + 1 : step) * (1 - alpha) + 1) % 1
    }
    if (v.mode === 'float') {
      const [x, z, yaw] = this.oldBoat
      view.boat = [blend(x, v.boat[0]), blend(z, v.boat[1]), blend(yaw, v.boat[2])]
      view.x = view.boat[0] + 0.863 * Math.sin(view.boat[2])
      view.z = view.boat[1] + 0.863 * Math.cos(view.boat[2])
      view.yaw += view.boat[2] - v.boat[2]
    }
    view.sleigh = this.sleigh.at(alpha)
    view.treat = this.sleigh.treat
    if (v.mode === 'sleigh') {
      const seat = this.sleigh.eye(view.sleigh)
      view.yaw += seat.yaw - this.sleigh.eye().yaw
      Object.assign(view, { x: seat.x, y: seat.y, z: seat.z, speed: this.sleigh.speed })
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
      const { hold = 0, span = 0.57 } = tr
      const t = smooth(hold, hold + span, tr.time + (alpha - 1) / 60)
      // Returning from open water is a cut at black. Interpolating tens
      // of metres in half a second would race the camera across the lake.
      if (tr.far) {
        const fade = smooth(0, 0.38, t) * (1 - smooth(0.62, 1, t))
        return { ...(t < 0.5 ? tr.from : view), fade }
      }
      const diff = tr.from.yaw - view.yaw
      view.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - t)
      // On the ladder the body first lines up between the two rails, and the
      // height changes only while it hangs outside the pier.
      const u = clamp((tr.time + (alpha - 1) / 60 - hold) / span, 0, 1)
      const parts = { x: t, y: t, z: t, pitch: t }
      if (tr.rungs === 'down') Object.assign(parts, { z: smooth(0, 0.34, u), x: smooth(0.14, 0.66, u), y: smooth(0.36, 1, u) })
      else if (tr.rungs === 'up') Object.assign(parts, { y: smooth(0, 0.62, u), x: smooth(0.4, 0.9, u), z: smooth(0.66, 1, u) })
      for (const key of ['x', 'y', 'z', 'pitch'] as const) view[key] += (tr.from[key] - view[key]) * (1 - parts[key])
      if (tr.rungs) {
        // Eyes on the rails for as long as the hands need them.
        const down = tr.rungs === 'down'
        const look = down ? smooth(0, 0.24, u) * (1 - smooth(0.78, 1, u)) : smooth(0, 0.16, u) * (1 - smooth(0.62, 0.94, u))
        const [gx, gy] = rungGrip(1, view.y)
        const pitch = clamp(Math.atan2(gy - view.y, Math.max(0.3, view.x - gx)) * 0.82, -0.86, 0.2)
        const turn = Math.PI / 2 - view.yaw
        view.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * look
        view.pitch += (pitch - view.pitch) * look
        view.climb = down ? smooth(0.1, 0.26, u) * (1 - smooth(0.84, 1, u)) : smooth(0, 0.14, u) * (1 - smooth(0.6, 0.8, u))
      }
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
  private sees(x: number, z: number, height: number, range: number) {
    const v = this.renderView(1)
    const dx = x - v.x,
      dz = z - v.z,
      dy = floor(x, z) + height - v.y
    const d = Math.hypot(dx, dy, dz)
    const aim = -(Math.sin(v.yaw) * dx + Math.cos(v.yaw) * dz) * Math.cos(v.pitch) + dy * Math.sin(v.pitch)
    return (
      d < range &&
      aim > d * Math.cos((v.fov * Math.PI) / 550) &&
      this.world.visible(v.x, v.z, x, z, this.s, 'animal')
    )
  }
  private sighting = { fox: 0, hare: 0 }
  // A small animal in the middle of the view. True once it has been watched.
  spot(kind: 'fox' | 'hare', x: number, z: number, dt: number) {
    const seen = this.view.mode === 'walk' && this.sees(x, z, 0.24, kind === 'fox' ? 17 : 12)
    this.sighting[kind] = seen ? this.sighting[kind] + dt : 0
    return this.sighting[kind] > 0.8
  }
  observe(animals: readonly { x: number; z: number }[], dt: number) {
    if (this.s.memories.includes('reindeer') || this.view.mode !== 'walk') return false
    const found = animals.some((a) => this.sees(a.x, a.z, 0.91, 7.8))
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
    if (this.rising) return
    const id = this.world.focus(this.s, x, y, z, yaw, pitch)
    // Beside the eastern jetty there is mostly open water.
    return id === 'boat' && x > 30 && !this.boatHere ? undefined : id
  }
  extraFocus() {
    const { x, y, z, yaw, pitch, mode } = this.view
    if (mode !== 'walk' || this.timer > 0 || this.photo || this.rising) return
    const id = this.world.aim(this.s, x, y, z, yaw, pitch)
    if (id && !Object.hasOwn(targets, id)) return id
  }
  label() {
    if (this.timer > 0) return ''
    const mode = this.view.mode
    if (mode === 'float')
      return this.canLand()
        ? this.east
          ? 'Am Oststeg anlegen'
          : 'An der Insel anlegen'
        : // Out on the lake the view stays clear while somebody rows.
          this.offshore && this.drifting < 2.5 && !this.turningBack
          ? ''
          : 'Zurück zum Hüttensteg'
    if (mode === 'dip') return this.landfall() ? 'Aus dem See steigen' : ''
    if (mode === 'sleigh') return this.sleigh.speed > 0.3 ? '' : 'Aussteigen'
    if (mode === 'ride')
      return Math.abs(this.sled.pose.speed) > 0.25 ? '' : 'Absteigen'
    if (mode !== 'walk') return this.fishing.active ? '' : 'Aufstehen'
    const id = this.focus()
    if (id === 'boat' && !this.boatHere)
      return 'Das Boot liegt ' + this.berth
    return id ? prompt(this.s, id) : ''
  }
  // The boat waits where it was left. Only offer it at that jetty.
  get boatHere() {
    const [bx, bz] = this.view.boat
    const [x, z] =
      this.view.z < -40 ? [docked.x, docked.z] : this.view.x > 30 ? [eastBerth.x, eastBerth.z] : mooring()
    return Math.hypot(bx - x, bz - z) < 3
  }
  private get berth() {
    if (this.view.boat[1] < -40) return 'noch an der Insel'
    return this.view.boat[0] > 30 ? 'noch am Oststeg' : 'am Hüttensteg'
  }
  private get east() {
    return atEast(this.view.boat[0], this.view.boat[1])
  }
  get tiedAt(): Berth {
    return this.view.boat[1] < -40 ? 'isle' : this.east ? 'east' : 'home'
  }
  // Tie the boat up where a saved evening left it. Whoever turns back on
  // the water still lands at the jetty near the cabin.
  moor(berth: Berth) {
    this.view.boat =
      berth === 'isle' ? [docked.x, docked.z, Math.PI] : berth === 'east' ? [eastBerth.x, eastBerth.z, 0] : mooring()
    this.oldBoat = this.view.boat
    this.home = berth === 'home' ? undefined : { x: seats.pier[0], z: seats.pier[2] + 1.1, yaw: 0, pitch: 0 }
  }
  private get offshore() {
    const [x, z] = mooring()
    return Math.hypot(this.view.boat[0] - x, this.view.boat[1] - z) > 5
  }
  // Open the eyes on the pillow, look at the room for a moment, then rise.
  wake([x, y, z]: Point, yaw: number, facing: number) {
    const v = this.view
    v.yaw = facing
    v.pitch = -0.04
    this.stop()
    this.transfer = { from: { ...this.renderView(1), x, y, z, yaw, pitch: 0.1 }, time: -1.3, hold: 1.5, span: 1.7 }
  }
  get rising() {
    return !!this.transfer?.hold
  }
  // A neighbour rows the boat back while everybody sleeps.
  returnBoat() {
    if (this.view.z <= -40) return false
    const away = !this.boatHere
    this.view.boat = mooring()
    return away
  }
  private canLand() {
    return !this.departing && (this.east || inReach(this.view.boat[0], this.view.boat[1]))
  }
  mount() {
    const v = this.view
    if (this.extraFocus() !== 'snowmobile' || this.fishing.active || this.transfer || this.aloft) return
    const m = this.sled.pose
    for (let i = 1; i < 12; i++) {
      const t = i / 12
      if (this.world.walled(v.x + (m.x - v.x) * t, v.z + (m.z - v.z) * t))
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
  // Climb under the blanket. Tähti waits for a word before she sets off.
  board() {
    const v = this.view
    if (v.mode !== 'walk' || this.transfer || this.aloft || this.timer > 0) return
    this.saved = this.anchor()
    this.transfer = { from: this.renderView(1), time: 0 }
    this.action = undefined
    this.stop()
    this.s.lamp = false
    this.s.held = null
    this.sleigh.board()
    v.mode = 'sleigh'
    Object.assign(v, this.sleigh.eye(), { pitch: -0.12, speed: 0 })
    this.timer = 0.6
    return 'Unter dem Fell ist es warm. W   ·   „Hopp, Tähti!“'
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
    if (v.mode === 'sleigh') {
      if (this.sleigh.speed > 0.3) return 'S   ·   Bitte Tähti zuerst anzuhalten.'
      const where = this.sleigh.exit(v.yaw, (x, z) => this.world.blocked(x, z, this.s))
      if (!where) return 'Hier ist kein Platz zum Aussteigen.'
      this.saved = where
    }
    if (v.mode === 'float' && !this.canLand() && !this.offshore) this.turningBack = 0
    else if (v.mode === 'float' && !this.canLand() && !this.turningBack) {
      this.turningBack = 4
      return 'Noch einmal E bringt dich zurück zum Hüttensteg.'
    }
    if (v.mode === 'dip') {
      const where = this.landfall()
      if (!where) return 'Schwimm zur Leiter oder ans Ufer.'
      this.saved = where
    }
    return this.withdraw(false, from)
  }
  private withdraw(cut: boolean, from = this.renderView(1)): undefined {
    const v = this.view
    this.fishing.reset()
    this.aim = this.lower = 0
    if (v.mode === 'float') {
      if (this.canLand()) {
        const east = this.east
        // Between two far jetties the way home stays the one it was.
        this.home ??= this.saved
        this.saved = east
          ? { x: cove.x, z: eastBerth.z + 0.3, yaw: Math.PI, pitch: 0.02 }
          : { x: landing.x, z: landing.z - 1.1, yaw: 0, pitch: 0.02 }
        v.boat = east ? [eastBerth.x, eastBerth.z, 0] : [docked.x, docked.z, Math.PI]
      } else {
        this.saved = this.home ?? this.saved
        this.home = undefined
        v.boat = mooring()
      }
      this.departing = false
    }
    const far =
      cut || (v.mode === 'float' && Math.hypot(from.x - this.saved.x, from.z - this.saved.z) > 4)
    this.transfer = { from, time: 0, far }
    // Getting up or climbing out never turns the head.
    const { mode } = v,
      { yaw, pitch } = from
    Object.assign(v, this.saved)
    if (!cut && mode !== 'float' && mode !== 'ride' && mode !== 'walk') {
      v.yaw = yaw
      v.pitch = clamp(pitch, -0.35, 0.2)
    }
    v.y = floor(v.x, v.z) + eye
    v.mode = 'walk'
    this.turningBack = 0
    this.aloft = this.wading = false
    this.rowing = 0
    this.stop()
  }
  interact(shortcut?: 'sip' | 'lamp' | 'ladle') {
    const v = this.view
    if (this.photo || this.timer > 0 || this.aloft) return
    if (v.mode === 'ride' && shortcut) return 'Steige zuerst vom Schneemobil ab.'
    if (v.mode === 'sleigh' && shortcut) return 'Steige zuerst aus dem Schlitten.'
    if (!shortcut && v.mode === 'walk' && this.extraFocus() === 'snowmobile') return this.mount()
    if (!shortcut && (v.mode === 'pier' || v.mode === 'jetty')) {
      const { phase } = this.fishing
      if (phase === 'catch') return void this.fishing.press(v.mode, this.s.fish < 3)
      if (phase === 'fight' || phase === 'reel') return 'Erst den Fisch einholen.'
    }
    if (!shortcut && v.mode !== 'walk') {
      this.action = undefined
      const vehicle = v.mode === 'ride',
        wet = v.mode === 'dip'
      const climbing = wet && Math.hypot(v.x - ladderFoot.x, v.z - ladderFoot.z) < 2.9
      // Only whoever is at the foot climbs straight up.
      const rung = wet && Math.hypot(v.x - ladderFoot.x, v.z - ladderFoot.z) < 0.9
      const reason = this.leave()
      if (reason) return reason
      if (climbing && rung && this.transfer && !this.transfer.far) Object.assign(this.transfer, { rungs: 'up', span: climbTime })
      if (wet) this.effect('ladder')
      this.timer = this.transfer?.rungs ? climbTime : vehicle || this.transfer?.far ? 0.6 : 0.22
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
        Math.abs(v.x - h.x - h.door + 0.636) < 0.27 &&
        Math.abs(v.z - h.z - h.d / 2 - 0.69) < 0.78
      )
        return 'Lass etwas Platz für die Tür.'
      if (this.s.door[id] && Math.abs(v.z - h.z - h.d / 2) < 0.34 && Math.abs(v.x - h.x - h.door) < 0.87)
        return 'Tritt einen Schritt aus dem Türrahmen.'
    }
    if (id === 'boat' && !this.boatHere)
      return v.z < -40
        ? 'Das Boot liegt ' + this.berth + '. Spring vom Anleger und schwimm hinüber.'
        : 'Das Boot liegt ' + this.berth + '. Über Nacht bringt es ein Nachbar zurück.'
    const intent = plan(this.s, id)
    if (typeof intent === 'string') return intent
    this.action = intent
    this.timer = duration(intent)
    if (contact(intent) > 0) {
      const cancel = this.effect(intent.id, intent.variant)
      // Seated players move their hands from the seat, not from where they stood.
      const { x, z, yaw, pitch } = v
      this.pending = { origin: { x, z, yaw, pitch }, cancel: typeof cancel === 'function' ? cancel : undefined }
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
        const east = this.east
        this.departing = v.z < -40 || east
        // At the home jetty the next landing decides what home is.
        if (!this.departing) this.home = undefined
        v.yaw = v.boat[2]
        v.pitch = -0.177
        return this.departing
          ? (east ? 'Nach Westen zur Hütte' : 'Nach Süden zur Hütte') + ' · E direkt zurück'
          : 'W S rudern · A D steuern · Geradeaus zur Insel'
      }
      if (v.mode === 'dip') {
        v.yaw = -0.26
        v.pitch = 0.12
        Object.assign(this.transfer, { rungs: 'down', span: climbTime })
        this.wading = true
        this.stroke = 0
        return 'Ein klarer, kalter Augenblick · W A S D schwimmen'
      }
      if (v.mode !== 'walk' && v.mode !== 'sleigh') [v.yaw, v.pitch] = seatAngles[v.mode]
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
  // Hot coffee works from the inside.
  // Birch twigs drive the cold out and leave the skin glowing for a while.
  private glow() {
    this.chill = 0
    if (this.fed > 150) return
    this.fed = 150
    this.comfort = Math.max(this.comfort, 0.25)
  }
  savour(message?: string) {
    if (this.s.stale) return message
    if (this.chill > 0.12) message = 'Die Wärme kommt zurück'
    this.chill = Math.max(0, this.chill - 0.25)
    return message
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
        if (a.id === 'sip') this.notice = this.savour(this.notice)
        if (a.id === 'vihta') this.glow()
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
      const { time, hold = 0, span = 0.57 } = this.transfer
      if (time > hold + span + 0.03) this.transfer = undefined
    }
    this.advanceGesture(dt)
    const v = this.view,
      k = (code: string) => Number(this.keys.has(code))
    this.turn = (k('ArrowRight') - k('ArrowLeft')) * dt * 1.55
    this.tilt = (k('ArrowDown') - k('ArrowUp')) * dt * 1.24
    // Give the player time to compose a photograph before releasing the fish.
    this.fishing.reeling = !!k('KeyR')
    if (!this.photo) this.fishing.update(dt)
    this.fed = Math.max(0, this.fed - dt)
    if (v.mode !== 'dip') this.thaw(dt)
    if (v.mode !== 'float') this.drifting = 9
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
    const push = Math.hypot(this.stick.x, this.stick.y)
    // On the snowmobile the stick only steers. Its throttle is a button.
    // The legs wait until the sleeper is out of bed.
    const up = Number(!this.rising)
    let h = up * clamp(k('KeyD') - k('KeyA') + this.stick.x, -1, 1),
      f = up * clamp(k('KeyW') - k('KeyS') + (v.mode === 'ride' ? 0 : this.stick.y), -1, 1)
    const facing = this.sleigh.eye().yaw
    if (!this.photo) {
      const { x: px, z: pz } = v
      const seated = v.mode === 'sleigh'
      const wish = seated ? (this.transfer ? 0 : Math.sign(f - k('Space'))) : undefined
      const done = this.sleigh.update(dt, wish, (x, z) => (!seated && Math.hypot(px - x, pz - z) < 1.1) || Math.hypot(this.sled.pose.x - x, this.sled.pose.z - z) < 2)
      if (done) this.arrived = true
    } else this.sleigh.snapshot()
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
    if (v.mode === 'sleigh') {
      const { x, z, yaw, y } = this.sleigh.eye()
      const turn = Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing))
      Object.assign(v, { x, y, z, yaw: v.yaw + turn, speed: this.sleigh.speed })
      return
    }
    if (v.mode === 'float') {
      let [x, z, yaw] = v.boat
      yaw -= h * dt * 1.23
      v.yaw -= h * dt * 1.23
      this.turningBack = Math.max(0, this.turningBack - dt)
      this.drifting = f ? 0 : this.drifting + dt
      // Long straight pulls bring the boat up to speed for the open lake.
      const steady = f > 0.7 && Math.abs(h) < 0.35 && this.rowing > 2
      this.glide = Math.max(0, Math.min(1, this.glide + dt * (steady ? 0.2 : -0.9)))
      this.rowing = approach(this.rowing, f * 2.76 * (1 + 0.6 * this.glide), 2.7, dt)
      const nx = x - Math.sin(yaw) * dt * this.rowing,
        nz = z - Math.cos(yaw) * dt * this.rowing
      if (!inReach(x, z) && !atEast(x, z)) this.departing = false
      if (navigable(nx, nz)) {
        x = nx
        z = nz
      } else this.rowing = 0
      v.boat = [x, z, yaw]
      v.speed = Math.min(1, Math.abs(this.rowing) / 2.76)
      v.x = x
      v.z = z
      v.y = 1.12 + sway * 0.028 * Math.sin(this.s.seconds * 1.91)
      return
    }
    if (v.mode === 'dip') {
      if (!this.photo) this.swim(dt, f, h, !!(k('ShiftLeft') || k('ShiftRight')) || push > 0.9, sway)
      return
    }
    if (v.mode !== 'walk') {
      const [x, y, z] = seats[v.mode]
      // Lean over to the stove to pour from the bench.
      const lean = this.action?.id === 'ladle' && this.timer > 0.4 ? 0.5 : 0
      const ease = this.action?.id === 'ladle' ? 5 : 9
      v.x = approach(v.x, x - lean, ease, dt)
      v.z = approach(v.z, z - lean * 0.24, ease, dt)
      v.y = approach(v.y, y - lean * 0.2, ease, dt)
      return
    }
    const kicking = this.travel === 'kick'
    // A and D turn the bar of the kick sled. It needs some way on to answer.
    this.lean = approach(this.lean, kicking && !this.aloft ? h : 0, 6, dt)
    if (kicking && Math.abs(this.lean) > 0.004) {
      const way = -(Math.sin(v.yaw) * this.vx + Math.cos(v.yaw) * this.vz)
      const swing = this.lean * dt * (way < -0.1 ? -0.7 : 0.35 + 1.05 * smooth(0.2, 2.2, way) - 0.35 * smooth(4, 8, way))
      v.yaw -= swing
      this.turn += swing
    }
    if (kicking) h = 0
    if (this.mounting > 0) {
      this.mounting = kicking ? Math.max(0, this.mounting - dt) : 0
      if (v.pitch > -0.17) {
        const down = (v.pitch + 0.17) * (1 - Math.exp(-dt * 5))
        v.pitch -= down
        this.tilt += down
      }
    }
    const len = Math.hypot(f, h)
    const { walk: ease, run: rush } = gait(push || 1)
    const fast = k('ShiftLeft') || k('ShiftRight') || (push ? rush : 0)
    // Stiff legs. Warm up at a fire to run freely again.
    const stiff = 1 - 0.28 * this.chill
    const travel = this.travel
    // The kick sled needs a ploughed road. On trodden snow it still runs, in
    // the deep the runners sink in.
    const skiing = travel === 'ski' || kicking
    const deep = travel === 'ski' ? 0 : deepSnow(v.x, v.z)
    const rough = kicking ? clamp(roadDistance(v.x, v.z) / 1.6, 0, 1) : 0
    const speedScale = strideSpeed[travel] + (travel === 'shoe' ? 0.08 : -0.26) * deep - rough * (0.75 + 0.75 * deep)
    const stroll = walkSpeed * this.pace * (push ? ease : 1)
    const drive = (this.load * speedScale * (stroll + (runSpeed * stiff - stroll) * fast)) / (len || 1)
    const grade = skiing && f > 0 ? this.incline : 0
    const forward = f * drive * (f < 0 ? (skiing ? 0.34 : 0.76) : 1 - 0.41 * grade),
      side = h * drive * (kicking ? 0.1 : skiing ? 0.37 : 0.87)
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw)
    let targetX = side * c - forward * s,
      targetZ = -forward * c - side * s
    const planting = this.pending && this.action?.id !== 'sip'
    // Once moving ahead, skis run down the slope they point at without a
    // push. Sliding back after braking does not count as a start.
    let running = 0
    const ahead = -(s * this.vx + c * this.vz)
    if (skiing && (!len || (f > 0 && h === 0)) && !planting && !this.photo && !this.aloft && ahead > 0.3) {
      const fall =
        (floor(v.x + s * 0.6, v.z + c * 0.6) - floor(v.x - s * 0.6, v.z - c * 0.6)) / 1.2
      running = clamp((fall - 0.07) * 21, 0, 8.5)
      if (running > forward) {
        targetX = -running * s
        targetZ = -running * c
      } else if (len) running = 0
    }
    // Analytic critically damped velocity response. Carry acceleration
    // through turns and pace changes instead of kicking on the first frame.
    const reverse = this.vx * targetX + this.vz * targetZ < 0
    // Poles build momentum over several frames. After the last push a
    // damped glide continues, with active counter-steering for braking.
    const glide = planting ? 37 : running ? 1.5 : (kicking ? 0.8 + 2.4 * rough + 4 * deep : 2.5) + 2.3 * Math.max(0, this.incline)
    // Nothing to push against in the air. A jump keeps most of its course.
    const frequency = this.aloft ? 2.4 : skiing ? (!len || running ? glide : reverse ? 15 : 4.8) : !len ? 55.5 : reverse ? 30 : fast ? 22 : 24
    const easing = Math.exp(-frequency * dt)
    const dx = this.vx - targetX,
      dz = this.vz - targetZ
    const jx = this.ax + frequency * dx,
      jz = this.az + frequency * dz
    this.vx = targetX + (dx + jx * dt) * easing
    this.vz = targetZ + (dz + jz * dt) * easing
    this.ax = (this.ax - jx * frequency * dt) * easing
    this.az = (this.az - jz * frequency * dt) * easing
    if (kicking && !this.aloft) {
      // Steel edges hold the line: turning the bar turns the whole course.
      const ahead = -(s * this.vx + c * this.vz),
        slip = c * this.vx - s * this.vz
      const hold = Math.exp(-7 * dt)
      const kept = Math.sign(ahead || 1) * Math.hypot(ahead, slip * Math.sqrt(1 - hold * hold) * 0.85)
      this.vx = -kept * s + slip * hold * c
      this.vz = -kept * c - slip * hold * s
    }
    if (!len && Math.hypot(this.vx, this.vz) < (kicking ? 0.06 : 0.009)) this.vx = this.vz = this.ax = this.az = 0

    const { x, z } = v
    // Brake the component pointing into the obstacle over the last few
    // centimetres. Leave the tangential component free for sliding.
    const horizon = 0.078
    const over = this.aloft || this.world.onLog(x, z)
    const blocked = (px: number, pz: number) =>
      this.world.blocked(px, pz, this.s, false, over) && !(this.aloft && overWater(px, pz))
    if (Math.abs(this.vx) > 0.18 && blocked(x + this.vx * horizon, z)) this.vx *= 0.72
    if (Math.abs(this.vz) > 0.18 && blocked(x, z + this.vz * horizon)) this.vz *= 0.72
    const nx = x + this.vx * dt,
      nz = z + this.vz * dt
    const hitX = blocked(nx, z)
    const hitZ = blocked(hitX ? x : nx, nz)
    // Don't drift along a wall when pressing almost squarely into it.
    // Tangential movement and explicit strafing still slide along the wall.
    const pressingDoor =
      hitZ &&
      Object.entries(homes).some(
        ([id, house]) =>
          !this.s.door[id as keyof typeof homes] &&
          Math.abs(x - house.x - house.door) < 0.81 &&
          Math.abs(z - house.z - house.d / 2) < 0.43,
      )
    const stopAtWall = Math.abs(h) < 0.2 && pressingDoor && Math.abs(targetX) < Math.abs(targetZ) * 0.2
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
    const stride = kicking ? 2 + 1.3 * walk + 1.9 * run : skiing ? 1.7 + 1.31 * walk + 1.55 * run : 0.77 + 0.34 * walk + 0.45 * run
    const stepLength =
      stride *
      (1 -
        (skiing ? 0.115 : 0.153) * transverse * transverse -
        (skiing ? 0 : 0.109 * reverseShare * reverseShare))
    // Nobody kicks while coasting.
    const advance = kicking && !len ? 0 : dist / stepLength
    this.phase += advance
    if (this.aloft) this.phase = Math.min(this.phase, 0.99)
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
      this.lift = this.vertical.track(compression * (0.0138 + 0.005 * run) * load * (kicking ? 1.1 : skiing ? 0.36 : 1), dt)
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
    if (this.aloft) {
      const ground = support(v.x, v.z) + eye
      const water = overWater(v.x, v.z)
      v.y += this.drop * dt - 0.5 * gravity * dt * dt
      this.drop -= gravity * dt
      this.rise = this.drop
      this.incline = 0
      if (water && v.y < 0.7) return this.plunge()
      if (!water && this.drop < 0 && v.y <= ground) {
        v.y = ground
        this.touchdown(-this.drop)
      }
      return
    }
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
