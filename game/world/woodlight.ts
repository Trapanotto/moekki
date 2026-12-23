import { Vector3, type Shader } from '../engine/index.ts'

// Foliage is drawn unlit, with its shading baked into the photographs. One
// shared level lets every crown follow the hour together with the snow.
export const woodlight = { value: new Vector3(1, 1, 1) }
export function daylit(s: Shader) {
  s.uniforms.woodlight = woodlight
  s.vertexShader =
    'uniform vec3 woodlight;\n' +
    s.vertexShader.replace('worldSurface=(model', 'vColor*=woodlight;\n worldSurface=(model')
}
