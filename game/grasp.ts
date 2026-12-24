import { lumiFull } from './lumi.ts'
import type { Player } from './player.ts'
import type { Stay } from './life.ts'
import type { Placement } from './physics.ts'
import type { Slot } from './evening.ts'
import { type Point, clamp } from './grounds.ts'

export type Fixture = 'drawer' | 'cupboard' | 'door' | 'gloves' | 'stir' | 'lumi'
const fixtureTime: Record<Fixture, number> = {
  drawer: 0.77,
  cupboard: 0.88,
  door: 1.035,
  gloves: 1.52,
  stir: 2.1,
  lumi: 2.3,
}
type Device = 'keyboard' | 'mouse'
type Interaction = 'move' | 'stow' | 'set' | 'fixture' | 'withdraw'
export type Grip = {
  kind: Interaction
  slot?: Slot
  fixture?: Fixture
  source?: string
  device?: Device
  elapsed: number
  pressed: boolean
  touched: boolean
  target?: Point
  transition?: { pos: Point; at: number }
  released?: Placement
  reach: number
  yaw: number
  progress: number
  // Blend between the optical scale of an equipped prop and its world scale.
  near: number
}
export type TouchSound = (id: string, item?: Slot | boolean) => void
// Aim through the upper chimney. Aiming through the flame held the bail
// above eye level and hid the glove whenever the lamp came close.
const thickness = { lamp: 0.446, coffee: 0.058, wood: 0.055, water: 0.187 }
function curve(v: number) {
  const t = clamp(v, 0, 1)
  return t * t * t * (10 + t * (-15 + t * 6))
}

