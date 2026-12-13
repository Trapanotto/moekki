import { InstancedMesh, Matrix4, SphereGeometry, SurfaceMaterial, type Scene } from '../engine/index.ts'
import { clamp } from '../grounds.ts'
import { wetFloor, dropContact } from '../physics.ts'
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
    // Keep the first part of the pour coherent, with smaller strays breaking
    // away as the remaining sheet loses pressure against the rim.
    const fan = 0.017 + 0.37 * (i / droplets) ** 2
    const ux = vx + fan * Math.cos(angle),
      uz = vz + fan * Math.sin(angle)
    const uy = vy + (0.042 + fan) * Math.sin(angle * 5.41)
    const { ground, flight } = dropContact(spill.origin, ux, uy, uz)
    // Local surface plane prevents a wet patch floating above tilted snow.
    const a = x + ux * flight,
      b = z + uz * flight
    // A neighbouring drop across a stair or a table edge belongs to a
    // different plane. Never tilt this patch towards the floor below.
    const grade = (rise: number) => (Math.abs(rise) > 0.095 ? 0 : clamp(rise / 0.09, -0.77, 0.77))
    const dx = grade(wetFloor(a + 0.045, b, y) - wetFloor(a - 0.045, b, y))
    const dz = grade(wetFloor(a, b + 0.045, y) - wetFloor(a, b - 0.045, y))
    const r =
      (spill.vessel === 'water' ? 0.016 : 0.01) * (1 - fan) * (0.76 + 0.34 * Math.cos(angle * 2.32) ** 2)
    const speed = Math.hypot(ux, uz)
    return {
      ux,
      uy,
      uz,
      r,
      flight,
      ground,
      dx,
      dz,
      speed,
      c: speed ? ux / speed : 1,
      s: speed ? uz / speed : 0,
      delay: 0.006 * i,
    }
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
          // Align the major axis with the ballistic tangent; the width
          // contracts as a droplet stretches, preserving volume.
          const vy = uy - 9.81 * t
          const speed = Math.hypot(d.speed, vy)
          const stretch = 1 + Math.min(1.85, 0.4 * speed)
          const width = r / Math.sqrt(stretch)
          const h = speed > 1e-6 ? d.speed / speed : 0,
            v = speed > 1e-6 ? vy / speed : 1
          matrix.makeScale(1, 1, 1).setPosition(x + t * ux, y + t * (uy - 4.905 * t), z + t * uz)
          const e = matrix.elements
          e[0] = width * d.c * v
          e[1] = -width * h
          e[2] = width * d.s * v
          e[4] = r * stretch * h * d.c
          e[5] = r * stretch * v
          e[6] = r * stretch * h * d.s
          e[8] = -width * d.s
          e[10] = width * d.c
        } else {
          const landed = t - flight
          const spread = (1 + 2.15 * (1 - Math.exp(-16 * landed))) * clamp((27 - t) / 7, 0, 1)
          if (spread < 0.03) continue
          const size = r * spread
          const long = size * (1 + 0.26 * Math.min(2, d.speed))
          matrix
            .makeScale(long * d.c, 0.0016, size * d.c)
            .setPosition(x + flight * ux, d.ground + 0.002, z + flight * uz)
          matrix.elements[2] = d.s * long
          matrix.elements[8] = -d.s * size
          matrix.elements[1] = (d.dx * d.c + d.dz * d.s) * long
          matrix.elements[9] = (d.dz * d.c - d.dx * d.s) * size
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
