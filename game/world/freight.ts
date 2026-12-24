import { BufferAttribute, Geometry, Group } from '../engine/index.ts'
import { Step, errands, freight, type Errand } from '../errands.ts'
import type { Plan } from '../interiors.ts'
import { Batch, half, plain, tau, type Mat } from './kit.ts'

type Kind = Errand['thing']
// The things people send each other: brown paper and string, wool, a letter.
export function parcels(wool: (color: string) => Mat) {
  const paper = plain('#a47c4d'),
    white = plain('#ece4d0'),
    red = plain('#9a2b26'),
    tag = plain('#e9dcc0')
  // A sock lies on its side: leg, heel and foot in one bent, flattened tube.
  const sock = (b: Batch, x: number, y: number, z: number, yarn: Mat, cuff: Mat) => {
    const leg = (s: number): [number, number, number] => {
      // The middle line turns a quarter around the heel.
      const bend = Math.min(1, Math.max(0, (s - 0.5) / 0.2))
      const a = bend * half
      const straight = Math.min(s, 0.5) * 0.36,
        foot = Math.max(0, s - 0.7) * 0.4
      return [-0.16 + straight + 0.05 * Math.sin(a), 0.05 * (1 - Math.cos(a)) + foot, a]
    }
    const width = (s: number) => {
      const heel = Math.exp(-(((s - 0.6) / 0.1) ** 2))
      const toe = Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.86) / 0.14) ** 2))
      return (0.043 + 0.011 * heel - 0.004 * Math.exp(-(((s - 0.4) / 0.12) ** 2))) * toe
    }
    const tube = (from: number, to: number, puff: number) => {
      const position: number[] = [],
        uv: number[] = [],
        index: number[] = []
      const n = 22,
        m = Math.max(3, Math.round((to - from) * 46))
      for (let i = 0; i <= m; i++) {
        const s = from + ((to - from) * i) / m
        const [u, v, a] = leg(s)
        const w = width(s) + puff
        for (let k = 0; k <= n; k++) {
          const c = (k / n) * tau
          const across = w * Math.cos(c),
            up = (0.0135 + puff) * Math.min(1, w / 0.02) * Math.sign(Math.sin(c)) * Math.abs(Math.sin(c)) ** 0.7
          position.push(x + u + across * Math.sin(a), y + up, z + v - across * Math.cos(a))
          uv.push((k / n) * 0.9, s * 1.6)
          if (i && k) {
            const q = i * (n + 1) + k
            index.push(q, q - 1, q - n - 2, q, q - n - 2, q - n - 1)
          }
        }
      }
      const g = new Geometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
      g.setIndex(index)
      g.computeVertexNormals()
      return g
    }
    b.add(tube(0, 1, 0), yarn, 0, 0, 0)
    b.add(tube(0, 0.16, 0.0025), cuff, 0, 0, 0)
    b.add(tube(0.2, 0.225, 0.0012), cuff, 0, 0, 0)
    b.add(tube(0.25, 0.275, 0.0012), cuff, 0, 0, 0)
    b.add(tube(0.52, 0.67, 0.001), cuff, 0, 0, 0)
    b.add(tube(0.9, 1, 0.001), cuff, 0, 0, 0)
  }
  const box = (b: Batch, w: number, h: number, d: number, string: Mat, wrap: Mat = paper) => {
    b.board(wrap, 0, h / 2, 0, w, h, d, 0.006)
    b.board(string, 0, h / 2, 0, 0.012, h + 0.005, d + 0.005, 0.002)
    b.board(string, 0, h / 2, 0, w + 0.005, h + 0.005, 0.012, 0.002)
    // A bow with two loops and a label on a thread.
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const at = (k: number): [number, number, number] => {
          const a = (k / 9) * tau
          return [s * (0.03 - 0.03 * Math.cos(a)), h + 0.006 + 0.016 * Math.sin(a / 2), 0.02 * Math.sin(a)]
        }
        b.stick(string, at(i), at(i + 1), 0.0045, 0.0045, 6)
      }
    b.board(tag, w * 0.28, h + 0.004, d * 0.24, 0.07, 0.003, 0.04, 0.001, 0.4)
  }
  return (kind: Kind) => {
    const b = new Batch()
    if (kind === 'letter') {
      b.board(white, 0, 0.004, 0, 0.17, 0.005, 0.115, 0.001)
      for (const s of [-1, 1]) b.stick(paper, [s * 0.083, 0.007, -0.055], [0, 0.0072, 0.012], 0.0012, 0.0012, 4)
      b.oval(red, 0, 0.0075, 0.012, 0.013, 0.003, 0.013, 14)
    } else if (kind === 'parcel') box(b, 0.3, 0.17, 0.22, red)
    else if (kind === 'crate') box(b, 0.52, 0.38, 0.4, plain('#d9ccb0'))
    else if (kind === 'gift') box(b, 0.2, 0.2, 0.2, white, red)
    else if (kind === 'bone') {
      b.stick(white, [-0.09, 0.024, 0], [0.09, 0.024, 0.01], 0.016, 0.016, 12)
      for (const s of [-1, 1]) for (const v of [-1, 1]) b.oval(white, s * 0.1, 0.025, 0.005 + s * 0.005 + v * 0.02, 0.025, 0.023, 0.024, 14)
      b.pole(red, 0, 0.024, 0.005, 0.0185, 0.022, 0, half, 0.0185, 16)
    } else {
      const own = kind === 'pair'
      const yarn = wool(own ? '#5c6d7c' : '#a63d3a'),
        cuff = wool('#efe6d2')
      sock(b, 0, 0.015, -0.04, yarn, cuff)
      sock(b, 0.02, 0.042, -0.028, yarn, cuff)
    }
    return b.finish(new Group())
  }
}

