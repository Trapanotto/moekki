// Ready-made people: skin, hair and clothes from the Microsoft Rocketbox
// library. One file per person, moved by eighteen bones. Arms and legs are
// not animated by hand: hands and feet get a goal, the rest is worked out.
import { BufferAttribute, DoubleSide, Geometry, Mesh, SurfaceMaterial, Texture, Vector4 } from '../engine/index.ts'

export type V = [number, number, number]
type Meta = {
  eyes: V[]
  joints: V[]
  // Left, right, back, front and top of the head, in metres.
  skull: [number, number, number, number, number]
  skin: V
  hair: V
  cloth: V
  loose: V
  // The lower edge of the jacket or coat.
  hem: number
  relief: [number, number]
  parts: { name: string; kind: 'i16' | 'u16' | 'u32'; size: number; scale: number; at: number; count: number }[]
  pictures: Record<string, [number, number]>
}
type Channels = Record<string, Float32Array | Uint32Array>
export type Model = { meta: Meta; shapes: Record<string, Channels>; pictures: Record<string, Texture> }
export const bone = { hips: 0, chest: 1, neck: 2, head: 3, eyeR: 4, eyeL: 5, armR: 6, foreR: 7, handR: 8, armL: 9, foreL: 10, handL: 11, thighR: 12, calfR: 13, footR: 14, thighL: 15, calfL: 16, footL: 17 }
const bones = 18

async function load(name: string): Promise<Model> {
  const embedded = document.getElementById('embedded-maps')?.textContent
  const res = await fetch(embedded ? JSON.parse(embedded)['people/' + name] : import.meta.env.BASE_URL + 'people/' + name + '.bin')
  if (!res.ok || !res.body) throw Error('Missing person ' + name)
  const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const long = new DataView(buffer).getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long))) as Meta
  const from = 4 + long
  const shapes: Model['shapes'] = {}
  for (const { name, kind, scale, at, count } of meta.parts) {
    const [part, channel] = name.split('.')
    const shape = (shapes[part] ??= {})
    if (kind === 'u32') shape[channel] = new Uint32Array(buffer.slice(from + at, from + at + 4 * count))
    else {
      const raw = kind === 'i16' ? new Int16Array(buffer, from + at, count) : new Uint16Array(buffer, from + at, count)
      const k = scale / (kind === 'i16' ? 32767 : 65535)
      shape[channel] = Float32Array.from(raw, (v) => v * k)
    }
  }
  // Half the size is plenty for the screen of a phone.
  const small = matchMedia('(pointer: coarse)').matches
  const pictures: Model['pictures'] = {}
  await Promise.all(
    Object.entries(meta.pictures).map(async ([key, [at, size]]) => {
      const blob = new Blob([new Uint8Array(buffer, from + at, size)], { type: 'image/webp' })
      const relief = key.endsWith('Relief')
      const image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(small && !relief && key !== 'opacity' ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' as const } : {}) })
      const map = (pictures[key] = new Texture())
      map.width = image.width
      map.height = image.height
      map.image = image
      map.anisotropy = 8
      if (!relief) map.colorSpace = 'srgb'
    }),
  )
  return { meta, shapes, pictures }
}
const models = new Map<string, Model | 'wait' | 'missing'>()
// Undefined as long as the file is on its way, null if it never comes.
export function person(name: string, head?: string): Model | null | undefined {
  if (head) return joined(name, head)
  const known = models.get(name)
  if (!known) {
    models.set(name, 'wait')
    load(name).then(
      (m) => models.set(name, m),
      () => models.set(name, 'missing'),
    )
  }
  return known === 'missing' ? null : known === 'wait' ? undefined : known
}

