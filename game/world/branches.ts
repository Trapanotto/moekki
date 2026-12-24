import {
  Geometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  type Mesh,
  UnlitMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
  mergeGeometries,
  standIn,
  within,
} from '../engine/index.ts'
import { gust } from '../weather.ts'
import { dockX, doors, homes, start } from '../grounds.ts'
import { Batch, sequence, tau, type Maps, type Palette } from './kit.ts'
import { woodlandWind } from './wind.ts'
import { daylit, partBoughs } from './woodlight.ts'

// Shorten in the direction of a building instead of clipping vegetation with the camera.
// Include the porch and the overhanging eaves in the exclusion volume.
export function clearance(x: number, z: number) {
  let limit = Infinity
  for (const key of doors) {
    const h = homes[key]
    const dx = Math.max(0, Math.abs(x - h.x) - h.w / 2 - 0.72)
    const dz = Math.max(0, Math.abs(z - h.z - 0.51) - h.d / 2 - 1.23)
    limit = Math.min(limit, Math.hypot(dx, dz))
  }
  return limit
}

// Bound the whole moving spray against a separating plane through the
// nearest point of each roof. Outward growth can continue on the open side.
function shelter(x: number, z: number, reach: number) {
  const planes = []
  for (const key of doors) {
    const h = homes[key]
    const dx = h.x - x,
      dz = h.z + 0.51 - z
    const u = Math.sign(dx) * Math.max(0, Math.abs(dx) - h.w / 2 - 0.72)
    const v = Math.sign(dz) * Math.max(0, Math.abs(dz) - h.d / 2 - 1.23)
    const r = Math.hypot(u, v)
    if (r && r < 1.6 * reach) planes.push({ x: u / r, z: v / r, gap: r })
  }
  // Leave the path between the dock lamps and the approach from the
  // forest open, including the exposed ends of the windward branches.
  if (z < -3 && x > dockX + 1.3 && x < dockX + 2.5) planes.push({ x: -1, z: 0, gap: x - dockX - 1.03 })
  const dx = start.x - x,
    dz = start.z - z,
    d = Math.hypot(dx, dz)
  if (d > 0 && d < 3.9) planes.push({ x: dx / d, z: dz / d, gap: Math.max(d * 0.52, d - 1.36) })
  return planes
}

