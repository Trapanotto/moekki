import { Matrix4, Vector2, Vector3, Vector4 } from './math.ts'
import {
  BackSide,
  Camera,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  Node3D,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  SurfaceMaterial,
  Texture,
  structure,
  type Shader,
} from './scene.ts'
import { Device, type Program } from './gpu.ts'
import { LightRig } from './light.ts'
import { LakeMirror, RenderTarget, type FullScreenQuad } from './targets.ts'
import { source } from './glsl.ts'

type Variant = { program: Program; uniforms: Shader['uniforms'] }
type Item = {
  mesh: Mesh
  style: Material
  start: number
  count: number
  solid?: Variant
  depth?: Variant
  display?: Variant
  motion?: Variant
  held: boolean
  z: number
  // Draws of the same rank share a material, of the same look a kind of mesh.
  rank: number
  look: number
}
const makeItem = (
  mesh: Mesh,
  style: Material,
  start = 0,
  count = mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count,
): Item => ({
  mesh,
  style,
  start,
  count,
  held: false,
  z: 0,
  rank: rankOf(style),
  look: mesh instanceof InstancedMesh ? (mesh.instanceColor ? 2 : 1) : 0,
})
const ranks = new Map<Material, number>()
function rankOf(m: Material) {
  let rank = ranks.get(m)
  if (rank === undefined) ranks.set(m, (rank = ranks.size))
  return rank
}
type Kind = 'solid' | 'depth' | 'display' | 'motion'
// Everything one camera needs to describe movement between two frames.
export type Motion = {
  target: RenderTarget
  // Offset of the sampling grid in pixels.
  jitter: Vector2
  clip: Matrix4
  previous: Matrix4
}

// With roll, the horizon tilts. Keep the higher of the two edge
// intersections instead of drawing a full lake reflection on every step.
// Include the largest wave displacement and the filtering footprint.
export function mirrorRows(view: Matrix4, projection: Matrix4, height: number, margin: number) {
  const v = view.elements
  if (Math.abs(v[4]) > 0.05 || v[5] < 0.0001) return height
  const slope = Math.abs(v[4] / projection.elements[0])
  const horizon = ((v[6] + slope) * projection.elements[5]) / v[5]
  return Math.min(height, Math.max(0, Math.ceil(height * (0.5 + 0.5 * horizon + margin)) + 20))
}

// Normalized frustum planes in world space. Test the largest scaled axis
// of each batch so whole stands of trees can be discarded with six dots.
function frustum(vp: Matrix4, top = 1) {
  const m = vp.elements,
    planes = []
  for (let i = 0; i < 3; i++)
    for (const sign of [-1, 1]) {
      const edge = i === 1 && sign === -1 ? top : 1
      const x = m[3] * edge + m[i] * sign,
        y = m[7] * edge + m[i + 4] * sign,
        z = m[11] * edge + m[i + 8] * sign
      const len = Math.hypot(x, y, z)
      planes.push(new Vector4(x / len, y / len, z / len, (m[15] * edge + m[i + 12] * sign) / len))
    }
  return planes
}
const center = new Vector3(),
  corner = new Vector3()
