import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  UnlitMaterial,
  Vector2,
  Vector3,
  mergeGeometries,
  type Scene,
  within as until,
} from '../engine/index.ts'
import { trailDistance } from '../sleigh.ts'
import { fibreLight } from './fibreLight.ts'
import { shore, snow, type Grounds } from '../grounds.ts'
import {
  island,
  isleRadius,
  headland,
  summit,
  cove,
  pathDistance,
  footpathDistance,
  routeDistance,
  rampHeight,
  runout,
  mire,
  mireEdge,
  signal,
  forestCabin,
  radius,
  villageInset,
  within,
} from '../region.ts'
import { sequence, tau, type Maps, type Palette } from './kit.ts'
import { boulder, Scree } from './mineral.ts'
import { sway } from './sway.ts'
import { woodlandWind } from './wind.ts'
import { daylit, partBoughs, parting } from './woodlight.ts'
import type { Plant, Woods } from './woods.ts'
import { Timber, kept, type Wood } from '../timber.ts'
import { outposts } from './outposts.ts'
import { firs, wallDistance } from '../village.ts'
import { spoor } from './spoor.ts'
import { sledTrail } from './sledtrail.ts'

type Tree = {
  x: number
  z: number
  h: number
  y: number
  w: number
  a: number
  tint: number
  lying?: Matrix4 | null
  young?: boolean
}
// The first forest ended here. Its random stream must not see later trails.
const elder = 109
// Keep the snowmobile route, its ramps and the open mire free of trunks.
const cleared = (x: number, z: number) =>
  routeDistance(x, z) < 2.75 || mireEdge(x, z) < 0.98 || rampHeight(x, z) > 0 || (runout(x, z) && !kept(x, z))
const randTree = () => {
  const rng = sequence(65123)
  const list: Tree[] = []
  function place(x: number, z: number, rock = false, outer = false) {
    const r = Math.hypot(x, z)
    if (rock) {
      if (
        isleRadius(x, z) > 0.78 ||
        Math.hypot(x - signal.x, z - signal.z) < 3.3 ||
        Math.abs(x - island.x) < 3.4 ||
        (x > signal.x - 1.8 && x < signal.x + 2.1 && z > signal.z)
      )
        return
    } else {
      if (r < 16.7 || z < shore(x) + 1.8 || footpathDistance(x, z) < 2.27) return
      const old = r <= 133 && x >= -126 && x < 129 && z >= -32 && z < 131
      if (outer ? old || r > radius + 13 : r > 133) return
      if (
        Math.hypot(x - headland.x, z - headland.z) < 5.1 ||
        Math.hypot(x - cove.x, z) < 6.7 ||
        Math.hypot(x - forestCabin.x, z - forestCabin.z) < 7.5 ||
        Math.hypot(x - summit.x, z - summit.z) < 6
      )
        return
      // Leave sightlines from the benches down to the water.
      if (z < headland.z && Math.abs(x - headland.x + 0.28 * (z - headland.z)) < 7) return
      if (z < summit.z && z > 19 && Math.abs(x - 4) < 4 + (summit.z - z) * 0.29) return
    }
    const grove = 0.53 + 0.2 * Math.sin(x * 0.31 + z * 0.14) + 0.21 * Math.cos(z * 0.51 - x * 0.13)
    if (!rock && rng() > 0.43 + 0.49 * grove) return
    const h = (rock ? 3.1 : 4.2) + rng() * (rock ? 4.8 : 5.6) + grove * 2.43
    const w = h * (0.31 + 0.13 * rng())
    list.push({ x, z, h, y: snow(x, z) - 0.15, w, a: tau * rng(), tint: 0.69 + 0.48 * rng() })
  }
  for (let x = -126; x < 127; x += 3)
    for (let z = -32; z < 128; z += 3) place(x + rng() * 2.73, z + rng() * 2.73)
  for (let i = 0; i < 47; i++) place(island.x + rng() * 24 - 12, island.z + rng() * 18 - 9, true)
  for (let x = -153; x < 153; x += 3)
    for (let z = -32; z < 170; z += 3) place(x + rng() * 2.73, z + rng() * 2.73, false, true)
  return list
}

