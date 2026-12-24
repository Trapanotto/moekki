import {
  CatmullRomCurve3,
  Color,
  DataTexture,
  RepeatWrapping,
  Float32BufferAttribute,
  Geometry,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SurfaceMaterial,
  UnlitMaterial,
  Vector3,
  mergeGeometries,
  smoothstep,
} from '../engine/index.ts'
import { fibreLight } from './fibreLight.ts'
import { clamp, inHome, shore, snow, type Grounds } from '../grounds.ts'
import { herd, pasture, reindeerPosition } from '../reindeer.ts'
import type { Weather } from '../weather.ts'
import type { MarkAnimal } from './snowprint.ts'
import { sequence, tau, type Palette } from './kit.ts'

type Ring = [x: number, y: number, z: number, radius: number, width?: number]
type Tint = number | ((length: number, height: number) => number)
const ivory = 0xf1e7d6,
  cream = 0xd9c9b1,
  umber = 0x5f5045,
  seal = 0x4c4038,
  hoof = 0x211b1a

// Repeating brushed undercoat. Long streaks, smaller tufts and individual
// fibres occupy separate channels and filter down with the mip chain.
function undercoat() {
  const rand = sequence(17361)
  const n = 256,
    pixels = new Uint8Array(n * n * 4)
  for (const [channel, length, width, count] of [
    [0, 18, 1, 32000],
    [1, 28, 3, 7000],
    [2, 56, 11, 1200],
  ]) {
    const field = new Float32Array(n * n)
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * n),
        y = Math.floor(rand() * n)
      const slope = (rand() - 0.5) * 0.34,
        light = rand() - 0.5
      for (let k = 0; k < length; k++) {
        const yy = y + slope * k,
          row = Math.floor(yy),
          t = yy - row
        const pulse = k / length,
          weight = light * 4 * pulse * (1 - pulse)
        for (let j = 0; j < width; j++) {
          const value = weight * (1 - Math.abs((2 * (j + 0.5)) / width - 1))
          const col = (x + k) & 255
          field[((row + j) & 255) * n + col] += (1 - t) * value
          field[((row + j + 1) & 255) * n + col] += t * value
        }
      }
    }
    for (let i = 0; i < n * n; i++)
      pixels[i * 4 + channel] = clamp(128 + field[i] * (channel ? 134 : 112), 0, 255)
  }
  const map = new DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  return map
}
const coat = undercoat()
function mix(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s
  return ch(16) | ch(8) | ch(0)
}
type Skin = {
  sway?: (u: number, y: number) => [Group, number]
  nap?: number
  density?: number
  slope?: number
  cup?: number
}

