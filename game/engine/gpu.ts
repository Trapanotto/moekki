import { Color, Matrix4, Vector2, Vector3, Vector4 } from './math.ts'
import { InstancedMesh, Texture, Mesh } from './scene.ts'
import { BufferAttribute } from './mesh.ts'
import { ShadowArray, Targets } from './targets.ts'
import { slots } from './glsl.ts'

type GL = WebGL2RenderingContext
type Stream = { a: BufferAttribute; buffer: WebGLBuffer; version: number }
type Geometry = { vao: WebGLVertexArrayObject; streams: Stream[]; indexType: number }
type Binding = { loc: WebGLUniformLocation; type: number; unit: number; last?: number | boolean }
export class Program {
  gl: GL
  id: WebGLProgram
  bindings = new Map<string, Binding>()
  volumes: string[] = []
  pass = -1
  constructor(gl: GL, vertex: WebGLShader, fragment: WebGLShader) {
    this.gl = gl
    const program = (this.id = gl.createProgram())
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
  }
  finish() {
    const gl = this.gl,
      id = this.id
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      const log = gl
        .getAttachedShaders(id)
        ?.map((s) => gl.getShaderInfoLog(s))
        .join('\n')
      throw Error('WebGL2 shader: ' + log + ' ' + gl.getProgramInfoLog(id))
    }
    let unit = 0
    const total = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < total; i++) {
      const { name, type } = gl.getActiveUniform(id, i)!
      if (type === gl.SAMPLER_3D) this.volumes.push(name)
      const sampler = type === gl.SAMPLER_2D || type === gl.SAMPLER_3D || type === gl.SAMPLER_2D_ARRAY_SHADOW
      this.bindings.set(name.replace(/\[0\]$/, ''), {
        loc: gl.getUniformLocation(id, name)!,
        type,
        unit: sampler ? unit++ : -1,
      })
    }
  }
}
export class Device {
  gl: GL
  targets: Targets
  private parallel: KHR_parallel_shader_compile | null
  private anisotropy: EXT_texture_filter_anisotropic | null
  private maxAnisotropy: number
  private textures = new WeakMap<Texture, { tex: WebGLTexture; revision: number }>()
  private buffers = new WeakMap<BufferAttribute, Stream>()
  private layouts = new WeakMap<object, Geometry>()
  private programs = new Map<string, Program>()
  private vertices = new Map<string, WebGLShader>()
  private fragments = new Map<string, WebGLShader>()
  private active?: Program
  private staged?: { current: Program; full: Program }
  private bound: (Texture | ShadowArray)[] = []
  private revisions: number[] = []
  // Render target allocation and mip generation may touch the current unit.
  // Rebuild the texture cache at the boundary of each render pass.
  beginPass() {
    this.bound.length = 0
  }
  memory = { geometries: 0, textures: 0 }
  constructor(gl: GL) {
    this.gl = gl
    this.parallel = gl.getExtension('KHR_parallel_shader_compile')
    this.targets = new Targets(gl)
    this.anisotropy = gl.getExtension('EXT_texture_filter_anisotropic')
    this.maxAnisotropy = this.anisotropy ? gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1
  }
  private compile(type: number, source: string) {
    const gl = this.gl
    const stages = type === gl.VERTEX_SHADER ? this.vertices : this.fragments
    const cached = stages.get(source)
    if (cached) return cached
    const stage = gl.createShader(type)!
    gl.shaderSource(stage, source)
    gl.compileShader(stage)
    stages.set(source, stage)
    return stage
  }
  program(vs: string, fs: string) {
    const key = vs + '\n' + fs
    let p = this.programs.get(key)
    if (!p) {
      p = new Program(
        this.gl,
        this.compile(this.gl.VERTEX_SHADER, vs),
        this.compile(this.gl.FRAGMENT_SHADER, fs),
      )
      this.programs.set(key, p)
    }
    return p
  }
  // Only use the staged path when progress can be polled without blocking
  // the render loop. Both stages share the vertex layout and material data.
  stageProgram(vs: string, fs: string, first: string) {
    const key = vs + '\n' + fs
    if (!this.parallel || this.staged || fs === first || this.programs.has(key)) return this.program(vs, fs)
    const vertex = this.compile(this.gl.VERTEX_SHADER, vs)
    const current = new Program(this.gl, vertex, this.compile(this.gl.FRAGMENT_SHADER, first))
    this.programs.set(key, current)
    const full = new Program(this.gl, vertex, this.compile(this.gl.FRAGMENT_SHADER, fs))
    this.staged = { current, full }
    return current
  }
  resolveProgram() {
    if (!this.staged) return
    const { current, full } = this.staged
    if (!this.gl.getProgramParameter(full.id, this.parallel!.COMPLETION_STATUS_KHR)) return
    this.staged = undefined
    try {
      full.finish()
    } catch (error) {
      this.gl.deleteProgram(full.id)
      console.warn('Erweiterte Raumbeleuchtung konnte nicht geladen werden', error)
      return
    }
    // Switch at a frame boundary so the reflection and main pass agree.
    if (this.active === current) this.active = undefined
    this.gl.deleteProgram(current.id)
    current.id = full.id
    current.bindings = full.bindings
    current.volumes = full.volumes
    current.pass = -1
  }
  // Issue all link requests before asking for any results.
  async prepare() {
    const gl = this.gl,
      ext = this.parallel
    const entries = [...this.programs.values()]
    if (ext) {
      while (entries.some((p) => !gl.getProgramParameter(p.id, ext.COMPLETION_STATUS_KHR)))
        await new Promise((resolve) => setTimeout(resolve, 8))
    }
    for (const p of entries) p.finish()
  }
  use(p: Program) {
    if (p === this.active) return false
    this.active = p
    if (!p.bindings.size) p.finish()
    this.gl.useProgram(p.id)
    return true
  }
  preload(textures: Iterable<Texture>) {
    this.beginPass()
    for (const texture of textures) this.bindTexture(texture)
  }
  private bindTexture(t: Texture) {
    const gl = this.gl
    const target = this.targets.images.get(t)
    if (target) {
      gl.bindTexture(gl.TEXTURE_2D, target)
      return
    }
    const kind = t.depth > 1 ? gl.TEXTURE_3D : gl.TEXTURE_2D
    let resident = this.textures.get(t)
    if (!resident) {
      resident = { tex: gl.createTexture(), revision: 0 }
      this.textures.set(t, resident)
      this.memory.textures++
    }
    gl.bindTexture(kind, resident.tex)
    if (t.revision === resident.revision) return
    if (resident.revision && t.data && t.ranges.length) {
      // Patches occupy only a few columns of each row. Describe the
      // source stride to WebGL and upload whole rectangles without a copy.
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, t.width)
      for (let i = 0; i < t.ranges.length;) {
        const { start, count } = t.ranges[i++]
        let rows = 1
        while (
          i < t.ranges.length &&
          t.ranges[i].start === start + rows * t.width * 4 &&
          t.ranges[i].count === count
        ) {
          rows++
          i++
        }
        const offset = start / 4
        gl.texSubImage2D(
          kind,
          0,
          offset % t.width,
          Math.floor(offset / t.width),
          count / 4,
          rows,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          t.data,
          start,
        )
      }
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
    } else {
      const format = t.colorSpace === 'srgb' ? gl.SRGB8_ALPHA8 : gl.RGBA8
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!t.image)
      if (t.image) gl.texImage2D(kind, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, t.image)
      else if (kind === gl.TEXTURE_3D) {
        gl.texImage3D(kind, 0, gl.R8, t.width, t.height, t.depth, 0, gl.RED, gl.UNSIGNED_BYTE, t.data!)
        gl.texParameteri(kind, gl.TEXTURE_WRAP_R, t.wrapR)
      } else gl.texImage2D(kind, 0, format, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.data ?? null)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, t.minFilter)
      gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, t.magFilter)
      gl.texParameteri(kind, gl.TEXTURE_WRAP_S, t.wrapS)
      gl.texParameteri(kind, gl.TEXTURE_WRAP_T, t.wrapT)
      if (this.anisotropy && t.anisotropy > 1)
        gl.texParameterf(
          kind,
          this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(t.anisotropy, this.maxAnisotropy),
        )
      if (t.minFilter >= gl.NEAREST_MIPMAP_NEAREST) gl.generateMipmap(kind)
    }
    t.clearUpdateRanges()
    resident.revision = t.revision
  }
  uniform(key: string, value: unknown) {
    const b = this.active!.bindings.get(key)
    if (!b || value == null) return
    const gl = this.gl,
      { type, loc, unit } = b
    if (unit >= 0) {
      // Sampler assignments belong to the program. Texture bindings belong to
      // the context and must be restored when another program reused a unit.
      if (b.last !== unit) {
        gl.uniform1i(loc, unit)
        b.last = unit
      }
      const texture = value as Texture | ShadowArray
      const revision = texture instanceof ShadowArray ? 0 : texture.revision
      if (this.bound[unit] === texture && this.revisions[unit] === revision) return
      gl.activeTexture(gl.TEXTURE0 + unit)
      if (texture instanceof ShadowArray) gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture.image)
      else this.bindTexture(texture)
      this.bound[unit] = texture
      this.revisions[unit] = revision
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      if (b.last === value) return
      b.last = value
      if (typeof value === 'boolean' || type === gl.INT) gl.uniform1i(loc, +value)
      else gl.uniform1f(loc, value)
    } else if (value instanceof Matrix4) gl.uniformMatrix4fv(loc, false, value.elements)
    else if (value instanceof Vector3) gl.uniform3f(loc, value.x, value.y, value.z)
    else if (value instanceof Vector4) gl.uniform4f(loc, value.x, value.y, value.z, value.w)
    else if (value instanceof Color) gl.uniform3f(loc, value.r, value.g, value.b)
    else if (value instanceof Vector2) gl.uniform2f(loc, value.x, value.y)
    else if (value instanceof Float32Array) {
      if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(loc, false, value)
      else gl.uniform4fv(loc, value)
    } else throw Error('Unsupported uniform ' + key)
  }
  private upload(a: BufferAttribute, target: number) {
    const gl = this.gl
    let v = this.buffers.get(a)
    if (!v) {
      const buffer = gl.createBuffer()
      gl.bindBuffer(target, buffer)
      gl.bufferData(target, a.array, gl.STATIC_DRAW)
      v = { buffer, a, version: a.version }
      this.buffers.set(a, v)
    } else gl.bindBuffer(target, v.buffer)
    return v
  }
  layout(mesh: Mesh) {
    const gl = this.gl,
      geo = mesh.geometry
    const key = mesh instanceof InstancedMesh ? mesh : geo
    let layout = this.layouts.get(key)
    if (!layout) {
      this.memory.geometries++
      const vao = gl.createVertexArray(),
        streams: Stream[] = []
      gl.bindVertexArray(vao)
      const stream = (name: string, a: BufferAttribute, instances = false) => {
        const slot = slots[name]
        if (slot === undefined) throw Error('Unknown vertex channel ' + name)
        streams.push(this.upload(a, gl.ARRAY_BUFFER))
        for (let i = 0; i < a.itemSize; i += 4) {
          const id = slot + i / 4
          gl.enableVertexAttribArray(id)
          gl.vertexAttribPointer(id, Math.min(4, a.itemSize), gl.FLOAT, false, a.itemSize * 4, i * 4)
          if (instances) gl.vertexAttribDivisor(id, 1)
        }
      }
      for (const [name, a] of Object.entries(geo.attributes)) stream(name, a)
      if (mesh instanceof InstancedMesh) {
        stream('instanceMatrix', mesh.instanceMatrix, true)
        if (mesh.instanceColor) stream('instanceColor', mesh.instanceColor, true)
      }
      if (geo.index) this.upload(geo.index, gl.ELEMENT_ARRAY_BUFFER)
      layout = {
        vao,
        streams,
        indexType: geo.index?.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      }
      this.layouts.set(key, layout)
    } else {
      gl.bindVertexArray(layout.vao)
      for (const stream of layout.streams) {
        if (stream.a.version === stream.version) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, stream.buffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, stream.a.array)
        stream.version = stream.a.version
      }
    }
    return layout
  }
}
