// How a ready-made person stands, sits, walks, looks and talks.
import { Group } from '../engine/index.ts'
import type { Pose } from '../interiors.ts'
import { ease } from '../region.ts'
import { actor, blank, blend, matrix, midway, moves, place, sample, type Pose as Frame } from './moves.ts'
import { abs, apply, bend, bone, cos, embody, exp, handTo, hypot, limbTo, max, min, PI, plus, sign, sin, times, turned, unit, type Costume, type Model, type V } from './people.ts'

// A goal for one hand, seen from the hips: x points outwards, y up, z ahead.
type Goal = { at: V; pole: V; fingers: V; palm: V }
const goal = (at: V, pole: V, fingers: V, palm: V): Goal => ({ at, pole, fingers, palm })
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const between = (a: Goal, b: Goal, t: number): Goal => (t <= 0 ? a : t >= 1 ? b : goal(mix(a.at, b.at, t), mix(a.pole, b.pole, t), mix(a.fingers, b.fingers, t), mix(a.palm, b.palm, t)))

export type Persona = {
  root: Group
  // Things that go with the head, the chest and what the right hand holds.
  head: Group
  chest: Group
  cup: Group
  book: Group
  tall: number
  update: (t: number, dt: number, toward?: { yaw: number; pitch: number }, talking?: boolean | 'song', stride?: number) => void
}
export type Manner = { pose: Pose; seat: number; size: number; seed: number; outdoors: boolean; sack?: boolean; mug?: boolean; table?: number; troupe?: string; shy?: boolean }
export function persona(model: Model, look: Costume, { pose, seat, size, seed, outdoors, sack, mug, table = 0.74, troupe, shy }: Manner): Persona {
  const { joints: j, knuckle } = model.meta as Model['meta'] & { knuckle: V[] }
  const body = embody(model, look)
  const root = new Group(),
    head = new Group(),
    chest = new Group(),
    cup = new Group(),
    book = new Group()
  root.scale.setScalar(size)
  root.add(...body.meshes, head, chest, cup, book)
  const far = (a: V, b: V) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const [hips, middle, neck, skull] = j
  const arms = [
    { s: -1, at: j[bone.armR], bones: [bone.armR, bone.foreR, bone.handR] },
    { s: 1, at: j[bone.armL], bones: [bone.armL, bone.foreL, bone.handL] },
  ].map((a) => ({ ...a, upper: far(j[a.bones[0]], j[a.bones[1]]), fore: far(j[a.bones[1]], j[a.bones[2]]) }))
  const legs = [
    { s: -1, at: j[bone.thighR], bones: [bone.thighR, bone.calfR, bone.footR] },
    { s: 1, at: j[bone.thighL], bones: [bone.thighL, bone.calfL, bone.footL] },
  ].map((a) => ({ ...a, thigh: far(j[a.bones[0]], j[a.bones[1]]), calf: far(j[a.bones[1]], j[a.bones[2]]), foot: j[a.bones[2]] }))
  // The lengths below are those of an adult of 1.75 m.
  const b = (arms[0].upper + arms[0].fore) / 0.53,
    reach = arms[0].upper + arms[0].fore,
    drop = j[bone.armL][1] - hips[1],
    wide = abs(j[bone.armL][0])
  const sitting = seat > 0
  const seated = seat / size + 0.082 * b,
    upright = hips[1] - 0.012
  const hang = goal([wide + 0.075 * b, drop - 0.985 * reach, 0.055 * b], [0.35, 0, -1], [-0.06, -1, 0.16], [-1, 0, -0.18])
  const lap = goal([0.12 * b, 0.118 * b, 0.27 * b], [0.7, -0.4, -0.6], [-0.22, -0.2, 1], [0.12, -1, -0.16])
  const board = goal([0.12 * b, table / size - seated + 0.035 * b, 0.31 * b], [0.8, -0.5, -0.4], [-0.55, 0.02, 1], [0, -1, 0])
  const hold = goal([0.13 * b, 0.19 * b, 0.25 * b], [0.6, -0.8, -0.3], [-0.72, 0.12, 0.7], [-0.7, 0, -0.72])
  const rest: Record<Pose, [Goal, Goal]> = {
    stand: [hang, hang],
    // One hand lies on the back of the other.
    clasp: [
      goal([0.085 * b, 0.05 * b, 0.215 * b], [1, -0.2, -0.45], [-0.86, -0.42, 0.26], [-0.16, -0.12, -1]),
      goal([0.095 * b, 0.058 * b, 0.185 * b], [1, -0.2, -0.45], [-0.86, -0.42, 0.22], [-0.16, -0.12, -1]),
    ],
    push: [goal([0.16, 1.035 - upright, 0.385], [0.6, -0.7, -0.4], [0, -0.05, 1], [0, -1, -0.1]), goal([0.16, 1.035 - upright, 0.385], [0.6, -0.7, -0.4], [0, -0.05, 1], [0, -1, -0.1])],
    bear: [goal([0.06, 0.34 * b, 0.225], [0.8, -0.6, 0], [-0.35, 0.1, 1], [-1, 0, 0.3]), goal([0.06, 0.1 * b, 0.225], [0.8, -0.6, 0], [-0.35, 0.1, 1], [-1, 0, 0.3])],
    sit: [lap, lap],
    mug: [hold, lap],
    table: [board, board],
  }
  const hymnal = goal([0.085 * b, 0.27 * b, 0.27 * b], [0.7, -0.8, -0.2], [-0.35, 0.3, 1], [-0.25, 0.9, -0.3])
  const over = goal([0.11 * b, 0.5 * b, 0.13 * b], [0.7, -0.8, 0.1], [0.1, 0.75, -0.6], [-0.3, -0.5, -0.8])
  // Where the mouth is, for the mug and the song.
  const eyes: V = [(j[4][0] + j[5][0]) / 2, (j[4][1] + j[5][1]) / 2, (j[4][2] + j[5][2]) / 2]
  const mouth: V = [0, eyes[1] - 0.068 * b, eyes[2] + 0.045]
  const lean = seed % 2 ? 1 : -1,
    slouch = sitting ? 0.03 + 0.014 * (seed % 5) : 0.02,
    tilt = 0.035 * ((seed % 7) / 3 - 1)
  let glance = 0,
    aside = 0,
    lift = 0,
    until = 0
  let blink = 1.5 + 3 * Math.random(),
    yaw = 0,
    turnedBy = 0,
    turning = false,
    pitch = 0,
    lively = 0,
    song = 0,
    risen = 0,
    moving = 0
  const phase = Math.random() * 9
  // Recorded motions, if this person has any.
  if (pose === 'push' || pose === 'bear' || sack) troupe = undefined
  let player: ReturnType<typeof actor> | undefined,
    met = 0,
    waved = false,
    noticed = 0
  const walker = blank(),
    first = blank(),
    leg = legs[0].thigh + legs[0].calf
  const back = (m: number[]) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
  const act = (t: number, dt: number, seen: boolean, talking: boolean, stride?: number): Frame | undefined => {
    const all = troupe ? moves(troupe) : undefined
    if (!all) return undefined
    if (!player) {
      player = actor(all, seed)
      sample(all.idle_neutral_01, 0, first)
    }
    // A wave for whoever comes along, but not again and again.
    if (seen) {
      met = t
      noticed += dt
    } else noticed = 0
    if (t - met > 45) waved = false
    const greet = seen && noticed > 0.2 + 0.45 * (seed % 5) && !waved && !shy && !sitting && !talking
    const now = player.step(dt, talking ? 'talk' : greet ? 'greet' : seen ? 'listen' : 'idle')
    if (player.mood === 'greet') waved = true
    if (moving > 0.002) {
      const walk = all.walk_neutral,
        round = (walk.travel * leg) / walk.leg
      if (stride !== undefined) paced = (((stride * 0.66) / PI / round) % 1) * walk.long
      sample(walk, paced, walker)
      const busy = 1 - player.hello
      blend(now, walker, (l) => moving * (l > 0 && l < 10 ? busy : 1))
    }
    return now
  }
  let paced = 0,
    heed = 0
  const put = (g: Group, r: number[], at: V, from: V) => {
    // The group keeps the coordinates of the resting person.
    const p = plus(at, apply(r, from), -1)
    g.position.set(...p)
    const w = Math.sqrt(max(0, 1 + r[0] + r[4] + r[8])) / 2
    if (w > 1e-4) g.quaternion.set((r[5] - r[7]) / (4 * w), (r[6] - r[2]) / (4 * w), (r[1] - r[3]) / (4 * w), w)
  }
  book.visible = false
  cup.visible = !!mug
  const update: Persona['update'] = (t, dt, toward, talking = false, stride) => {
    const k = 1 - exp(-dt * 3.2)
    const idle = 0.09 * sin(0.31 * t + phase) + 0.05 * sin(0.83 * t + 2 * phase)
    const seen = toward && abs(toward.yaw) < 1.9
    // Whoever stands turns to the visitor with the whole body, unhurried.
    const whole = !sitting && stride === undefined && pose !== 'push' && pose !== 'bear' && !sack
    const aim = whole && seen && (abs(toward.yaw - turnedBy) > 0.42 || turning) ? toward.yaw : whole ? turnedBy : 0
    turning = whole && abs(aim - turnedBy) > 0.06
    const step = max(-1.5 * dt, min(1.5 * dt, (aim - turnedBy) * k))
    turnedBy += step
    const span = sitting ? 0.95 : 0.85
    yaw += ((seen ? max(-span, min(span, toward.yaw - turnedBy)) : idle * 1.6) - yaw) * k
    pitch += ((seen ? max(-0.5, min(0.42, toward.pitch)) : -0.03) - pitch) * k
    lively += (Number(talking === true) - lively) * k
    song += (Number(talking === 'song') - song) * k
    moving += (Number(stride !== undefined) - moving) * (1 - exp(-dt * 7))
    const breath = sin(t * 1.45 + phase),
      bar = sin((t * PI) / 2.16)
    body.done()
    // Hips
    const wish = talking === 'song' && sitting && !mug ? 1 : 0
    risen += sign(wish - risen) * min(abs(wish - risen), dt / (1.5 + 0.35 * sin(phase * 7)))
    const up = sitting ? ease(risen) : 1,
      bow = sitting ? 0.55 * sin(PI * up) * (1 - 0.4 * up) : 0
    const strideAt = stride ?? 0
    const frame = act(t, dt, !!seen, talking === true, stride)
    const alive = frame && !sitting ? frame : undefined
    const from0 = plus(place(first, 1), place(first, 2)).map((v) => v / 2) as V
    // From the studio floor to the snow under these feet.
    const stood = (p: V, rest: number, own: number): V => plus([0, own + (p[1] - rest) * leg, 0], apply(turned(0, turnedBy, 0), [(p[0] - from0[0]) * leg, 0, (p[2] - from0[2]) * leg]))
    const height = sitting ? seated + (upright - seated) * up : upright - moving * (0.022 + 0.014 * cos(2 * strideAt)) - (pose === 'push' ? 0.03 : 0)
    // The feet stay where they are, the hips come over them.
    const ahead = sitting ? (1 - up) * 0 + up * (legs[0].thigh * 0.94) - 0.1 * sin(PI * up) : 0
    const facing = turned(0, turnedBy, 0)
    const sway = (1 - moving) * (sitting ? 0 : 1)
    const at: V = alive ? stood(place(alive, 0), place(first, 0)[1], upright) : plus([0, height, ahead], apply(facing, [-0.022 * lean * sway + 0.004 * sin(0.42 * t + phase), 0, 0]))
    const pushing = pose === 'push' ? 0.16 : 0
    const pelvis = times(facing, alive ? matrix(alive, 0) : turned(bow * 0.5 + pushing * 0.5 + (sitting ? -0.05 * (1 - up) : 0), 0.06 * sin(strideAt) * moving, -0.028 * lean * sway + 0.025 * sin(strideAt) * moving))
    body.set(bone.hips, pelvis, at)
    // Sitting people borrow the way the chest moves above the hips.
    const chestwise = frame && sitting ? times(times(back(matrix(frame, 0)), matrix(frame, 1)), back(times(back(matrix(first, 0)), matrix(first, 1)))) : undefined
    const towards = times(facing, turned(0, yaw * 0.14, 0))
    let ribs = alive
      ? times(towards, matrix(alive, 1))
      : times(pelvis, turned(slouch * (1 - up * Number(sitting)) + bow * 0.5 + pushing * 0.5 + 0.005 * breath + (sack ? 0.09 : 0), yaw * 0.14 - 0.1 * sin(strideAt) * moving, 0.045 * lean * sway + song * 0.03 * bar))
    if (chestwise) ribs = times(ribs, chestwise)
    const trunk = plus(at, apply(pelvis, plus(middle, hips, -1)))
    body.set(bone.chest, ribs, trunk)
    put(chest, ribs, trunk, middle)
    // Neck and head share the way. Singers lift the chin.
    const nod = lively * 0.045 * sin(t * 5.3)
    const down = -pitch * (1 - 0.7 * song) - slouch - (sitting ? 0 : 0.01) - pushing + nod - song * (0.08 + 0.04 * sin((t * PI) / 1.08))
    const side = yaw * (1 - 0.6 * song) * 0.86
    // Whoever listens keeps the head calmer than in the studio.
    const calm = (l: number) => midway(matrix(frame!, l), [1, 0, 0, 0, 1, 0, 0, 0, 1], heed)
    heed += (0.6 * Number(!!seen) - heed) * k
    const nape = alive ? times(times(facing, turned(-pitch * 0.45, yaw * 0.5, 0)), calm(2)) : times(ribs, turned(down * 0.4, side * 0.4, 0)),
      napeAt = plus(trunk, apply(ribs, plus(neck, middle, -1)))
    body.set(bone.neck, nape, napeAt)
    const face = alive ? times(times(facing, turned(-pitch * 0.9 * (1 - 0.7 * song) - song * (0.08 + 0.04 * sin((t * PI) / 1.08)), yaw * 0.95 * (1 - 0.6 * song), song * 0.06 * bar)), calm(3)) : times(nape, turned(down * 0.6, side * 0.6, tilt + idle * 0.25 + lively * 0.04 * sin(t * 2.1) + song * 0.06 * bar)),
      faceAt = plus(napeAt, apply(nape, plus(skull, neck, -1)))
    body.set(bone.head, face, faceAt)
    put(head, face, faceAt, skull)
    // Eyes lead, the head follows. In between they jump a little.
    until -= dt
    if (until < 0) {
      until = 0.5 + 2.4 * Math.random() ** 2
      const loose = seen ? 0.035 : 0.24
      aside = loose * (2 * Math.random() - 1)
      lift = 0.5 * loose * (2 * Math.random() - 1)
    }
    const before = seen ? max(-0.42, min(0.42, toward.yaw - turnedBy - yaw)) : 0,
      above = seen ? max(-0.2, min(0.2, toward.pitch - pitch)) : 0
    glance += (before + aside - glance) * (1 - exp(-dt * 22))
    const gaze = times(face, turned(-above - lift, glance, 0))
    for (const e of [bone.eyeR, bone.eyeL]) body.set(e, gaze, plus(faceAt, apply(face, plus(j[e], skull, -1))))
    blink -= dt
    if (blink < 0) blink = 2 + 4 * Math.random()
    body.act.z = (body.act.z + 1) % 32
    body.act.x = max(0, 1 - abs(blink - 0.09) / 0.09)
    // Syllables of different length. Singers hold the vowels.
    const talk = max(0, 0.18 + 0.55 * sin(12.7 * t + 2.2 * sin(3.1 * t + phase)) + 0.35 * sin(7.1 * t + phase))
    body.act.y = min(1.25, 0.78 * lively * talk + song * (0.6 + 0.45 * sin((t * PI) / 0.54) ** 2))

    // Legs
    for (const l of legs) {
      const hip = plus(at, apply(pelvis, plus(l.at, hips, -1)))
      if (alive) {
        const n = l.s < 0 ? 10 : 13,
          which = l.s < 0 ? 1 : 2
        const goal = stood(place(alive, which), place(first, which)[1], l.foot[1])
        // Turning on the spot takes little steps.
        if (turning) goal[1] += 0.035 * max(0, sin(t * 8 + (l.s > 0 ? 0 : PI)))
        const thigh = times(facing, matrix(alive, n)),
          front: V = [thigh[6], thigh[7], thigh[8]]
        const { mid, end } = bend(hip, goal, l.thigh, l.calf, front)
        body.set(l.bones[0], limbTo(plus(mid, hip, -1), front), hip)
        const calf = times(facing, matrix(alive, n + 1))
        body.set(l.bones[1], limbTo(plus(end, mid, -1), [calf[6], calf[7], calf[8]]), mid)
        body.set(l.bones[2], times(facing, matrix(alive, n + 2)), end)
        continue
      }
      const free = l.s === lean
      const swing = strideAt + (l.s > 0 ? 0 : PI)
      // On the ground for one half of a step, in the air for the other.
      const forth = 0.31 * b * cos(swing),
        raised = max(0, -sin(swing))
      const standing = plus([0, l.foot[1], 0], apply(facing, [l.foot[0] + l.s * (free ? 0.035 : 0.012), 0, l.foot[2] + (free ? 0.05 : 0)]))
      const walking: V = [l.foot[0] * 0.8, l.foot[1] + 0.085 * raised, l.foot[2] + forth]
      let foot = mix(standing, walking, moving)
      let point = moving * (0.32 * raised * (cos(swing) < 0 ? 1.4 : -0.5) - 0.16 * max(0, cos(swing)) * (1 - raised))
      if (sitting) {
        const low = seated - 0.05 * b - l.calf
        foot = [l.s * (0.115 + 0.012 * (seed % 3)) * b, max(l.foot[1], low), l.thigh * 0.95 + (free ? 0.05 : 0)]
        // Now and then a foot looks for another place.
        const shift = ease((sin(0.19 * t + phase + 2.4 * l.s) - 0.2) / 0.16 + 0.5)
        foot = plus(foot, [0, 0.09 * shift * (1 - shift), (low > l.foot[1] + 0.02 ? 0 : -0.07) * shift])
        point = low > l.foot[1] + 0.02 ? 0.35 : 0
      }
      const { mid, end } = bend(hip, foot, l.thigh, l.calf, apply(facing, [l.s * (sitting ? 0.1 : 0.12), sitting ? 0.6 * (1 - up) : 0, 1]))
      const toes = apply(facing, [l.s * 0.14, 0, 1])
      const upper = limbTo(plus(mid, hip, -1), plus(toes, [0, 0.9 * (sitting ? 1 - up : 0), 0])),
        lower = limbTo(plus(end, mid, -1), toes)
      body.set(l.bones[0], upper, hip)
      body.set(l.bones[1], lower, mid)
      body.set(l.bones[2], times(facing, times(turned(0, l.s * (sitting ? 0.16 : 0.1), 0), turned(point, 0, 0))), end)
    }
    // Arms
    const walk = moving * cos(strideAt)
    for (const [i, a] of arms.entries()) {
      const shoulder = plus(trunk, apply(ribs, plus(a.at, middle, -1)))
      // Thick sleeves keep the arms a little away from the coat.
      const n = a.s < 0 ? 4 : 7
      const recorded = (l: number) => {
        const r = sitting ? times(ribs, times(back(matrix(frame!, 1)), matrix(frame!, l))) : times(towards, matrix(frame!, l))
        return l === n + 2 ? r : times(times(facing, times(turned(0, 0, a.s * (outdoors ? 0.07 : 0.02)), back(facing))), r)
      }
      const follow = (from: number[], fore: number[], hand: number[]) => {
        const elbow = plus(shoulder, apply(from, plus(j[a.bones[1]], j[a.bones[0]], -1)))
        const wrist = plus(elbow, apply(fore, plus(j[a.bones[2]], j[a.bones[1]], -1)))
        const top = table / size + 0.07
        if (pose === 'table' && wrist[1] < top) {
          // Never through the table.
          const { mid, end } = bend(shoulder, [wrist[0], top, max(wrist[2], 0.2 * b)], a.upper, a.fore, plus(elbow, shoulder, -1))
          body.set(a.bones[0], limbTo(plus(mid, shoulder, -1), [from[6], from[7], from[8]]), shoulder)
          body.set(a.bones[1], limbTo(plus(end, mid, -1), [fore[6], fore[7], fore[8]]), mid)
          body.set(a.bones[2], hand, end)
          return
        }
        body.set(a.bones[0], from, shoulder)
        body.set(a.bones[1], fore, elbow)
        body.set(a.bones[2], hand, plus(elbow, apply(fore, plus(j[a.bones[2]], j[a.bones[1]], -1))))
      }
      if (alive) {
        follow(recorded(n), recorded(n + 1), recorded(n + 2))
        continue
      }
      let g = rest[pose][i]
      const right = a.s < 0
      if (pose === 'stand' && outdoors && !sack && seed % 3) g = between(g, rest.clasp[i], 1 - moving)
      if (sack && right) g = over
      else if (moving > 0.01 && g === hang) {
        const f = -walk * -a.s
        g = goal(plus(g.at, [0, 0.035 * abs(f) * b, 0.2 * f * b]), g.pole, plus(g.fingers, [0, 0, 0.5 * f]), g.palm)
      }
      if (sitting && risen > 0.3 && !mug) g = between(g, hymnal, ease((risen - 0.3) / 0.45))
      const tell = !frame && right && pose !== 'mug' && pose !== 'push' && pose !== 'bear' ? lively * (1 - moving) : 0
      // The right hand helps with the story.
      if (tell > 0.01) g = between(g, goal([(0.2 + 0.03 * sin(t * 1.9)) * b, (0.17 + 0.05 * sin(t * 2.7)) * b, (0.27 + 0.03 * sin(t * 3.4 + 1)) * b], [0.6, -0.8, -0.4], [-0.3 + 0.2 * sin(t * 2.2), 0.42, 1], [-0.7, 0.55, 0.1]), tell)
      const local = (v: V): V => apply(facing, [a.s * v[0], v[1], v[2]])
      const steady: V = pose === 'push' || pose === 'bear' ? [0, upright, 0] : [0, height, ahead]
      let wrist = plus(plus(steady, apply(facing, [0, 0, 0])), local(plus(g.at, [0, 0.003 * breath, 0])))
      let fingers = unit(local(g.fingers)),
        palm = unit(local(g.palm))
      if (mug && right) {
        const sip = ease((sin(0.23 * t + phase) - 0.86) / 0.1) * (1 - ease(lively * 1.3))
        // The rim meets the lips and the head comes a little towards it.
        const lips = plus(faceAt, apply(face, plus(mouth, skull, -1)))
        const inHand = (w: V, f: V, p: V) => plus(plus(plus(w, f, 0.088 * b), p, 0.046 * b), [0, 1, 0], 0.022)
        const cupAt = mix(inHand(wrist, fingers, palm), plus(lips, [0, -0.032, 0.046]), sip)
        wrist = plus(plus(plus(cupAt, fingers, -0.088 * b), palm, -0.046 * b), [0, 1, 0], -0.022 - 0.02 * sip)
        cup.position.set(...cupAt)
        cup.rotation.set(-0.72 * sip, -0.9, 0, 'YXZ')
      }
      const { mid, end } = bend(shoulder, wrist, a.upper, a.fore, local(g.pole))
      const hand = handTo(fingers, palm, a.s)
      const along = plus(end, mid, -1),
        first = plus(mid, shoulder, -1)
      // The forearm takes most of the turn of the hand.
      const thumb: V = [hand[6], hand[7], hand[8]]
      const elbow = limbTo(first, plus(along, first, -0.4))
      const hinge: V = [elbow[6], elbow[7], elbow[8]]
      const fore = limbTo(along, plus(thumb, hinge, 0.55))
      // Hands leave the lap to help with the story.
      // Where the studio let the arm hang, it stays on the lap.
      const lent = frame && sitting && !(mug && right) ? recorded(n + 1) : undefined
      const story = lent ? ease(min(1, lively * 1.15)) * ease((0.93 - lent[4]) / 0.5) : 0
      if (story > 0.01) {
        follow(midway(elbow, recorded(n), story), midway(fore, recorded(n + 1), story), midway(hand, recorded(n + 2), story))
        continue
      }
      body.set(a.bones[0], elbow, shoulder)
      body.set(a.bones[1], fore, mid)
      body.set(a.bones[2], hand, end)
    }
    if (sitting) {
      book.visible = risen > 0.74
      if (book.visible) {
        book.position.set(0, height + 0.315 * b, ahead + 0.41 * b)
        book.rotation.x = -0.55
      }
    }
  }
  void knuckle
  update(0, 1)
  body.done()
  // The eyes above the ground, for whoever looks back.
  return { root, head, chest, cup, book, tall: size * (sitting ? seated + eyes[1] - hips[1] : eyes[1]), update }
}
