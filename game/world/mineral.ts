import {
  BufferAttribute,
  Geometry,
  IcosahedronGeometry,
  type Scene,
  Vector3,
  type SurfaceMaterial,
  Mesh,
  coarse,
  standIn,
} from '../engine/index.ts'
import { Batch, sequence, type Mat, type Palette } from './kit.ts'

const rand = sequence(24809)
// Make fractured, rounded surfaces with a common displacement on both sides of every UV seam.
export function mineral(
  b: Batch,
  mat: Mat,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  snow = false,
  detail = 1,
) {
  const geom = new IcosahedronGeometry(1, detail)
  const pos = geom.attributes.position,
    uv = geom.attributes.uv
  const bias = rand() * 40,
    twist = rand() * 0.23 - 0.115
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      c = pos.getZ(i),
      v = pos.getY(i)
    const r =
      1 +
      (0.105 * Math.sin(a * 4.7 + v * 1.1 + bias) * Math.cos(c * 4.4 - 3.4 * v) +
        0.045 * Math.sin(11 * a + 4 * c + v * 8 + bias)) *
        (snow ? 0.36 : 1)
    const f = snow ? 1 : 1.098
    pos.setXYZ(i, w * (a * r * f + v * twist), h * (v * r + twist * c), d * c * r)
    // Snow is mapped from above. A side projection leaves rings on the cap.
    if (snow) uv.setXY(i, 0.42 * a * w + 0.4 * bias, 0.42 * c * d + 0.2 * bias)
    else uv.setXY(i, (a + c * 0.4) * w + 0.4 * bias, (v - c * 0.75) * h + 0.2 * bias)
    const normal = geom.attributes.normal
    normal.setXYZ(i, a / w, (v - twist * a) / h, c / d)
  }
  if (!snow) {
    const smooth = geom.attributes.normal.clone()
    geom.computeVertexNormals()
    const normal = geom.attributes.normal
    for (let i = 0; i < normal.count; i++) {
      const n = new Vector3()
        .fromBufferAttribute(smooth, i)
        .normalize()
        .lerp(new Vector3().fromBufferAttribute(normal, i), 0.52)
        .normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  b.add(geom, mat, x, y, z, 0, rand() * 1.2 - 0.6)
}

const settled = new WeakMap<SurfaceMaterial, SurfaceMaterial>()
// Granite and the snow on it are one surface. The red vertex channel holds
// the snow cover. The grain of the stone frays its edge.
function snowed({ fieldstone: rock, snow }: Palette) {
  let mat = settled.get(rock)
  if (mat) return mat
  mat = rock.clone()
  mat.vertexColors = true
  mat.outdoor = true
  mat.customize = (s) => {
    s.uniforms.powder = { value: snow.map }
    s.fragmentShader = `uniform sampler2D powder;
${s.fragmentShader}`
      .replace(
        '/*pigment*/',
        `/*pigment*/
      vec3 crumbs=vec3(0.);
      float soft=0.;
      // Project the granite along its three axes, so no flank is stretched.
      vec3 side=pow(abs(normalize(worldNormal)),vec3(4.));
      side/=side.x+side.y+side.z;
      crumbs=texture(powder,worldSurface.zy*.43).rgb*side.x+texture(powder,worldSurface.xz*.43).rgb*side.y+texture(powder,worldSurface.xy*.43).rgb*side.z;
      soft=texture(powder,worldSurface.zy*.12).g*side.x+texture(powder,worldSurface.xz*.12).g*side.y+texture(powder,worldSurface.xy*.12).g*side.z;
      vec3 at=worldSurface*.9;
      texel.rgb=texture(map,at.zy).rgb*side.x+texture(map,at.xz).rgb*side.y+texture(map,at.xy).rgb*side.z;
      float rubble=texture(map,worldSurface.xz*.31+worldSurface.y*.2).g-.5;
      // Powder clings to what faces the sky. A steep flank stays bare.
      float ledge=vColor.r-.55*(1.-smoothstep(.05,.42,normalize(worldNormal).y));
      float cover=smoothstep(.34,.6,ledge+.5*rubble+.42*(texel.g-.5)+.3*(crumbs.r-.62));
      // Lichen, rime in the pits, and a paler, frosted upper edge.
      vec3 stone=texel.rgb*vec3(1.42,1.45,1.5)*(.72+.75*(rubble+.5))+vec3(.05,.058,.07)*vColor.r;
      diffuseColor.rgb=mix(stone,vec3(.5,.585,.72)*(.5+.34*crumbs.g+.24*soft),cover);`,
      )
      .replace('/*finish*/', '/*finish*/\n vec3 facet=cross(dFdx(worldSurface),dFdy(worldSurface));\n facet*=sign(dot(facet,worldNormal))*inversesqrt(max(1.e-20,dot(facet,facet)));\n surfaceNormal=normalize(surfaceNormal+.4*max(0.,1.-vColor.r)*(facet-normalize(worldNormal)));\n grain=mix(grain,.97,cover);\n float lumps=cover*(.012*crumbs.g+.06*soft);\n surfaceNormal=raisedNormal(normalize(mix(surfaceNormal,normalize(worldNormal),.9*cover)),vec2(dFdx(lumps),dFdy(lumps)),.43);')
  }
  settled.set(rock, mat)
  return mat
}

// A unit sphere whose triangles share their points.
type Ball = { points: Float32Array; index: Uint16Array }
const balls = new Map<number, Ball>()
function ball(detail: number) {
  let found = balls.get(detail)
  if (found) return found
  const corners = new IcosahedronGeometry(1, detail).attributes.position.array
  const shared = new Map<string, number>(),
    points: number[] = [],
    index = new Uint16Array(corners.length / 3)
  for (let i = 0; i < index.length; i++) {
    const at = corners.subarray(i * 3, i * 3 + 3)
    const key = [...at].map((n) => Math.round(n * 4000)).join()
    let k = shared.get(key)
    if (k === undefined) {
      shared.set(key, (k = points.length / 3))
      points.push(...at)
    }
    index[i] = k
  }
  found = { points: new Float32Array(points), index }
  balls.set(detail, found)
  return found
}
// Stones lie all over the forest. Grouped by place, those behind the viewer
// need not be drawn.
export class Scree {
  private fields = new Map<string, Batch>()
  private size: number
  constructor(size: number) {
    this.size = size
  }
  at(x: number, z: number) {
    const key = Math.floor(x / this.size) + ',' + Math.floor(z / this.size)
    let field = this.fields.get(key)
    if (!field) this.fields.set(key, (field = new Batch()))
    return field
  }
  finish(scene: Scene) {
    for (const field of this.fields.values())
      for (const mesh of field.finish(scene, false).children as Mesh[])
        scene.add(standIn(mesh, coarse(mesh.geometry, 0.3), 30))
  }
}
// A stone sunk into the snowpack. Its cap swells with the slope below it and
// a drift on the lee side runs out into the ground. Hundreds of them stand in
// the forest, so every point is shaped and stored once.
export function boulder(
  b: Batch,
  palette: Palette,
  x: number,
  y: number,
  z: number,
  r: number,
  tall = 0.6 + 0.3 * rand(),
) {
  const { points, index } = ball(r > 0.3 ? 7 : 4)
  const count = points.length / 3
  const position = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    uv = new Float32Array(count * 2)
  const seed = rand() * 40,
    lee = 0.7 + 0.5 * rand(),
    broad = 0.74 + 0.24 * rand(),
    // Little stones hardly show. Their snow and the ground are one cover.
    small = Math.max(0, 1 - r / 0.42),
    bare = 0.2 + 0.34 * rand() - 0.95 * small
  const leeX = Math.cos(lee),
    leeZ = Math.sin(lee)
  for (let k = 0; k < count; k++) {
    const i = k * 3,
      px = points[i],
      py = points[i + 1],
      pz = points[i + 2]
    const down = px * leeX + pz * leeZ
    const chip =
      1 +
      0.13 * Math.sin(px * 2.3 + pz * 1.4 + seed * 1.3) +
      0.12 * Math.sin(px * 4.1 + py * 1.7 + seed) * Math.cos(pz * 3.8 - 2.9 * py) +
      0.05 * Math.sin(9 * px + 5 * pz + 7 * py + seed)
    const load = Math.max(0, Math.min(1, (py + 0.3 * down - bare + 0.2) / 0.4))
    const depth = load * load * (3 - 2 * load)
    // The apron widens towards the ground, mostly out of the wind.
    const foot = Math.max(0, 1 - Math.abs(py + 0.08) / 0.42) * Math.max(small, 0.35 + 0.65 * down)
    const swell =
      1 +
      (0.09 +
        0.05 * Math.sin(3 * px + seed) +
        0.055 * Math.sin(4.7 * px + 2 * seed) * Math.cos(3.9 * pz + py)) *
        depth +
      (0.4 + 0.5 * small) * foot +
      // Wind and thaw leave an uneven lip, never a clean cut.
      0.05 * depth * Math.sin(7.3 * px + 5.1 * pz + seed) * Math.sin(6.1 * pz - 4.2 * px + seed * 2)
    const f = chip + (1 - chip) * 0.4 * depth
    position[i] = px * f * swell * r
    position[i + 1] = (py * f * tall + (0.3 - 0.1 * small) * depth * Math.max(0.3, py)) * r
    position[i + 2] = pz * f * swell * r * broad
    uv[k * 2] = (px + pz * 0.4) * r * 0.8 + seed
    uv[k * 2 + 1] = (py - pz * 0.75) * r * 0.7 + seed
    colors[i] = Math.max(depth + 0.12 * Math.sin(5.3 * px + 8.1 * pz + 3 * py + seed), (1.3 + small) * foot)
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('color', new BufferAttribute(colors, 3))
  // One smooth hull. The shader restores the facets where the rock is bare.
  g.setIndex(index)
  g.computeVertexNormals()
  b.add(g, snowed(palette), x, y - 0.3 * small * r, z, 0, rand() * 1.2 - 0.6)
}
