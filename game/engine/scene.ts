import { Color, Euler, Matrix4, Quaternion, Vector2, Vector3 } from './math.ts'
import { BufferAttribute, Geometry, type Bound } from './mesh.ts'
import { PlaneGeometry } from './shapes.ts'
export const DoubleSide = 2,
  FrontSide = 0,
  BackSide = 1,
  AdditiveBlending = 1
export const RepeatWrapping = 10497,
  MirroredRepeatWrapping = 33648,
  LinearFilter = 9729,
  SRGBColorSpace = 'srgb'
export class Texture {
  image?: HTMLImageElement | HTMLCanvasElement | ImageBitmap
  data?: Uint8Array
  width = 1
  height = 1
  depth = 1
  wrapS = 33071
  wrapT = 33071
  wrapR = 33071
  anisotropy = 1
  colorSpace = 'linear'
  minFilter = 9987
  magFilter = 9729
  revision = 1
  ranges: { start: number; count: number }[] = []
  set needsUpdate(v: boolean) {
    if (v) this.revision++
  }
  clearUpdateRanges() {
    this.ranges.length = 0
  }
  addUpdateRange(start: number, count: number) {
    this.ranges.push({ start, count })
  }
  constructor(image?: HTMLImageElement | HTMLCanvasElement) {
    this.image = image
    if (image) {
      this.width = image.width
      this.height = image.height
    }
  }
}
export class TextureLoader {
  async loadAsync(url: string) {
    const image = new Image()
    image.src = url
    await image.decode()
    return new Texture(image)
  }
}
export class CanvasTexture extends Texture {}
export class DataTexture extends Texture {
  constructor(data: Uint8Array, w: number, h: number) {
    super()
    this.width = w
    this.height = h
    this.data = data
  }
}
export class Data3DTexture extends DataTexture {
  constructor(data: Uint8Array, w: number, h: number, d: number) {
    super(data, w, h)
    this.depth = d
  }
}
export type Uniform = { value: unknown }
export type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, Uniform> }
type Style = {
  color?: number | string | Color
  map?: Texture | null
  emissive?: number | string | Color
  roughnessMap?: Texture | null
  bumpMap?: Texture | null
  bumpScale?: number
  roughness?: number
  metalness?: number
  opacity?: number
  side?: number
  depthWrite?: boolean
  depthTest?: boolean
  vertexColors?: boolean
  transparent?: boolean
  blending?: number
  alphaTest?: number
  alphaToCoverage?: boolean
  size?: number
  rotation?: number
  fog?: boolean
  reactive?: number
}
export class Material {
  color = new Color()
  emissive = new Color(0)
  emissiveIntensity = 1
  map?: Texture | null
  bumpMap?: Texture | null
  emissiveMap?: Texture | null
  roughnessMap?: Texture | null
  bumpScale = 0
  roughness = 1
  metalness = 0
  opacity = 1
  side = FrontSide
  depthWrite = true
  depthTest = true
  vertexColors = false
  transparent = false
  blending = 0
  alphaTest = 0
  alphaToCoverage = false
  size = 1
  rotation = 0
  fog = true
  // Fast, see-through things such as flakes, sparks and smoke have no depth
  // of their own. Temporal filtering must follow the current frame there.
  reactive = 0
  customize: (s: Shader) => void = () => {}
  constructor({ color = 0xffffff, emissive = 0, ...opts }: Style = {}) {
    Object.assign(this, opts)
    this.color.set(color)
    this.emissive.set(emissive)
  }
  clone(): this {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      color: this.color.clone(),
      emissive: this.emissive.clone(),
    })
  }
}
export class SurfaceMaterial extends Material {
  // Only for assets that stay outside for their entire lifetime.
  outdoor = false
  lightingModel?: { functions: string; shade: string }
}
export class UnlitMaterial extends Material {}
export class SpriteMaterial extends UnlitMaterial {}
export class PointsMaterial extends UnlitMaterial {}
export class ShaderMaterial extends Material implements Shader {
  uniforms: Shader['uniforms']
  vertexShader: string
  fragmentShader: string
  constructor({
    vertexShader,
    fragmentShader,
    uniforms = {},
    ...opts
  }: Style & Partial<Shader> & Pick<Shader, 'vertexShader' | 'fragmentShader'>) {
    super(opts)
    this.vertexShader = vertexShader
    this.fragmentShader = fragmentShader
    this.uniforms = uniforms
  }
}
export class Layers {
  mask = 1
  enable(i: number) {
    this.mask |= 1 << i
  }
  set(i: number) {
    this.mask = 1 << i
  }
}
// Counts every change of what belongs to a scene or can be seen in it. As
// long as it stands still, the renderer reuses its list of visible things.
export const structure = { revision: 0 }
export class Node3D {
  parent?: Node3D
  children: Node3D[] = []
  position = new Vector3()
  rotation = new Euler()
  quaternion = new Quaternion()
  scale = new Vector3(1, 1, 1)
  matrixWorld = new Matrix4()
  private local = new Matrix4()
  private shown = true
  get visible() {
    return this.shown
  }
  set visible(yes: boolean) {
    if (this.shown === yes) return
    this.shown = yes
    structure.revision++
  }
  layers = new Layers()
  renderOrder = 0
  constructor() {
    this.rotation.changed = () => this.quaternion.fromEuler(this.rotation)
  }
  add(...kids: Node3D[]) {
    for (const kid of kids) {
      kid.parent?.remove(kid)
      kid.parent = this
      this.children.push(kid)
    }
    structure.revision++
    return this
  }
  remove(kid: Node3D) {
    const i = this.children.indexOf(kid)
    if (i >= 0) {
      kid.parent = undefined
      this.children.splice(i, 1)
      structure.revision++
    }
  }
  traverse(visit: (o: Node3D) => void) {
    visit(this)
    for (const kid of this.children) kid.traverse(visit)
  }
  // Nearly everything stands still. The matrix is only computed again when
  // the object, its parent or one of the things above has moved.
  private pose = new Float64Array(10).fill(NaN)
  private above?: Node3D
  private aboveMoves = -1
  moves = 0
  private settled() {
    const { position: p, quaternion: q, scale: s, pose: a, parent } = this
    if (
      a[0] === p.x &&
      a[1] === p.y &&
      a[2] === p.z &&
      a[3] === q.x &&
      a[4] === q.y &&
      a[5] === q.z &&
      a[6] === q.w &&
      a[7] === s.x &&
      a[8] === s.y &&
      a[9] === s.z &&
      this.above === (parent ?? undefined) &&
      this.aboveMoves === (parent ? parent.moves : 0)
    )
      return true
    a[0] = p.x
    a[1] = p.y
    a[2] = p.z
    a[3] = q.x
    a[4] = q.y
    a[5] = q.z
    a[6] = q.w
    a[7] = s.x
    a[8] = s.y
    a[9] = s.z
    this.above = parent ?? undefined
    this.aboveMoves = parent ? parent.moves : 0
    this.moves++
    return false
  }
  // The parent has to be up to date.
  refresh() {
    if (this.settled()) return
    const { x, y, z } = this.position
    this.local.rotation(this.quaternion).scale(this.scale).setPosition(x, y, z)
    if (this.parent) this.matrixWorld.multiply(this.parent.matrixWorld, this.local)
    else this.matrixWorld.copy(this.local)
  }
  updateWorldMatrix(parents: boolean, kids: boolean) {
    if (parents) this.parent?.updateWorldMatrix(true, false)
    this.refresh()
    if (kids) for (const kid of this.children) kid.updateWorldMatrix(false, true)
  }
  localToWorld(v: Vector3) {
    this.updateWorldMatrix(true, false)
    return v.applyMatrix4(this.matrixWorld)
  }
  worldToLocal(v: Vector3) {
    this.updateWorldMatrix(true, false)
    return v.applyMatrix4(this.matrixWorld.clone().invert())
  }
  getWorldPosition(v: Vector3) {
    return this.localToWorld(v.set(0, 0, 0))
  }
  rotateY(a: number) {
    this.quaternion.product(this.quaternion, new Quaternion().setFromAxisAngle(new Vector3(0, 1), a))
    return this
  }
}
export class Group extends Node3D {}
export class FogExp2 {
  color: Color
  density: number
  constructor(c: number, d: number) {
    this.color = new Color(c)
    this.density = d
  }
}
export class Scene extends Group {
  standardFinish?: (s: Shader) => void
  fog = new FogExp2(0, 0)
  lighting = { functions: '', shade: '', exterior: '', uniforms: {} as Shader['uniforms'] }
}
export class Camera extends Node3D {
  projectionMatrix = new Matrix4()
  projectionMatrixInverse = new Matrix4()
}
export class PerspectiveCamera extends Camera {
  fov: number
  aspect: number
  near: number
  far: number
  constructor(fov: number, aspect: number, near: number, far: number) {
    super()
    this.fov = fov
    this.aspect = aspect
    this.near = near
    this.far = far
    this.updateProjectionMatrix()
  }
  updateProjectionMatrix() {
    this.projectionMatrix.perspective(this.fov, this.aspect, this.near, this.far)
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert()
  }
}
export class Mesh<M extends Material | Material[] = Material | Material[]> extends Node3D {
  geometry: Geometry
  material: M
  castShadow = false
  dynamicShadow = false
  // Bends by itself, even while its place stays the same.
  posed = false
  receiveShadow = false
  frustumCulled = true
  // Bounding sphere in the world, valid for one pose and one set of bounds.
  // Distance from the viewer in metres between which it is drawn.
  range: [number, number] = [0, Infinity]
  // The same in the light mode.
  modest: [number, number] = [0, Infinity]
  // A simpler stand-in is measured by the bounds of what it replaces.
  lead?: Mesh
  around = { x: 0, y: 0, z: 0, r: 0, of: undefined as Bound | undefined, moves: -1 }
  constructor(g: Geometry, m: M) {
    super()
    this.geometry = g
    this.material = m
  }
}
export class InstancedMesh extends Mesh<Material> {
  count: number
  instanceMatrix: BufferAttribute
  instanceColor?: BufferAttribute
  bounds?: Bound
  constructor(g: Geometry, m: Material, count: number) {
    super(g, m)
    this.count = count
    this.instanceMatrix = new BufferAttribute(new Float32Array(count * 16), 16)
  }
  setMatrixAt(i: number, m: Matrix4) {
    this.instanceMatrix.array.set(m.elements, 16 * i)
  }
  getMatrixAt(i: number, m: Matrix4) {
    m.elements.set(this.instanceMatrix.array.subarray(16 * i, 16 * i + 16))
  }
  setColorAt(i: number, c: Color) {
    this.instanceColor ??= new BufferAttribute(new Float32Array(3 * this.count), 3)
    this.instanceColor.setXYZ(i, c.r, c.g, c.b)
  }
  computeBoundingSphere() {
    const { center, radius, box } = this.geometry.bounds ?? this.geometry.computeBoundingSphere()
    const mean = new Vector3(),
      m = new Matrix4()
    let r = 0
    const points = []
    const low = [Infinity, Infinity, Infinity],
      high = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < this.count; i++) {
      this.getMatrixAt(i, m)
      const q = m.elements
      // Things taken out of the world are scaled to nothing.
      if (!q[0] && !q[1] && !q[2]) continue
      if (box) {
        const c = box.center.clone().applyMatrix4(m).toArray(),
          { x, y, z } = box.half
        for (let k = 0; k < 3; k++) {
          const reach = Math.abs(q[k]) * x + Math.abs(q[k + 4]) * y + Math.abs(q[k + 8]) * z
          low[k] = Math.min(low[k], c[k] - reach)
          high[k] = Math.max(high[k], c[k] + reach)
        }
      }
      const p = center.clone().applyMatrix4(m)
      mean.add(p)
      points.push(p)
      const e = m.elements
      for (let j = 0; j < 12; j += 4) r = Math.max(r, radius * Math.hypot(e[j], e[j + 1], e[j + 2]))
    }
    mean.multiplyScalar(1 / Math.max(1, points.length))
    this.bounds = { center: mean, radius: r + Math.max(0, ...points.map((p) => p.distanceTo(mean))) }
    if (box && points.length)
      this.bounds.box = {
        center: new Vector3((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2),
        half: new Vector3((high[0] - low[0]) / 2, (high[1] - low[1]) / 2, (high[2] - low[2]) / 2),
      }
    return this.bounds
  }
}
export class Points extends Mesh {}
const billboard = new PlaneGeometry(1, 1)
export class Sprite extends Mesh<SpriteMaterial> {
  constructor(m: SpriteMaterial) {
    super(billboard, m)
  }
}
class Light extends Node3D {
  color: Color
  intensity: number
  castShadow = false
  shadow = {
    mapSize: new Vector2(512, 512),
    camera: { near: 0.1, far: 60, left: -15, right: 15, top: 15, bottom: -15 },
    bias: 0,
    normalBias: 0,
    radius: 1,
  }
  constructor(color: number, intensity: number) {
    super()
    this.color = new Color(color)
    this.intensity = intensity
  }
}
export class PointLight extends Light {
  radius = 0
  distance: number
  decay: number
  constructor(color: number, intensity: number, distance: number, decay = 2) {
    super(color, intensity)
    this.distance = distance
    this.decay = decay
  }
}
export class SpotLight extends PointLight {
  angle: number
  penumbra: number
  target = new Node3D()
  constructor(
    color: number,
    intensity: number,
    distance: number,
    angle: number,
    penumbra: number,
    decay: number,
  ) {
    super(color, intensity, distance, decay)
    this.angle = angle
    this.penumbra = penumbra
  }
}
export class HemisphereLight extends Light {
  groundColor: Color
  constructor(sky: number, ground: number, power: number) {
    super(sky, power)
    this.groundColor = new Color(ground)
  }
}
export class DirectionalLight extends Light {}
