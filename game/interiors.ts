// What stands inside the houses of the village and who is at home. Walls,
// furniture and people are plain data here. Drawing, collision, the aim of
// the visitor and the tests all read the same plan.
import type { Box, FocusTarget, Grounds, Point } from './grounds.ts'
import { facing, houses, sill, tower, visits, type House } from './village.ts'
import { lights } from './graveyard.ts'
import type { XZ } from './region.ts'

export const thick = 0.16
export type Room = { u0: number; u1: number; v0: number; v1: number; top: number }
export type Piece = {
  kind: string
  u: number
  v: number
  w: number
  d: number
  h: number
  // Quarter turns of the piece. Its own front looks along +v.
  r?: number
  // Rugs, lamps and pictures are in nobody's way.
  free?: boolean
  // How high it hangs above the floor.
  y?: number
}
export type Look = {
  build: 'man' | 'woman' | 'child'
  hair: 'short' | 'bun' | 'bob' | 'bald' | 'hat' | 'cap'
  beard?: boolean | 'long'
  // The coat, belt and sack of Joulupukki.
  sack?: boolean
  // Short hair under a hat.
  crop?: boolean
  // A paper crown over the hat, in this foil.
  crown?: string
  tint: string
  skin?: string
  top: string
  accent: string
  legs: string
  wear?: 'skirt' | 'coat' | 'robe'
  size?: number
  glasses?: boolean
}
export type Pose = 'stand' | 'push' | 'bear' | 'clasp' | 'sit' | 'mug' | 'table'
export type Person = { name: string; look: Look; u: number; v: number; yaw: number; pose: Pose; seat?: number; lines?: string[] }
export type Thing = { id: string; label: string; u: number; v: number; y: number; half: Point }
export type Plan = {
  house: House
  rooms: Room[]
  pieces: Piece[]
  people: Person[]
  things: Thing[]
  lights: Point[]
  door: { u: number; v: number; wide: number }
  style: 'home' | 'shop' | 'post' | 'cafe' | 'church' | 'sauna'
  // Mirrored rooms keep the neighbours from living in the same flat.
  side: 1 | -1
}

const grey = '#a9a39a',
  blond = '#b98d52',
  brown = '#4a3021',
  dark = '#241a16',
  ginger = '#8c4a22'
const wool = (top: string, accent: string, legs = '#2b303a') => ({ top, accent, legs })
type Guest = Omit<Person, 'u' | 'v' | 'yaw' | 'pose'> & { at: 'stand' | 'bench' | 'chair' | 'sofa' | 'sofa2' }
const families: Record<string, Guest[]> = {
  niemela: [
    { name: 'Aino', at: 'stand', look: { build: 'woman', hair: 'bun', tint: grey, ...wool('#8c2f2b', '#efe6d2', '#3a3d46'), wear: 'skirt', glasses: true } },
    { name: 'Eero', at: 'chair', look: { build: 'man', hair: 'bald', beard: true, tint: '#c9c4ba', ...wool('#3c4c5e', '#d9d2bf') }, lines: ['Eero Niemelä · „Setz dich ruhig. Der Ofen hält bis morgen früh.“', 'Eero Niemelä · „Das Moor friert dieses Jahr gut durch.“'] },
  ],
  aho: [
    { name: 'Pekka', at: 'stand', look: { build: 'man', hair: 'short', beard: true, tint: '#8f8a82', ...wool('#46553c', '#e2d8bd', '#3b332c') } },
    { name: 'Onni', at: 'bench', look: { build: 'child', hair: 'short', tint: blond, ...wool('#b0742c', '#f0e6cf') }, lines: ['Onni · „Bist du schon über meine Schanze gefahren? Wie weit?“', 'Onni · „Opa sagt, Joulupukki kommt mit dem Schneemobil.“'] },
  ],
  rantala: [
    { name: 'Helmi', at: 'stand', look: { build: 'woman', hair: 'bob', tint: '#d6d0c6', ...wool('#4d6a86', '#f3ecdb', '#55494a'), wear: 'skirt', size: 0.95 } },
  ],
  maki: [
    { name: 'Tuomas', at: 'stand', look: { build: 'man', hair: 'short', tint: brown, ...wool('#7c2a28', '#eadfc8') } },
    { name: 'Liisa', at: 'sofa', look: { build: 'woman', hair: 'bob', tint: ginger, ...wool('#31574f', '#eadfc8') }, lines: ['Liisa Mäki · „Wir singen gerade. Kennst du ‚Maa on niin kaunis‘?“'] },
    { name: 'Veera', at: 'bench', look: { build: 'child', hair: 'bob', tint: blond, ...wool('#a83a4a', '#fff0da') }, lines: ['Veera · „Ich singe die zweite Stimme. Die ist schwerer.“'] },
  ],
  salo: [
    { name: 'Kaisa', at: 'chair', look: { build: 'woman', hair: 'bun', tint: dark, ...wool('#c2a978', '#7c2f28') } },
  ],
  laine: [
    { name: 'Jukka', at: 'stand', look: { build: 'man', hair: 'cap', tint: brown, beard: true, ...wool('#5d4a3a', '#d8c7a4') } },
  ],
  virta: [
    { name: 'Sanna', at: 'stand', look: { build: 'woman', hair: 'bob', tint: blond, ...wool('#873a55', '#f3e2cf') } },
    { name: 'Antti', at: 'sofa', look: { build: 'man', hair: 'short', tint: blond, ...wool('#39536b', '#e6dcc4') }, lines: ['Antti Virta · „Pst. Unter dem Baum liegt etwas für Sanna.“'] },
  ],
  koski: [
    { name: 'Riitta', at: 'stand', look: { build: 'woman', hair: 'bun', tint: ginger, ...wool('#2f5a46', '#f0e4c8', '#4a3a38'), wear: 'skirt' } },
    { name: 'Elias', at: 'bench', look: { build: 'child', hair: 'short', tint: ginger, ...wool('#2f5a7a', '#f4ead2') }, lines: ['Elias · „Du bist gar nicht Joulupukki. Der hat einen längeren Bart!“'] },
    { name: 'Aada', at: 'sofa', look: { build: 'child', hair: 'bob', tint: ginger, ...wool('#b2413a', '#fff0da'), size: 0.9 }, lines: ['Aada · „Wir haben Brei mit einer Mandel. Wer sie findet, darf sich etwas wünschen.“'] },
  ],
  heikki: [
    { name: 'Heikki', at: 'chair', look: { build: 'man', hair: 'bald', beard: true, tint: '#bdb7ac', ...wool('#e6dfd0', '#8f3a30', '#5d5a58') } },
  ],
}

