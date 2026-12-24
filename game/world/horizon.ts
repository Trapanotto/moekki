import {
  BufferAttribute,
  Color,
  DoubleSide,
  Geometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  UnlitMaterial,
  Vector2,
  smoothstep,
  type Scene,
  type Texture,
} from '../engine/index.ts'
import { shore, snow } from '../grounds.ts'
import { ease, hills, northCoast, radius, sat, villageInset } from '../region.ts'
import { sequence, tau, type Maps, type Palette } from './kit.ts'
import { daylit } from './woodlight.ts'
import { woodlandWind } from './wind.ts'

const inner = 86,
  outer = 345

// The lake closes in a shallow bay on either side. Positive values are
// metres inland from the far shore.
export function farShore(x: number, z: number) {
  const north = northCoast(x) - z
  const side = Math.abs(x) - 153 - 9 * Math.sin(z * 0.045 + (x > 0 ? 1.3 : 0)) - 4 * Math.sin(z * 0.13)
  return Math.max(north, side)
}
const rolling = (x: number, z: number) =>
  0.5 +
  0.21 * Math.sin(x * 0.031 + z * 0.017 + 1.1) +
  0.17 * Math.cos(z * 0.043 - x * 0.019) +
  0.12 * Math.sin(x * 0.067 - z * 0.052 + 0.7)

export function farHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  const inland = farShore(x, z),
    south = z - shore(x)
  // The hills keep their distance from the village.
  const plot = villageInset(x, z)
  const calm = x > 100 ? ease(-plot / 48) : 1
  const rise = ease((r - 128) / 150) * calm
  if (plot > 0) return hills(x, z, south) - Math.min(1.9, 0.12 + plot * 0.22)
  let y = -1.7
  if (inland > -1.2)
    y =
      -0.14 +
      0.62 * sat(inland / 2.6) +
      ease(inland / 34) * (1.1 + 1.9 * rolling(x * 2.3, z * 2.3)) +
      rise * ease(inland / 60) * (1 + 10 * rolling(x, z))
  if (south > 0) {
    // Continue the walkable terrain. Keep the overlap below its surface.
    const inside = Math.max(villageInset(x, z), Math.min(154 - Math.abs(x), shore(x) + 170 - z))
    const cover = inside > 0 ? Math.min(1.9, 0.12 + inside * 0.22) : 0
    y = Math.max(y, hills(x, z, south) - cover + rise * ease(-inside / 26) * (1 + 10 * rolling(x, z)))
  }
  return y
}

// Dense spruce heath alternates with narrow open mires.
export const farForest = (x: number, z: number) =>
  smoothstep(
    0.52 +
      0.3 * Math.sin(x * 0.058 + 1.7 * Math.sin(z * 0.031)) +
      0.27 * Math.cos(z * 0.071 + 1.3 * Math.sin(x * 0.026)),
    0.16,
    0.56,
  )

