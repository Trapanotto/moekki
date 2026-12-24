import {
  CylinderGeometry,
  Euler,
  Group,
  Mesh,
  Quaternion,
  RepeatWrapping,
  SurfaceMaterial,
  Vector3,
  Vector4,
  type Shader,
  type PerspectiveCamera,
  mergeGeometries,
  smoothstep,
} from '../engine/index.ts'
import type { Texture } from '../engine/index.ts'
import { half, tau, type Palette } from './kit.ts'
import type { Point } from '../grounds.ts'
import {
  alignGrip,
  approachGrip,
  braceRotation,
  loaded,
  handLoad,
  lampRotation,
  contactPhase,
  contactPoint,
  elbowJoint,
  mugGrip,
  type ReachKind,
} from './grasp.ts'
import { smooth } from '../gesture.ts'
import { handLight } from './contactLight.ts'

// Baked with scripts/fibres.ts so the first grab needs no canvas painting.
function wool(map: Texture) {
  map.anisotropy = 8
  map.wrapS = RepeatWrapping
  return new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.00048, roughness: 0.95 })
}

function sleeveShape() {
  const g = new CylinderGeometry(1, 1, 1, 64, 76, true)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) + 0.5
    const a = uv.getX(i) * tau
    const gather = smoothstep(h, 0.08, 0.21)
    const fold = Math.sin(44 * h + 2.3 * Math.sin(2 * a + 4 * h))
    const twist = Math.cos(7 * a - 13 * h) * Math.sin(41 * h + a)
    const r =
      0.042 +
      0.007 * smoothstep(h, 0, 0.026) +
      0.019 * smoothstep(h, 0.081, 0.32) +
      0.012 * smoothstep(h, 0.31, 0.68) -
      0.009 * smoothstep(h, 0.73, 0.965) +
      0.003 * Math.cos(h * 54 - 1.7) * (1 - gather) +
      gather * (0.0042 * fold + 0.0024 * twist + 0.0024 * Math.cos(3 * a + 11 * h))
    // Roll the first row inward to close the join even at steep wrist angles.
    const radius = h < 0.005 ? 0.024 : r
    position.setXYZ(i, radius * Math.sin(a), h - 0.008 + 0.006 * Math.sin(3 * a + h), radius * Math.cos(a))
    uv.setY(i, 1 - h)
  }
  return g.computeVertexNormals()
}

function hide(map: Texture) {
  map.wrapS = RepeatWrapping
  map.anisotropy = 8
  return new SurfaceMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.00041,
    roughnessMap: map,
    roughness: 0.56,
  })
}

// Cylinder UVs have two copies of the seam. Match their lighting and give
// the collapsed tip one common normal so the nail has no radial dark streaks.
function finishSkin(g: CylinderGeometry, segments: number) {
  const result = g.computeVertexNormals()
  const n = g.attributes.normal
  const sum = new Vector3(),
    part = new Vector3()
  for (let i = 0; i < n.count; i += segments + 1) {
    sum.fromBufferAttribute(n, i)
    if (i + segments === n.count - 1) {
      for (let j = 1; j <= segments; j++) sum.add(part.fromBufferAttribute(n, i + j))
      sum.normalize()
      for (let j = 0; j <= segments; j++) n.setXYZ(i + j, sum.x, sum.y, sum.z)
    } else {
      sum.add(part.fromBufferAttribute(n, i + segments)).normalize()
      n.setXYZ(i, sum.x, sum.y, sum.z)
      n.setXYZ(i + segments, sum.x, sum.y, sum.z)
    }
  }
  return result
}

