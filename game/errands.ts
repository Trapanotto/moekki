// Small favours for the people of Koskela. Somebody asks, the visitor pockets
// the thing and brings it to somebody else. The rules, the labels, the map and
// the things on the tables all read this list.
import { himmeliTarget } from './grounds.ts'
import { signal, type XZ } from './region.ts'
import { houses, letterbox } from './village.ts'

export const Step = { asked: 1, carried: 2, done: 3 } as const
export type Step = (typeof Step)[keyof typeof Step]
export type Errand = {
  id: string
  // What travels, as the diary calls it.
  item: string
  thing: 'letter' | 'parcel' | 'crate' | 'socks' | 'bone' | 'pair' | 'gift'
  // Who hands it over and who or what receives it, by the name of the target.
  from: string
  to: string
  // Only after these are done.
  after?: string[]
  ask: string
  take: string
  taken: string
  give: string
  thanks: string
  // What the giver says once it is done.
  later: string
  where: string
  place: XZ
  note?: string
  warm?: number
  sound: 'post' | 'pickup' | 'note' | 'gloves'
}
const at = (id: string): XZ => {
  const h = houses.find((h) => h.id === id)!
  return [h.x, h.z]
}
export const errands: Errand[] = [
  {
    id: 'letter',
    item: 'Onnis Brief',
    thing: 'letter',
    from: 'guest-aho-1',
    to: 'visit-post',
    ask: 'Onni · „Mein Brief an Joulupukki liegt noch hier! Wirfst du ihn in Koskela ein? In den gelben Kasten.“',
    take: 'Onnis Brief einstecken',
    taken: 'Onni · „Nicht aufmachen. Da steht etwas Geheimes drin.“',
    give: 'Onnis Brief einwerfen',
    thanks: 'Der Brief fällt in den Kasten. Auf dem Umschlag steht nur: Joulupukki, Korvatunturi.',
    later: 'Onni · „Ist er drin? Ganz sicher? Dann schafft er es noch bis heute Nacht.“',
    where: 'in den gelben Kasten vor der Post von Koskela',
    place: letterbox,
    note: 'letter',
    sound: 'post',
  },
  {
    id: 'parcel',
    item: 'Paket für Heikki',
    thing: 'parcel',
    from: 'guest-post-0',
    to: 'guest-heikki-0',
    ask: 'Timo · „Das Paket hier ist für Heikki Heikkinen. Er geht heute nicht mehr vor die Tür. Nimmst du es mit?“',
    take: 'Das Paket für Heikki mitnehmen',
    taken: 'Timo · „Das graue Haus ganz hinten rechts, gegenüber von Koski. Kiitos!“',
    give: 'Heikki das Paket geben',
    thanks: 'Heikki Heikkinen · „Von meiner Schwester aus Oulu. Ich stelle es unter den Baum. Ausgepackt wird erst nach dem Brei.“',
    later: 'Timo · „Heikki hat angerufen. Er klang fast gesprächig.“',
    where: 'zu Heikki Heikkinen in Koskela, dem grauen Haus am Ostrand',
    place: at('heikki'),
    note: 'parcel',
    warm: 0.3,
    sound: 'pickup',
  },
  {
    id: 'bone',
    item: 'Knochen für Musti',
    thing: 'bone',
    from: 'guest-shop-0',
    to: 'guest-laine-0',
    ask: 'Marja · „Einen Knochen habe ich für Musti zurückgelegt. Jukka Laine wohnt schräg gegenüber. Bringst du ihn hin?“',
    take: 'Den Knochen für Musti einpacken',
    taken: 'Marja · „Das cremefarbene Haus neben dem Café. Musti ist alt, aber die Nase funktioniert.“',
    give: 'Jukka den Knochen geben',
    thanks: 'Jukka Laine · „Schau, ein Ohr hat er schon aufgestellt. Hyvää joulua, Musti.“',
    later: 'Marja · „Jukka hat gewunken. Also hat der Knochen den richtigen Hund gefunden.“',
    where: 'zu Jukka Laine und Musti, neben dem Café Lumo',
    place: at('laine'),
    note: 'bone',
    warm: 0.2,
    sound: 'pickup',
  },
  {
    id: 'socks',
    item: 'Socken für Helmi',
    thing: 'socks',
    from: 'guest-salo-0',
    to: 'guest-rantala-0',
    ask: 'Kaisa Salo · „Diese Socken sind für Helmi Rantala, drüben am Moor. Du kommst doch dort vorbei?“',
    take: 'Die Socken für Helmi einpacken',
    taken: 'Kaisa Salo · „Sag ihr, die Ferse ist doppelt gestrickt. Sie weiß dann schon.“',
    give: 'Helmi die Socken geben',
    thanks: 'Helmi Rantala · „Von Kaisa! Und die Ferse doppelt, wie bei meiner Mutter. Setz dich, ich hole Piroggen.“',
    later: 'Kaisa Salo · „Helmi ist meine Tante. Wir reden über Socken, dann ist alles gesagt.“',
    where: 'zu Helmi Rantala, dem blauen Hof zwischen Oststeg und Moor',
    place: at('rantala'),
    note: 'socks',
    warm: 0.3,
    sound: 'gloves',
  },
  {
    id: 'crate',
    item: 'Paket für den Leuchtturm',
    thing: 'crate',
    from: 'guest-post-0',
    to: 'beacon',
    after: ['parcel'],
    ask: 'Timo · „Du hast ein Boot, stimmt’s? Das Paket für den Leuchtturmwärter steht seit September hier. Stell es ihm einfach vor die Tür.“',
    take: 'Das Paket für den Leuchtturm mitnehmen',
    taken: 'Timo · „Vom Hüttensteg immer nach Norden. Er kommt im Mai, dann freut er sich.“',
    give: 'Das Paket vor die Tür stellen',
    thanks: 'Das Paket steht im Windschatten der Tür. Auf dem Zettel: Tee, Batterien, ein Buch über Vögel.',
    later: 'Timo · „Das Regal ist leer. So sieht Weihnachten in einer Post aus.“',
    where: 'mit dem Boot zum Leuchtturm auf der Leuchtfeuerinsel',
    place: [signal.x, signal.z],
    note: 'crate',
    sound: 'pickup',
  },
  {
    id: 'gift',
    item: 'Päckchen von Joulupukki',
    thing: 'gift',
    from: 'guest-street-3',
    to: 'himmeli',
    ask: 'Joulupukki · „Warte. Ganz unten im Sack liegt noch etwas mit deinem Namen.“',
    take: 'Das Päckchen annehmen',
    taken: 'Joulupukki · „Aufgemacht wird zu Hause. Häng es an den Haken am Deckenbalken. Hyvää joulua!“',
    give: 'Das Päckchen auspacken und aufhängen',
    thanks: 'Ein Himmeli aus Roggenhalmen. Es dreht sich, sobald jemand die Tür aufmacht.',
    later: 'Joulupukki · „Hängt es? Gut. Mehr Stroh braucht ein Haus an Weihnachten nicht.“',
    where: 'nach Hause, an den Haken am Deckenbalken der Hütte',
    place: [himmeliTarget.pos[0], himmeliTarget.pos[2]],
    note: 'gift',
    warm: 0.2,
    sound: 'pickup',
  },
  {
    id: 'pair',
    item: 'Wollsocken',
    thing: 'pair',
    from: 'guest-salo-0',
    to: '',
    after: ['letter', 'parcel', 'bone', 'socks', 'crate'],
    ask: 'Kaisa Salo · „Das halbe Dorf erzählt von dir. Das zweite Paar auf dem Tisch ist deins. Größe geschätzt.“',
    take: 'Die Wollsocken anziehen',
    taken: 'Dicke Wolle bis übers Schienbein. Nach dem kalten Wasser wirst du jetzt doppelt so schnell warm.',
    give: '',
    thanks: '',
    later: 'Kaisa Salo · „Passen sie? Natürlich passen sie.“',
    where: '',
    place: at('salo'),
    note: 'pair',
    sound: 'gloves',
  },
]
export type Ledger = Record<string, number>
// The things lying about in the village follow the evening being played.
export const freight: { now: Ledger } = { now: {} }

