import { Matrix4, Vector3, Color } from './math.ts'
import { DirectionalLight, HemisphereLight, PointLight, SpotLight, Node3D } from './scene.ts'
import { ShadowArray } from './targets.ts'
import type { Device } from './gpu.ts'

const world = (o: Node3D) => new Vector3().applyMatrix4(o.matrixWorld)
const look = (pos: Vector3, at: Vector3) => {
  const z = pos.clone().sub(at).normalize()
  const x = (Math.abs(z.y) > 0.999 ? new Vector3(0, 0, 1) : new Vector3(0, 1)).cross(z).normalize()
  const y = z.clone().cross(x)
  const view = new Matrix4()
  const e = view.elements
  for (const [i, v] of [x, y, z].entries()) {
    e[i] = v.x
    e[i + 4] = v.y
    e[i + 8] = v.z
    e[i + 12] = -pos.dot(v)
  }
  return view
}
const capacity = 32
export class LightRig {
  sun!: DirectionalLight
  sky!: HemisphereLight
  points: PointLight[] = []
  indoorDepth: ShadowArray
  sunDepth: ShadowArray
  positions = new Float32Array(32 * 4)
  energy = new Float32Array(32 * 4)
  axes = new Float32Array(32 * 4)
  cones = new Float32Array(32 * 4)
  matrices = new Float32Array(5 * 16)
  params = new Float32Array(5 * 4)
  sunTint = new Color()
  skyLight = new Color()
  groundLight = new Color()
  sunAxis = new Vector3()
  private sunView = new Matrix4()
  private sunProjection = new Matrix4()
  constructor(gl: WebGL2RenderingContext, sunSize = 2048, indoorSize = 768) {
    this.sunDepth = new ShadowArray(gl, sunSize, 1)
    // Layer four is animated independently of the four static room lights.
    this.indoorDepth = new ShadowArray(gl, indoorSize, 5)
  }
  // A lamp that is out costs nothing. Should more burn than the shader can
  // hold, the farthest ones wait. Downlights keep their shadow layers.
  nearest(eye: Node3D) {
    const lit = this.points.filter((l) => l instanceof SpotLight || l.intensity > 0)
    if (lit.length > capacity) {
      const at = world(eye)
      const range = (l: PointLight) => (l instanceof SpotLight ? -1 : world(l).distanceTo(at) - l.distance)
      const kept = new Set([...lit].sort((a, b) => range(a) - range(b)).slice(0, capacity))
      this.points = lit.filter((l) => kept.has(l))
    } else this.points = lit
  }
  update(shadow?: (view: Matrix4, projection: Matrix4) => void, layers = -1) {
    const store = (i: number, l: DirectionalLight | SpotLight, p: Matrix4, v: Matrix4) => {
      const s = l.shadow
      const target = i ? this.indoorDepth : this.sunDepth
      this.params.set([s.normalBias, s.bias, s.radius / target.width, 0], 4 * i)
      this.matrices.set(new Matrix4().multiply(p, v).elements, 16 * i)
      target.begin(Math.max(0, i - 1))
      shadow!(v, p)
    }
    if (this.points.length > capacity) throw Error('Too many local lights')
    this.skyLight.set(this.sky.color).multiplyScalar(this.sky.intensity)
    this.groundLight.set(this.sky.groundColor).multiplyScalar(this.sky.intensity)
    this.sunTint.set(this.sun.color).multiplyScalar(this.sun.intensity)
    this.sunAxis.copy(this.sun.position).normalize()
    if (shadow && layers & 1) {
      const { near, far, right, top } = this.sun.shadow.camera
      const p = new Matrix4()
        .makeScale(1 / right, 1 / top, -2 / (far - near))
        .setPosition(0, 0, -(far + near) / (far - near))
      this.sunProjection = p
      this.sunView = look(world(this.sun), new Vector3())
      store(0, this.sun, p, this.sunView)
    }
    let layer = 0
    for (let i = 0; i < this.points.length; i++) {
      const l = this.points[i],
        p = world(l)
      this.positions.set([p.x, p.y, p.z, l.distance], 4 * i)
      const { r, g, b } = l.color,
        f = l.intensity
      this.energy.set([r * f, g * f, b * f, l.decay], 4 * i)
      this.cones[i * 4 + 1] = 0
      this.cones[i * 4 + 2] = l.radius * l.radius
      if (l instanceof SpotLight) {
        if (++layer > 4) throw Error('Too many downlights')
        const target = world(l.target),
          axis = target.clone().sub(p).normalize()
        this.axes.set([axis.x, axis.y, axis.z, Math.cos(l.angle)], i * 4)
        this.cones.set([Math.cos(l.angle * (1 - l.penumbra)), layer, 0, 0], i * 4)
        if (shadow && layers & (1 << layer)) {
          const { near, far } = l.shadow.camera
          store(layer, l, new Matrix4().perspective((360 * l.angle) / Math.PI, 1, near, far), look(p, target))
        }
      }
    }
  }
  actors(draw?: (v: Matrix4, p: Matrix4) => void) {
    this.params[3] = draw ? 1.2 / this.indoorDepth.width : 0
    if (!draw) return
    this.indoorDepth.begin(4)
    draw(this.sunView, this.sunProjection)
  }
  bind(device: Device) {
    device.uniform('lightPosition', this.positions)
    device.uniform('lightEnergy', this.energy)
    device.uniform('lightAxis', this.axes)
    device.uniform('lightCone', this.cones)
    device.uniform('lights', this.points.length)
    device.uniform('shadowMatrix', this.matrices)
    device.uniform('shadowParams', this.params)
    device.uniform('sunAxis', this.sunAxis)
    device.uniform('sunTint', this.sunTint)
    device.uniform('skyLight', this.skyLight)
    device.uniform('groundLight', this.groundLight)
  }
}