// All dimensions below are millimetres around the shared grip origin.
// The axis of a mug handle, oar or fishing rod passes through (0, y, 0).
export function palmShape(bare = false) {
  // Distance from the grip, centre, thickness and span.
  const sections = [
    [100, 42, -16, 0, 0],
    [98, 42, -16, 27, 32],
    [95, 42, -16, 34, 39],
    [88, 42, -15, 34, 40],
    [85, 42, -15, 34, 41],
    [82, 42, -15, 33, 40],
    [74, 42, -14, 33, 39],
    [68, 42, -13, 33, 39],
    [66, 42, -13, 31, 38],
    [63, 42, -12, 32, 39],
    [56, 42, -9, 33, 40],
    [49, 42, -8, 32, 42],
    [38, 42, -5, 30, 45],
    [30, 41, -3, 28, 47],
    [19, 41, -2, 26, 47],
    [8, 41, 0, 24, 48],
    [-4, 41, 1, 23, 48],
    [-11, 41, 1, 22, 47],
    [-17, 40, 1, 20, 46],
    [-23, 39, 1, 17, 44],
    [-26, 38, 1, 12, 40],
    [-28, 38, 0, 0, 0],
  ]
  const g = new CylinderGeometry(1, 1, 1, 64, sections.length - 1, true)
  const { position, uv } = g.attributes
  const round = (n: number) => Math.sign(n) * Math.abs(n) ** 0.79
  for (let i = 0; i < position.count; i++) {
    const [z, cx, cy, thickness, span] = sections[Math.floor(i / 65)]
    const a = uv.getX(i) * tau
    const side = bare ? Math.sin(a) : round(Math.sin(a)),
      h = bare ? -Math.cos(a) : -round(Math.cos(a))
    const wrist = bare ? smoothstep(z, 31, 81) : 0
    const y = cy + span * h * (bare ? 0.933 - 0.165 * wrist : 1)
    const back = Math.max(side, 0)
    const knuckles =
      Math.cos(((y - 12) * tau) / 23) * 2.3 * smoothstep(-z, -13, 18) * smoothstep(thickness, 0, 10)
    const tuck = Math.exp(-(((z - 55 + 9 * h) / 14) ** 2))
    const fold = thickness
      ? Math.sin(z * 0.41 + 3.2 * h) * (1.28 + 1.65 * tuck) + Math.cos(9 * a + 0.19 * z)
      : 0
    const pad = Math.exp(-((y - 19) ** 2 + (z - 38) ** 2) / 630) * (bare ? 18 : 15)
    // The tendons fan out from the wrist into four separate knuckles.
    const fan = (y - 9 + 7 * wrist) / (1 - 0.5 * wrist)
    const ridge = fan - Math.round(fan / 23) * 23
    const tendon = bare ? 1.61 * Math.exp(-(ridge ** 2) / 14 - ((z - 24) / 33) ** 2) : 0
    const arch = bare ? (0.0041 * y * y + 0.17 * Math.min(y, 0)) * (1 - wrist) : 0
    const heel = bare ? 7 * Math.exp(-((y + 21) ** 2 + (z - 54) ** 2) / 513) : 0
    const x =
      cx -
      arch +
      side * (thickness * (bare ? 0.68 - 0.076 * wrist : 1) + fold * (bare ? 0.09 : 1)) +
      back * (knuckles + tendon) +
      Math.min(side, 0) * (pad + heel)
    const webbing = bare ? smoothstep(-z, 0, 25) * (6.4 + 4.7 * (1 - Math.cos(((y - 11) * tau) / 21))) : 0
    position.setXYZ(i, x / 1000, y / 1000, (z + webbing + Math.min(0, y) * Math.min(0, z) * 0.011) / 1000)
    uv.setY(i, (z + 28) / 138)
  }
  return bare ? finishSkin(g, 64) : g.computeVertexNormals()
}

// Integrate a three-link chain from the knuckle to the pad. Each finger
// has its own bone lengths, fan angle, and joint stops. The short blends
// either side of a pivot round the skin without stretching a joint.
const ringCount = 40,
  sides = 22