// Build in joint-local space. One matrix palette per animal lets the renderer
// draw even the independently twitching ears and the toes in two passes, skin and guard hairs.
class Skeleton {
  root = new Group()
  bones: Group[] = []
  parts: Geometry[] = []
  skinCount = new Map<Geometry, number>()
  rand = sequence(68471)
  joint(parent: Group, x = 0, y = 0, z = 0) {
    const j = new Group()
    parent.add(j)
    j.position.set(x, y, z)
    this.bones.push(j)
    return j
  }
  add(j: Group, g: Geometry, skin: Skin = {}, depth = 0.34) {
    const id = this.bones.indexOf(j),
      { position, uv } = g.attributes
    const shape = new Float32BufferAttribute(new Float32Array(position.count * 4), 4)
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const sway = skin.sway?.(u, position.getY(i))
      shape.array[4 * i] = id
      shape.array[4 * i + 1] = skin.nap ?? 0
      shape.array[4 * i + 2] = sway ? this.bones.indexOf(sway[0]) : id
      shape.array[4 * i + 3] = sway ? sway[1] : 0
      const d = skin.density ?? 1.64
      uv.setXY(
        i,
        depth * d * u * 2.9,
        d *
          (v -
            depth * u * (skin.slope ?? 0) +
            0.017 * Math.sin(10 * u + v * 8) +
            0.009 * Math.cos(u * 19 - v * 7)),
      )
    }
    g.setAttribute('shape', shape)
    this.parts.push(g)
  }
  oval(j: Group, hex: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
    const g = new SphereGeometry(1, 10, 7).scale(w, h, d).rotateZ(angle).translate(x, y, z)
    const rgb = new Color(hex)
    const colors = new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b)
    g.setAttribute('color', colors)
    this.add(j, g)
  }

  // Sweep elliptical sections around a curved centreline. The second curve
  // carries the two radii separately, so a cheek can taper into a blunt muzzle.
  loft(j: Group, rings: Ring[], tint: Tint, hairs = 0, length = 0.04, sides = 14, skin: Skin = {}) {
    const line = new CatmullRomCurve3(rings.map(([x, y, z]) => new Vector3(x, y, z)))
    const width = new CatmullRomCurve3(rings.map(([, , , r, d], i) => new Vector3(i, r, d ?? r)))
    const pos: number[] = [],
      colors: number[] = [],
      indices: number[] = [],
      uv: number[] = []
    const c = new Color(),
      rand = this.rand
    const rows = (rings.length - 1) * 3
    const vertex = (x: number, y: number, z: number, f: number, u: number, v: number) => {
      pos.push(x, y, z)
      colors.push(c.r * f, c.g * f, c.b * f)
      uv.push(u, v)
      return pos.length / 3 - 1
    }
    for (let i = 0; i <= rows; i++) {
      const u = i / rows,
        center = line.getPoint(u),
        r = width.getPoint(u)
      const axis = line
        .getPoint(u + 0.001)
        .sub(line.getPoint(u - 0.001))
        .normalize()
      const up = new Vector3(0, 0, 1).cross(axis).normalize()
      const side = axis.cross(up)
      for (let k = 0; k < sides; k++) {
        const a = (tau * k) / sides,
          h = Math.cos(a),
          s = Math.sin(a)
        const pt = center
          .clone()
          .add(up.clone().multiplyScalar(h * r.y))
          .add(side.clone().multiplyScalar(s * r.z))
        if (skin.cup && h < 0) pt.x -= skin.cup * h * h * Math.sin(u * Math.PI)
        c.setHex(typeof tint === 'number' ? tint : tint(u, h))
        const b = vertex(pt.x, pt.y, pt.z, 0.87 + 0.22 * rand(), u, 0.5 * h)
        if (i) {
          const next = i * sides + ((k + 1) % sides)
          indices.push(b - sides, next, b, b - sides, next - sides, next)
        }
      }
    }
    const g = new Geometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3)).setIndex(indices).computeVertexNormals()
    if (hairs) {
      this.skinCount.set(g, indices.length)
      // Short undercoat and longer, pale-tipped guard hairs. Use the normal
      // of the skin to keep subpixel fibres from flashing as the animal turns.
      const n = g.attributes.normal,
        normals = Array.from(n.array)
      for (let i = 0; i < hairs; i++) {
        const row = 1 + Math.floor(rand() * (rows - 2)),
          k = Math.floor(rand() * sides)
        const a = row * sides + k,
          b = row * sides + ((k + 1) % sides)
        const t = rand(),
          v = rand()
        const interp = (p: number[], d: number) => {
          const blend = (s: number) => p[(a + s) * 3 + d] * (1 - v) + p[(b + s) * 3 + d] * v
          return blend(0) * (1 - t) + blend(sides) * t
        }
        const x = interp(pos, 0),
          y = interp(pos, 1),
          z = interp(pos, 2)
        const nx = n.getX(a),
          ny = n.getY(a),
          nz = n.getZ(a)
        const l = length * (0.33 + 0.77 * rand() ** 1.6),
          d = 0.001 + 0.0018 * rand()
        const f = 0.64 + 0.81 * rand(),
          u = (row + t) / rows,
          h = Math.cos(((k + v) * tau) / sides) * 0.5
        c.r = interp(colors, 0)
        c.g = interp(colors, 1)
        c.b = interp(colors, 2)
        // Follow the grain of the fur. Throat hair hangs toward the breast,
        // winter flanks sweep back toward the rump, leg hair points down.
        const fall = (skin.slope ?? 0.32) + 0.26 * (rand() - 0.5)
        const start = vertex(x, y - nz * d, z + ny * d, f, u, h)
        vertex(x, y + nz * d, z - ny * d, f, u, h)
        vertex(x + l * (nx * 0.47 - 0.78), y + l * (ny * 0.49 - fall), z + l * nz * 0.54, f * 1.33, u, h)
        indices.push(start, start + 1, start + 2)
        for (let k = 0; k < 3; k++) normals.push(nx, ny, nz)
      }
      g.setAttribute('position', new Float32BufferAttribute(pos, 3)).setIndex(indices)
      g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    this.add(j, g, { nap: hairs ? 1 : 0, ...skin }, line.getLength())
  }

  finish() {
    // Three rows for each joint. Two poses have to fit into the smallest
    // uniform budget that a phone may offer.
    const transforms = new Float32Array(this.bones.length * 12),
      earlier = new Float32Array(this.bones.length * 12)
    const mat = new SurfaceMaterial({
      vertexColors: true,
      roughness: 1,
    })
    mat.outdoor = true
    mat.lightingModel = fibreLight
    mat.customize = (s) => {
      s.uniforms.pose = { value: transforms }
      s.uniforms.earlier = { value: earlier }
      s.uniforms.fleece = { value: coat }
      s.vertexShader =
        'layout(location=10) in vec4 joint; out float nap; uniform vec4 pose[' +
        3 * this.bones.length +
        '],earlier[' +
        3 * this.bones.length +
        `];
mat4 limb(float j){int i=3*int(j);return transpose(mat4(pose[i],pose[i+1],pose[i+2],vec4(0.,0.,0.,1.)));}
mat4 past(float j){int i=3*int(j);return transpose(mat4(earlier[i],earlier[i+1],earlier[i+2],vec4(0.,0.,0.,1.)));}
` +
        s.vertexShader.replace(
          'mat4 model=modelMatrix;',
          `
          nap=joint.y;
          mat4 frame=limb(joint.x);
          if(joint.w>0.)frame+=joint.w*(limb(joint.z)-frame);
          mat4 bent=past(joint.x);
          if(joint.w>0.)bent+=joint.w*(past(joint.z)-bent);
          mat4 model=modelMatrix*frame;`,
        )
      s.fragmentShader =
        'in float nap; uniform sampler2D fleece;\n' +
        (s.fragmentShader || '')
          .replace(
            '/*pigment*/',
            `
          vec3 strand=texture(fleece,st).rgb-.5;
          float fibre=dot(strand,vec3(1.06,.435,.19));
          diffuseColor.rgb*=1.+nap*clamp(fibre,-.56,.87);
          diffuseColor.rgb+=vec3(.046,.043,.036)*nap*max(fibre,0.);
        `,
          )
          .replace('float grain=roughness;', 'float grain=mix(.56,roughness,nap);')
          .replace(
            'result=lightSum.directDiffuse',
            `
          lightSum.indirectSpecular*=1.-.85*nap;
          lightSum.directSpecular*=1.-.88*nap;
          result=lightSum.directDiffuse`,
          )
    }
    // Keep fine hairs out of the depth buffer used by the contact shading pass.
    const guard = mat.clone()
    Object.assign(guard, { transparent: true, depthWrite: false, opacity: 0.53 })
    const geo = mergeGeometries(this.parts)
    const ids = geo.index!.array
    const hair: number[] = []
    let start = 0,
      solid = 0
    for (const g of this.parts) {
      const total = g.index!.count,
        n = this.skinCount.get(g) ?? total
      for (let i = n; i < total; i++) hair.push(ids[start + i])
      ids.copyWithin(solid, start, start + n)
      solid += n
      start += total
    }
    ids.set(hair, solid)
    geo.addGroup(0, solid, 0)
    geo.addGroup(solid, hair.length, 1)
    this.skinCount.clear()
    this.parts.length = 0
    geo.bounds = { center: new Vector3(0.28, 1.02, 0), radius: 1.78 }
    const mesh = new Mesh(geo, [mat, guard])
    mesh.dynamicShadow = mesh.receiveShadow = true
    mesh.layers.set(1)
    return {
      mesh,
      pose: () => {
        earlier.set(transforms)
        this.root.updateWorldMatrix(false, true)
        for (let i = 0; i < this.bones.length; i++) {
          const m = this.bones[i].matrixWorld.elements
          for (let row = 0; row < 3; row++)
            for (let k = 0; k < 4; k++) transforms[12 * i + 4 * row + k] = m[4 * k + row]
        }
      },
    }
  }
}

