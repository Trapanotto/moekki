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
import { half, painted, sequence, tau, type Palette } from './kit.ts'
import type { Point } from '../grounds.ts'
import { alignGrip, approachGrip, contactPhase, contactPoint, elbowJoint, type ReachKind } from './grasp.ts'
import { smooth } from '../gesture.ts'

// The cuff, pattern and plain stocking stitch share one continuous knit.
// Rows run around the arm. Both sides of each loop pick up light from above.
function wool() {
  const rnd = sequence(928)
  const map = painted(1024, 1024, (c) => {
    c.fillStyle = '#232e39'
    c.fillRect(0, 0, 1024, 1024)
    c.lineCap = 'round'
    for (let row = -1; row <= 116; row++) {
      for (let col = -1; col <= 96; col++) {
        const dx = Math.abs((col % 16) - 8)
        const y = Math.abs(row - 22)
        const cross = y < 6 && (y === dx || (y < 4 && dx === 0) || (y === 0 && dx < 4))
        const motif = cross || dx + y === 7 || dx + y === 6 || (y === 4 && (dx === 8 || dx === 0))
        const snow = y === 9 || y === 12 || motif || (y === 16 && dx % 4 === 0)
        const berry = y === 10 || y === 11 || (y < 2 && dx > 6)
        const base = snow ? [228, 211, 183] : berry ? [167, 70, 46] : [65, 84, 96]
        const rib = row < 8 ? (col % 2 === 0 ? 0.85 : 0.6) : 1
        const u = (col * 1024) / 96 + 0.36 * Math.sin(row * 0.53 + col)
        const v = (row * 1024) / 115 + rnd() * 0.7
        const tint = rib * (0.88 + rnd() * 0.21)
        for (const sign of [-1, 1]) {
          const start = u + sign * (4.24 + rnd() * 0.61)
          for (let k = 0; k < 3; k++) {
            const shade = tint * (0.47 + k * 0.35)
            c.lineWidth = 6.5 - k * 2.3
            c.strokeStyle = 'rgb(' + base.map((n) => Math.round(shade * n)).join(',') + ')'
            c.beginPath()
            c.moveTo(start, v - 1 - k * 0.5)
            c.bezierCurveTo(start + sign, v + 2, u + sign * 1.7, v + 4, u + sign, v + 8 - k * 0.5)
            c.stroke()
          }
        }
      }
    }
    const image = c.getImageData(0, 0, 1024, 1024)
    for (let i = 0; i < image.data.length; i += 4) {
      const fuzz = 0.84 + 0.32 * rnd()
      for (let j = i; j < i + 3; j++) image.data[j] *= fuzz
    }
    c.putImageData(image, 0, 0)
  })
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
      0.027 * smoothstep(h, 0.081, 0.34) +
      0.006 * smoothstep(h, 0.38, 0.74) +
      0.003 * Math.cos(h * 54 - 1.7) * (1 - gather) +
      gather * (0.0042 * fold + 0.0024 * twist + 0.0024 * Math.cos(3 * a + 11 * h))
    // Roll the first row inward to close the join even at steep wrist angles.
    const radius = h < 0.005 ? 0.024 : r
    position.setXYZ(i, radius * Math.sin(a), h - 0.008 + 0.006 * Math.sin(3 * a + h), radius * Math.cos(a))
    uv.setY(i, 1 - h)
  }
  return g.computeVertexNormals()
}