const open = (l: Ledger, e: Errand) => !l[e.id] && (e.after ?? []).every((id) => l[id] === Step.done)
// What a press on this target would do for one of the favours.
export function job(l: Ledger, target: string, greeted: boolean): { errand: Errand; next: Step; label: string } | undefined {
  for (const e of errands) if (e.to === target && l[e.id] === Step.carried) return { errand: e, next: Step.done, label: e.give }
  for (const e of errands) if (e.from === target && l[e.id] === Step.asked) return { errand: e, next: Step.carried, label: e.take }
  if (greeted) for (const e of errands) if (e.from === target && open(l, e)) return { errand: e, next: Step.asked, label: '' }
}
export function carry(l: Ledger, { errand, next }: { errand: Errand; next: Step }) {
  // The last pair stays on the visitor's own feet.
  l[errand.id] = next === Step.carried && !errand.to ? Step.done : next
  return next === Step.asked ? errand.ask : next === Step.carried ? errand.taken : errand.thanks
}
export const later = (l: Ledger, target: string) => errands.findLast((e) => e.from === target && l[e.id] === Step.done)?.later
export const carried = (l: Ledger) => errands.filter((e) => l[e.id] === Step.carried)
export function restoreLedger(raw: unknown): Ledger {
  const l: Ledger = {}
  if (raw && typeof raw === 'object')
    for (const { id } of errands) {
      const v = (raw as Ledger)[id]
      if (v === Step.asked || v === Step.carried || v === Step.done) l[id] = v
    }
  return l
}
// Everything that waits for the visitor, for the diary.
export function agenda(l: Ledger): string[] {
  return errands.flatMap((e) =>
    l[e.id] === Step.carried ? [e.item + ' · ' + e.where] : l[e.id] === Step.asked ? [e.item + ' · liegt noch bereit'] : [],
  )
}