// Things smaller than about a pixel cost a draw call and show nothing. The
// limit is the smallest visible radius at a distance of one metre.
function inFrame(o: Mesh, planes: Vector4[], eye?: Vector3, limit = 0, modest = false) {
  if (!o.frustumCulled) return true
  const lead = o.lead ?? o
  const obj = lead instanceof InstancedMesh ? lead : lead.geometry
  const b = obj.bounds ?? obj.computeBoundingSphere()
  const m = o.matrixWorld.elements,
    { around } = o
  if (around.moves !== o.moves || around.of !== b) {
    center.copy(b.center).applyMatrix4(o.matrixWorld)
    around.x = center.x
    around.y = center.y
    around.z = center.z
    around.r =
      b.radius *
      Math.sqrt(
        Math.max(
          m[0] ** 2 + m[1] ** 2 + m[2] ** 2,
          m[4] ** 2 + m[5] ** 2 + m[6] ** 2,
          m[8] ** 2 + m[9] ** 2 + m[10] ** 2,
        ),
      )
    around.of = b
    around.moves = o.moves
  }
  center.set(around.x, around.y, around.z)
  const radius = around.r
  for (const p of planes) if (center.x * p.x + center.y * p.y + center.z * p.z + p.w < -radius) return false
  if (eye) {
    const away = Math.hypot(center.x - eye.x, center.y - eye.y, center.z - eye.z)
    if (radius < limit * away) return false
    const [from, to] = modest ? o.modest : o.range
    let gap = Math.max(0, away - radius)
    // The box is much closer to the truth for broad, flat or tall things.
    if (b.box && (from > 0 || to < Infinity) && m[0] === 1 && m[5] === 1 && m[10] === 1) {
      const { center: c, half: h } = b.box
      gap = Math.hypot(
        Math.max(0, Math.abs(c.x + m[12] - eye.x) - h.x),
        Math.max(0, Math.abs(c.y + m[13] - eye.y) - h.y),
        Math.max(0, Math.abs(c.z + m[14] - eye.z) - h.z),
      )
    }
    if (gap < from || gap >= to) return false
  }
  // Shaders and streamed geometry may place their points elsewhere.
  if (!b.box || radius < 1 || o instanceof Points || o instanceof Sprite || o.material instanceof ShaderMaterial) return true
  if (o.geometry.attributes.position.version > 1) return true
  const { half } = b.box
  corner.copy(b.box.center).applyMatrix4(o.matrixWorld)
  for (const p of planes) {
    // Leave room for wind, fresh snow and footprints.
    const span =
      0.5 +
      half.x * Math.abs(p.x * m[0] + p.y * m[1] + p.z * m[2]) +
      half.y * Math.abs(p.x * m[4] + p.y * m[5] + p.z * m[6]) +
      half.z * Math.abs(p.x * m[8] + p.y * m[9] + p.z * m[10])
    if (corner.x * p.x + corner.y * p.y + corner.z * p.z + p.w < -span) return false
  }
  return true
}
// Opaque surfaces with a transform of their own. Instanced stands of trees
// and custom shaders keep their place and follow from the camera alone.
const movable = ({ mesh, style }: Item) =>
  style instanceof SurfaceMaterial && !style.transparent && !(mesh instanceof Points)
// Shadows ignore distance, and so do lights and effects without a range.
const ranged = ({ mesh, style }: Item) =>
  style instanceof SurfaceMaterial || [mesh.range, mesh.modest].some(([from, to]) => from > 0 || to < Infinity)