function antlers(rig: Skeleton, head: Group, sign: number, calf: boolean) {
  // The brow tines sweep forward over the forehead. The beams bow out first,
  // then flatten and turn back in at the crown. Keep the two sides unequal.
  const tine = (...points: Ring[]) => {
    const rings = points.map(([x, y, z, r, d]): Ring => [
      x + (y - 0.1) * sign * 0.052,
      y * (sign > 0 ? 1 : 0.965),
      z * sign,
      r,
      d ?? r * 0.68,
    ])
    rig.loft(
      head,
      rings,
      (u, h) => mix(mix(0x705a47, 0x957e66, 0.5 + 0.5 * h), 0xc9b697, smoothstep(u, 0.62, 1)),
      0,
      0,
      9,
      { nap: 0.32, density: 0.69, slope: 0.02 },
    )
  }
  if (calf) {
    tine(
      [0, 0.082, 0.062, 0.017],
      [-0.026, 0.166, 0.094, 0.012],
      [-0.054, 0.224, 0.134, 0.008],
      [-0.053, 0.276, 0.138, 0.001],
    )
    return
  }
  tine(
    [0, 0.079, 0.055, 0.029],
    [-0.018, 0.168, 0.093, 0.023],
    [-0.126, 0.258, 0.185, 0.019],
    [-0.232, 0.368, 0.277, 0.017],
    [-0.232, 0.491, 0.327, 0.027, 0.015],
    [-0.158, 0.574, 0.337, 0.033, 0.014],
    [-0.064, 0.635, 0.327, 0.012],
    [-0.014, 0.706, 0.278, 0.002],
  )
  tine(
    [-0.014, 0.15, 0.088, 0.017],
    [0.062, 0.189, 0.078, 0.014],
    [0.18, 0.166, 0.056, 0.022, 0.009],
    [0.25, 0.19, 0.048, 0.009],
    [0.281, 0.229, 0.043, 0.001],
  )
  tine([0.168, 0.161, 0.058, 0.01], [0.188, 0.206, 0.058, 0.009], [0.203, 0.258, 0.05, 0.001])
  tine(
    [-0.14, 0.262, 0.191, 0.012],
    [-0.072, 0.293, 0.204, 0.013],
    [0.078, 0.35, 0.196, 0.01],
    [0.136, 0.428, 0.168, 0.001],
  )
  tine(
    [-0.23, 0.448, 0.315, 0.014],
    [-0.298, 0.509, 0.339, 0.014],
    [-0.317, 0.574, 0.329, 0.007],
    [-0.307, 0.61, 0.317, 0.001],
  )
  tine(
    [-0.183, 0.548, 0.338, 0.019],
    [-0.17, 0.614, 0.341, 0.015],
    [-0.19, 0.691, 0.318, 0.009],
    [-0.174, 0.734, 0.295, 0.0015],
  )
  if (sign > 0) tine([-0.088, 0.624, 0.333, 0.013], [-0.066, 0.7, 0.34, 0.008], [-0.075, 0.754, 0.33, 0.001])
}

