import { InstancedMesh, Matrix4, SphereGeometry, SurfaceMaterial, type Scene } from '../engine/index.ts'
import { clamp } from '../grounds.ts'
import { wetFloor } from '../physics.ts'
import type { Stay } from '../life.ts'
import type { Spill } from '../liquid.ts'

const droplets = 18
// Compute a flight once per escaping portion. The ray crosses the table
// before the floor, so a sheet leaving its edge can break up onto both.
function spray(spill: Spill) {
  const [x, y, z] = spill.origin
  const [vx, vy, vz] = spill.velocity
  return Array.from({ length: droplets }, (_, i) => {
    const angle = i * 2.39996 + x * 0.5 + z
    const fan = 0.047 + 0.29 * (i / droplets) ** 2
    const ux = vx + fan * Math.cos(angle),
      uz = vz + fan * Math.sin(angle)
    const uy = vy + 0.33 * Math.sin(angle * 5.41)
    let ground = spill.floor,
      flight = 0
    for (let j = 0; j < 4; j++) {
      flight = (uy + Math.sqrt(uy * uy + 19.62 * Math.max(0, y - ground))) / 9.81
      ground = wetFloor(x + ux * flight, z + uz * flight, y)
    }
    // Local surface plane prevents a wet patch floating above tilted snow.
    const a = x + ux * flight,
      b = z + uz * flight
    const dx = clamp((wetFloor(a + 0.045, b, y) - wetFloor(a - 0.045, b, y)) / 0.09, -0.77, 0.77)
    const dz = clamp((wetFloor(a, b + 0.045, y) - wetFloor(a, b - 0.045, y)) / 0.09, -0.77, 0.77)
    const r = (spill.vessel === 'water' ? 0.014 : 0.009) * (0.51 + 0.59 * Math.cos(angle * 2.32) ** 2)
    return { ux, uy, uz, r, flight, ground, dx, dz, delay: 0.006 * i }
  })
}

export function spills(scene: Scene) {
  const shape = new SphereGeometry(1, 10, 7)
  const material = (coffee: boolean) =>
    new SurfaceMaterial({
      color: coffee ? '#56270e' : '#78a0b5',
      roughness: coffee ? 0.18 : 0.1,
      metalness: 0.16,
      transparent: true,
      opacity: coffee ? 0.84 : 0.56,
      depthWrite: false,
    })
  const batches = {
    coffee: new InstancedMesh(shape, material(true), droplets * 8),
    water: new InstancedMesh(shape, material(false), droplets * 8),
  }
  const all = Object.values(batches)
  for (const mesh of all) {
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.renderOrder = 3
    scene.add(mesh)
  }
  const paths = new WeakMap<Spill, ReturnType<typeof spray>>()
  const matrix = new Matrix4()
  return (stay: Stay, alpha = 1) => {
    for (const mesh of all) mesh.count = 0
    for (const spill of stay.spills) {
      const mesh = batches[spill.vessel]
      const [x, y, z] = spill.origin
      let path = paths.get(spill)
      if (!path) {
        path = spray(spill)
        paths.set(spill, path)
      }
      const elapsed = spill.age - (1 - alpha) / 60
      for (const d of path) {
        const t = elapsed - d.delay
        if (t < 0) continue
        const { r, flight, ux, uy, uz } = d
        if (t < flight) {
          const stretch = 1 + Math.min(1.7, 0.33 * Math.abs(uy - 9.81 * t))
          matrix.makeScale(r, r * stretch, r).setPosition(x + t * ux, y + t * (uy - 4.905 * t), z + t * uz)
        } else {
          const landed = t - flight
          const spread = (1 + 2.15 * (1 - Math.exp(-16 * landed))) * clamp((27 - t) / 7, 0, 1)
          if (spread < 0.03) continue
          const size = r * spread
          matrix
            .makeScale(size, 0.0016, size * 0.87)
            .setPosition(x + flight * ux, d.ground + 0.002, z + flight * uz)
          matrix.elements[1] = d.dx * size
          matrix.elements[9] = d.dz * size * 0.87
        }
        mesh.setMatrixAt(mesh.count++, matrix)
      }
    }
    for (const mesh of all) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
