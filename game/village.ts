// Koskela and the three farms: what stands where, who lives there and what
// they say at the door. World drawing, collision, map and labels share this.
import type { FocusTarget, Point } from './grounds.ts'
import { farms, village, type XZ } from './region.ts'

export type Coat = 'red' | 'ochre' | 'cream' | 'blue' | 'green' | 'grey'
export type House = {
  id: string
  x: number
  z: number
  // Width along the front, depth behind it and the height of the eaves.
  w: number
  d: number
  h: number
  // Quarter turns. The front looks south, east, north or west.
  turn: 0 | 1 | 2 | 3
  coat: Coat
  y: number
  pitch?: number
  gable?: 'front'
  sign?: string
  kind?: 'shop' | 'church' | 'barn'
  // Offset of the door from the middle, to the right as seen from outside.
  door: number
  smoke?: boolean
}
const y = village.y
const [niemela, aho, rantala] = farms
export const houses: House[] = [
  { id: 'niemela', x: 119, z: 7.5, w: 9.4, d: 7, h: 3.1, turn: 0, coat: 'red', y: niemela.y, door: 0.4, smoke: true },
  { id: 'niemela-barn', x: 107.6, z: 9, w: 7.6, d: 5.6, h: 2.9, turn: 0, coat: 'grey', y: niemela.y, door: 0, kind: 'barn', pitch: 0.62 },
  { id: 'niemela-sauna', x: 129.4, z: 11.5, w: 4.6, d: 3.8, h: 2.1, turn: 3, coat: 'grey', y: niemela.y, door: 0.6 },
  { id: 'aho', x: -104, z: 52, w: 9, d: 7.2, h: 3.1, turn: 1, coat: 'ochre', y: aho.y, door: -0.6, smoke: true },
  { id: 'aho-barn', x: -103.4, z: 63.6, w: 7, d: 5.4, h: 3, turn: 2, coat: 'red', y: aho.y, door: 0, kind: 'barn', pitch: 0.66 },
  { id: 'rantala', x: 71, z: 4, w: 9.2, d: 6.8, h: 3.1, turn: 0, coat: 'blue', y: rantala.y, door: 0.8, smoke: true },
  { id: 'rantala-barn', x: 81.4, z: 7, w: 5.4, d: 4.6, h: 2.6, turn: 3, coat: 'red', y: rantala.y, door: 0, kind: 'barn' },
  { id: 'maki', x: 180, z: 27.6, w: 9.6, d: 7, h: 3.1, turn: 0, coat: 'red', y, door: -0.7, smoke: true },
  { id: 'shop', x: 195, z: 27, w: 14, d: 8.6, h: 3.7, turn: 0, coat: 'cream', y, door: 0, kind: 'shop', sign: 'KYLÄKAUPPA', pitch: 0.42 },
  { id: 'post', x: 210.6, z: 28, w: 8.6, d: 7, h: 3.2, turn: 0, coat: 'ochre', y, door: 1.2, sign: 'POSTI' },
  { id: 'salo', x: 224, z: 27, w: 8.4, d: 7.4, h: 5.3, turn: 0, coat: 'green', y, door: 0, smoke: true, pitch: 0.7 },
  { id: 'laine', x: 180, z: 52, w: 9.4, d: 7, h: 3.1, turn: 2, coat: 'cream', y, door: 0.7 },
  { id: 'cafe', x: 193.4, z: 51.6, w: 10, d: 7.4, h: 3.6, turn: 2, coat: 'blue', y, door: 0, sign: 'KAHVILA LUMO', smoke: true },
  { id: 'virta', x: 226, z: 51.4, w: 8.4, d: 7, h: 3.1, turn: 2, coat: 'red', y, door: -0.6 },
  { id: 'koski', x: 206.4, z: 62.6, w: 9, d: 7, h: 5.2, turn: 1, coat: 'ochre', y, door: 0, pitch: 0.7 },
  { id: 'heikki', x: 225.6, z: 63.6, w: 8, d: 6.8, h: 3.1, turn: 3, coat: 'grey', y, door: 0.4, smoke: true },
  { id: 'church', x: 243, z: 40, w: 8.4, d: 14, h: 5.4, turn: 3, coat: 'cream', y, door: 0, kind: 'church', gable: 'front', pitch: 0.95 },
]
// The tower stands in front of the nave.
export const tower = 3.6
export const facing = (turn: number) => [Math.sin((turn * Math.PI) / 2), Math.cos((turn * Math.PI) / 2)] as const
export function doorstep(h: House, out = 0.06): XZ {
  const [s, c] = facing(h.turn)
  const front = h.d / 2 + out + (h.kind === 'church' ? tower : 0)
  return [h.x + s * front + c * h.door, h.z + c * front - s * h.door]
}
export const sill = 0.42
// Free ground to the nearest wall. Nothing may grow into a parlour.
export const wallDistance = (x: number, z: number) =>
  Math.min(
    ...houses.map((h) => {
      const [s, c] = facing(h.turn)
      const u = c * (x - h.x) - s * (z - h.z),
        v = s * (x - h.x) + c * (z - h.z) - (h.kind === 'church' ? tower / 2 : 0)
      return Math.hypot(Math.max(0, Math.abs(u) - h.w / 2), Math.max(0, Math.abs(v) - (h.d + (h.kind === 'church' ? tower : 0)) / 2))
    }),
  )
