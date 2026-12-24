import {
  Color,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  SurfaceMaterial,
  Vector3,
  type Scene,
} from '../engine/index.ts'
import type { Grip } from '../grasp.ts'
import { type FocusTarget, type Grounds, type Point } from '../grounds.ts'
import { balls, heap, laid, layer, lumiFull, lumiLit, lumiSpot, rings } from '../lumi.ts'
import { glow, light, type Palette } from './kit.ts'
import { settledSnow } from './snowbanks.ts'
import { track } from './snowfield.ts'

export function lumilyhty(scene: Scene, p: Palette, grounds: Grounds) {
  const { x, z } = lumiSpot
  const y = settledSnow(x, z, track(x, z), 0.5).y - 0.01
  grounds.add(x, z, 0.62, 0.62)
  const base = new Group()
  base.position.set(x, y, z)
  scene.add(base)
  // Hands press facets into a ball, so none of them is a clean sphere.
  const shape = new IcosahedronGeometry(1, 4)
  const { position, uv } = shape.attributes
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i),
      b = position.getY(i),
      c = position.getZ(i)
    const r =
      1 +
      0.035 * Math.sin(a * 5.1 + b * 3.2) * Math.cos(c * 4.3 - a) +
      0.018 * Math.sin(11 * a - 9 * c + 7 * b) +
      0.01 * Math.sin(23 * b + 19 * c)
    position.setXYZ(i, a * r, b * r, c * r)
    uv.setXY(i, 0.07 * a, 0.07 * (c + b))
  }
  shape.computeVertexNormals()
  // The candle shines through the packed snow.
  const packed = p.snow.clone()
  packed.emissive = new Color(0xff8408)
  packed.emissiveIntensity = 0
  const pile = new InstancedMesh(shape, packed, balls.length)
  const m = new Matrix4(),
    turn = new Quaternion(),
    size = new Vector3(),
    tilt = new Euler()
  balls.forEach((ball, i) => {
    turn.fromEuler(tilt.set(i * 1.7, i * 2.9, i * 0.8))
    m.rotation(turn).scale(size.set(ball.r, ball.r, ball.r)).setPosition(...ball.pos)
    pile.setMatrixAt(i, m)
  })
  pile.castShadow = pile.receiveShadow = true
  pile.frustumCulled = false
  base.add(pile)
  const wax = new Mesh(
    new CylinderGeometry(0.031, 0.034, 0.17, 20),
    new SurfaceMaterial({ color: '#efe3c6', roughness: 0.6 }),
  )
  wax.position.y = 0.1
  base.add(wax)
  const flame = glow(base, 0, 0.235, 0, 0.16, 0)
  const halo = glow(base, 0, 0.3, 0, 1.5, 0)
  const source = light(base, 0, 0.33, 0, 0, 3.4, 0xffa03c)
  const target: FocusTarget = { id: 'lumi', pos: [x, y + 0.2, z], half: [0.38, 0.2, 0.38], range: 2.8 }
  let warm = 0
  const hand: Point = [x, y, z]
  function update(t: number, dt: number, level: number, eye?: { x: number; z: number }, grasp?: Grip) {
    const busy = grasp?.fixture === 'lumi' ? grasp : undefined
    pile.count = heap(level, busy?.touched ? busy.progress : undefined)
    const lit = level === lumiLit
    warm += (Number(lit) - warm) * (1 - Math.exp(-dt * 3.4))
    const flicker = 1 + 0.07 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 14.7 + Math.sin(t * 3.1))
    source.intensity = 3.3 * warm * flicker
    packed.emissiveIntensity = 0.21 * warm * flicker
    flame.material.opacity = 0.95 * warm
    halo.material.opacity = 0.13 * warm * flicker
    const top = Math.min(level, lumiFull) * layer
    target.pos[1] = y + 0.04 + top / 2
    target.half[1] = 0.1 + top / 2
    // The hand follows the ring it lays, on the side of the viewer.
    if (!busy) return hand
    const ring = Math.min(lumiFull, busy.touched ? level : level + 1) - 1
    const out = 0.033 * rings[ring]
    const facing = eye ? Math.atan2(eye.x - x, eye.z - z) : 0
    const a = facing + (laid(busy.progress) - 0.5) * 1.5
    hand[0] = x + out * Math.sin(a)
    hand[1] = y + 0.12 + ring * layer
    hand[2] = z + out * Math.cos(a)
    return hand
  }
  return { target, update }
}
