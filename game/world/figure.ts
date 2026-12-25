// People, modelled as signed distances and turned into one smooth skin per
// limb. The limbs overlap inside sleeves and trousers, so every pose keeps
// its joints closed without weights.
import { BoxGeometry, CylinderGeometry, BufferAttribute, CanvasTexture, DoubleSide, Geometry, Group, Material, Mesh, RepeatWrapping, SurfaceMaterial, UnlitMaterial, Vector3, Vector4, coarser, standIn, within } from '../engine/index.ts'
import { painted } from './kit.ts'
import type { Look, Pose } from '../interiors.ts'
import { ease } from '../region.ts'
import { aged, frames, fingers, knitOf, traits, linear as rgb, pictured, portraitSize, seedOf, shapes, skinned, type Knit, type Skin, type Slot } from './anatomy.ts'
import { eye, mouth, type V } from './head.ts'
import { castOf } from './cast.ts'
import { persona } from './persona.ts'
import { person, understudies } from './people.ts'
import { whiskers } from './whiskers.ts'
import WorkerThread from './figureWorker.ts?worker&inline'

const { hypot, max, min, sin, cos, abs, atan2, exp } = Math

const blend = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
type Paint = (x: number, y: number, z: number, ny: number) => V
function* dress(s: Skin, paint: Paint, turns = 1): Generator<void, Geometry> {
  const n = s.position.length / 3,
    color = new Float32Array(3 * n),
    uv = new Float32Array(2 * n)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [s.position[3 * i], s.position[3 * i + 1], s.position[3 * i + 2]]
    const c = paint(x, y, z, s.normal[3 * i + 1])
    for (let k = 0; k < 3; k++) color[3 * i + k] = c[k] * s.shade[i]
    // Clothes hang from the collar: v runs from there over 80 cm.
    uv.set([(atan2(x, z) / (2 * Math.PI) + 0.5 + Number(i >= (s.own ?? n))) * turns, 1 + (y - 0.5) / 0.8], 2 * i)
    if (i % 2500 === 2499) yield
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(s.position, 3))
  g.setAttribute('normal', new BufferAttribute(s.normal, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.index = new BufferAttribute(s.index, 1)
  return g
}
// Only the triangles whose corners all pass.
function cut(s: Skin, keep: (y: number) => boolean): Skin {
  const index: number[] = []
  for (let t = 0; t < s.index.length; t += 3) {
    const middle = (s.position[3 * s.index[t] + 1] + s.position[3 * s.index[t + 1] + 1] + s.position[3 * s.index[t + 2] + 1]) / 3
    if (keep(middle)) index.push(s.index[t], s.index[t + 1], s.index[t + 2])
  }
  return { ...s, index: new Uint32Array(index) }
}
// A skin made once serves everybody of the same build. A second thread counts
// them out, so nothing stutters while the visitor walks up to the village.
const skins = new Map<string, Skin>()
type Order = { look: Look; pose: Pose; slot: Slot }
const ordered = new Set<string>(),
  waiting: Order[] = []
let crew: Worker[] | undefined,
  idle: Worker[] = [],
  thread = true
// A strong computer lends up to three of its cores.
function hire() {
  crew = []
  const cores = navigator.hardwareConcurrency || 2
  try {
    for (let i = 0; i < (cores >= 12 ? 3 : cores >= 6 ? 2 : 1); i++) {
      const w = new WorkerThread()
      w.onmessage = (e: MessageEvent<{ key: string; skin: Skin }>) => {
        skins.set(e.data.key, e.data.skin)
        idle.push(w)
        assign()
      }
      w.onerror = (e) => {
        // The page counts by itself what the threads no longer can.
        e.preventDefault()
        for (const c of crew!) c.terminate()
        idle = []
        thread = false
      }
      crew.push(w)
    }
    idle = [...crew]
  } catch {
    for (const c of crew) c.terminate()
    idle = []
    thread = false
  }
}
function assign() {
  while (idle.length && waiting.length) idle.pop()!.postMessage(waiting.shift())
}
function order(look: Look, pose: Pose, only?: Slot[]) {
  if (!crew) hire()
  if (!thread) return
  const plan = shapes(look, pose)
  for (const slot of only ?? (Object.keys(plan) as Slot[])) {
    const key = plan[slot]?.key
    if (!key || ordered.has(key) || skins.has(key)) continue
    ordered.add(key)
    waiting.push({ look, pose, slot })
  }
  assign()
}
// 'wait' asks the caller to come back in the next frame.
export type Pause = void | 'wait'
const cloth = new SurfaceMaterial({ vertexColors: true, roughness: 0.86 })
const wool = new Map<string, SurfaceMaterial>()
// Heavy woollen cloth: fibres in every direction, a little lighter or darker.
let loden: SurfaceMaterial | undefined
function felt() {
  if (loden) return loden
  const map = painted(512, 512, (c) => {
    c.fillStyle = '#d6d6d6'
    c.fillRect(0, 0, 512, 512)
    c.lineWidth = 1
    for (const [tone, n] of [['rgba(255,255,255,.34)', 2600], ['rgba(70,70,78,.3)', 2600]] as const) {
      c.strokeStyle = tone
      c.beginPath()
      for (let i = 0; i < n; i++) {
        const x = Math.random() * 512,
          y = Math.random() * 512,
          a = Math.random() * 6.3
        c.moveTo(x, y)
        c.lineTo(x + 6 * Math.cos(a), y + 6 * Math.sin(a))
      }
      c.stroke()
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  return (loden = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0011, vertexColors: true, roughness: 0.97 }))
}
// One turn around the body by 80 cm of height, stitch by stitch.
function* knitted(top: string, accent: string, style: Knit): Generator<void, SurfaceMaterial> {
  const yoke = style === 'yoke'
  const key = top + accent + style
  let m = wool.get(key)
  if (m) return m
  const cols = 96,
    rows = 100,
    cw = 1024 / cols,
    ch = 1024 / rows
  // A chart of eight stitches: small trees, crosses and dots.
  const chart = ['........', '#...#...', '........', '########', '........', '...#....', '..###...', '.#####..', '...#....', '..###...', '.#####..', '#######.', '...#....', '........', '########', '........', '#.#.#.#.', '.#.#.#.#', '........', '..#...#.']
  let c!: CanvasRenderingContext2D
  const map = painted(1024, 1024, (ctx) => (c = ctx))
  {
    c.fillStyle = top
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < rows; j++) {
      if (j % 4 === 3) yield
      for (let i = 0; i < cols; i++) {
        // Rows are counted from the collar down.
        const row = j - 7
        // The middle of the chest is the middle of the picture.
        const shirt = style === 'cardigan' && j > 90
        if (shirt) {
          c.fillStyle = '#c9ced2'
          c.fillRect(i * cw - 0.5, j * ch - 0.5, cw + 1, ch + 1)
          continue
        }
        const on = yoke
          ? row >= 0 && row < chart.length && chart[row][i % 8] === '#'
          : style === 'stripes'
            ? j % 12 < 3
            : style === 'cardigan'
              ? false
              : style === 'sleeve' && (j % 34 === 30 || j % 34 === 32)
        const x = i * cw,
          y = j * ch
        c.strokeStyle = on ? accent : top
        c.lineWidth = 4.6
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(x + 1.6, y)
        c.lineTo(x + cw / 2, y + ch * 0.78)
        c.lineTo(x + cw - 1.6, y)
        c.stroke()
        c.strokeStyle = 'rgba(0,0,0,.34)'
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(x + 0.3, y + ch * 0.1)
        c.lineTo(x + cw / 2, y + ch * 0.98)
        c.lineTo(x + cw - 0.3, y + ch * 0.1)
        c.stroke()
      }
    }
  }
  // Collar points of the shirt, and buttons of horn.
  if (style === 'cardigan') {
    // The shirt shows in the open neck, edged by a ribbed band.
    c.beginPath()
    c.moveTo(452, -12)
    c.quadraticCurveTo(474, 150, 512, 290)
    c.quadraticCurveTo(550, 150, 572, -12)
    c.closePath()
    c.fillStyle = '#c9ced2'
    c.fill()
    c.lineWidth = 15
    c.strokeStyle = top
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = 'rgba(0,0,0,.5)'
    c.stroke()
    c.strokeStyle = 'rgba(60,60,70,.5)'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(512, 0)
    c.lineTo(512, 290)
    c.stroke()
    for (let j = 0; j < 5; j++) {
      c.fillStyle = '#4a3322'
      c.beginPath()
      c.arc(512, 345 + j * 105, 7, 0, 7)
      c.fill()
    }
  }
  map.wrapS = map.wrapT = RepeatWrapping
  m = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0016, vertexColors: true, roughness: 0.95 })
  wool.set(key, m)
  return m
}
// Pores and fine lines. One texel is wide and low, as the texture is wound
// around the head several times.
const pores = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 9000; i++) {
      const v = Math.random() < 0.5 ? 60 : 190
      c.fillStyle = `rgba(${v},${v},${v},${0.1 + 0.22 * Math.random()})`
      c.fillRect(Math.random() * 512, Math.random() * 512, 5 + 9 * Math.random(), 1 + Math.random())
    }
  })
