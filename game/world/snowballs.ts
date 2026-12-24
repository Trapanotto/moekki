import { Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Scene } from '../engine/index.ts'
import type { Snowballs } from '../snowball.ts'
import type { Point } from '../grounds.ts'
import type { Palette } from './kit.ts'

const splats = 28
// Balls in the air and what stays of them on a wall.
export function snowballs(scene: Scene, p: Palette) {
  const lump = (rough: number, seed: number) => {
    const g = new IcosahedronGeometry(1, 4)
    const { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i),
        b = position.getY(i),
        c = position.getZ(i)
      const r = 1 + rough * (Math.sin(a * 4.7 + b * 3.1 + seed) * Math.cos(c * 4.1 - a) + 0.5 * Math.sin(9 * a - 8 * c + 7 * b + seed) + 0.25 * Math.sin(21 * b + 17 * c))
      position.setXYZ(i, a * r, b * r, c * r)
      uv.setXY(i, 0.08 * a, 0.08 * (b + c))
    }
    g.computeVertexNormals()
    return g
  }
  const round = lump(0.05, 0)
  const air = Array.from({ length: 6 }, () => {
    const m = new Mesh(round, p.snow)
    m.scale.setScalar(0.046)
    m.castShadow = true
    m.visible = false
    scene.add(m)
    return m
  })
  const marks = new InstancedMesh(lump(0.24, 2), p.snow, splats)
  marks.frustumCulled = false
  marks.receiveShadow = true
  marks.visible = false
  const m = new Matrix4(),
    q = new Quaternion(),
    e = new Euler(),
    size = new Vector3()
  const nowhere = new Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < splats; i++) marks.setMatrixAt(i, nowhere)
  scene.add(marks)
  let next = 0
  return {
    // The ball in the hand is drawn by whoever draws the hand.
    ball() {
      const g = new Group(),
        b = new Mesh(round, p.snow)
      b.scale.setScalar(0.094)
      g.add(b)
      return g
    },
    stick({ pos, normal }: { pos: Point; normal?: [number, number] }) {
      if (!normal) return
      const wide = 0.075 + 0.02 * Math.sin(next * 5.3)
      q.fromEuler(e.set(0, Math.atan2(normal[0], normal[1]), next * 1.7))
      m.rotation(q).scale(size.set(wide * 1.1, wide, 0.026)).setPosition(pos[0] + 0.012 * normal[0], pos[1], pos[2] + 0.012 * normal[1])
      marks.setMatrixAt(next % splats, m)
      marks.instanceMatrix.needsUpdate = true
      marks.visible = true
      next++
    },
    update({ flying }: Snowballs, alpha: number) {
      air.forEach((mesh, i) => {
        const b = flying[i]
        mesh.visible = !!b
        if (!b) return
        const back = (1 - alpha) / 60
        mesh.position.set(b.pos[0] - b.v[0] * back, b.pos[1] - b.v[1] * back, b.pos[2] - b.v[2] * back)
        mesh.rotation.set(b.age * 9, b.age * 4, 0)
      })
    },
  }
}
