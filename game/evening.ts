// Game rules. Durations use seconds of active play. All changes are serializable.
export const moments = {
  wood: 'Das erste gespaltene Holz',
  fire: 'Ein Feuer im Kamin',
  coffee: 'Ein Schluck heißer Kaffee',
  steam: 'Löyly auf heißen Steinen',
  vihta: 'Birkenduft in der Sauna',
  swim: 'Ins kalte Wasser',
  sky: 'Nordlicht über dem Steg',
  row: 'Mit dem Boot auf dem See',
  radio: 'Musik am Hüttenfenster',
  fish: 'Ein Fang am Steg',
  reindeer: 'Rentiere am Waldrand',
}
export type Memory = keyof typeof moments
export type Stove = 'hearth' | 'kiuas' | 'pit'
export type Door = 'cabin' | 'sauna'
export type Seat = 'shelter' | 'ridge' | 'jetty' | 'chair' | 'sofa' | 'bench' | 'pier' | 'log'
export type Target =
  | Stove
  | Door
  | Seat
  | 'radio'
  | 'chop'
  | 'water'
  | 'ladle'
  | 'vihta'
  | 'coffee'
  | 'sip'
  | 'candle'
  | 'ladder'
  | 'boat'
  | 'lamp'
export type Mode = 'walk' | Seat | 'float' | 'dip' | 'sleigh'
export const slots = ['wood', 'water', 'coffee', 'lamp'] as const
export type Slot = (typeof slots)[number]
export type Held = Exclude<Slot, 'lamp'> | null
export type Evening = {
  held: Held
  seconds: number
  wood: number
  water: number
  coffee: number
  // Coffee that stood in the cup overnight.
  stale?: boolean
  fish: number
  brew: number
  kettle: 'empty' | 'water' | 'coffee'
  heat: number
  // Air in the lake cabin, in degrees.
  warmth: number
  // Billets beside the stove, uncut rounds at the block and on the snowmobile.
  rack: number
  rounds: number
  load: number
  steam: number
  fuel: Record<Stove, number>
  laid: Record<Stove, boolean>
  door: Record<Door, boolean>
  lamp: boolean
  radio: number
  candle: boolean
  memories: Memory[]
}
export function arrive(): Evening {
  return {
    held: null,
    seconds: 0,
    wood: 0,
    water: 0,
    coffee: 0,
    fish: 0,
    brew: 0,
    kettle: 'empty',
    heat: 12,
    warmth: 11,
    rack: 2,
    rounds: 5,
    load: 0,
    steam: 0,
    fuel: { hearth: 0, kiuas: 0, pit: 145 },
    laid: { hearth: false, kiuas: false, pit: false },
    door: { cabin: false, sauna: true },
    lamp: false,
    candle: true,
    radio: 0,
    memories: [],
  }
}
export function remember(s: Evening, m: Memory) {
  if (!s.memories.includes(m)) s.memories.push(m)
}
export const maxWood = 4
export const rackSize = 14
export const yardSize = 10
export const sledSize = 6
// A banked fire at night burns slower than one that is watched.
export const nightLog = 225
export const cosy = 15
// How long the stove burns if nobody wakes up to feed it.
export const nightFire = (s: Evening) => (s.fuel.hearth ? s.fuel.hearth + s.rack * nightLog : 0)
// Bank the stove for the coming hours. Only the billets it needs are used.
export function bank(s: Evening, elapsed: number) {
  if (!s.fuel.hearth) return 0
  const used = Math.min(s.rack, Math.max(0, Math.ceil((elapsed - s.fuel.hearth) / nightLog)))
  s.rack -= used
  s.fuel.hearth += used * nightLog
  return used
}
// Put down everything in the arms, or take billets out with empty hands.
export function stack(s: Evening) {
  if (s.wood) {
    const n = Math.min(s.wood, rackSize - s.rack)
    if (!n) return 'Der Holzkorb ist voll. Das reicht für die längste Nacht.'
    s.rack += n
    s.wood -= n
    if (!s.wood && s.held === 'wood') s.held = null
    return 'Holzkorb ' + s.rack + ' / ' + rackSize
  }
  if (!s.rack) return 'Der Holzkorb ist leer. Spalte Holz am Hackklotz.'
  const n = Math.min(maxWood, s.rack)
  s.rack -= n
  s.wood = n
  if (!s.lamp) s.held = 'wood'
  return n === 1 ? 'Ein Scheit genommen' : n + ' Scheite genommen'
}
// Rounds roll off the snowmobile when it is parked near the block.
export function unload(s: Evening) {
  const n = Math.min(s.load, yardSize - s.rounds)
  s.load -= n
  s.rounds += n
  return n
}
export const brewingTime = 14
export const boilTime = 7
export const hot = 60
export function tick(s: Evening, dt: number, wind = 0) {
  s.seconds += dt
  const burn = Math.min(s.fuel.kiuas, dt)
  const draft = Math.max(0, Math.min(4, wind))
  const gain = s.door.sauna ? 0.018 / (1 + 0.16 * draft) : 0.031 / (1 + 0.012 * draft)
  const cooling = s.door.sauna ? 0.025 + 0.006 * draft : 0.006 + 0.0004 * draft
  const peak = 88 - (88 - s.heat) * Math.exp(-gain * burn)
  s.heat = 12 + (peak - 12) * Math.exp(-cooling * (dt - burn))
  const lit = Math.min(s.fuel.hearth, dt)
  const airy = s.door.cabin
  const warm = 24 - (24 - s.warmth) * Math.exp(-(airy ? 0.006 : 0.014) * lit)
  s.warmth = 1 + (warm - 1) * Math.exp(-(airy ? 0.012 + 0.002 * draft : 0.0022) * (dt - lit))
  s.steam = Math.max(0, s.steam - dt)
  if (s.kettle !== 'empty') {
    const heating = Math.min(dt, s.fuel.pit)
    const limit = s.kettle === 'water' ? boilTime : brewingTime
    const next = Math.max(0, Math.min(limit, s.brew + heating) - (dt - heating) * 0.1)
    s.brew = limit - next < 1e-9 ? limit : next
  }
  for (const id of ['pit', 'hearth', 'kiuas'] as const) s.fuel[id] = Math.max(0, s.fuel[id] - dt)
}
const place = { hearth: 'Kamin', kiuas: 'Saunaofen', pit: 'Lagerfeuer' }
export const names: Record<Target, string> = {
  cabin: 'Hüttentür',
  sauna: 'Saunatür',
  chop: 'Holz spalten',
  water: 'Eimer füllen',
  ladle: 'Aufguss machen',
  vihta: 'Vihta · Mit Birkenzweigen abklopfen',
  coffee: 'Kaffee einschenken',
  sip: 'Kaffee trinken',
  radio: 'Hüttenradio',
  candle: 'Kerze',
  lamp: 'Laterne',
  ladder: 'Im See baden',
  boat: 'Ins Boot steigen',
  shelter: 'Im Unterstand ausruhen',
  ridge: 'Auf die Gipfelbank setzen',
  jetty: 'Am Oststeg sitzen und angeln',
  log: 'Am Feuer sitzen',
  chair: 'Am Fenster sitzen',
  sofa: 'Aufs Sofa setzen und auf den See schauen',
  pier: 'Am Steg sitzen und angeln',
  bench: 'Auf die Saunabank setzen',
  ...place,
}
export function prompt(s: Evening, id: Target): string {
  const temperature = s.heat < hot ? Math.floor(s.heat) : Math.round(s.heat)
  switch (id) {
    case 'chop':
      if (s.wood > maxWood - 2) return 'Arme voll · Holz ablegen'
      return s.rounds ? names.chop + ' · noch ' + s.rounds : 'Kein Stammstück mehr da'
    case 'water':
      return s.water === 3 ? 'Eimer voll · Drei Aufgüsse' : names.water
    case 'radio':
      return ['Radio einschalten · Kantele', 'Sender wechseln · Klavier', 'Radio ausschalten'][s.radio]
    case 'cabin':
    case 'sauna':
      return names[id] + (s.door[id] ? ' schließen' : ' öffnen')
    case 'candle':
    case 'lamp':
      return names[id] + (s[id] ? ' löschen' : ' anzünden')
    case 'pit':
    case 'hearth':
    case 'kiuas':
      return (
        place[id] +
        (s.fuel[id] > 0 ? ' · Holz nachlegen' : s.laid[id] ? ' anzünden' : ' · Scheit einlegen') +
        (id === 'kiuas' ? ' · ' + temperature + ' °C' : '')
      )
    case 'ladle':
      if (!s.water) return 'Wasser am Steg holen'
      if (s.heat < hot && !s.fuel.kiuas) return 'Saunaofen anheizen'
      return 'Aufguss · ' + temperature + (s.heat < hot ? ' / 60 °C' : ' °C')
    case 'coffee': {
      if (s.coffee) return 'Kaffee trinken'
      if (s.brew >= brewingTime) return names.coffee
      if (!s.fuel.pit) return s.laid.pit ? 'Lagerfeuer anzünden' : 'Holz unter die Kanne legen'
      if (s.kettle === 'empty') return 'Trinkwasser aufsetzen'
      if (s.kettle === 'water')
        return s.brew < boilTime
          ? 'Wasser erhitzt sich · ' + Math.ceil(boilTime - s.brew) + ' s'
          : 'Kaffeebohnen mahlen und aufbrühen'
      return 'Kaffee zieht · ' + Math.ceil(brewingTime - s.brew) + ' s'
    }
    default:
      return names[id]
  }
}
export type Result = { message?: string; mode?: Mode; effect?: Target }
export type Variant = 'boil' | 'grind' | 'ignite'
export type Intent = { id: Target; variant?: Variant }

