// A snowman in the yard. Each ball is rolled through the snow until it is
// thick enough, the first one marks the place, the others are lifted on top.
import type { Evening } from './evening.ts'
import { type FocusTarget, type Grounds, deckHeight, floor } from './grounds.ts'

export const sizes = [0.42, 0.31, 0.215]
// Heights of the three centres. Snow gives way under the weight.
export const heights = [0.35, 0.95, 1.39]
export const handful = 0.13
export const lifting = 0.95
export const Man = { base: 1, belly: 2, head: 3, face: 4, done: 5 } as const
// Somebody has left a first small ball in the yard.
const first = { x: -5.1, z: 7.7 }
const growth = 0.026
const middle = { x: 0, z: 10 },
  yard = 34
export type Ball = { x: number; z: number; r: number }
export type Rolled = { x: number; z: number; way: number; yaw: number; fresh: boolean }
const free = (grounds: Grounds, s: Evening, x: number, z: number) =>
  Math.hypot(x - middle.x, z - middle.z) < yard && deckHeight(x, z) === undefined && !grounds.blocked(x, z, s)
const finite = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit

export class Snowman {
  // Balls that stand, then the face, then hat, scarf and arms.
  level = 0
  // Where he stands and which way he looks.
  x = 0
  z = 0
  yaw = 0
  ball?: Ball = { ...first, r: handful }
  rolling = false
  // Seconds left while a ball is lifted, and where it came from.
  lift = 0
  from: Ball = { ...first, r: handful }
  private print = 0
  readonly target: FocusTarget = { id: 'snowman', pos: [first.x, 0, first.z], half: [0.2, 0.2, 0.2], range: 3 }
  readonly box = { x: 0, z: -999, w: 0, d: 0 }
  constructor() {
    this.settle()
  }
  get full() {
    return !!this.ball && this.ball.r >= sizes[this.level]
  }
  // Close enough to be lifted on top of the others.
  get beside() {
    const b = this.ball
    return !!b && this.level > 0 && Math.hypot(b.x - this.x, b.z - this.z) < sizes[0] + b.r + 0.75
  }
  // Keep the point to look at and the obstacle where the snow is.
  settle() {
    const { target, box, ball } = this
    if (ball) {
      const size = Math.max(0.17, ball.r)
      target.pos = [ball.x, floor(ball.x, ball.z) + ball.r * 0.85, ball.z]
      target.half = [size, size, size]
    } else {
      const top = [0, 0.72, 1.24, 1.62, 1.62, 1.8][this.level]
      target.pos = [this.x, floor(this.x, this.z) + top / 2, this.z]
      target.half = [0.36, top / 2, 0.36]
    }
    target.range = this.level === Man.done ? 0 : 3
    Object.assign(box, this.level ? { x: this.x, z: this.z, w: 0.62, d: 0.62 } : { x: 0, z: -999, w: 0, d: 0 })
  }
  label(): string {
    if (this.lift) return ''
    if (this.rolling) {
      if (!this.full) return 'Kugel loslassen'
      return !this.level ? 'Kugel hier als Fuß abstellen' : this.beside ? 'Kugel auf den Schneemann heben' : 'Kugel loslassen'
    }
    if (this.ball) return this.full && this.beside ? 'Kugel auf den Schneemann heben' : this.full && !this.level ? 'Kugel hier als Fuß abstellen' : 'Schneekugel rollen'
    return ['', 'Neue Kugel für den Bauch rollen', 'Neue Kugel für den Kopf rollen', 'Dem Schneemann ein Gesicht geben', 'Arme, Schal und Mütze holen', ''][this.level]
  }
  // One press of the key. Returns the line that is said, if any.
  press(grounds: Grounds, s: Evening, view: { x: number; z: number; yaw: number }): string | undefined {
    if (this.lift) return
    const { ball } = this
    if (ball && this.full && (!this.level || this.beside)) {
      if (!this.level && !this.roomy(grounds, s, ball)) {
        this.rolling = false
        this.settle()
        return 'Hier steht er im Weg. Roll die Kugel ein Stück weiter.'
      }
      this.rolling = false
      this.from = { ...ball }
      if (!this.level) {
        this.x = ball.x
        this.z = ball.z
        this.yaw = Math.atan2(view.x - ball.x, view.z - ball.z)
      } else this.lift = lifting
      this.level++
      this.ball = undefined
      this.settle()
      return [
        '',
        'Der Fuß steht. Die nächste Kugel kommt obendrauf.',
        'Jetzt fehlt nur noch der Kopf.',
        'Drei Kugeln. Ganz grade ist er nicht, aber wer ist das schon.',
      ][this.level]
    }
    if (this.rolling) {
      this.rolling = false
      this.settle()
      return
    }
    if (ball) {
      this.rolling = true
      return this.level || ball.r > handful ? undefined : 'Schieb sie durch den Schnee. Mit jedem Schritt wird sie dicker.'
    }
    if (this.level < Man.head) {
      const spot = this.ahead(view, handful)
      if (!free(grounds, s, spot.x, spot.z) || !this.clear(spot, handful)) {
        // Turn away from him for the next handful.
        const a = Math.atan2(view.x - this.x, view.z - this.z)
        spot.x = this.x + Math.sin(a + 0.9) * 1.05
        spot.z = this.z + Math.cos(a + 0.9) * 1.05
        if (!free(grounds, s, spot.x, spot.z)) return 'Hier ist kein Platz für eine neue Kugel.'
      }
      this.ball = { ...spot, r: handful }
      this.rolling = true
      this.settle()
      return 'Eine Handvoll Schnee, festgedrückt. Dreh dich um und roll los.'
    }
    if (this.level >= Man.done) return
    this.level++
    this.settle()
    return this.level === Man.face ? 'Kohle vom Kamin und eine Möhre aus der Küche. Er schaut dich an.' : 'Zwei Birkenäste, ein alter Schal, eine Mütze. Hyvää joulua, lumiukko.'
  }
  drop() {
    if (!this.rolling) return
    this.rolling = false
    this.settle()
  }
  private ahead(view: { x: number; z: number; yaw: number }, r: number) {
    const d = 0.62 + r
    return { x: view.x - Math.sin(view.yaw) * d, z: view.z - Math.cos(view.yaw) * d }
  }
  private clear(p: { x: number; z: number }, r: number) {
    return !this.level || Math.hypot(p.x - this.x, p.z - this.z) >= sizes[0] + r + 0.02
  }
  private roomy(grounds: Grounds, s: Evening, p: { x: number; z: number }) {
    for (let i = 0; i < 12; i++)
      if (!free(grounds, s, p.x + 1.1 * Math.sin((i * Math.PI) / 6), p.z + 1.1 * Math.cos((i * Math.PI) / 6))) return false
    return true
  }
  // Push the ball along. Returns the way it has rolled in this step.
  step(dt: number, grounds: Grounds, s: Evening, view: { x: number; z: number; yaw: number }): Rolled | undefined {
    this.lift = Math.max(0, this.lift - dt)
    const { ball } = this
    if (!this.rolling || !ball) return
    // It is pushed, never pulled: stepping back leaves it lying.
    const far = Math.hypot(ball.x - view.x, ball.z - view.z)
    const want = this.ahead(view, Math.max(ball.r, far - 0.62)),
      k = 1 - Math.exp(-dt * 11)
    const next = { x: ball.x + (want.x - ball.x) * k, z: ball.z + (want.z - ball.z) * k }
    // Whoever spins round swings it past the boots, not through them.
    const near = Math.hypot(next.x - view.x, next.z - view.z) || 1,
      least = 0.42 + ball.r
    if (near < least) {
      next.x = view.x + ((next.x - view.x) * least) / near
      next.z = view.z + ((next.z - view.z) * least) / near
    }
    // He stands in the way of the next ball, so it slides round him.
    if (!this.clear(next, ball.r)) {
      const a = Math.atan2(next.x - this.x, next.z - this.z),
        d = sizes[0] + ball.r + 0.021
      next.x = this.x + Math.sin(a) * d
      next.z = this.z + Math.cos(a) * d
    }
    // It is wider than the point in its middle.
    const wide = Math.max(0, ball.r - 0.2)
    const ok = (x: number, z: number) =>
      free(grounds, s, x, z) && (!wide || [0, 1, 2, 3].every((i) => free(grounds, s, x + wide * Math.sin(i * 1.571), z + wide * Math.cos(i * 1.571))))
    if (!ok(next.x, next.z)) {
      // Slip past a post on whichever side is nearer to the way ahead.
      const mx = next.x - ball.x,
        mz = next.z - ball.z
      const turn = [0.5, -0.5, 1, -1, 1.45, -1.45].find((a) => {
        const p = { x: ball.x + mx * Math.cos(a) + mz * Math.sin(a), z: ball.z + mz * Math.cos(a) - mx * Math.sin(a) }
        return ok(p.x, p.z) && this.clear(p, ball.r)
      })
      const c = turn === undefined ? 0 : Math.cos(turn),
        n = turn === undefined ? 0 : Math.sin(turn)
      next.x = ball.x + mx * c + mz * n
      next.z = ball.z + mz * c - mx * n
    }
    const dx = next.x - ball.x,
      dz = next.z - ball.z,
      way = Math.hypot(dx, dz)
    ball.x = next.x
    ball.z = next.z
    ball.r = Math.min(sizes[this.level], ball.r + way * growth)
    // Whoever walks off leaves it behind.
    if (Math.hypot(want.x - ball.x, want.z - ball.z) > 1.75 || far > 2.7) this.rolling = false
    this.settle()
    if (way < 1e-5) return
    this.print += way
    const fresh = this.print > 0.17
    if (fresh) this.print = 0
    return { x: ball.x, z: ball.z, way, yaw: Math.atan2(-dx, -dz), fresh }
  }
  // How much of the walking speed is left behind the ball.
  get load() {
    return this.rolling && this.ball ? 1 - 1.35 * (this.ball.r - 0.05) : 1
  }
  serialize() {
    const { level, x, z, yaw, ball } = this
    return { level, x, z, yaw, ball }
  }
  static restore(raw: unknown) {
    const man = new Snowman()
    if (!raw || typeof raw !== 'object') return man
    const r = raw as Record<string, unknown>
    const near = (x: unknown, z: unknown) => finite(x, 60) && finite(z, 60) && Math.hypot(x - middle.x, z - middle.z) < yard && deckHeight(x, z) === undefined
    if (typeof r.level !== 'number' || !Number.isInteger(r.level) || r.level < 0 || r.level > Man.done) return man
    if (r.level) {
      if (!near(r.x, r.z) || !finite(r.yaw, 7)) return man
      man.level = r.level
      man.x = r.x as number
      man.z = r.z as number
      man.yaw = r.yaw
      man.ball = undefined
    }
    const b = r.ball as Ball | undefined
    if (man.level < Man.head && b && typeof b === 'object' && near(b.x, b.z) && finite(b.r, sizes[man.level]) && b.r >= handful) man.ball = { x: b.x, z: b.z, r: b.r }
    man.settle()
    return man
  }
}