const bones = [
  [44, 27, 26],
  [47, 30, 27],
  [45, 28, 26],
  [38, 23, 22],
  [36, 30, 26],
]
function fingerPath(index: number, open: number, bare: boolean) {
  const thumb = index === 4
  const links = bones[index]
  const length = (links[0] + links[1] + links[2]) * (bare ? 1 : 1.035)
  const proximal = links[0] / length
  const distal = 1 - links[2] / length
  const flexion = 1 - open
  const curl = flexion * (0.895 + 0.105 * flexion)
  const fan = (1.34 - index) * (0.083 * open - 0.008)
  const base = [0.8, 0.802, 0.838, 0.849, 0][index] * flexion + 0.042 * open
  const middle = 0.227 * open + (2.018 + 0.033 * index) * curl
  const end = 0.425 * open + (3.096 + 0.047 * index) * curl
  const tip = new Vector3(
    [38, 39, 38, 32, 34][index],
    [35, 12, -11, -32, 9][index] * (bare ? 0.914 : 1),
    [-0.7, -1, 1.4, 3, 57][index],
  )
  const points = [tip.clone()]
  const dir = new Vector3()
  for (let j = 0; j < ringCount; j++) {
    const t = (j + 0.5) / ringCount
    const first = smoothstep(t, proximal - 0.109, proximal + 0.109)
    const last = smoothstep(t, distal - 0.092, distal + 0.092)
    if (thumb) {
      // Thumb opposition rolls the first metacarpal across the thenar pad.
      dir.set(
        -0.857 + 0.242 * last + 0.385 * open,
        0.427 - 0.04 * first - 0.184 * last + 0.186 * open,
        -0.287 - 0.104 * first - 0.372 * last - 0.331 * open,
      )
    } else {
      const angle = base + (middle - base) * first + (end - middle) * last
      dir.set(-Math.sin(angle), fan, -Math.cos(angle))
    }
    tip.add(dir.normalize().multiplyScalar(length / ringCount))
    points.push(tip.clone())
  }
  return { points, proximal, distal }
}

export function fingerShape(index: number, open: number, bare = false) {
  const { points, proximal, distal } = fingerPath(index, open, bare)
  const thumb = index === 4
  const r = (bare ? [10.15, 10.5, 9.73, 8.5, 12.9] : [12.25, 12.15, 11.6, 10.5, 15.3])[index]
  const g = new CylinderGeometry(1, 1, 1, sides, ringCount, true)
  const { position, uv } = g.attributes
  const up = new Vector3(0, 1, 0),
    dir = new Vector3(),
    out = new Vector3(),
    across = new Vector3()
  for (let j = 0; j <= ringCount; j++) {
    const f = j / ringCount,
      point = points[j]
    dir
      .copy(points[Math.min(j + 1, ringCount)])
      .sub(points[Math.max(0, j - 1)])
      .normalize()
    out.copy(dir).cross(up).normalize()
    across.copy(out).cross(dir).normalize()
    const cap = Math.max(0, (f - 0.893) / 0.107)
    const belly = Math.sqrt(Math.max(0, 1 - cap * cap))
    const knuckle = (step: number, width: number) => Math.exp(-(((f - step) / width) ** 2))
    const hinge = knuckle(proximal, 0.061) + 0.78 * knuckle(distal, 0.049)
    const web = (bare ? (thumb ? 0.32 : 0.177) : 0.068) * (1 - smoothstep(f, 0.026, 0.276))
    // Sink the open root into the palm, most noticeably at the thumb.
    const socket = bare ? 0.58 + 0.42 * smoothstep(f, 0, 0.105) : 1
    const breadth =
      r * (1.036 + web - 0.198 * f + 0.105 * hinge + 0.047 * knuckle(0.86, 0.058)) * belly * socket
    const nail = bare ? smoothstep(f, 0.741, 0.823) * (1 - smoothstep(f, 0.919, 0.985)) : 0
    const crease = bare ? knuckle(proximal - 0.025, 0.011) + knuckle(distal - 0.012, 0.013) : 0
    for (let i = 0; i <= sides; i++) {
      const a = (tau * i) / sides
      const dorsal = thumb ? -1 : 1
      const pad = Math.sin(a) * dorsal
      const ridge =
        1 +
        (bare ? 0.012 : 0.04) * hinge * Math.cos(96 * f + Math.sin(a) * 2) -
        0.065 * crease * Math.max(0, -pad)
      const flat = pad - nail * Math.max(0, pad - 0.69) * 0.86
      const u = flat * dorsal * breadth * ridge
      const v = -Math.cos(a) * breadth * (bare ? 0.918 : 0.94)
      const k = j * (sides + 1) + i
      position.setXYZ(
        k,
        (point.x + out.x * u + across.x * v) * 0.001,
        (point.y + out.y * u + across.y * v) * 0.001,
        (point.z + out.z * u + across.z * v) * 0.001,
      )
      uv.setXY(k, i / sides + (thumb && bare ? 0.46 : 0), 1 - f)
    }
  }
  return bare ? finishSkin(g, sides) : g.computeVertexNormals()
}