// The head of one person on the shoulders of another.
function joined(name: string, head: string): Model | null | undefined {
  const key = name + ' ' + head,
    known = models.get(key)
  if (known && typeof known === 'object') return known
  const a = person(name),
    b = person(head)
  if (!a || !b) return a === null || b === null ? null : undefined
  const from = b.meta.joints[bone.neck],
    to = a.meta.joints[bone.neck]
  const step = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const moved = (v: V): V => [v[0] + step[0], v[1] + step[1], v[2] + step[2]]
  const shifted = (shape: Channels | undefined) => shape && { ...shape, position: Float32Array.from(shape.position, (v, i) => v + step[i % 3]) }
  const [left, right, back, front, top] = b.meta.skull
  const shapes: Model['shapes'] = { ...a.shapes, head: shifted(b.shapes.head)! }
  delete shapes.opacity
  const loose = shifted(b.shapes.opacity)
  if (loose) shapes.opacity = loose
  const model: Model = {
    meta: {
      ...a.meta,
      eyes: b.meta.eyes.map(moved),
      joints: a.meta.joints.map((j, i) => (i >= bone.head && i <= bone.eyeL ? moved(b.meta.joints[i]) : j)),
      skull: [left, right, back + step[2], front + step[2], top + step[1]],
      skin: b.meta.skin,
      hair: b.meta.hair,
      loose: b.meta.loose,
      relief: [a.meta.relief[0], b.meta.relief[1]],
    },
    shapes,
    pictures: { ...b.pictures, body: a.pictures.body, bodyRelief: a.pictures.bodyRelief },
  }
  models.set(key, model)
  return model
}

export type Costume = {
  // Colours in linear light: the garment, the hair, the mittens, fur along
  // the edges of a coat.
  dye?: V
  mane?: V
  mittens?: V
  legs?: V
  // One colour all over, without prints and stripes.
  plain?: boolean
  trim?: V
  // Lining under the cloth, in metres.
  padding?: number
  // The fist closes around something.
  grip: [boolean, boolean]
  // Whatever lies above this line is under a hat.
  hat?: (x: number, y: number, z: number) => number
}
const vertex = (s: string) =>
  `layout(location=9) in vec4 limbs;layout(location=10) in vec4 weights;layout(location=14) in vec3 blink;layout(location=15) in vec3 speak;
out vec3 traits;out vec3 still;uniform vec4 act;uniform vec4 pose[${3 * bones}],earlier[${3 * bones}];
mat4 limb(float j){int i=3*int(j+.5);return transpose(mat4(pose[i],pose[i+1],pose[i+2],vec4(0.,0.,0.,1.)));}
mat4 past(float j){int i=3*int(j+.5);return transpose(mat4(earlier[i],earlier[i+1],earlier[i+2],vec4(0.,0.,0.,1.)));}
` +
  s.replace(
    'mat4 model=modelMatrix;',
    `still=position;traits=color;
 transformed+=act.x*blink+act.y*speak;
 mat4 frame=limb(limbs.x)*weights.x+limb(limbs.y)*weights.y+limb(limbs.z)*weights.z+limb(limbs.w)*weights.w;
 mat4 bent=past(limbs.x)*weights.x+past(limbs.y)*weights.y+past(limbs.z)*weights.z+past(limbs.w)*weights.w;
 mat4 model=modelMatrix*frame;`,
  )