type Spot = { house: string; piece?: string; u: number; v: number; y?: number; turn?: number }
// Where each thing waits, and where it ends up. Measured from a piece of
// furniture, u towards the light side of the room.
const spots: Record<string, [Spot | undefined, Spot | undefined]> = {
  letter: [{ house: 'aho', piece: 'table', u: 0.76, v: 0.04, turn: 0.3 }, undefined],
  parcel: [
    { house: 'post', piece: 'till', u: 1.72, v: 0.06, turn: 0.12 },
    { house: 'heikki', piece: 'tree', u: -0.52, v: -0.1, y: 0.012, turn: 0.4 },
  ],
  bone: [
    { house: 'shop', piece: 'till', u: 0.95, v: 0.12, turn: 0.5 },
    { house: 'laine', piece: 'dog', u: 0.12, v: 0.66, y: 0.012, turn: 0.2 },
  ],
  socks: [
    { house: 'salo', piece: 'table', u: 0.7, v: 0, turn: 1.45 },
    { house: 'rantala', piece: 'table', u: 0.7, v: 0, turn: 1.45 },
  ],
  crate: [{ house: 'post', piece: 'till', u: 1.72, v: 0.62, y: 0, turn: -0.2 }, undefined],
  gift: [undefined, undefined],
  pair: [{ house: 'salo', piece: 'table', u: -0.7, v: 0, turn: 1.75 }, undefined],
}
// Lay everything out in a furnished house. The result shows what is there now.
export function shelves(room: Group, plan: Plan, make: (kind: Kind) => Group) {
  const shown: { at: Group; when: () => boolean }[] = []
  for (const e of errands)
    spots[e.id].forEach((spot, side) => {
      if (spot?.house !== plan.house.id) return
      const piece = plan.pieces.find((q) => q.kind === spot.piece)!
      const g = make(e.thing)
      g.position.set(piece.u + spot.u * (plan.style === 'home' ? plan.side : 1), spot.y ?? piece.h + 0.004, piece.v + spot.v)
      g.rotation.y = spot.turn ?? 0
      room.add(g)
      const ready = () => (e.after ?? []).every((id) => freight.now[id] === Step.done)
      shown.push({ at: g, when: side ? () => freight.now[e.id] === Step.done : () => (freight.now[e.id] ?? 0) < Step.carried && (e.id !== 'pair' || ready()) })
    })
  return () => {
    for (const { at, when } of shown) at.visible = when()
  }
}
