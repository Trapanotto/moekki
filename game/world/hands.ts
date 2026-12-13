import {
  CatmullRomCurve3,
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
  lampRotation,
  contactPhase,
  contactPoint,
  elbowJoint,
  mugGrip,
  type ReachKind,
} from './grasp.ts'
import { smooth } from '../gesture.ts'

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
    const side = round(Math.sin(a)),
      h = -round(Math.cos(a))
    const wrist = bare ? smoothstep(z, 31, 81) : 0
    const y = cy + span * h * (bare ? 0.914 - 0.107 * wrist : 1)
    const back = Math.max(side, 0)
    const knuckles =
      Math.cos(((y - 12) * tau) / 23) * 2.3 * smoothstep(-z, -13, 18) * smoothstep(thickness, 0, 10)
    const tuck = Math.exp(-(((z - 55 + 9 * h) / 14) ** 2))
    const fold = thickness
      ? Math.sin(z * 0.41 + 3.2 * h) * (1.28 + 1.65 * tuck) + Math.cos(9 * a + 0.19 * z)
      : 0
    const pad = Math.exp(-((y - 19) ** 2 + (z - 38) ** 2) / 630) * 15
    // The tendons fan out from the wrist into four separate knuckles.
    const fan = (y - 9 + 7 * wrist) / (1 - 0.5 * wrist)
    const ridge = fan - Math.round(fan / 23) * 23
    const tendon = bare ? 1.61 * Math.exp(-(ridge ** 2) / 14 - ((z - 24) / 33) ** 2) : 0
    const x =
      cx +
      side * (thickness * (bare ? 0.77 - 0.08 * wrist : 1) + fold * (bare ? 0.16 : 1)) +
      back * (knuckles + tendon) +
      Math.min(side, 0) * pad
    position.setXYZ(i, x / 1000, y / 1000, (z + Math.min(0, y) * Math.min(0, z) * 0.011) / 1000)
    uv.setY(i, (z + 28) / 138)
  }
  return g.computeVertexNormals()
}

// A sleeve of leather follows each phalanx, with a wider knuckle, a pair of
// compression folds at each joint, and a rounded, slightly flattened pad.
export function fingerShape(index: number, open: number, bare = false) {
  const thumb = index === 4
  const y = [35, 12, -11, -32, 0][index]
  const r = (bare ? [10.3, 10.55, 9.72, 8.59, 12.82] : [12.25, 12.15, 11.6, 10.5, 15.3])[index]
  const length = [0.96, 1.06, 1, 0.89, 1][index]
  const closed: Point[] = thumb
    ? [
        [30, 13, 59],
        [14, 22, 47],
        [-2, 34, 38],
        [-20, 42, 33],
        [-34, 43, 23],
        [-42, 41, 12],
      ]
    : [
        [45, 0, 1],
        [36, 0, -19],
        [16, 0, -31],
        [-4, 0, -31],
        [-22, 0, -23],
        [-29, 0, -5],
        [-26, 0, 13],
      ]
  const extended: Point[] = thumb
    ? [
        [30, 13, 59],
        [16, 27, 46],
        [9, 43, 34],
        [4, 56, 17],
        [-1, 62, 0],
        [-7, 64, -16],
      ]
    : [
        [45, 0, 1],
        [42, 0, -19],
        [38, 0, -41],
        [31, 0, -61],
        [21, 0, -79],
        [9, 0, -94],
        [-5, 0, -105],
      ]
  const curve = new CatmullRomCurve3(
    closed.map((p, j) => {
      const point = new Vector3(...p).lerp(new Vector3(...extended[j]), open)
      if (thumb && bare && j === 0) {
        point.x += 5
        point.y -= 4
      }
      if (!thumb) {
        const t = j / (closed.length - 1)
        point.x = 40 + (point.x - 40) * length - 42 * open * (1 - open) * t
        point.y = y + (1.3 - index) * (open * 6 - 1.4) * t
        point.z = point.z * length + 2 * index - 68 * open * (1 - open) * t * t
        if (bare) {
          point.y *= 0.914
          point.x += 1.9 * t * (1 - open)
        }
      }
      return point
    }),
  )
  const rings = 40,
    sides = 22
  const g = new CylinderGeometry(1, 1, 1, sides, rings, true)
  const { position, uv } = g.attributes
  for (let j = 0; j <= rings; j++) {
    const f = j / rings
    const point = curve.getPointAt(f)
    const dir = curve.getTangentAt(f)
    const out = dir
      .clone()
      .cross(new Vector3(0, 1, 0))
      .normalize()
    const across = out.clone().cross(dir).normalize()
    const tip = Math.max(0, (f - 0.883) / 0.117)
    const belly = Math.sqrt(Math.max(0, 1 - tip * tip))
    const knuckle = (x: number) => Math.exp(-(((f - x) / 0.058) ** 2))
    const ridge = knuckle(0.37) + knuckle(0.64)
    const web = bare && !thumb ? 0.131 * (1 - smoothstep(f, 0.04, 0.292)) : 0
    const breadth = r * (1.099 + web - 0.23 * f + 0.086 * ridge + 0.058 * knuckle(0.84)) * belly
    for (let i = 0; i <= sides; i++) {
      const a = (tau * i) / sides
      const nail = bare ? smoothstep(f, 0.742, 0.814) : 0
      const crease = 1 + (bare ? 0.016 : 0.04) * ridge * Math.cos(96 * f + Math.sin(a) * 2)
      const pad = Math.sin(a)
      const dorsal = thumb ? -1 : 1
      const flat = pad - dorsal * nail * Math.max(0, dorsal * pad - 0.74) * 0.91
      const v = point
        .clone()
        .add(out.clone().multiplyScalar(flat * breadth * crease))
        .add(across.clone().multiplyScalar(-Math.cos(a) * breadth * 0.94))
      const k = j * (sides + 1) + i
      position.setXYZ(k, v.x / 1000, v.y / 1000, v.z / 1000)
      uv.setXY(k, i / sides + (thumb && bare ? 0.46 : 0), 1 - f)
    }
  }
  return g.computeVertexNormals()
}

