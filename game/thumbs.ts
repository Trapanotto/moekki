// What the touch interface shows in a given situation. Pure functions, so the
// tests can walk through every mode without a phone.
export type Situation = {
  photo: boolean
  mode: string
  // The hands are finishing something. Keep the buttons where they are.
  busy: boolean
  cancel: boolean
  // An object hangs freely in the hand.
  moving: boolean
  action: string
  held: string | null
  coffee: boolean
  tool?: 'shovel' | 'axe'
  // Looking at an object that can be picked up.
  loose: boolean
  phase: string
  running: boolean
  room: boolean
  speed: number
  ashore: boolean
  // Loose snow lies at one's feet, or a ball is ready in the hand.
  snow?: 'loose' | 'ball' | 'bell'
}
export type Button = {
  id: string
  label: string
  icon: string
  at: 'main' | 'a' | 'b' | 'c' | 'd' | 'e' | 'left'
  code?: string
  act?: string
  repeat?: boolean
  lift?: boolean
  // A touch counts as one short press, however long the finger rests.
  brief?: boolean
  tone?: 'warn'
  dim?: boolean
}

// Offset of the thumb relative to the reach of the stick. The rest zone is
// cut out and the remainder rescaled, so that slow steps start gently.
const restZone = 0.12
export function stickVector(x: number, y: number) {
  const reach = Math.hypot(x, y)
  if (reach <= restZone) return { x: 0, y: 0 }
  const push = (Math.min(1, reach) - restZone) / (1 - restZone) / reach
  return { x: x * push, y: -y * push || 0 }
}
// Walking pace grows up to three quarters of the way, the rim is for running.
export function gait(push: number) {
  const t = Math.min(1, Math.max(0, (push - 0.84) / 0.16))
  return { walk: Math.min(1, push / 0.72), run: t * t * (3 - 2 * t) }
}

// The long label under the reticle becomes one word on the button. Labels
// that only report something get no button.
const notice =
  /^Arme voll|^Das Boot liegt|^Kein Stamm|Axt nötig|^Eimer voll|erhitzt sich|zieht ·|^Wasser am Steg|^Saunaofen anheizen|^Aufguss .* \/ /
export const reports = (action: string) => notice.test(action)
const verbs: [RegExp, string][] = [
  [notice, ''],
  [/^Aufguss/, 'Aufguss'],
  [/Bett legen/, 'Schlafen'],
  [/sitzen|setzen und|bank setzen/, 'Hinsetzen'],
  [/mahlen/, 'Mahlen'],
  [/Boot steigen/, 'Einsteigen'],
  [/Schneemobil steigen/, 'Aufsteigen'],
  [/Schneemobil laden/, 'Aufladen'],
  [/Kanne legen/, 'Einlegen'],
  [/buch schreiben/, 'Eintragen'],
  [/^Weiterschlagen/, 'Schlagen'],
  [/^Schneelaterne/, 'Schichten'],
  [/anklopfen$/, 'Klopfen'],
  [/Kaffee trinken$/, 'Kaffee'],
  [/See steigen/, 'Aussteigen'],
  [/Insel anlegen/, 'Anlegen'],
]
export function verb(action: string) {
  for (const [pattern, word] of verbs) if (pattern.test(action)) return word
  for (const part of action.split(' · ').reverse()) {
    const word = part.trim().split(' ').at(-1)!
    if (/^[a-zäöüß]+(en|ern|eln)$/.test(word) || /^(Essen|Umrühren)$/.test(word))
      return word[0].toUpperCase() + word.slice(1)
  }
  return ''
}
const pictures: [RegExp, string][] = [
  [/Spalten|Fällen|Schlagen|Entasten/, 'axeIcon'],
  [/Trinken|Kaffee|Einschenken|Eingießen|Mahlen|Aufsetzen/, 'cupIcon'],
  [/Anzünden|Nachlegen|Einlegen|Kochen|Umrühren/, 'flameIcon'],
  [/Hinsetzen|Ausruhen|Schlafen/, 'sitIcon'],
  [/Füllen|Baden|Aufguss/, 'dropIcon'],
  [/Aufsteigen|Einsteigen|Aussteigen|Anlegen|Betreten|Öffnen|Klopfen/, 'enterIcon'],
]
const picture = (word: string) => pictures.find(([p]) => p.test(word))?.[1] ?? 'handIcon'

