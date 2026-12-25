const actions: Record<string, string> = {
  W: 'Vorwärts',
  A: 'Links',
  S: 'Rückwärts',
  D: 'Rechts',
  E: 'Benutzen',
  Q: 'Abbrechen',
  F: 'Trinken, Schneeball',
  L: 'Laterne',
  R: 'Angeln',
  I: 'Rucksack',
  J: 'Tagebuch',
  M: 'Karte',
  V: 'Kamera',
  P: 'Foto',
  B: 'Blende',
  K: 'Ton',
  H: 'Anzeige',
  G: 'Abstellen',
  X: 'Ausrüstung',
}
export class Bindings {
  keys: Record<string, string> = {}
  private reverse = new Map<string, string>()
  constructor(input: unknown = {}) {
    const list = Object.keys(actions)
    const valid =
      !!input &&
      typeof input === 'object' &&
      list.every((key) => /^[A-Z]$/.test(String((input as Record<string, string>)[key]))) &&
      new Set(list.map((k) => (input as Record<string, string>)[k])).size === list.length
    for (const k of list) this.keys[k] = valid ? (input as Record<string, string>)[k] : k
    this.rebuild()
  }
  private rebuild() {
    this.reverse.clear()
    for (const [k, v] of Object.entries(this.keys)) this.reverse.set(v, k)
  }
  assign(k: string, v: string) {
    if (!Object.hasOwn(actions, k) || !/^[A-Z]$/.test(v)) return
    const swap = this.reverse.get(v)
    if (swap) this.keys[swap] = this.keys[k]
    this.keys[k] = v
    this.rebuild()
  }
  translate(code: string) {
    if (!/^Key[A-Z]$/.test(code)) return code
    const command = this.reverse.get(code.slice(3))
    return command ? 'Key' + command : ''
  }
  labels(text: string) {
    return text.replace(/\b[A-Z]\b/g, (k) => this.keys[k] ?? k)
  }
}
export function controls(onChange: () => void) {
  const pane = document.getElementById('mapping')!
  const list = document.getElementById('keyList')!
  const status = document.getElementById('keyStatus')!
  let input: unknown
  try {
    input = JSON.parse(localStorage.getItem('inari.controls.1') ?? '{}')
  } catch {}
  let bindings = new Bindings(input)
  let waiting = ''
  const buttons = new Map<string, HTMLButtonElement>()
  const texts = new Map(
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '#guide .keysOnly b,#guide .note.keysOnly,#region .keysOnly b,#prompt kbd,#bag kbd,#toMap .keysOnly,#minimap kbd,#openCamera kbd,#equip kbd',
      ),
    ).map((el) => [el, el.innerHTML]),
  )
  function refresh(save = false) {
    waiting = ''
    for (const [k, b] of buttons) {
      b.textContent = bindings.keys[k]
      b.setAttribute('aria-label', actions[k] + ' · ' + bindings.keys[k])
      b.setAttribute('aria-pressed', 'false')
    }
    // The template is the game's static markup. Only validated, single
    // Latin key names are substituted here.
    for (const [el, label] of texts) el.innerHTML = bindings.labels(label)
    if (save) {
      try {
        localStorage.setItem('inari.controls.1', JSON.stringify(bindings.keys))
      } catch {}
      onChange()
    }
    status.textContent = 'Taste wählen und Buchstaben drücken. Doppelte Belegungen werden getauscht.'
  }
  for (const [k, label] of Object.entries(actions)) {
    const row = document.createElement('div'),
      b = document.createElement('button')
    b.type = 'button'
    row.append(label, b)
    list.append(row)
    buttons.set(k, b)
    b.onclick = () => {
      refresh()
      waiting = k
      b.textContent = '…'
      b.setAttribute('aria-pressed', 'true')
      status.textContent = label + ' · Neue Taste drücken oder mit Esc abbrechen'
    }
  }
  document.getElementById('resetKeys')!.onclick = () => {
    bindings = new Bindings()
    refresh(true)
  }
  refresh()
  return {
    refresh,
    capture(e: KeyboardEvent) {
      if (pane.hidden || !waiting) return false
      e.preventDefault()
      if (e.code === 'Escape') refresh()
      else if (/^Key[A-Z]$/.test(e.code)) {
        bindings.assign(waiting, e.code.slice(3))
        refresh(true)
      }
      return true
    },
    code: (physical: string) => bindings.translate(physical),
    text: (s: string) => bindings.labels(s),
    key: (s: string) => bindings.keys[s],
  }
}