let flesh: SurfaceMaterial, pore: CanvasTexture, under: SurfaceMaterial, strands: SurfaceMaterial
// Single hairs, running down from the crown.
let locks: SurfaceMaterial
function materials() {
  if (locks) return
  const skin = pores()
  skin.wrapS = skin.wrapT = RepeatWrapping
  pore = painted(512, 512, (c) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 26000; i++) {
      const v = Math.random() < 0.6 ? 40 : 200
      c.fillStyle = `rgba(${v},${v},${v},${0.08 + 0.2 * Math.random()})`
      const r = 0.5 + 0.8 * Math.random()
      c.fillRect(Math.random() * 512, Math.random() * 512, 2 * r, 2 * r)
    }
  })
  under = new SurfaceMaterial({ vertexColors: true, roughness: 0.8 })
  // Eight locks side by side: six for the head, brows and lashes.
  const lock = painted(1024, 512, (c) => {
    c.lineCap = 'round'
    for (let k = 0; k < 8; k++) {
      const fine = k > 5,
        n = fine ? 7 : 30
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n,
          from = k * 128 + 14 + 100 * u,
          to = k * 128 + 64 + (from - k * 128 - 64) * (0.45 + 0.5 * Math.random()) + 12 * (Math.random() - 0.5),
          long = 512 * (fine ? 0.7 + 0.3 * Math.random() : 1 - 0.55 * Math.random() ** 1.6)
        const v = 135 + 120 * Math.random()
        c.strokeStyle = `rgb(${v},${v},${v})`
        // Thick at the root and thin at the tip.
        const start = fine ? 0 : 90 * Math.random() ** 1.5
        let px = from,
          py = start
        const wave = 9 * (Math.random() - 0.5)
        for (let q = 1; q <= 14; q++) {
          const w = q / 14
          c.lineWidth = (fine ? 9 : 6.4) * (1 - 0.8 * w ** 2) * (fine ? 1 : 0.35 + 0.65 * min(1, w * 5))
          const x = from + (to - from) * w + wave * sin(w * 5),
            y = start + (long - start) * w
          c.beginPath()
          c.moveTo(px, py)
          c.lineTo(x, y)
          c.stroke()
          px = x
          py = y
        }
      }
    }
  })
  strands = new SurfaceMaterial({ map: lock, vertexColors: true, roughness: 0.64, side: DoubleSide, alphaTest: 0.38 })
  strands.customize = alive(1)
  flesh = new SurfaceMaterial({ vertexColors: true, roughness: 0.58, bumpMap: skin, bumpScale: 0.0005 })
  flesh.customize = alive(0)
  const map = painted(1024, 256, (c) => {
    c.fillStyle = '#b4b4b4'
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 1024,
        y = Math.random() * 300 - 40,
        long = 40 + 150 * Math.random(),
        lean = 14 * (Math.random() - 0.5)
      const v = Math.random() < 0.52 ? 40 + 60 * Math.random() : 215 + 40 * Math.random()
      c.strokeStyle = `rgba(${v},${v},${v},${0.12 + 0.3 * Math.random()})`
      c.lineWidth = 0.7 + 1.5 * Math.random()
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + lean, y + long / 2, x + 0.4 * lean, y + long)
      c.stroke()
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  locks = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.0022, vertexColors: true, roughness: 0.55 })
}

type Voice = { value: Vector4 }
const voices = new Map<string, Voice>()
const silent: Voice = { value: new Vector4(0, 1, 0, 1) }
// Light enters the skin and leaves it a little further on, mostly red. The
// edge of a shadow gets warm and thin parts never turn grey.
// Hair shares the shader: there it passes between the strands.
const alive =
  (hair: number, voice = silent): SurfaceMaterial['customize'] =>
  (s) => {
    s.uniforms.strandy = { value: hair }
    // How far the mouth is open, its half width, the height of the line
    // between the lips and how much shorter than an adult the face is.
    s.uniforms.voice = voice
    s.vertexShader =
      'uniform vec4 voice;\n' +
      s.vertexShader.replace(
        '/*deform*/',
        `/*deform*/
        if(voice.x>0.&&transformed.z>-.02){
          float q=min(1.,abs(transformed.x)/voice.y);
          float below=voice.z+voice.w*(.0008*cos(q*5.5)+.0014*q*q)-transformed.y;
          if(below>.0004){
            float gap=(1.-q*q)*smoothstep(.045,.06,transformed.z)*.0085;
            float jaw=.006*smoothstep(-.02,.06,transformed.z)*smoothstep(-.035,-.008,transformed.y);
            transformed.y-=voice.x*mix(gap,jaw,smoothstep(.002,.02,below));
          }
        }`,
      )
    s.fragmentShader =
      'uniform float strandy;uniform vec4 voice;\n' +
      s.fragmentShader
        .replace(
          '/*pigment*/',
          `/*pigment*/
          if(voice.x>0.){
            // The stretched skin between the lips is the dark of the mouth.
            vec2 at=vec2(abs(st.x-.5)*.2,st.y*.25-.05);
            float q=at.x/voice.y;
            float below=voice.z+voice.w*(.0008*cos(q*5.5)+.0014*q*q)-at.y;
            float inside=smoothstep(.0001,.0005,below)*smoothstep(.0021,.0015,below)*smoothstep(1.,.8,q)*smoothstep(0.,.18,voice.x);
            float teeth=smoothstep(.0009,.0006,below)*smoothstep(.72,.5,q)*smoothstep(.25,.6,voice.x);
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.028,.008,.007),vec3(.34,.31,.27),teeth),inside);
          }`,
        )
        .replace('lightSum.directDiffuse+=flux*(.3183099*nl)*albedo;', 'lightSum.directDiffuse+=flux*.3183099*albedo*(nl+(1.-nl)*(1.-strandy)*vec3(.16,.045,.022)*smoothstep(0.,.12,nl));')
        .replace('/*response*/', 'lightSum.indirectDiffuse*=mix(vec3(1.3,1.06,.97),vec3(1.55),strandy);\n lightSum.directSpecular*=mix(.5,1.,strandy);\n float strong=max(lightSum.directDiffuse.r,max(lightSum.directDiffuse.g,lightSum.directDiffuse.b));\n lightSum.directDiffuse*=inversesqrt(1.+strong*strong*mix(3.8,1.2,strandy));\n /*response*/')
  }