const handPose = (open: number, bare: boolean) =>
  mergeGeometries([0, 1, 2, 3, 4].map((i) => fingerShape(i, open, bare)))
function digits(
  bare = false,
  fingers = handPose(0, bare),
  relaxed = handPose(0.5, bare),
  extended = handPose(1, bare),
) {
  fingers.setAttribute('shape', extended.attributes.position)
  fingers.setAttribute('bend', relaxed.attributes.position)
  fingers.setAttribute('track', extended.attributes.normal)
  // The fingertip normals can turn through almost 180° when taking hold.
  // Use the relaxed normals as a halfway pose in the spare colour channel.
  fingers.setAttribute('color', relaxed.attributes.normal)
  return fingers
}
export type HandMaps = { palm: Texture; fingers: Texture }
function barePattern(maps: HandMaps) {
  return { palm: palmShape(true), fingers: digits(true), shell: hide(maps.palm), leather: hide(maps.fingers) }
}
function makePattern(p: Palette) {
  return {
    fingers: digits(),
    bare: undefined as ReturnType<typeof barePattern> | undefined,
    wearing: true,
    switches: [] as (() => void)[],
    palm: palmShape(),
    sleeve: sleeveShape(),
    shell: hide(p.leather),
    leather: hide(p.fingertip),
    yarn: wool(p.yarn),
  }
}