function build(calf: boolean) {
  const rig = new Skeleton()
  const body = rig.joint(rig.root)
  const saddle = calf ? 0xa8957f : 0x9b8a77,
    brown = calf ? 0x7d6957 : 0x6a594b,
    mantle = calf ? 0xd3c7b5 : 0xcfc4b3
  const shoulder = rig.joint(body, 0.408, 0.036)
  shoulder.rotation.z = 0.5
  rig.loft(
    body,
    [
      [-0.689, 0.009, 0, 0.006],
      [-0.655, 0.012, 0, 0.134, 0.129],
      [-0.563, 0.02, 0, 0.224, 0.183],
      [-0.407, 0.022, 0, 0.256, 0.218],
      [-0.234, 0.016, 0, 0.25, 0.22],
      [-0.06, -0.008, 0, 0.274, 0.234],
      [0.115, -0.014, 0, 0.299, 0.244],
      [0.265, -0.006, 0, 0.32, 0.246],
      [0.385, 0.027, 0, 0.316, 0.224],
      [0.502, 0.042, 0, 0.265, 0.19],
      [0.582, 0.011, 0, 0.165, 0.137],
      [0.63, 0.005, 0, 0.009],
    ],
    (u, h) => {
      // Grizzled dorsal stripe, a dark flank border and lighter belly.
      const top = mix(saddle, brown, smoothstep(h, 0.33, 0.88))
      const border = -0.47 + 0.061 * Math.cos(11 * u) - 0.035 * Math.sin(u * 19)
      let c = mix(top, umber, 0.62 * (1 - smoothstep(h, border - 0.15, border + 0.22)))
      c = mix(c, cream, 1 - smoothstep(h, border - 0.35, border - 0.14))
      c = mix(c, ivory, 1 - smoothstep(u + 0.07 * h, 0.06, 0.15))
      c = mix(c, mantle, smoothstep(u + 0.053 * h, 0.56, 0.82))
      return mix(c, cream, smoothstep(u + 0.036 * h, 0.76, 0.98))
    },
    6060,
    0.053,
    28,
    { slope: 0.63 },
  )
  const tail = rig.joint(body, -0.602, 0.121)
  rig.loft(
    tail,
    [
      [-0.11, -0.169, 0, 0.005],
      [-0.099, -0.117, 0, 0.049, 0.058],
      [-0.064, -0.02, 0, 0.047],
      [0, 0, 0, 0.028],
    ],
    (_, h) => mix(ivory, brown, smoothstep(h, 0.15, 0.76)),
    360,
    0.03,
  )
  const neck = rig.joint(body, 0.408, 0.036)
  rig.loft(
    neck,
    [
      [-0.185, -0.03, 0, 0.1, 0.12],
      [-0.045, -0.024, 0, 0.206, 0.182],
      [0.108, -0.046, 0, 0.264, 0.198],
      [0.231, -0.062, 0, 0.266, 0.17],
      [0.36, -0.042, 0, 0.217, 0.138],
      [0.459, 0.015, 0, 0.148, 0.117],
      [0.554, 0.018, 0, 0.123, 0.109],
      [0.628, 0.016, 0, 0.093, 0.092],
      [0.676, 0, 0, 0.008],
    ],
    (u, h) => {
      const silk = mix(ivory, cream, smoothstep(h, -0.47, 0.13))
      const ridge = mix(mantle, brown, smoothstep(h, 0.66, 0.97))
      const ruff = mix(silk, ridge, smoothstep(h + u * 0.26, 0.22, 0.83))
      const base = mantle
      return mix(mix(base, ruff, smoothstep(u, 0.17, 0.5)), mix(mantle, brown, smoothstep(h, -0.2, 0.7)), smoothstep(u + 0.09 * h, 0.52, 0.83))
    },
    4700,
    0.105,
    26,
    { slope: 0.09, sway: (u) => [shoulder, 1 - smoothstep(u, 0.14, 0.62)] },
  )
  const head = rig.joint(neck, 0.595, 0.005)
  if (calf) head.scale.set(1.016, 1.107, 1.11)
  const nape = rig.joint(neck, 0.595, 0.005)
  nape.rotation.z = -0.74
  rig.loft(
    head,
    [
      [-0.142, 0.007, 0, 0.015],
      [-0.11, 0.009, 0, 0.101, 0.089],
      [-0.052, -0.007, 0, 0.149, 0.116],
      [0.011, -0.029, 0, 0.165, 0.127],
      [0.066, -0.037, 0, 0.144, 0.119],
      [0.117, -0.045, 0, 0.111, 0.095],
      [0.164, -0.06, 0, 0.091, 0.082],
      [0.232, -0.085, 0, 0.086, 0.08],
      [0.291, -0.106, 0, 0.083, 0.084],
      [0.329, -0.115, 0, 0.069, 0.074],
      [0.353, -0.124, 0, 0.017, 0.034],
    ],
    (u, h) => {
      const blaze = mix(umber, brown, smoothstep(h, 0.31, 0.93))
      const cheek = mix(mantle, blaze, smoothstep(h, -0.65, 0.22))
      let mask = mix(cheek, seal, smoothstep(u + 0.08 * h, 0.57, 0.89))
      mask = mix(mask, cream, 1 - smoothstep(h, -0.81, -0.33 - 0.23 * u))
      const lower = mix(cream, ivory, smoothstep(u, 0.47, 0.74))
      mask = mix(mask, lower, 1 - smoothstep(h, -0.81, -0.72 + 0.46 * u * u))
      // A pale broken arc borders the dark tear stripe.
      const arch = h - 0.34 + 0.97 * (u - 0.38)
      const eye = smoothstep(u, 0.25, 0.38) * (1 - smoothstep(u, 0.43, 0.6))
      mask = mix(mask, seal, eye * (1 - smoothstep(Math.abs(arch - 0.03), 0, 0.17)))
      mask = mix(mask, mantle, eye * (1 - smoothstep(Math.abs(arch - 0.27), 0.03, 0.2)))
      // The nose is furred to its tip, and paler than the bridge.
      mask = mix(mask, 0xb9ab9a, 0.8 * smoothstep(u - 0.05 * h, 0.8, 0.93))
      return mix(mantle, mask, smoothstep(u + 0.06 * h, 0.07, 0.37))
    },
    1560,
    0.015,
    26,
    { density: 1.84, nap: 0.78, slope: -0.11, sway: (u) => [nape, 1 - smoothstep(u, 0.018, 0.26)] },
  )
  rig.oval(head, 0x8d7f72, 0.321, -0.109, 0, 0.049, 0.046, 0.074, -0.34)
  const jaw = rig.joint(head, 0.078, -0.115)
  rig.loft(
    jaw,
    [
      [0, 0, 0, 0.032, 0.052],
      [0.102, -0.032, 0, 0.04, 0.069],
      [0.179, -0.055, 0, 0.03, 0.06],
      [0.23, -0.057, 0, 0.018, 0.038],
    ],
    (_, h) => mix(ivory, seal, smoothstep(h, 0.32, 0.63)),
    90,
    0.009,
  )
  const ears = [],
    legs = []
  for (const s of [-1, 1]) {
    antlers(rig, head, s, calf)
    const ear = rig.joint(head, -0.063, 0.051, s * 0.078)
    ears.push({ ear, s })
    rig.loft(
      ear,
      [
        [0, 0, 0, 0.022, 0.029],
        [-0.008, 0.047, -s * 0.006, 0.026, 0.049],
        [-0.023, 0.096, -s * 0.009, 0.029, 0.058],
        [-0.033, 0.143, -s * 0.006, 0.023, 0.047],
        [-0.038, 0.178, 0, 0.011, 0.022],
        [-0.044, 0.192, 0, 0.002],
      ],
      (u, h) => {
        const shell = mix(cream, brown, smoothstep(h, -0.52, 0.48))
        const bowl = mix(ivory, 0xa1816f, smoothstep(-h, 0.72, 1))
        return mix(mix(shell, bowl, smoothstep(-h, 0.38, 0.65)), umber, smoothstep(u, 0.77, 0.96))
      },
      0,
      0,
      20,
      { cup: 0.038, nap: 0.71, density: 2.31 },
    )
    // Soft raised rim over each nostril. The line between upper lip and jaw
    // follows the curve of the muzzle and disappears into the cheek.
    rig.oval(head, 0x413632, 0.343, -0.104, s * 0.054, 0.018, 0.014, 0.009, -0.39)
    rig.oval(head, 0x0e0b0d, 0.349, -0.107, s * 0.057, 0.015, 0.009, 0.008, -0.41)
    rig.loft(
      head,
      [
        [0.211, -0.138, s * 0.064, 0.001],
        [0.246, -0.161, s * 0.058, 0.003],
        [0.282, -0.17, s * 0.052, 0.0036],
        [0.308, -0.173, s * 0.038, 0.002],
        [0.329, -0.167, s * 0.014, 0.001],
      ],
      seal,
      0,
      0,
      7,
    )
    rig.oval(head, 0x302420, 0.08, 0.007, s * 0.101, 0.042, 0.018, 0.012, -0.32)
    rig.oval(head, 0x130d0d, 0.078, 0.009, s * 0.108, 0.026, 0.018, 0.012, -0.17)
    rig.oval(head, 0x77492a, 0.084, 0.009, s * 0.114, 0.018, 0.013, 0.009)
    rig.oval(head, 0x07060a, 0.086, 0.01, s * 0.12, 0.016, 0.007, 0.005)
    rig.oval(head, 0xfff9ee, 0.094, 0.016, s * 0.122, 0.0038, 0.0033, 0.002)
    rig.loft(
      head,
      [
        [0.047, 0.012, s * 0.117, 0.001],
        [0.065, 0.027, s * 0.112, 0.004],
        [0.083, 0.026, s * 0.11, 0.0045],
        [0.101, 0.018, s * 0.103, 0.004],
        [0.113, 0.003, s * 0.094, 0.001],
      ],
      0x211713,
      0,
      0,
      7,
    )
    for (const fore of [false, true]) {
      const x = fore ? 0.419 : -0.438,
        z = s * (fore ? 0.111 : 0.119)
      const thigh = rig.joint(rig.root, x, 0, z)
      const shin = rig.joint(thigh, 0, -0.464)
      const foot = rig.joint(shin, 0, -0.362)
      // The flank, thigh and cannon share one continuous surface. Remap
      // the shin to the hip origin for a soft blend over the carpus/hock.
      const anchor = rig.joint(body, x, 0, z)
      const cannon = rig.joint(shin, 0, 0.464)
      const fold = fore ? -0.067 : 0.094
      rig.loft(
        thigh,
        [
          [0, fore ? 0.05 : 0.142, -s * (fore ? 0.1 : 0.055), 0.024],
          [0, fore ? 0.01 : 0.052, -s * (fore ? 0.088 : 0.028), fore ? 0.122 : 0.178, 0.114],
          [fold * 0.18, -0.068, -s * (fore ? 0.055 : 0.013), fore ? 0.146 : 0.204, 0.118],
          [fold * 0.41, -0.149, -s * (fore ? 0.026 : 0.012), fore ? 0.137 : 0.181, 0.103],
          [fold * 0.68, -0.213, -s * 0.005, fore ? 0.101 : 0.134, 0.082],
          [fold * 0.72, -0.261, 0, fore ? 0.075 : 0.099, 0.068],
          [fold * 0.32, -0.349, 0, fore ? 0.057 : 0.069, 0.053],
          [fold * 0.06, -0.418, 0, 0.049, 0.042],
          [fore ? 0.001 : -0.006, -0.464, 0, 0.052, 0.042],
          [0, -0.518, 0, 0.047, 0.041],
          [-0.008, -0.624, 0, 0.041, 0.035],
          [-0.014, -0.729, 0, 0.041, 0.037],
          [-0.017, -0.775, 0, 0.04, 0.037],
          [0, -0.818, 0, 0.042, 0.039],
          [0.01, -0.842, 0, 0.038, 0.031],
          [0.01, -0.859, 0, 0.009],
        ],
        (u, h) => {
          const pelt = mix(saddle, fore ? mantle : mix(saddle, brown, 0.46), smoothstep(u, 0.05, 0.21))
          const dusk = mix(0x6b5b4e, 0x9a8771, smoothstep(h, 0.3, 1))
          const fringe = mix(pelt, cream, smoothstep(h, 0.41, 0.94) * smoothstep(u, 0.18, 0.34))
          return mix(
            mix(fringe, dusk, smoothstep(u - 0.02 * h, fore ? 0.29 : 0.187, fore ? 0.55 : 0.489)),
            cream,
            smoothstep(u + h * 0.019, 0.805, 0.893),
          )
        },
        620,
        0.034,
        14,
        {
          nap: 0.82,
          slope: 0.42,
          density: 1.53,
          sway: (_, y) =>
            y < -0.318
              ? [cannon, 1 - smoothstep(y, -0.545, -0.388)]
              : [anchor, smoothstep(y, -0.281, -0.098)],
        },
      )
      for (const side of [-1, 1]) {
        rig.loft(
          foot,
          [
            [0.004, 0.003, 0.016 * side, 0.029, 0.018],
            [0.012, -0.017, 0.021 * side, 0.053, 0.026],
            [0.018, -0.042, 0.025 * side, 0.062, 0.026],
            [0.028, -0.069, 0.027 * side, 0.079, 0.028],
            [0.025, -0.082, 0.027 * side, 0.069, 0.025],
            [0.025, -0.086, 0.027 * side, 0.001],
          ],
          (u, h) =>
            mix(mix(0x674f3d, hoof, smoothstep(u, 0.03, 0.34)), 0x504439, smoothstep(h, 0.31, 0.95) * 0.65),
          0,
          0,
          10,
        )
        rig.oval(foot, hoof, -0.041, 0.027, side * 0.023, 0.013, 0.027, 0.011, -0.49)
      }
      legs.push({ thigh, shin, foot, x, z, s, fore })
    }
  }
  return { ...rig.finish(), body, tail, neck, head, jaw, ears, legs }
}