// One instanced crown contains offset, drooping whorls. Each tree has
// its own aspect, tint, lean and wind phase. The same roots are used by
// the distant silhouette and by the geometry close to the walker.
// The slope from the summit to the yard is everybody's first ski run.
const piste = (x: number, z: number) => Math.abs(x - 2) < 5.5 && z > 16 && z < 53
function crown() {
  const rand = sequence(771),
    shoot = sequence(5113)
  const sprays: PlaneGeometry[] = []
  // The colour channel remembers how high on the stem a bough grows.
  const grow = (geo: PlaneGeometry, root: number) => {
    geo.setAttribute('color', new BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(root), 3))
    sprays.push(geo)
  }
  for (let l = 0; l < 17; l++) {
    const f = l / 16
    const n = 6 - Math.floor(f * 2)
    for (let j = 0; j < n; j++) {
      const a = 2.39 * l + (j * tau) / n + rand() * 0.37
      const reach = 0.56 * (1 - 0.87 * f ** 1.31) * (0.66 + rand() * 0.42) * (l < 2 ? 0.8 : 1)
      const y = 0.109 + 0.85 * f ** 0.93 + 0.046 * (rand() - 0.5)
      const geo = new PlaneGeometry(1, 1, 6, 4)
      const pos = geo.attributes.position
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getX(k) + 0.5,
          v = pos.getY(k),
          d = u * reach
        const across = reach * v * (0.75 - u * 0.39)
        const high =
          y +
          d * (0.048 + 0.17 * f - 0.13 * Math.sin(u * Math.PI)) +
          reach * (v * 0.205 - 0.34 * v * v) -
          0.031 * u * (1 - f)
        pos.setXYZ(
          k,
          Math.cos(a) * d + Math.sin(a) * across,
          high,
          Math.sin(a) * d - Math.cos(a) * across,
        )
      }
      grow(geo, y)
      // At eye level a single fan looks like a torn sheet. Side shoots leave
      // the rib to the left and right, each turned a little differently.
      if (f > 0.46) continue
      for (let k = 0; k < 5; k++) {
        const u = 0.24 + 0.125 * k + 0.05 * shoot()
        const side = (k + j) % 2 ? 1 : -1
        const long = reach * (0.6 - 0.36 * u) * (0.8 + 0.4 * shoot())
        const turn = a + side * (0.55 + 0.45 * shoot())
        const roll = 0.35 + 0.75 * shoot()
        const rib =
          y + u * reach * (0.048 + 0.17 * f - 0.13 * Math.sin(u * Math.PI)) - 0.031 * u * (1 - f)
        const twig = new PlaneGeometry(1, 1, 3, 2)
        const at = twig.attributes.position
        for (let q = 0; q < at.count; q++) {
          const s = at.getX(q) + 0.5,
            v = at.getY(q)
          const wide = long * v * (0.72 - 0.34 * s) * Math.cos(roll)
          at.setXYZ(
            q,
            Math.cos(a) * u * reach + Math.cos(turn) * long * s + Math.sin(turn) * wide,
            rib + long * (0.34 * v * Math.sin(roll) - 0.16 * v * v + 0.05 * s - 0.15 * s * s),
            Math.sin(a) * u * reach + Math.sin(turn) * long * s - Math.cos(turn) * wide,
          )
        }
        grow(twig, y)
      }
    }
  }
  // Three upright sprays carry the leading shoot past the last whorl.
  for (let j = 0; j < 3; j++) {
    const geo = new PlaneGeometry(1, 1, 1, 1),
      pos = geo.attributes.position
    const a = j * 1.05
    for (let k = 0; k < pos.count; k++) {
      const u = pos.getX(k) + 0.5,
        v = pos.getY(k) * 0.11 * (1 - 0.8 * u)
      pos.setXYZ(k, v * Math.cos(a), 0.87 + 0.15 * u, v * Math.sin(a))
    }
    grow(geo, 1)
  }
  return mergeGeometries(sprays)
}
export function backcountry(
  scene: Scene,
  m: Maps,
  p: Palette,
  grounds: Grounds,
  shade: (x: number, z: number, r: number, k: number) => void,
  wood: Woods,
  timber: Timber,
) {
  function grows(t: { x: number; z: number; y: number; h: number }, r: number, kind: Wood, box = 0.038 * t.h) {
    return (pose: (m: Matrix4 | null) => void) => {
      const { x, z, y, h } = t
      if (!within(x, z, -2)) return
      const solid = grounds.scatter(x, z, box)
      // The lighthouse keeps its few trees.
      if (z > -40) timber.add({ x, z, y, h, r: r * h, wood: kind, box: solid, pose })
    }
  }
  // Crowns may touch, but no tree grows out of another one.
  const roots = new Map<string, { x: number; z: number; h: number }[]>()
  const key = (x: number, z: number) => Math.floor(x / 4) + ',' + Math.floor(z / 4)
  const root = (t: { x: number; z: number; h: number }) => {
    const k = key(t.x, t.z)
    if (!roots.has(k)) roots.set(k, [])
    roots.get(k)!.push(t)
  }
  const crowded = (x: number, z: number, h: number) => {
    if (kept(x, z)) return false
    for (const dx of [-4, 0, 4])
      for (const dz of [-4, 0, 4])
        if (
          roots
            .get(key(x + dx, z + dz))
            ?.some((t) => Math.hypot(t.x - x, t.z - z) < Math.min(2.6, 0.55 + 0.075 * (t.h + h)))
        )
          return true
    return false
  }
  timber.trunks.forEach(root)
  const squeezed = new Set<object>(),
    kin = new Set<object>()
  const planted = (plant: Plant, r: number, kind: Wood, box: number) =>
    grows(plant, r, kind, box)((m) => plant.pose?.(m))
  // Pines hold the dry crests and the thin soil of the island, spruces the
  // hollows. Take them out of the spruce stand after it has been laid out.
  const trees = randTree().filter((t) => {
    if (crowded(t.x, t.z, t.h)) squeezed.add(t)
    else root(t)
    const ridge = Math.sin(t.x * 0.083 + 1.9) * Math.cos(t.z * 0.071 - 0.6)
    const pick = Math.abs(Math.sin(t.x * 91.7 + t.z * 47.3))
    if (pick > (t.z < -40 ? 0.42 : 0.13 + 0.42 * Math.max(0, ridge))) return true
    if (cleared(t.x, t.z) || squeezed.has(t)) return false
    const plant = wood.pine(t.x, t.y + 0.1, t.z, t.h * (1 + 0.24 * pick), t.a, 0.8 + 0.4 * t.tint)
    planted(plant, 0.022, 'pine', 0.034 * t.h)
    shade(t.x, t.z, 0.9 + t.w * 0.3, 0.52)
    return false
  })
  // Forest around Koskela and single firs between the houses.
  const hedge = sequence(8161)
  for (let i = 0; i < 2600; i++) {
    const x = 141 + 128 * hedge(),
      z = -8 + 107 * hedge(),
      a = tau * hedge(),
      size = hedge(),
      tone = hedge()
    if (Math.hypot(x, z) < radius + 12 || villageInset(x, z) < -10 || routeDistance(x, z) < 2.75) continue
    const h = 4 + 7.5 * size ** 1.3
    if (crowded(x, z, h) || z < shore(x) + 3 || wallDistance(x, z) < 0.6 + 0.26 * h) continue
    const t: Tree = { x, z, h, y: snow(x, z) - 0.15, w: h * (0.31 + 0.12 * tone), a, tint: 0.7 + 0.45 * tone }
    trees.push(t)
    root(t)
  }
  for (const [x, z, h] of firs) {
    const t: Tree = { x, z, h, y: snow(x, z) - 0.12, w: h * 0.42, a: x, tint: 1 }
    trees.push(t)
    kin.add(t)
    root(t)
  }
  // Seedlings stand in loose families on the open slopes. They give the wide
  // snow a scale and leave the view down to the water free.
  const nursery = sequence(5533)
  for (let i = 0, n = 0; i < 260 && n < 230; i++) {
    const cx = 210 * (nursery() - 0.5),
      cz = 118 * nursery()
    const size = 2 + Math.floor(nursery() * 4)
    for (let k = 0; k < size; k++) {
      const x = cx + 5 * (nursery() - 0.5),
        z = cz + 5 * (nursery() - 0.5),
        h = 0.55 + 1.35 * nursery() ** 2,
        a = tau * nursery(),
        tone = 0.72 + 0.4 * nursery()
      if (
        Math.hypot(x, z) < 19 ||
        z < shore(x) + 3 ||
        footpathDistance(x, z) < 1.7 ||
        cleared(x, z) ||
        Math.hypot(x - headland.x, z - headland.z) < 5.5 ||
        Math.hypot(x - cove.x, z) < 7 ||
        Math.hypot(x - summit.x, z - summit.z) < 6.5 ||
        Math.hypot(x - forestCabin.x, z - forestCabin.z) < 7.5 ||
        wallDistance(x, z) < 1 ||
        crowded(x, z, h)
      )
        continue
      const t: Tree = { x, z, h, y: snow(x, z) - 0.08 * h, w: h * (0.5 + 0.12 * nursery()), a, tint: tone, young: true }
      trees.push(t)
      root(t)
      n++
    }
  }
  shade(forestCabin.x, forestCabin.z - 0.9, 5.02, 0.85)
  for (const side of [-1, 1]) shade(forestCabin.x + 2.278 * side, forestCabin.z - 3.283, 0.7, 0.53)
  const clock = { value: new Vector2() }
  const distant = new UnlitMaterial({ map: m.tree, alphaTest: 0.44, side: DoubleSide, alphaToCoverage: true })
  const near = distant.clone()
  near.map = m.branch
  for (const mat of [near, distant]) {
    const detail = mat === near
    mat.customize = (s) => {
      s.uniforms.weatherClock = clock
      s.uniforms.parting = parting
      s.vertexShader =
        'uniform vec2 weatherClock;\n' +
        (detail ? 'uniform float parting;out float limbed;\n' : '') +
        woodlandWind +
        s.vertexShader
          .replace(
            '/*deform*/',
            `
          vec3 base=instanceMatrix[3].xyz;
          float d=length(base.xz-cameraPosition.xz);
          float growth=` +
              (detail ? '1.-smoothstep(19.,26.,d);' : 'cameraPosition.y<-.1?1.:smoothstep(13.,21.,d);') +
              `
          vec3 air=breeze(weatherClock.x,base,position.y*.71);
          transformed.xz*=growth;
          transformed.xz+=air.xz*.025*weatherClock.y*position.y*position.y;
          transformed.y+=air.y*.0023*weatherClock.y*uv.x;
          ` +
              (detail
                ? `limbed=parting*(1.-smoothstep(2.3,2.9,d))*(1.-smoothstep(2.5,2.6,color.x*length(instanceMatrix[1].xyz)));`
                : ''),
          )
          .replace(
            'st=uv;',
            `st=uv;vColor*=` + (detail ? '(.46+.64*uv.x+.31*position.y);' : '(.54+.94*uv.y);'),
          )
      daylit(s)
      if (detail)
        s.fragmentShader = s.fragmentShader.replace(
          '/*pigment*/',
          `/*pigment*/
          // Needles lose their green in twilight, as they do in the far cards.
          float dim=dot(diffuseColor.rgb,vec3(.21,.71,.08));
          diffuseColor.rgb=mix(vec3(dim)*vec3(.92,1.04,1.13),diffuseColor.rgb,.68);
          `,
        )
      // Cards seen from the edge collapse into slivers. Their partner stays.
      s.fragmentShader = (detail ? 'in float limbed;\n' : '') + s.fragmentShader.replace(
        '/*pigment*/',
        `/*pigment*/
        vec3 face=normalize(cross(dFdx(worldSurface),dFdy(worldSurface)));
        diffuseColor.a*=smoothstep(${detail ? '.08,.32' : '.3,.62'},abs(dot(face,normalize(vViewPosition))));
        ${detail ? partBoughs + 'diffuseColor.a*=1.-limbed;' : ''}
        ${detail ? '// The photograph runs off its sheet. Let twigs end before the border does.\n        diffuseColor.a*=smoothstep(.0,.07,min(st.y,1.-st.y))*smoothstep(.0,.06,1.-st.x);' : ''}`,
      )
    }
  }
  const rng = sequence(891)
  // The painted crowns further off already hide their stems.
  const pole = p.bark.clone()
  const finish = p.bark.customize
  pole.customize = (s) => {
    finish?.(s)
    s.vertexShader = s.vertexShader.replace(
      '/*deform*/',
      `/*deform*/
      float far=smoothstep(15.,22.,length(instanceMatrix[3].xz-cameraPosition.xz));
      transformed.y=(transformed.y+.5)*(1.-.84*far)-.5;`,
    )
  }
  // Trees are grouped by place, so stands behind the viewer need no drawing.
  const post = new CylinderGeometry(0.013, 0.131, 1, 7)
  type Stand = { trunks: InstancedMesh; far: InstancedMesh }
  const cell = (x: number, z: number) => Math.floor(x / 32) + ',' + Math.floor(z / 32)
  const groups = new Map<string, Tree[]>()
  const seat = new Map<Tree, number>()
  for (const t of trees) {
    const id = cell(t.x, t.z)
    if (!groups.has(id)) groups.set(id, [])
    seat.set(t, groups.get(id)!.push(t) - 1)
  }
  const card = new PlaneGeometry(1, 1, 2, 2)
  const v = card.attributes.position
  for (let i = 0; i < v.count; i++)
    v.setXYZ(i, v.getX(i), v.getY(i) + 0.5, 0.12 * Math.cos(v.getX(i) * Math.PI) * (0.5 - v.getY(i)))
  const stands = new Map<string, Stand>()
  for (const [id, list] of groups)
    stands.set(id, {
      trunks: new InstancedMesh(post, pole, list.length),
      far: new InstancedMesh(card, distant, 2 * list.length),
    })
  const standOf = (t: Tree) => stands.get(cell(t.x, t.z))!
  // Detailed crowns around the walker, sorted by compass direction.
  const whorls = crown()
  const close = Array.from({ length: 8 }, () => new InstancedMesh(whorls, near, 120))
  const mat = new Matrix4(),
    scale = new Vector3()
  const local = new Matrix4()
  // Place a part of the tree, given in the frame of its root.
  const put = (t: Tree, part: Matrix4, y = 0) => {
    if (t.lying === null) return mat.makeScale(0, 0, 0)
    if (!t.lying) return mat.copy(part).setPosition(t.x, t.y + y, t.z)
    return mat.multiply(t.lying, part.setPosition(0, y, 0))
  }
  const transform = (t: Tree, turn = 0) =>
    put(t, local.makeRotationY(t.a + turn).scale(scale.set(t.w, t.h, t.w)))
  let moved = false
  function erect(t: Tree) {
    const { trunks, far } = standOf(t),
      index = seat.get(t)!
    const thickness = 0.133 * t.h
    trunks.setMatrixAt(
      index,
      put(t, local.makeRotationY(t.a).scale(scale.set(thickness, t.h * 0.91, thickness)), t.h * 0.455),
    )
    for (let j = 0; j < 2; j++) far.setMatrixAt(index * 2 + j, transform(t, j * Math.PI * 0.5))
  }
  const tint = (t: Tree, far = false) =>
    far
      ? new Color(0.285 * t.tint, 0.392 * t.tint, 0.495 * t.tint)
      : new Color(0.262 * t.tint, 0.392 * t.tint, 0.56 * t.tint)
  const stones = new Scree(34)
  // On a slope a stone sits as deep as its lowest edge needs. The drift
  // buries the uphill side.
  const seated = (x: number, y: number, z: number, r: number) => {
    let low = y
    for (let i = 0; i < 8; i++)
      low = Math.min(low, snow(x + 1.15 * r * Math.sin(i * 0.7854), z + 1.15 * r * Math.cos(i * 0.7854)))
    return y - 0.22 * r - Math.min(1.15 * r, 1.05 * (y - low))
  }
  trees.forEach((tree) => {
    const { x, z, w } = tree
    const { trunks, far } = standOf(tree),
      index = seat.get(tree)!
    for (let j = 0; j < 2; j++) far.setColorAt(index * 2 + j, tint(tree, true))
    const gone = !kin.has(tree) && (cleared(x, z) || squeezed.has(tree))
    if (tree.young) {
      shade(x, z, 0.16 + 0.5 * w, 0.42)
      erect(tree)
      return
    }
    if (gone) tree.lying = null
    else {
      grows(tree, 0.0174, 'spruce')((m) => {
        tree.lying = m && (tree.lying ?? new Matrix4()).copy(m)
        erect(tree)
        for (const mesh of [trunks, far]) {
          mesh.instanceMatrix.needsUpdate = true
          mesh.computeBoundingSphere()
        }
        moved = true
      })
      shade(x, z, 0.51 + w * 0.56, 0.72)
      shade(x, z, 0.47, 0.68)
    }
    erect(tree)
    if (rng() < 0.31 && Math.hypot(x, z) < elder) {
      const r = 0.28 + 0.83 * rng(),
        u = x + 0.39 * w,
        v = z + 0.43
      if (footpathDistance(u, v) < 1.83 || z < -40 || gone || cleared(u, v) || piste(u, v)) return
      const base = snow(u, v)
      boulder(stones.at(u, v), p, u, seated(u, base, v, r), v, r)
      shade(u, v, 1.4 * r, 0.12 + 0.64 * Math.min(1, r / 0.42) ** 1.5)
      if (r > 0.5) grounds.scatter(u, v, 1.35 * r)
    }
  })
  for (const { trunks, far } of stands.values()) {
    trunks.receiveShadow = true
    for (const mesh of [trunks, far]) {
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  for (const mesh of close) {
    // Claim the colours at full size, before the count changes.
    mesh.setColorAt(0, new Color(1, 1, 1))
    mesh.layers.set(1)
    scene.add(mesh)
  }
  // Frosted birches gather along the shore, beside the trails and at the
  // upper edge of the forest. Their saplings and a few buried boulders give
  // the open slopes a scale.
  const wild = sequence(70241)
  const open = (x: number, z: number, gap: number) =>
    Math.hypot(x, z) > 17 &&
    z > shore(x) + 1.4 &&
    pathDistance(x, z) > gap &&
    Math.hypot(x - headland.x, z - headland.z) > 5.5 &&
    Math.hypot(x - cove.x, z) > 7 &&
    Math.hypot(x - summit.x, z - summit.z) > 6.5 &&
    Math.hypot(x - forestCabin.x, z - forestCabin.z) > 7.5
  const view = (x: number, z: number) =>
    (z < headland.z && Math.abs(x - headland.x + 0.28 * (z - headland.z)) < 7) ||
    (z < summit.z && z > 14 && Math.abs(x - 4) < 4 + (summit.z - z) * 0.29)
  for (let i = 0; i < 2300; i++) {
    // The later part of the sequence plants the outer forest.
    const outer = i >= 1500
    const x = (outer ? 290 : 210) * (wild() - 0.5)
    const d = wild() < 0.3 ? 1.5 + 7 * wild() : 3 + (outer ? 150 : 100) * wild()
    const z = shore(x) + d
    const roll = wild(),
      a = tau * wild(),
      size = wild()
    const range = Math.hypot(x, z)
    if (range > (outer ? radius + 6 : 118) || (outer && range < 116) || !open(x, z, 2.2)) continue
    const clump = Math.sin(x * 0.19 + 2.1) * Math.cos(z * 0.17 + x * 0.05)
    const edge = d < 9 || pathDistance(x, z) < 6
    if (roll > (edge ? 0.2 : 0.09) + 0.2 * Math.max(0, clump)) continue
    const low = view(x, z)
    // Only stunted birches grow at the edge of the wet peat.
    const bog = mireEdge(x, z)
    if (bog < 0.82 || rampHeight(x, z) > 0 || (runout(x, z) && !kept(x, z)) || routeDistance(x, z) < 2.7) continue
    const h = low || bog < 1.05 ? 0.7 + 0.9 * size : 2.6 + 5.6 * size ** 1.3
    if (crowded(x, z, h)) continue
    root({ x, z, h })
    const plant = h < 2.9 ? wood.sapling : wood.birch
    const grown = plant(x, snow(x, z) - 0.05, z, h < 2.9 ? h * 0.7 : h, a, 0.88 + 0.24 * roll)
    shade(x, z, 0.24 + 0.05 * h, 0.4)
    if (h >= 2.9) planted(grown, 0.018, 'birch', 0.02 * h + 0.06)
    else if (h > 2) grounds.scatter(x, z, 0.02 * h + 0.06)
  }
  for (let i = 0; i < 24; i++) {
    const x = 4 + 74 * (wild() - 0.5),
      z = 18 + 40 * wild(),
      r = 0.34 + 0.75 * wild() ** 2
    if (!open(x, z, 2.4) || piste(x, z) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)) continue
    const y = snow(x, z)
    boulder(stones.at(x, z), p, x, seated(x, y, z, r), z, r)
    shade(x - 0.3 * r, z - 0.2 * r, 1.4 * r, 0.42)
    grounds.scatter(x, z, 0.9 * r)
  }
  // Rock and wind-clipped birch break through the snow of the headland.
  for (const [dx, dz, r, h] of [
    [6.4, 1.2, 0.95, 0],
    [7.6, -1.6, 0.6, 1.5],
    [5.7, -4.1, 0.42, 0],
    [8.9, 2.7, 0, 3.6],
    [-6.8, -1.1, 0.8, 1.2],
    [9.6, -0.2, 0.5, 1.1],
    [4.6, -5.6, 0, 0.9],
  ]) {
    const x = headland.x + dx,
      z = headland.z + dz
    if (z < shore(x) + 0.8) continue
    const y = snow(x, z)
    if (r) {
      boulder(stones.at(x, z), p, x, seated(x, y, z, r), z, r, 0.8)
      shade(x - 0.2 * r, z - 0.2 * r, 1.4 * r, 0.5)
      grounds.scatter(x, z, 0.9 * r)
    }
    if (h) (h > 2 ? wood.birch : wood.sapling)(x + 0.5 * r, y - 0.05, z - 0.7 * r, h, dx * 2, 1)
  }
  stones.finish(scene)
  // Frozen willow shoots and low grass form irregular bands along the
  // waterline and the two shoulders of the trail. The tips follow the wind.
  const shoots = []
  const grass = sequence(1206)
  for (let j = 0; j < 34; j++) {
    const a = grass() * tau,
      lean = 0.13 + 0.29 * grass(),
      h = 0.3 + grass() * 0.67,
      root = 0.05 * grass() + 0.11 * (j / 34)
    const stalk = new PlaneGeometry(1, 1, 1, 3)
    const pos = stalk.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const f = pos.getY(k) + 0.5
      const r = root + lean * f * f
      const w = 0.011 * pos.getX(k) * (1 - 0.86 * f)
      pos.setXYZ(k, r * Math.cos(a) - w * Math.sin(a), h * f, r * Math.sin(a) + w * Math.cos(a))
    }
    shoots.push(stalk)
  }
  const stems = p.light.clone()
  // Bleached by frost. The timber scan underneath is far too warm.
  stems.color = new Color(0.5, 0.72, 1.12)
  stems.side = DoubleSide
  stems.outdoor = true
  stems.lightingModel = fibreLight
  stems.customize = sway('reed', clock, p.light.map!)
  const sedge = mergeGeometries(shoots)
  const tussocks = new Map<string, Matrix4[]>()
  let n = 0
  for (let k = 0; k < 7600 && n < 1750; k++) {
    const x = (grass() - 0.5) * 177
    const d = k < 1200 ? grass() ** 2 * 3.77 : grass() * 82
    const z = shore(x) + d
    const distance = footpathDistance(x, z)
    if (
      Math.hypot(x, z) < 16 ||
      distance < 1.16 ||
      // Sedge stands in patches and leaves long stretches of shore bare.
      (d < 4 && Math.sin(x * 0.37 + 1.3) + 0.7 * Math.sin(x * 0.91) < 0.15) ||
      (d > 3 && distance > 3 && Math.sin(x * 0.23 + 2) * Math.cos(z * 0.19) + 0.9 * grass() < 0.62) ||
      (Math.abs(x - 49) < 1.58 && z < 4) ||
      routeDistance(x, z) < 1.16
    )
      continue
    const h = (d < 1.65 ? 0.48 : 0.22) + 0.48 * grass() ** 2
    const id = cell(x, z)
    if (!tussocks.has(id)) tussocks.set(id, [])
    tussocks.get(id)!.push(
      new Matrix4()
        .makeRotationY(tau * grass())
        .scale(scale.set(h, h, h))
        .setPosition(x, snow(x, z) - 0.067, z),
    )
    n++
    shade(x, z, h * 0.94, 0.56)
  }
  // The open mire: low strings of sedge between bare hollows, and a few
  // birches that never grow up in the wet peat.
  const bog = sequence(6607)
  const around = () => [mire.x + (bog() - 0.5) * 2.1 * mire.long, mire.z + (bog() - 0.5) * 2.1 * mire.long] as const
  const clearOf = (x: number, z: number, gap: number) =>
    mireEdge(x, z) < 1 && trailDistance(x, z) > Math.min(gap, 2.2) && routeDistance(x, z) > gap && rampHeight(x, z) <= 0 && z > shore(x) + 3
  for (let k = 0, m = 0; k < 9000 && m < 640; k++) {
    const [x, z] = around()
    const string = Math.sin(0.31 * x + 0.47 * z + 1.7 * Math.sin(0.09 * x - 0.05 * z))
    if (string + 0.5 * bog() < 0.86 || !clearOf(x, z, 1.5)) continue
    const h = 0.24 + 0.34 * bog() ** 1.6
    const id = cell(x, z)
    if (!tussocks.has(id)) tussocks.set(id, [])
    tussocks.get(id)!.push(
      new Matrix4()
        .makeRotationY(tau * bog())
        .scale(scale.set(1.25 * h, h, 1.25 * h))
        .setPosition(x, snow(x, z) - 0.06, z),
    )
    m++
    shade(x, z, h * 0.9, 0.5)
  }
  for (let k = 0, m = 0; k < 900 && m < 34; k++) {
    const [x, z] = around()
    const h = 0.6 + 1.1 * bog() ** 1.7,
      a = tau * bog()
    if (!clearOf(x, z, 4.2) || runout(x, z, 5) || Math.sin(0.17 * x + 1) + Math.cos(0.21 * z) + bog() < 0.7 || crowded(x, z, h)) continue
    root({ x, z, h })
    wood.sapling(x, snow(x, z) - 0.05, z, h, a, 0.9 + 0.2 * bog())
    shade(x, z, 0.22 + 0.12 * h, 0.42)
    m++
  }
  for (const list of tussocks.values()) {
    const reeds = new InstancedMesh(sedge, stems, list.length)
    list.forEach((m, i) => reeds.setMatrixAt(i, m))
    reeds.computeBoundingSphere()
    reeds.layers.set(1)
    until(reeds, 34)
    scene.add(reeds)
  }
  spoor(scene)
  sledTrail(scene)
  const lanterns = outposts(scene, p, grounds, shade)
  let lastX = Infinity,
    lastZ = Infinity
  function refresh(x: number, z: number) {
    for (const mesh of close) mesh.count = 0
    for (const t of trees) {
      // The shader folds a crown up at 26 m, and the walker moves on by two.
      if ((t.x - x) ** 2 + (t.z - z) ** 2 > 28.1 ** 2 || t.lying === null) continue
      const mesh = close[Math.floor((Math.atan2(t.z - z, t.x - x) / tau + 1) * 8) % 8]
      if (mesh.count >= 120) continue
      mesh.setMatrixAt(mesh.count, transform(t))
      mesh.setColorAt(mesh.count++, tint(t))
    }
    for (const mesh of close) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    lastX = x
    lastZ = z
    moved = false
  }
  refresh(-7, 8)
  return (x: number, z: number, t: number, wind: number) => {
    clock.value.set(t, wind)
    lanterns(t, x, z)
    if (moved || (x - lastX) ** 2 + (z - lastZ) ** 2 > 4) refresh(x, z)
  }
}