// The shader of skin and hair is linked behind the loading bar. Otherwise the
// first person in sight would hold up the picture.
export function rehearse(scene: Group) {
  materials()
  const shape = new BoxGeometry(0.001, 0.001, 0.001)
  shape.setAttribute('color', new BufferAttribute(new Float32Array(shape.attributes.position.count * 3), 3))
  for (const o of understudies()) {
    o.castShadow = o.receiveShadow = true
    o.visible = false
    scene.add(o)
  }
  for (const m of [flesh, strands, cloth, felt()]) {
    const o = new Mesh(shape, m)
    o.castShadow = o.receiveShadow = true
    o.visible = false
    scene.add(o)
  }
}
const portraits = new Map<string, SurfaceMaterial>()
// Whoever is built a second time gets the same skin and the same voice back.
function complexionOf(key: string, image: Uint8ClampedArray, voice: Voice) {
  const known = portraits.get(key)
  if (known) return known
  const map = painted(portraitSize, portraitSize, (c) => {
    const d = c.createImageData(portraitSize, portraitSize)
    d.data.set(image)
    c.putImageData(d, 0, 0)
  })
  const m = new SurfaceMaterial({ map, vertexColors: true, roughness: 0.6, bumpMap: pore, bumpScale: 0.00055 })
  m.customize = alive(0, voice)
  portraits.set(key, m)
  return m
}

// A lumikola: a wide tray of sheet metal that slides on the snow, pushed at
// a bar of steel tube. The feet stand at the origin, +z is ahead.
const foils = new Map<string, SurfaceMaterial>()
const foil = (color: string) => {
  let m = foils.get(color)
  if (!m) foils.set(color, (m = new SurfaceMaterial({ color, roughness: 0.36, metalness: 0.55, side: DoubleSide })))
  return m
}
// Cut from cardboard and covered with foil: ten points around a woolly hat.
function paperCrown() {
  const position: number[] = [],
    index: number[] = [],
    n = 80
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI,
      u = ((i / n) * 10) % 1
    const tall = 0.034 + 0.036 * (1 - abs(2 * u - 1))
    const x = 0.0935 * sin(a),
      z = 0.1135 * cos(a) - 0.012
    const low = 0.164 - 0.12 * (z + 0.01)
    position.push(x, low, z, x * 1.07, low + tall, (z + 0.012) * 1.07 - 0.012)
    if (i < n) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3)
  }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  g.computeVertexNormals()
  return g
}
// The star of the singers: paper over a wooden frame with a candle inside,
// on a pole. It turns, as the children like it best.
export function singersStar() {
  const g = new Group(),
    wheel = new Group()
  const pole = new Mesh(new CylinderGeometry(0.0125, 0.0125, 1.62, 10), new SurfaceMaterial({ color: '#6b4a2c', roughness: 0.8 }))
  pole.position.set(0, 1.19, 0.27)
  pole.castShadow = true
  g.add(pole)
  const position: number[] = [],
    color: number[] = []
  const spikes = 8
  const rim = (k: number): V => {
    const a = (k * Math.PI) / spikes,
      r = k % 2 ? 0.155 : 0.35
    return [r * sin(a), r * cos(a), 0]
  }
  for (const s of [-1, 1])
    for (let k = 0; k < 2 * spikes; k++) {
      const a = rim(k),
        b = rim(k + 1)
      const three: V[] = s > 0 ? [[0, 0, 0.07], b, a] : [[0, 0, -0.07], a, b]
      // Every other half of a spike lies in the shade of its frame.
      const tone = k % 2 ? 1 : 0.8
      for (const p of three) {
        position.push(...p)
        const far = hypot(p[0], p[1]) / 0.35
        const c = blend([1.75, 1.2, 0.55], [0.75, 0.05, 0.03], ease((far - 0.3) / 0.45))
        color.push(c[0] * tone, c[1] * tone, c[2] * tone)
      }
    }
  const net = new Geometry()
  net.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  net.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  wheel.add(new Mesh(net, new UnlitMaterial({ vertexColors: true })))
  wheel.position.set(0, 2.02, 0.36)
  g.add(wheel)
  return { group: g, wheel }
}
export function snowScoop(snow: Material) {
  const g = new Group()
  const steel = new SurfaceMaterial({ color: '#8f3a22', roughness: 0.42, metalness: 0.35 }),
    tube = new SurfaceMaterial({ color: '#2b2f33', roughness: 0.38, metalness: 0.7 })
  const plate = (w: number, h: number, d: number, x: number, y: number, z: number, rx: number, m = steel) => {
    const o = new Mesh(new BoxGeometry(w, h, d), m)
    o.position.set(x, y, z)
    o.rotation.x = rx
    o.castShadow = o.receiveShadow = true
    g.add(o)
  }
  const rod = (a: V, b: V, r = 0.0135) => {
    const l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const o = new Mesh(new CylinderGeometry(r, r, l, 10), tube)
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3((b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l))
    o.castShadow = true
    g.add(o)
  }
  // The tray turns up at the back in five steps.
  let y = 0.035,
    z = 1.24
  for (const [l, rise] of [[0.36, 0], [0.12, 0.35], [0.11, 0.75], [0.11, 1.1], [0.13, 1.3]]) {
    plate(0.74, 0.008, l + 0.008, 0, y + (l / 2) * sin(rise), z - (l / 2) * cos(rise), rise)
    y += l * sin(rise)
    z -= l * cos(rise)
  }
  for (const s of [-1, 1]) {
    plate(0.007, 0.1, 0.46, s * 0.37, 0.085, 0.99, 0)
    plate(0.007, 0.2, 0.22, s * 0.37, 0.2, 0.78, 0.12)
    rod([s * 0.3, 0.12, 0.76], [s * 0.3, 0.5, 0.6])
    rod([s * 0.3, 0.5, 0.6], [s * 0.27, 1.0, 0.47])
  }
  rod([-0.27, 1.0, 0.47], [0.27, 1.0, 0.47], 0.0165)
  rod([-0.3, 0.5, 0.6], [0.3, 0.5, 0.6], 0.011)
  // The snow it has gathered.
  const heap = new BoxGeometry(0.71, 0.3, 0.56, 34, 5, 28)
  const { position, uv } = heap.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i),
      u = x / 0.355,
      v = z / 0.28
    // Lumps lie on a mound that leans against the back of the tray.
    const mound = (1 - u ** 4) ** 0.5 * max(0, 1 - max(0, v) ** 3) ** 0.7
    const lumps = 0.028 * sin(x * 23 + 2 * sin(z * 19)) * sin(z * 27 + 1.7) + 0.013 * sin(x * 61 + z * 13) * sin(z * 57 - x * 21) + 0.006 * sin(x * 127) * sin(z * 119)
    const up = (position.getY(i) + 0.15) / 0.3
    position.setXYZ(i, x, up * max(0, mound * (0.15 - 0.075 * v + lumps)), z)
    uv.setXY(i, x * 0.63 + 0.3 * up, z * 0.63 + 0.3 * up)
  }
  heap.computeVertexNormals()
  const o = new Mesh(heap, snow)
  o.position.set(0, 0.045, 0.94)
  o.castShadow = o.receiveShadow = true
  g.add(o)
  return g
}

