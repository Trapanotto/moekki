import test from 'node:test'
import assert from 'node:assert/strict'
import { fingerWords, gait, layout, stickVector, verb, waiting } from '../game/thumbs.ts'
import { Grounds } from '../game/grounds.ts'
import { arrive, names, prompt } from '../game/evening.ts'
import { Player } from '../game/player.ts'
import { Fishing } from '../game/fishing.ts'

const at = (extra) => ({
  photo: false,
  mode: 'walk',
  busy: false,
  cancel: false,
  moving: false,
  action: '',
  held: null,
  coffee: false,
  tool: undefined,
  loose: false,
  phase: 'idle',
  running: false,
  room: true,
  speed: 0,
  ashore: false,
  ...extra,
})
const labels = (extra) => layout(at(extra)).map((b) => b.label)

test('the thumb stick rests in the middle and then pushes gradually', () => {
  assert.deepEqual(stickVector(0.08, -0.06), { x: 0, y: 0 })
  const soft = stickVector(0, -0.3),
    hard = stickVector(0, -1)
  assert.ok(soft.y > 0.1 && soft.y < 0.3)
  assert.ok(Math.abs(hard.y - 1) < 1e-9)
  // A flat angle steers a little instead of snapping to a direction.
  const tilt = stickVector(Math.sin(0.35), -Math.cos(0.35))
  assert.ok(Math.abs(Math.atan2(tilt.x, tilt.y) - 0.35) < 1e-9)
  assert.ok(gait(0.3).walk < 0.5 && gait(0.3).run === 0)
  assert.deepEqual(gait(1), { walk: 1, run: 1 })
})
test('pushing the stick further walks faster', () => {
  const speed = (y) => {
    const p = new Player(arrive(), new Grounds(), () => {}, () => {})
    p.stick = { x: 0, y }
    for (let i = 0; i < 30; i++) p.update(1 / 60, 0)
    return p.view.speed
  }
  const [slow, walk, run] = [0.25, 0.75, 1].map(speed)
  assert.ok(slow > 0.4 && slow < walk * 0.6, `${slow} < ${walk}`)
  assert.ok(run > walk * 1.5, `${run} > ${walk}`)
})
test('every label becomes a short verb or no button at all', () => {
  const long = { cabin: 'Hüttentür öffnen', sauna: 'Saunatür schließen', candle: 'Kerze anzünden', lamp: 'Laterne löschen' }
  for (const [id, name] of Object.entries(names)) {
    if (['hearth', 'kiuas', 'pit', 'radio'].includes(id)) continue
    const word = verb(long[id] ?? name)
    assert.match(word, /^[A-ZÄÖÜ][a-zäöüß]{4,11}$/, name)
  }
  const s = { heat: 40, fuel: { kiuas: 0 }, laid: {}, water: 1 }
  assert.equal(verb(prompt({ ...s, fuel: { kiuas: 9 } }, 'ladle')), '')
  assert.equal(verb(prompt({ ...s, heat: 72 }, 'ladle')), 'Aufguss')
  assert.equal(verb(prompt(s, 'kiuas')), 'Einlegen')
  assert.equal(verb(prompt({ ...s, laid: { kiuas: true } }, 'kiuas')), 'Anzünden')
  assert.equal(verb('Holz spalten · noch 5'), 'Spalten')
  assert.equal(verb('Fichte fällen · 12 m'), 'Fällen')
  assert.equal(verb('Fischsuppe · Umrühren · 12 s'), 'Umrühren')
  assert.equal(verb('Holzkorb 3 / 14'), '')
  assert.equal(verb('Kaffee zieht · 8 s'), '')
})
test('each situation shows its own few buttons in separate places', () => {
  assert.deepEqual(labels({}), ['Springen'])
  assert.deepEqual(labels({ action: 'Holz spalten · noch 5' }), ['Spalten', 'Springen'])
  assert.deepEqual(labels({ held: 'coffee', coffee: true }), ['Springen', 'Abstellen', 'Greifen', 'Trinken'])
  assert.deepEqual(labels({ tool: 'axe' }), ['Schlagen', 'Axt weg', 'Springen'])
  assert.deepEqual(labels({ mode: 'ride', speed: 6 }), ['Gas', 'Bremse', 'Zurück'])
  assert.ok(labels({ mode: 'ride' }).includes('Absteigen'))
  assert.deepEqual(labels({ mode: 'pier', phase: 'bite' }), ['Anschlagen', 'Aufstehen'])
  assert.equal(labels({ mode: 'pier', phase: 'fight', running: true })[0], 'Loslassen!')
  assert.deepEqual(labels({ mode: 'pier', phase: 'catch' }), ['Mitnehmen', 'Freilassen', 'Foto'])
  assert.deepEqual(labels({ mode: 'pier', phase: 'catch', room: false }), ['Freilassen', 'Foto'])
  for (const mode of ['walk', 'ride', 'float', 'dip', 'pier', 'sofa'])
    for (const phase of ['idle', 'wait', 'bite', 'fight', 'catch', 'cast'])
      for (const held of [null, 'coffee', 'lamp'])
        for (const moving of [false, mode === 'walk']) {
          const list = layout(at({ mode, phase, held, coffee: held === 'coffee', moving, action: 'Holz spalten' }))
          assert.equal(new Set(list.map((b) => b.at)).size, list.length, mode + ' ' + phase)
          assert.equal(new Set(list.map((b) => b.id)).size, list.length)
        }
})
test('a hook under the thumb stays the same button from strike to landing', () => {
  const id = (phase, running) => layout(at({ mode: 'pier', phase, running }))[0]
  for (const b of [id('bite'), id('fight', false), id('fight', true)]) {
    assert.equal(b.id, 'main')
    assert.equal(b.code, 'KeyR')
  }
})
test('buttons stay in place during a movement and offer a way out', () => {
  const list = layout(at({ action: 'Kaffee einschenken' }))
  const wait = waiting(list, true)
  assert.equal(wait[0].dim, true)
  assert.equal(wait.at(-1).label, 'Abbrechen')
  assert.equal(waiting(list, false).length, list.length)
})
test('no message tells a finger to press a key', () => {
  const fishing = new Fishing(() => {})
  const texts = [
    fishing.label(),
    'Auf einen Biss warten · R · Einholen',
    'Biss! R · Anschlagen und halten',
    'Der Fisch zieht! R loslassen',
    'R halten · Die Schnur ist schlaff',
    'Barsch · 24 cm · R Freilassen · F Mitnehmen',
    'Barsch · 24 cm · R Freilassen · Vorrat voll',
    'W Gas · S bremsen und zurück · A D lenken · Leertaste anhalten',
    'W S rudern · A D steuern · Geradeaus zur Insel',
    'Nach Süden zur Hütte · E direkt zurück',
    'Ein klarer, kalter Augenblick · W A S D schwimmen',
    'W A S D schwimmen · E an der Leiter oder am Ufer',
    'E · Baum fällen · X · Ausrüstung',
    'Der Stamm ist zersägt. Spalte die Stücke mit E.',
    'Heißer Kaffee · F zum Trinken',
    'Hier liegt nichts mehr zum Spalten. Nimm mit X die Axt und fälle im Wald einen Baum.',
    'Drücke im Spiel P und fotografiere mit der Eingabetaste. Mit dem Mausrad zoomst du.',
  ]
  for (const text of texts)
    assert.doesNotMatch(fingerWords(text), /(?<!\p{L})[A-Z](?!\p{L})|taste|Maus/u, text + ' → ' + fingerWords(text))
  assert.equal(fingerWords('Holz × 2'), 'Holz × 2')
})

test('books and an absent boat find the right words on a phone', () => {
  assert.equal(verb('Ins Leuchtturmbuch schreiben'), 'Eintragen')
  assert.equal(verb('Das Boot liegt noch an der Insel'), '')
  const seat = { photo: false, mode: 'sofa', busy: false, moving: false, action: 'Aufstehen', phase: 'idle' }
  assert.deepEqual(
    layout(seat).map((b) => b.label),
    ['Aufstehen', 'Lesen', 'Foto'],
  )
})