// The terrain is uneven enough for a flat decal to clip in and out of sight.
// Drape a small grid over the snow beneath each animal.
function shade(mesh: Mesh) {
  const g = new PlaneGeometry(2.4, 1.44, 16, 10).rotateX(-Math.PI / 2)
  const m = new UnlitMaterial({ transparent: true, depthWrite: false, color: 0x081123 })
  const hooves = new Float32Array(16)
  m.customize = (s) => {
    s.uniforms.hooves = { value: hooves }
    s.fragmentShader =
      'uniform vec4 hooves[4];\n' +
      s.fragmentShader.replace(
        '/*pigment*/',
        `
      vec2 q=(st-.5)*vec2(2.4,-1.44);
      float a=.39*exp(-2.9*q.x*q.x-10.*q.y*q.y);
      for(int i=0;i<4;i++) {
        vec2 d=q-hooves[i].xy;
        a+=hooves[i].z*exp(-68.*dot(d,d));
      }
      diffuseColor.a=min(.68,a);`,
      )
  }
  const shadow = new Mesh(g, m)
  shadow.layers.set(1)
  mesh.add(shadow)
  const pos = g.attributes.position
  return {
    hooves,
    drape: (ground: (x: number, z: number) => number) => {
      for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), pos.getZ(i)) + 0.037 / mesh.scale.x)
      pos.needsUpdate = true
    },
  }
}