function home(h: House): Omit<Plan, 'house' | 'door' | 'style' | 'side'> {
  const m = side(h)
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick
  const table = { u: -m * (hw - 1.45), v: 0.85 }
  const sofaV = -0.55,
    chair = { u: m * (hw - 1.75), v: 1.05 }
  const pieces: Piece[] = [
    { kind: 'oven', u: -m * 0.1, v: -hd + 0.52, w: 1.7, d: 1.04, h: 2.15 },
    { kind: 'counter', u: (m * (hw + 1.1)) / 2, v: -hd + 0.31, w: hw - 1.1, d: 0.62, h: 0.84 },
    { kind: 'cupboard', u: -m * (hw - 0.47), v: -hd + 0.27, w: 0.9, d: 0.5, h: 1.95 },
    { kind: 'table', ...table, w: 1.75, d: 0.82, h: 0.74 },
    { kind: 'bench', u: table.u, v: table.v - 0.66, w: 1.6, d: 0.3, h: 0.45 },
    { kind: 'bench', u: table.u, v: table.v + 0.66, w: 1.6, d: 0.3, h: 0.45 },
    { kind: 'sofa', u: m * (hw - 0.45), v: sofaV, w: 1.9, d: 0.84, h: 0.8, r: m > 0 ? 3 : 1 },
    { kind: 'rocker', ...chair, w: 0.62, d: 0.8, h: 1.1, r: m > 0 ? 3 : 1 },
    { kind: 'tree', u: m * (hw - 0.62), v: hd - 0.62, w: 0.7, d: 0.7, h: 1.95 },
    { kind: 'runner', u: h.door * 0.5, v: 0.55, w: 0.78, d: 2 * hd - 2.1, h: 0.012, free: true },
    { kind: 'rug', u: chair.u, v: chair.v, w: 1.7, d: 1.3, h: 0.012, free: true },
    { kind: 'clock', u: -m * (hw - 0.02), v: 0.2, w: 0.34, d: 0.05, h: 0.5, r: m > 0 ? 1 : 3, y: 1.62, free: true },
    { kind: 'picture', u: m * (hw - 0.02), v: -0.55, w: 0.72, d: 0.03, h: 0.5, r: m > 0 ? 3 : 1, y: 1.6, free: true },
    { kind: 'hooks', u: h.door - m * 1.35, v: hd - 0.03, w: 1, d: 0.2, h: 0.3, r: 2, y: 1.6, free: true },
    { kind: 'lamp', u: table.u, v: table.v, w: 0.4, d: 0.4, h: 0.3, y: 1.9, free: true },
  ]
  const spots = {
    stand: { u: -m * 0.85, v: -hd + 1.75, yaw: m * 0.25, pose: 'clasp' as Pose },
    bench: { u: table.u + m * 0.2, v: table.v - 0.66, yaw: 0, pose: 'table' as Pose, seat: 0.46 },
    chair: { u: chair.u, v: chair.v, yaw: m > 0 ? -1.571 : 1.571, pose: 'mug' as Pose, seat: 0.46 },
    sofa: { u: m * (hw - 0.55), v: sofaV - 0.4, yaw: m > 0 ? -1.571 : 1.571, pose: 'sit' as Pose, seat: 0.46 },
    sofa2: { u: m * (hw - 0.55), v: sofaV + 0.4, yaw: m > 0 ? -1.571 : 1.571, pose: 'sit' as Pose, seat: 0.46 },
  }
  const people = (families[h.id] ?? []).map(({ at, ...p }) => ({ ...p, ...spots[at] }))
  if (h.id === 'laine') pieces.push({ kind: 'dog', u: h.door * 0.5 + m * 0.75, v: -0.9, w: 0.5, d: 0.85, h: 0.35 })
  return {
    rooms: [{ u0: -hw, u1: hw, v0: -hd, v1: hd, top: 2.5 }],
    pieces,
    people,
    things: [],
    lights: [
      [table.u, 2.03, table.v],
      [m * 1.3, 2.1, -0.3],
    ],
  }
}
const side = (h: House): 1 | -1 => (h.door < 0 || h.id === 'koski' || h.id === 'heikki' ? -1 : 1)