// Two-dimensional cutting patterns for the back, palm and finger gussets.
// Seams and holes are in the relief map too, so they follow every bend.
function hide(finger: boolean) {
  const rnd = sequence(4543)
  const w = finger ? 384 : 1024,
    h = 512
  const map = painted(w, h, (c) => {
    c.fillStyle = '#c28049'
    c.fillRect(0, 0, w, h)
    function panel(outline: string, fill?: string, thread = '#f3c88d') {
      const path = new Path2D(outline)
      c.save()
      if (fill) {
        c.fillStyle = fill
        c.fill(path)
      }
      c.lineJoin = c.lineCap = 'round'
      c.strokeStyle = '#51271146'
      c.lineWidth = 17
      c.stroke(path)
      c.strokeStyle = '#4b2416'
      c.lineWidth = 8
      c.stroke(path)
      c.translate(3, 3)
      c.lineWidth = 4
      c.strokeStyle = '#f8be7a'
      c.stroke(path)
      c.translate(8, 6)
      c.lineWidth = 6
      c.strokeStyle = '#552712'
      c.setLineDash([11, 10])
      c.stroke(path)
      c.strokeStyle = thread
      c.lineWidth = 3.8
      c.setLineDash([10, 11])
      c.stroke(path)
      c.restore()
    }
    // A soft shadow inside a compressed fold and a worn, raised lip. The
    // irregular taper keeps the creases separate from the stitched seams.
    function crease(x: number, y: number, dx: number, dy: number, depth: number) {
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(dy, dx))
      const length = Math.hypot(dx, dy)
      for (const [i, shade] of ['#4929162c', '#57261675', '#ffe0b267'].entries()) {
        const fade = c.createLinearGradient(0, 0, length, 0)
        fade.addColorStop(0, '#62301a00')
        fade.addColorStop(0.53, shade)
        fade.addColorStop(1, '#62301a00')
        c.strokeStyle = fade
        c.lineWidth = [13, 4, 3.1][i]
        if (i === 2) c.translate(0, 3)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(length * 0.37, depth, length * 0.65, depth * 0.29, length, 0)
        c.stroke()
      }
      c.restore()
    }
    if (finger) {
      panel('M15 -10 Q22 205 19 327 Q22 495 100 501 Q181 485 177 327 L175 -10', '#b9733d')
      panel('M212 -10 L210 340 Q219 471 289 485 Q360 469 366 335 L369 -10', '#a95f31')
      for (const y of [177, 194, 204, 316, 329])
        for (const x of [26, 218]) crease(x + rnd() * 27, y, 96 + 36 * rnd(), rnd() * 24 - 12, 22 * rnd())
    } else {
      // Three narrow darts run toward the knuckles. The palm reinforcement
      // borders the thumb web and wraps over the heel of the hand.
      panel('M5 -22 Q73 283 22 560 M506 -22 Q464 236 518 560')
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 7; i++)
          crease(
            253 + sign * (135 + 57 * rnd()),
            149 + i * 29,
            sign * (-96 - 41 * rnd()),
            73 * rnd() - 36,
            22 * rnd() - 11,
          )
        for (let i = 0; i < 3; i++)
          crease(
            267 + sign * (134 + 38 * rnd()),
            342 + i * 16,
            sign * (-83 - 50 * rnd()),
            46 + rnd() * 24,
            19,
          )
      }
      for (let i = 0; i < 4; i++) crease(74 + i * 102, 414, 91, 16 * rnd() - 8, 20)
      for (const x of [182, 254, 326])
        panel('M' + x + ' 148 q' + (x - 254) * 0.58 + ' 122 ' + (x - 254) * 0.26 + ' 233')
      panel('M559 36 C559 184 657 104 694 263 C735 400 873 345 923 211 L957 34 Z', '#a86235')
      panel('M569 421 Q752 342 820 422 T1001 427')
      panel('M-28 52 Q239 97 512 66 T1052 54 L1052 123 Q771 142 512 123 T-28 122 Z', '#734329')
      panel('M113 76 Q87 109 113 136 L310 128 Q352 90 305 76 Z', '#8e512b')
      const brass = c.createRadialGradient(141, 98, 1, 146, 105, 17)
      brass.addColorStop(0, '#ffddb1')
      brass.addColorStop(0.7, '#b88845')
      brass.addColorStop(1, '#46301c')
      c.fillStyle = brass
      c.beginPath()
      c.arc(146, 105, 17, 0, tau)
      c.fill()
    }
    // Contact shading stays inside the crease between the finger stalls
    // and the palm, even when a light is directly under the glove.
    const shade = c.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, finger ? '#421d11a0' : '#311912c7')
    shade.addColorStop(0.14, '#371e1100')
    shade.addColorStop(0.78, '#371e1100')
    shade.addColorStop(1, finger ? '#371e1100' : '#381c0fa1')
    c.fillStyle = shade
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < w * 6; i++) {
      c.fillStyle = rnd() > 0.5 ? '#ffdfbd12' : '#54251315'
      c.beginPath()
      c.ellipse(rnd() * w, rnd() * h, 1 + 6 * rnd(), 0.8 + rnd(), 2.8 * rnd(), 0, tau)
      c.fill()
    }
    const image = c.getImageData(0, 0, w, h)
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 0.88 + 0.22 * rnd()
      for (let j = i; j < i + 3; j++) image.data[j] *= v
    }
    c.putImageData(image, 0, 0)
  })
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
function palmShape() {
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
    const y = cy + span * h
    const back = Math.max(side, 0)
    const knuckles =
      Math.cos(((y - 12) * tau) / 23) * 2.3 * smoothstep(-z, -13, 18) * smoothstep(thickness, 0, 10)
    const tuck = Math.exp(-(((z - 55 + 9 * h) / 14) ** 2))
    const fold = thickness
      ? Math.sin(z * 0.41 + 3.2 * h) * (1.28 + 1.65 * tuck) + Math.cos(9 * a + 0.19 * z)
      : 0
    const pad = Math.exp(-((y - 19) ** 2 + (z - 38) ** 2) / 630) * 15
    const x = cx + side * (thickness + fold) + back * knuckles + Math.min(side, 0) * pad
    position.setXYZ(i, x / 1000, y / 1000, (z + Math.min(0, y) * Math.min(0, z) * 0.011) / 1000)
    uv.setY(i, (z + 28) / 138)
  }
  return g.computeVertexNormals()
}