// The vapour separates from the muzzle once emitted. Each puff then moves
// in world space with the wind even if the animal raises its head.
function breath(scene: Scene) {
  const count = 10
  const g = new Geometry()
  const pos = new Float32BufferAttribute(new Float32Array(3 * count), 3)
  const shape = pos.clone()
  g.setAttribute('position', pos).setAttribute('shape', shape)
  const m = new ShaderMaterial({
    transparent: true,
    reactive: 1,
    depthWrite: false,
    vertexShader: `
    layout(location=10) in vec3 shape;
    uniform float screenHeight;
    out float opacity;out vec2 drift;
    void main(){
      drift=vec2(float(gl_VertexID)*3.7,shape.x*9.);
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*shape.x/max(.1,-view.z),1.,210.);
      opacity=shape.y;
    }`,
    fragmentShader: `
      in float opacity;in vec2 drift;
      void main(){
        // Curls thin the puff out unevenly as it cools.
        vec2 q=gl_PointCoord-.5;
        float curl=sin(q.x*13.+drift.x+2.*sin(q.y*9.-drift.y))*sin(q.y*12.-drift.x+drift.y);
        float edge=1.-smoothstep(.0,.5,length(q)*(1.+.16*curl));
        pixel=vec4(.69,.79,.92,edge*edge*(.8+.42*curl)*opacity);
        /*display*/
      }`,
  })
  const mist = new Points(g, m)
  mist.frustumCulled = false
  mist.layers.set(1)
  scene.add(mist)
  const age = new Float32Array(count).fill(1)
  const origin = new Vector3(),
    tip = new Vector3()
  return (mesh: Mesh, head: Group, cycle: number, dt: number, wind: number, near: boolean) => {
    let breath = false
    if (!near) {
      mist.visible = false
      return
    }
    const world = (v: Vector3) => v.applyMatrix4(head.matrixWorld).applyMatrix4(mesh.matrixWorld)
    world(origin.set(0.347, -0.12, 0))
    world(tip.set(0.72, -0.28, 0)).sub(origin)
    for (let i = 0; i < count; i++) {
      const u = (cycle + 1 - 0.023 * i) % 1
      const t = u * 2.7
      if (t < age[i] || (age[i] >= 1 && t < 1)) pos.setXYZ(i, origin.x, origin.y, origin.z)
      age[i] = t
      if (t >= 1) {
        shape.setXYZ(i, 0, 0, 0)
        continue
      }
      breath = true
      const kick = 1.6 * Math.exp(-4 * t)
      pos.setXYZ(
        i,
        pos.getX(i) + dt * (tip.x * kick + wind * 0.19),
        pos.getY(i) + dt * (tip.y * kick + 0.19 * t + 0.062 * Math.cos(i * 4.3)),
        pos.getZ(i) + dt * (tip.z * kick + 0.081 * Math.sin(i * 3.4)),
      )
      shape.setXYZ(i, (0.037 + t * 0.21) * mesh.scale.x, 0.065 * Math.sin(Math.PI * t) ** 0.77, 0)
    }
    mist.visible = breath
    pos.needsUpdate = shape.needsUpdate = true
  }
}

