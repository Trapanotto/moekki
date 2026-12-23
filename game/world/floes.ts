import { Float32BufferAttribute, Geometry, Mesh, ShaderMaterial, Vector4 } from '../engine/index.ts'
import { coast, cove, island, isleRadius, navigable } from '../region.ts'
import { sequence, tau } from './kit.ts'

// The solid plates occupy the shallow non-navigable strip. The outermost
// corners have room for rocking and the entire channel remains open for
// oars, lines and the swimming ladder, including either island landing.
export function icePlates() {
  const random = sequence(82478)
  const pieces: { x: number; z: number; r: number }[] = []
  for (let i = 0; i < 520; i++) {
    const r = 0.074 + 0.286 * random() ** 2
    const around = i % 4 === 3
    const angle = random() * tau
    const x = around
      ? island.x + island.rx * 1.057 * Math.cos(angle)
      : [-5, cove.x, -45][i % 4] + (random() - 0.5) * 25
    const z = around ? island.z + island.rz * 1.057 * Math.sin(angle) : coast(x) - 0.57 - 0.85 * random()
    if (Math.abs(x - island.x) < 3.43 + r || Math.abs(x - cove.x) < 2.04 + r) continue
    let safe = true
    for (let k = 0; k < 8; k++) {
      const a = (k * tau) / 8
      const u = x + (r + 0.125) * Math.cos(a),
        v = z + (r + 0.125) * Math.sin(a)
      if (navigable(u, v) || (around ? isleRadius(u, v) < 0.97 : v > coast(u) - 0.15)) {
        safe = false
        break
      }
    }
    if (!safe || pieces.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r + 0.115) ** 2)) continue
    pieces.push({ x, z, r })
  }
  return pieces
}

// All plates share one indexed mesh. Each one has a milky top, a chipped
// bevel and a darker underwater wall. Anchor and phase stay constant on
// the plate so a passing wave rocks it as one rigid piece.
export function iceGeometry() {
  const random = sequence(46031)
  const xyz: number[] = [],
    centre: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (const { x, z, r } of icePlates()) {
    const seed = random()
    // Slivers stay simple. Broad pans carry enough corners to look worn.
    const n = 4 + Math.round(19 * r) + Math.floor(random() * 2)
    const h = 0.014 + 0.055 * r + 0.015 * random()
    const squash = 0.48 + 0.52 * random()
    const a = tau * random()
    const put = (dx: number, y: number, dz: number, light: number, lip: number) => {
      xyz.push(x + Math.cos(a) * dx - Math.sin(a) * dz, y, z + Math.sin(a) * dx + Math.cos(a) * dz)
      centre.push(x, z, seed)
      uv.push(light, lip)
    }
    const start = xyz.length / 3
    const turn = random() * tau,
      lobe = random() * tau
    put(0, h + 0.004, 0, 1, 0)
    for (let j = 0; j < n; j++) {
      const b = ((j + 0.23 * random()) * tau) / n,
        // Pans grind against each other until their corners are gone.
        reach = r * (0.81 + 0.1 * Math.sin(2 * b + turn) + 0.055 * Math.sin(3 * b + lobe) + 0.035 * random())
      const dx = reach * Math.cos(b),
        dz = reach * squash * Math.sin(b)
      put(dx * 0.89, h, dz * 0.89, 0.93, 0.11)
      put(dx, h * 0.62, dz, 1.24, 1)
      put(dx * 0.94, -0.056, dz * 0.94, 0.14, 0)
      const u = start + 1 + j * 3,
        v = start + 1 + ((j + 1) % n) * 3
      indices.push(start, v, u, u, v, v + 1, u, v + 1, u + 1, u + 1, v + 1, v + 2, u + 1, v + 2, u + 2)
    }
  }
  return new Geometry()
    .setAttribute('position', new Float32BufferAttribute(xyz, 3))
    .setAttribute('color', new Float32BufferAttribute(centre, 3))
    .setAttribute('uv', new Float32BufferAttribute(uv, 2))
    .setIndex(indices)
}

export function iceFloes(
  field: string,
  climate: { value: Vector4 },
  daylight: { value: Vector4 },
  boat: { value: Vector4 },
) {
  const mesh = new Mesh(
    iceGeometry(),
    new ShaderMaterial({
      uniforms: { climate, daylight, boat },
      vertexShader: `
      uniform vec4 climate,boat;
      out vec3 crust;
      out vec2 grain;
      void main(){
        vec2 center=color.xy, local=position.xz-center;
        float phase=color.z*81.7;
        float a=climate.x*(.53+.29*color.z)+phase;
        float wake=smoothstep(.04,.89,boat.w)*(1.-smoothstep(1.,5.,length(center-boat.xy)));
        float tilt=(1.-.78*climate.z)*(.4+.13*climate.w)+.43*wake;
        float spin=tilt*.136*sin(a);
        vec2 drift=tilt*vec2(.047*sin(a*.49),.032*cos(a*.91));
        vec2 offset=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*local;
        vec3 p=position;
        p.xz=center+offset+drift;
        p.y+=tilt*(.009*sin(a*2.4)+.051*dot(offset,vec2(cos(a),sin(a))));
        p.y-=.061*(1.-smoothstep(.02,.39,climate.z-color.z*.24));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        crust=vec3(uv,color.z);
        grain=position.xz;
      }`,
      fragmentShader:
        field +
        `
      uniform vec4 daylight;
      in vec3 crust;
      in vec2 grain;
      void main(){
        float speckle=noise(grain*57.);
        float cloud=noise(grain*6.4+.16*speckle);
        float line=abs(cloud-.46);
        float vein=1.-smoothstep(.004,.012+fwidth(line),line);
        vec3 ice=mix(vec3(.058,.155,.221),vec3(.301,.396,.531),smoothstep(.26,.81,cloud+crust.z*.22));
        ice+=vec3(.11,.159,.166)*crust.y+vec3(.128,.12,.109)*daylight.x;
        ice*=crust.x*(.88+.22*speckle-.22*vein)*(1.-.36*daylight.z);
        pixel=vec4(ice,1.);
        /*display*/
      }`,
    }),
  )
  mesh.layers.set(1)
  mesh.renderOrder = 4
  return mesh
}
