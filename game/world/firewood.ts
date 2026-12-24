import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Node3D } from '../engine/index.ts'
import { homes, snow, yardX, yardZ, type Grounds } from '../grounds.ts'
import { rackSize, sledSize, yardSize } from '../evening.ts'
import { billet } from './hearth.ts'
import { Batch, sequence, type Palette } from './kit.ts'

type Piece = { x: number; y: number; z: number; r: number; h: number; across?: boolean }
// A pile of cut wood whose size follows the store it stands for. All pieces
// share one shape, so the whole pile costs two draw calls.
function pile(parent: Node3D, p: Palette, pieces: Piece[], moving = false) {
  const b = new Batch(),
    rand = sequence(6151)
  billet(b, p, 0, 0, 0, 0.5, 1)
  const place = new Vector3(),
    turn = new Quaternion(),
    size = new Vector3(),
    roll = new Quaternion(),
    axis = new Vector3(0, 0, 1)
  const models = b.finish(new Group()).children.map((o) => {
    const mesh = new InstancedMesh((o as Mesh).geometry, (o as Mesh).material as never, pieces.length)
    mesh.castShadow = !moving
    mesh.dynamicShadow = moving
    mesh.receiveShadow = true
    return mesh
  })
  for (let i = 0; i < pieces.length; i++) {
    const { x, y, z, r, h, across } = pieces[i]
    turn.setFromAxisAngle(new Vector3(0, 1, 0), (across ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.05)
    turn.product(turn, roll.setFromAxisAngle(axis, rand() * 6.28))
    const m = new Matrix4().rotation(turn).scale(size.set(2 * r, 2 * r, h))
    m.setPosition(...(place.set(x, y, z).toArray() as [number, number, number]))
    for (const mesh of models) mesh.setMatrixAt(i, m)
  }
  for (const mesh of models) {
    // Measured once for the full pile. A smaller one lies inside it.
    mesh.computeBoundingSphere()
    parent.add(mesh)
  }
  return (n: number) => {
    for (const mesh of models) {
      mesh.count = n
      mesh.visible = n > 0
    }
  }
}
// Rows of a pyramid, from the ground up.
function pyramid(base: number, r: number, h: number, x: number, y: number, z: number, across = false) {
  const list: Piece[] = []
  for (let row = 0; row < base; row++)
    for (let i = 0; i < base - row; i++) {
      const side = (i - (base - row - 1) / 2) * 2.02 * r
      list.push({
        x: across ? x : x + side,
        y: y + r + row * 1.75 * r,
        z: across ? z + side : z,
        r: r * (0.93 + 0.07 * Math.sin(5 * i + 3 * row)),
        h,
        across,
      })
    }
  return list
}
export function firewoodStores(scene: Node3D, p: Palette, grounds: Grounds, sled: Node3D) {
  // The iron rack beside the stove. Rows of four and three billets.
  const rand = sequence(43712)
  const { x: middle, z, floor, door } = homes.cabin,
    x = middle + door
  const rows: Piece[] = []
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < (j % 2 ? 3 : 4); i++)
      rows.push({
        x: x - 1.398 + i * 0.159 + (j % 2) * 0.076,
        y: floor + 0.146 + j * 0.14 + rand() * 0.009,
        z: z - 1.797 + rand() * 0.043,
        r: 0.074 + rand() * 0.014,
        h: 0.42 + rand() * 0.07,
      })
  const rack = pile(scene, p, rows.slice(0, rackSize))
  // Two skids keep the uncut rounds out of the snow next to the block.
  const ground = snow(yardX, yardZ)
  const b = new Batch()
  for (const d of [-0.13, 0.13]) b.box(p.dark, yardX, ground + 0.03, yardZ + d, 1.3, 0.09, 0.07)
  for (const d of [-0.66, 0.66]) b.box(p.dark, yardX + d, ground + 0.13, yardZ, 0.055, 0.3, 0.34)
  b.finish(scene)
  grounds.add(yardX, yardZ, 1.36, 0.42)
  const yard = pile(scene, p, pyramid(4, 0.15, 0.41, yardX, ground + 0.075, yardZ).slice(0, yardSize))
  // Three rounds and two and one, lashed behind the saddle.
  const load = pile(sled, p, pyramid(3, 0.105, 0.5, 0, 0.6, 1.06, true).slice(0, sledSize), true)
  let last = [-1, -1, -1]
  // Report whose cached shadows change: the moon's for the yard, those of the
  // lamps too for the rack. The load on the sled casts a live shadow.
  return (s: { rack: number; rounds: number; load: number }) => {
    if (s.rack === last[0] && s.rounds === last[1] && s.load === last[2]) return 0
    const lights = s.rack !== last[0] ? -1 : s.rounds !== last[1] ? 1 : 0
    last = [s.rack, s.rounds, s.load]
    rack(s.rack)
    yard(s.rounds)
    load(s.load)
    return lights
  }
}
