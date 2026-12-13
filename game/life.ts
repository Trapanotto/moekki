import { type Anchor, type Evening, type Slot, slots, tick } from './evening.ts'
import { type Player, type TravelMode } from './player.ts'
import { floor, eye, clamp, type Point, type FocusTarget } from './grounds.ts'
import { radius } from './region.ts'
import { until } from './almanac.ts'

type Placement = { pos: Point; yaw: number; quantity: number }
export const memories = {
  sleep: 'Morgendämmerung am See',
  drawer: 'Eine Fotografie aus der Schublade',
  dinner: 'Fischsuppe auf dem Holzofen',
  porridge: 'Warmer Haferbrei',
  shovel: 'Ein Weg durch den Schnee',
  ski: 'Auf Langlaufskiern durch den Wald',
  shoe: 'Mit Schneeschuhen unterwegs',
  refuge: 'Eine Nacht in Kaarna',
}
type Note = keyof typeof memories
const titles: Record<Slot, string> = {
  wood: 'Holzscheit',
  coffee: 'Kaffeetasse',
  water: 'Wassereimer',
  lamp: 'Laterne',
}
export const dishes = ['Kaurapuuro · Haferbrei', 'Kalakeitto · Fischsuppe']
const height = { wood: 0.05, water: 0.18, coffee: 0.066, lamp: 0.14 }
const valid = (v: unknown, limit: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit
export const points: FocusTarget[] = [
  { id: 'sleep', pos: [5.78, 1.246, -1.93], half: [1.08, 0.19, 0.51] },
  { id: 'cook', pos: [2.182, 1.616, -1.623], half: [0.159, 0.09, 0.15] },
]
export class Stay {
  drawer = false
  cupboard = false
  door = false
  gear: TravelMode = 'foot'
  anchor?: Anchor
  placed: Partial<Record<Slot, Placement>> = {}
  dish = -1
  simmer = 0
  notes: Note[] = []
  walk = 0
  shovel = false
  digging = 0
  black = 0
  wake = false
  readonly targets: FocusTarget[] = []
  remember(k: Note) {
    if (!this.notes.includes(k)) this.notes.push(k)
  }
  serialize() {
    const { drawer, cupboard, door, anchor, gear, placed, dish, simmer, notes } = this
    return { drawer, cupboard, door, anchor, gear, placed, dish, simmer, notes }
  }
  static restore(raw: unknown, s: Evening) {
    const a = new Stay()
    if (!raw || typeof raw !== 'object') return a
    const x = raw as Record<string, unknown>
    for (const k of ['drawer', 'cupboard', 'door'] as const) a[k] = x[k] === true
    if (x.gear === 'ski' || x.gear === 'shoe') a.gear = x.gear
    if (Array.isArray(x.notes))
      for (const v of x.notes) if (typeof v === 'string' && Object.hasOwn(memories, v)) a.remember(v as Note)
    if (x.dish === 0 || x.dish === 1) {
      a.dish = x.dish
      if (valid(x.simmer, 22)) a.simmer = Math.max(0, x.simmer)
    }
    const pos = x.anchor as Anchor
    if (pos && valid(pos.x, radius) && valid(pos.z, radius) && valid(pos.pitch, 1.48) && valid(pos.yaw, 1e7))
      a.anchor = pos
    for (const slot of slots) {
      const m = (x.placed as Stay['placed'])?.[slot]
      if (
        !m ||
        !Array.isArray(m.pos) ||
        m.pos.length !== 3 ||
        !m.pos.every((n) => valid(n, radius)) ||
        !valid(m.yaw, 1e7) ||
        !Number.isInteger(m.quantity) ||
        m.quantity < 1 ||
        m.quantity > (slot === 'wood' || slot === 'lamp' ? 1 : 3)
      )
        continue
      if (slot === 'lamp' ? s.lamp : slot !== 'wood' && s[slot]) continue
      a.placed[slot] = m
    }
    a.rebuild()
    return a
  }
  resume(p: Player) {
    p.travelMode = this.gear
    const a = this.anchor
    if (!a || p.world.blocked(a.x, a.z, p.s) || a.z < -40) return false
    Object.assign(p.view, { x: a.x, z: a.z, y: floor(a.x, a.z) + eye, yaw: a.yaw, pitch: a.pitch })
    p.stop()
    return true
  }
  rebuild() {
    this.targets.length = 0
    for (const k of slots) {
      const m = this.placed[k]
      if (!m) continue
      const [x, y, z] = m.pos
      const w = k === 'wood' || k === 'water' ? 0.19 : 0.083
      this.targets.push({
        id: k + '-placed',
        pos: [x, y + height[k], z],
        half: [w, height[k], w],
        range: 3.1,
      })
    }
  }
  label(id: string) {
    if (id.endsWith('-placed')) return titles[id.split('-')[0] as Slot] + ' aufnehmen'
    switch (id) {
      case 'sleep':
      case 'refuge':
        return 'Bis zum Morgen schlafen'
      case 'drawer':
        return this.drawer ? 'Schublade schließen' : 'Schublade öffnen'
      case 'cupboard':
        return this.cupboard ? 'Schrank schließen' : 'Schrank öffnen'
      case 'door':
        return this.door ? 'Kaarna schließen' : 'Kaarna betreten'
      case 'cook':
        return this.dish < 0
          ? 'Auf dem Holzofen kochen'
          : dishes[this.dish] +
              (this.simmer >= 22 ? ' · Essen' : ' · Noch ' + Math.ceil(22 - this.simmer) + ' s')
      default:
        return ''
    }
  }
  locate(item: Slot, p: Player) {
    const m = this.placed[item]
    if (!m || (item === 'wood' && p.s.wood > 0)) return ''
    const dx = m.pos[0] - p.view.x,
      dz = m.pos[2] - p.view.z
    const dist = Math.hypot(dx, dz)
    const dir = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][
      (8 + Math.round((Math.atan2(dx, -dz) * 4) / Math.PI)) % 8
    ]
    return (
      titles[item] +
      (dist < 2.45
        ? ' in deiner Nähe. Mit E aufnehmen.'
        : ' abgestellt · ' + Math.round(dist) + ' m Richtung ' + dir)
    )
  }
  pickup(id: string, p: Player) {
    const k = id.split('-')[0] as Slot
    const m = this.placed[k]
    if (!m) return
    const s = p.s
    if (k === 'wood' && s.wood >= 4) return 'Kein Platz für weiteres Holz'
    if (k === 'lamp') {
      s.lamp = true
      s.held = null
    } else {
      s[k] += m.quantity
      s.lamp = false
      s.held = k
    }
    delete this.placed[k]
    this.rebuild()
    return titles[k] + ' aufgenommen'
  }
  put(p: Player) {
    const k = p.equipped
    if (!k) return 'Nimm zuerst etwas in die Hand.'
    if (this.placed[k]) return 'Diesen Gegenstand hast du bereits abgestellt.'
    const { x, y, z, yaw, pitch } = p.view
    const dirX = -Math.sin(yaw),
      dirZ = -Math.cos(yaw)
    // Ray-plane intersection on the table, followed by a short iterative
    // intersection on the sloping snow and the planks outside.
    const d = (h: number) => (y - h) / Math.tan(Math.max(0.18, -pitch))
    let distance = d(1.417),
      a = x + dirX * distance,
      b = z + dirZ * distance
    const table = pitch < -0.14 && distance < 2.35 && Math.abs(a - 5.84) < 0.63 && Math.abs(b - 0.15) < 0.38
    if (table) {
      if (k === 'water' || k === 'wood') return 'Auf dem Tisch ist zu wenig Platz.'
      const places = [
        [5.77, -0.132],
        [6.04, 0.42],
        [5.85, 0.458],
        [5.253, 0.268],
      ]
      const free = places.filter(
        ([u, v]) => !Object.values(this.placed).some((q) => Math.hypot(u - q.pos[0], v - q.pos[2]) < 0.36),
      )
      free.sort(([i, j], [u, v]) => Math.hypot(i - a, j - b) - Math.hypot(u - a, v - b))
      if (!free.length) return 'Auf dem Tisch ist kein Platz.'
      ;[a, b] = free[0]
    } else {
      let h = floor(x, z)
      for (let i = 0; i < 3; i++) {
        distance = clamp(d(h), 0.57, 1.6)
        a = x + distance * dirX
        b = z + distance * dirZ
        h = floor(a, b)
      }
      for (let i = 1; i <= 8; i++)
        if (p.world.blocked(x + ((a - x) * i) / 8, z + ((b - z) * i) / 8, p.s))
          return 'Suche eine freie Stelle auf dem Boden.'
    }
    if (Object.values(this.placed).some((q) => Math.hypot(a - q.pos[0], b - q.pos[2]) < 0.36))
      return 'Hier liegt bereits etwas.'
    const s = p.s
    this.placed[k] = {
      pos: [a, table ? 1.417 : floor(a, b), b],
      yaw,
      quantity: k === 'lamp' || k === 'wood' ? 1 : s[k],
    }
    if (k === 'lamp') s.lamp = false
    else if (k === 'wood') s.wood--
    else s[k] = 0
    s.held = null
    this.rebuild()
    return titles[k] + ' abgestellt'
  }
  cook(s: Evening, recipe: number) {
    if (this.dish !== -1 || (recipe !== 0 && recipe !== 1)) return 'Der Topf ist belegt.'
    if (!s.fuel.hearth) return 'Zünde zuerst den Kamin an.'
    if (recipe === 1 && !s.fish) return 'Ein frischer Fisch fehlt.'
    if (recipe === 1) s.fish--
    this.dish = recipe
    this.simmer = 0
    return dishes[this.dish] + ' · Der Topf steht auf dem Feuer.'
  }
  eat(s: Evening) {
    if (this.simmer < 22) return s.fuel.hearth ? 'Lass es noch etwas köcheln.' : 'Lege Holz im Kamin nach.'
    this.remember(this.dish === 1 ? 'dinner' : 'porridge')
    this.dish = -1
    this.simmer = 0
    return 'Hyvää ruokahalua · Guten Appetit'
  }
  advance(s: Evening, dt: number) {
    if (this.dish >= 0) this.simmer = Math.min(22, this.simmer + Math.min(s.fuel.hearth, dt))
  }
  sleep(s: Evening, place: 'sleep' | 'refuge', to: number) {
    const elapsed = until(s.seconds, to)
    this.advance(s, elapsed)
    tick(s, elapsed)
    s.radio = 0
    s.lamp = false
    this.remember(place)
    return elapsed
  }
}
