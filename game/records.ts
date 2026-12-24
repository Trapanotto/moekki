import type { Species } from './fishing.ts'
import { mire } from './region.ts'
import { figures } from './stars.ts'

// What the visitor leaves in the books of the cottage: the catch book, the
// best rides on the snowmobile and the guest book of the lighthouse.
export type Records = {
  // Number of fish and the longest one in centimetres.
  fish: Record<Species, [number, number]>
  // Metres and seconds. Zero means that there is no entry yet.
  jump: number
  lap: number
  log: string[]
  // Day of the last line in the guest book.
  signed: number
  chapter: number
  // Constellations that were picked out of the night sky.
  stars: string[]
}
export const freshRecords = (): Records => ({
  fish: { perch: [0, 0], trout: [0, 0], whitefish: [0, 0] },
  jump: 0,
  lap: 0,
  log: [],
  signed: 0,
  chapter: 0,
  stars: [],
})
const fish: Record<Species, [string, string, string]> = {
  perch: ['Barsch', 'Barsche', 'Dein längster Barsch'],
  trout: ['Forelle', 'Forellen', 'Deine längste Forelle'],
  whitefish: ['Maräne', 'Maränen', 'Deine längste Maräne'],
}
export const kinds = Object.keys(fish) as Species[]
const within = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
export function restoreRecords(raw: unknown): Records {
  const r = freshRecords()
  if (!raw || typeof raw !== 'object') return r
  const x = raw as Partial<Records>
  for (const k of kinds) {
    const entry = x.fish?.[k]
    if (Array.isArray(entry) && Number.isInteger(entry[0]) && within(entry[0], 1, 1e6) && within(entry[1], 1, 200))
      r.fish[k] = [entry[0], entry[1]]
  }
  if (within(x.jump, 0, 200)) r.jump = x.jump
  if (within(x.lap, 1, 1e5)) r.lap = x.lap
  if (Array.isArray(x.log))
    r.log = x.log.filter((v): v is string => typeof v === 'string' && v.length < 90).slice(-8)
  if (Number.isInteger(x.signed) && within(x.signed, 0, 1e6)) r.signed = x.signed
  if (Number.isInteger(x.chapter) && within(x.chapter, 0, 1e6)) r.chapter = x.chapter
  if (Array.isArray(x.stars)) r.stars = figures.map((f) => f.id).filter((id) => x.stars!.includes(id))
  return r
}
// Note a fish on the hook. The answer is a line for the player, if it is
// worth one.
export function landed(r: Records, kind: Species, length: number) {
  const [n, best] = r.fish[kind]
  r.fish[kind] = [n + 1, Math.max(best, length)]
  if (!n) return 'Neu im Fangbuch · ' + fish[kind][0] + ' · ' + length + ' cm'
  if (length > best) return fish[kind][2] + ' · ' + length + ' cm'
}
export const allKinds = (r: Records) => kinds.every((k) => r.fish[k][0] > 0)
export function leapt(r: Records, metres: number) {
  const far = Math.round(metres)
  if (far < 4) return
  if (far <= Math.round(r.jump)) return
  const first = !r.jump
  r.jump = metres
  return (first ? 'Erster Sprung · ' : 'Weitester Sprung · ') + far + ' m'
}
export const stopwatch = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
export function lapped(r: Records, seconds: number, west = true) {
  const best = !r.lap || seconds < r.lap
  const first = !r.lap
  if (best) r.lap = seconds
  return 'Am ' + (west ? 'Westhang' : 'Ostufer') + ' angekommen · ' + (best && !first ? 'Bestzeit ' : '') + stopwatch(seconds)
}
export const guestbook = [
  '1974 · Eis bis zum Steg. Kaffee war gut.',
  '1988 · Drei Tage Sturm, dann Stille.',
  '2011 · Wieder hier. Das Licht brennt noch.',
]
// The book on the table in Kaarna. Walkers have left their lines in it.
const hutbook = [
  '1969 · Der Ofen zieht gut. Holz liegt hinten.',
  '1981 · Mit Skiern vom See herauf. Zwei Stunden, kein Mensch.',
  '1993 · Zwei Nächte Nebel. Wir haben gelesen.',
  '2007 · Nachts ein Fuchs auf der Veranda. Er hatte es nicht eilig.',
  '2016 · Wer das liest: Tee ist in der Dose.',
]
// What you did out here ends up in the hut's book as well.
export const hutlines = (r: Records, notes: readonly string[]) => [
  ...hutbook,
  ...(notes.includes('refuge') ? ['Dieser Winter · Eine Nacht hier geschlafen. Der Ofen zieht immer noch gut.'] : []),
  ...(notes.includes('tea') ? ['Dieser Winter · Die Teedose ist noch halb voll.'] : []),
  ...(r.lap ? ['Dieser Winter · Durch Moor und Wald in ' + stopwatch(r.lap) + '. Wer ist schneller?'] : []),
  ...(r.stars.length ? ['Dieser Winter · Von der Veranda aus ' + (r.stars.length > 1 ? r.stars.length + ' Sternbilder' : 'ein Sternbild') + ' gefunden.'] : []),
]
export const lines = ['Still hier. Genau richtig.', 'Der Kaffee war noch warm.', 'Ich komme wieder.']
// Somebody reads the first entry and leaves a line below it.
export const reply = (r: Records, day: number) =>
  r.signed >= day
    ? []
    : r.log.length === 1
      ? ['Das Licht lasse ich an. A.']
      : r.log.filter((line) => line.startsWith('Tag ')).length === 3 && !r.log.some((line) => line.endsWith('Kaffee mit. A.'))
        ? ['Drei Mal schon. Nächstes Mal bringst du Kaffee mit. A.']
        : []