function shop(h: House): ReturnType<typeof home> {
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick
  const pieces: Piece[] = [
    { kind: 'till', u: 3.5, v: 0.6, w: 2.6, d: 0.75, h: 0.95 },
    { kind: 'fridge', u: hw - 0.42, v: -1.9, w: 1.5, d: 0.75, h: 1.95, r: 3 },
    { kind: 'sweets', u: -2.4, v: 2.5, w: 1.5, d: 0.8, h: 0.72 },
    { kind: 'baskets', u: 1.75, v: hd - 0.4, w: 0.55, d: 0.4, h: 0.5 },
    { kind: 'tree', u: -hw + 0.7, v: hd - 0.7, w: 0.75, d: 0.75, h: 2 },
    { kind: 'mat', u: 0, v: hd - 0.7, w: 1.6, d: 1, h: 0.01, free: true },
    { kind: 'lamp', u: 3.5, v: 0.6, w: 0.4, d: 0.4, h: 0.3, y: 2, free: true },
    { kind: 'lamp', u: -2.6, v: 0.2, w: 0.4, d: 0.4, h: 0.3, y: 2, free: true },
  ]
  for (let i = 0; i < 6; i++) pieces.push({ kind: 'shelf', u: -5.3 + i * 2.12, v: -hd + 0.24, w: 2.06, d: 0.46, h: 2.05 })
  for (const v of [-1.35, 0.55]) pieces.push({ kind: 'island', u: -3.6, v, w: 3.3, d: 0.7, h: 1.45 })
  return {
    rooms: [{ u0: -hw, u1: hw, v0: -hd, v1: hd, top: 2.75 }],
    pieces,
    people: [
      { name: 'Marja', look: { build: 'woman', hair: 'bun', tint: brown, ...wool('#5b2f3f', '#eadcc0'), glasses: true }, u: 3.4, v: -0.25, yaw: -0.2, pose: 'clasp' },
    ],
    things: [{ id: 'sweets', label: 'Einen Joulutorttu nehmen', u: -2.4, v: 2.5, y: 0.82, half: [0.55, 0.16, 0.3] }],
    lights: [
      [3.5, 2.05, 0.9],
      [-2.6, 2.1, 0.2],
    ],
  }
}
function post(h: House): ReturnType<typeof home> {
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick
  return {
    rooms: [{ u0: -hw, u1: hw, v0: -hd, v1: hd, top: 2.5 }],
    pieces: [
      { kind: 'till', u: -0.75, v: -0.75, w: 4.2, d: 0.7, h: 1.02 },
      { kind: 'pigeonholes', u: 0, v: -hd + 0.2, w: 2.7, d: 0.38, h: 2 },
      { kind: 'parcels', u: -hw + 0.6, v: -hd + 0.6, w: 1.1, d: 1.1, h: 1.1 },
      { kind: 'desk', u: -hw + 0.32, v: 1.5, w: 1.3, d: 0.62, h: 0.98, r: 1 },
      { kind: 'parcels', u: hw - 0.5, v: 0.4, w: 0.9, d: 0.9, h: 0.8 },
      { kind: 'mat', u: h.door, v: hd - 0.7, w: 1.3, d: 0.9, h: 0.01, free: true },
      { kind: 'clock', u: hw - 0.02, v: 0.3, w: 0.34, d: 0.05, h: 0.5, r: 3, y: 1.7, free: true },
      { kind: 'lamp', u: -0.75, v: -0.5, w: 0.4, d: 0.4, h: 0.3, y: 1.85, free: true },
    ],
    people: [{ name: 'Timo', look: { build: 'man', hair: 'cap', tint: dark, ...wool('#26466b', '#d9952b') }, u: -0.6, v: -1.55, yaw: 0.15, pose: 'clasp' }],
    things: [],
    lights: [
      [-0.75, 1.95, -0.2],
      [1.6, 2.1, 1.3],
    ],
  }
}
function cafe(h: House): ReturnType<typeof home> {
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick
  const pieces: Piece[] = [
    { kind: 'bar', u: 0, v: -hd + 1.55, w: 3.6, d: 0.7, h: 1.05 },
    { kind: 'backbar', u: 0, v: -hd + 0.2, w: 2.5, d: 0.38, h: 2 },
    { kind: 'tree', u: 2.4, v: hd - 0.55, w: 0.65, d: 0.65, h: 1.75 },
    { kind: 'runner', u: 0, v: 1.3, w: 0.9, d: 3, h: 0.012, free: true },
    { kind: 'lamp', u: 0, v: -hd + 1.5, w: 0.4, d: 0.4, h: 0.3, y: 1.8, free: true },
    { kind: 'garland', u: 0, v: 0, w: 2 * hw, d: 2 * hd, h: 0.1, y: 2.3, free: true },
  ]
  const tables: XZ[] = [
    [-3.5, 1.65],
    [3.75, 0.9],
    [-3.6, -0.75],
    [3.7, -1.5],
  ]
  for (const [u, v] of tables) {
    pieces.push({ kind: 'round', u, v, w: 0.78, d: 0.78, h: 0.74 })
    for (const s of [-1, 1]) pieces.push({ kind: 'chair', u: u + s * 0.68, v, w: 0.42, d: 0.42, h: 0.9, r: s > 0 ? 3 : 1 })
    pieces.push({ kind: 'lamp', u, v, w: 0.3, d: 0.3, h: 0.25, y: 1.88, free: true })
  }
  const seated = (n: number, s: number) => ({ u: tables[n][0] + s * 0.66, v: tables[n][1], yaw: s > 0 ? -1.571 : 1.571, seat: 0.47 })
  return {
    rooms: [{ u0: -hw, u1: hw, v0: -hd, v1: hd, top: 2.6 }],
    pieces,
    people: [
      { name: 'Lumi', look: { build: 'woman', hair: 'bun', tint: blond, ...wool('#a99a80', '#8d3128') }, u: 0.25, v: -hd + 0.82, yaw: 0, pose: 'clasp', lines: ['Lumi · „Willkommen im Lumo! Kaffee steht am Tresen, die Korvapuusti sind von heute.“', 'Lumi · „Setz dich ans Fenster. Dort sieht man die Tanne am besten.“'] },
      { name: 'Olavi', look: { build: 'man', hair: 'hat', beard: true, tint: '#b5aea2', ...wool('#4b4238', '#c9b48a') }, ...seated(0, -1), pose: 'mug', lines: ['Olavi · „Ich sitze hier seit zwei. Der Kuchen ist schuld.“', 'Olavi · „Früher fuhr im Winter ein Bus über das Eis.“'] },
      { name: 'Irma', look: { build: 'woman', hair: 'bob', tint: grey, ...wool('#6b3b57', '#eadfc8') }, ...seated(0, 1), pose: 'table', lines: ['Irma · „Um sechs läuten wir den Weihnachtsfrieden ein. Komm doch in die Kirche.“'] },
      { name: 'Mikael', look: { build: 'man', hair: 'short', tint: dark, ...wool('#2e4a43', '#d6c8a2'), glasses: true }, ...seated(3, 1), pose: 'mug', lines: ['Mikael · „Ich warte auf das Nordlicht. Mit Kaffee wartet es sich besser.“'] },
    ],
    things: [{ id: 'coffee', label: 'Kaffee und Korvapuusti bestellen', u: 0.9, v: -hd + 1.62, y: 1.14, half: [0.6, 0.2, 0.3] }],
    lights: [
      [0, 1.95, -hd + 1.95],
      [-3.5, 1.96, 0.6],
      [3.7, 1.96, -0.2],
    ],
  }
}
function church(h: House): ReturnType<typeof home> {
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick,
    t = tower / 2 - thick,
    face = h.d / 2
  const pieces: Piece[] = [
    { kind: 'altar', u: 0, v: -hd + 1.2, w: 2.2, d: 0.8, h: 0.98 },
    { kind: 'altarpiece', u: 0, v: -hd + 0.12, w: 2.4, d: 0.2, h: 3.4 },
    { kind: 'pulpit', u: -2.75, v: -4.35, w: 1.05, d: 1.05, h: 1.7 },
    { kind: 'candles', u: 2.6, v: -4.3, w: 0.95, d: 0.5, h: 0.95 },
    { kind: 'organ', u: 3.45, v: -5.9, w: 1.1, d: 0.8, h: 2.5, r: 3 },
    { kind: 'runner', u: 0, v: 0.4, w: 1.1, d: 11, h: 0.012, free: true },
  ]
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) pieces.push({ kind: 'pew', u: s * 2.42, v: 4.6 - i * 1.28, w: 2.9, d: 0.5, h: 0.95, r: 2 })
  for (const v of [3.4, -0.4, -4]) pieces.push({ kind: 'chandelier', u: 0, v, w: 1.1, d: 1.1, h: 0.5, y: 2.75, free: true })
  const pew = (row: number, u: number) => ({ u, v: 4.6 - row * 1.28, yaw: Math.PI, pose: 'sit' as Pose, seat: 0.47 })
  return {
    rooms: [
      { u0: -hw, u1: hw, v0: -hd, v1: hd, top: 5.1 },
      { u0: -t, u1: t, v0: face + thick, v1: face + tower - thick, top: 3.3 },
    ],
    pieces,
    people: [
      { name: 'Pfarrerin Salmi', look: { build: 'woman', hair: 'bob', tint: '#7a6a58', ...wool('#1c1c20', '#f4f1e8', '#1c1c20'), wear: 'robe', glasses: true }, u: 0.1, v: -4.3, yaw: 0, pose: 'clasp', lines: ['Pfarrerin Salmi · „Willkommen. Setz dich, wohin du magst. Heute hat jeder hier einen Platz.“', 'Pfarrerin Salmi · „Drüben brennen Kerzen für die, die weit weg sind. Nimm ruhig eine.“'] },
      { name: 'Kirsti', look: { build: 'woman', hair: 'bob', tint: grey, ...wool('#49524a', '#d9cfb8') }, ...pew(4, -1.6), lines: ['Kirsti · „Leise. Gleich fängt es an.“'] },
      { name: 'Paavo', look: { build: 'man', hair: 'bald', tint: grey, ...wool('#2d3140', '#b8ad94') }, ...pew(4, -2.35), lines: ['Paavo · „Vierundsiebzig Weihnachten, und immer dieselbe Bank.“'] },
      { name: 'Hanna', look: { build: 'woman', hair: 'bun', tint: brown, ...wool('#7a4030', '#ecdfc6') }, ...pew(3, 1.7), lines: ['Hanna · „Die Glocke hängt seit 1888. Zieh vorne im Turm am Seil.“'] },
      { name: 'Ilona', look: { build: 'child', hair: 'bob', tint: brown, ...wool('#8f5c86', '#fff0da') }, ...pew(3, 2.4), lines: ['Ilona · „Darf ich nachher auch läuten?“'] },
    ],
    things: [
      { id: 'rope', label: 'Am Glockenseil ziehen', u: 0.95, v: face + tower / 2, y: 1.35, half: [0.14, 0.75, 0.14] },
      { id: 'organ', label: 'Die Orgel spielen', u: 3.1, v: -5.9, y: 1.1, half: [0.3, 0.45, 0.6] },
      { id: 'candle', label: 'Eine Kerze anzünden', u: 2.6, v: -4.3, y: 1.02, half: [0.46, 0.22, 0.26] },
    ],
    lights: [
      [0, 2.95, 2.4],
      [0, 2.95, -3.4],
      [0, 2.7, face + tower / 2],
    ],
  }
}
function steam(h: House): ReturnType<typeof home> {
  const hw = h.w / 2 - thick,
    hd = h.d / 2 - thick
  return {
    rooms: [{ u0: -hw, u1: hw, v0: -hd, v1: hd, top: 1.95 }],
    pieces: [
      { kind: 'lauteet', u: -hw + 0.62, v: 0, w: 2 * hd, d: 1.2, h: 0.86, r: 1 },
      { kind: 'kiuas', u: hw - 0.45, v: -hd + 0.45, w: 0.6, d: 0.6, h: 0.9 },
      { kind: 'bucket', u: hw - 0.5, v: 0.1, w: 0.32, d: 0.32, h: 0.3 },
    ],
    people: [],
    things: [],
    lights: [[0.2, 1.6, 0]],
  }
}

