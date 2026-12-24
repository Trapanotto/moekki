import { Matrix4 } from './math.ts'
import { Camera, Mesh, Texture, ShaderMaterial, type Shader } from './scene.ts'
import { PlaneGeometry } from './shapes.ts'
import type { Geometry } from './mesh.ts'
import type { Renderer } from './renderer.ts'

export class RenderTarget {
  width: number
  height: number
  texture = new Texture()
  samples: number
  depthBuffer: boolean
  depthTexture?: Texture
  mipmapped = false
  // Draw against the resolved depth of another target of the same size.
  share?: RenderTarget
  constructor(
    w: number,
    h: number,
    options: { samples?: number; depthBuffer?: boolean; depthTexture?: Texture } = {},
  ) {
    this.width = w
    this.height = h
    this.samples = options.samples ?? 0
    this.depthBuffer = options.depthBuffer ?? true
    this.depthTexture = options.depthTexture
  }
  setSize(w: number, h: number) {
    this.width = w
    this.height = h
  }
  clone() {
    return new RenderTarget(this.width, this.height, { samples: this.samples, depthBuffer: this.depthBuffer })
  }
}
export class FullScreenQuad extends Mesh<ShaderMaterial> {
  constructor(m: ShaderMaterial) {
    super(new PlaneGeometry(2, 2), m)
  }
  render(renderer: Renderer) {
    renderer.screen(this)
  }
}
export class LakeMirror extends Mesh<ShaderMaterial> {
  margin = 1
  reflections = { value: true }
  reflection = new Camera()
  target: RenderTarget
  project = new Matrix4()
  // Set while something solid stands between the viewer and the water.
  hidden = false
  private refreshed = -Infinity
  private previousWidth = 0
  private previousHeight = 0
  // The water itself and its normal field are shaded every frame. Only
  // reuse the reflected scene when its projection is exactly unchanged.
  // The light mode may also keep it for one more frame while walking.
  updateReflection(project: Matrix4, now: number, keep = false) {
    if (this.hidden && this.refreshed > 0) return false
    const { width, height } = this.target
    if (
      this.reflections.value &&
      this.previousWidth === width &&
      this.previousHeight === height &&
      now - this.refreshed < (keep ? 45 : 1000 / 36) &&
      (keep || project.elements.every((v, i) => v === this.project.elements[i]))
    )
      return false
    this.refreshed = this.reflections.value ? now : -Infinity
    this.previousWidth = width
    this.previousHeight = height
    this.project.copy(project)
    return true
  }
  constructor(g: Geometry, opts: { textureWidth: number; textureHeight: number; shader: Shader }) {
    super(g, new ShaderMaterial(opts.shader))
    this.target = new RenderTarget(opts.textureWidth, opts.textureHeight)
    this.target.mipmapped = true
    this.material.uniforms.tDiffuse.value = this.target.texture
    this.material.uniforms.textureMatrix.value = this.project
  }
  getRenderTarget() {
    return this.target
  }
  getReflectionCamera() {
    return this.reflection
  }
}

