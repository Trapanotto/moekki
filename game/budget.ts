// A rolling window prevents a single shader compile or tab switch from
// changing the framebuffer. Settle for several seconds between changes.
export class Resolution {
  private frames: number[] = []
  private since = 0
  private spare = 0
  scale = 1
  private floor: number
  constructor(floor = 0.55) {
    this.floor = floor
  }
  reset() {
    this.frames.length = 0
    this.since = 0
    this.scale = 1
    this.spare = 0
  }
  sample(dt: number) {
    if (dt <= 0 || dt > 0.25) return
    this.frames.push(dt)
    this.since += dt
    if (this.since < 2.5 || this.frames.length < 30) return
    this.frames.sort((a, b) => a - b)
    const p75 = this.frames[Math.floor(this.frames.length * 0.75)]
    this.frames.length = 0
    this.since = 0
    this.spare = p75 < 0.0176 ? this.spare + 1 : 0
    const step = p75 > 0.023 ? -0.12 : this.spare >= 3 ? 0.06 : 0
    if (!step) return
    this.spare = 0
    const next = Math.min(1, Math.max(this.floor, this.scale + step))
    if (this.scale === next) return
    this.scale = next
    return next
  }
}
// One missed presentation can otherwise move a walking camera through
// five simulation steps at once. Repay only the excess over two steps.
// A persistently slow display follows its own cadence without drift.
export class FrameClock {
  private remainder = 0
  reset() {
    this.remainder = 0
  }
  advance(delta: number) {
    const limit = 1 / 30
    const total = this.remainder + delta
    const retained =
      delta > limit ? Math.min(total - limit, 0.048) : Math.max(0, this.remainder - delta * 0.16)
    this.remainder = retained
    return total - retained
  }
}
type Stats = { geometries: number; textures: number; calls: number; triangles: number }
export function monitor(canvas: HTMLCanvasElement, output: HTMLElement, stats: () => Stats) {
  const gl = canvas.getContext('webgl2')!
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let gpu = 0,
    last = 0,
    active = false,
    count = 0
  let query: WebGLQuery | null = null
  const frames: number[] = []
  function begin() {
    if (output.hidden || gl.isContextLost()) return
    if (timer && query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(query)
      query = null
    }
    if (timer && !query && ++count % 15 === 0) {
      query = gl.createQuery()
      if (query) {
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
        active = true
      }
    }
  }
  function end(dt: number) {
    if (active) {
      gl.endQuery(timer.TIME_ELAPSED_EXT)
      active = false
    }
    if (output.hidden || dt <= 0) return
    last += dt
    frames.push(dt * 1000)
    if (last < 1) return
    frames.sort((a, b) => a - b)
    const p95 = frames[Math.ceil(0.95 * frames.length) - 1]
    const m = stats()
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    output.textContent = [
      canvas.width + ' × ' + canvas.height + '  ·  ' + Math.round(frames.length / last) + ' FPS',
      'P95 ' + p95.toFixed(1) + ' ms  ·  GPU ' + (gpu ? gpu.toFixed(1) + ' ms' : '–'),
      m.calls + ' Aufrufe  ·  ' + (m.triangles / 1e6).toFixed(2) + ' Mio. Dreiecke',
      m.geometries +
        ' Modelle  ·  ' +
        m.textures +
        ' Texturen' +
        (memory ? '  ·  JS ' + Math.round(memory.usedJSHeapSize / 1048576) + ' MiB' : ''),
    ].join('\n')
    last = frames.length = 0
  }
  return { begin, end }
}