// Contact is advanced at simulation time. Pausing, lowering render resolution
// or having a missed frame cannot cause a second transfer of the same item.
export class Grasp {
  active?: Grip
  private previous?: Grip
  private progress = 0
  private near = 0
  sample(alpha: number) {
    const a = this.active
    if (!a || a !== this.previous || alpha >= 1) return a
    const progress = this.progress + (a.progress - this.progress) * alpha
    return {
      ...a,
      progress: a.fixture && a.touched ? Math.max(0.4, progress) : progress,
      near: this.near + (a.near - this.near) * alpha,
    }
  }
  private notify: (s?: string) => void
  private save: () => void
  private sound: TouchSound
  constructor(notify: (s?: string) => void, save: () => void, sound: TouchSound) {
    this.notify = notify
    this.save = save
    this.sound = sound
  }
  private action(kind: Interaction): Grip {
    return (this.active = {
      kind,
      pressed: true,
      touched: false,
      elapsed: 0,
      progress: 0,
      near: 0,
      reach: 1.02,
      yaw: 0,
    })
  }
  fixture(id: Fixture) {
    if (this.active) return
    this.action('fixture').fixture = id
  }
  take(id: string, p: Player) {
    if (this.active) return
    const slot = id.split('-')[0] as Slot
    if (slot === 'wood' && p.s.wood >= 4) {
      this.notify('Kein Platz für weiteres Holz')
      return
    }
    const a = this.action('stow')
    a.slot = slot
    a.source = id
  }
  private aim(p: Player, a: Grip): Point {
    const { x, y, z, yaw, pitch } = p.view
    const dist = a.reach,
      flat = dist * Math.cos(pitch)
    return [
      x - Math.sin(yaw) * flat,
      y + Math.sin(pitch) * dist - thickness[a.slot!],
      z - Math.cos(yaw) * flat,
    ]
  }
  begin(stay: Stay, p: Player, device: Device) {
    if (this.active) return
    const id = p.extraFocus()
    const ground = id?.endsWith('-placed') && (device === 'mouse' || !p.equipped) ? id : undefined
    const slot = ground ? (ground.split('-')[0] as Slot) : p.equipped
    if (!slot) {
      this.notify('Nimm etwas in die Hand oder schau auf einen abgestellten Gegenstand.')
      return
    }
    const a = this.action(ground || device === 'mouse' ? 'move' : 'set')
    a.slot = slot
    a.source = ground
    a.device = device
    if (ground) {
      const m = stay.placed[slot]!
      a.reach = clamp(
        Math.hypot(m.pos[0] - p.view.x, m.pos[1] - p.view.y, m.pos[2] - p.view.z) - 0.18,
        0.58,
        1.58,
      )
      a.yaw = m.yaw - p.view.yaw
    } else {
      const dest = stay.destination(p, slot)
      if (typeof dest !== 'string') a.target = dest
      a.reach = 0.69
      const origin = this.aim(p, a)
      a.reach = 1.03
      const err = stay.startHold(p, undefined, origin)
      if (err) {
        this.active = undefined
        this.notify(err)
        return
      }
      a.near = 1
      a.touched = true
      a.progress = 0.53
    }
    stay.shovel = false
  }
  wheel(delta: number, rotate: boolean) {
    const a = this.active
    if (!a?.device || a.kind === 'withdraw') return
    a.kind = 'move'
    if (rotate) a.yaw -= (Math.sign(delta) * Math.PI) / 12
    else a.reach = clamp(a.reach + clamp(delta * 0.001, -0.17, 0.17), 0.49, 1.8)
  }
  up(device: Device) {
    if (this.active?.device === device) this.active.pressed = false
  }
  cancel(stay: Stay, p: Player) {
    if (!this.active) return
    if (this.active.kind === 'withdraw' || (this.active.fixture && this.active.touched)) return
    if (stay.holding) stay.cancelHold(p)
    this.active = undefined
    this.notify('Handgriff abgebrochen')
  }
  // A short impulse on the object in the hand. Heavy items are deliberately
  // harder to push. There is no impulse on a normal release.
  nudge(stay: Stay, p: Player, force = false) {
    const a = this.active
    if (!stay.holding || !a || a.kind !== 'move') return
    const strength = { lamp: 0.86, water: 1.85, wood: 1.2, coffee: 0.38 }[stay.holding] * (force ? 2.6 : 1)
    const { yaw } = p.view
    this.drop(stay, p, a, [-strength * Math.sin(yaw), 0.09 * strength, -strength * Math.cos(yaw)])
  }
  private drop(stay: Stay, p: Player, a: Grip, impulse?: Point) {
    const m = stay.placed[a.slot!]!
    // Capture the wrist before the object's free flight. The fingers must
    // not follow gravity or the bounce of an object they no longer hold.
    const before = { ...m, pos: [...m.pos] as Point }
    stay.release(p, impulse, a.kind === 'set' ? 'set' : 'free')
    // The prop solver applies mass, limits and the actual release impulse.
    // Follow its velocity, rather than adding newton-seconds to metres/s.
    a.released = { ...before, velocity: [...m.velocity] }
    a.kind = 'withdraw'
    a.elapsed = 0
    a.progress = 0.745
    a.near = 0
    a.pressed = false
    this.save()
  }
  tick(stay: Stay, p: Player, dt: number) {
    const a = this.active
    if (!a) return
    this.previous = a
    this.progress = a.progress
    this.near = a.near
    const t = (a.elapsed += dt)
    if (a.fixture) {
      const id = a.fixture
      a.progress = Math.min(1, t / fixtureTime[id])
      if (a.progress >= 0.4 && !a.touched) {
        const handle = p.world.focusExtra?.(p.s).find((target) => target.id === (id === 'stir' ? 'cook' : id))
        if (handle) {
          const [x, y, z] = handle.pos
          if (Math.hypot(x - p.view.x, y - p.view.y, z - p.view.z) > (handle.range ?? 2.9) + 0.35) {
            this.active = undefined
            return
          }
        }
        a.touched = true
        if (id === 'gloves') {
          stay.glovesOff = !stay.glovesOff
          this.sound(id, stay.glovesOff)
        } else if (id === 'stir') {
          this.notify(stay.stir(p.s))
          this.sound(id)
        } else if (id === 'lumi') {
          const candle = stay.lumi >= lumiFull
          this.notify(stay.stackSnow())
          this.sound(id, candle)
        } else {
          stay[id] = !stay[id]
          if (id === 'drawer') stay.remember('drawer')
          this.sound(id, stay[id])
        }
        this.save()
      }
      if (a.progress >= 1) this.active = undefined
      return
    }
    const slot = a.slot!
    if (a.kind === 'withdraw') {
      a.progress = 0.745 + 0.255 * curve(t / 0.235)
      if (t >= 0.235) this.active = undefined
      return
    }
    if (a.source && !a.touched) {
      a.progress = Math.min(0.4, (0.4 * t) / 0.275)
      if (t < 0.275) return
      const err = stay.startHold(p, a.source)
      if (err) {
        this.active = undefined
        this.notify(err)
        return
      }
      this.sound(a.source)
      a.touched = true
    }
    if (!stay.holding) {
      this.active = undefined
      this.save()
      return
    }
    if (a.kind === 'stow') {
      const u = clamp((t - 0.275) / 0.394, 0, 1)
      a.progress = 0.4 + 0.17 * curve(u)
      a.near = curve((u - 0.12) / 0.88)
      a.reach = 0.67
      stay.drag(p, this.aim(p, a), p.view.yaw)
      if (u >= 1) {
        stay.release(p)
        this.notify(stay.pickup(a.source!, p))
        this.active = undefined
        this.save()
      }
      return
    }
    a.progress = a.source ? 0.4 + 0.16 * curve((t - 0.275) / 0.18) : 0.54
    a.near = a.source ? 0 : 1 - curve(t / 0.295)
    if (a.kind === 'set' && a.pressed && t > 0.213) {
      a.transition = { pos: [...stay.placed[slot]!.pos], at: t }
      a.kind = 'move'
    }
    if (a.kind === 'set') {
      if (!a.target) {
        if (!a.pressed) {
          const msg = stay.destination(p, slot)
          stay.cancelHold(p)
          this.active = undefined
          this.notify(typeof msg === 'string' ? msg : 'Suche eine freie Fläche.')
        }
        return
      }
      const [x, y, z] = a.target
      const lift = 1 - curve((t - 0.166) / 0.219)
      const clearance = slot === 'water' || slot === 'lamp' ? 0.078 : 0.135
      stay.drag(p, [x, y + 0.012 + lift * clearance, z], p.view.yaw)
      if (t > 0.535 && !a.pressed) this.drop(stay, p, a)
    } else {
      const aim = this.aim(p, a)
      if (a.transition) {
        const { pos, at } = a.transition,
          blend = curve((t - at) / 0.155)
        for (let i = 0; i < 3; i++) aim[i] = pos[i] + (aim[i] - pos[i]) * blend
        if (blend >= 1) a.transition = undefined
      }
      stay.drag(p, aim, p.view.yaw + a.yaw)
      if (!a.pressed && t > (a.source ? 0.37 : 0.295)) this.drop(stay, p, a)
    }
  }
}
