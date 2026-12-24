import test from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, Mesh, PlaneGeometry, SurfaceMaterial, coarse, standIn, structure, within, Group } from '../game/engine/index.ts'

const triangles = (g) => g.index.count / 3
test('a coarse shape shares its points, keeps its rim and loses triangles', () => {
  const g = new PlaneGeometry(10, 10, 40, 40)
  const p = g.attributes.position
  const rim = (i) => Math.abs(p.getX(i)) > 4.99 || Math.abs(p.getY(i)) > 4.99
  const far = coarse(g, 1.3, rim)
  assert.equal(far.attributes.position, p)
  assert.ok(triangles(far) < triangles(g) / 3, triangles(far) + ' triangles')
  const used = new Set(far.index.array)
  for (let i = 0; i < p.count; i++) if (rim(i)) assert.ok(used.has(i), 'rim point ' + i)
  // The area stays closed: the pieces still add up to the whole plane.
  let area = 0
  for (let i = 0; i < far.index.count; i += 3) {
    const [a, b, c] = far.index.array.subarray(i, i + 3)
    area += ((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getX(c) - p.getX(a)) * (p.getY(b) - p.getY(a))) / 2
  }
  assert.ok(Math.abs(area - 100) < 1e-3, 'area ' + area)
})
test('a stand-in takes over exactly where the mesh ends', () => {
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), new SurfaceMaterial(), 5)
  const a = standIn(mesh, new PlaneGeometry(1, 1), 12, 4),
    b = standIn(a, new PlaneGeometry(1, 1), 50, 16)
  for (const key of ['range', 'modest']) {
    const [near, middle, far] = [mesh, a, b].map((m) => m[key])
    assert.equal(near[0], 0)
    assert.equal(near[1], middle[0])
    assert.equal(middle[1], far[0])
    assert.equal(far[1], Infinity)
  }
  assert.equal(b.lead, mesh)
  assert.equal(b.instanceMatrix, mesh.instanceMatrix)
})
test('the scene only counts real changes of what is visible', () => {
  const group = new Group(),
    mesh = new Mesh(new PlaneGeometry(1, 1), new SurfaceMaterial())
  group.add(mesh)
  const before = structure.revision
  mesh.visible = true
  assert.equal(structure.revision, before)
  mesh.visible = false
  assert.equal(structure.revision, before + 1)
  assert.equal(within(group, 30), group)
  assert.equal(mesh.range[1], 30)
})
