// Game rules. Durations use seconds of active play. All changes are serializable.
export const moments = {
  wood: 'Das erste gespaltene Holz',
  fire: 'Ein Feuer im Kamin',
  coffee: 'Ein Schluck heißer Kaffee',
  steam: 'Löyly auf heißen Steinen',
  swim: 'Ins kalte Wasser',
  sky: 'Nordlicht über dem Steg',
  row: 'Mit dem Boot auf dem See',
  radio: 'Musik am Hüttenfenster',
  fish: 'Ein Barsch zurück im See',
  reindeer: 'Rentiere am Waldrand',
}
export type Memory = keyof typeof moments
export type Stove = 'hearth' | 'kiuas' | 'pit'
export type Door = 'cabin' | 'sauna'
export type Seat = 'shelter' | 'ridge' | 'jetty' | 'chair' | 'bench' | 'pier' | 'log'
export type Target =
  | Stove
  | Door
  | Seat
  | 'radio'
  | 'chop'
  | 'water'
  | 'ladle'
  | 'coffee'
  | 'sip'
  | 'candle'
  | 'ladder'
  | 'boat'
  | 'lamp'
export type Mode = 'walk' | Seat | 'float' | 'dip'
export const slots = ['wood', 'water', 'coffee', 'lamp'] as const
export type Slot = (typeof slots)[number]
export type Held = Exclude<Slot, 'lamp'> | null
export type Evening = {
  held: Held
  seconds: number
  wood: number
  water: number
  coffee: number
  brew: number
  heat: number
  steam: number
  fuel: Record<Stove, number>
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
    brew: 0,
    heat: 12,
    steam: 0,
    fuel: { hearth: 0, kiuas: 0, pit: 145 },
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
export const brewingTime = 14
export const hot = 60
export function tick(s: Evening, dt: number) {
  s.seconds += dt
  const burn = Math.min(s.fuel.kiuas, dt)
  const gain = s.door.sauna ? 0.049 : 0.086
  const cooling = s.door.sauna ? 0.03 : 0.007
  const peak = 88 - (88 - s.heat) * Math.exp(-gain * burn)
  s.heat = 12 + (peak - 12) * Math.exp(-cooling * (dt - burn))
  s.steam = Math.max(0, s.steam - dt)
  if (s.fuel.pit > 0 && !s.coffee) s.brew = Math.min(brewingTime, s.brew + Math.min(dt, s.fuel.pit))
  if (s.fuel.pit <= 0) s.brew = Math.max(0, s.brew - dt * 0.1)
  for (const id of ['pit', 'hearth', 'kiuas'] as const) s.fuel[id] = Math.max(0, s.fuel[id] - dt)
}
const place = { hearth: 'Kamin', kiuas: 'Saunaofen', pit: 'Lagerfeuer' }
export const names: Record<Target, string> = {
  cabin: 'Hüttentür',
  sauna: 'Saunatür',
  chop: 'Holz spalten',
  water: 'Eimer füllen',
  ladle: 'Aufguss machen',
  coffee: 'Kaffee einschenken',
  sip: 'Kaffee trinken',
  radio: 'Hüttenradio',
  candle: 'Kerze',
  lamp: 'Laterne',
  ladder: 'Im See baden',
  boat: 'Ins Boot steigen',
  shelter: 'Im Unterstand ausruhen',
  ridge: 'Auf die Gipfelbank setzen',
  jetty: 'Am Oststeg sitzen',
  log: 'Am Feuer sitzen',
  chair: 'Am Fenster sitzen',
  pier: 'Am Steg sitzen und angeln',
  bench: 'Auf die Saunabank setzen',
  ...place,
}
export function prompt(s: Evening, id: Target): string {
  switch (id) {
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
        (s.fuel[id] > 0 ? ' · Holz nachlegen' : ' anzünden') +
        (id === 'kiuas' ? ' · ' + Math.round(s.heat) + ' °C' : '')
      )
    case 'ladle':
      return 'Aufguss · ' + Math.round(s.heat) + ' °C'
    case 'coffee':
      return s.coffee
        ? 'Kaffee trinken'
        : s.brew < brewingTime && s.fuel.pit > 0
          ? 'Kaffee zieht · ' + Math.ceil(brewingTime - s.brew) + ' s'
          : names.coffee
    default:
      return names[id]
  }
}
export type Result = { message?: string; mode?: Mode; effect?: Target }
export function act(s: Evening, id: Target): Result {
  const hint = (message: string) => ({ message })
  const done = (message?: string) => {
    // Keep the lamp in hand in the dark. New supplies still go in the pack.
    if (!s.lamp) {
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
      if (s.wood === maxWood) return hint('Die Arme sind voll. Lege Holz am Feuer nach.')
      s.wood = Math.min(maxWood, s.wood + 2)
      remember(s, 'wood')
      return done(s.wood + ' Scheite · Kamin, Sauna oder Lagerfeuer')
    case 'pit':
    case 'hearth':
    case 'kiuas':
      if (s.fuel[id] > 180) return hint('Das Feuer hat genug Holz.')
      if (!s.wood) return hint('Spalte zuerst Holz am Hackklotz vor der Hütte.')
      s.wood--
      s.fuel[id] += 150
      if (id === 'hearth') remember(s, 'fire')
      return done(id === 'kiuas' ? 'Die Steine heizen auf. Wasser gibt es am Steg.' : place[id] + ' knistert')
    case 'water':
      if (s.water === 3) return hint('Der Eimer ist voll.')
      s.water = 3
      return done('Seewasser für drei Aufgüsse')
    case 'ladle':
      if (!s.water) return hint('Fülle den Eimer am Steg.')
      if (s.heat < hot)
        return hint(
          s.fuel.kiuas
            ? 'Die Steine brauchen noch etwas Zeit. Warte bis 60 °C.'
            : 'Heize zuerst den Saunaofen an.',
        )
      if (s.steam > 4) return hint('Genieße den Dampf.')
      s.water--
      s.steam = 9
      s.heat -= 7
      remember(s, 'steam')
      return done('Löyly · Der Dampf steigt auf')
    case 'coffee':
      if (s.coffee) return act(s, 'sip')
      if (s.brew < brewingTime)
        return hint(
          s.fuel.pit ? 'Lass den Kaffee noch kurz ziehen.' : 'Entfache das Lagerfeuer unter der Kanne.',
        )
      s.brew = 0
      s.coffee = 3
      return done('Heißer Kaffee · F zum Trinken')
    case 'sip':
      if (!s.coffee) return hint('Die Kaffeekanne hängt am Lagerfeuer.')
      s.coffee--
      remember(s, 'coffee')
      return done(s.coffee ? 'Ein warmer Schluck' : 'Der letzte Schluck')
    case 'ladder':
      remember(s, 'swim')
      return { mode: 'dip', effect: id }
    case 'boat':
      remember(s, 'row')
      return { mode: 'float', effect: id }
    case 'pier':
      remember(s, 'sky')
      return { mode: id }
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
    if (s && !Object.hasOwn(s, 'held')) s.held = s.coffee ? 'coffee' : null
    if (
      version !== 1 ||
      !within(s.seconds, 1e9) ||
      !count(s.wood, maxWood) ||
      !count(s.water, 3) ||
      !count(s.coffee, 3) ||
      (s.held !== null && (!['wood', 'water', 'coffee'].includes(s.held) || !s[s.held])) ||
      !count(s.radio, 2) ||
      !within(s.brew, brewingTime) ||
      !within(s.heat, 88) ||
      !within(s.steam, 9) ||
      ![s.fuel.pit, s.fuel.kiuas, s.fuel.hearth].every((x) => within(x, 330)) ||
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
