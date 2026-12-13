import { InstancedMesh, Matrix4, SphereGeometry, SurfaceMaterial, type Scene } from '../engine/index.ts'
import { type BootSnow, printLimit, soleHeight } from '../thaw.ts'
import { clamp } from '../grounds.ts'
export function trackedSnow(scene: Scene) {
  const shape = new SphereGeometry(1, 8, 5)
  const clusters = 19
  const frost = new InstancedMesh(
    shape,
    new SurfaceMaterial({ color: '#c6d8e5', roughness: 0.72 }),
    clusters * printLimit,
  )
  const water = new InstancedMesh(
    shape,
    new SurfaceMaterial({
      color: '#362527',
      roughness: 0.13,
      opacity: 0.5,
      transparent: true,
      depthWrite: false,
    }),
    clusters * printLimit,
  )
  const both = [frost, water]
  for (const mesh of both) {
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const matrix = new Matrix4()
  const tread = Array.from({ length: clusters }, (_, i) => ({
    x: ((i % 3) - 1) * 0.037 + 0.007 * Math.sin(i * 4.13),
    z: Math.floor(i / 3) * 0.037 - 0.122 + (i > 11 ? 0.037 : 0) + 0.006 * Math.cos(i * 2.11),
    radius: 0.009 + 0.013 * Math.sin(i * 1.37) ** 2,
  }))
  // The wet sole starts melting on contact. Reveal it once the player's
  // foot is clear, then keep it visible when they retrace their steps.
  const exposed = new WeakSet<object>()
  return (boots: BootSnow, view?: { x: number; z: number }) => {
    frost.count = water.count = 0
    for (const mark of boots.prints) {
      if (!exposed.has(mark)) {
        if (!view || Math.hypot(view.x - mark.x, view.z - mark.z) < 0.32) continue
        exposed.add(mark)
      }
      const c = Math.cos(mark.yaw),
        s = Math.sin(mark.yaw)
      for (const crumb of tread) {
        const { x, z, radius: r } = crumb
        const dry = clamp(1 - mark.age / (4 + r * 560), 0, 1)
        const weight = Math.sqrt(mark.mass) * r
        const powder = dry * weight
        const damp = (1 - dry * 0.83) * clamp((48 - mark.age) / 21, 0, 1) * weight * 1.84
        const dx = mark.x + c * x + s * z,
          dz = mark.z - s * x + c * z,
          y = soleHeight(mark.room, dx, dz)
        if (powder > 0.003)
          frost.setMatrixAt(
            frost.count++,
            matrix.makeScale(powder, powder * 0.39, powder * 0.76).setPosition(dx, y, dz),
          )
        if (damp > 0.003)
          water.setMatrixAt(
            water.count++,
            matrix.makeScale(damp, 0.0013, damp * 0.91).setPosition(dx, y - 0.001, dz),
          )
      }
    }
    for (const mesh of both) {
      mesh.visible = !!mesh.count
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
