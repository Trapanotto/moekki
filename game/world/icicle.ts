import { SurfaceMaterial } from '../engine/index.ts'
import type { Batch, Palette } from './kit.ts'

// Clear, slightly milky ice. The rim is brighter than the core, because light
// that enters the tip leaves along the edge.
const ice = new SurfaceMaterial({ color: '#c3d9ea', transparent: true, opacity: 0.5, roughness: 0.09, metalness: 0 })
ice.outdoor = true
ice.customize = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '/*pigment*/',
    `/*pigment*/
    float turned=1.-abs(dot(normalize(worldNormal),normalize(cameraPosition-worldSurface)));
    diffuseColor.rgb*=.62+.85*turned*turned;
    diffuseColor.a=mix(.34,.93,turned*turned);`,
  )
}
// Two tapering pieces make the slender, slightly swollen neck of real ones.
export function icicle(b: Batch, _: Palette, x: number, top: number, z: number, length: number, stout = 1) {
  const root = stout * Math.min(0.021, 0.006 + length * 0.062)
  const neck = length * 0.34
  b.pole(ice, x, top - neck / 2 + 0.008, z, root * 0.6, neck + 0.016, 0, 0, root, 7)
  b.pole(ice, x, top - neck - (length - neck) / 2, z, 0.0012 * stout, length - neck, 0, 0, root * 0.6, 7)
}