export function sign(r: Records, day: number, clock: string, frost: number, sky: string, line = '') {
  if (r.signed === day) return false
  r.log.push(...reply(r, day))
  r.signed = day
  r.log.push('Tag ' + day + ' · ' + clock + ' · ' + String(frost).replace('-', '−') + ' °C · ' + sky + (line && ' · ' + line))
  r.log = r.log.slice(-8)
  return true
}
export function summary(r: Records) {
  const lines = []
  const caught = kinds.filter((k) => r.fish[k][0])
  if (caught.length)
    lines.push(
      'Fangbuch   ' +
        caught
          .map((k) => {
            const [n, best] = r.fish[k]
            return n + ' ' + fish[k][n === 1 ? 0 : 1] + ', ' + (n === 1 ? '' : 'bis ') + best + ' cm'
          })
          .join('   ·   '),
    )
  const rides = []
  if (r.jump) rides.push('Weitester Sprung ' + Math.round(r.jump) + ' m')
  if (r.lap) rides.push('Durch Moor und Wald ' + stopwatch(r.lap))
  if (rides.length) lines.push('Schneemobil   ' + rides.join('   ·   '))
  if (r.stars.length)
    lines.push(
      'Sternbilder ' + r.stars.length + ' / ' + figures.length + '   ' +
        figures.filter((f) => r.stars.includes(f.id)).map((f) => f.name.split(' · ')[0]).join(', '),
    )
  return lines.join('\n')
}
// Somebody has kept a constellation in view. True for the first time.
export function charted(r: Records, i: number) {
  const { id } = figures[i]
  if (r.stars.includes(id)) return false
  r.stars.push(id)
  return true
}
export const allStars = (r: Records) => r.stars.length === figures.length

// The long trail from the eastern shore across the mire, behind Kaarna and
// back along the western slope. Either end starts the clock.
export const gates = [
  { x: 58, z: 20, r: 6, name: 'Ostufer' },
  { x: mire.x, z: mire.z, r: 24, name: 'Moor' },
  { x: 6, z: 106, r: 14, name: 'Hinter Kaarna' },
  { x: -54, z: 23, r: 6, name: 'Westhang' },
]
export class Course {
  private next = -1
  private way = 1
  // The end reached last. Leave it once before it can start the clock again,
  // or the way home would count as another ride.
  private home = -1
  time = 0
  // The gate passed in the last update, for a split time on the way.
  split = ''
  // Returns 'start' when the clock begins and the seconds at the far end.
  update(x: number, z: number, speed: number, dt: number): 'start' | number | undefined {
    this.split = ''
    const inside = (i: number) => Math.hypot(x - gates[i].x, z - gates[i].z) < gates[i].r
    const last = gates.length - 1
    // Stopping at the far end opens the gate for a timed way back.
    if (this.home >= 0 && (!inside(this.home) || speed < 1)) this.home = -1
    for (const end of [0, last])
      if (inside(end) && this.next !== end && this.home !== end) {
        this.way = end ? -1 : 1
        this.next = end + this.way
        this.time = 0
        return
      }
    if (this.next < 0) return
    const before = this.time
    if (!before && speed < 3) {
      this.next = -1
      return
    }
    this.time += dt
    if (this.time > 600) return this.reset()
    if (inside(this.next)) {
      if (this.next === (this.way > 0 ? last : 0)) {
        const seconds = this.time
        this.home = this.next
        this.reset()
        return seconds
      }
      this.split = gates[this.next].name
      this.next += this.way
    }
    return before ? undefined : 'start'
  }
  reset() {
    this.next = -1
    this.time = 0
    return undefined
  }
}