const white = new Vector4(0, 0, 0, 0)
// Every part shares one program. 'part' is 0 for the body, 1 for the head
// and 2 for loose hair.
function customized(part: number, model: Model, look: Costume, pose: Float32Array, earlier: Float32Array, act: { value: Vector4 }): SurfaceMaterial['customize'] {
  const bright = (c: V) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const colour = (c: V | undefined, from: V) => (c ? new Vector4(...c, bright(from)) : white)
  const dye = part ? colour(look.mane, part === 2 ? model.meta.loose : model.meta.hair) : colour(look.dye, model.meta.cloth)
  const mittens = colour(look.mittens, [1, 1, 1]),
    trim = look.trim ? new Vector4(...look.trim, model.meta.hem) : white,
    // Between the eyes, and how cold it is out here.
    brow = new Vector4(Math.abs(model.meta.eyes[0][0]), model.meta.eyes[0][1], (model.meta.eyes[0][2] + model.meta.eyes[1][2]) / 2, look.mittens ? 1 : 0),
    legs = look.legs ? new Vector4(...look.legs, model.meta.joints[0][1]) : white
  return (s) => {
    Object.assign(s.uniforms, { pose: { value: pose }, earlier: { value: earlier }, act, part: { value: part }, dye: { value: dye }, mittens: { value: mittens }, trim: { value: trim }, legs: { value: legs }, brow: { value: brow }, plain: { value: look.plain ? 1 : 0 } })
    s.vertexShader = vertex(s.vertexShader)
    s.fragmentShader =
      `in vec3 traits;in vec3 still;uniform float part;uniform vec4 dye,mittens,trim,legs,brow,act;uniform float plain;float soft=0.,lids=1.,pores=0.;
float speck(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
#define AT(o) fract(sin(dot(i+o,vec3(12.99,78.23,37.72)))*43758.5)
 return mix(mix(mix(AT(vec3(0,0,0)),AT(vec3(1,0,0)),f.x),mix(AT(vec3(0,1,0)),AT(vec3(1,1,0)),f.x),f.y),mix(mix(AT(vec3(0,0,1)),AT(vec3(1,0,1)),f.x),mix(AT(vec3(0,1,1)),AT(vec3(1,1,1)),f.x),f.y),f.z)-.5;}
float around(vec3 p,vec3 c,float r){p-=c;return exp(-dot(p,p)/(r*r));}
` +
      s.fragmentShader
        .replace(
          '/*pigment*/',
          `soft=part<.5?traits.r:part<1.5?1.:0.;
 {
  // The alpha of a picture tells which of it may be dyed.
  float may=part<1.5?clamp(diffuseColor.a*2.-1.,0.,1.):traits.g;
  if(part<1.5)diffuseColor.a=1.;
  if(part>.5)soft*=1.-may;
  // Loose strands fade out instead of ending like paper.
  if(part>1.5)diffuseColor.a+=.5*(fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588*act.z,vec2(.06711056,.00583715))))-.5)*step(.02,diffuseColor.a);
  vec3 q=vec3(abs(still.x),still.yz-brow.yz);
  if(part>.5&&part<1.5){
   if(traits.b>.5){
    // The lids shade the ball, its white is never white, the iris has a rim.
    float d=q.x-brow.x,r=length(vec2(d,q.y));
    lids=mix(.3,1.,smoothstep(.0075,.0005,q.y))*mix(1.,.5,smoothstep(.006,.0125,abs(d)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.62,.58),smoothstep(.0055,.0068,r))*mix(.62,1.,smoothstep(.005,.0062,r));
    diffuseColor.rgb*=1.-.55*smoothstep(.0042,.0056,r)*smoothstep(.0072,.006,r);
    soft=0.;
   }else{
    // Blood in cheeks and nose, more of it in the cold, and uneven skin.
    float warm=around(q,vec3(.034,-.04,.0),.024)*.8+around(q,vec3(0.,-.04,.028),.02)+.8*around(q,vec3(.075,-.02,-.085),.03)+.35*around(q,vec3(0.,-.105,.0),.02);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.72,.68),soft*min(1.,warm)*(.34+.75*brow.w));
    float close=smoothstep(.0016,.0005,length(fwidth(still)));
    pores=close*(speck(still*1300.)+.6*speck(still*2600.));
    diffuseColor.rgb*=1.+soft*(.1*speck(still*160.)*vec3(.6,1.,1.1)+.09*pores);
   }
  }
  float light=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  if(part<.5&&legs.w>0.&&still.y<legs.w+.12&&traits.b<.5&&traits.r<.1)diffuseColor.rgb=legs.rgb*clamp(.45+1.1*light,.4,1.5);
  if(part<.5&&plain>.5&&traits.b>.5&&traits.r<.3)may=1.;
  if(dye.w>0.){
   float shade=part>.5?.72*clamp(pow(light/dye.w,.55),.25,1.35):mix(1.,clamp(light/dye.w,.12,2.4),mix(.8,.22,plain));
   diffuseColor.rgb=mix(diffuseColor.rgb,dye.rgb*shade,may);
  }
  if(part<.5&&trim.w>0.){
   float edge=max(smoothstep(.05,.04,abs(still.x-.008)-.02)*step(0.,still.z),smoothstep(.066,.058,still.y-trim.w))*step(.5,traits.b);
   diffuseColor.rgb=mix(diffuseColor.rgb,trim.rgb,edge*may);
  }
  if(mittens.w>0.&&part<.5){
   float knit=.86+.14*sin(still.y*900.)*sin((still.x+still.z)*700.);
   diffuseColor.rgb=mix(diffuseColor.rgb,mittens.rgb*knit,smoothstep(.45,.55,traits.r));
   soft*=1.-smoothstep(.45,.55,traits.r);
  }
 }`,
        )
        .replace('/*finish*/', 'if(part>.5){grain=mix(grain,.17,traits.b);float shine=around(vec3(abs(still.x),still.yz-brow.yz),vec3(0.,-.03,.03),.026)+around(vec3(abs(still.x),still.yz-brow.yz),vec3(0.,.045,.02),.035);grain+=soft*(.03-.1*min(1.,shine)-.22*pores);}else grain=mix(grain,.62,soft);\n/*finish*/')
        // Light enters the skin and leaves it a little further on, mostly red.
        .replace('lightSum.directDiffuse+=flux*(.3183099*nl)*albedo;', 'lightSum.directDiffuse+=flux*.3183099*albedo*(nl+(1.-nl)*soft*vec3(.26,.075,.04)*smoothstep(0.,.12,nl));')
        .replace(
          '/*response*/',
          `lightSum.indirectDiffuse*=mix(vec3(1.12),vec3(1.24,1.09,1.03),soft);
 lightSum.directSpecular*=mix(1.,.55,soft*(1.-traits.b));
 {float strong=max(lightSum.directDiffuse.r,max(lightSum.directDiffuse.g,lightSum.directDiffuse.b));
 lightSum.directDiffuse*=inversesqrt(1.+strong*strong*3.*soft);}
 lightSum.directDiffuse*=lids;lightSum.indirectDiffuse*=lids;lightSum.indirectSpecular*=lids*lids;lightSum.directSpecular*=mix(.4,1.,lids);
 /*response*/`,
        )
  }
}
const surface = (part: number, model?: Model) =>
  new SurfaceMaterial({
    map: model?.pictures[['body', 'head', 'opacity'][part]],
    bumpMap: part < 2 ? model?.pictures[['bodyRelief', 'headRelief'][part]] : undefined,
    bumpScale: model && part < 2 ? model.meta.relief[part] * [0.55, 0.9][part] : 0,
    roughness: [0.92, 0.55, 0.5][part],
    ...(part === 2 ? { side: DoubleSide, alphaTest: 0.42 } : {}),
  })