// Walking, fishing and other gestures share vertex buffers and textile maps.
const patterns = new WeakMap<Palette, ReturnType<typeof makePattern>>()
function deform(shader: Shader, uniforms: string, body: string) {
  shader.vertexShader =
    uniforms +
    shader.vertexShader.replace('/*deform*/', body).replace('normal/max(norms', 'adjustedNormal/max(norms')
}
function patternFor(p: Palette) {
  const pattern = patterns.get(p) ?? makePattern(p)
  patterns.set(p, pattern)
  return pattern
}
export const knit = (p: Palette) => patternFor(p).yarn
export function* prepareBareHands(p: Palette, maps: HandMaps) {
  const pattern = patternFor(p)
  if (pattern.bare) return
  const closed = handPose(0, true)
  yield
  const relaxed = handPose(0.5, true)
  yield
  const extended = handPose(1, true)
  yield
  pattern.bare ??= {
    palm: palmShape(true),
    fingers: digits(true, closed, relaxed, extended),
    shell: hide(maps.palm),
    leather: hide(maps.fingers),
  }
}
export function dressHands(p: Palette, maps?: HandMaps) {
  const pattern = patternFor(p)
  if (pattern.wearing === !maps) return
  if (maps) pattern.bare ??= barePattern(maps)
  pattern.wearing = !maps
  for (const apply of pattern.switches) apply()
}
// The same hands without a sweater, for the lake.
export function bareArms(p: Palette): Palette {
  const dressed = patternFor(p)
  const palette = { ...p }
  const arm = new CylinderGeometry(1, 1, 1, 40, 40, true)
  const { position } = arm.attributes
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) + 0.5
    const a = Math.atan2(position.getX(i), position.getZ(i))
    // Narrow at the wrist, fullest a third of the way down, then the elbow.
    const r =
      0.0245 +
      0.016 * smoothstep(h, 0.1, 0.46) -
      0.006 * smoothstep(h, 0.5, 0.86) +
      0.008 * smoothstep(h, 0.86, 1) +
      0.0022 * Math.cos(2 * a) * (1 - smoothstep(h, 0.05, 0.4))
    const radius = h < 0.005 ? 0.02 : r
    position.setXYZ(i, radius * Math.sin(a), h - 0.008, radius * Math.cos(a))
  }
  const flesh = new SurfaceMaterial({ color: '#b97b66', roughness: 0.46 })
  flesh.map = flesh.bumpMap = null
  patterns.set(palette, {
    ...dressed,
    wearing: false,
    switches: [],
    sleeve: arm.computeVertexNormals(),
    yarn: flesh,
  })
  return palette
}
export function hands(parent: Group, p: Palette) {
  const pattern = patternFor(p)
  function build(sign: number) {
    const palm = new Group()
    const leather = pattern.leather.clone()
    const curl = { value: new Vector4() },
      loopGrip = { value: 0 },
      thumb = { value: 0 }
    const flex = new Quaternion()
    const cuff = pattern.shell.clone()
    const taper = { value: 1 }
    const sweep = { value: new Vector3() }
    const wire = { value: 0 }
    const reachDepth = { value: 0 }
    const exposedSkin = { value: false }
    const yarn = pattern.yarn.clone()
    yarn.roughnessMap = yarn.map
    for (const m of [leather, cuff, yarn]) m.lightingModel = handLight
    // Keep one linked program for both gloves, the forearms and all rigs.
    for (const [part, material] of [leather, cuff, yarn].entries())
      material.customize = (shader) => {
        Object.assign(shader.uniforms, {
          exposedSkin,
          part: { value: part },
          curl,
          loopGrip,
          thumb,
          flex: { value: flex },
          taper,
          sweep,
          wire,
          reachDepth,
        })
        deform(
          shader,
          `
        uniform vec4 curl;
        uniform int part;
        uniform float reachDepth;
        uniform float taper,wire;
        uniform vec3 sweep;
        uniform vec4 flex;
        vec3 swivel(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
        uniform float loopGrip;
        uniform float thumb;
        layout(location=9) in vec3 bend;
        layout(location=10) in vec3 shape;
        layout(location=11) in vec3 track;
      `,
          `
        vec3 adjustedNormal=normal;
        if(part==0){
        // A quadratic path keeps the fingertips outside the palm mid-reach.
        int finger=gl_VertexID/${pattern.fingers.attributes.position.count / 5};
        float f=clamp(finger==4 ? thumb : curl[min(3,finger)],0.,1.);
        transformed=mix(position,shape,f)+4.*f*(1.-f)*(bend-.5*(position+shape));
        // The middle two fingers enter the loop. The thumb rests across
        // the top weld while the little finger supports the lower curve.
        float pad=loopGrip*smoothstep(.32,.97,1.-uv.y);
        // Offsets fitted against the 35 mm loop with 7.4 mm section.
        // Pad compression at rest is 0.6 to 2.7 mm for both outfits.
        vec3 contact = finger==4?vec3(.003,0.,-.0015):
          finger==0?vec3(.002,.002,.011):
          finger==3?vec3(.0015,-.0025,.003):
          finger==1?vec3(-.007,-.003,.012):vec3(-.0075,.003,.010);
        transformed+=pad*contact;
        // A wire bail needs a deeper curl than a carved wooden grip.
        float hook=wire*smoothstep(.29,.77,1.-uv.y);
        transformed.xz*=vec2(1.-.43*hook,1.-.34*hook);
        adjustedNormal=normalize(mix(normal,track,f)+4.*f*(1.-f)*(color-.5*(normal+track)));
        }else if(part==1){
        // Blend wrist rotation below the knuckles.
        vec3 joint=vec3(.042,-.012,.056);
        vec4 q=normalize(mix(vec4(0.,0.,0.,1.),flex,smoothstep(.024,.086,position.z)));
        transformed=joint+swivel(position-joint,q);
        adjustedNormal=swivel(normal,q);
        }else{
        float h=clamp(position.y,0.,1.);
        transformed.xz*=mix(taper,1.,smoothstep(.04,.89,h))*(1.-.109*smoothstep(.12,.65,h));
        transformed.xz+=sweep.xz*(4.*h*h*(1.-h));
        adjustedNormal.y-=dot(normal.xz,sweep.xz)*(8.*h-12.*h*h);
        }
      `,
        )
        // The grab lives at world depth, but the elbow belongs to the
        // player. Ease the sleeve back along the camera rays so the table
        // cannot slice through it. Keep the complete cuff at hand depth.
        shader.vertexShader = shader.vertexShader.replace(
          'worldNormal=vec3(0.,1.,0.);',
          `
          if(part==2)worldSurface=mix(worldSurface,cameraPosition,reachDepth*smoothstep(.024,.66,position.y));
          worldNormal=vec3(0.,1.,0.);
        `,
        )
      }
    const shell = new Mesh(pattern.palm, cuff)
    const fingers = new Mesh(pattern.fingers, leather)
    const sleeve = new Mesh(pattern.sleeve, yarn)
    // Keep the same VAO layout, index count and linked shader for either
    // outfit. Only the skin shape, albedo and relief change at the wrist.
    const dress = () => {
      exposedSkin.value = !pattern.wearing
      const outfit = pattern.wearing ? pattern : pattern.bare!
      fingers.geometry = outfit.fingers
      shell.geometry = outfit.palm
      for (const [material, map] of [
        [leather, outfit.leather.map],
        [cuff, outfit.shell.map],
      ] as const) {
        material.map = material.bumpMap = material.roughnessMap = map
        material.bumpScale = pattern.wearing ? 0.00041 : 0.000175
        material.roughness = pattern.wearing ? 0.56 : 0.49
      }
    }
    pattern.switches.push(dress)
    dress()
    fingers.frustumCulled = false
    shell.receiveShadow = fingers.receiveShadow = sleeve.receiveShadow = true
    palm.add(shell, fingers)
    palm.scale.x = sign
    const armature = new Group()
    armature.add(palm, sleeve)
    parent.add(armature)
    // Use the ordinary downward elbow vector as the pole. Starting at +Y
    // makes a raised wrist spin the entire sleeve near the opposite pole.
    const acrossChest = new Vector3(0, -0.8, 0.6)
    const sleeveBase = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), acrossChest)
    const turn = new Vector3()
    const wrist = new Vector3(),
      arm = new Vector3(),
      elbow = new Vector3()
    const local = new Quaternion(),
      rest = new Quaternion(),
      forward = new Vector3(0, 0, 1)
    const elbowOffset = new Vector3()
    return {
      elbowOffset,
      hide() {
        sleeve.visible = palm.visible = false
      },
      hold(
        point: Point,
        rotation: Point | Quaternion = [0, 0, 0],
        open = 0,
        relax = 0,
        trail = 0,
        depth = 1,
        digit?: ReachKind,
        gripSize = 1.125,
      ) {
        sleeve.visible = palm.visible = true
        armature.scale.setScalar(depth)
        reachDepth.value = 1 - 1 / Math.max(1, depth)
        const radius = Math.min(1, Math.max(0.26, gripSize / (parent.scale.x * depth)))
        taper.value = radius
        palm.scale.set(sign * radius, radius, radius)
        palm.position.set(...point)
        if (rotation instanceof Quaternion)
          palm.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
        else palm.rotation.set(...rotation, 'YXZ')
        // The outer fingers rest closer to the palm and follow the index
        // with a slight delay. All five close together around a handle.
        const f = Math.abs(open)
        const close = 1 - smooth(0.13, 0.84, f)
        // Delayed MCP flexion on the index finger and early flexion at
        // the little finger leave each fingertip a distinct contact time.
        const sequence = f * (1 - Math.min(1, f)) * relax
        const pinchGrip = digit === 'spoon' || digit === 'knob'
        const pointIndex = digit === 'press' ? close : 0
        const loop = digit === 'coffee' ? close : 0
        loopGrip.value = loop
        wire.value =
          close *
          (digit === 'lamp' ? 1 : digit === 'spoon' ? 0.68 : digit === 'water' ? (sign < 0 ? 0.93 : 0.29) : 0)
        const pinch = digit === 'knob' ? close : 0
        curl.value.set(
          f +
            0.119 * relax +
            0.235 * sequence +
            0.65 * trail +
            0.94 * pointIndex +
            0.063 * loop +
            0.046 * pinch,
          f + 0.042 * relax + 0.14 * trail + 0.012 * pinch,
          f - 0.058 * relax - 0.148 * sequence - 0.33 * trail + 0.037 * loop + 0.076 * pinch,
          f -
            0.144 * relax -
            0.32 * sequence -
            0.84 * trail +
            0.091 * loop +
            0.169 * pinch +
            (pinchGrip ? 0.081 * close : 0),
        )
        thumb.value = f - 0.19 * relax + 0.251 * sequence + 0.96 * trail + 0.07 * loop + 0.047 * pinch
        // Around a lever, the thumb presses against the underside of the
        // bar instead of wrapping past the pads of the other fingers.
        if (digit === 'lever') thumb.value += 0.194 * close
        const q = palm.quaternion
        wrist
          .set(sign * 0.042, -0.015, 0.09)
          .multiplyScalar(radius)
          .applyQuaternion(q)
          .add(palm.position)
        // Keep the elbow below the hand during a lift. Sliding the elbow
        // above the wrist made reaching arms enter from the top corners.
        elbow.copy(elbowJoint(wrist, sign, elbowOffset))
        // A higher lift opens the elbow away from the ribs, particularly
        // when both arms reach over a table rather than down at a drawer.
        const raised = smooth(-0.27, 0.13, wrist.y) * smooth(1, 2.6, depth)
        elbow.x += sign * 0.148 * raised
        elbow.z += 0.048 * raised
        local.set(-q.x, -q.y, -q.z, q.w)
        arm.copy(elbow).sub(wrist).normalize().applyQuaternion(local)
        arm.x *= sign
        local.setFromUnitVectors(forward, arm)
        const bend = 2 * Math.acos(Math.min(1, Math.abs(local.w)))
        flex.slerpQuaternions(rest, local, Math.min(0.71, 0.956 / Math.max(0.01, bend)))
        wrist.set(0, -0.003, 0.034).applyQuaternion(flex)
        wrist
          .set(sign * (wrist.x + 0.042), wrist.y - 0.012, wrist.z + 0.056)
          .multiplyScalar(radius)
          .applyQuaternion(q)
          .add(palm.position)
        sleeve.position.copy(wrist)
        arm.copy(elbow).sub(wrist)
        sleeve.scale.y = Math.max(0.24, arm.length() + 0.04)
        const basis = local.setFromUnitVectors(acrossChest, arm.normalize())
        sleeve.quaternion.product(basis, sleeveBase)
        // Distribute pronation down the forearm while keeping the cuff
        // stable when a tool spins about its own shaft.
        turn.set(0, 1, 0).applyQuaternion(q)
        sleeve.rotateY(sign * half + 0.29 * turn.x - 0.15 * turn.z)
        const orientation = sleeve.quaternion
        local.set(-orientation.x, -orientation.y, -orientation.z, orientation.w)
        sweep.value.set(sign * (0.027 + 0.029 * raised), -0.015, 0.018).applyQuaternion(local)
      },
    }
  }
  return { left: build(-1), right: build(1) }
}