export function animal(scene: Scene, grounds: Grounds, calf: boolean, born = { ...reindeerPosition(calf ? -2.16 : 0) }, reach = 28) {
  const { mesh, body, neck, head, jaw, tail, ears, legs, pose } = build(calf)
  const scale = calf ? 0.716 : 1
  mesh.scale.setScalar(scale)
  scene.add(mesh)
  const contact = shade(mesh),
    exhale = breath(scene)
  const muzzle = new Vector3()
  const space = { x: born.x, z: born.z, w: 0.76 * scale, d: 0.76 * scale }
  // Head and antlers reach well past the shoulders.
  const brow = { x: born.x, z: born.z, w: 0.5 * scale, d: 0.5 * scale }
  grounds.solids.push(space, brow)
  const planted = new Float32Array(legs.length)
  let gaze = 0,
    graze = 0,
    resting = 0,
    shadowAt = -1,
    walked = 0,
    phase = (calf ? -2.16 : 0) / (0.93 * scale) + (calf ? 0.32 : 0)
  const move = (
    t: number,
    dt: number,
    viewer: Vector3,
    wind: number,
    state: ReturnType<ReturnType<typeof herd>> & { offer?: number },
    mark?: MarkAnimal,
  ) => {
    const time = t + (calf ? 3.75 : 0)
    const { animals, attention, distance, speed, pause, run } = state
    resting += (state.resting - resting) * (1 - Math.exp(-dt * (attention > 0.4 ? 7 : 1.4)))
    const { x, z, yaw } = animals[calf ? 1 : 0]
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const base = snow(x, z)
    space.x = x + 0.12 * cos * scale
    space.z = z - 0.12 * sin * scale
    brow.x = x + 0.98 * cos * scale
    brow.z = z - 0.98 * sin * scale
    // At a trot the stride doubles and the diagonal pairs land together.
    const stride = 0.93 * scale * (1 + 1.05 * run)
    phase += (distance - walked) / stride
    walked = distance
    mesh.position.set(x, base - 0.035 * scale, z)
    mesh.rotation.y = yaw
    const dx = viewer.x - x,
      dz = viewer.z - z,
      range = Math.hypot(dx, dz)
    mesh.visible = range < reach
    if (!mesh.visible) {
      exhale(mesh, head, 0, dt, wind, false)
      return
    }
    const ground = (a: number, b: number) =>
      (snow(x + scale * (a * cos + b * sin), z + scale * (b * cos - a * sin)) - base) / scale
    const slope = Math.atan2(ground(0.41, 0) - ground(-0.41, 0), 0.82)
    const walk = Math.min(1, speed * 2.06)
    const breathing = (time * (calf ? 0.416 : 0.339)) % 1
    const rise = Math.sin(tau * breathing)
    const angle = Math.atan2(-dz, dx) - yaw
    const look = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1.35, 1.35)
    // During a quiet stop the calf checks the cow's position. The cow
    // occasionally looks back, interrupting this when a walker approaches.
    const companion = animals[calf ? 0 : 1]
    const bearing = Math.atan2(z - companion.z, companion.x - x) - yaw
    const turnToHerd = clamp(Math.atan2(Math.sin(bearing), Math.cos(bearing)), -1.18, 1.18)
    const glance = smoothstep(Math.sin(time * (calf ? 0.72 : 0.43)), 0.16, 0.88) * (calf ? 0.89 : 0.56)
    const watch = look * attention + turnToHerd * (1 - attention) * glance * (1 - graze) * (1 - resting)
    gaze += (watch * (1 - walk * 0.64) - gaze) * (1 - Math.exp(-dt * 3.4))
    const feed = smoothstep(pause, 0.57, 2.1) * (1 - smoothstep(pause, calf ? 8 : 6, calf ? 10 : 8))
    graze += (feed * (1 - smoothstep(attention, 0.18, 0.43)) - graze) * (1 - Math.exp(-dt * 3.4))
    const scrape = graze * smoothstep(pause, 3.9, 4.33) * (1 - smoothstep(pause, 5.7, 6.24))
    const bob = walk * (0.017 + 0.03 * run) * Math.sin(phase * 2 * tau)
    const height =
      (calf ? 0.884 : 0.858) +
      rise * 0.006 +
      bob -
      0.039 * graze +
      0.52 * (ground(0.41, 0) + ground(-0.41, 0))
    body.position.y = height
    body.rotation.z = slope * 0.79 - 0.064 * graze
    body.rotation.x = walk * 0.028 * Math.sin(phase * tau)
    body.scale.z = 1 + rise * 0.012
    tail.rotation.y = 0.092 * Math.sin(time * 2.71) + 0.68 * Math.max(0, Math.sin(time * 1.33)) ** 20
    const turn =
      gaze + 0.208 * Math.sin(time * 0.91) + 0.057 * Math.sin(time * 2.37) + resting * (calf ? 0.83 : -0.51)
    const pitch =
      0.788 +
      attention * 0.145 -
      0.62 * (state.offer ?? 0) -
      1.67 * graze -
      0.43 * resting +
      0.043 * rise +
      walk * 0.055 * Math.sin(phase * 2 * tau - 0.4)
    neck.rotation.set(0, turn * 0.44, pitch, 'YXZ')
    head.rotation.set(
      0.05 * Math.sin(time * 1.19),
      turn * 0.56,
      -pitch - 0.157 - 0.85 * graze + 0.047 * Math.cos(time * 2.34),
      'YXZ',
    )
    // Match grazing depth to the local slope. This hierarchy is evaluated
    // in animal space, so the tip can be compared directly with ground().
    if (graze > 0.65) {
      head.localToWorld(muzzle.set(0.351, -0.126, 0))
      const clearance = muzzle.y - ground(muzzle.x, muzzle.z)
      const lift = clamp((0.048 - clearance) * 1.41, -0.058, 0.24) * smoothstep(graze, 0.65, 0.97)
      neck.rotation.z += lift
      head.rotation.z -= lift * 0.44
    }
    jaw.rotation.z = -0.005 - 0.043 * Math.max(graze, 0.36, 2.4 * (state.offer ?? 0)) * (0.5 + 0.5 * Math.sin(time * 8.16))
    for (const { ear, s } of ears) {
      const flick = Math.max(0, Math.sin(time * (s === 1 ? 1.83 : 1.53) + s)) ** 32
      const fold = smoothstep(wind, 0.91, 2.45) * (0.86 + 0.14 * s)
      ear.rotation.set(
        s * (1.215 - 0.18 * attention + 0.19 * flick + 0.14 * fold),
        s * (-0.09 + 0.36 * flick - 0.25 * fold) + 0.21 * gaze,
        0.37 + 0.21 * flick - 0.14 * resting,
      )
    }
    // A four-beat walk. During stance the hoof keeps the position on the
    // path where it landed. In swing it travels to its next planted point.
    for (let i = 0; i < legs.length; i++) {
      const { thigh, shin, foot, x: hip, z: side, s, fore } = legs[i]
      const f = (phase + (s > 0 ? 0.5 : 0) + (fore ? 0.26 + 0.24 * run : 0) + 8) % 1
      const stance = 0.62 - 0.2 * run
      const swing = clamp((f - stance) / (1 - stance), 0, 1)
      const lift = Math.sin(swing * Math.PI)
      const step = (stance / 2 - f + smoothstep(swing, 0, 1)) * stride
      const at = state.at(distance - (calf ? 2.16 : 0) + step)
      const px = (at.x - x) / scale + Math.cos(at.yaw) * hip + Math.sin(at.yaw) * side
      const pz = (at.z - z) / scale - Math.sin(at.yaw) * hip + Math.cos(at.yaw) * side
      const rake = fore && s > 0 ? scrape : 0
      const reach = cos * px - sin * pz - hip
      const forward =
        walk * reach +
        (1 - walk) * (0.061 * s * (fore ? 1 : -1) + (fore ? 0.019 : -0.046)) +
        rake * (0.13 + 0.175 * Math.sin(time * 6))
      const lateral = walk * (sin * px + cos * pz - side)
      if (mark && walk > 0.16 && planted[i] > 0.64 && f < 0.32) {
        const x0 = scale * (hip + forward),
          z0 = scale * (side + lateral)
        mark(x + cos * x0 + sin * z0, z + cos * z0 - sin * x0, yaw - Math.PI / 2, calf ? 'calf' : 'deer')
      }
      planted[i] = f
      const raised = walk * lift * (0.137 + 0.09 * run) + rake * 0.11 * Math.max(0, Math.cos(time * 6))
      const hoofY = ground(hip + forward, side + lateral) + 0.032 + raised
      const hipY = height + hip * body.rotation.z
      const down = hipY - hoofY
      const drop = Math.hypot(lateral, down),
        span = Math.hypot(forward, drop)
      const reachScale = Math.max(span / 0.825, Math.min(1, (span + raised) / (fore ? 0.823 : 0.795)))
      const len = span / reachScale
      const bend = (a: number, b: number) =>
        Math.acos(clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1))
      const upper = (fore ? 1 : -1) * bend(0.464, 0.362)
      const lower = (fore ? -1 : 1) * bend(0.362, 0.464)
      thigh.position.y = hipY
      thigh.scale.setScalar(reachScale)
      thigh.rotation.set(-Math.atan2(lateral, down), 0, Math.atan2(forward, drop) + upper)
      shin.rotation.z = lower - upper
      foot.rotation.z = -lower - Math.atan2(forward, drop) - lift * walk * 0.36
      contact.hooves.set([hip + forward, side + lateral, 0.41 * (1 - raised * 6), 0], i * 4)
    }
    pose()
    if (distance - shadowAt > 0.004) {
      contact.drape(ground)
      shadowAt = distance
    }
    mesh.updateWorldMatrix(true, false)
    exhale(mesh, head, breathing, dt, wind, range < 11)
  }
  return Object.assign(move, { mesh, joints: [body, neck, head] })
}