function land(p: Palette) {
  const turns = 420,
    rings = 70
  const pos = new Float32Array((turns + 1) * (rings + 1) * 3)
  const color = pos.slice(),
    uv = new Float32Array((pos.length / 3) * 2)
  const index = new Uint32Array(turns * rings * 6)
  const rnd = sequence(771)
  let n = 0
  for (let j = 0; j <= rings; j++) {
    const r = inner + (outer - inner) * (j / rings) ** 1.25
    for (let i = 0; i <= turns; i++) {
      const k = j * (turns + 1) + i
      const a = ((i % turns) * tau) / turns
      const x = r * Math.sin(a),
        z = -r * Math.cos(a)
      pos.set([x, farHeight(x, z), z], k * 3)
      uv.set([x * 0.11, z * 0.11], k * 2)
      const edge = Math.max(farShore(x, z), z - shore(x))
      const shade = (1 - 0.66 * farForest(x, z) * ease((edge - 2) / 7)) * (0.93 + 0.09 * rnd())
      color.set([shade * 0.96, shade, shade * 1.02], k * 3)
      if (i === turns || j === rings) continue
      const l = k + turns + 1
      index.set([k, k + 1, l, k + 1, l + 1, l], n)
      n += 6
    }
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.index = new BufferAttribute(index, 1)
  g.computeVertexNormals()
  const mat = p.snow.clone()
  mat.vertexColors = true
  mat.bumpMap = null
  mat.bumpScale = 0
  mat.outdoor = true
  return new Mesh(g, mat)
}

// Upright cards turn towards the lens around the trunk. Beyond a hundred
// metres the shift between two of them hides the rotation completely.
export function treeCards(map: Texture, half: boolean, clock: { value: Vector2 }) {
  const mat = new UnlitMaterial({ map, alphaTest: 0.38, side: DoubleSide, alphaToCoverage: true })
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
        vec2 toward=normalize(cameraPosition.xz-base.xz);
        transformed.xz=position.x*vec2(toward.y,-toward.x);
        vec3 air=breeze(weatherClock.x,base,position.y*.7);
        transformed.xz+=air.xz*.02*weatherClock.y*position.y*position.y;`,
        )
        .replace(
          'st=uv;',
          `st=uv;
        float flip=instanceMatrix[1].x;
        if(flip>0.)st.x=1.-st.x;` +
            (half ? 'st.x=.25*(st.x+floor(3.999*fract(base.x*7.31+base.z*3.17)));' : '') +
            'vColor*=.5+.86*uv.y;',
        )
    // The lowest boughs rise towards their tips. No crown ends in a cut.
    s.fragmentShader = s.fragmentShader.replace(
      '/*pigment*/',
      `/*pigment*/
      float limb=abs(${half ? 'fract(st.x*4.)' : 'st.x'}-.5);
      diffuseColor.a*=smoothstep(-.02,.02,st.y-.62*limb*limb);`,
    )
    daylit(s)
  }
  return mat
}

type Stand = { x: number; y: number; z: number; w: number; h: number; tint: number; pine: boolean }
function stand(scene: Scene, trees: Stand[], mat: UnlitMaterial, cool: Color) {
  const card = new PlaneGeometry(1, 1)
  const v = card.attributes.position
  for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) + 0.5)
  // Cull by compass sector. Each one is a single instanced draw.
  const sectors: Stand[][] = Array.from({ length: 12 }, () => [])
  for (const t of trees) sectors[Math.floor(((Math.atan2(t.x, t.z) + Math.PI) / tau) * 11.999)].push(t)
  const m = new Matrix4()
  for (const list of sectors) {
    if (!list.length) continue
    // Nearer crowns first, so the depth test rejects what they cover.
    list.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
    const mesh = new InstancedMesh(card, mat, list.length)
    list.forEach((t, i) => {
      m.makeScale(t.w, t.h, t.w).setPosition(t.x, t.y, t.z)
      // An otherwise unused shear term carries the mirrored individual.
      m.elements[4] = i % 2 ? 0.00001 : -0.00001
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new Color(cool.r * t.tint, cool.g * t.tint, cool.b * t.tint))
    })
    // The cards turn after the camera, so only the sphere holds them all.
    mesh.computeBoundingSphere().box = undefined
    scene.add(mesh)
  }
}

export function horizon(scene: Scene, m: Maps, p: Palette, pines: Texture) {
  const clock = { value: new Vector2() }
  scene.add(land(p))
  const rnd = sequence(40127)
  const spruces: Stand[] = [],
    firs: Stand[] = []
  // Equal steps in distance per ring give the near treeline most of the
  // individuals. The slopes behind it only have to read as a dense pile.
  for (let i = 0; i < 44000; i++) {
    const r = 100 + 240 * rnd() ** 0.86,
      a = tau * rnd()
    const x = r * Math.sin(a),
      z = -r * Math.cos(a)
    const inland = farShore(x, z),
      south = z - shore(x)
    if (inland < 1.6 && (south < 2 || r < 126)) continue
    const depth = inland > 1.6 ? inland : 30
    const density = farForest(x, z)
    if (rnd() > 0.1 + 0.95 * Math.max(density, 0.8 * (1 - ease((depth - 2) / 14)))) continue
    const pine = rnd() < 0.46 + 0.3 * Math.sin(x * 0.04 + z * 0.03)
    const age = rnd()
    const h = (2.6 + 7.4 * age ** 1.25) * (0.62 + 0.38 * ease(depth / 9)) * (rnd() < 0.05 ? 1.28 : 1) * (0.86 + 0.24 * Math.sin(x * 0.11 + 1.4) * Math.cos(z * 0.09))
    const w = h * (pine ? 0.33 + 0.11 * rnd() : 0.27 + 0.17 * rnd())
    if (villageInset(x, z) > -10) continue
    // The walkable forest has its own trees, with trunks to bump into.
    if (south > 0 && r < radius + 9) continue
    const inside = south > 2 && Math.abs(x) < 153 && z < shore(x) + 169
    const y = (inside ? snow(x, z) : farHeight(x, z)) - 0.2
    ;(pine ? firs : spruces).push({ x, y, z, w, h, tint: 0.62 + 0.62 * rnd() * rnd() + 0.1 * age, pine })
  }
  // Saplings and snowed-in brush close the gaps at the foot of the forest.
  const low = sequence(5147)
  for (let i = 0, n = 0; i < 60000 && n < 3600; i++) {
    const a = tau * low(),
      r = 100 + 130 * low()
    const x = r * Math.sin(a),
      z = -r * Math.cos(a)
    const inland = farShore(x, z)
    if (villageInset(x, z) > -10 || inland < 1.3 || inland > 13 || farForest(x, z) < 0.2 * low()) continue
    const h = 0.9 + 1.7 * low() ** 2
    spruces.push({ x, y: farHeight(x, z) - 0.25, z, h, w: h * (0.7 + 0.6 * low()), tint: 0.5 + 0.4 * low(), pine: false })
    n++
  }
  stand(scene, spruces, treeCards(m.tree, false, clock), new Color(0.262, 0.372, 0.52))
  stand(scene, firs, treeCards(pines, true, clock), new Color(0.27, 0.36, 0.475))
  return (t: number, wind: number) => clock.value.set(t, wind)
}