// A sleeve of leather follows each phalanx, with a wider knuckle, a pair of
// compression folds at each joint, and a rounded, slightly flattened pad.
function fingerShape(index: number, open: number) {
  const thumb = index === 4
  const y = [35, 12, -11, -32, 0][index]
  const r = [12.25, 12.15, 11.6, 10.5, 15.3][index]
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
      if (!thumb) {
        const t = j / (closed.length - 1)
        point.x = 40 + (point.x - 40) * length - 42 * open * (1 - open) * t
        point.y = y + (1.3 - index) * (open * 6 - 1.4) * t
        point.z = point.z * length + 2 * index - 68 * open * (1 - open) * t * t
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
    const breadth = r * (1.099 - 0.23 * f + 0.086 * ridge + 0.058 * knuckle(0.84)) * belly
    for (let i = 0; i <= sides; i++) {
      const a = (tau * i) / sides
      const crease = 1 + 0.04 * ridge * Math.cos(96 * f + Math.sin(a) * 2)
      const v = point
        .clone()
        .add(out.clone().multiplyScalar(Math.sin(a) * breadth * crease))
        .add(across.clone().multiplyScalar(-Math.cos(a) * breadth * 0.94))
      const k = j * (sides + 1) + i
      position.setXYZ(k, v.x / 1000, v.y / 1000, v.z / 1000)
      uv.setY(k, 1 - f)
    }
  }
  return g.computeVertexNormals()
}

