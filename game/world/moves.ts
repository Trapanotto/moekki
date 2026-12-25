// Recorded motions from the Rocketbox library. All of them begin and end in
// the same pose, so that one follows the other without a jump.
import { bone, max, min, type V } from './people.ts'

export const limbs = [bone.hips, bone.chest, bone.neck, bone.head, bone.armR, bone.foreR, bone.handR, bone.armL, bone.foreL, bone.handL, bone.thighR, bone.calfR, bone.footR, bone.thighL, bone.calfL, bone.footL]
// 16 rotations, then hips, right and left ankle in lengths of a leg.
const wide = 16 * 4 + 9
export type Clip = { name: string; frames: number; fps: number; travel: number; leg: number; data: Int16Array; long: number }
export type Moves = Record<string, Clip>
export type Pose = Float32Array
const known = new Map<string, Moves | 'wait' | 'missing'>()

export function parsed(buffer: ArrayBuffer): Moves {
  const long = new DataView(buffer).getUint32(0, true)
  const { clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long))) as { clips: (Clip & { at: number })[] }
  return Object.fromEntries(clips.map((c) => [c.name, { ...c, long: (c.frames - 1) / c.fps, data: new Int16Array(buffer, 4 + long + c.at, c.frames * wide) }]))
}
async function load(name: string) {
  const embedded = document.getElementById('embedded-maps')?.textContent
  const res = await fetch(embedded ? JSON.parse(embedded)['people/' + name] : import.meta.env.BASE_URL + 'people/' + name + '.bin')
  if (!res.ok || !res.body) throw Error('Missing motions')
  return parsed(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
// Undefined until the file has arrived. Without it people move as before.
export function moves(name: string): Moves | undefined {
  const found = known.get(name)
  if (!found) {
    known.set(name, 'wait')
    load(name).then(
      (m) => known.set(name, m),
      () => known.set(name, 'missing'),
    )
  }
  return typeof found === 'object' ? found : undefined
}

export const blank = (): Pose => new Float32Array(wide)
export function sample(clip: Clip, t: number, into: Pose): Pose {
  const f = max(0, min(clip.frames - 1.001, t * clip.fps)),
    i = Math.floor(f),
    k = f - i
  const a = i * wide,
    b = a + wide
  for (let n = 0; n < wide; n++) into[n] = ((clip.data[a + n] * (1 - k) + clip.data[b + n] * k) / 32767) * (n < 64 ? 1 : 2.5)
  return into
}
// Turns a towards b, limb by limb.
export function blend(a: Pose, b: Pose, amount: (limb: number) => number) {
  for (let l = 0; l < 16; l++) {
    const k = amount(l)
    if (k <= 0) continue
    const o = 4 * l
    const s = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -k : k
    for (let n = o; n < o + 4; n++) a[n] = a[n] * (1 - k) + b[n] * s
  }
  const k = amount(0)
  for (let n = 64; n < wide; n++) a[n] += (b[n] - a[n]) * k
}
export const place = (p: Pose, which: 0 | 1 | 2): V => [p[64 + 3 * which], p[65 + 3 * which], p[66 + 3 * which]]
// The rotation as three columns in a row.
export function matrix(p: ArrayLike<number>, limb: number): number[] {
  let [x, y, z, w] = [p[4 * limb], p[4 * limb + 1], p[4 * limb + 2], p[4 * limb + 3]]
  const l = Math.hypot(x, y, z, w) || 1
  x /= l
  y /= l
  z /= l
  w /= l
  return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]
}
export function quaternion(m: number[]): [number, number, number, number] {
  const t = m[0] + m[4] + m[8]
  if (t > 0) {
    const s = 2 * Math.sqrt(1 + t)
    return [(m[5] - m[7]) / s, (m[6] - m[2]) / s, (m[1] - m[3]) / s, s / 4]
  }
  const i = m[0] > m[4] && m[0] > m[8] ? 0 : m[4] > m[8] ? 1 : 2,
    j = (i + 1) % 3,
    k = (i + 2) % 3
  const at = (r: number, c: number) => m[3 * c + r]
  const s = 2 * Math.sqrt(max(1e-9, 1 + at(i, i) - at(j, j) - at(k, k)))
  const q: [number, number, number, number] = [0, 0, 0, (at(k, j) - at(j, k)) / s]
  q[i] = s / 4
  q[j] = (at(j, i) + at(i, j)) / s
  q[k] = (at(k, i) + at(i, k)) / s
  return q
}
// Part of the way from one rotation to another.
export function midway(a: number[], b: number[], k: number): number[] {
  if (k <= 0) return a
  if (k >= 1) return b
  const p = quaternion(a),
    q = quaternion(b)
  const s = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -k : k
  return matrix(p.map((v, i) => v * (1 - k) + q[i] * s), 0)
}

// A moment shortly before a hand comes up.
export function gesture(clip: Clip, chance: number): number {
  const p = blank(),
    raised = (t: number) => {
      sample(clip, t, p)
      return max(matrix(p, 5)[4] * -1, matrix(p, 8)[4] * -1) > -0.6
    }
  const starts: number[] = []
  for (let t = 1; t < clip.long - 2; t += 0.25) if (raised(t) && !raised(t - 0.25)) starts.push(t)
  return starts.length ? max(0, starts[Math.floor(chance * starts.length)] - 0.7) : 0
}

export type Mood = 'idle' | 'talk' | 'listen' | 'greet'
// Chooses what comes next and cross-fades.
export function actor(all: Moves, seed: number) {
  const now = blank(),
    old = blank(),
    other = blank()
  const pick = (names: string[]) => all[names.filter((n) => all[n])[Math.floor(Math.random() * names.filter((n) => all[n]).length)]]
  const next = (mood: Mood) =>
    mood === 'greet'
      ? all.wave_01
      : mood === 'talk'
        ? pick(['gestic_talk_neutral_01', 'gestic_talk_relaxed_01'])
        : mood === 'listen'
          ? pick(['idle_neutral_01', 'gestic_listen_accept_02', 'gestic_listen_neutral_01'])
          : pick(['idle_neutral_01', 'idle_neutral_03', 'idle_neutral_03', 'idle_look_around_01'])
  let mood: Mood = 'idle',
    clip = next('idle'),
    at = (seed * 3.7) % clip.long,
    fade = 1,
    last = clip,
    lastAt = 0
  return {
    get mood() {
      return mood
    },
    // How far into the greeting, from 0 to 1 and back.
    get hello() {
      return clip.name === 'wave_01' ? min(1, at / 0.35, (clip.long - at) / 0.45) : 0
    },
    step(dt: number, wish: Mood): Pose {
      at += dt
      lastAt += dt
      fade = min(1, fade + dt / 0.55)
      const over = at >= clip.long
      if (over || (wish !== mood && (clip.name !== 'wave_01' || wish === 'talk'))) {
        last = clip
        lastAt = min(at, clip.long)
        fade = over ? 1 : 0
        at = over ? at - clip.long : 0
        mood = over && wish === 'greet' && clip.name === 'wave_01' ? 'listen' : wish
        clip = next(mood)
        // Whoever starts to speak is in the middle of it at once.
        if (mood === 'talk' && !over) at = gesture(clip, Math.random())
      }
      sample(clip, at, now)
      if (fade < 1) {
        sample(last, min(lastAt, last.long), old)
        const k = fade * fade * (3 - 2 * fade)
        other.set(now)
        now.set(old)
        blend(now, other, () => k)
      }
      return now
    },
  }
}
