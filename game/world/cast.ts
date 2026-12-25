// Who plays whom. The names of the models are those of the Rocketbox library.
import { plans, street, type Look } from '../interiors.ts'

export type Role = {
  model: string
  // The face of somebody else on these shoulders.
  head?: string
  // Colour of the garment and of the hair, if not as photographed.
  dye?: string
  mane?: string
  padding?: number
  legs?: string
  plain?: boolean
  size?: number
  // Wears a hat of its own.
  capped?: boolean
  // How wide the knitted hat and the scarf have to be.
  fit?: number
  shawl?: number
  // How far its ends hang in front of the coat.
  drape?: number
}
const roles: Record<string, Role> = {
  Aino: { model: 'business-female-02' },
  Eero: { model: 'male-adult-14' },
  Pekka: { model: 'male-adult-05' },
  Onni: { model: 'male-child-01', mane: '#b98d52', size: 0.9 },
  Helmi: { model: 'business-female-02', dye: '#4d6a86' },
  Tuomas: { model: 'male-adult-06' },
  Liisa: { model: 'female-adult-07', mane: '#8c4a22', dye: '#31574f' },
  Veera: { model: 'female-child-01', dye: '#a83a4a', size: 0.92 },
  Kaisa: { model: 'female-adult-09' },
  Jukka: { model: 'delivery-male-01', capped: true },
  Sanna: { model: 'female-adult-01', dye: '#873a55' },
  Antti: { model: 'male-adult-08', mane: '#a07c4c' },
  Riitta: { model: 'female-adult-15', dye: '#2f5a46' },
  Elias: { model: 'male-child-01', plain: true, mane: '#8c4a22', dye: '#2f5a7a', size: 0.94 },
  Aada: { model: 'female-child-01', mane: '#8c4a22', dye: '#b2413a', size: 0.92 },
  Heikki: { model: 'male-adult-03' },
  Marja: { model: 'business-female-04' },
  Timo: { model: 'male-adult-07', capped: true },
  Lumi: { model: 'female-adult-02' },
  Olavi: { model: 'male-adult-13', capped: true },
  Irma: { model: 'female-adult-14', mane: '#b4afa6', dye: '#6b3b57' },
  Mikael: { model: 'male-adult-02', dye: '#2e4a43' },
  'Pfarrerin Salmi': { model: 'business-female-01' },
  Kirsti: { model: 'business-female-03', head: 'female-adult-14', dye: '#49524a', mane: '#99938a' },
  Paavo: { model: 'business-male-07' },
  Hanna: { model: 'female-adult-05' },
  Ilona: { model: 'female-child-01', mane: '#4a3021', dye: '#8f5c86', size: 0.88 },
  Matti: { model: 'medical-male-01', dye: '#2d4a63', legs: '#23262d' },
  Satu: { model: 'female-adult-04', head: 'female-adult-15', mane: '#b98d52', dye: '#7b2f3c', padding: 0.012 },
  Niilo: { model: 'male-child-01', plain: true, legs: '#2a3447', dye: '#c08a2d', mane: '#b98d52', padding: 0.022, size: 0.86 },
  Joulupukki: { model: 'medical-male-01', head: 'male-adult-03', dye: '#9c1f1c', legs: '#7c1a18', mane: '#e9e5dc', padding: 0.02 },
  Eeva: { model: 'female-adult-14', dye: '#3c4a44', mane: '#c9c4ba', padding: 0.006, drape: 0.046 },
  Oona: { model: 'female-child-01', plain: true, legs: '#2c3550', dye: '#a33b52', mane: '#a8763f', padding: 0.022, size: 0.86 },
  Reino: { model: 'gardener-male-01' },
  Eetu: { model: 'male-child-01', plain: true, legs: '#2a3447', dye: '#7a2230', mane: '#6e4a2c', padding: 0.022, size: 0.92 },
  Väinö: { model: 'male-child-01', plain: true, legs: '#2a3447', dye: '#294a6e', mane: '#c9a164', padding: 0.022, size: 0.92 },
  Pihla: { model: 'female-child-01', plain: true, legs: '#2c3550', dye: '#2f5a45', mane: '#a8763f', padding: 0.022, size: 0.92 },
  Aleksi: { model: 'male-child-01', head: 'male-child-02', plain: true, legs: '#2b2f3a', dye: '#8a5a22', padding: 0.022, size: 0.92 },
}
let known: Map<Look, Role | undefined> | undefined
export function castOf(look: Look) {
  known ??= new Map([...[...plans.values()].flatMap((p) => p.people), ...street].map((p) => [p.look, roles[p.name]]))
  return known.get(look)
}