export type Body = { meshes: Mesh[]; act: { x: number; y: number; z: number }; set: (joint: number, r: number[], p: V) => void; done: () => void }
// The clothes of one person around the shared pictures.
export function embody(model: Model, look: Costume): Body {
  const pose = new Float32Array(12 * bones),
    earlier = new Float32Array(12 * bones),
    act = { value: new Vector4(0, 0, 0, 0) }
  const { eyes, joints } = model.meta
  const middle = (eyes[0][2] + eyes[1][2]) / 2,
    level = eyes[0][1]
  const meshes: Mesh[] = []
  ;['body', 'head', 'opacity'].forEach((key, part) => {
    const shape = model.shapes[key]
    if (!shape || !model.pictures[key]) return
    const position = Float32Array.from(shape.position),
      normal = Float32Array.from(shape.normal),
      n = position.length / 3
    const limbs = shape.limbs as Float32Array,
      weights = shape.weights as Float32Array
    const on = (i: number, ...which: number[]) => {
      let sum = 0
      for (let k = 0; k < 4; k++) if (which.includes(Math.round(limbs[4 * i + k]))) sum += weights[4 * i + k]
      return sum
    }
    // Red: bare hands. Green: hair. Blue: the wet eye.
    const traits = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [position[3 * i], position[3 * i + 1], position[3 * i + 2]]
      if (part === 0) {
        const left = on(i, bone.handL),
          right = on(i, bone.handR)
        traits[3 * i] = left + right
        traits[3 * i + 2] = shape.coat[i]
        if ((right > 0 && look.grip[0]) || (left > 0 && look.grip[1]))
          for (let k = 0; k < 3; k++) {
            position[3 * i + k] += model.shapes.grip.position[3 * i + k]
            normal[3 * i + k] = model.shapes.grip.normal[3 * i + k]
          }
        if (look.padding) {
          const thick = look.padding * Math.min(1, on(i, bone.chest, bone.armL, bone.armR, bone.foreL, bone.foreR, bone.hips) * Math.min(1, Math.max(0, (y - joints[0][1] + 0.16) / 0.06))) * Math.min(1, Math.max(0, (joints[2][1] + 0.0 - y) / 0.05)) + (look.mittens ? 0.004 * (left + right) : 0)
          for (let k = 0; k < 3; k++) position[3 * i + k] += thick * normal[3 * i + k]
        }
      } else {
        traits[3 * i + 1] = part === 2 && !(Math.abs(y - level) < 0.024 && z > middle - 0.02 && Math.abs(x) < 0.062) ? 1 : 0
        traits[3 * i + 2] = part === 1 && on(i, bone.eyeL, bone.eyeR) > 0.9 ? 1 : 0
        const above = look.hat ? look.hat(x, y, z) : 0
        if (above > 0) {
          // Hair lies flat under the wool.
          const flat = 1 - 0.13 * Math.min(1, above / 0.025)
          position[3 * i] *= flat
          position[3 * i + 1] -= 0.16 * above
          position[3 * i + 2] = middle - 0.075 + (z - middle + 0.075) * flat
        }
      }
    }
    let index = shape.index as Uint32Array
    if (part === 2 && look.hat) {
      const kept: number[] = []
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = index.subarray(t, t + 3)
        const at = (k: number) => (shape.position[3 * a + k] + shape.position[3 * b + k] + shape.position[3 * c + k]) / 3
        if (look.hat(at(0), at(1), at(2)) < -0.022) kept.push(a, b, c)
      }
      index = new Uint32Array(kept)
      if (!index.length) return
    }
    const g = new Geometry()
    g.setAttribute('position', new BufferAttribute(position, 3))
    g.setAttribute('normal', new BufferAttribute(normal, 3))
    g.setAttribute('uv', new BufferAttribute(shape.uv as Float32Array, 2))
    g.setAttribute('color', new BufferAttribute(traits, 3))
    g.setAttribute('limbs', new BufferAttribute(limbs, 4))
    g.setAttribute('weights', new BufferAttribute(weights, 4))
    if (part) {
      g.setAttribute('blink', new BufferAttribute(shape.blink as Float32Array, 3))
      g.setAttribute('speak', new BufferAttribute(shape.speak as Float32Array, 3))
    }
    g.index = new BufferAttribute(index, 1)
    // Sitting and walking stay inside one generous ball.
    g.computeBoundingSphere()
    g.bounds!.center.set(0, joints[0][1], 0.1)
    g.bounds!.radius = joints[0][1] * 1.25
    g.bounds!.box = undefined
    const m = surface(part, model)
    m.customize = customized(part, model, look, pose, earlier, act)
    const o = new Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    o.posed = true
    meshes.push(o)
  })
  return {
    meshes,
    act: act.value,
    set(j, r, p) {
      const q = joints[j]
      for (let i = 0; i < 3; i++) {
        const row = 12 * j + 4 * i
        pose[row] = r[i]
        pose[row + 1] = r[3 + i]
        pose[row + 2] = r[6 + i]
        pose[row + 3] = p[i] - r[i] * q[0] - r[3 + i] * q[1] - r[6 + i] * q[2]
      }
    },
    // Called before the first bone of the next frame is set.
    done: () => earlier.set(pose),
  }
}
// One mesh of each kind lets the shaders link behind the loading bar.
export function understudies() {
  const model = { meta: { hair: [1, 1, 1], cloth: [1, 1, 1], loose: [1, 1, 1], hem: 0, eyes: [[0, 1, 0], [0, 1, 0]], joints: [[0, 1, 0]] }, shapes: {}, pictures: {} } as unknown as Model
  const g = new Geometry()
  for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['limbs', 4], ['weights', 4], ['blink', 3], ['speak', 3]] as const) g.setAttribute(key, new BufferAttribute(new Float32Array(3 * size), size))
  return [0, 1, 2].map((part) => {
    const m = surface(part)
    m.customize = customized(part, model, { grip: [false, false] }, new Float32Array(12 * bones), new Float32Array(12 * bones), { value: new Vector4(0, 0, 0, 0) })
    return new Mesh(g, m)
  })
}