// Resolve what the player meant before moving the hands. Inventory, memories
// and fuel remain untouched until the motion reaches its contact frame.
export function plan(s: Evening, id: Target): Intent | string {
  switch (id) {
    case 'chop':
      // A round falls into two billets, and both need a place.
      if (s.wood > maxWood - 2) return 'Die Arme sind voll. Lege Holz am Feuer nach oder in den Korb am Kamin.'
      if (!s.rounds) return 'Hier liegt nichts mehr zum Spalten. Nimm mit X die Axt und fälle im Wald einen Baum.'
      break
    case 'pit':
    case 'hearth':
    case 'kiuas':
      if (s.laid[id]) return { id, variant: 'ignite' }
      if (s.fuel[id] > 180) return 'Das Feuer hat genug Holz.'
      if (!s.wood) return 'Spalte zuerst Holz am Hackklotz vor der Hütte.'
      break
    case 'water':
      if (s.water === 3) return 'Der Eimer ist voll.'
      break
    case 'ladle':
      if (!s.water) return 'Fülle den Eimer am Steg.'
      if (s.heat < hot)
        return s.fuel.kiuas
          ? 'Die Steine brauchen noch etwas Zeit. Warte bis 60 °C.'
          : 'Heize zuerst den Saunaofen an.'
      if (s.steam > 4) return 'Genieße den Dampf.'
      break
    case 'vihta':
      if (s.heat < hot) return 'In der warmen Sauna duften die Birkenblätter. Warte bis 60 °C.'
      break
    case 'coffee':
      if (s.coffee) return { id: 'sip' }
      if (s.brew >= brewingTime) return { id }
      // No coffee without a fire. The same key lays the wood and lights it.
      if (!s.fuel.pit) return plan(s, 'pit')
      if (s.kettle === 'empty') return { id, variant: 'boil' }
      if (s.kettle === 'water' && s.brew >= boilTime) return { id, variant: 'grind' }
      return s.kettle === 'water' ? 'Warte, bis das Wasser kocht.' : 'Lass den Kaffee noch kurz ziehen.'
    case 'sip':
      if (!s.coffee) return 'Die Kaffeekanne hängt am Lagerfeuer.'
      break
  }
  return { id }
}
export function act(s: Evening, id: Target): Result {
  const intent = plan(s, id)
  return typeof intent === 'string' ? { message: intent } : commit(s, intent)
}
export function commit(s: Evening, { id, variant }: Intent): Result {
  const done = (message?: string) => {
    // Keep the lamp in hand in the dark. New supplies still go in the pack.
    if (!s.lamp && !variant) {
      if (id === 'chop') s.held = 'wood'
      if (id === 'coffee' || id === 'water') s.held = id
    }
    if (s.held && !s[s.held]) s.held = null
    return { message, effect: id }
  }
  switch (id) {
    case 'radio':
      s.radio = (s.radio + 1) % 3
      if (s.radio) remember(s, 'radio')
      return done(['Radio aus', 'Huurre · Kantele', 'Iltahämärä · Klavier'][s.radio])
    case 'cabin':
    case 'sauna':
      s.door[id] = !s.door[id]
      return done()
    case 'lamp':
    case 'candle':
      s[id] = !s[id]
      return done()
    case 'chop':
      s.rounds--
      s.wood = Math.min(maxWood, s.wood + 2)
      remember(s, 'wood')
      return done(s.wood + ' Scheite · Kamin, Sauna oder Lagerfeuer')
    case 'pit':
    case 'hearth':
    case 'kiuas':
      if (variant === 'ignite') s.laid[id] = false
      else {
        s.wood--
        if (!s.fuel[id]) {
          s.laid[id] = true
          return done('Das Holz liegt bereit. Zünde jetzt das Feuer an.')
        }
      }
      s.fuel[id] += 150
      if (id === 'hearth') remember(s, 'fire')
      return done(id === 'kiuas' ? 'Die Steine heizen auf. Wasser gibt es am Steg.' : place[id] + ' knistert')
    case 'water':
      s.water = 3
      return done('Seewasser für drei Aufgüsse')
    case 'vihta':
      remember(s, 'vihta')
      return done('Vihta · Die Birkenblätter duften')
    case 'ladle':
      s.water--
      s.steam = 9
      s.heat -= 7
      remember(s, 'steam')
      return done('Löyly · Der Dampf steigt auf')
    case 'coffee':
      if (variant === 'boil') {
        s.kettle = 'water'
        s.brew = 0
        return done('Wenn das Wasser kocht, mahle die Bohnen an der Kanne.')
      }
      if (variant === 'grind') {
        s.kettle = 'coffee'
        return done('Frisch gemahlen · Der Kaffee zieht')
      }
      s.kettle = 'empty'
      s.brew = 0
      s.coffee = 3
      s.stale = false
      return done('Heißer Kaffee · F zum Trinken')
    case 'sip':
      s.coffee--
      if (s.stale) return done('Der Kaffee ist kalt geworden')
      remember(s, 'coffee')
      return done(s.coffee ? 'Ein warmer Schluck' : 'Der letzte Schluck')
    case 'ladder':
      remember(s, 'swim')
      return { mode: 'dip', effect: id }
    case 'boat':
      remember(s, 'row')
      return { mode: 'float', effect: id }
    default:
      return { mode: id }
  }
}