export const enterable = houses.filter((h) => h.kind !== 'barn')
const styles: Record<string, Plan['style']> = { shop: 'shop', post: 'post', cafe: 'cafe', church: 'church', 'niemela-sauna': 'sauna' }
const makers = { home, shop, post, cafe, church, sauna: steam }
export const plans = new Map<string, Plan>(
  enterable.map((h) => {
    const style = styles[h.id] ?? 'home'
    const wide = h.kind === 'church' || h.kind === 'shop' ? 1.5 : 1
    return [
      h.id,
      { house: h, style, side: side(h), door: { u: h.door, v: h.d / 2 + (h.kind === 'church' ? tower : 0), wide }, ...makers[style](h) },
    ]
  }),
)

// From the frame of a house to the map and back.
export function outward(h: House, u: number, v: number): XZ {
  const [s, c] = facing(h.turn)
  return [h.x + s * v + c * u, h.z + c * v - s * u]
}
export function inward(h: House, x: number, z: number): XZ {
  const [s, c] = facing(h.turn)
  const dx = x - h.x,
    dz = z - h.z
  return [c * dx - s * dz, s * dx + c * dz]
}
const cells = new Map<number, Plan[]>()
for (const plan of plans.values()) {
  const { x, z } = plan.house
  for (let i = Math.floor((x - 13) / 8); i <= Math.floor((x + 13) / 8); i++)
    for (let j = Math.floor((z - 13) / 8); j <= Math.floor((z + 13) / 8); j++) {
      const k = i + j * 256
      cells.set(k, [...(cells.get(k) ?? []), plan])
    }
}
const near = (x: number, z: number) => cells.get(Math.floor(x / 8) + Math.floor(z / 8) * 256)
const passage = 0.8
// The house around a point, including the thickness of its walls.
export function houseAt(x: number, z: number): Plan | undefined {
  for (const plan of near(x, z) ?? []) {
    const { house: h } = plan
    const [u, v] = inward(h, x, z)
    if (Math.abs(u) < h.w / 2 && Math.abs(v) < h.d / 2) return plan
    if (h.kind === 'church' && Math.abs(u) < tower / 2 && v >= h.d / 2 && v < h.d / 2 + tower) return plan
  }
}
// Boards underfoot: the rooms, the landing outside the door and one step.
export function boards(x: number, z: number): number | undefined {
  for (const plan of near(x, z) ?? []) {
    const { house: h, door } = plan
    const [u, v] = inward(h, x, z)
    const out = v - door.v
    if (Math.abs(u) < h.w / 2 && Math.abs(v) < h.d / 2) return h.y + sill
    if (h.kind === 'church' && Math.abs(u) < tower / 2 && v >= h.d / 2 && out < 0) return h.y + sill
    if (out >= 0 && out < 1.3 && Math.abs(u - door.u) < (door.wide + 1) / 2) return h.y + sill - 0.03
    if (out >= 1.3 && out < 1.62 && Math.abs(u - door.u) < (door.wide + 0.7) / 2) return h.y + sill - 0.22
  }
}