function makePattern() {
  const shape = (open: number) => mergeGeometries([0, 1, 2, 3, 4].map((i) => fingerShape(i, open)))
  const fingers = shape(0),
    relaxed = shape(0.5),
    extended = shape(1)
  fingers.setAttribute('shape', extended.attributes.position)
  fingers.setAttribute('bend', relaxed.attributes.position)
  fingers.setAttribute('track', extended.attributes.normal)
  // The fingertip normals can turn through almost 180° when taking hold.
  // Use the relaxed normals as a halfway pose in the spare colour channel.
  fingers.setAttribute('color', relaxed.attributes.normal)
  return {
    fingers,
    palm: palmShape(),
    sleeve: sleeveShape(),
    shell: hide(false),
    leather: hide(true),
    yarn: wool(),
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
  const pattern = patterns.get(p) ?? makePattern()
  patterns.set(p, pattern)
  return pattern
}
export const knit = (p: Palette) => patternFor(p).yarn
export function hands(parent: Group, p: Palette) {
  const pattern = patternFor(p)
  function build(sign: number) {
    const palm = new Group()
    const leather = pattern.leather.clone()
    const curl = { value: new Vector4() },
      thumb = { value: 0 }
    leather.customize = (shader) => {
      shader.uniforms.curl = curl
      shader.uniforms.thumb = thumb
      deform(
        shader,
        `
        uniform vec4 curl;
        uniform float thumb;
        layout(location=9) in vec3 bend;
        layout(location=10) in vec3 shape;
        layout(location=11) in vec3 track;
      `,
        `
        // A quadratic path keeps the fingertips outside the palm mid-reach.
        int finger=gl_VertexID/${pattern.fingers.attributes.position.count / 5};
        float f=clamp(finger==4 ? thumb : curl[min(3,finger)],0.,1.);
        transformed=mix(position,shape,f)+4.*f*(1.-f)*(bend-.5*(position+shape));
        vec3 adjustedNormal=normalize(mix(normal,track,f)+4.*f*(1.-f)*(color-.5*(normal+track)));
      `,
      )
    }
    // When the hand turns about a handle the cuff stays on the forearm.
    // Blend the wrist rotation into the heel of the palm, below the darts.
    const flex = new Quaternion()
    const cuff = pattern.shell.clone()
    cuff.customize = (shader) => {
      shader.uniforms.flex = { value: flex }
      deform(
        shader,
        `
        uniform vec4 flex;
        vec3 swivel(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
      `,
        `
        vec3 joint=vec3(.042,-.012,.056);
        vec4 q=normalize(mix(vec4(0.,0.,0.,1.),flex,smoothstep(.024,.086,position.z)));
        transformed=joint+swivel(position-joint,q);
        vec3 adjustedNormal=swivel(normal,q);
      `,
      )
    }
    const shell = new Mesh(pattern.palm, cuff)
    const fingers = new Mesh(pattern.fingers, leather)
    // Scale the cuff with the palm. Keep more volume towards the elbow
    // when reaching to a small distant object in the shared depth buffer.
    const taper = { value: 1 }
    const yarn = pattern.yarn.clone()
    yarn.customize = (shader) => {
      shader.uniforms.taper = taper
      shader.vertexShader =
        'uniform float taper;\n' +
        shader.vertexShader.replace(
          '/*deform*/',
          'transformed.xz*=mix(taper,1.,smoothstep(.04,.89,position.y));',
        )
    }
    const sleeve = new Mesh(pattern.sleeve, yarn)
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
      ) {
        sleeve.visible = palm.visible = true
        armature.scale.setScalar(depth)
        const radius = Math.min(1, Math.max(0.55, 1.125 / (parent.scale.x * depth)))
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
        const pinch = digit === 'knob' ? close : 0
        curl.value.set(
          f + 0.119 * relax + 0.65 * trail + 0.94 * pointIndex + 0.094 * loop + 0.046 * pinch,
          f + 0.042 * relax + 0.14 * trail + 0.012 * pinch,
          f - 0.058 * relax - 0.33 * trail + 0.037 * loop + 0.076 * pinch,
          f - 0.144 * relax - 0.84 * trail + 0.184 * loop + 0.169 * pinch,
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
    direction = new Vector3(),
    origin = new Vector3()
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
  ) => {
    rig.visible = false
    if (!target) return
    const phase = contactPhase(progress)
    rig.visible = phase.amount > 0
    if (!rig.visible) return
    left.hide()
    right.hide()
    const { amount, arc, close, spread, delay } = phase
    const horizontal = kind === 'water' || kind === 'lamp' || kind === 'lever'
    const small = kind === 'press' || kind === 'knob'
    if (horizontal) {
      rig.worldToLocal(origin.set(...target))
      direction.set(1, 0, 0).applyQuaternion(rotation.fromEuler(angle.set(pitch, yaw, roll)))
      rig
        .worldToLocal(axis.copy(direction).add(offset.set(...target)))
        .sub(origin)
        .normalize()
    }
    const relativeYaw = Math.atan2(Math.sin(yaw - camera.rotation.y), Math.cos(yaw - camera.rotation.y))
    // The ends of a billet are interchangeable. The nearer right-hand
    // end should stay in the right hand, even when viewed from behind.
    const swap = kind === 'wood' && Math.cos(relativeYaw) < 0
    for (const side of [-1, 1]) {
      if (kind !== 'wood' && side !== (kind === 'lamp' ? -1 : 1)) continue
      const hand = side === 1 ? right : left
      const world = contactPoint(target, kind, yaw, scale, swap ? -side : side, pitch, roll)
      const grip = rig.worldToLocal(world)
      if (grip.z > -0.09 || Math.abs(grip.x / grip.z) > 1.55 || Math.abs(grip.y / grip.z) > 1.12) continue
      const retreat = progress > 0.72
      const path = approachGrip(grip, side, amount, retreat)
      if (horizontal) {
        rotation.slerpQuaternions(idle, alignGrip(axis, side * 1.5), 1)
      } else if (kind === 'coffee') {
        rotation.fromEuler(angle.set(0.085, Math.max(-1.14, Math.min(0.64, relativeYaw - 0.27)), 0))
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
      hand.elbowOffset.set(side * (0.081 * arc + 0.074 * amount), -0.027 * arc, -0.057 * amount)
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
        0.54 * (1 - close) + 0.12 * close,
        delay,
        path.depth,
        kind,
      )
    }
  }
}