const cast = (label: string, extra: Partial<Button> = {}): Button => ({
  id: 'main',
  at: 'main',
  code: 'KeyR',
  icon: 'rodIcon',
  label,
  ...extra,
})
const stand: Button = { id: 'stand', at: 'main', code: 'KeyE', icon: 'standIcon', label: 'Aufstehen' }
const book: Button = { id: 'read', at: 'a', code: 'KeyR', icon: 'book', label: 'Lesen' }
const pour: Button = { id: 'pour', at: 'a', code: 'KeyR', icon: 'dropIcon', label: 'Aufguss' }
const drink: Button = { id: 'drink', at: 'c', code: 'KeyF', icon: 'cupIcon', label: 'Trinken' }
const snap: Button = { id: 'snap', at: 'b', code: 'KeyP', icon: 'photoIcon', label: 'Foto' }

function angling(s: Situation): Button[] {
  const up: Button = { ...stand, at: 'left' }
  switch (s.phase) {
    case 'idle':
      return [cast('Auswerfen'), up, snap, ...(s.coffee ? [drink] : [])]
    case 'wait':
      return [cast('Einholen'), up]
    case 'bite':
      return [cast('Anschlagen', { tone: 'warn' }), up]
    case 'fight':
      return [s.running ? cast('Loslassen!', { tone: 'warn' }) : cast('Einholen'), up]
    case 'catch':
      return s.room
        ? [
            cast('Mitnehmen', { code: 'KeyF', icon: 'fishIcon', id: 'keep' }),
            cast('Freilassen', { at: 'a', id: 'free', icon: 'dropIcon' }),
            snap,
          ]
        : [cast('Freilassen', { id: 'free', icon: 'dropIcon' }), snap]
    default:
      return [cast('Auswerfen', { dim: true }), up]
  }
}
export function layout(s: Situation): Button[] {
  if (s.moving)
    return [
      { id: 'drop', at: 'main', act: 'release', icon: 'placeIcon', label: 'Ablegen' },
      { id: 'turn', at: 'a', act: 'turn', repeat: true, icon: 'turnIcon', label: 'Drehen' },
      { id: 'near', at: 'b', act: 'near', repeat: true, icon: 'nearIcon', label: 'Näher' },
      { id: 'far', at: 'c', act: 'far', repeat: true, icon: 'farIcon', label: 'Weiter' },
      { id: 'nudge', at: 'd', code: 'KeyE', icon: 'nudgeIcon', label: 'Anstoßen' },
      { id: 'undo', at: 'e', code: 'KeyQ', icon: 'back', label: 'Zurück' },
    ]
  if (s.mode === 'pier' || s.mode === 'jetty') return angling(s)
  if (s.mode === 'ride')
    return [
      { id: 'gas', at: 'main', code: 'KeyW', lift: true, icon: 'gasIcon', label: 'Gas' },
      { id: 'brake', at: 'a', code: 'Space', icon: 'brakeIcon', label: 'Bremse' },
      { id: 'reverse', at: 'b', code: 'KeyS', icon: 'reverseIcon', label: 'Zurück' },
      ...(Math.abs(s.speed) <= 0.25
        ? [{ id: 'leave', at: 'c', code: 'KeyE', icon: 'standIcon', label: 'Absteigen' } as Button]
        : []),
    ]
  if (s.mode === 'sleigh')
    return [
      { id: 'gas', at: 'main', code: 'KeyW', lift: true, icon: 'gasIcon', label: 'Hopp!' },
      { id: 'brake', at: 'a', code: 'KeyS', icon: 'brakeIcon', label: 'Anhalten' },
      ...(Math.abs(s.speed) <= 0.3
        ? [{ id: 'leave', at: 'c', code: 'KeyE', icon: 'standIcon', label: 'Aussteigen' } as Button]
        : []),
    ]
  if (s.mode === 'float')
    return [
      s.ashore
        ? { id: 'main', at: 'main', code: 'KeyE', icon: 'enterIcon', label: 'Anlegen' }
        : { id: 'home', at: 'c', code: 'KeyE', icon: 'back', label: 'Zum Steg' },
    ]
  const word = verb(s.action)
  const use: Button[] = word
    ? [{ id: 'main', at: 'main', code: 'KeyE', icon: picture(word), label: word }]
    : []
  if (s.mode === 'dip') return use
  if (s.mode !== 'walk')
    return [
      stand,
      ...(s.mode === 'sofa' || s.mode === 'chair' ? [book] : []),
      ...(s.mode === 'bench' ? [pour] : []),
      snap,
      ...(s.coffee ? [drink] : []),
    ]

  const list = [...use]
  if (s.tool) {
    if (!word)
      list.push({
        id: 'main',
        at: 'main',
        code: 'KeyE',
        icon: s.tool === 'axe' ? 'axeIcon' : 'shovelIcon',
        label: s.tool === 'axe' ? 'Schlagen' : 'Räumen',
        dim: true,
      })
    list.push({
      id: 'stow',
      at: 'b',
      act: 'stow',
      icon: 'stowIcon',
      label: s.tool === 'axe' ? 'Axt weg' : 'Weglegen',
    })
  }
  list.push({ id: 'jump', at: 'a', code: 'Space', icon: 'jumpIcon', label: 'Springen' })
  if (s.held && !s.tool) list.push({ id: 'place', at: 'b', code: 'KeyG', brief: true, icon: 'placeIcon', label: 'Abstellen' })
  if (s.held || s.loose) list.push({ id: 'seize', at: 'c', act: 'seize', icon: 'gripIcon', label: 'Greifen' })
  if (s.coffee) list.push({ ...drink, at: 'e' })
  else if (s.snow === 'bell') list.push({ id: 'bell', at: 'e', code: 'KeyF', brief: true, icon: 'bellIcon', label: 'Klingeln' })
  else if (s.snow && !s.held && !s.tool)
    list.push({ id: 'ball', at: s.loose ? 'e' : 'c', code: 'KeyF', brief: true, icon: 'ballIcon', label: s.snow === 'ball' ? 'Werfen' : 'Schneeball' })
  return list
}
export function waiting(last: Button[], cancel: boolean): Button[] {
  const list: Button[] = last.filter((b) => b.at !== 'd').map((b) => (b.at === 'main' ? { ...b, dim: true } : b))
  if (cancel) list.push({ id: 'cancel', at: 'd', code: 'KeyQ', icon: 'crossIcon', label: 'Abbrechen' })
  return list
}