// One front door stands open at a time. Its box vanishes with the leaf.
export const visiting: { open?: string } = {}
const leaves = new Map<string, { box: Box; w: number; d: number }[]>()
// Who is speaking, and for how much longer.
export const chat = { id: '', left: 0, hymn: false, choir: false }
// The post office has a letterbox in the street and a door.
export const houseOf = (visit: string) => {
  const id = visit.replace(/^visit-/, '')
  return id === 'posti' ? 'post' : id === 'post' ? '' : id
}
// An open leaf is aimed at where it stands, along the wall inside.
function aimDoor(id: string, open: boolean) {
  const plan = plans.get(id),
    target = visits.find((v) => houseOf(v.id) === id)
  if (!plan || !target) return
  const { house: h, door } = plan
  const size = door.wide > 1.2 ? door.wide / 2 : door.wide
  const [x, z] = open ? outward(h, door.u - door.wide / 2 - 0.03, door.v - 0.1 - size / 2) : outward(h, door.u, door.v - 0.02)
  Object.assign(target.pos, [x, h.y + sill + 1.05, z])
  const across = open !== (h.turn % 2 === 1)
  target.half = across ? [0.09, 1.04, open ? size / 2 : door.wide / 2] : [open ? size / 2 : door.wide / 2, 1.04, 0.09]
  target.range = open ? 2 : 3
}
export function swing(id: string | undefined) {
  for (const set of leaves.get(visiting.open ?? '') ?? []) Object.assign(set.box, { w: set.w, d: set.d })
  if (visiting.open) aimDoor(visiting.open, false)
  visiting.open = id
  if (id) aimDoor(id, true)
  for (const { box } of leaves.get(id ?? '') ?? []) box.w = box.d = -1
}
export function obstruct(grounds: Grounds, plan: Plan) {
  const { house: h, door, pieces, people } = plan
  const flip = h.turn % 2 === 1
  const put = (u: number, v: number, w: number, d: number, low = false) => {
    const [x, z] = outward(h, u, v)
    return grounds.scatter(x, z, flip ? d : w, flip ? w : d, low)
  }
  const t = thick
  // A wall along the front or the back, with a gap.
  const split = (u0: number, u1: number, v: number, gap: number, wide: number) => {
    put((u0 + gap - wide / 2) / 2, v, gap - wide / 2 - u0, t)
    put((u1 + gap + wide / 2) / 2, v, u1 - gap - wide / 2, t)
  }
  put(0, -h.d / 2 + t / 2, h.w, t)
  for (const s of [-1, 1]) put(s * (h.w / 2 - t / 2), 0, t, h.d)
  if (h.kind === 'church') {
    split(-h.w / 2, h.w / 2, h.d / 2, 0, 2 * passage)
    for (const s of [-1, 1]) put(s * (tower / 2 - t / 2), h.d / 2 + tower / 2, t, tower)
    split(-tower / 2, tower / 2, door.v - t / 2, door.u, door.wide)
  } else split(-h.w / 2, h.w / 2, door.v - t / 2, door.u, door.wide)
  const box = put(door.u, door.v - t / 2, door.wide, t)
  const set = leaves.get(h.id) ?? []
  set.push({ box, w: box.w, d: box.d })
  leaves.set(h.id, set)
  if (visiting.open === h.id) box.w = box.d = -1
  for (const s of [-1, 1]) put(door.u + s * (door.wide / 2 + 0.42), door.v + 1.16, 0.12, 0.12).post = true
  for (const p of pieces) {
    if (p.free) continue
    const turned = (p.r ?? 0) % 2 === 1
    put(p.u, p.v, turned ? p.d : p.w, turned ? p.w : p.d)
  }
  for (const p of people) if (!p.seat) put(p.u, p.v, 0.78, 0.74)
}

