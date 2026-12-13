import { Data3DTexture } from './scene.ts'

// Geometry-dependent masks are losslessly packed one bit per sample.
// The procedural voxeliser stays available for authoring and recovery.
const shapes = [
  [192, 96, 224],
  [192, 96, 224],
  [224, 48, 240],
] as const
export function unpackFields(src: Uint8Array) {
  if (src.length !== shapes.reduce((total, [x, y, z]) => total + (x * y * z) / 8, 0))
    throw Error('Unexpected occlusion atlas size')
  let i = 0
  return shapes.map(([w, h, d]) => {
    const cells = new Uint8Array(w * h * d)
    for (let p = 0; p < cells.length; p += 8) {
      const bits = src[i++]
      if (bits === 0) continue
      for (let j = 0; j < 8; j++) cells[p + j] = ((bits >> j) & 1) * 255
    }
    return new Data3DTexture(cells, w, h, d)
  })
}
export async function staticFields() {
  if (
    typeof DecompressionStream === 'undefined' ||
    (import.meta.env.DEV && new URLSearchParams(location.search).has('bake'))
  )
    return
  try {
    const embedded = document.getElementById('embedded-maps')?.textContent
    const file = embedded ? JSON.parse(embedded).varjo : import.meta.env.BASE_URL + 'varjo.bin'
    const res = await fetch(file)
    if (!res.ok || !res.body) throw Error('Missing occlusion atlas')
    const decoded = res.body.pipeThrough(new DecompressionStream('gzip'))
    return unpackFields(new Uint8Array(await new Response(decoded).arrayBuffer()))
  } catch (e) {
    console.warn('Der Lichtatlas wird lokal neu berechnet.', e)
  }
}