const identity = new Matrix4()
const neutral = new Texture()
neutral.data = new Uint8Array([255, 255, 255, 255])
const flip = new Matrix4().makeScale(1, -1, 1)
const bias = new Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
export class Renderer {
  gl: WebGL2RenderingContext
  device: Device
  private lights: LightRig
  private items = new WeakMap<Mesh, Item[]>()
  private staged = new WeakSet<Mesh>()
  private active: Item[] = []
  private actors: Item[] = []
  private scene!: Scene
  private mirror?: LakeMirror
  private target: RenderTarget | null = null
  private ratio = 1
  private pass = 0
  private view = new Matrix4()
  private projection = new Matrix4()
  private eye = new Vector3()
  private mirrored = false
  private modelView = new Matrix4()
  private tint = new Vector4()
  private glow = new Vector3()
  private haze = new Vector4()
  private stats = { frame: 0, calls: 0, triangles: 0, points: 0 }
  info: {
    render: { calls: number; frame: number; points: number; triangles: number }
    memory: Device['memory']
    reset: () => void
  }
  // One bit per cached light: the moon, then the room lamps. True means all.
  shadowMap: { needsUpdate: boolean | number; animate: boolean } = { needsUpdate: true, animate: false }
  toneMappingExposure = 1
  constructor({
    canvas,
    shadows,
    ...attrs
  }: WebGLContextAttributes & { canvas: HTMLCanvasElement; shadows?: [number, number] }) {
    const gl = canvas.getContext('webgl2', attrs)
    if (!gl) throw Error('WebGL 2 required')
    this.gl = gl
    this.device = new Device(gl)
    this.lights = new LightRig(gl, shadows?.[0], shadows?.[1])
    gl.depthFunc(gl.LEQUAL)
    this.info = {
      render: this.stats,
      memory: this.device.memory,
      reset: () => {
        this.stats.calls = this.stats.triangles = this.stats.points = 0
        this.stats.frame++
      },
    }
  }
  setPixelRatio(r: number) {
    this.ratio = r
  }
  setSize(w: number, h: number) {
    const c = this.gl.canvas
    const width = Math.max(1, Math.floor(w * this.ratio)),
      height = Math.max(1, Math.floor(h * this.ratio))
    if (c.width !== width) c.width = width
    if (c.height !== height) c.height = height
  }
  getDrawingBufferSize(v: Vector2) {
    return v.set(this.gl.drawingBufferWidth, this.gl.drawingBufferHeight)
  }
  setRenderTarget(t: RenderTarget | null) {
    this.target = t
  }
  getRenderTarget() {
    return this.target
  }
  private list(o: Mesh) {
    let entries = this.items.get(o)
    if (entries) return entries
    const m = o.material
    entries = Array.isArray(m)
      ? o.geometry.groups.map((g) => makeItem(o, m[g.materialIndex], g.start, g.count))
      : [makeItem(o, m)]
    this.items.set(o, entries)
    return entries
  }
  private variant(i: Item, key: Kind) {
    if (i[key]) return i[key]
    const { vertexShader, fragmentShader, uniforms } = source(
      i.mesh,
      i.style,
      this.scene,
      key === 'depth' || key === 'motion',
      key === 'display',
      key === 'motion',
    )
    return (i[key] = { program: this.device.program(vertexShader, fragmentShader), uniforms })
  }
  // Submit a batch as soon as its geometry is final. The next batch
  // can be built while the driver copies the previous vertex buffers.
  stageGeometry(scene: Scene) {
    scene.traverse((o) => {
      if (o instanceof Mesh && !this.staged.has(o)) {
        this.device.layout(o)
        this.staged.add(o)
      }
    })
    this.gl.flush()
  }
  // A non-instanced surface can link before a worker has finished its mesh.
  queueMaterial(scene: Scene, style: Material, display: boolean, arrival?: string) {
    const { vertexShader, fragmentShader } = source(null, style, scene, false, display)
    if (arrival)
      this.device.stageProgram(
        vertexShader,
        fragmentShader,
        fragmentShader.replace(scene.lighting.shade, arrival),
      )
    else this.device.program(vertexShader, fragmentShader)
    this.gl.flush()
  }
  // Start linking batches while the CPU builds the rest of the world.
  // Repeating the traversal only visits newly attached variants.
  queue(scene: Scene, display = !this.target, root: Node3D = scene) {
    this.scene = scene
    let linear = !display
    if (display)
      root.traverse((o) => {
        if (o instanceof LakeMirror) linear = true
      })
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return
      for (const i of this.list(o)) {
        if (linear) this.variant(i, 'solid')
        if (display) this.variant(i, 'display')
        if (o.castShadow || (o.dynamicShadow && !i.style.transparent)) this.variant(i, 'depth')
        if (movable(i)) this.variant(i, 'motion')
      }
    })
    this.gl.flush()
  }
  queueScreen(quad: FullScreenQuad, display = false) {
    this.variant(this.list(quad)[0], display ? 'display' : 'solid')
  }
  async compileAsync(scene: Scene, report?: (share: number) => void) {
    this.queue(scene)
    await this.device.prepare(report)
    // Validate all queued framebuffers together before the first draw.
    this.lights.indoorDepth.validate()
    this.lights.sunDepth.validate()
    this.device.targets.validate()
  }
  // Overlap uploads with parallel shader links. Small batches yield to
  // the loading view and keep a long texture upload off the first gesture.
  async preload(scene: Scene, report?: (share: number) => void) {
    const images = new Set<Texture>()
    const meshes: Mesh[] = []
    const collect = (t: unknown) => {
      if (t instanceof Texture && (t.image || t.data)) images.add(t)
    }
    for (const field of Object.values(scene.lighting.uniforms)) collect(field.value)
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      if (!this.staged.has(o)) meshes.push(o)
      for (const item of this.list(o)) {
        const { style } = item
        collect(style.map)
        collect(style.bumpMap)
        collect(style.roughnessMap)
        collect(style.emissiveMap)
        const uniforms = item.solid?.uniforms ?? item.display?.uniforms
        if (uniforms) for (const name in uniforms) collect(uniforms[name].value)
      }
    })
    const reliefs = new Set<Texture>()
    scene.traverse((o) => {
      if (o instanceof Mesh)
        for (const { style } of this.list(o)) if (style.bumpMap && style.bumpScale) reliefs.add(style.bumpMap)
    })
    let done = 0
    const total = meshes.length + images.size + reliefs.size
    const yieldBatch = async () => {
      this.gl.flush()
      report?.(done / total)
      await new Promise((resolve) => setTimeout(resolve, 1))
      return performance.now() + 14
    }
    let limit = performance.now() + 14
    for (const mesh of meshes) {
      this.device.layout(mesh)
      done++
      if (performance.now() >= limit) limit = await yieldBatch()
    }
    for (const image of images) {
      this.device.preload([image])
      done++
      if (performance.now() >= limit) limit = await yieldBatch()
    }
    for (const image of reliefs) {
      this.device.slopes(image)
      done++
      if (performance.now() >= limit) limit = await yieldBatch()
    }
    report?.(1)
  }
  private nodes: Node3D[] = []
  private collected = -1
  private collect(o: Node3D, held = false) {
    if (!o.visible) return
    this.nodes.push(o)
    held ||= o instanceof Camera
    if (o instanceof Mesh) {
      if (o instanceof LakeMirror) this.mirror = o
      for (const item of this.list(o)) {
        item.held = held
        this.active.push(item)
        if (o.dynamicShadow && !item.style.transparent) this.actors.push(item)
      }
    } else if (o instanceof PointLight) this.lights.points.push(o)
    else if (o instanceof HemisphereLight) this.lights.sky = o
    else if (o instanceof DirectionalLight) this.lights.sun = o
    for (const c of o.children) this.collect(c, held)
  }
  private state = -1
  private last?: Item
  private lastKind?: Kind
  private beginPass() {
    this.state = -1
    this.device.beginPass()
    this.last = undefined
    this.pass++
  }
  private draw(i: Item, kind: Kind) {
    const { mesh: o, style: m, start, count } = i
    const gl = this.gl,
      d = this.device
    const moving = kind === 'motion',
      shadow = kind === 'depth' || moving
    let slopes = neutral
    if (!shadow && m.bumpMap && m.bumpScale) {
      const [map, disturbed] = d.slopes(m.bumpMap)
      slopes = map
      if (disturbed) {
        this.state = -1
        this.last = undefined
      }
    }
    const { program, uniforms } = this.variant(i, kind)
    // A run of the same material only changes the place of the object.
    const { last } = this
    const again =
      last !== undefined &&
      last.style === m &&
      last.look === i.look &&
      this.lastKind === kind &&
      last[kind]!.program === program &&
      program.pass === this.pass
    this.last = i
    this.lastKind = kind
    const switched = d.use(program)
    if (program.pass !== this.pass) {
      program.pass = this.pass
      d.uniform('viewMatrix', this.view)
      d.uniform('projectionMatrix', this.projection)
      d.uniform('cameraPosition', this.eye)
      d.uniform('mirrored', this.mirrored)
      if (moving) {
        d.uniform('steadyClip', this.motion!.clip)
        d.uniform('previousClip', this.motion!.previous)
      }
      d.uniform('exposure', this.toneMappingExposure)
      d.uniform('screenHeight', this.target?.height ?? gl.drawingBufferHeight)
      if (program.bindings.has('sunTint')) {
        this.lights.bind(d)
        const lights = this.scene.lighting.uniforms
        for (const name in lights) d.uniform(name, lights[name].value)
      }
    } else if (switched) {
      for (const key of program.volumes) d.uniform(key, this.scene.lighting.uniforms[key]?.value)
    }
    d.uniform('modelMatrix', o.matrixWorld)
    if (moving) d.uniform('previousModel', this.history.get(o)!.matrix)
    if (program.bindings.has('modelViewMatrix'))
      d.uniform('modelViewMatrix', this.modelView.multiply(this.view, o.matrixWorld))
    if (!shadow) d.uniform('receive', o.receiveShadow)
    if (!again) {
      d.uniform('cut', m.alphaTest)
      d.uniform('map', m.map ?? neutral)
    }
    if (!shadow && !again) {
      const fog = this.scene.fog
      d.uniform('haze', this.haze.set(fog.color.r, fog.color.g, fog.color.b, m.fog ? fog.density : 0))
      d.uniform('pointSize', m.size)
      d.uniform('billboardAngle', m.rotation)
      d.uniform('tint', this.tint.set(m.color.r, m.color.g, m.color.b, m.opacity))
      d.uniform(
        'glow',
        this.glow.set(m.emissive.r, m.emissive.g, m.emissive.b).multiplyScalar(m.emissiveIntensity),
      )
      // The resolved, opaque HDR scene carries perceptual roughness in
      // alpha. Leave cutouts, blended geometry and alpha coverage intact.
      d.uniform(
        'writeFinish',
        !!this.target?.depthTexture &&
          !this.mirrored &&
          !m.transparent &&
          !m.alphaToCoverage &&
          m.alphaTest === 0,
      )
      d.uniform('roughness', m.roughness)
      d.uniform('metalness', m.metalness)
      d.uniform('hasMap', !!m.map)
      d.uniform('hasGrain', !!m.roughnessMap)
      d.uniform('hasEmit', !!m.emissiveMap)
      d.uniform('bumpScale', m.bumpMap ? m.bumpScale : 0)
      d.uniform('relief', m.bumpMap ?? neutral)
      d.uniform('slopes', slopes)
      d.uniform('emberMap', m.emissiveMap ?? neutral)
      d.uniform('sunDepth', this.lights.sunDepth)
      d.uniform('indoorDepth', this.lights.indoorDepth)
    }
    if (!again) for (const name in uniforms) d.uniform(name, uniforms[name].value)
    // GL state is sticky within a pass. Adjacent opaque meshes usually
    // share every raster setting, even when their materials differ.
    const e = o.matrixWorld.elements
    const reversed =
      e[0] * (e[5] * e[10] - e[6] * e[9]) -
        e[4] * (e[1] * e[10] - e[2] * e[9]) +
        e[8] * (e[1] * e[6] - e[2] * e[5]) <
      0
    const state =
      Number(m.depthTest) |
      (Number(m.depthWrite) << 1) |
      (Number(m.alphaToCoverage) << 2) |
      (m.side << 3) |
      (Number(m.transparent) << 5) |
      (Number(!!m.blending) << 6) |
      (Number(reversed) << 7) |
      (Number(m.reactive > 0) << 8)
    if (this.state !== state) {
      this.state = state
      if (m.depthTest) gl.enable(gl.DEPTH_TEST)
      else gl.disable(gl.DEPTH_TEST)
      gl.depthMask(!moving && (shadow || m.depthWrite))
      if (m.alphaToCoverage && !shadow) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      if (m.side === DoubleSide) gl.disable(gl.CULL_FACE)
      else {
        gl.enable(gl.CULL_FACE)
        gl.cullFace((m.side === BackSide) !== (shadow && !moving) ? gl.FRONT : gl.BACK)
      }
      gl.frontFace(reversed !== this.mirrored ? gl.CW : gl.CCW)
      if (m.transparent && !shadow) {
        gl.enable(gl.BLEND)
        // The alpha channel of the scene carries roughness. Reactive things
        // raise it above one, which marks the pixel for the next filter.
        const finish = this.target?.depthTexture && !this.mirrored
        if (finish && m.reactive) gl.blendColor(0, 0, 0, 4)
        gl.blendFuncSeparate(
          gl.SRC_ALPHA,
          m.blending ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
          finish ? (m.reactive ? gl.CONSTANT_ALPHA : gl.ZERO) : gl.ONE,
          finish ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
        )
      } else gl.disable(gl.BLEND)
    }
    const { indexType } = d.layout(o)
    const n = o instanceof InstancedMesh ? o.count : 1
    const mode = o instanceof Points ? gl.POINTS : gl.TRIANGLES
    if (o.geometry.index)
      gl.drawElementsInstanced(mode, count, indexType, start * o.geometry.index.array.BYTES_PER_ELEMENT, n)
    else gl.drawArraysInstanced(mode, start, count, n)
    this.stats.calls++
    if (mode === gl.POINTS) this.stats.points += count * n
    else this.stats.triangles += (count * n) / 3
  }

  private paint(view: Matrix4, projection: Matrix4, mask: number, shadow: boolean, mirror: boolean, top = 1) {
    this.beginPass()
    this.mirrored = mirror
    this.view = view
    this.projection = projection
    if (!shadow) this.eye.set(0, 0, 0).applyMatrix4(view.clone().invert())
    const planes = frustum(new Matrix4().multiply(projection, view), top)
    const queue: Item[] = []
    // The light probes only need the broad shapes, the lake a little more.
    const height = mirror ? this.mirror!.target.height : (this.target?.height ?? this.gl.drawingBufferHeight)
    const pixels = this.probing ? 1.6 : mirror ? (this.light ? 2.2 : 1) : this.light ? 1 : 0.55
    const limit = (2 * pixels) / (projection.elements[5] * (this.probing ? 128 : height))
    for (const i of this.active) {
      const o = i.mesh
      if (
        !(o.layers.mask & mask) ||
        ((mirror || this.probing) && o === this.mirror) ||
        (this.probing && (i.held || i.style.transparent || o instanceof Points)) ||
        (shadow && !o.castShadow) ||
        !inFrame(o, planes, shadow || !ranged(i) ? undefined : this.eye, limit, this.light)
      )
        continue
      if (!shadow) {
        const v = view.elements,
          m = o.matrixWorld.elements
        // Walls and ground tiles share one origin. Their middle tells which
        // of them is nearer. Blended things keep the order they were made for.
        i.z =
          i.style.transparent || !o.frustumCulled
            ? v[2] * m[12] + v[6] * m[13] + v[10] * m[14] + v[14]
            : v[2] * center.x + v[6] * center.y + v[10] * center.z + v[14]
      }
      queue.push(i)
    }
    // Keep each material together, the nearest first. This saves more time on
    // a slow processor than a strict order from front to back does.
    const near = this.near
    near.clear()
    if (!shadow && this.light)
      for (const i of queue) if (!i.style.transparent) near.set(i.rank, Math.max(near.get(i.rank) ?? -Infinity, i.z))
    if (!shadow)
      queue.sort(
        (a, b) =>
          Number(a.style.transparent) - Number(b.style.transparent) ||
          a.mesh.renderOrder - b.mesh.renderOrder ||
          (a.style.transparent
            ? a.z - b.z
            : (near.size && (near.get(b.rank)! - near.get(a.rank)! || a.rank - b.rank)) || b.z - a.z),
      )
    const kind = shadow ? 'depth' : !mirror && !this.target ? 'display' : 'solid'
    for (const item of queue)
      if (item.mesh === this.mirror && kind !== 'depth') this.drawLake(item, kind)
      else this.draw(item, kind)
  }
  // Ask the graphics card whether any of the lake shows between the trees and
  // houses. If not, its reflection of the whole scene can be left out.
  private sight?: WebGLQuery
  private asked = false
  private unseen = 0
  private drawLake(item: Item, kind: Kind) {
    const gl = this.gl
    if (this.asked && gl.getQueryParameter(this.sight!, gl.QUERY_RESULT_AVAILABLE)) {
      this.unseen = gl.getQueryParameter(this.sight!, gl.QUERY_RESULT) ? 0 : this.unseen + 1
      this.asked = false
      this.mirror!.hidden = this.unseen > 3
    }
    const ask = !this.asked
    if (ask) gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, (this.sight ??= gl.createQuery()!))
    this.draw(item, kind)
    if (ask) gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
    this.asked = true
  }
  screen(quad: FullScreenQuad, region?: [number, number, number, number]) {
    this.beginPass()
    this.mirrored = false
    this.device.targets.bind(this.target, region, !region)
    this.view = this.projection = identity
    this.draw(this.list(quad)[0], this.target ? 'solid' : 'display')
  }
  // The light mode leaves out small things earlier.
  light = false
  private probing = false
  // Photograph the surroundings with the scene collected by the last frame.
  // Hands, tools, mist and the mirrored lake stay out of the picture.
  photograph(
    target: RenderTarget,
    region: [number, number, number, number],
    view: Matrix4,
    projection: Matrix4,
    mask: number,
  ) {
    const old = this.target
    this.target = target
    this.probing = true
    this.device.targets.bind(target, region)
    try {
      this.paint(view, projection, mask, false, false)
    } finally {
      this.probing = false
      this.target = old
    }
  }
  private near = new Map<number, number>()
  private motion?: Motion
  private frame = 0
  private history = new WeakMap<Mesh, { matrix: Matrix4; frame: number }>()
  private paintMotion(view: Matrix4, projection: Matrix4, mask: number) {
    const gl = this.gl
    this.device.targets.bind(this.motion!.target)
    this.beginPass()
    this.mirrored = false
    this.view = view
    this.projection = projection
    const planes = frustum(new Matrix4().multiply(projection, view))
    // The resolved depth holds one sample of each edge. Lean towards the
    // camera so that the same surface always passes its own depth test.
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(-1.5, -12)
    for (const item of this.active) {
      const { mesh } = item
      const last = this.history.get(mesh)
      if (last?.frame !== this.frame - 1 || !(mesh.layers.mask & mask) || !movable(item)) continue
      const now = mesh.matrixWorld.elements,
        was = last.matrix.elements
      let moved = mesh.posed
      for (let i = 0; i < 16 && !moved; i++) moved = Math.abs(now[i] - was[i]) > 2e-6
      if (moved && inFrame(mesh, planes, this.eye, 0, this.light)) this.draw(item, 'motion')
    }
    gl.disable(gl.POLYGON_OFFSET_FILL)
  }
  private remember() {
    for (const { mesh } of this.active) {
      const last = this.history.get(mesh)
      if (last) {
        last.matrix.copy(mesh.matrixWorld)
        last.frame = this.frame
      } else this.history.set(mesh, { matrix: mesh.matrixWorld.clone(), frame: this.frame })
    }
  }
  render(scene: Scene, camera: Camera, motion?: Motion) {
    this.frame++
    this.device.resolveProgram()
    if (this.scene !== scene || this.collected !== structure.revision) {
      this.scene = scene
      this.collected = structure.revision
      this.active.length = this.actors.length = this.nodes.length = 0
      this.lights.points.length = 0
      this.mirror = undefined
      this.collect(scene)
    }
    // Parents come before their children.
    for (const node of this.nodes) node.refresh()
    this.lights.nearest(camera)
    this.lights.update(
      this.shadowMap.needsUpdate ? (v, p) => this.paint(v, p, camera.layers.mask, true, false) : undefined,
      this.shadowMap.needsUpdate === true ? -1 : Number(this.shadowMap.needsUpdate),
    )
    this.lights.actors(
      this.shadowMap.animate && this.actors.length
        ? (v, p) => {
            // Moving casters never enter the cached static shadow pass.
            this.beginPass()
            this.mirrored = false
            this.view = v
            this.projection = p
            const planes = frustum(new Matrix4().multiply(p, v))
            for (const item of this.actors) {
              const mesh = item.mesh
              if (mesh.layers.mask & camera.layers.mask && inFrame(mesh, planes)) this.draw(item, 'depth')
            }
          }
        : undefined,
    )
    this.shadowMap.needsUpdate = false
    const view = camera.matrixWorld.clone().invert(),
      projection = camera.projectionMatrix
    this.paintLake(view, projection)
    this.device.targets.bind(this.target)
    let grid = projection
    if (motion && this.target) {
      grid = projection.clone()
      grid.elements[8] -= (2 * motion.jitter.x) / this.target.width
      grid.elements[9] -= (2 * motion.jitter.y) / this.target.height
    }
    this.paint(view, grid, camera.layers.mask, false, false)
    this.device.targets.resolve(!!this.target?.depthTexture)
    this.motion = motion
    if (motion) {
      this.paintMotion(view, grid, camera.layers.mask)
      this.remember()
    }
  }
  private paintLake(view: Matrix4, projection: Matrix4) {
    const water = this.mirror
    if (!water) return
    // Nobody sees the reflection while the lake is out of the picture.
    const drawn = this.device.targets.images.has(water.target.texture)
    if (drawn && !inFrame(water, frustum(new Matrix4().multiply(projection, view)))) return
    const reflected = new Matrix4().multiply(view, flip)
    const clip = new Matrix4().multiply(projection, reflected)
    const project = new Matrix4().multiply(clip, water.matrixWorld)
    if (!water.updateReflection(new Matrix4().multiply(bias, project), performance.now(), this.light)) return
    // The water shader still needs a complete texture even if the first
    // frame is drawn with reflections disabled.
    if (!water.reflections.value && this.device.targets.images.has(water.target.texture)) return
    this.device.targets.bind(water.target)
    const gl = this.gl
    const { width, height } = water.target
    const rows = water.reflections.value ? mirrorRows(view, projection, height, water.margin) : 0
    if (rows) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, width, rows)
      try {
        this.paint(reflected, projection, water.reflection.layers.mask, false, true, (2 * rows) / height - 1)
      } finally {
        gl.disable(gl.SCISSOR_TEST)
      }
    }
    this.device.targets.mipmaps(water.target)
  }
}