type GL = WebGL2RenderingContext
type Frame = {
  w: number
  h: number
  draw: WebGLFramebuffer
  read: WebGLFramebuffer
  buffers: WebGLRenderbuffer[]
  images: WebGLTexture[]
  shared?: WebGLTexture
}
export class Targets {
  clearAlpha = 1
  gl: GL
  hdr: boolean
  images = new WeakMap<Texture, WebGLTexture>()
  private targets = new WeakMap<RenderTarget, Frame>()
  private current?: Frame
  private samples: number[]
  constructor(gl: GL) {
    this.gl = gl
    this.hdr = !!gl.getExtension('EXT_color_buffer_float')
    this.samples = Array.from(
      gl.getInternalformatParameter(
        gl.RENDERBUFFER,
        this.hdr ? gl.RGBA16F : gl.RGBA8,
        gl.SAMPLES,
      ) as Int32Array,
    )
  }
  private check() {
    const gl = this.gl,
      status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete render target ' + status.toString(16))
  }
  private reserved: WebGLFramebuffer[] = []
  private allocate(target: RenderTarget, reserve = false): Frame {
    const gl = this.gl,
      { width: w, height: h } = target
    const format = this.hdr ? gl.RGBA16F : gl.RGBA8
    const samples = this.samples.find((n) => n <= target.samples) ?? 0
    const read = gl.createFramebuffer(),
      draw = samples ? gl.createFramebuffer() : read
    const out: Frame = { draw, read, w, h, buffers: [], images: [] }
    gl.bindFramebuffer(gl.FRAMEBUFFER, read)
    const attach = (ref: Texture, kind: number, fmt: number) => {
      const tex = gl.createTexture()
      this.images.set(ref, tex)
      out.images.push(tex)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      const mip = target.mipmapped && kind === gl.COLOR_ATTACHMENT0
      const levels = mip ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1
      gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h)
      const filter = kind === gl.DEPTH_ATTACHMENT ? gl.NEAREST : gl.LINEAR
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, kind, gl.TEXTURE_2D, tex, 0)
    }
    attach(target.texture, gl.COLOR_ATTACHMENT0, format)
    if (target.depthTexture) attach(target.depthTexture, gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24)
    if (target.share?.depthTexture) {
      out.shared = this.images.get(target.share.depthTexture)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, out.shared ?? null, 0)
    }
    if (samples) {
      if (reserve) this.reserved.push(read)
      else this.check()
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, draw)
    const buffer = (kind: number, fmt: number) => {
      const rb = gl.createRenderbuffer()
      out.buffers.push(rb)
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, kind, gl.RENDERBUFFER, rb)
    }
    if (samples) buffer(gl.COLOR_ATTACHMENT0, format)
    if (target.depthBuffer && !target.share && (samples || !target.depthTexture))
      buffer(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24)
    if (reserve) this.reserved.push(draw)
    else this.check()
    this.targets.set(target, out)
    return out
  }
  // Submit storage now. A synchronous status query here would serialize
  // driver initialization, shader submission and construction of the scene.
  reserve(frames: RenderTarget[]) {
    for (const target of frames) if (!this.targets.has(target)) this.allocate(target, true)
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.current?.draw ?? null)
  }
  validate() {
    for (const f of this.reserved) {
      if (this.gl.isFramebuffer(f)) {
        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, f)
        this.check()
      }
    }
    this.reserved.length = 0
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.current?.draw ?? null)
  }
  // A region leaves the rest of an atlas intact. Without a clear its old
  // contents can still be blended with the new ones.
  bind(target: RenderTarget | null, region?: [number, number, number, number], clear = true) {
    const gl = this.gl
    let frame = target ? this.targets.get(target) : undefined
    const depth = target?.share?.depthTexture
    if (
      target &&
      frame &&
      (frame.w !== target.width ||
        frame.h !== target.height ||
        (depth && frame.shared !== this.images.get(depth)))
    ) {
      gl.deleteFramebuffer(frame.read)
      if (frame.draw !== frame.read) gl.deleteFramebuffer(frame.draw)
      for (const tex of frame.images) gl.deleteTexture(tex)
      for (const rb of frame.buffers) gl.deleteRenderbuffer(rb)
      frame = undefined
    }
    if (target && !frame) frame = this.allocate(target)
    this.current = frame
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame?.draw ?? null)
    if (region) gl.viewport(...region)
    else gl.viewport(0, 0, frame?.w ?? gl.drawingBufferWidth, frame?.h ?? gl.drawingBufferHeight)
    if (!clear) return
    gl.clearColor(0, 0, 0, target ? 1 : this.clearAlpha)
    gl.depthMask(true)
    if (region) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(...region)
    }
    gl.clear(target?.share ? gl.COLOR_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (region) gl.disable(gl.SCISSOR_TEST)
  }
  // Return to the current target after a texture was converted mid-pass.
  rebind() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.current?.draw ?? null)
  }
  // Downsample after the reflected scene is complete. Sampling only the
  // full resolution buffer aliases badly at oblique wave slopes.
  mipmaps(target: RenderTarget) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.images.get(target.texture)!)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  resolve(depth: boolean) {
    const gl = this.gl,
      f = this.current
    if (!f || f.draw === f.read) return
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.draw)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.read)
    gl.blitFramebuffer(
      0,
      0,
      f.w,
      f.h,
      0,
      0,
      f.w,
      f.h,
      gl.COLOR_BUFFER_BIT | (depth ? gl.DEPTH_BUFFER_BIT : 0),
      gl.NEAREST,
    )
    // Nothing reads the single samples again. Phones need not store them.
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT])
  }
}
export class ShadowArray {
  width: number
  image: WebGLTexture
  private frames: WebGLFramebuffer[] = []
  gl: GL
  constructor(gl: GL, size: number, count: number) {
    this.gl = gl
    this.width = size
    this.image = gl.createTexture()
    const target = gl.TEXTURE_2D_ARRAY
    gl.bindTexture(target, this.image)
    gl.texStorage3D(target, 1, gl.DEPTH_COMPONENT24, size, size, count)
    gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    // Immutable storage means these attachments stay valid for the whole
    // lifetime of the atlas. Never wait for a GPU round-trip in the frame loop.
    for (let layer = 0; layer < count; layer++) {
      const frame = gl.createFramebuffer()
      this.frames.push(frame)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.image, 0, layer)
      gl.drawBuffers([gl.NONE])
      gl.readBuffer(gl.NONE)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  private valid = false
  validate() {
    if (this.valid) return
    const gl = this.gl
    for (const frame of this.frames) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Shadow target unavailable')
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.valid = true
  }
  begin(layer: number) {
    if (!this.valid) this.validate()
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frames[layer])
    gl.viewport(0, 0, this.width, this.width)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
  }
}