export type Figure = {
  root: Group
  // Radians the head may still turn towards somebody.
  update: (t: number, dt: number, toward?: { yaw: number; pitch: number }, talking?: boolean | 'song', stride?: number) => void
  // The eyes above the floor. Unknown for a figure without a model.
  tall?: number
}
// A ready-made person, with hat, scarf, mug or sack from this workshop.
function* played(model: NonNullable<ReturnType<typeof person>>, role: NonNullable<ReturnType<typeof castOf>>, look: Look, pose: Pose, seat: number): Generator<Pause, Figure> {
  materials()
  const plan = shapes(look, pose),
    seed = seedOf(look)
  const coat = look.wear === 'coat'
  const hatted = !role.capped && !!plan.hat
  const mug = pose === 'mug'
  const wanted: Slot[] = []
  if (hatted) wanted.push('hat')
  if (look.glasses) wanted.push('glasses')
  if (coat && !look.sack) wanted.push('scarf')
  if (look.sack) wanted.push('sack')
  if (mug) wanted.push('mug')
  if (wanted.some((s) => plan[s] && !skins.has(plan[s].key))) order(look, pose, wanted)
  const skinOf = function* (slot: Slot): Generator<Pause, Skin> {
    const shape = plan[slot]!
    while (!skins.has(shape.key)) {
      if (thread) yield 'wait'
      else skins.set(shape.key, yield* skinned(shape))
    }
    return skins.get(shape.key)!
  }
  const { eyes, skull, joints } = model.meta
  const level = eyes[0][1],
    front = (eyes[0][2] + eyes[1][2]) / 2
  // The hat was knitted for another head: 17 cm wide, eyes at 'eye'.
  const fit = ((skull[1] - skull[0]) / 0.156) * (role.fit ?? 1)
  const top = rgb(look.top),
    accent = rgb(look.accent)
  const edge = (y: number, z: number) => y - level - 0.036 * fit - 0.12 * (z - front)
  const who = persona(
    model,
    {
      dye: role.dye ? rgb(role.dye) : undefined,
      mane: role.mane ? rgb(role.mane) : undefined,
      mittens: coat ? (look.sack ? [0.05, 0.035, 0.025] : blend(accent, [0.02, 0.02, 0.025], 0.25)) : undefined,
      trim: look.sack && !role.model.startsWith('wear') ? [0.72, 0.7, 0.66] : undefined,
      padding: role.padding,
      legs: role.legs ? rgb(role.legs) : undefined,
      plain: role.plain,
      grip: [mug || pose === 'push' || pose === 'bear' || !!look.sack, pose === 'push' || pose === 'bear'],
      hat: hatted ? (_x, y, z) => edge(y, z) : undefined,
    },
    { pose, seat, seed, size: (role.size ?? 1) * (look.size ?? 1), outdoors: coat, sack: look.sack, mug, troupe: /female/.test(role.head ?? role.model) ? 'moves-female' : 'moves-male', shy: !!look.crown },
  )
  yield
  const part = (g: Geometry, m: SurfaceMaterial, into: Group) => {
    const o = new Mesh(g, m)
    o.receiveShadow = o.castShadow = true
    into.add(o)
    return o
  }
  const cap = new Group()
  cap.scale.setScalar(fit)
  cap.position.set(0, level - eye.y * fit - (hatted ? 0.012 : 0), front - eye.z * fit - 0.004)
  who.head.add(cap)
  if (hatted)
    part(
      yield* dress(yield* skinOf('hat'), (x, y, z) => {
        if (look.sack) {
          const brim = 0.156 + 0.1 * (-z - 0.01)
          return (y < brim + 0.0225 && x < 0.112) || hypot(x - 0.124, y - 0.236, z + 0.112) < 0.036 ? [1.75, 1.72, 1.66] : [top[0] * 1.5, top[1] * 1.5, top[2] * 1.5]
        }
        const rib = 0.9 + 0.12 * sin(atan2(x, -z) * 40)
        const c = y > 0.225 || (y > 0.176 && y < 0.187) ? accent : top
        return [c[0] * rib * 1.5, c[1] * rib * 1.5, c[2] * rib * 1.5]
      }, 3),
      locks,
      cap,
    )
  if (look.crown) part(paperCrown(), foil(look.crown), cap)
  if (look.glasses) part(yield* dress(yield* skinOf('glasses'), () => [1, 1, 1]), new SurfaceMaterial({ color: '#2a2320', roughness: 0.35, metalness: 0.4 }), cap)
  yield
  if (coat && !look.sack) {
    const knit = yield* skinOf('scarf')
    // The ends hang in front of lapels and buttons.
    const wrap = { ...knit, position: knit.position.slice() }
    for (let i = 0; i < wrap.position.length; i += 3) if (wrap.position[i + 2] > 0) wrap.position[i + 2] += (role.drape ?? 0.024) * max(0, min(1, (0.49 - wrap.position[i + 1]) / 0.07))
    const pale = blend(accent, [0.8, 0.76, 0.66], 0.8)
    const shawl = part(yield* dress(wrap, (x, y) => blend(blend(accent, pale, y < 0.4 && y > 0.19 && sin(y * 190) > 0.55 ? 1 : 0), [0, 0, 0], 0.1 + 0.1 * sin(atan2(x, 1) * 300)), 3), felt(), who.chest)
    const wide = role.shawl ?? 1
    shawl.scale.set(wide, wide, wide)
    shawl.position.set(0, joints[2][1] + 0.028 - 0.508 * wide, joints[2][2] + 0.018)
  }
  if (look.sack) {
    const burlap = rgb('#8a6a42')
    const load = part(yield* dress(yield* skinOf('sack'), (x, y) => blend(burlap, [0.05, 0.03, 0.015], 0.18 + 0.16 * sin(x * 160) * sin(y * 160))), cloth, who.chest)
    // It hangs over the right shoulder.
    load.scale.x = -1
    load.position.set(0, joints[2][1] - 0.545, joints[2][2] - 0.03)
    part(whiskers(model), strands, who.head)
  }
  if (mug) {
    const glaze = rgb(['#d8d2c2', '#39566e', '#8d3a2e'][seed % 3])
    part(yield* dress(yield* skinOf('mug'), (x, y, z) => (hypot(x, z) < 0.0325 && y > 0 ? [0.03, 0.014, 0.006] : glaze)), wet, who.cup)
  } else if (seat) who.book.add(hymnBook())
  return { root: who.root, update: who.update, tall: who.tall }
}
function hymnBook() {
  const book = new Group()
  const cover = new SurfaceMaterial({ color: '#33120f', roughness: 0.6 }),
    paper = new SurfaceMaterial({ color: '#e9dfc8', roughness: 0.9 })
  for (const s of [-1, 1]) {
    const board = new Mesh(new BoxGeometry(0.098, 0.006, 0.158), cover),
      leaf = new Mesh(new BoxGeometry(0.092, 0.011, 0.148), paper)
    for (const [m, y] of [[board, -0.008], [leaf, 0]] as const) {
      m.position.set(s * 0.047, y + 0.008, 0)
      m.rotation.z = s * 0.16
      m.castShadow = m.receiveShadow = true
      book.add(m)
    }
  }
  return book
}
export function* figure(look: Look, pose: Pose, seat = 0): Generator<Pause, Figure> {
  const role = castOf(look)
  if (role) {
    let model = person(role.model, role.head)
    while (model === undefined) {
      yield 'wait'
      model = person(role.model, role.head)
    }
    if (model) return yield* played(model, role, look, pose, seat)
  }
  const plan = shapes(look, pose)
  if (Object.values(plan).some((s) => s && !skins.has(s.key))) order(look, pose)
  function* skinOf(slot: Slot): Generator<Pause, Skin> {
    const shape = plan[slot]!
    while (!skins.has(shape.key)) {
      if (thread) yield 'wait'
      else skins.set(shape.key, yield* skinned(shape))
    }
    return skins.get(shape.key)!
  }
  materials()
  const f = frames[look.build],
    seed = seedOf(look),
    old = aged(look)
  const skin = rgb(look.skin ?? '#d9b098'),
    hair = rgb(look.tint),
    top = rgb(look.top),
    accent = rgb(look.accent),
    legs = rgb(look.legs),
    leather = rgb('#3a2a20')
  const sleeve = look.wear === 'coat'
  const jumper = !sleeve && look.wear !== 'robe'
  const plain: V = [1, 1, 1]
  const trunk = yield* skinOf('torso')
  const root = new Group(),
    body = new Group()
  root.scale.setScalar(f.scale * (look.size ?? 1))
  root.add(body)
  const part = (g: Geometry, m: SurfaceMaterial, into: Group) => {
    const o = new Mesh(g, m)
    o.receiveShadow = o.castShadow = true
    into.add(o)
    return o
  }
  const chest = new Group()
  body.add(chest)
  const style = knitOf(look)
  const knit = yield* knitted(look.top, look.accent, style),
    sleeves = yield* knitted(look.top, look.accent, style === 'cardigan' ? 'plain' : style === 'yoke' ? 'sleeve' : style)
  if (jumper) {
    const hem = look.wear === 'skirt' ? 0.075 : -0.055
    part(yield* dress(cut(trunk, (y) => y >= hem), () => plain), knit, chest)
    part(yield* dress(cut(trunk, (y) => y < hem), () => legs), cloth, chest)
  } else
    part(
      yield* dress(trunk, (x, y, z) => {
        // Edges run softly between two corners of the net.
        const edge = (d: number) => ease(0.5 + d / 0.009)
        const collar = min(y - 0.45, 0.104 - hypot(x, z + 0.01))
        if (look.wear === 'robe') return blend(top, [0.42, 0.42, 0.42], edge(collar - 0.014))
        if (look.sack) {
          // White fur along the opening and the hem, a broad belt.
          if (y > 0.028 && y < 0.082) return z > 0 && abs(x) < 0.032 ? [0.62, 0.42, 0.14] : [0.02, 0.016, 0.014]
          return blend(top, accent, max(edge(min(y - 0.42, 0.124 - hypot(x, z + 0.01))), edge(-0.345 - y), z > 0 ? edge(0.038 - abs(x)) : 0))
        }
        // Shadows along the lapped front and under the flaps of the pockets.
        const s = abs(x)
        const seam = z > 0 ? max(exp(-(((x + 0.017) / 0.0035) ** 2)), exp(-(((y - 0.009) / 0.0045) ** 2)) * edge(min(s - 0.054, 0.134 - s))) : 0
        return blend(top, [0.004, 0.004, 0.006], 0.72 * seam)
      }, look.wear === 'coat' ? 2 : 1),
      sleeve ? felt() : cloth,
      chest,
    )
  if (sleeve && !look.sack) {
    // Stripes near the ends of the scarf, and four horn buttons.
    const wrap = yield* skinOf('scarf')
    const pale = blend(accent, [0.8, 0.76, 0.66], 0.8)
    part(yield* dress(wrap, (x, y) => blend(blend(accent, pale, y < 0.4 && y > 0.19 && sin(y * 190) > 0.55 ? 1 : 0), [0, 0, 0], 0.1 + 0.1 * sin(atan2(x, 1) * 300)), 3), felt(), chest)
    for (const y of [0.31, 0.225, 0.14, 0.055]) {
      let z = 0
      for (let i = 0; i < trunk.position.length; i += 3) if (abs(trunk.position[i] - 0.006) < 0.01 && abs(trunk.position[i + 1] - y) < 0.01) z = max(z, trunk.position[i + 2])
      const button = part(sphere(0.0115, 16, 8, (a) => (a < 0.5 ? [0.02, 0.012, 0.008] : [0.075, 0.045, 0.026])), wet, chest)
      button.position.set(0.006, y, z)
      button.scale.set(1, 1, 0.42)
    }
  }
  if (plan.collar) part(yield* dress(yield* skinOf('collar'), () => [0.4, 0.41, 0.42]), cloth, chest)
  if (look.sack) {
    const burlap = rgb('#8a6a42')
    const load = yield* skinOf('sack')
    part(yield* dress(load, (x, y) => blend(burlap, [0.05, 0.03, 0.015], 0.18 + 0.16 * sin(x * 160) * sin(y * 160))), cloth, chest)
  }
  yield
  // Shoulders, elbows, hips and knees turn as nested groups.
  const upper = yield* skinOf('upper')
  const joint = (into: Group, x: number, y: number, z: number) => {
    const g = new Group()
    g.position.set(x, y, z)
    into.add(g)
    return g
  }
  const arms: { shoulder: Group; elbow: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const lower = yield* skinOf(s > 0 ? 'right' : 'left')
    const shoulder = joint(body, s * (f.shoulder - 0.012 + (look.sack ? 0.03 : 0)), 0.386, -0.01),
      elbow = joint(shoulder, 0, -0.27 * f.arm, 0)
    shoulder.scale.setScalar(1)
    const a = part(yield* dress(upper, () => (jumper ? plain : top), sleeve ? 1 : 1 / 3), jumper ? sleeves : sleeve ? felt() : cloth, shoulder)
    // A coat is thicker than a jumper on the arms as well.
    a.scale.set(sleeve ? 1.13 : 1.03, f.arm, sleeve ? 1.13 : 1.03)
    const wrist = -0.237
    for (const b of [
      part(yield* dress(sleeve ? cut(lower, (y) => y >= wrist) : lower, () => (jumper ? plain : top), sleeve ? 1 : 1 / 4), jumper ? sleeves : sleeve ? felt() : cloth, elbow),
      // Nobody goes out without mittens.
      sleeve
        ? part(yield* dress(cut(lower, (y) => y < wrist), (_x, y) => (look.sack ? [0.05, 0.035, 0.025] : y > -0.265 ? accent : blend(accent, legs, 0.35))), look.sack ? cloth : felt(), elbow)
        : part(yield* dress(yield* skinOf(s > 0 ? 'handRight' : 'handLeft'), handPaint(skin, plan[s > 0 ? 'handRight' : 'handLeft']!.key, seed)), flesh, elbow),
    ])
      b.scale.set(s * f.arm, f.arm, f.arm)
    arms.push({ shoulder, elbow, s })
  }
  yield
  const hip = yield* skinOf('thigh')
  const calf = yield* skinOf('shin')
  const limbs: { top: Group; knee: Group; s: number }[] = []
  for (const s of [-1, 1]) {
    const top = joint(body, s * 0.082, -0.03, 0),
      knee = joint(top, 0, -0.42 * f.leg, 0)
    part(yield* dress(hip, () => legs), cloth, top).scale.set(1, f.leg, 1)
    part(yield* dress(calf, (_x, y) => (y < -0.455 ? [0.012, 0.01, 0.01] : y < -0.3 ? leather : legs)), cloth, knee).scale.set(1, f.leg, 1)
    limbs.push({ top, knee, s })
  }
  yield
  // The head sits on a neck that disappears in the collar.
  const neck = joint(body, 0, sleeve ? 0.546 : 0.558, 0.002)
  neck.scale.setScalar(f.head)
  const visage = yield* skinOf('face')
  const picture = yield* skinOf('tint')
  const who = traits(look)
  const voice: Voice = voices.get(plan.tint!.key) ?? { value: new Vector4(0, 0.0262 * mouth(who), 0.098 - 0.0696 * who.long, who.long) }
  voices.set(plan.tint!.key, voice)
  {
    const g = yield* dress(visage, () => plain)
    const uv = g.attributes.uv
    for (let i = 0; i < visage.position.length / 3; i++) {
      const [x, y, z] = visage.position.subarray(3 * i, 3 * i + 3)
      // The picture shows the front. Neck and nape take the even skin of the brow.
      const behind = ease((-0.008 - z) / 0.022)
      uv.setXY(i, ...pictured(x, y + (0.15 + 0.12 * (y - 0.05) - y) * behind))
    }
    part(g, complexionOf(plan.tint!.key, picture.image!, voice), neck)
  }
  yield
  const hairy = (s: Skin, dark: number): Geometry => {
    const n = s.position.length / 3,
      color = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) color[3 * i + k] = hair[k] * dark * s.shade[i]
    const g = new Geometry()
    g.setAttribute('position', new BufferAttribute(s.position, 3))
    g.setAttribute('normal', new BufferAttribute(s.normal, 3))
    g.setAttribute('uv', new BufferAttribute(s.uv ?? new Float32Array(2 * n), 2))
    g.setAttribute('color', new BufferAttribute(color, 3))
    g.index = new BufferAttribute(s.index, 1)
    return g
  }
  part(hairy(yield* skinOf('hair'), 0.62), under, neck)
  within(part(hairy(yield* skinOf('locks'), 1.75), strands, neck), look.beard === 'long' ? 45 : 15)
  yield
  if (plan.hat)
    part(
      yield* dress(yield* skinOf('hat'), (x, y, z) => {
        if (look.sack) {
          const brim = 0.156 + 0.1 * (-z - 0.01)
          return (y < brim + 0.0225 && x < 0.112) || hypot(x - 0.124, y - 0.236, z + 0.112) < 0.036 ? [1.75, 1.72, 1.66] : [top[0] * 1.5, top[1] * 1.5, top[2] * 1.5]
        }
        const rib = 0.9 + 0.12 * sin(atan2(x, -z) * 40)
        const c = y > 0.225 || (y > 0.176 && y < 0.187) ? accent : top
        return [c[0] * rib * 1.5, c[1] * rib * 1.5, c[2] * rib * 1.5]
      }, 3),
      locks,
      neck,
    )
  if (look.crown) part(paperCrown(), foil(look.crown), neck)
  yield
  // Eyes: a wet ball that looks around, and lids that close over it.
  const iris = rgb(look.tint === '#241a16' || look.tint === '#4a3021' ? '#6a4526' : ['#6f8fa0', '#7d8f74', '#5f86a8'][seed % 3])
  const balls = [-1, 1].map((s) => {
    const ball = joint(neck, s * eye.x, eye.y, eye.z)
    part(sphere(eye.r, 56, 44, (a, b) => {
      if (a < 0.19) return [0.004, 0.004, 0.005]
      if (a < 0.565) {
        const spoke = 0.72 + 0.34 * sin(b * 23 + 3 * sin(b * 7)) * sin(b * 41 + a * 9)
        const light = blend(blend(iris, [0.24, 0.13, 0.05], 0.35 * (1 - ease((a - 0.2) / 0.1))), [0.008, 0.01, 0.014], ease((a - 0.5) / 0.06))
        return [light[0] * spoke, light[1] * spoke, light[2] * spoke]
      }
      const vein = 0.06 * max(0, sin(b * 9 + 4 * sin(a * 7)))
      return blend([0.42, 0.385, 0.36], [0.38, 0.2, 0.17], ease((a - 0.63) / 0.7) + vein)
    }), wet, ball)
    return ball
  })
  const lids = joint(neck, 0, eye.y, eye.z)
  for (const s of [-1, 1]) part(lid(eye.r + 0.0002, blend([skin[0] * 0.7, skin[1] * 0.62, skin[2] * 0.6], [0.4, 0.15, 0.12], 0.14), blend(hair, [0.02, 0.012, 0.01], 0.7)), flesh, lids).position.set(s * eye.x, 0, 0)
  if (look.glasses) {
    const rim = new SurfaceMaterial({ color: '#2a2320', roughness: 0.35, metalness: 0.4 })
    const g = yield* skinOf('glasses')
    part(yield* dress(g, () => [1, 1, 1]), rim, neck)
  }

  // Whoever sits over coffee has a mug in the right hand.
  let cup: Group | undefined
  if (pose === 'mug') {
    cup = joint(arms[1].elbow, -0.05 * f.arm, -0.302 * f.arm, 0.004)
    const mug = yield* skinOf('mug')
    const glaze = rgb(['#d8d2c2', '#39566e', '#8d3a2e'][seed % 3])
    part(yield* dress(mug, (x, y, z) => (hypot(x, z) < 0.0325 && y > 0 ? [0.03, 0.014, 0.006] : glaze)), wet, cup)
  }
  const sitting = seat > 0
  const upright = 0.03 + 0.42 * f.leg + 0.475 * f.leg
  body.position.y = sitting ? seat / root.scale.x + 0.075 : upright
  const seated = body.position.y
  let folded = 0
  for (const { top, knee, s } of limbs) {
    if (!sitting) continue
    const drop = (body.position.y - 0.03 - 0.475 * f.leg) / (0.42 * f.leg)
    const a = Math.acos(max(-0.2, min(1, drop)))
    folded = a
    top.rotation.set(-a, s * 0.12, 0, 'YXZ')
    knee.rotation.x = a + (look.build === 'child' ? 0.1 : -0.05)
  }
  const rest: Record<Pose, [V, number, number?][]> = {
    stand: [
      [[0.07, 0.22, -0.075], -0.3],
      [[0.03, -0.25, 0.07], -0.38],
    ],
    // Both hands at the bar of the snow scoop.
    push: [
      [[-0.62, 0.1, -0.03], -0.52],
      [[-0.62, -0.1, 0.03], -0.52],
    ],
    // Both fists around the pole of a star.
    bear: [
      [[-0.18, 0.66, -0.24], -1.1],
      [[-0.18, -0.53, 0.2], -1.61],
    ],
    // One hand lies on the back of the other. The angles are worked out for
    // the arms of each build; the last one turns the forearm about itself.
    clasp: {
      man: [
        [[0.39, 1.9, -0.56], -1.11, -0.85],
        [[0.35, -1.87, 0.59], -0.99, 0.84],
      ],
      woman: [
        [[0.33, 1.89, -0.51], -0.96, -0.78],
        [[0.25, -1.8, 0.53], -0.81, 0.69],
      ],
      child: [
        [[0.32, 1.88, -0.5], -0.91, -0.74],
        [[0.23, -1.79, 0.52], -0.75, 0.65],
      ],
    }[look.build] as [V, number, number][],
    sit: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.46, -0.26, 0.05], -0.74],
    ],
    mug: [
      [[-0.42, 0.22, -0.05], -0.78],
      [[-0.55, -0.5, 0.06], -1.62],
    ],
    table: [
      [[-0.66, 0.5, -0.05], -1.02],
      [[-0.7, -0.45, 0.05], -0.98],
    ],
  }
  // A hymn book for those who rise when the organ begins.
  const book = new Group()
  if (sitting && !cup) {
    const cover = new SurfaceMaterial({ color: '#33120f', roughness: 0.6 }),
      paper = new SurfaceMaterial({ color: '#e9dfc8', roughness: 0.9 })
    for (const s of [-1, 1]) {
      const board = new Mesh(new BoxGeometry(0.098, 0.006, 0.158), cover),
        leaf = new Mesh(new BoxGeometry(0.092, 0.011, 0.148), paper)
      for (const [m, y] of [[board, -0.008], [leaf, 0]] as const) {
        m.position.set(s * 0.047, y + 0.008, 0)
        m.rotation.z = s * 0.16
        m.castShadow = m.receiveShadow = true
        book.add(m)
      }
    }
    book.position.set(0, 0.425 - 0.15 * f.arm, 0.39 * f.arm)
    book.rotation.x = -0.55
    body.add(book)
  }
  book.visible = false
  let risen = 0
  // Nobody sits or holds the head quite like the neighbour.
  const slouch = sitting ? 0.03 + 0.025 * (seed % 5) : 0,
    tilt = 0.035 * ((seed % 7) / 3 - 1),
    ease2 = pose === 'sit' ? 0.07 * ((seed % 11) / 5 - 1) : 0
  const lean = seed % 2 ? 1 : -1
  // Whoever waits in the cold puts the hands into the pockets.
  const pockets = sleeve && pose !== 'push' && pose !== 'bear' && !look.sack && look.build !== 'child' && seed % 3 !== 0
  // Some look more sleepily into the world than others.
  const heavy = -0.42
  let glance = 0,
    aside = 0,
    lift = 0,
    until = 0
  let blink = 1.5 + 3 * Math.random(),
    yaw = 0,
    turned = 0,
    turning = false,
    pitch = 0,
    lively = 0,
    song = 0
  const phase = Math.random() * 9
  const update: Figure['update'] = (t, dt, toward, talking = false, stride) => {
    const k = 1 - exp(-dt * 3.2)
    const idle = 0.09 * sin(0.31 * t + phase) + 0.05 * sin(0.83 * t + 2 * phase)
    const seen = toward && abs(toward.yaw) < 1.9
    // Whoever stands turns to the visitor with the whole body, unhurried.
    const whole = !sitting && stride === undefined && pose !== 'push' && pose !== 'bear' && !look.sack
    const goal = whole && seen && (abs(toward.yaw - turned) > 0.42 || turning) ? toward.yaw : whole ? turned : 0
    turning = whole && abs(goal - turned) > 0.06
    turned += max(-1.5 * dt, min(1.5 * dt, (goal - turned) * k))
    const reach = sitting ? 0.8 : 0.7
    yaw += ((seen ? max(-reach, min(reach, toward.yaw - turned)) : idle * 1.6) - yaw) * k
    pitch += ((seen ? max(-0.5, min(0.42, toward.pitch)) : 0.05) - pitch) * k
    lively += (Number(talking === true) - lively) * k
    song += (Number(talking === 'song') - song) * k
    // Syllables of different length. Singers hold the vowels.
    const talk = max(0, 0.18 + 0.55 * sin(12.7 * t + 2.2 * sin(3.1 * t + phase)) + 0.35 * sin(7.1 * t + phase))
    voice.value.x = min(1, lively * talk + song * (0.4 + 0.3 * sin((t * Math.PI) / 0.54) ** 2)) * (look.beard ? 0.7 : 1)
    const nod = lively * 0.045 * sin(t * 5.3)
    // Singers lift the chin and sway with the bars, all of them together.
    const bar = sin((t * Math.PI) / 2.16)
    // Shoulders tilt against the hips.
    chest.rotation.z = sitting || stride !== undefined ? 0 : 0.03 * lean
    neck.rotation.set(-pitch * (1 - 0.7 * song) - 0.85 * slouch * (1 - risen) + nod - song * (0.1 + 0.04 * sin((t * Math.PI) / 1.08)), yaw * (1 - 0.6 * song), tilt + idle * 0.25 + lively * 0.04 * sin(t * 2.1) + song * 0.07 * bar, 'YXZ')
    // Breath lifts the chest and the shoulders a little.
    const breath = sin(t * 1.45 + phase)
    const stout = look.sack ? 1.06 : 1
    chest.scale.set(stout + 0.004 * breath, 1, stout * stout + 0.012 * breath)
    const walk = stride === undefined ? 0 : sin(stride)
    if (!sitting) {
      body.rotation.set(0, turned + yaw * 0.12, (stride === undefined ? -0.034 * lean : 0) + 0.01 * sin(0.42 * t + phase))
      body.position.x = stride === undefined ? -0.026 * lean : 0
      if (stride !== undefined) {
        body.position.y = 0.03 + 0.895 * f.leg - 0.022 * abs(sin(stride))
        for (const { top, knee, s } of limbs) {
          top.rotation.x = -0.4 * walk * s
          knee.rotation.x = 0.12 + 0.62 * max(0, cos(stride) * s)
        }
      } else
        for (const { top, knee, s } of limbs) {
          // The weight rests on one leg, the other foot stands aside.
          const free = s === lean
          top.rotation.set(free ? -0.11 : 0.015, s * (free ? 0.26 : 0.12), s * (free ? 0.03 : -0.01) + lean * 0.034, 'YXZ')
          knee.rotation.x = free ? 0.14 : 0
        }
    } else {
      // Everybody gets up for the hymn, one a little sooner than the other.
      const wish = talking === 'song' && !cup ? 1 : 0
      risen += Math.sign(wish - risen) * min(abs(wish - risen), dt / (1.5 + 0.35 * sin(phase * 7)))
      const u = ease(risen),
        a = folded * (1 - u),
        lean = 0.5 * sin(Math.PI * u) * (1 - 0.4 * u) + slouch * (1 - u)
      body.position.y = seated + (upright - seated) * u
      // The feet stay where they are. The hips come over them.
      body.position.z = 0.42 * f.leg * (sin(folded) - sin(a)) - 0.12 * sin(Math.PI * u)
      body.rotation.set(lean, yaw * 0.1, song * 0.028 * bar)
      for (const { top, knee, s } of limbs) {
        top.rotation.set(-a - lean, s * 0.12 * (1 - u), 0, 'YXZ')
        knee.rotation.x = a + (look.build === 'child' ? 0.1 : -0.05) * (1 - u) + 0.02 * u
      }
      book.visible = risen > 0.74
    }
    for (const { shoulder, elbow, s } of arms) {
      const [[a, b, c], e, twist = 0] = rest[pose][s < 0 ? 0 : 1]
      if (pockets && stride === undefined && !(s > 0 && lively > 0.3)) {
        shoulder.rotation.set(0.64 + 0.01 * breath, -s * 0.62, s * 0.1, 'YXZ')
        elbow.rotation.set(-1.36, 0, 0)
        continue
      }
      // The right hand helps with the story.
      if (look.sack && s > 0) {
        // The fist holds the sack over the shoulder.
        shoulder.rotation.set(-0.5 + 0.03 * walk, -0.12, 0.12, 'YXZ')
        elbow.rotation.set(-2.36, 0, 0)
        continue
      }
      if (risen > 0.3) {
        const v = ease((risen - 0.3) / 0.45)
        shoulder.rotation.set(-0.36 * v + a * (1 - v) + 0.012 * breath, -s * 0.36 * v + b * (1 - v), 0, 'YXZ')
        elbow.rotation.set(-1.52 * v + e * (1 - v), 0, 0)
        continue
      }
      const tell = s > 0 && pose !== 'mug' && pose !== 'push' && pose !== 'bear' ? lively : 0
      const sip = pose === 'mug' && s > 0 ? ease((sin(0.23 * t + phase) - 0.86) / 0.1) : 0
      shoulder.rotation.set(
        a + s * ease2 + 0.012 * breath + (pose === 'push' ? 0.02 : 0.42) * walk * s - tell * (0.1 + 0.12 * sin(t * 2.7)) - 0.42 * sip,
        b + tell * 0.35,
        c + 0.04 * tell + (look.sack ? 0.2 * s : 0),
        'YXZ',
      )
      elbow.rotation.set(e - 1.6 * s * ease2 - tell * (0.2 + 0.24 * sin(t * 3.4 + 1)) - 0.62 * sip - (pose === 'push' ? 0.02 : 0.2) * abs(walk), twist * (1 - 0.6 * tell), 0)
      if (cup && s > 0) cup.rotation.x = -shoulder.rotation.x - elbow.rotation.x - 0.75 * sip
    }
    blink -= dt
    if (blink < 0) blink = 2 + 4 * Math.random()
    const shut = max(0, 1 - abs(blink - 0.09) / 0.09)
    lids.rotation.x = heavy + (0.66 + (old ? 0.04 : 0) - heavy) * shut
    // Eyes lead, the head follows. In between they jump a little.
    until -= dt
    if (until < 0) {
      until = 0.5 + 2.4 * Math.random() ** 2
      const wide = seen ? 0.035 : 0.24
      aside = wide * (2 * Math.random() - 1)
      lift = 0.5 * wide * (2 * Math.random() - 1)
    }
    const ahead = seen ? max(-0.38, min(0.38, toward.yaw - turned - yaw)) : 0,
      above = seen ? max(-0.2, min(0.2, toward.pitch - pitch)) : 0
    glance += (ahead + aside - glance) * (1 - exp(-dt * 22))
    for (const ball of balls) ball.rotation.set(-above - lift, glance, 0, 'YXZ')
  }
  // Knitwear and folds do not show from across the square.
  const all: Mesh[] = []
  root.traverse((o) => {
    if (o instanceof Mesh) all.push(o)
  })
  for (const part of all) {
    if (part.material === strands) continue
    if (part.geometry.index!.count < 1200) {
      if (part.geometry.bounds ? part.geometry.bounds.radius < 0.05 : part.geometry.computeBoundingSphere().radius < 0.05) within(part, 16)
      continue
    }
    const twin = standIn(part, yield* coarser(part.geometry, part.parent === neck ? 0.0095 : 0.021), 8.5)
    twin.castShadow = false
    part.add(twin)
    yield
  }
  update(0, 1)
  return { root, update }
}
// Blood shows at the knuckles and tips, the palm is paler, nails are smooth.
function handPaint(skin: V, key: string, seed: number) {
  const all = fingers(key.slice(5) as Parameters<typeof fingers>[0])
  const red = blend(skin, [0.56, 0.17, 0.11], 0.42),
    pale = blend(skin, [0.78, 0.46, 0.35], 0.3),
    nail = blend(skin, [0.86, 0.52, 0.45], 0.55)
  return (x: number, y: number, z: number): V => {
    let c = blend(skin, pale, ease((-x - 0.004) / 0.012) * ease((y + 0.33) / 0.02))
    let warm = 0.16 + 0.2 * sin(x * 130 + seed) * sin(y * 95 + seed) * sin(z * 110)
    let shine = 0
    for (const { at, nail: n, out } of all) {
      at.forEach((p, k) => {
        const outer = k < 3 ? ease(((x - p[0]) * out[0] + (y - p[1]) * out[1] + (z - p[2]) * out[2]) / 0.006) : 1
        warm = max(warm, [0.8, 0.7, 0.5, 0.85][k] * outer * exp(-((hypot(x - p[0], y - p[1], z - p[2]) / 0.013) ** 4)))
      })
      const high = (x - n[0]) * out[0] + (y - n[1]) * out[1] + (z - n[2]) * out[2]
      shine = max(shine, (1 - ease((hypot(x - n[0], y - n[1], z - n[2]) - 0.0042) / 0.0022)) * ease((high + 0.004) / 0.002))
    }
    c = blend(c, red, max(0, warm))
    // A vein or two under the skin of the back.
    const vein = x > 0.004 ? 0.12 * exp(-(((z - 0.006 - 0.05 * (y + 0.29) - 0.003 * sin(y * 120)) / 0.0022) ** 2)) * ease((y + 0.315) / 0.01) : 0
    return blend(blend(c, [0.3, 0.36, 0.42], vein), nail, shine)
  }
}
const wet = new SurfaceMaterial({ vertexColors: true, roughness: 0.13 })
// A ball whose pole looks along +z. The paint depends on the angle to it.
function sphere(r: number, n: number, m: number, paint: (angle: number, around: number) => V, to = Math.PI) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = (j / m) ** 1.35 * to,
        b = (i / n) * Math.PI * 2
      const p = [sin(a) * cos(b), sin(a) * sin(b), cos(a)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...paint(a, b))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
// Half a shell over the eye. Its lower edge carries the lashes.
function lid(r: number, tone: V, edge: V) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const n = 20,
    m = 9
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      // From the rim, just above the middle of the eye, over the top.
      const lift = 0.3 + (j / m) * 1.5,
        b = (i / n) * Math.PI
      const p = [cos(b), sin(b) * sin(lift), sin(b) * cos(lift)]
      position.push(...p.map((v) => v * r))
      normal.push(...p)
      color.push(...(j ? tone : edge))
      uv.push(i / n, j / m)
      if (i === n || j === m) continue
      const k = j * (n + 1) + i
      index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const g = new Geometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.index = new BufferAttribute(new Uint32Array(index), 1)
  return g
}