// Every message of the game is written for a keyboard first. These are the
// passages that name a key or the mouse, worded for fingers.
const words: [RegExp, string][] = [
  [/^W A S D schwimmen · E an der Leiter oder am Ufer$/, 'Mit dem Stick schwimmen · An der Leiter oder am Ufer aussteigen'],
  [/ · W A S D schwimmen$/, ' · Schwimm mit dem Stick'],
  [/^W Gas · .*$/, 'Rechts Gas geben, hochschieben für volle Fahrt · Links lenken'],
  [/^W S rudern · A D steuern/, 'Mit dem Stick rudern und steuern'],
  [/ · E direkt zurück$/, ' · „Zum Steg“ bringt dich direkt zurück'],
  [/ · Rechte Maustaste halten zum Bewegen$/, ''],
  [/^E · (.*) · X · Ausrüstung$/, '$1'],
  [/ Mit E aufnehmen\.$/, ' Schau hin und tippe auf „Aufnehmen“.'],
  [/ mit E\.$/, '.'],
  [/^Noch einmal E bringt/, 'Noch einmal tippen bringt'],
  [/Nimm mit X die Axt/, 'Nimm unter „Mehr“ die Axt'],
  [/ · F zum Trinken$/, ''],
  [/Mit F trinkst du einen Schluck\.$/, '„Trinken“ nimmt einen Schluck.'],
  [/Mit L zündest du die Laterne an oder löschst sie\.$/, 'Du findest sie auch unter „Mehr“.'],
  [/^R · Angel auswerfen$/, ''],
  [/ · R · Einholen$/, ''],
  [/^Biss! R · /, 'Biss! '],
  [/R loslassen$/, 'Loslassen'],
  [/^R halten · Einholen$/, 'Halten zum Einholen'],
  [/^R halten · /, 'Halten · '],
  [/ · R Freilassen(?: · F Mitnehmen)?/, ''],
  [/^Zielen und mit F werfen\.$/, 'Zielen und auf „Werfen“ tippen.'],
  [/^Laterne · L$/, 'Laterne'],
  [/Drücke im Spiel P und fotografiere mit der Eingabetaste\. Mit dem Mausrad zoomst du\./, 'Öffne im Spiel „Mehr“ und tippe auf „Foto“. Mit zwei Fingern zoomst du.'],
]
export function fingerWords(text: string) {
  for (const [key, plain] of words) text = text.replace(key, plain)
  return text
}
