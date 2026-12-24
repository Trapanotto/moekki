// Snowballs: press loose snow together, throw, and mind who is standing there.
import type { Evening } from './evening.ts'
import { type FocusTarget, type Grounds, type Point, deckHeight, floor, inHome } from './grounds.ts'
import { houseAt, personAt } from './interiors.ts'
import { openWater, yard } from './region.ts'

export const pressing = 0.75,
  hurl = 14.5,
  gravity = 9.8,
  throwing = 0.42
export type Ball = { pos: Point; v: Point; age: number; from?: string }
export type Hit = { kind: 'snow' | 'water' | 'wall' | 'person' | 'player'; pos: Point; normal?: [number, number]; id?: string }
// What people say. Children throw back.
const replies: Record<string, string[]> = {
  Niilo: ['Niilo · „Haha! Warte nur!“', 'Niilo · „Das gilt nicht! Doch, das gilt.“', 'Niilo · „Satu, hast du gesehen? Voll getroffen!“'],
  Satu: ['Satu · „Na, du hast angefangen. Niilo, zeig mal, wie das geht.“', 'Satu · „Auf den Mantel! Meinetwegen. Es ist ja Weihnachten.“'],
  Matti: ['Matti · „Vorsicht, die Milch!“', 'Matti · „Vor vierzig Jahren hätte ich zurückgeworfen.“'],
  Joulupukki: ['Joulupukki · „Hoho. Das kommt auf die Liste.“', 'Joulupukki · „Auf welche Liste, verrate ich nicht.“'],
}
const players = ['Niilo']
export const reply = (name: string, n: number) => {
  const own = replies[name] ?? [name + ' · „Hei! Das war kalt.“']
  return own[n % own.length]
}
const graveyard = (x: number, z: number) => x > yard.x0 - 1.5 && x < yard.x1 + 1 && z > yard.z0 - 1 && z < yard.z1 + 1
// Why there is nothing to throw here, or nothing at all if there is.
export function refusal(x: number, z: number) {
  if (inHome(x, z, 'cabin') || inHome(x, z, 'sauna') || houseAt(x, z)) return 'Schnee für einen Schneeball liegt draußen.'
  if (graveyard(x, z)) return 'Nicht hier.'
  if (deckHeight(x, z) !== undefined) return 'Hier auf den Brettern liegt kein loser Schnee.'
}
// A box is as tall as a wall unless it says otherwise.
function struck(grounds: Grounds, s: Evening, [x, y, z]: Point) {
  const h = y - floor(x, z)
  return grounds.near(x, z).find(
    (b) => (!b.door || !s.door[b.door]) && b.w > 0 && h < (b.tall ?? (b.low ? 0.55 : 4.2)) && Math.abs(x - b.x) < b.w / 2 + 0.03 && Math.abs(z - b.z) < b.d / 2 + 0.03,
  )
}
export class Snowballs {
  // Zero is an empty hand, one a finished ball.
  formed = 0
  forming = false
  // Seconds left of the throwing arm's way.
  arm = 0
  flying: Ball[] = []
  thrown = 0
  private hits = 0
  private answers: { id: string; left: number }[] = []
  begin() {
    if (!this.forming && !this.formed && !this.arm) this.forming = true
  }
  drop() {
    this.forming = false
    this.formed = 0
  }
  toss(eye: Point, yaw: number, pitch: number, drift: [number, number] = [0, 0]) {
    if (this.formed < 1 || this.arm) return false
    this.formed = 0
    this.arm = throwing
    this.thrown++
    // The ball leaves the right hand and still ends up under the reticle.
    const up = pitch + 0.075,
      c = Math.cos(up)
    const dir: Point = [-Math.sin(yaw) * c, Math.sin(up), -Math.cos(yaw) * c]
    const from: Point = [eye[0] + 0.17 * Math.cos(yaw) + 0.35 * dir[0], eye[1] - 0.05 + 0.35 * dir[1], eye[2] - 0.17 * Math.sin(yaw) + 0.35 * dir[2]]
    const aim: Point = [eye[0] + dir[0] * 12 - from[0], eye[1] + dir[1] * 12 - from[1], eye[2] + dir[2] * 12 - from[2]]
    const n = Math.hypot(...aim)
    this.flying.push({ pos: from, v: [(hurl * aim[0]) / n + drift[0], (hurl * aim[1]) / n, (hurl * aim[2]) / n + drift[1]], age: 0 })
    return true
  }
  // Lob one at the player from where somebody stands.
  private back(id: string, people: readonly FocusTarget[], player: { x: number; y: number; z: number }) {
    const one = people.find((p) => p.id === id)
    if (!one) return
    const [x, y, z] = one.pos
    const dx = player.x - x,
      dy = player.y - 0.35 - y,
      dz = player.z - z,
      far = Math.hypot(dx, dz)
    if (far < 1.5 || far > 18) return
    const t = far / 10.5,
      miss = 0.28 * Math.sin(this.thrown * 2.7)
    const pos: Point = [x + (0.3 * dx) / far, y + 0.1, z + (0.3 * dz) / far]
    this.flying.push({ pos, v: [(dx + (miss * dz) / far) / t, dy / t + (gravity * t) / 2, (dz - (miss * dx) / far) / t], age: 0, from: id })
  }
  step(dt: number, grounds: Grounds, s: Evening, people: readonly FocusTarget[], player: { x: number; y: number; z: number }): Hit[] {
    if (this.forming) {
      this.formed = Math.min(1, this.formed + dt / pressing)
      if (this.formed === 1) this.forming = false
    }
    this.arm = Math.max(0, this.arm - dt)
    for (const a of this.answers) if ((a.left -= dt) <= 0) this.back(a.id, people, player)
    this.answers = this.answers.filter((a) => a.left > 0)
    const out: Hit[] = []
    this.flying = this.flying.filter((b) => {
      b.age += dt
      const before: Point = [...b.pos]
      for (let i = 0; i < 3; i++) b.pos[i] += b.v[i] * dt - (i === 1 ? 0.5 * gravity * dt * dt : 0)
      b.v[1] -= gravity * dt
      const [x, y, z] = b.pos
      if (b.from) {
        if (Math.hypot(x - player.x, z - player.z) < 0.36 && y < player.y + 0.2 && y > player.y - 1.4) {
          out.push({ kind: 'player', pos: [...b.pos], id: b.from })
          return false
        }
      } else
        for (const { id, pos, half } of people)
          if (Math.hypot(x - pos[0], z - pos[2]) < 0.36 && Math.abs(y - pos[1]) < half[1] + 0.32) {
            out.push({ kind: 'person', pos: [...b.pos], id })
            const name = personAt(id)?.person.name ?? ''
            if (players.includes(name)) this.answers.push({ id, left: 1.5 })
            return false
          }
      const box = struck(grounds, s, b.pos)
      if (box) {
        // Which face did it come through?
        const outX = Math.abs(before[0] - box.x) - box.w / 2,
          outZ = Math.abs(before[2] - box.z) - box.d / 2
        const side = outX > outZ
        const normal: [number, number] = side ? [Math.sign(before[0] - box.x), 0] : [0, Math.sign(before[2] - box.z)]
        const at: Point = [side ? box.x + (normal[0] * box.w) / 2 : x, y, side ? z : box.z + (normal[1] * box.d) / 2]
        out.push({ kind: 'wall', pos: at, normal: Math.max(box.w, box.d) > 1.4 ? normal : undefined })
        return false
      }
      const lake = openWater(x, z) && deckHeight(x, z) === undefined
      if (y <= (lake ? 0 : floor(x, z))) {
        out.push({ kind: lake ? 'water' : 'snow', pos: [x, lake ? 0 : floor(x, z), z] })
        return false
      }
      return b.age < 6
    })
    return out
  }
  // A line for whoever was hit, a different one every time.
  answer(id: string) {
    const name = personAt(id)?.person.name
    return name && reply(name, this.hits++)
  }
}