// Rotations are three columns in a row: where x, y and z of the resting
// person end up.
export const { sin, cos, max, min, hypot, abs, exp, sign, PI } = Math
export const plus = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V): V => {
  const l = hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const apply = (r: number[], v: V): V => [r[0] * v[0] + r[3] * v[1] + r[6] * v[2], r[1] * v[0] + r[4] * v[1] + r[7] * v[2], r[2] * v[0] + r[5] * v[1] + r[8] * v[2]]
export const times = (a: number[], b: number[]) => [0, 3, 6].flatMap((c) => apply(a, [b[c], b[c + 1], b[c + 2]]))
// First about y, then x, then z, like the groups of the engine.
export function turned(x: number, y: number, z: number) {
  const [a, b, c, d, e, f] = [cos(x), sin(x), cos(y), sin(y), cos(z), sin(z)]
  return times([c, 0, -d, 0, 1, 0, d, 0, c], times([1, 0, 0, 0, a, b, 0, -b, a], [e, f, 0, -f, e, 0, 0, 0, 1]))
}
// A limb that points along 'along' while its front looks towards 'front'.
export function limbTo(along: V, front: V) {
  const y = unit([-along[0], -along[1], -along[2]])
  const z = unit(plus(front, y, -dot(front, y)))
  return [...cross(y, z), ...y, ...z]
}
// The hand of side s (1 is left, at +x) with fingers and palm where asked.
export function handTo(fingers: V, palm: V, s: number) {
  const y = unit([-fingers[0], -fingers[1], -fingers[2]])
  const p = unit(plus(palm, y, -dot(palm, y)))
  const x: V = [-s * p[0], -s * p[1], -s * p[2]]
  return [...x, ...y, ...cross(x, y)]
}
// Where elbow or knee goes, if the end has to reach the goal.
export function bend(from: V, goal: V, a: number, b: number, pole: V): { mid: V; end: V } {
  const way = plus(goal, from, -1)
  const far = max(abs(a - b) + 0.004, min((a + b) * 0.9985, hypot(...way)))
  const to = unit(way)
  const side = unit(plus(pole, to, -dot(pole, to)))
  const c = (a * a + far * far - b * b) / (2 * a * far)
  return { mid: plus(plus(from, to, a * c), side, a * Math.sqrt(max(0, 1 - c * c))), end: plus(from, to, far) }
}