const within = (x: unknown, hi: number) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= hi
const count = (x: unknown, hi: number) => within(x, hi) && Number.isInteger(x)
export function restore(json: string | null): Evening | null {
  if (!json) return null
  try {
    const { version, state: s } = JSON.parse(json)
    if (s && !Object.hasOwn(s, 'radio')) s.radio = 0
    if (s && !Object.hasOwn(s, 'fish')) s.fish = 0
    if (s && !Object.hasOwn(s, 'held')) s.held = s.coffee ? 'coffee' : null
    if (s && !Object.hasOwn(s, 'kettle')) s.kettle = s.brew > 0 ? 'coffee' : 'empty'
    for (const [k, v] of Object.entries({ warmth: 11, rack: 2, rounds: 5, load: 0 }))
      if (s && !Object.hasOwn(s, k)) s[k] = v
    if (s && !Object.hasOwn(s, 'laid')) s.laid = { hearth: false, kiuas: false, pit: false }
    if (
      version !== 1 ||
      !within(s.seconds, 1e9) ||
      !count(s.wood, maxWood) ||
      !count(s.water, 3) ||
      !count(s.coffee, 3) ||
      !['undefined', 'boolean'].includes(typeof s.stale) ||
      !count(s.fish, 3) ||
      (s.held !== null && (!['wood', 'water', 'coffee'].includes(s.held) || !s[s.held])) ||
      !count(s.radio, 2) ||
      !within(s.brew, brewingTime) ||
      !['empty', 'water', 'coffee'].includes(s.kettle) ||
      (s.kettle === 'water' && s.brew > boilTime) ||
      (s.kettle === 'empty' && s.brew !== 0) ||
      (s.kettle !== 'empty' && s.coffee > 0) ||
      !within(s.heat, 88) ||
      !within(s.warmth, 24) ||
      !count(s.rack, rackSize) ||
      !count(s.rounds, yardSize) ||
      !count(s.load, sledSize) ||
      !within(s.steam, 9) ||
      ![s.fuel.pit, s.fuel.kiuas, s.fuel.hearth].every((x) => within(x, 330)) ||
      !['pit', 'hearth', 'kiuas'].every(
        (id) => typeof s.laid[id] === 'boolean' && !(s.laid[id] && s.fuel[id]),
      ) ||
      ![s.door.cabin, s.door.sauna, s.lamp, s.candle].every((x) => typeof x === 'boolean') ||
      !Array.isArray(s.memories) ||
      s.memories.length > Object.keys(moments).length ||
      s.memories.some((k: unknown) => typeof k !== 'string' || !Object.hasOwn(moments, k)) ||
      new Set(s.memories).size !== s.memories.length
    )
      return null
    return s
  } catch {
    return null
  }
}
export type Anchor = { x: number; z: number; yaw: number; pitch: number }
// A new visit always opens on the lakeside view. Old anchor fields are ignored.
export const encode = (state: Evening) => JSON.stringify({ version: 1, state })