function digits(bare = false) {
  const shape = (open: number) => mergeGeometries([0, 1, 2, 3, 4].map((i) => fingerShape(i, open, bare)))
  const fingers = shape(0),
    relaxed = shape(0.5),
    extended = shape(1)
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
export function dressHands(p: Palette, maps?: HandMaps) {
  const pattern = patternFor(p)
  if (pattern.wearing === !maps) return
  if (maps) pattern.bare ??= barePattern(maps)
  pattern.wearing = !maps
  for (const apply of pattern.switches) apply()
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
    const yarn = pattern.yarn.clone()
    yarn.roughnessMap = yarn.map
    // Keep one linked program for both gloves, the forearms and all rigs.
    for (const [part, material] of [leather, cuff, yarn].entries())
      material.customize = (shader) => {
        Object.assign(shader.uniforms, {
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
        vec3 contact = finger==4?vec3(.009,.007,.006):
          finger==0?vec3(.004,.007,.003):
          finger==3?vec3(.003,-.006,.002):vec3(.001,0.,.014);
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
    const up = new Vector3(0, 1, 0)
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
        const pointIndex = digit === 'press' ? close : 0
        const loop = digit === 'coffee' ? close : 0
        loopGrip.value = loop
        wire.value =
          close *
          (digit === 'lamp' ? 1 : digit === 'spoon' ? 0.68 : digit === 'water' ? (sign < 0 ? 0.93 : 0.29) : 0)
        const pinch = digit === 'knob' ? close : 0
        curl.value.set(
          f + 0.119 * relax + 0.65 * trail + 0.94 * pointIndex + 0.063 * loop + 0.046 * pinch,
          f + 0.042 * relax + 0.14 * trail + 0.012 * pinch,
          f - 0.058 * relax - 0.33 * trail + 0.037 * loop + 0.076 * pinch,
          f - 0.144 * relax - 0.84 * trail + 0.091 * loop + 0.169 * pinch,
        )
        thumb.value = f - 0.19 * relax + 0.96 * trail + 0.07 * loop + 0.047 * pinch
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
        sleeve.quaternion.setFromUnitVectors(up, arm.normalize())
        sleeve.rotateY(sign * half)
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
    for (const side of [-1, 1]) {
      const support = kind === 'water' && side < 0 && loaded(quantity)
      if (!support && kind !== 'wood' && side !== (kind === 'lamp' ? -1 : 1)) continue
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
      const path = approachGrip(grip, side, amount, retreat)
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
      pose.slerpQuaternions(idle, rotation, smooth(0, 0.86, amount))
      const extended = smooth(1, 2.9, path.depth)
      const openShoulder = kind === 'lamp' ? 0.187 : 0.089
      hand.elbowOffset.set(
        side * (0.086 * arc + (0.032 + openShoulder * extended) * amount),
        -0.027 * arc,
        -0.062 * arc,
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