export function boughs(m: Maps, p: Palette, trunks: Batch) {
  const rand = sequence(69342)
  const matrices: Matrix4[] = [],
    // The cell of the trunk each spray grows on.
    stands: string[] = [],
    colors: Color[] = []
  // Side shoots only close gaps for somebody who stands nearby.
  const shoots = new Set<number>()
  // Pin the woody rib in havu.webp to a common, curved axis. The lower
  // sprays hang off either side, the snow-bearing part curls upwards.
  if (m.branch) m.branch.anisotropy = 16
  const spray = (detailed: boolean) =>
    mergeGeometries(
      [-1, 1].map((side) => {
        const g = new PlaneGeometry(1, 2, detailed ? 6 : 3, detailed ? 2 : 1)
        const { position: pts, uv } = g.attributes
        for (let j = 0; j < pts.count; j++) {
          const u = pts.getX(j) + 0.5,
            v = pts.getY(j)
          const knot = Math.min(2, Math.floor(u * 3 + 1e-6))
          const rib = [0.56, 0.64, 0.56, 0.21]
          const mid = rib[knot] + (rib[knot + 1] - rib[knot]) * (u * 3 - knot)
          if (!v) uv.setY(j, mid)
          const ridge = spine(u)
          // Offset opposite fans so their tips do not meet in a mirror seam.
          const reach = v * (v > 0 ? 1 - mid : mid) * (0.58 + 0.087 * side)
          // Wrap each fan over the rib and down one flank, keeping the
          // snow ridge closed when looking along a branch from the tip.
          const arc = (1 - 0.72 * u * u) * (v > 0 ? 0.004 : v < 0 ? 0.21 + 0.037 * side : 0.079)
          pts.setXYZ(
            j,
            u - Math.abs(reach) * u * (0.16 + 0.13 * side),
            ridge.y + reach * (0.68 + side * 0.104 - u * 0.13) + (v === 0 ? 0.016 : 0),
            ridge.z + side * (detailed ? arc : reach * (0.67 + 0.32 * u)),
          )
        }
        return g
      }),
    )
  const branch = spray(true),
    canopy = spray(false)
  const foliage = new UnlitMaterial({
    map: m.branch,
    side: DoubleSide,
    alphaTest: 0.43,
    alphaToCoverage: true,
  })
  const wind = { value: new Vector3(0, 0, 0.38) }

  foliage.customize = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform vec3 wind;\n' +
      woodlandWind +
      shader.vertexShader
        .replace(
          '/*deform*/',
          `

      vec3 base=instanceMatrix[3].xyz;
      vec3 axis=instanceMatrix[0].xyz;
      float spread=sin(base.y*34.+axis.z*7.);
      float weight=cos(34.2*base.x+axis.x*17.+base.y*6.);
      float reach=position.x;
      float sag=reach*(1.-reach);
      // Loaded branches sag in the middle. The free leader rises again.
      transformed.z+=spread*position.z*.21+weight*sag*.24;
      transformed.y+=spread*reach*(.047*reach-.12*position.z)-sag*(.18+.21*weight);
      // Snow gathers on the upward fans. The collar is fixed, the tips
      // droop with increasing load and rebound when wind strips them.
      float snowLoad=wind.z*(.83+.17*weight);
      transformed.y+=reach*reach*(.042-.156*snowLoad);
      transformed.y+=max(position.y,0.)*reach*(.32*snowLoad-.09);
      vec3 air=breeze(wind.x,base+axis*reach*.42,.64*reach+.13*weight);
      float flex=wind.y*reach*reach*(1.+.22*weight)*(1.145-.4*snowLoad);
      transformed.y+=flex*(.038*air.y-.017*air.x-axis.x*.007*air.x);
      vec2 pressure=air.xz*.061*flex;
      transformed.xz+=vec2(dot(pressure,axis.xz), dot(pressure,instanceMatrix[2].xz))
        *inversesqrt(max(.01,dot(axis,axis)));
      transformed.z+=position.y*flex*.17*air.y;
      // Brush the soft ends away from the moving shoulders. Both the
      // needles and their snow caps share exactly the same deformation.
      vec3 shoulder=base+mat3(instanceMatrix)*transformed-cameraPosition;
      float pressureRadius=dot(shoulder.xz,shoulder.xz)+.62*shoulder.y*shoulder.y;
      float press=(1.-smoothstep(.017,.51,pressureRadius))*reach*reach;
      vec2 push=shoulder.xz*inversesqrt(.012+pressureRadius);
      transformed.xz+=vec2(dot(push,axis.xz),dot(push,instanceMatrix[2].xz))
        *(.293*press/max(.07,dot(axis,axis)));
      transformed.y-=press*.091;
    `,
        )
        .replace(
          'st=uv;',
          `st=uv;
        // Light reaches the outer needles while the collar stays in shade.
        vColor*=max(.16,.53+.72*position.x+1.03*position.y);
        vColor*=1.+(wind.z-.38)*.43*smoothstep(-.14,.12,position.y);
      `,
        )
    daylit(shader)
    shader.fragmentShader = shader.fragmentShader.replace(
      '/*pigment*/',
      `
      #ifdef ALBEDO
        float snow=smoothstep(.14,.57,texel.b);
        float nearBranch=1.-smoothstep(.83,4.2,length(vViewPosition));
        vec3 drift=worldSurface*vec3(12.4,24.6,16.3);
        float ridge=sin(drift.x+drift.z)*cos(drift.y-.71*drift.x);
        float crust=sin(2.41*drift.y-.63*drift.z+ridge)*.07+.087*ridge;
        diffuseColor.rgb*=mix(vec3(1.04,1.21,1.22),vec3(1.37,1.32,1.28),snow);
        diffuseColor.rgb*=1.+crust*snow*nearBranch;
        // With distance these crowns take on the dull green of the forest.
        float away=length(vViewPosition);
        diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.21,.71,.08))*vec3(.9,1.01,1.17),.55*smoothstep(7.,28.,away));
        // Up close, a spray seen from its edge would smear into a blade.
        vec3 face=normalize(cross(dFdx(worldSurface),dFdy(worldSurface)));
        if(cut>0.)diffuseColor.a*=mix(smoothstep(.1,.38,abs(dot(face,normalize(vViewPosition)))),1.,smoothstep(2.,4.,away));
        // An extra optical gap for the lens when ducking under a low bough.
        if(length(vViewPosition)<.18) discard;
        if(cut>0.)${partBoughs}
      #endif
    `,
    )
  }
  function plant(x: number, y: number, z: number, h: number, radius: number) {
    const space = clearance(x, z)
    if (space < 0.25) return false
    const width = Math.min(radius, space * 0.88)
    if (width < h * 0.072) return false
    const limits = shelter(x, z, radius)
    const variation = sequence(Math.round(x * 7741 + z * 33123))
    const shoot = sequence(Math.round(x * 4177 + z * 9311) + 5)
    const levels = 13 + Math.ceil(h * 1.24)
    const taper = h * 0.0132
    const lean = (rand() - 0.5) * width * 0.13
    const stem = new CylinderGeometry(0.015, taper, h, 10, 4)
    const uv = stem.attributes.uv
    const axis = stem.attributes.position
    const bend = (u: number) => lean * u * u
    for (let j = 0; j < uv.count; j++) {
      axis.setXYZ(j, axis.getX(j) + bend(axis.getY(j) / h + 0.49), axis.getY(j), axis.getZ(j))
      uv.setY(j, uv.getY(j) * h * 1.05)
    }
    trunks.add(stem, p.bark, x, y + h * 0.49, z)
    const stand = Math.floor(x / 4.5) + ',' + Math.floor(z / 4.5)
    let phase = rand() * tau
    const crown = 1.56 + 0.48 * Math.sin(phase)
    const heavy = variation()
    const broad = h < 3 ? 1 : 1.05 + 0.096 * variation()
    const pathWidth = Math.max(0.3, Math.hypot(x - start.x, z - start.z) - 0.84)
    for (let layer = 0; layer < levels; layer++) {
      const f = layer / (levels - 1)
      const reach = radius * broad * (1.09 - 0.94 * f ** crown) * (0.75 + 0.25 * rand())
      const count = 8 + Math.floor(rand() * 3 - f * 3)
      phase += 2.399
      for (let i = 0; i < count; i++) {
        const a = phase + (i * tau) / count + rand() * 0.36
        let l = reach * (0.64 + 0.38 * rand()) * (1 + 0.105 * Math.sin(a * 2 + phase * 0.055))
        const origin = y + h * (0.105 + f * 0.879) + ((0.5 - rand()) * h * 0.84) / levels
        const leanX = bend((origin - y) / h)
        const droop = (1 - f) * (0.064 + 0.136 * heavy)
        const mat = new Matrix4().makeRotationFromEuler(
          new Euler(rand() * 0.66 - 0.33, a, -0.15 + rand() * 0.43 - droop + f * 0.13 + f ** 8 * 0.76, 'YXZ'),
        )
        const thickness = 0.91 + 0.36 * rand()
        for (const n of limits) {
          const e = mat.elements
          const axis = e[0] * n.x + e[2] * n.z
          const across = Math.abs(e[8] * n.x + e[10] * n.z)
          const vertical = Math.abs(e[4] * n.x + e[6] * n.z)
          const extent = Math.max(0, axis) * 1.09 + across * 0.43 + vertical * 0.55 * thickness + 0.132
          l = Math.min(l, (n.gap - leanX * n.x - 0.036) / extent)
        }
        if (origin < 3.5) l = Math.min(l, pathWidth * (0.86 + 0.12 * variation()))
        mat.scale(new Vector3(l, l * thickness, l))
        mat.setPosition(x + leanX, origin, z)
        matrices.push(mat)
        stands.push(stand)
        const c = (0.72 + 0.54 * f) * (0.63 + 0.55 * rand()) * (1 + 0.26 * Math.cos(a + 0.52))
        colors.push(new Color(0.205 * c, 0.334 * c, 0.511 * c))
        // One flat spray cannot fill a long bough at eye level. Side shoots
        // spread from its rib, so it is dense from below and from the tip.
        if (origin - y > 3.1 || l < 0.7) continue
        for (let k = 0; k < 5; k++) {
          const u = 0.24 + 0.14 * k + 0.05 * shoot()
          const side = (k + i) % 2 ? 1 : -1
          const size = (0.56 - 0.34 * u) * (0.82 + 0.36 * shoot())
          const rib = spine(u)
          const twig = new Matrix4()
            .makeRotationFromEuler(
              new Euler(0.5 * shoot() - 0.25, -side * (0.62 + 0.42 * shoot()), 0.08 - 0.22 * shoot(), 'YXZ'),
            )
            .scale(new Vector3(size, size * 0.86, size))
          twig.setPosition(u, rib.y - 0.17 * u * (1 - u), rib.z)
          shoots.add(matrices.length)
          matrices.push(new Matrix4().multiply(mat, twig))
          stands.push(stand)
          const g = c * (0.8 + 0.36 * shoot())
          colors.push(new Color(0.205 * g, 0.334 * g, 0.511 * g))
        }
      }
    }
    return true
  }
  function finish(scene: Scene) {
    const cells = new Map<string, number[]>()
    // Neighbours share a cell, but no tree is ever cut in two.
    matrices.forEach((_, i) => {
      const id = stands[i]
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id)!.push(i)
    })
    const all: Mesh[] = []
    const tips = spruceTips()
    const needles = new UnlitMaterial({ vertexColors: true, side: DoubleSide, map: m.snow })
    needles.customize = foliage.customize
    for (const indices of cells.values()) {
      indices.sort((a, b) => Number(shoots.has(a)) - Number(shoots.has(b)) || a - b)
      const close = indices.filter((index) => {
        const m = matrices[index].elements
        return m[13] < 3.47 && Math.hypot(m[12], m[14]) < 13.7 && index % 3 === 1 && Math.hypot(m[0], m[1], m[2]) > 0.55
      })
      const mesh = new InstancedMesh(close.length ? branch : canopy, foliage, indices.length)
      indices.forEach((index, i) => {
        mesh.setMatrixAt(i, matrices[index])
        mesh.setColorAt(i, colors[index])
      })
      if (close.length) {
        const fine = new InstancedMesh(tips, needles, close.length)
        close.forEach((index, i) => {
          fine.setMatrixAt(i, matrices[index])
          fine.setColorAt(i, colors[index])
        })
        fine.layers.set(1)
        within(fine, 17, 1.5)
        all.push(fine)
      }
      mesh.layers.set(1)
      mesh.castShadow = true
      mesh.computeBoundingSphere()
      all.push(mesh)
      if (close.length) all.push(standIn(mesh, canopy, 12, 3.5))
      const sparse = standIn(mesh, canopy, 50, 16)
      sparse.count = indices.filter((i) => !shoots.has(i)).length
      all.push(sparse)
    }
    scene.add(...all)
    return all
  }
  return {
    plant,
    finish,
    animate: (t: number, speed = gust(t), load = 0.38) => wind.value.set(t, Math.min(1.65, speed), load),
  }
}

