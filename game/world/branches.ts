import {
  Geometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  UnlitMaterial,
  PlaneGeometry,
  Scene,
  Vector2,
  Vector3,
  mergeGeometries,
} from '../engine/index.ts'
import { gust } from '../weather.ts'
import { doors, homes } from '../grounds.ts'
import { Batch, sequence, tau, type Maps, type Palette } from './kit.ts'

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

export function boughs(m: Maps, p: Palette, trunks: Batch) {
  const rand = sequence(69342)
  const matrices: Matrix4[] = [],
    colors: Color[] = []
  // Pin the woody rib in havu.webp to a common, curved axis. The lower
  // sprays hang off either side, the snow-bearing part curls upwards.
  if (m.branch) m.branch.anisotropy = 16
  const spray = (detailed: boolean) =>
    mergeGeometries(
      [-1, 1].map((side) => {
        const g = new PlaneGeometry(1, 2, 3, detailed ? 2 : 1)
        const { position: pts, uv } = g.attributes
        for (let j = 0; j < pts.count; j++) {
          const u = pts.getX(j) + 0.5,
            v = pts.getY(j)
          const mid = [0.56, 0.6, 0.52, 0.21][j % 4]
          if (!v) uv.setY(j, mid)
          const ridge = spine(u)
          const reach = v * (v > 0 ? 1 - mid : mid) * 0.54
          pts.setXYZ(
            j,
            u - Math.abs(reach) * u * (0.16 + 0.06 * side),
            ridge.y + reach * (0.63 + side * 0.086 - u * 0.16),
            ridge.z + side * reach * (0.56 + 0.4 * u),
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
  const wind = { value: new Vector2() }
  foliage.customize = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform vec2 wind;\n' +
      shader.vertexShader
        .replace(
          '/*deform*/',
          `

      vec3 base=instanceMatrix[3].xyz;
      float phase=wind.x*2.04+dot(base,vec3(-.74,.81,.31));
      float motion=(.29+.58*wind.y)*position.x*position.x;
      float sway=sin(phase);
      float curl=cos(phase*2.69+instanceMatrix[0].x);
      // Snow compresses the fan by a different amount on each branch.
      float spread=sin(base.y*34.+instanceMatrix[0].z*7.);
      transformed.z+=spread*position.z*.19;
      transformed.y+=spread*position.x*(.036*position.x-.09*position.z);
      transformed.y+=motion*(.037*sway+.014*curl);
      // A steady easterly and a smaller torsion of the hanging tips.
      vec3 axis=instanceMatrix[0].xyz;
      vec3 lateral=instanceMatrix[2].xyz;
      transformed.xz+=vec2(axis.x,lateral.x)*motion*(.029*wind.y+.024*sway)/max(.25,dot(axis,axis));
      transformed.z+=position.y*motion*.13*curl;
    `,
        )
        .replace(
          'st=uv;',
          `st=uv;
        // Light reaches the outer needles while the collar stays in shade.
        vColor*=.53+.65*position.x+.93*position.y;
      `,
        )
    shader.fragmentShader = shader.fragmentShader.replace(
      '/*pigment*/',
      `
      #ifdef ALBEDO
        float snow=smoothstep(.14,.57,texel.b);
        diffuseColor.rgb*=mix(vec3(1.04,1.21,1.22),vec3(1.37,1.32,1.28),snow);
      #endif
    `,
    )
  }
  function plant(x: number, y: number, z: number, h: number, radius: number) {
    const space = clearance(x, z)
    if (space < 0.25) return false
    const width = Math.min(radius, space * 0.88)
    if (width < h * 0.072) return false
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
    let phase = rand() * tau
    const crown = 1.46 + 0.55 * Math.sin(phase)
    for (let layer = 0; layer < levels; layer++) {
      const f = layer / (levels - 1)
      const reach = width * (1.07 - 0.88 * f ** crown) * (0.74 + 0.26 * rand())
      const count = 8 + Math.floor(rand() * 3 - f * 3)
      phase += 2.399
      for (let i = 0; i < count; i++) {
        const a = phase + (i * tau) / count + rand() * 0.36
        const l = reach * (0.63 + 0.39 * rand())
        const origin = y + h * (0.105 + f * 0.879) + ((0.5 - rand()) * h) / levels
        const mat = new Matrix4().makeRotationFromEuler(
          new Euler(rand() * 0.59 - 0.295, a, -0.18 + rand() * 0.43 + f * 0.15 + f ** 8 * 0.73, 'YXZ'),
        )
        mat.scale(new Vector3(l, l * (0.81 + 0.38 * rand()), l))
        mat.setPosition(x + bend((origin - y) / h), origin, z)
        matrices.push(mat)
        const c = (0.68 + 0.55 * f) * (0.63 + 0.55 * rand()) * (1 + 0.26 * Math.cos(a + 0.52))
        colors.push(new Color(0.205 * c, 0.334 * c, 0.511 * c))
      }
    }
    return true
  }
  function finish(scene: Scene) {
    const cells = new Map<string, number[]>()
    matrices.forEach((m, i) => {
      const id = Math.floor(m.elements[12] / 8) + ',' + Math.floor(m.elements[14] / 8)
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id)!.push(i)
    })
    const tips = spruceTips()
    const needles = new UnlitMaterial({ vertexColors: true, side: DoubleSide, map: m.snow })
    needles.customize = foliage.customize
    for (const indices of cells.values()) {
      const close = indices.filter((index) => {
        const m = matrices[index].elements
        return m[13] < 3.47 && Math.hypot(m[12], m[14]) < 13.7 && index % 3 === 1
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
        scene.add(fine)
      }
      mesh.layers.set(1)
      mesh.castShadow = true
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  return { plant, finish, animate: (t: number, speed = gust(t)) => wind.value.set(t, Math.min(1.65, speed)) }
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
      tip.z += sign * (0.292 - 0.259 * x) * (0.84 + 0.41 * rnd())
      tip.y -= 0.045 + 0.102 * rnd()
      const elbow = a.clone().lerp(tip, 0.59)
      elbow.y += 0.031
      leaf(a, elbow, 0.008, 0x796758, 0.41)
      leaf(elbow, tip, 0.005, 0x5b6b4d, 0.75)
      for (let k = 0; k < 13; k++) {
        const pt = k < 6 ? a.clone().lerp(elbow, k / 6) : elbow.clone().lerp(tip, (k - 6) / 7)
        const ang = k * 2.4 + j * 0.71
        const reach = (0.027 + rnd() * 0.029) * (1 - 0.026 * k)
        const end = pt
          .clone()
          .add(new Vector3(0.024, Math.cos(ang) * reach, 0.015 * sign + Math.sin(ang) * reach))
        leaf(pt, end, 0.0038, Math.cos(ang) > 0.83 ? 0xbfcfd4 : k % 3 ? 0x52855d : 0x315f50, ang + 0.93)
      }
    }
  }
  // Two small, lobed ledges of powder. Shaded skirts disappear into
  // the needles. These share a draw and the exact deformation of the twig.
  for (const [start, span, side] of [
    [0.37, 0.174, -1],
    [0.703, 0.124, 1],
  ]) {
    const rows: Vector3[][] = []
    for (let j = 0; j <= 5; j++) {
      const t = j / 5
      const root = spine(start + span * t)
      const r = Math.sqrt(t * (1 - t)) * 2 * (0.84 + 0.27 * rnd())
      const row: Vector3[] = []
      for (let k = -2; k <= 2; k++) {
        const v = k / 2
        const pt = root.clone()
        pt.x += 0.014 * r * v
        pt.z += r * (0.045 * v + side * 0.037)
        pt.y += r * (0.034 - 0.041 * v * v + 0.014 * rnd() - side * v * 0.018)
        row.push(pt)
      }
      rows.push(row)
    }
    for (let j = 0; j < 5; j++) {
      for (const k of [0, 1, 2, 3]) {
        const vertex = (i: number, n: number) => {
          const v = rows[i][n]
          pos.push(v.x, v.y, v.z)
          const g = (i && i < 5 ? 1 : 0.51) * [0.21, 0.78, 1.1, 0.71, 0.18][n]
          color.push(g, 0.97 * g, 0.91 * g)
        }
        if (j) {
          vertex(j, k)
          vertex(j + 1, k)
          vertex(j, k + 1)
        }
        if (j < 4) {
          vertex(j, k + 1)
          vertex(j + 1, k)
          vertex(j + 1, k + 1)
        }
      }
    }
  }
  const geo = new Geometry()
  const uv: number[] = []
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 4, (pos[i + 1] + pos[i + 2]) * 3)
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(color, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return geo
}