export const tannenbaum = { x: 206, z: 49.5, h: 8.6 }
// Conifers planted between the houses.
export const firs: [number, number, number][] = [
  [tannenbaum.x, tannenbaum.z, tannenbaum.h],
  [187.4, 19.4, 9.2],
  [203.2, 20.2, 7.4],
  [217.4, 21.2, 10.1],
  [186.6, 58.4, 8.3],
  [172.6, 56.4, 6.7],
  [172.4, 24, 8.8],
  [218.8, 50, 5.4],
  [232, 56.8, 9.6],
  [198.8, 66.2, 7.8],
  [213.5, 71, 8.7],
  [233.6, 20.2, 9.9],
  [236, 49.8, 7.2],
  [111.8, 3.2, 8.4],
  [125.6, 3.4, 6.9],
  [-109.8, 58.6, 8.2],
  [64.2, 0.6, 7.7],
]
export const lamps: XZ[] = [
  [170, 40.6],
  [184, 36.2],
  [200, 43.2],
  [204, 36.8],
  [219, 43.1],
  [218.7, 55],
  [229, 36.6],
  [116.4, 15.6],
  [-96.6, 50.2],
  [68.6, 12.4],
]
export const cars: { x: number; z: number; yaw: number; paint: string; body: 'estate' | 'saloon'; post?: XZ }[] = [
  { x: 188.4, z: 34.9, yaw: 1.5, paint: '#7d2f2c', body: 'saloon' },
  { x: 201.6, z: 34.8, yaw: 1.62, paint: '#3d5870', body: 'estate' },
  { x: 219.8, z: 60, yaw: 0.05, paint: '#8c938f', body: 'saloon', post: [220.6, 62.9] },
  { x: 124.6, z: 14.6, yaw: 0.4, paint: '#55633f', body: 'estate', post: [126.4, 17.1] },
]
export const letterbox: XZ = [213.8, 32.9]
export const koskelaSign: XZ = [163, 32.4]

