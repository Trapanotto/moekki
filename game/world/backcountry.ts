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
import { mineral } from './mineral.ts'
import { woodlandWind } from './wind.ts'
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
    const n = 6 - Math.floor(f * 3)
    for (let j = 0; j < n; j++) {
      const a = 2.39 * l + (j * tau) / n + rand() * 0.37
      const reach = 0.56 * (1 - 0.87 * f ** 1.31) * (0.66 + rand() * 0.42)
      const y = 0.109 + 0.887 * f + 0.046 * (rand() - 0.5)
      const geo = new PlaneGeometry(1, 1, 3, 2)
      const pos = geo.attributes.position
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getX(k) + 0.5,
          v = pos.getY(k),
          d = u * reach
        const across = reach * v * (0.75 - u * 0.39)
        const high =
          y +
          d * (0.048 + 0.17 * f - 0.13 * Math.sin(u * Math.PI)) +
          reach * (v * 0.205 - 0.16 * Math.abs(v)) -
          0.031 * u * (1 - f)
        pos.setXYZ(
          k,
          Math.cos(a) * d + Math.sin(a) * across + 0.036 * f * f,
          high,
          Math.sin(a) * d - Math.cos(a) * across,
        )
      }
      sprays.push(geo)
    }
  }
  return mergeGeometries(sprays)
}
export function backcountry(
  scene: Scene,
  m: Maps,
  p: Palette,
  grounds: Grounds,
  shade: (x: number, z: number, r: number, k: number) => void,
) {
  const trees = randTree()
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
    }
  }
  const rng = sequence(891)
  const trunks = new InstancedMesh(new CylinderGeometry(0.013, 0.131, 1, 7), p.bark, trees.length)
  const card = new PlaneGeometry(1, 1, 2, 2)
  const v = card.attributes.position
  for (let i = 0; i < v.count; i++)
    v.setXYZ(i, v.getX(i), v.getY(i) + 0.5, 0.12 * Math.cos(v.getX(i) * Math.PI))
  const far = new InstancedMesh(card, distant, 2 * trees.length)
  const close = new InstancedMesh(crown(), near, 400)
  const mat = new Matrix4(),
    scale = new Vector3()
  const transform = (t: Tree, turn = 0) =>
    mat
      .makeRotationY(t.a + turn)
      .scale(scale.set(t.w, t.h, t.w))
      .setPosition(t.x, t.y, t.z)
  const tint = (t: Tree) => new Color(0.255 * t.tint, 0.401 * t.tint, 0.59 * t.tint)
  const stones = new Batch()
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
        .scale(scale.set(thickness, h * 0.81, thickness))
        .setPosition(x, y + h * 0.405, z),
    )
    for (let j = 0; j < 2; j++) {
      far.setMatrixAt(index * 2 + j, transform(tree, j * Math.PI * 0.5))
      far.setColorAt(index * 2 + j, tint(tree))
    }
    if (rng() < 0.31 && Math.hypot(x, z) < radius + 1) {
      const r = 0.28 + 0.83 * rng(),
        u = x + 0.39 * w,
        v = z + 0.43
      if (pathDistance(u, v) < 1.83 || z < -40) return
      const base = snow(u, v)
      mineral(stones, p.rock, u, base, v, r, 0.77 * r, 0.89 * r, false, 1)
      mineral(stones, p.snow, u, base + 0.29 * r, v, 0.99 * r, 0.64 * r, 0.89 * r, true, 1)
      shade(u, v, 1.4 * r, 0.76)
      if (r > 0.5) grounds.scatter(u, v, 1.35 * r)
    }
  })
  trunks.receiveShadow = true
  close.layers.set(1)
  close.frustumCulled = far.frustumCulled = trunks.frustumCulled = false
  for (const mesh of [trunks, far, close]) scene.add(mesh)
  stones.finish(scene, false)
  // Frozen willow shoots and low grass form irregular bands along the
  // waterline and the two shoulders of the trail. The tips follow the wind.
  const shoots = []
  const grass = sequence(1206)
  for (let j = 0; j < 11; j++) {
    const a = grass() * tau,
      lean = 0.13 + 0.29 * grass(),
      h = 0.3 + grass() * 0.67
    const stalk = new PlaneGeometry(1, 1, 1, 3)
    const pos = stalk.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const f = pos.getY(k) + 0.5
      const r = 0.14 * grass() + 0.39 * (j / 11) + lean * f * f
      const w = 0.032 * pos.getX(k) * (1 - 0.86 * f)
      pos.setXYZ(k, r * Math.cos(a) - w * Math.sin(a), h * f, r * Math.sin(a) + w * Math.cos(a))
    }
    shoots.push(stalk)
  }
  const stems = p.rail.clone()
  stems.side = DoubleSide
  stems.outdoor = true
  stems.customize = (s) => {
    s.uniforms.weatherClock = clock
    s.vertexShader =
      'uniform vec2 weatherClock;\n' +
      woodlandWind +
      s.vertexShader.replace(
        '/*deform*/',
        'transformed.xz+=breeze(weatherClock.x,instanceMatrix[3].xyz,.6*position.y).xz*.094*weatherClock.y*position.y*position.y;',
      )
  }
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
