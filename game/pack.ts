import { slots, maxWood, type Slot, type Evening } from './evening.ts'
import type { Player } from './player.ts'
import { inspection } from './world/inspection.ts'
import type { Palette } from './world/kit.ts'

const goods = {
  wood: [
    'Polttopuut',
    'Brennholz',
    'Ein Scheit hält den Kamin, den Saunaofen oder das Lagerfeuer zweieinhalb Minuten am Brennen.',
  ],
  water: [
    'Järvivesi',
    'Seewasser',
    'Ab 60 °C kannst du Wasser über die heißen Saunasteine gießen. Eine Kelle reicht für einen Aufguss.',
  ],
  coffee: [
    'Kahvi',
    'Kaffee',
    'Am Feuer Wasser erhitzen, Bohnen mahlen und Kaffee aufbrühen. Mit F trinkst du einen Schluck.',
  ],
  lamp: [
    'Myrskylyhty',
    'Sturmlaterne',
    'Warmes Licht für den Weg durch den Schnee. Mit L zündest du die Laterne an oder löschst sie.',
  ],
} as const
export function carried(player: Player) {
  const item = player.equipped
  if (!item || player.fishing.active || player.view.mode === 'dip' || player.view.mode === 'float') return ''
  if (item === 'lamp') return 'Laterne'
  return goods[item][1] + ' × ' + player.s[item]
}
export function pack(
  materials: Palette,
  player: () => Player,
  equip: (item: Slot) => void,
  locate: (item: Slot) => string,
  labels: (message: string) => string,
) {
  const canvas = document.querySelector<HTMLCanvasElement>('#model')!
  const panel = document.getElementById('pack')!
  const buttons = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-slot]'))
  const action = panel.querySelector<HTMLButtonElement>('#equip')!
  let model: ReturnType<typeof inspection> | undefined,
    selected: Slot = 'lamp'
  let failed = false
  function fallback() {
    failed = true
    panel.classList.add('flat')
    model = undefined
  }
  canvas.addEventListener('webglcontextlost', fallback)
  const quantity = (s: Evening, key: Slot) =>
    key === 'lamp' ? (s.lamp ? 'An' : 'Aus') : s[key] + ' / ' + (key === 'wood' ? maxWood : 3)
  function select(item: Slot) {
    selected = item
    const p = player()
    const active = p.equipped === item
    const placed = locate(item)
    const reason = placed || p.unavailable(item)
    for (const btn of buttons) {
      const key = btn.dataset.slot as Slot
      btn.setAttribute('aria-pressed', String(key === item))
      btn.classList.toggle('carried', p.equipped === key)
      btn.querySelector('small')!.textContent = locate(key) ? 'Abgestellt' : quantity(p.s, key)
    }
    buttons[slots.indexOf(item)].focus({ preventScroll: true })
    const [fi, name, description] = goods[item]
    document.getElementById('finnish')!.textContent = fi
    document.getElementById('itemName')!.textContent = name
    document.getElementById('advice')!.textContent = labels(reason || description)
    action.disabled = !!reason
    action.querySelector('span')!.textContent = placed
      ? 'Vor Ort aufnehmen'
      : reason
        ? item !== 'lamp' && !p.s[item]
          ? 'Kein Vorrat'
          : 'Hände belegt'
        : item === 'lamp'
          ? active
            ? 'Löschen'
            : 'Anzünden'
          : active
            ? 'Verstauen'
            : 'In die Hand nehmen'
    if (failed) return
    try {
      model ??= inspection(canvas, materials)
      model.select(item, p.s)
    } catch (error) {
      console.warn('Vorschau nicht verfügbar', error)
      fallback()
    }
  }
  for (const btn of buttons) btn.onclick = () => select(btn.dataset.slot as Slot)
  action.onclick = () => equip(selected)
  const arrows = { ArrowLeft: [-0.37, 0], ArrowRight: [0.37, 0], ArrowUp: [0, -0.22], ArrowDown: [0, 0.22] }
  function key(code: string) {
    if (Object.hasOwn(arrows, code)) {
      const [x, y] = arrows[code as keyof typeof arrows]
      model?.turn(x, y)
    } else {
      const item = slotKey(code)
      if (item) select(item)
      else if (
        code === 'KeyE' ||
        (code === 'Enter' && document.activeElement === buttons[slots.indexOf(selected)])
      )
        action.click()
      else return false
    }
    return true
  }
  let preparing = false
  async function prepare() {
    if (failed || model) return
    preparing = true
    try {
      model = inspection(canvas, materials)
      await model.prepare()
    } catch {
      fallback()
    } finally {
      preparing = false
    }
  }
  function draw(now: number, dt: number) {
    if (!model || preparing) return
    try {
      model.paint(now, dt, player().s)
    } catch (error) {
      console.warn('Vorschau nicht verfügbar', error)
      fallback()
    }
  }
  return { prepare, open: () => select(player().equipped ?? 'lamp'), draw, key }
}
export function slotKey(code: string): Slot | undefined {
  return /^Digit[1-4]$/.test(code) ? slots[Number(code[5]) - 1] : undefined
}