type Call = { label: string; lines: string[]; sound: 'knock' | 'door' | 'bell' | 'post'; warm?: number; note?: string }
export const calls: Record<string, Call> = {
  niemela: {
    label: 'Bei Niemelä anklopfen',
    lines: [
      'Aino Niemelä · „Hyvää joulua! Nimm eine Joulutorttu, sie sind noch warm.“',
      'Aino Niemelä · „Die Straße nach Koskela ist frisch geräumt. Immer nach Osten.“',
      'Aino Niemelä · „Gestern lief ein Fuchs über den Hof. Er wollte bestimmt zu dir.“',
    ],
    sound: 'knock',
    warm: 0.3,
    note: 'niemela',
  },
  aho: {
    label: 'Bei Aho anklopfen',
    lines: [
      'Pekka Aho · „Komm, trink einen Schluck Glögi. Bei dem Frost braucht man das.“',
      'Pekka Aho · „Die Schanze vor dem Hof? Die hat mein Enkel gebaut.“',
      'Pekka Aho · „Birke gibt Wärme, Fichte gibt Funken. Merk dir das für den Kamin.“',
    ],
    sound: 'knock',
    warm: 0.3,
    note: 'aho',
  },
  rantala: {
    label: 'Bei Rantala anklopfen',
    lines: [
      'Helmi Rantala · „Ach, der Besuch vom Seeufer! Hier, ein Stück Karjalanpiirakka.“',
      'Helmi Rantala · „Am Oststeg beißen die Forellen. Sag es keinem weiter.“',
      'Helmi Rantala · „Der Leuchtturm? Weit draußen. Mein Vater ist noch hingerudert.“',
    ],
    sound: 'knock',
    warm: 0.3,
    note: 'rantala',
  },
  shop: {
    label: 'Kyläkauppa öffnen',
    lines: [
      'Marja · „Heute nur noch bis sechs. Brot ist aus, Joulutorttu gibt es genug.“',
      'Marja · „Nimm dir ein Törtchen vom Tisch. An Heiligabend rechne ich nichts mehr ab.“',
    ],
    sound: 'door',
  },
  post: {
    label: 'Eine Karte einwerfen',
    lines: ['Die Karte fällt in den Kasten. Nach den Feiertagen geht sie auf die Reise.'],
    sound: 'post',
    note: 'postcard',
  },
  posti: {
    label: 'Post öffnen',
    lines: ['Timo · „Karten kommen draußen in den gelben Kasten. Ich leere ihn heute noch einmal.“', 'Timo · „Das große Paket da? Für den Leuchtturmwärter. Seit September.“'],
    sound: 'door',
  },
  'niemela-sauna': { label: 'Sauna öffnen', lines: ['Der Kiuas ist noch warm.'], sound: 'door' },
  cafe: {
    label: 'Kahvila Lumo öffnen',
    lines: [
      'Kaffee und eine Korvapuusti am Fenster. Draußen fällt das Licht auf die Dorfstraße.',
      'Noch eine Tasse. In Koskela schenkt man immer nach.',
    ],
    sound: 'door',
    warm: 0.5,
    note: 'cafe',
  },
  church: {
    label: 'Kirche öffnen',
    lines: ['Die Glocke von Koskela klingt weit über den See.'],
    sound: 'bell',
    note: 'bell',
  },
  maki: { label: 'Bei Mäki anklopfen', lines: ['Tuomas Mäki · „Du kommst genau richtig zum Singen. Setz dich dazu.“', 'Tuomas Mäki · „Wenn du eine tiefe Stimme hast, bleib. Uns fehlt der Bass.“'], sound: 'knock' },
  salo: { label: 'Bei Salo anklopfen', lines: ['Kaisa Salo · „Mach die Tür zu, es zieht. Und dann erzähl, wie es am See ist.“', 'Kaisa Salo · „Ich stricke Socken für das halbe Dorf. Welche Größe hast du?“'], sound: 'knock' },
  laine: { label: 'Bei Laine anklopfen', lines: ['Jukka Laine · „Keine Sorge, Musti schläft. Er bellt nur beim Klopfen.“', 'Jukka Laine · „Musti ist vierzehn. Früher ist er bis Kaarna mitgelaufen.“'], sound: 'knock' },
  virta: { label: 'Bei Virta anklopfen', lines: ['Sanna Virta · „Hyvää joulua! Der Schinken braucht noch vier Stunden.“', 'Sanna Virta · „Antti tut geheimnisvoll. Weißt du etwas?“'], sound: 'knock' },
  koski: { label: 'Bei Koski anklopfen', lines: ['Riitta Koski · „Entschuldige den Lärm. Sie warten seit fünf Uhr früh auf Joulupukki.“', 'Riitta Koski · „Bleib auf einen Teller Brei. Wir haben für zwölf gekocht.“'], sound: 'knock' },
  heikki: { label: 'Bei Heikkinen anklopfen', lines: ['Heikki Heikkinen · „Ich war schon in der Sauna. Mich bringt heute keiner mehr vor die Tür.“', 'Heikki Heikkinen · „Hör mal, wie still es ist. Dafür wohne ich hier.“'], sound: 'knock' },
}
const post = houses.find((h) => h.id === 'post')!
export const visits: FocusTarget[] = [...houses, { ...post, id: 'posti' }].flatMap((h) => {
  if (!calls[h.id]) return []
  const [x, z] = h.id === 'post' ? letterbox : doorstep(h)
  const side = h.turn % 2 === 1
  const half: Point = h.id === 'post' ? [0.24, 0.42, 0.24] : side ? [0.1, 1.05, 0.52] : [0.52, 1.05, 0.1]
  return [{ id: 'visit-' + h.id, pos: [x, h.y + (h.id === 'post' ? 1.25 : sill + 1.05), z] as Point, half, range: 3.3 }]
})
export const callAt = (id: string) => (id.startsWith('visit-') ? calls[id.slice(6)] : undefined)
// Name plates on the letterboxes at the end of each lane.
export const plates = [
  ['NIEMELÄ', 114.6, 21.3],
  ['AHO', -91.2, 50.6],
  ['RANTALA', 74.4, 23.6],
] as const
