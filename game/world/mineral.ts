import { Float32BufferAttribute, IcosahedronGeometry, Vector3, type SurfaceMaterial } from '../engine/index.ts'
import { sequence, type Batch, type Mat, type Palette } from './kit.ts'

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
      vec3 crumbs=texture(powder,worldSurface.xz*.43+worldSurface.y*.21).rgb;
      float soft=texture(powder,worldSurface.xz*.12+worldSurface.y*.1).g;
      // Project the granite along its three axes, so no flank is stretched.
      vec3 side=pow(abs(normalize(worldNormal)),vec3(4.));
      side/=side.x+side.y+side.z;
      vec3 at=worldSurface*.9;
      texel.rgb=texture(map,at.zy).rgb*side.x+texture(map,at.xz).rgb*side.y+texture(map,at.xy).rgb*side.z;
      float rubble=texture(map,worldSurface.xz*.31+worldSurface.y*.2).g-.5;
      float cover=smoothstep(.4,.6,vColor.r+.42*rubble+.3*(texel.g-.5));
      // Lichen, rime in the pits, and a paler, frosted upper edge.
      vec3 stone=texel.rgb*vec3(1.42,1.45,1.5)*(.72+.75*(rubble+.5))+vec3(.05,.058,.07)*vColor.r;
      diffuseColor.rgb=mix(stone,vec3(.79,.87,.965)*(.61+.34*crumbs.g+.22*soft),cover);`,
      )
      .replace('/*finish*/', '/*finish*/\n grain=mix(grain,.97,cover);\n float lumps=cover*(.007*crumbs.g+.03*soft);\n surfaceNormal=raisedNormal(normalize(mix(surfaceNormal,normalize(worldNormal),.8*cover)),vec2(dFdx(lumps),dFdy(lumps)),.43);')
  }
  settled.set(rock, mat)
  return mat
}

// A stone sunk into the snowpack. Its cap swells with the slope below it and
// a drift on the lee side runs out into the ground.
export function boulder(
  b: Batch,
  palette: Palette,
  x: number,
  y: number,
  z: number,
  r: number,
  tall = 0.6 + 0.3 * rand(),
) {
  const g = new IcosahedronGeometry(1, r > 0.3 ? 7 : 4)
  const { position, uv, normal } = g.attributes
  const seed = rand() * 40,
    lee = 0.7 + 0.5 * rand(),
    broad = 0.74 + 0.24 * rand(),
    bare = 0.1 + 0.42 * rand()
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const down = p.x * Math.cos(lee) + p.z * Math.sin(lee)
    const chip =
      1 +
      0.13 * Math.sin(p.x * 2.3 + p.z * 1.4 + seed * 1.3) +
      0.12 * Math.sin(p.x * 4.1 + p.y * 1.7 + seed) * Math.cos(p.z * 3.8 - 2.9 * p.y) +
      0.05 * Math.sin(9 * p.x + 5 * p.z + 7 * p.y + seed)
    const load = Math.max(0, Math.min(1, (p.y + 0.36 * down - bare + 0.34) / 0.6))
    const depth = load * load * (3 - 2 * load)
    // The apron widens towards the ground, mostly out of the wind.
    const foot = Math.max(0, 1 - Math.abs(p.y + 0.08) / 0.42) * Math.max(0, 0.35 + 0.65 * down)
    const swell = 1 + (0.09 + 0.05 * Math.sin(3 * p.x + seed) + 0.055 * Math.sin(4.7 * p.x + 2 * seed) * Math.cos(3.9 * p.z + p.y)) * depth + 0.4 * foot
    const f = chip + (1 - chip) * 0.4 * depth
    position.setXYZ(i, p.x * f * swell * r, (p.y * f * tall + 0.17 * depth * Math.max(0.15, p.y)) * r, p.z * f * swell * r * broad)
    uv.setXY(i, (p.x + p.z * 0.4) * r * 0.8 + seed, (p.y - p.z * 0.75) * r * 0.7 + seed)
    normal.setXYZ(i, Math.max(depth, 1.3 * foot), 0, 0)
  }
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) colors[i * 3] = normal.getX(i)
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  // The icosahedron has separate corners. Average them into one smooth hull.
  g.computeVertexNormals()
  const corners = new Map<string, number[]>()
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round((n / r) * 900)).join()
    const list = corners.get(key)
    if (list) list.push(i)
    else corners.set(key, [i])
  }
  const n = new Vector3()
  for (const list of corners.values()) {
    p.set(0, 0, 0)
    for (const i of list) p.add(n.fromBufferAttribute(normal, i))
    p.normalize()
    for (const i of list) {
      const facet = 0.4 * (1 - colors[i * 3])
      n.fromBufferAttribute(normal, i).lerp(p, 1 - facet).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  b.add(g, snowed(palette), x, y, z, 0, rand() * 1.2 - 0.6)
}