// A single camera-relative rig for interactions with objects that remain in
// the world. The contact can move every frame, including a swinging door
// or a mug travelling between the table and the ordinary carrying pose.
export function reachingHand(camera: PerspectiveCamera, p: Palette) {
  const rig = new Group()
  rig.scale.setScalar(0.43)
  camera.add(rig)
  const { left, right } = hands(rig, p)
  rig.traverse((n) => n.layers.set(1))
  rig.visible = false
  const idle = new Quaternion(),
    pose = new Quaternion(),
    rotation = new Quaternion()
  const axis = new Vector3(),
    local = new Quaternion(),
    inverse = new Quaternion()
  const angle = new Euler(0, 0, 0, 'YXZ')
  const offset = new Vector3()
  // The hand that took a door handle keeps it.
  let nearer = 1
  return (
    target?: Point,
    progress = 0,
    kind: ReachKind = 'knob',
    yaw = 0,
    scale = 1,
    pitch = 0,
    roll = 0,
    attitude?: Quaternion,
    quantity = 0,
  ) => {
    rig.visible = false
    if (!target) return
    const phase = contactPhase(progress)
    rig.visible = phase.amount > 0
    if (!rig.visible) return
    left.hide()
    right.hide()
    const horizontal = kind === 'water' || kind === 'lamp' || kind === 'lever'
    const small = kind === 'press' || kind === 'knob'
    const object = attitude ?? new Quaternion().fromEuler(angle.set(pitch, yaw, roll))
    const cam = camera.quaternion
    inverse.set(-cam.x, -cam.y, -cam.z, cam.w)
    local.product(inverse, object)
    axis.set(1, 0, 0).applyQuaternion(local)
    const relativeYaw = Math.atan2(-axis.z, axis.x)
    // The ends of a billet are interchangeable. The nearer right-hand
    // end should stay in the right hand, even when viewed from behind.
    const swap = kind === 'wood' && Math.cos(relativeYaw) < 0
    if (kind === 'lever' && progress < 0.25) nearer = rig.worldToLocal(offset.set(...target)).x < 0 ? -1 : 1
    for (const side of [-1, 1]) {
      const support = kind === 'water' && side < 0 && loaded(quantity)
      if (!support && kind !== 'wood' && side !== (kind === 'lamp' ? -1 : kind === 'lever' ? nearer : 1)) continue
      const { amount, arc, close, spread, delay } = support
        ? contactPhase(
            progress - 0.038 * (1 - smooth(0.19, 0.4, progress)) + 0.043 * smooth(0.73, 0.93, progress),
          )
        : phase
      const hand = side === 1 ? right : left
      const world = contactPoint(target, kind, yaw, scale, swap ? -side : side, pitch, roll, object)
      const grip = rig.worldToLocal(world)
      if (grip.z > -0.09 || Math.abs(grip.x / grip.z) > 1.55 || Math.abs(grip.y / grip.z) > 1.12) continue
      const retreat = progress > 0.72
      const mass = handLoad(kind, quantity)
      const path = approachGrip(grip, side, amount, retreat, mass)
      if (support) {
        rotation.slerpQuaternions(idle, braceRotation(local), 1)
      } else if (kind === 'lamp') {
        rotation.slerpQuaternions(idle, lampRotation(local), 1)
      } else if (horizontal) {
        rotation.slerpQuaternions(idle, alignGrip(axis, side * 1.47), 1)
      } else if (kind === 'spoon') {
        // Keep the finger curl perpendicular to the slant of the handle.
        axis.set(0.07, 0.23, 0.142).applyQuaternion(local)
        rotation.slerpQuaternions(idle, alignGrip(axis, -0.18), 1)
      } else if (kind === 'coffee') {
        rotation.product(local, mugGrip)
      } else if (kind === 'wood') {
        rotation.fromEuler(
          angle.set(0.26 + pitch, Math.atan(Math.tan(relativeYaw)) + 0.18 * side, roll - side * 1.36),
        )
      } else {
        rotation.fromEuler(
          angle.set(-0.045, -0.226 + (0.26 * grip.x) / -grip.z, kind === 'knob' ? 0.45 : 0.82),
        )
      }
      // Lead the grasp with a slight opening of the thumb side. Rotate
      // back on a different path once the fingers have released.
      idle.fromEuler(
        angle.set(-0.28 + 0.225 * arc, side * (retreat ? 0.24 : -0.11), side * (0.45 + 0.32 * mass)),
      )
      pose.slerpQuaternions(idle, rotation, smooth(0, 0.914, amount))
      const extended = smooth(1, 2.9, path.depth)
      const openShoulder = kind === 'lamp' ? 0.187 : 0.089
      hand.elbowOffset.set(
        side * (0.086 * arc + (0.032 + openShoulder * extended) * amount),
        -0.027 * arc - 0.041 * mass * close,
        -0.062 * arc + 0.028 * mass * close,
      )
      const point = path.point
      if (small) {
        offset.set(...((kind === 'press' ? [0.005, -0.04, 0.106] : [0.006, -0.005, 0.009]) as Point))
        point.add(
          offset.applyQuaternion(pose).multiplyScalar(amount * Math.min(1, 1 / (path.depth * rig.scale.x))),
        )
      }
      const closed =
        kind === 'wood'
          ? 0.47
          : kind === 'coffee'
            ? 0.048
            : kind === 'knob'
              ? 0.108
              : kind === 'press'
                ? 0.095
                : 0.018
      hand.hold(
        point.toArray(),
        pose,
        spread + closed * close,
        0.54 * (1 - close) + 0.174 * close,
        delay,
        path.depth,
        kind,
        kind === 'coffee' || kind === 'water' || kind === 'spoon' ? scale : undefined,
      )
    }
  }
}