function spine(x: number) {
  return new Vector3(x, 0.035 * Math.sin(x * 4.9) - 0.1 * x ** 2, 0.031 * Math.sin(6 * x))
}

// The close underside of a spray has physical twigs and needles between the
// two foliage surfaces. Only the lower whorls carry this additional mesh.
function spruceTips() {
  const rnd = sequence(108)
  const pos: number[] = [],
    color: number[] = []
  const leaf = (a: Vector3, b: Vector3, width: number, tint: number, roll: number) => {
    const c = new Color(tint)
    const dy = Math.cos(roll) * width,
      dz = Math.sin(roll) * width
    pos.push(a.x, a.y - dy, a.z - dz, a.x, a.y + dy, a.z + dz, b.x, b.y, b.z)
    for (const g of [0.71, 0.92, 1.34]) color.push(c.r * g, c.g * g, c.b * g)
  }
  for (let j = 0; j < 7; j++) {
    const x = j / 7
    const a = spine(x),
      b = spine(x + 1 / 7)
    leaf(a, b, 0.011, 0x806052, 0)
    leaf(b, a, 0.009, 0x8e7055, 1.15)
    if (j < 2) continue
    for (const sign of [-1, 1]) {
      const tip = b.clone()
      tip.z += sign * (0.282 - 0.257 * x) * (0.76 + 0.32 * rnd())
      tip.y -= 0.032 + 0.093 * rnd()
      const elbow = a.clone().lerp(tip, 0.59)
      elbow.y += 0.031
      leaf(a, elbow, 0.008, 0x796758, 0.41)
      leaf(elbow, tip, 0.005, 0x5b6b4d, 0.75)
      for (let k = 0; k < 15; k++) {
        const pt = k < 4 ? a.clone().lerp(elbow, k / 4) : elbow.clone().lerp(tip, (k - 4) / 10)
        const ang = k * 2.4 + j * 0.71
        const reach = (0.017 + rnd() * 0.024) * (1 - 0.021 * k)
        const end = pt
          .clone()
          .add(new Vector3(0.024, Math.cos(ang) * reach, 0.015 * sign + Math.sin(ang) * reach))
        leaf(pt, end, 0.0021, Math.cos(ang) > 0.83 ? 0xbfcfd4 : k % 3 ? 0x52855d : 0x315f50, ang + 0.93)
      }
    }
  }
  // A scalloped ridge of powder lies over the wooden rib. The edges hang
  // below the snow sampled from the branch texture. Share the interior
  // vertices across both faces so there is no open seam in the crest.
  const indices = Array.from({ length: pos.length / 3 }, (_, i) => i)
  const skirt = [0.13, 0.68, 1.07, 0.89, 0.37, 0.12]
  const roof = [0.004, 0.029, 0.062, 0.058, 0.023, 0.002]
  const columns = roof.length
  const steps = 16
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      x = 0.075 + t * 0.87
    const root = spine(x)
    const profile = (0.05 + Math.sin(t * Math.PI) ** 0.65) * (0.73 + rnd() * 0.33) * (1.16 - 0.75 * t)
    const offset = profile * (rnd() - 0.5) * 0.037
    for (let k = 0; k < columns; k++) {
      const i = pos.length / 3
      const side = (2 * k) / (columns - 1) - 1
      pos.push(
        x + profile * (rnd() - 0.5) * 0.044,
        root.y + profile * (roof[k] + 0.023 * rnd()),
        root.z + offset + profile * side * (0.051 + 0.019 * rnd()),
      )
      const g = skirt[k] * (0.82 + 0.25 * rnd()) * (j === 0 || j === steps ? 0.43 : 1)
      color.push(g, 0.97 * g, 0.92 * g)
      if (j && k) indices.push(i - columns - 1, i - 1, i - columns, i - columns, i - 1, i)
    }
  }
  const geo = new Geometry()
  const uv: number[] = []
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 4, (pos[i + 1] + pos[i + 2]) * 3)
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.setAttribute('color', new Float32BufferAttribute(color, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return geo
}