export function reindeer(scene: Scene, _p: Palette, grounds: Grounds) {
  // Trees, buildings, water and the parked snowmobile are in the way.
  const others = grounds.solids.length
  const own = new Set<(typeof grounds.solids)[number]>()
  const free = (x: number, z: number) =>
    !grounds.stone(x, z) &&
    !inHome(x, z, 'cabin', 1.6) &&
    !inHome(x, z, 'sauna', 1.6) &&
    z > shore(x) + 2.5 &&
    Math.hypot(x - pasture.x, z - pasture.z) < 24 &&
    !grounds.vehicle?.contains(x, z) &&
    !grounds.solids.some((b) => !own.has(b) && Math.abs(x - b.x) < b.w / 2 + 0.7 && Math.abs(z - b.z) < b.d / 2 + 0.7)
  const move = herd(free),
    cow = animal(scene, grounds, false),
    calf = animal(scene, grounds, true)
  for (const b of grounds.solids.slice(others)) own.add(b)
  return (
    t: number,
    dt: number,
    viewer: Vector3,
    wind: number,
    weather?: Weather,
    mark?: MarkAnimal,
    viewerSpeed = 0,
  ) => {
    const state = move(dt, viewer, weather, viewerSpeed)
    cow(t, dt, viewer, wind, state, mark)
    calf(t, dt, viewer, wind, state, mark)
    return state.animals
  }
}
