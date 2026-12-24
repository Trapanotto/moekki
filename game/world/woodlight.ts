import { Vector3, type Shader } from '../engine/index.ts'

// Foliage is drawn unlit, with its shading baked into the photographs. One
// shared level lets every crown follow the hour together with the snow.
export const woodlight = { value: new Vector3(1, 1, 1) }
export function daylit(s: Shader) {
  s.uniforms.woodlight = woodlight
  s.vertexShader =
    'uniform vec3 woodlight;\n' +
    s.vertexShader.replace('worldSurface=(model', 'vColor*=woodlight;\n worldSurface=(model')
  // A bough right in front of the eye thins out instead of smearing.
  s.fragmentShader = s.fragmentShader.replace(
    '/*pigment*/',
    '/*pigment*/\n diffuseColor.a*=smoothstep(.22,.55,length(vViewPosition));',
  )
}
// Boughs give way to the lens. Before the trunk the woodcutter has the low
// ones out of the way, each of them whole.
export const parting = { value: 0 }
export const partBoughs =
  'diffuseColor.a*=smoothstep(.3,.8,length(vViewPosition));'
