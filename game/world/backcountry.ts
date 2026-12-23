import {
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
} from '../engine/index.ts'
import { fibreLight } from './fibreLight.ts'
import { shore, snow, type Grounds } from '../grounds.ts'
import {
  island,
  isleRadius,
  headland,
  summit,
  cove,
  pathDistance,
  signal,
  forestCabin,
  radius,
} from '../region.ts'
import { Batch, sequence, tau, type Maps, type Palette } from './kit.ts'
import { boulder } from './mineral.ts'
import { sway } from './sway.ts'
import { woodlandWind } from './wind.ts'
import { daylit } from './woodlight.ts'
import type { Woods } from './woods.ts'
import { outposts } from './outposts.ts'

type Tree = { x: number; z: number; h: number; y: number; w: number; a: number; tint: number }
const randTree = () => {
  const rng = sequence(65123)
  const list: Tree[] = []
  function place(x: number, z: number, rock = false) {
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
      if (r < 16.7 || r > 133 || z < shore(x) + 1.8 || pathDistance(x, z) < 2.27) return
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
  return list
}

// One instanced crown contains offset, drooping whorls. Each tree has
// its own aspect, tint, lean and wind phase. The same roots are used by
// the distant silhouette and by the geometry close to the walker.
function crown() {
  const rand = sequence(771)
  const sprays = []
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
      sprays.push(geo)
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
    sprays.push(geo)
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
) {
  // Pines hold the dry crests and the thin soil of the island, spruces the
  // hollows. Take them out of the spruce stand after it has been laid out.
  const trees = randTree().filter((t) => {
    const ridge = Math.sin(t.x * 0.083 + 1.9) * Math.cos(t.z * 0.071 - 0.6)
    const pick = Math.abs(Math.sin(t.x * 91.7 + t.z * 47.3))
    if (pick > (t.z < -40 ? 0.42 : 0.13 + 0.42 * Math.max(0, ridge))) return true
    wood.pine(t.x, t.y + 0.1, t.z, t.h * (1 + 0.24 * pick), t.a, 0.8 + 0.4 * t.tint)
    if (Math.hypot(t.x, t.z) < radius + 2) grounds.scatter(t.x, t.z, 0.034 * t.h)
    shade(t.x, t.z, 0.9 + t.w * 0.3, 0.52)
    return false
  })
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
      s.vertexShader =
        'uniform vec2 weatherClock;\n' +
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
        `,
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
      s.fragmentShader = s.fragmentShader.replace(
        '/*pigment*/',
        `/*pigment*/
        vec3 face=normalize(cross(dFdx(worldSurface),dFdy(worldSurface)));
        diffuseColor.a*=smoothstep(${detail ? '.08,.32' : '.3,.62'},abs(dot(face,normalize(vViewPosition))));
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
  const trunks = new InstancedMesh(new CylinderGeometry(0.013, 0.131, 1, 7), pole, trees.length)
  const card = new PlaneGeometry(1, 1, 2, 2)
  const v = card.attributes.position
  for (let i = 0; i < v.count; i++)
    v.setXYZ(i, v.getX(i), v.getY(i) + 0.5, 0.12 * Math.cos(v.getX(i) * Math.PI) * (0.5 - v.getY(i)))
  const far = new InstancedMesh(card, distant, 2 * trees.length)
  const close = new InstancedMesh(crown(), near, 400)
  const mat = new Matrix4(),
    scale = new Vector3()
  const transform = (t: Tree, turn = 0) =>
    mat
      .makeRotationY(t.a + turn)
      .scale(scale.set(t.w, t.h, t.w))
      .setPosition(t.x, t.y, t.z)
  const tint = (t: Tree, far = false) =>
    far
      ? new Color(0.285 * t.tint, 0.392 * t.tint, 0.495 * t.tint)
      : new Color(0.262 * t.tint, 0.392 * t.tint, 0.56 * t.tint)
  const stones = new Batch()
  // On a slope a stone sits as deep as its lowest edge needs. The drift
  // buries the uphill side.
  const seated = (x: number, y: number, z: number, r: number) => {
    const low = Math.min(snow(x + r, z), snow(x - r, z), snow(x, z + r), snow(x, z - r))
    return y - 0.06 * r - Math.min(0.9 * r, 0.95 * Math.max(0, y - low))
  }
  trees.forEach((tree, index) => {
    const { x, y, z, h, w } = tree
    if (Math.hypot(x, z) < radius + 2) grounds.scatter(x, z, 0.038 * h)
    shade(x, z, 0.51 + w * 0.56, 0.72)
    shade(x, z, 0.47, 0.68)
    const thickness = 0.133 * h
    trunks.setMatrixAt(
      index,
      mat
        .makeRotationY(tree.a)
        .scale(scale.set(thickness, h * 0.91, thickness))
        .setPosition(x, y + h * 0.455, z),
    )
    for (let j = 0; j < 2; j++) {
      far.setMatrixAt(index * 2 + j, transform(tree, j * Math.PI * 0.5))
      far.setColorAt(index * 2 + j, tint(tree, true))
    }
    if (rng() < 0.31 && Math.hypot(x, z) < radius + 1) {
      const r = 0.28 + 0.83 * rng(),
        u = x + 0.39 * w,
        v = z + 0.43
      if (pathDistance(u, v) < 1.83 || z < -40) return
      const base = snow(u, v)
      boulder(stones, p, u, seated(u, base, v, r), v, r)
      shade(u, v, 1.4 * r, 0.76)
      if (r > 0.5) grounds.scatter(u, v, 1.35 * r)
    }
  })
  trunks.receiveShadow = true
  close.layers.set(1)
  close.frustumCulled = far.frustumCulled = trunks.frustumCulled = false
  for (const mesh of [trunks, far, close]) scene.add(mesh)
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
  for (let i = 0; i < 1500; i++) {
    const x = 210 * (wild() - 0.5)
    const d = wild() < 0.3 ? 1.5 + 7 * wild() : 3 + 100 * wild()
    const z = shore(x) + d
    const roll = wild(),
      a = tau * wild(),
      size = wild()
    if (Math.hypot(x, z) > 118 || !open(x, z, 2.2)) continue
    const clump = Math.sin(x * 0.19 + 2.1) * Math.cos(z * 0.17 + x * 0.05)
    const edge = d < 9 || pathDistance(x, z) < 6
    if (roll > (edge ? 0.2 : 0.09) + 0.2 * Math.max(0, clump)) continue
    const low = view(x, z)
    const h = low ? 0.7 + 0.9 * size : 2.6 + 5.6 * size ** 1.3
    const plant = h < 2.9 ? wood.sapling : wood.birch
    plant(x, snow(x, z) - 0.05, z, h < 2.9 ? h * 0.7 : h, a, 0.88 + 0.24 * roll)
    shade(x, z, 0.24 + 0.05 * h, 0.4)
    if (h > 2) grounds.scatter(x, z, 0.02 * h + 0.06)
  }
  for (let i = 0; i < 24; i++) {
    const x = 4 + 74 * (wild() - 0.5),
      z = 18 + 40 * wild(),
      r = 0.34 + 0.75 * wild() ** 2
    if (!open(x, z, 2.4) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)) continue
    const y = snow(x, z)
    boulder(stones, p, x, seated(x, y, z, r), z, r)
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
      boulder(stones, p, x, seated(x, y, z, r), z, r, 0.8)
      shade(x - 0.2 * r, z - 0.2 * r, 1.4 * r, 0.5)
      grounds.scatter(x, z, 0.9 * r)
    }
    if (h) (h > 2 ? wood.birch : wood.sapling)(x + 0.5 * r, y - 0.05, z - 0.7 * r, h, dx * 2, 1)
  }
  stones.finish(scene, false)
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
  const reeds = new InstancedMesh(mergeGeometries(shoots), stems, 1350)
  let n = 0
  for (let k = 0; k < 5100 && n < 1350; k++) {
    const x = (grass() - 0.5) * 177
    const d = k < 1200 ? grass() ** 2 * 3.77 : grass() * 82
    const z = shore(x) + d
    const distance = pathDistance(x, z)
    if (
      Math.hypot(x, z) < 16 ||
      distance < 1.16 ||
      // Sedge stands in patches and leaves long stretches of shore bare.
      (d < 4 && Math.sin(x * 0.37 + 1.3) + 0.7 * Math.sin(x * 0.91) < 0.15) ||
      (d > 3 && distance > 3 && grass() > 0.24) ||
      (Math.abs(x - 49) < 1.58 && z < 4)
    )
      continue
    const h = (d < 1.65 ? 0.48 : 0.22) + 0.48 * grass() ** 2
    reeds.setMatrixAt(
      n++,
      mat
        .makeRotationY(tau * grass())
        .scale(scale.set(h, h, h))
        .setPosition(x, snow(x, z) - 0.067, z),
    )
    shade(x, z, h * 0.94, 0.56)
  }
  reeds.count = n
  reeds.layers.set(1)
  scene.add(reeds)
  const lanterns = outposts(scene, p, grounds, shade)
  let lastX = Infinity,
    lastZ = Infinity
  function refresh(x: number, z: number) {
    let n = 0
    for (const t of trees) {
      if ((t.x - x) ** 2 + (t.z - z) ** 2 > 29 * 29) continue
      if (n >= 400) break
      close.setMatrixAt(n, transform(t))
      close.setColorAt(n++, tint(t))
    }
    close.count = n
    close.instanceMatrix.needsUpdate = true
    if (close.instanceColor) close.instanceColor.needsUpdate = true
    lastX = x
    lastZ = z
  }
  refresh(-7, 8)
  return (x: number, z: number, t: number, wind: number) => {
    clock.value.set(t, wind)
    lanterns(t, x, z)
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 > 4) refresh(x, z)
  }
}