const aim = (h: House, u: number, v: number, y: number): Point => {
  const [x, z] = outward(h, u, v)
  return [x, h.y + sill + y, z]
}
// Things to aim at from within a house.
const inner = new Map<string, FocusTarget[]>()
for (const { house: h, people, things } of plans.values()) {
  const flip = h.turn % 2 === 1
  inner.set(h.id, [
    ...people.map((p, i) => {
      const tall = (p.look.build === 'child' ? 1.15 : 1.68) * (p.look.size ?? 1)
      const top = p.seat ? p.seat + tall * 0.52 : tall
      return { id: `guest-${h.id}-${i}`, pos: aim(h, p.u, p.v, top - 0.42), half: [0.25, 0.44, 0.25] as Point, range: 2.9 }
    }),
    ...things.map((t) => ({
      id: `thing-${t.id}`,
      pos: aim(h, t.u, t.v, t.y),
      half: (flip ? [t.half[2], t.half[1], t.half[0]] : t.half) as Point,
      range: 2.4,
    })),
  ])
}
export const within = (id: string | undefined) => inner.get(id ?? '') ?? []
// Out in the street: a family at the tree and somebody on the way home.
type Passer = { name: string; look: Look; pose?: Pose; path: XZ[]; yaw?: number; box?: boolean; hours?: [number, number]; choir?: boolean; lines: string[] }
export const street: Passer[] = [
  {
    name: 'Matti',
    look: { build: 'man', hair: 'hat', beard: true, tint: '#6e4a2c', ...wool('#2d4a63', '#c5402f', '#23262d'), wear: 'coat' },
    path: [
      [174, 41.2],
      [212.5, 41.2],
    ],
    lines: ['Matti · „Hyvää joulua! Ich bringe nur noch die Milch nach Hause.“', 'Matti · „Achtzehn Grad unter null. Ein guter Abend zum Gehen.“'],
  },
  {
    name: 'Satu',
    look: { build: 'woman', hair: 'hat', tint: '#b98d52', ...wool('#7b2f3c', '#f0e4cf', '#2b2a30'), wear: 'coat' },
    path: [[208.9, 46.6]],
    yaw: -0.7,
    lines: ['Satu · „Den Baum haben wir gestern geschmückt. Hundertfünfzig Lichter, ich habe sie gezählt.“'],
  },
  {
    name: 'Niilo',
    look: { build: 'child', hair: 'hat', crop: true, tint: '#b98d52', ...wool('#c08a2d', '#2d4a63', '#2a3a4d'), wear: 'coat' },
    path: [[208.0, 46.1]],
    yaw: -0.5,
    lines: ['Niilo · „Oben auf dem Baum ist ein Stern. Siehst du ihn?“'],
  },
  {
    name: 'Joulupukki',
    look: { build: 'man', hair: 'hat', beard: 'long', tint: '#e9e5dc', ...wool('#9c1f1c', '#f3eee2', '#2a2320'), wear: 'coat', size: 1.05, sack: true },
    path: [
      [231, 38.6],
      [177, 38.6],
    ],
    hours: [16, 23],
    lines: [
      'Joulupukki · „Onko täällä kilttejä lapsia? Gibt es hier brave Kinder?“',
      'Joulupukki · „Vom Korvatunturi bis hierher sind es zwei Tage. Die Rentiere ruhen sich am Waldrand aus.“',
      'Joulupukki · „Zwölf Häuser noch. Und in jedem steht ein Teller Brei.“',
    ],
  },
  {
    name: 'Eeva',
    look: { build: 'woman', hair: 'hat', tint: '#c9c4ba', ...wool('#3c4a44', '#d9cdb2', '#26272c'), wear: 'coat' },
    path: [[244.9, 24.7]],
    yaw: 1.42,
    lines: [
      'Eeva · „An Heiligabend kommen wir zuerst hierher. Gegessen wird danach.“',
      'Eeva · „Der große Stein ist für die, die anderswo liegen. Meine Großeltern sind in Viipuri geblieben.“',
      'Eeva · „Nimm ruhig eine Kerze aus dem Korb. Hier fragt niemand, für wen.“',
    ],
  },
  {
    name: 'Oona',
    look: { build: 'child', hair: 'hat', tint: '#a8763f', ...wool('#a33b52', '#f3e8d2', '#2c3550'), wear: 'coat' },
    path: [[244.85, 26.15]],
    yaw: 1.7,
    lines: [
      'Oona · „Ich habe alle Kerzen gezählt! Es sind ' + lights + '. Mummo sagt, das stimmt.“',
      'Oona · „Man muss leise sein. Aber traurig muss man nicht sein, sagt Mummo.“',
    ],
  },
  {
    name: 'Reino',
    look: { build: 'man', hair: 'hat', tint: '#bcb4a6', ...wool('#4a4f45', '#c98a2c', '#24262b'), wear: 'coat' },
    pose: 'push',
    path: [
      [231.5, 43.2],
      [216, 43.2],
      [216, 44.3],
      [231.5, 44.3],
    ],
    lines: [
      'Reino · „Der Vorplatz muss frei sein, bevor die Glocken läuten. Es schneit schneller, als ich schiebe.“',
      'Reino · „Mit der Lumikola trägt man nichts, man schiebt nur. Der Rücken dankt es.“',
      'Reino · „Seit neunzehnhundertachtundsiebzig bin ich hier der Küster. Schnee lag jedes Jahr.“',
    ],
  },
  // Four star singers in front of the café.
  ...(
    [
      ['Eetu', 196.95, 45.35, '#6e4a2c', ['#7a2230', '#e8d9b4'], '#d8a53a', true],
      ['Väinö', 197.65, 45.1, '#c9a164', ['#294a6e', '#e9e2cf'], '#c9ccd2', true],
      ['Pihla', 198.4, 45.1, '#a8763f', ['#2f5a45', '#eadfc2'], '#d8a53a', false],
      ['Aleksi', 199.1, 45.35, '#4a3021', ['#8a5a22', '#efe4c8'], '#b8433a', true],
    ] as const
  ).map(
    ([name, x, z, tint, [top, accent], crown, crop], i): Passer => ({
      name,
      look: { build: 'child', hair: 'cap', crop, crown, tint, ...wool(top, accent, '#2b2f3a'), wear: 'coat', size: [1.08, 1, 0.96, 1.04][i] },
      pose: i === 1 ? 'bear' : 'stand',
      path: [[x, z]],
      yaw: Math.PI + [0.28, 0.08, -0.08, -0.28][i],
      hours: [16, 22],
      choir: true,
      lines: [name + ' · „Saako laulaa? Dürfen wir singen?“'],
    }),
  ),
]
export const streetTargets: FocusTarget[] = street.map((s, i) => ({ id: 'guest-street-' + i, pos: [s.path[0][0], 3.9, s.path[0][1]], half: [0.27, 0.5, 0.27], range: 3 }))
export const personAt = (id: string) => {
  const out = /^guest-street-(\d+)$/.exec(id)
  if (out) return { house: 'street', person: street[Number(out[1])], first: false }
  const [, house, n] = /^guest-(.+)-(\d+)$/.exec(id) ?? []
  const person = plans.get(house ?? '')?.people[Number(n)]
  return person && { house, person, first: n === '0' }
}
export const thingAt = (id: string) => {
  for (const { things } of plans.values()) for (const t of things) if (id === 'thing-' + t.id) return t
}
for (const plan of plans.values()) aimDoor(plan.house.id, false)
