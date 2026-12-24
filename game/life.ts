import { type Anchor, type Evening, type Slot, bank, cosy, nightFire, rackSize, slots, tick } from './evening.ts'
import { type Berth, type Player, type TravelMode } from './player.ts'
import { floor, eye, himmeliTarget, homes, type Point, type FocusTarget, type Grounds } from './grounds.ts'
import { callAt, visits } from './village.ts'
import { chat, houseAt, houseOf, inward, personAt, plans, swing, thingAt, visiting } from './interiors.ts'
import { isleSnow, offing, radius, signal, village, within } from './region.ts'
import { allKinds, freshRecords, restoreRecords } from './records.ts'
import { until, winter } from './almanac.ts'
import { Props, body, bounds, slotOf, type Contact } from './physics.ts'
import { type Errand, type Ledger, carry, freight, job, later, restoreLedger } from './errands.ts'
import { lumiFull, lumiLit } from './lumi.ts'
import { lights, places, vigil, vigilTarget } from './graveyard.ts'
import { Man, Snowman } from './snowman.ts'
import { Visit, elf, patience, shy, step as doorstep, tonttuTarget } from './tonttu.ts'
import { BootSnow } from './thaw.ts'
import { Snowballs } from './snowball.ts'
export const memories = {
  stir: 'Am Herd den Kochlöffel geschwungen',
  sleep: 'Morgendämmerung am See',
  drawer: 'Eine Fotografie aus der Schublade',
  dinner: 'Fischsuppe auf dem Holzofen',
  porridge: 'Warmer Haferbrei',
  shovel: 'Ein Weg durch den Schnee',
  ski: 'Auf Langlaufskiern durch den Wald',
  shoe: 'Mit Schneeschuhen unterwegs',
  kick: 'Auf dem Tretschlitten über die Dorfstraße',
  refuge: 'Eine Nacht in Kaarna',
  fell: 'Einen Baum gefällt',
  haul: 'Brennholz mit dem Schneemobil geholt',
  stocked: 'Ein voller Holzkorb am Kamin',
  warmnight: 'Warm durch die Polarnacht',
  leap: 'Mit Anlauf in den See gesprungen',
  flight: 'Mit dem Schneemobil über die Schanze',
  trail: 'Durch Moor und Wald gefahren',
  species: 'Barsch, Forelle und Maräne aus dem See',
  logbook: 'Ein Eintrag im Leuchtturmbuch',
  chapter: 'Ein Kapitel am Fenster',
  contrast: 'Vom See zurück in die Hitze',
  fox: 'Ein Fuchs auf dem Hof',
  hare: 'Ein Schneehase am Ufer',
  stars: 'Acht Sternbilder über dem See gefunden',
  tea: 'Tee am Ofen von Kaarna',
  glow: 'Dampfend aus der Sauna in den Schnee',
  lumi: 'Eine Lumilyhty im Hof angezündet',
  niemela: 'Weihnachtsgebäck bei Aino Niemelä',
  aho: 'Glögi bei Pekka Aho',
  rantala: 'Piroggen bei Helmi Rantala',
  neighbours: 'Alle drei Nachbarn besucht',
  koskela: 'Auf der geräumten Straße nach Koskela',
  cafe: 'Kaffee und Korvapuusti im Lumo',
  postcard: 'Eine Karte aus Koskela verschickt',
  bell: 'Die Glocke von Koskela geläutet',
  hymn: '‚Stille Nacht‘ auf der alten Orgel',
  santa: 'Joulupukki auf der Dorfstraße getroffen',
  letter: 'Onnis Brief an Joulupukki eingeworfen',
  parcel: 'Ein Paket für Heikki unter den Baum gestellt',
  bone: 'Mustis Weihnachtsknochen',
  socks: 'Doppelt gestrickte Fersen für Helmi',
  crate: 'Ein Paket vor der Tür des Leuchtturms',
  pair: 'Wollsocken von Kaisa',
  vigil: 'Eine Kerze auf dem Friedhof von Koskela',
  snowball: 'Eine Schneeballschlacht mit Niilo',
  gift: 'Joulupukkis Himmeli in der Hütte aufgehängt',
  storm: 'Revontulet, das Feuer der Füchse, über den ganzen Himmel',
  sleigh: 'Im Rentierschlitten um das Moor',
  carol: 'Den Sternsingern vor dem Café zugehört',
  tonttu: 'Der Saunatonttu hat seinen Brei gegessen',
  snowman: 'Einen Lumiukko im Hof gebaut',
}
type Note = keyof typeof memories
const farmhands: Note[] = ['niemela', 'aho', 'rantala']
const titles: Record<Slot, string> = {
  wood: 'Holzscheit',
  coffee: 'Kaffeetasse',
  water: 'Wassereimer',
  lamp: 'Laterne',
}
export const mealTime = 4.7
export const verses = 39
export type Pass = { thing: Errand['thing'] | 'candle' | 'lichen' | 'bowl' | 'carving'; give: boolean; time: number }
export const passing = 1.5
// Which of the three spoonfuls is on its way, and how far it has come.
export function helping(time: number) {
  const t = Math.max(0, time - 0.65) / 1.15
  const count = Math.min(3, Math.floor(t) + 1)
  return time < 0.65 ? { count: 0, share: 0 } : { count, share: Math.min(1, t - count + 1) }
}
export const dishes = ['Kaurapuuro · Haferbrei', 'Kalakeitto · Fischsuppe']
const valid = (v: unknown, limit: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit
export const points: FocusTarget[] = [
  { id: 'sleep', pos: [5.78, 1.246, -1.93], half: [1.08, 0.19, 0.51] },
  { id: 'cook', pos: [2.182, 1.616, -1.623], half: [0.159, 0.09, 0.15] },
  { id: 'rack', pos: [2.842, 0.9, -1.78], half: [0.37, 0.37, 0.2] },
  { id: 'beacon', pos: [signal.x, isleSnow(signal.x, signal.z) + 1.25, signal.z + 1.28], half: [0.36, 0.8, 0.1] },
  { id: 'logbook', pos: [signal.x + 0.62, isleSnow(signal.x, signal.z) + 1.3, signal.z + 1.19], half: [0.24, 0.24, 0.13] },
  vigilTarget,
  himmeliTarget,
  tonttuTarget,
  ...visits,
]
// What the thermometer and the stove promise for the night.
export function bedside(s: Evening, now: number) {
  const fire = nightFire(s)
  if (!fire) return 'Der Kamin ist aus. Ohne Feuer wird die Nacht kalt.'
  if (fire >= until(now, 9)) return 'Der Kamin brennt bis zum Morgen.'
  return (
    'Das Holz im Korb reicht bis etwa ' +
    winter(now + fire).clock.slice(0, 3) +
    '00 Uhr. ' +
    (s.rack < rackSize ? 'Leg noch Scheite in den Korb.' : 'Leg am Kamin noch nach.')
  )
}
// The saved spot, or the nearest free one if something lies there now.
function clearing(p: Player, x: number, z: number): [number, number] | undefined {
  if (!p.world.blocked(x, z, p.s, false, p.world.onLog(x, z))) return [x, z]
  for (let r = 0.3; r < 4; r += 0.3)
    for (let i = 0; i < 16; i++) {
      const px = x + r * Math.sin((i * Math.PI) / 8),
        pz = z + r * Math.cos((i * Math.PI) / 8)
      if (!p.world.blocked(px, pz, p.s)) return [px, pz]
    }
}
// One suggestion at a time for the diary, from the most pressing need on.
export function idea(s: Evening, stay: Stay) {
  if (s.load) return 'Auf dem Schneemobil liegen Stammstücke. Halte am Hackklotz und steig ab.'
  if (!s.rounds && s.wood + s.rack < 4)
    return 'Das Holz geht aus. Fahr mit dem Schneemobil in den Wald, fälle einen Baum und lade die Stücke auf.'
  if (s.warmth < 8 && !s.fuel.hearth) return 'Die Hütte ist ausgekühlt. Heize den Kamin ein.'
  if (stay.tonttu === Visit.saved) return 'Eine Schale Brei ist übrig. Stell sie dem Saunatonttu auf die Schwelle der Sauna, unter das Fenster.'
  if (stay.tonttu === Visit.been) return 'Vor der Sauna führen winzige Spuren in den Schnee. Schau auf der Schwelle nach.'
  if (s.fish && stay.dish < 0) return 'Aus dem Fisch wird auf dem Kamin eine Suppe.'
  if (!s.memories.includes('steam')) return (s.wood ? '' : 'Spalte Holz am Hackklotz. ') + 'Heize die Sauna an. Bei 60 °C zischt der erste Aufguss.'
  if (!stay.notes.includes('stocked')) return 'Fülle den Holzkorb am Kamin. Zehn Scheite halten das Feuer eine ganze Nacht.'
  if (!stay.notes.includes('warmnight')) return 'Zünde den Kamin an und schlaf in der warmen Hütte bis zum Morgen.'
  if (!stay.notes.includes('haul')) return 'Park das Schneemobil neben einem gefällten Baum und bring Holz nach Hause.'
  if (!allKinds(stay.records)) return 'Drei Arten leben im See. Am Oststeg beißen eher Forellen, in der Dunkelheit Maränen.'
  if (!stay.notes.includes('chapter')) return 'Im Regal am Fenster stehen Bücher. Setz dich aufs Sofa und lies ein Kapitel.'
  if (!stay.notes.includes('logbook')) return 'Rudere zur Insel. Am Leuchtturm liegt ein Buch für Gäste.'
  if (!stay.notes.includes('trail'))
    return 'Fahr mit dem Schneemobil vom Ostufer durch Moor und Wald bis zum Westhang. Am Wegweiser startet die Uhr.'
  if (!stay.notes.includes('lumi')) return 'Im Hof liegt ein Ring aus Schneebällen. Schichte daraus eine Laterne und zünde die Kerze an.'
  if (!stay.notes.includes('koskela')) return 'Hinter dem Moorweg biegt eine geräumte Straße nach Osten ab. Sie führt ins Dorf Koskela.'
  if (!stay.notes.includes('neighbours')) return 'Drei Höfe liegen in der Nähe: Rantala und Niemelä im Osten, Aho am Westhang. Klopf an.'
  if (!stay.notes.includes('sleigh')) return 'Am Nordrand des Moors, dicht an der Straße nach Koskela, wartet das Rentier Tähti mit einem Schlitten.'
  if (!stay.notes.includes('pair')) return 'In Koskela wird an Heiligabend jede Hand gebraucht. Sprich in der Post, im Laden und mit Kaisa Salo zweimal.'
  if (!stay.notes.includes('stars'))
    return 'In klaren Nächten stehen acht Sternbilder über dem See. Orion zeigt sich um Mitternacht tief im Süden.'
  if (!stay.notes.includes('snowman')) return 'Im Hof liegt eine kleine Schneekugel. Roll sie durch den Schnee, bis sie einen Schneemann trägt.'
  if (!stay.tonttu) return 'An Heiligabend bekommt der Saunatonttu eine Schale Haferbrei. Koch welchen auf dem Kamin.'
  return 'Du hast alle Zeit der Welt.'
}
export class Stay {
  readonly boots = new BootSnow()
  glovesOff = false
  private lag = 0
  time(s: Evening) {
    return Math.max(0, s.seconds - this.lag)
  }
  drawer = false
  cupboard = false
  door = false
  gear: TravelMode = 'foot'
  anchor?: Anchor
  private props = new Props()
  readonly placed = this.props.placed
  readonly spills = this.props.spills
  renderPose(slot: Slot, alpha: number) {
    return this.props.sample(slot, alpha)
  }
  get holding() {
    return this.props.hand?.slot ?? null
  }
  dish = -1
  simmer = 0
  notes: Note[] = []
  records = freshRecords()
  // Favours for the village and how far each of them has come.
  errands: Ledger = {}
  snowballs = new Snowballs()
  // Candles brought to the churchyard, one row at most.
  vigil = 0
  remind() {
    if (this.vigil >= places.length) return 'Sechs kleine Flammen stehen nebeneinander. Der Wind geht über die Mauer hinweg.'
    this.vigil++
    this.pass = { thing: 'candle', give: true, time: 0 }
    this.remember('vigil')
    vigil.now = this.vigil
    return this.vigil === 1
      ? 'Eine Kerze für alle, die anderswo liegen. Die Flamme steht ganz still im Frost.'
      : ['Noch eine, für jemanden von zu Hause.', 'Eine für die, an die heute keiner denkt.'][this.vigil % 2] + ' Jetzt brennen hier ' + (lights + this.vigil) + ' Lichter.'
  }
  // The elf of the sauna: what stands on his doorstep, and since when.
  tonttu: Visit = Visit.none
  private laid = 0
  // Put the bowl down, or take what he left. Returns what is heard.
  elfin(s: Evening) {
    if (this.tonttu === Visit.saved) {
      this.tonttu = elf.now = Visit.out
      this.laid = this.time(s)
      this.pass = { thing: 'bowl', give: true, time: 0 }
      return 'Mit einem Stück Butter obenauf, sonst wird er böse. Jetzt lass ihn allein. Er mag keine Zuschauer.'
    }
    if (this.tonttu === Visit.out) return 'Noch unberührt. Er kommt erst, wenn niemand hinsieht.'
    if (this.tonttu !== Visit.been) return
    this.tonttu = elf.now = Visit.thanked
    this.pass = { thing: 'carving', give: false, time: 0 }
    this.remember('tonttu')
    return 'Ein geschnitztes Rentier, noch warm vom Messer. Es bekommt einen Platz auf der Kommode.'
  }
  snowman = new Snowman()
  // He comes in his own time, and never while somebody is about.
  haunt(s: Evening, x: number, z: number) {
    elf.now = this.tonttu
    if (this.tonttu !== Visit.out || this.time(s) - this.laid < patience || Math.hypot(x - doorstep.x, z - doorstep.z) < shy) return false
    this.tonttu = elf.now = Visit.been
    return true
  }
  // One press beside the snowman, or behind the ball that is rolled.
  build(grounds: Grounds, s: Evening, view: { x: number; z: number; yaw: number }) {
    const said = this.snowman.press(grounds, s, view)
    if (this.snowman.level === Man.done) this.remember('snowman')
    return said
  }
  // Seconds left of the current meal. Hands are busy with the spoon.
  meal = 0
  served = 0
  walk = 0
  // Rings of the snow lantern in the yard. One more step lights the candle.
  lumi = 1
  // The constellation in view, or -1.
  gaze = -1
  // Where the boat was last tied up.
  boat: Berth = 'home'
  // Both hands carry one tool at most.
  tool?: 'shovel' | 'axe'
  // How the last night went. The app greets the sleeper with it.
  signedToday = false
  woke: '' | 'warm' | 'cold' | 'unlit' = ''
  get shovel() {
    return this.tool === 'shovel'
  }
  set shovel(yes) {
    this.tool = yes ? 'shovel' : undefined
  }
  digging = 0
  // The stroke of the axe runs from 1 to 0. Felling cuts sideways.
  chopping = 0
  sideways = true
  // The spot on the bark a felling stroke is aimed at.
  mark?: Point
  black = 0
  wake = false
  readonly targets: FocusTarget[] = []
  remember(k: Note) {
    if (!this.notes.includes(k)) this.notes.push(k)
  }
  serialize() {
    const { drawer, cupboard, door, anchor, gear, tool, boat, placed, dish, simmer, notes, records, glovesOff, lag, lumi, errands, vigil, tonttu, laid, snowman } = this
    return { drawer, cupboard, door, anchor, gear, tool, boat, placed, dish, simmer, notes, records, glovesOff, lag, lumi, errands, vigil, tonttu, laid, snowman: snowman.serialize(), swing: true, bath: true }
  }
  static restore(raw: unknown, s: Evening) {
    const a = new Stay()
    if (!raw || typeof raw !== 'object') return a
    const x = raw as Record<string, unknown>
    for (const k of ['drawer', 'cupboard', 'door', 'glovesOff'] as const) a[k] = x[k] === true
    a.records = restoreRecords(x.records)
    a.errands = restoreLedger(x.errands)
    if (typeof x.vigil === 'number' && Number.isInteger(x.vigil) && x.vigil >= 0 && x.vigil <= places.length) a.vigil = x.vigil
    if (typeof x.tonttu === 'number' && Number.isInteger(x.tonttu) && x.tonttu >= 0 && x.tonttu <= Visit.thanked) a.tonttu = x.tonttu as Visit
    a.snowman = Snowman.restore(x.snowman)
    if (valid(x.laid, s.seconds) && x.laid > 0) a.laid = x.laid
    if (valid(x.lag, s.seconds) && x.lag > 0) a.lag = x.lag
    if (Number.isInteger(x.lumi) && valid(x.lumi, lumiLit)) a.lumi = Math.max(1, x.lumi)
    if (x.gear === 'ski' || x.gear === 'shoe' || x.gear === 'kick') a.gear = x.gear
    if ((x.tool === 'axe' || x.tool === 'shovel') && !s.held && !s.lamp) a.tool = x.tool
    if (x.boat === 'isle' || x.boat === 'east') a.boat = x.boat
    if (Array.isArray(x.notes))
      for (const v of x.notes) if (typeof v === 'string' && Object.hasOwn(memories, v)) a.remember(v as Note)
    if (x.dish === 0 || x.dish === 1) {
      a.dish = x.dish
      if (valid(x.simmer, 22)) a.simmer = Math.max(0, x.simmer)
    }
    // Evenings saved before the skerry moved out into the lake.
    const moved = (z: number) => (z < -44 && z > -76 ? z - offing : z)
    // The sauna once stood right beside the house. Whoever and whatever was
    // inside or on its porch moves along.
    const bath = ([a, b]: [number, number]): [number, number] =>
      x.bath !== true && a > -4.4 && a < 0 && b > -7.9 && b < -2.6 ? [a + homes.sauna.x + 2.2, b + homes.sauna.z + 6.1] : [a, b]
    const pos = x.anchor as Anchor
    if (pos && valid(pos.x, village.x1) && valid(pos.z, radius) && within(pos.x, pos.z) && valid(pos.pitch, 1.48) && valid(pos.yaw, 1e7))
{
      const [ax, az] = bath([pos.x, moved(pos.z)])
      a.anchor = { ...pos, x: ax, z: az }
    }
    for (const slot of slots) {
      const m = (x.placed as Stay['placed'])?.[slot]
      if (
        !m ||
        !Array.isArray(m.pos) ||
        m.pos.length !== 3 ||
        !m.pos.every((n) => valid(n, village.x1)) ||
        !valid(m.yaw, 1e7) ||
        !Number.isInteger(m.quantity) ||
        m.quantity < (slot === 'coffee' || slot === 'water' ? 0 : 1) ||
        m.quantity > (slot === 'wood' || slot === 'lamp' ? 1 : 3)
      )
        continue
      ;[m.pos[0], m.pos[2]] = bath([m.pos[0], moved(m.pos[2])])
      if (slot === 'lamp' ? s.lamp : slot !== 'wood' && s[slot]) continue
      a.props.restore(slot, m, x.swing !== true)
    }
    a.rebuild()
    return a
  }
  // The island is only a place to wake up on with the boat beside it.
  get away() {
    return !this.anchor || (this.anchor.z < -40 && this.boat !== 'isle')
  }
  resume(p: Player) {
    p.travelMode = this.gear
    const a = this.anchor
    if (!a || this.away) return false
    const spot = clearing(p, a.x, a.z)
    if (!spot) return false
    p.moor(this.boat)
    const [x, z] = spot
    Object.assign(p.view, { x, z, y: floor(x, z) + eye, yaw: a.yaw, pitch: a.pitch })
    p.stop()
    return true
  }
  rebuild() {
    this.targets.length = 0
    for (const k of slots) {
      const m = this.placed[k]
      if (!m || k === this.holding) continue
      const [x, y, z] = m.pos
      const half = bounds(k, m)
      this.targets.push({
        id: k + '-placed',
        pos: [x, y + half[1], z],
        half,
        range: 3.1,
      })
    }
  }
  label(id: string) {
    const favour = job(this.errands, id, this.greeted.has(id))
    if (favour?.label) return favour.label
    if (id.endsWith('-placed')) {
      const slot = slotOf(id)
      if (!slot) return ''
      const m = this.placed[slot]
      return (
        titles[slot] +
        ' aufnehmen' +
        (m && (slot === 'coffee' || slot === 'water')
          ? m.quantity
            ? ' · ' + m.quantity + ' / 3'
            : ' · leer'
          : '')
      )
    }
    switch (id) {
      case 'sleep':
      case 'refuge':
        return 'Ins Bett legen'
      case 'drawer':
        return this.drawer ? 'Schublade schließen' : 'Schublade öffnen'
      case 'cupboard':
        return this.cupboard ? 'Schrank schließen' : 'Schrank öffnen'
      case 'door':
        return this.door ? 'Kaarna schließen' : 'Kaarna öffnen'
      case 'beacon':
        return 'Leuchtturm öffnen'
      case 'vigil':
        return this.vigil < places.length ? 'Eine Kerze anzünden' : 'Innehalten'
      case 'tonttu':
        return ['', 'Dem Saunatonttu die Schale hinstellen', 'Nach dem Brei sehen', 'Nachsehen, was der Tonttu dagelassen hat', ''][this.tonttu]
      case 'snowman':
        return this.snowman.label()
      case 'sleigh':
        return 'In den Rentierschlitten steigen'
      case 'tahti':
        return this.pass ? '' : this.lichen ? 'Tähti kraulen' : 'Tähti eine Handvoll Flechte geben'
      case 'himmeli':
        return this.errands.gift === 3 ? 'Das Himmeli anstoßen' : ''
      case 'logbook':
        return this.signedToday ? 'Im Leuchtturmbuch lesen' : 'Ins Leuchtturmbuch schreiben'
      case 'hutbook':
        return 'Im Hüttenbuch blättern'
      case 'tea':
        return this.meal ? '' : 'Tee eingießen'
      case 'lumi':
        return this.lumi === lumiLit
          ? 'Kerze löschen'
          : this.lumi === lumiFull
            ? 'Kerze anzünden'
            : 'Schneelaterne · Schneebälle schichten'
      case 'gloves':
        return this.glovesOff ? 'Handschuhe anziehen' : 'Handschuhe ablegen'
      case 'cook':
        if (this.meal) return ''
        return this.dish < 0
          ? 'Auf dem Holzofen kochen'
          : dishes[this.dish] +
              (this.simmer >= 22 ? ' · Essen' : ' · Umrühren · ' + Math.ceil(22 - this.simmer) + ' s')
      default: {
        const guest = personAt(id)
        if (guest && 'choir' in guest.person && guest.person.choir) return this.choir ? '' : 'Den Sternsingern zuhören'
        if (guest) return 'Mit ' + guest.person.name + ' sprechen'
        const thing = thingAt(id)
        if (thing) return id === 'thing-organ' && this.hymn ? 'Das Spiel beenden' : thing.label
        const house = id.startsWith('visit-') ? houseOf(id) : ''
        if (house && visiting.open === house) return 'Tür schließen'
        if (house && this.inside === house) return 'Tür öffnen'
        return callAt(id)?.label ?? ''
      }
    }
  }
  // The house of the village the player stands in, and a door about to open.
  inside?: string
  private awaited?: { id: string; left: number }
  // Doors are opened from inside after a knock. They fall shut behind
  // somebody who has walked away.
  doors(x: number, z: number, dt: number): 'open' | 'shut' | undefined {
    this.inside = houseAt(x, z)?.house.id
    freight.now = this.errands
    vigil.now = this.vigil
    this.hymn = this.inside === 'church' ? Math.max(0, this.hymn - dt) : 0
    chat.hymn = this.hymn > 0
    if (this.awaited && (this.awaited.left -= dt) <= 0) {
      swing(this.awaited.id)
      this.awaited = undefined
      return 'open'
    }
    const plan = plans.get(visiting.open ?? '')
    if (!plan || this.inside === visiting.open) return
    const [u, v] = inward(plan.house, x, z)
    if (Math.hypot(u - plan.door.u, v - plan.door.v) < 8) return
    swing(undefined)
    return 'shut'
  }
  // Turn the handle or knock. Returns the sound and what is heard.
  enter(id: string, x: number, z: number): { sound: string; line?: string; shut?: boolean } | undefined {
    const house = houseOf(id),
      plan = plans.get(house),
      call = callAt(id)
    if (!plan || !call || this.awaited) return
    const [u, v] = inward(plan.house, x, z)
    if (visiting.open === house) {
      if (Math.abs(u - plan.door.u) < plan.door.wide / 2 + 0.25 && Math.abs(v - plan.door.v + 0.08) < 0.5) return { sound: '', line: 'Tritt einen Schritt aus dem Türrahmen.' }
      swing(undefined)
      return { sound: 'door', shut: true }
    }
    if (this.inside === house || call.sound !== 'knock') {
      swing(house)
      return { sound: 'door' }
    }
    this.awaited = { id: house, left: 1.15 }
    return { sound: 'knock', line: ['„Sisään! Es ist offen.“', '„Komm rein, komm rein!“', '„Ovi on auki!“'][house.length % 3] }
  }
  // Who has already said hello. After that, people come to their point.
  private greeted = new Set<string>()
  // A favour comes before small talk. Returns what is heard, if there is one.
  favour(id: string) {
    const found = job(this.errands, id, this.greeted.has(id))
    if (!found) return
    const { errand, next } = found
    const line = carry(this.errands, found)
    if (personAt(id)) Object.assign(chat, { id, left: 5 })
    const done = this.errands[errand.id] === 3
    if (next > 1) this.pass = { thing: errand.thing, give: next === 3, time: 0 }
    if (done && errand.note) this.remember(errand.note as Note)
    return { line, sound: next === 1 ? '' : errand.sound, warm: done && next === 3 ? errand.warm : undefined }
  }
  // Tähti has had her lichen for this round.
  lichen = false
  private scratches = 0
  scratch() {
    return [
      'Ihr Winterfell ist so dicht, dass der Handschuh darin verschwindet.',
      'Sie schnaubt dir warm in den Kragen.',
      'Tähti stupst gegen deine Tasche. Da war doch noch etwas?',
    ][this.scratches++ % 3]
  }
  // Something changes hands: what, which way, and for how long already.
  pass?: Pass
  // Seconds of the hymn still to come.
  hymn = 0
  play() {
    if (this.hymn) {
      this.hymn = 0
      return { line: 'Der Blasebalg seufzt. Dann ist es wieder still.', warm: undefined, sound: 'organ' }
    }
    this.hymn = 52
    this.remember('hymn')
    return { line: 'Die Pfeifen holen Luft. In den Bänken summt jemand mit.', warm: undefined, sound: 'organ' }
  }
  // Seconds the star singers will still sing. They stop for nobody but
  // whoever walks away.
  choir = 0
  listen(dt: number, far: number) {
    if (!this.choir) return false
    this.choir = far > 45 ? 0 : Math.max(0, this.choir - dt)
    chat.choir = this.choir > 0.6
    return !this.choir
  }
  // Dry wool after the lake.
  get woollen() {
    return this.errands.pair === 3
  }
  // Somebody turns to the player for a moment.
  address(id: string) {
    Object.assign(chat, { id, left: 3 })
  }
  private told = new Set<string>()
  private sayings: Record<string, number> = {}
  talkTo(id: string) {
    const guest = personAt(id)
    if (!guest) return
    if ('choir' in guest.person && guest.person.choir) {
      if (this.choir) return { line: 'Psst. Sie singen noch.', warm: undefined }
      this.choir = verses
      chat.choir = true
      this.remember('carol')
      return { line: 'Saako laulaa? Dürfen wir singen? · „Ihr Kinderlein, kommet“', warm: undefined }
    }
    Object.assign(chat, { id, left: 4.2 })
    const { person, house } = guest
    const again = this.greeted.has(id)
    this.greeted.add(id)
    const news = again && later(this.errands, id)
    if (news && !this.told.has(news)) {
      this.told.add(news)
      return { line: news, warm: undefined }
    }
    if (person.name === 'Joulupukki') this.remember('santa')
    if (person.lines) {
      const n = (this.sayings[id] ?? -1) + 1
      this.sayings[id] = n
      return { line: person.lines[n % person.lines.length], warm: undefined }
    }
    return this.visit('visit-' + (house === 'post' ? 'posti' : house))
  }
  // Everybody has more than one thing to say. The first visit is remembered.
  private talk: Record<string, number> = {}
  visit(id: string) {
    const call = callAt(id)
    if (!call) return
    const n = (this.talk[id] ?? -1) + 1
    this.talk[id] = n
    if (call.note) this.remember(call.note as Note)
    if (farmhands.every((k) => this.notes.includes(k))) this.remember('neighbours')
    return { ...call, line: call.lines[n % call.lines.length] }
  }
  locate(item: Slot, p: Player) {
    if (this.holding === item) return titles[item] + ' in der Hand.'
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
    const k = slotOf(id)
    if (!k) return
    if (this.holding && this.holding !== k) return 'Setze zuerst den Gegenstand ab.'
    const m = this.placed[k]
    if (!m) return
    const s = p.s
    if (k === 'wood' && s.wood >= 4) return 'Kein Platz für weiteres Holz'
    if ((k === 'water' || k === 'coffee') && s[k] + m.quantity > 3) return 'Der Behälter ist schon voll.'
    this.props.hand = undefined
    if (k === 'lamp') {
      s.lamp = true
      s.held = null
    } else {
      s[k] += m.quantity
      s.lamp = false
      s.held = s[k] ? k : null
    }
    delete this.placed[k]
    this.rebuild()
    if (!m.quantity)
      return k === 'coffee'
        ? 'Leere Tasse eingepackt · Kaffee gibt es am Feuer.'
        : 'Leeren Eimer eingepackt · Fülle ihn am Steg.'
    return titles[k] + ' aufgenommen'
  }
  destination(p: Player, slot: Slot) {
    return this.props.destination(p, slot)
  }
  private remove(k: Slot, s: Evening) {
    if (k === 'lamp') s.lamp = false
    else if (k === 'wood') s.wood--
    else s[k] = 0
    s.held = null
  }
  private portion(k: Slot, s: Evening) {
    return k === 'lamp' ? Number(s.lamp) : k === 'wood' ? Math.min(1, s.wood) : s[k]
  }
  put(p: Player) {
    if (this.holding) return 'Setze zuerst den Gegenstand ab.'
    const k = p.equipped
    if (!k || !this.portion(k, p.s)) return 'Nimm zuerst etwas in die Hand.'
    if (this.placed[k]) return 'Diesen Gegenstand hast du bereits abgestellt.'
    const dest = this.destination(p, k)
    if (typeof dest === 'string') return dest
    this.props.set(k, body(dest, p.view.yaw, this.portion(k, p.s)), false)
    this.remove(k, p.s)
    this.rebuild()
    return titles[k] + ' abgestellt'
  }
  startHold(p: Player, id?: string, initial?: Point): string | undefined {
    if (this.holding) return 'Setze zuerst den Gegenstand ab.'
    const k = id ? slotOf(id) : p.equipped
    if (!k) return 'Nimm zuerst etwas in die Hand.'
    if (id && !this.placed[k]) return 'Hier liegt kein Gegenstand.'
    if (!id && this.placed[k]) return 'Diesen Gegenstand hast du bereits abgestellt.'
    const count = this.placed[k]?.quantity ?? this.portion(k, p.s)
    if ((!count && !id) || !this.props.grasp(p, k, count, initial))
      return 'Tritt etwas näher heran und lass Platz vor dir.'
    if (!id) this.remove(k, p.s)
    this.rebuild()
  }
  drag(p: Player, pos: Point, yaw?: number) {
    this.props.aim(p, pos, yaw)
  }
  release(_p: Player, impulse?: Point, mode: 'free' | 'set' = 'free', point?: Point) {
    this.props.release(impulse, mode, point)
    this.rebuild()
  }
  cancelHold(p: Player) {
    const hand = this.props.hand
    if (!hand) return false
    if (hand.previous) {
      // Q may restore a pose, never a portion that has already left the rim.
      hand.previous.quantity = this.placed[hand.slot]?.quantity ?? hand.previous.quantity
      this.props.restore(hand.slot, hand.previous)
      this.props.hand = undefined
    } else {
      this.pickup(hand.slot + '-placed', p)
      if (this.holding) this.props.release()
    }
    this.rebuild()
    return true
  }
  push(id: string, impulse: Point, point?: Point) {
    const k = slotOf(id)
    return !!k && this.props.push(k, impulse, point)
  }
  physics(p: Player, dt: number, onContact?: Contact) {
    if (this.props.step(p, dt, onContact)) this.rebuild()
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
  stir(s: Evening) {
    if (this.dish < 0) return 'Der Topf ist leer.'
    if (this.simmer >= 22) return 'Fertig zum Essen.'
    if (!s.fuel.hearth) return 'Lege Holz im Kamin nach.'
    this.simmer = Math.min(22, this.simmer + 2.4)
    this.remember('stir')
    return this.simmer >= 22
      ? 'Fertig zum Essen.'
      : this.dish
        ? 'Es duftet nach Dill und frischem Fisch.'
        : 'Der Haferbrei wird cremig.'
  }
  eat(s: Evening) {
    if (this.simmer < 22) return s.fuel.hearth ? 'Lass es noch etwas köcheln.' : 'Lege Holz im Kamin nach.'
    this.remember(this.dish === 1 ? 'dinner' : 'porridge')
    const served = this.dish
    this.dish = -1
    this.simmer = 0
    this.meal = mealTime
    this.served = served
    if (!served && !this.tonttu) {
      this.tonttu = Visit.saved
      return 'Hyvää ruokahalua · Eine zweite Schale bleibt für den Saunatonttu. Stell sie auf die Schwelle der Sauna.'
    }
    return 'Hyvää ruokahalua · Guten Appetit'
  }
  // The tin in Kaarna is never empty and the pot stands on the stove.
  tea() {
    const first = !this.notes.includes('tea')
    this.remember('tea')
    this.meal = mealTime
    this.served = 2
    return first ? 'Der Tee aus der Dose. Er schmeckt nach Rauch und Johannisbeere.' : 'Heißer Tee. Draußen knackt der Wald.'
  }
  stackSnow() {
    if (this.lumi === lumiLit) {
      this.lumi = lumiFull
      return
    }
    this.lumi++
    if (this.lumi < lumiFull) return
    if (this.lumi === lumiFull) return 'Die Lumilyhty steht. Jetzt fehlt nur noch das Licht.'
    const first = !this.notes.includes('lumi')
    this.remember('lumi')
    return first ? 'Das Licht scheint durch den Schnee. Hyvää joulua.' : undefined
  }
  // Heat stored under the skin, from 0 to 1. It steams off in the frost.
  glow = 0
  bask(dt: number, heat: number, outside: boolean) {
    if (heat > 0) this.glow = Math.min(1, this.glow + (dt * heat) / 25)
    else this.glow = Math.max(0, this.glow - dt / (outside ? 75 : 150))
    if (outside && this.glow > 0.6 && !this.notes.includes('glow')) this.remember('glow')
  }
  advance(s: Evening, dt: number, clockRate = 1) {
    this.lag += dt * (1 - clockRate)
    this.meal = Math.max(0, this.meal - dt)
    this.boots.advance(dt, s.fuel)
    if (this.dish >= 0) this.simmer = Math.min(22, this.simmer + Math.min(s.fuel.hearth, dt))
  }
  sleep(s: Evening, place: 'sleep' | 'refuge', to: number) {
    const night = until(this.time(s), 3) < until(this.time(s), to)
    const elapsed = until(this.time(s), to)
    const lit = s.fuel.hearth > 0
    // Nobody feeds the stove by the lake during a night in Kaarna.
    if (place === 'sleep') bank(s, elapsed)
    this.advance(s, elapsed)
    tick(s, elapsed)
    // Kaarna keeps its own small stove going.
    this.woke = place === 'refuge' ? '' : s.warmth >= cosy ? 'warm' : s.warmth < 9 ? (lit ? 'cold' : 'unlit') : ''
    if (this.woke === 'warm' && elapsed > 1200) this.remember('warmnight')
    s.radio = 0
    this.spills.length = 0
    this.boots.reset()
    this.glow = 0
    s.lamp = false
    s.stale = true
    // An afternoon nap is not yet a night. A rest past three o'clock is.
    if (to === 9 || (place === 'refuge' && night)) this.remember(place)
    return elapsed
  }
}
