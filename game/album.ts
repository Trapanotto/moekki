import { inHome, onPier } from './grounds.ts'
import { farms, mireEdge, roadDistance } from './region.ts'
import type { View } from './world/scene.ts'

type Print = { image: Blob; caption: string; stamp: number }
const capacity = 12

export function locationName(v: View) {
  if (v.mode === 'sleigh') return 'Im Rentierschlitten'
  if (v.mode === 'float' || v.mode === 'dip') return 'Auf dem See'
  if (inHome(v.x, v.z, 'cabin')) return 'In der Hütte'
  if (inHome(v.x, v.z, 'sauna')) return 'In der Sauna'
  if (v.z < -40) return 'Auf der Leuchtfeuerinsel'
  if (v.x > 164) return 'In Koskela'
  const farm = farms.find((f) => Math.hypot(v.x - f.x, v.z - f.z) < f.r + 2)
  if (farm) return 'Bei ' + farm.name
  if (v.x > 86 && roadDistance(v.x, v.z) < 1) return 'Auf der Straße nach Koskela'
  if (v.mode === 'shelter' || Math.hypot(v.x + 44, v.z + 15) < 7) return 'Am Kap'
  if (v.mode === 'ridge' || Math.hypot(v.x - 4, v.z - 54) < 9) return 'Auf der Höhe'
  if (v.mode === 'jetty' || Math.hypot(v.x - 49, v.z) < 15) return 'In der Ostbucht'
  if (mireEdge(v.x, v.z) < 1) return 'Auf dem offenen Moor'
  if (Math.hypot(v.x, v.z) > 20) return 'Auf dem Waldpfad'
  if (onPier(v.x, v.z)) return 'Am Steg'
  if (v.z > 7.6 && v.x > 0) return 'Am Waldrand'
  if (Math.hypot(v.x + 2.7, v.z - 1.2) < 3.1) return 'Am Lagerfeuer'
  return 'Am Ufer von Inari'
}
function localDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const op = indexedDB.open('mokki.album', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('prints', { autoIncrement: true })
    op.onsuccess = () => resolve(op.result)
    op.onerror = () => reject(op.error)
    op.onblocked = () => reject(new Error('Album is busy'))
  })
}
function read(db: IDBDatabase) {
  return new Promise<Print[]>((resolve, reject) => {
    const get = db.transaction('prints').objectStore('prints').getAll()
    get.onsuccess = () => resolve(get.result.reverse())
    get.onerror = () => reject(get.error)
  })
}
// Store and trim in a single transaction. Keep the original downloads separate
// from the rolling album and never include image data in periodic game saves.
function write(db: IDBDatabase, photo: Print) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('prints', 'readwrite')
    const store = tx.objectStore('prints')
    store.add(photo)
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -capacity)) store.delete(key)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export function album(labels = (text: string) => text) {
  const frame = document.querySelector<HTMLImageElement>('#print')!
  const caption = document.getElementById('sceneName')!
  const number = document.getElementById('pageCount')!
  const controls = document.getElementById('pageControls')!
  const note = document.getElementById('albumNote')!
  const copy = document.querySelector<HTMLAnchorElement>('#copy')!
  const prev = document.querySelector<HTMLButtonElement>('#prev')!
  const next = document.querySelector<HTMLButtonElement>('#next')!
  let list: Print[] = [],
    local: Print[] = [],
    current = 0,
    url = '',
    revision = 0
  let db: Promise<IDBDatabase> | undefined
  let pending = Promise.resolve()
  function clear() {
    if (url) URL.revokeObjectURL(url)
    url = ''
    frame.removeAttribute('src')
    copy.removeAttribute('href')
    controls.hidden = frame.hidden = true
  }
  function flip(delta: number) {
    if (!list.length) return
    current = (current + list.length + delta) % list.length
    const p = list[current]
    clear()
    url = URL.createObjectURL(p.image)
    frame.src = copy.href = url
    frame.alt = p.caption
    copy.download = 'Mökki-' + p.stamp + '.png'
    controls.hidden = frame.hidden = false
    caption.textContent = p.caption
    number.textContent = current + 1 + ' / ' + list.length
    prev.disabled = next.disabled = list.length < 2
  }
  prev.onclick = () => flip(-1)
  next.onclick = () => flip(1)
  async function open() {
    const token = ++revision
    clear()
    note.textContent = 'Album wird geöffnet …'
    await pending
    let stored: Print[] = [],
      available = true
    try {
      stored = await read(await (db ??= localDatabase()))
    } catch {
      available = false
    }
    if (token !== revision) return
    list = [...local, ...stored].sort((a, b) => b.stamp - a.stamp).slice(0, capacity)
    current = 0
    note.textContent = !list.length
      ? labels('Drücke im Spiel P und fotografiere mit der Eingabetaste. Mit dem Mausrad zoomst du.')
      : local.length || !available
        ? 'Der Browser hat nicht alle Aufnahmen dauerhaft gespeichert. Sichere die Bilder als PNG.'
        : 'Deine letzten zwölf Fotos bleiben in diesem Browser, auch wenn du einen neuen Abend beginnst.'
    flip(0)
  }
  return {
    open,
    flip,
    close() {
      ++revision
      clear()
      list = []
    },
    save(photo: Print) {
      pending = pending.then(async () => {
        try {
          await write(await (db ??= localDatabase()), photo)
        } catch {
          local = [photo, ...local].slice(0, capacity)
        }
        if (!document.getElementById('album')!.hidden) void open()
      })
    },
  }
}
