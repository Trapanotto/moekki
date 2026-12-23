import { gust } from '../weather.ts'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  Geometry,
  CircleGeometry,
  Color,
  Data3DTexture,
  Group,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  SurfaceMaterial,
  Node3D,
  Points,
  PointsMaterial,
  RepeatWrapping,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Texture,
  TorusGeometry,
} from '../engine/index.ts'
import { glow, light, painted, sequence, tau, type Palette, type Batch } from './kit.ts'
import type { Point } from '../grounds.ts'

export function lantern(b: Batch, p: Palette, parent: Node3D, x: number, y: number, z: number, lit = false) {
  b.turn(
    p.graphite,
    x,
    y,
    z,
    [
      [0, 0],
      [0.106, 0],
      [0.116, 0.008],
      [0.116, 0.026],
      [0.109, 0.031],
      [0.102, 0.064],
      [0.087, 0.069],
      [0, 0.069],
    ],
    32,
  )
  b.turn(
    p.brass,
    x,
    y,
    z,
    [
      [0.111, 0.027],
      [0.112, 0.036],
      [0.107, 0.04],
    ],
    32,
  )
  b.turn(
    p.glow,
    x,
    y,
    z,
    [
      [0, 0.061],
      [0.058, 0.061],
      [0.071, 0.078],
      [0.077, 0.105],
      [0.074, 0.137],
      [0.051, 0.215],
      [0.054, 0.27],
      [0, 0.272],
    ],
    32,
  )
  b.turn(
    p.graphite,
    x,
    y,
    z,
    [
      [0.084, 0.253],
      [0.097, 0.27],
      [0.098, 0.285],
      [0.126, 0.29],
      [0.124, 0.302],
      [0.063, 0.337],
      [0.053, 0.354],
      [0.047, 0.359],
      [0.047, 0.382],
      [0, 0.382],
    ],
    32,
  )
  for (const [r, h] of [
    [0.094, 0.068],
    [0.096, 0.255],
    [0.123, 0.295],
    [0.047, 0.376],
  ])
    b.add(new TorusGeometry(r, 0.005, 7, 34), p.brass, x, y + h, z, Math.PI * 0.5)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    const dx = 0.089 * Math.sin(a),
      dz = 0.089 * Math.cos(a)
    b.pole(p.iron, x + dx, y + 0.162, z + dz, 0.006, 0.207)
    b.oval(p.brass, x + dx, y + 0.068, z + dz, 0.01, 0.01, 0.01)
    if (i % 3 === 0) b.pole(p.graphite, x + dx * 1.21, y + 0.16, z + dz * 1.21, 0.011, 0.258)
  }
  b.add(new TorusGeometry(0.081, 0.006, 7, 32), p.graphite, x, y + 0.444, z, 0, 0.577)
  b.add(new TorusGeometry(0.019, 0.005, 6, 15), p.brass, x, y + 0.389, z, 0, 2.13)
  glow(parent, x, y + 0.19, z, 1.83, 0.46)
  if (lit) light(parent, x, y + 0.18, z + 0.144, 2.25, 3.6)
}
let smokeMap: Texture
export function vapor(scene: Node3D, at: Point, size: number, drift: number, shade = 0x8cabc9) {
  smokeMap ??= painted(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.39, '#ffffff83')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  const fog = Array.from({ length: 14 }, () => {
    const s = new Sprite(
      new SpriteMaterial({ map: smokeMap, transparent: true, reactive: 1, depthWrite: false, color: shade }),
    )
    scene.add(s)
    return s
  })
  return (t: number, strength: number, wind = gust(t), age = Infinity) => {
    for (let i = 0; i < fog.length; i++) {
      const f = fog[i],
        k = (t / (size * 2.8) + i / fog.length) % 1
      f.visible = strength > 0.001
      f.position.set(
        at[0] +
          size *
            (drift * k * k * (size > 1 ? 0.56 + 0.22 * gust(t - k) + 0.53 * wind : 1) +
              0.15 * k * Math.sin(i * 4 + t)),
        at[1] + size * k * 1.82,
        at[2] + 0.19 * size * k * Math.cos(i * 4 + t),
      )
      f.scale.setScalar(size * (0.3 + k * 0.99))
      if (Number.isFinite(age)) {
        f.position.x += (0.041 + k * 0.157) * Math.sin(i * 2.399 + 2.8 * t)
        f.position.z += (0.024 + k * 0.106) * Math.cos(i * 2.399 + 2.5 * t)
      }
      f.material.rotation = 0.3 * t + 3.5 * i
      f.material.opacity = (1 - k) * 0.255 * strength * Math.min(1, Math.max(0, (age - k * size * 1.63) * 4))
    }
  }
}
let eddies: Data3DTexture
function noiseVolume() {
  if (!eddies) {
    const rand = sequence(37082)
    eddies = new Data3DTexture(
      Uint8Array.from({ length: 32 ** 3 }, () => rand() * 256),
      32,
      32,
      32,
    )
    eddies.magFilter = eddies.minFilter = LinearFilter
    eddies.wrapS = eddies.wrapT = eddies.wrapR = RepeatWrapping
    eddies.needsUpdate = true
  }
  return eddies
}
export function flames(parent: Node3D, at: Point, size: number, power: number) {
  const fire = new Group()
  fire.position.set(...at)
  fire.scale.setScalar(size)
  parent.add(fire)
  const boxed = power < 5
  const lightSource = light(
    parent,
    at[0],
    at[1] + size * 0.44,
    at[2] + (boxed ? 0.301 : 0.073),
    power,
    boxed ? 2.84 : 4.9,
    0xff7621,
  )
  const heat = glow(fire, 0, 0.43, 0.04, boxed ? 1.34 : 2.38, 0.44, 0xff6819)
  const clock = { value: 0 }
  // Integrate emission from the front of the volume along the local viewing ray.
  // A narrow depth inside the stove prevents flames leaking through the ironwork.
  const mat = new ShaderMaterial({
    transparent: true,
    reactive: 1,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { outside: { value: !boxed }, t: clock, turbulence: { value: noiseVolume() } },
    vertexShader: `out vec3 eye,entry;
      void main(){
        entry=(instanceMatrix*vec4(position,1.)).xyz;
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(entry,1.);
      }`,
    fragmentShader: `in vec3 eye, entry;
    uniform float t;
    uniform bool outside;
    uniform mat4 projectionMatrix,modelViewMatrix;
    uniform highp sampler3D turbulence;
    float noise(vec3 a){return texture(turbulence,a/32.).r;}
    void main(){
      vec3 ray=normalize(entry-eye);
      // Split into 4³ cells so the kettle and logs occlude the flame at the right depth.
      vec3 st=(entry+ray*.00002)*4.;
      vec3 d=(step(vec3(0.),ray)-fract(st))/(4.*ray+vec3(.000001));
      float stride=min(min(d.x,d.y),d.z);
      float stepD=stride/7.;
      vec4 clip=projectionMatrix*modelViewMatrix*vec4(entry+ray*stride*.5,1.);
      gl_FragDepth=.5+.5*clip.z/clip.w;
      float jitter=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
      vec3 x=entry+ray*stepD*jitter;
      x.y+=.5;
      vec3 fire=vec3(0.);
      for(int i=0;i<7;i++){
        float h=x.y;
        vec3 p=x*vec3(9.,3.91,9.)-vec3(t*.49,t*4.28,-t*.07);
        float n=noise(p);
        float curl=noise(p*2.13+vec3(n*1.52,-t*1.25,n));
        float band=n*.46+.37*curl+.17*noise(p*5.74+curl*1.9);
        vec2 q=x.xz+(vec2(n,curl)-.5)*(.077+.225*h);
        float heat=1.097-h*.936-4.89*dot(q,q)+(band-.55)*1.67;
        float envelope=smoothstep(.01,.13,h)*(1.-smoothstep(.36,.494,length(x.xz)))*(1.-smoothstep(.84,1.,h));
        // The underside of the kettle deflects and cools the plume.
        if(outside)envelope*=1.-smoothstep(.508,.61+.083*smoothstep(.18,.35,length(x.xz)),h);
        float density=smoothstep(.424,.483,heat)*envelope;
        vec3 col=mix(vec3(1.8,.044,.002),vec3(4.6,.846,.05),smoothstep(.19,.9,heat));
        col=mix(col,vec3(7.,5.,1.19),smoothstep(.79,1.36,heat));
        fire+=stepD*density*(.93+1.59*curl)*col;
        x+=ray*stepD;
      }
      pixel=vec4(fire,1.);
      /*display*/
    }`,
  })
  const volume = new InstancedMesh(new BoxGeometry(0.25, 0.25, 0.25), mat, 64)
  for (let i = 0; i < 64; i++) {
    const coord = (k: number) => ((Math.floor(i / k) % 4) - 1.5) * 0.25
    volume.setMatrixAt(i, new Matrix4().makeTranslation(coord(1), coord(4), coord(16)))
  }
  volume.position.y = 0.49
  volume.scale.set(boxed ? 1.075 : 1.23, 1, boxed ? 0.064 : 1.17)
  fire.add(volume)
  const embers = new Geometry()
  const verts = new Float32Array(26 * 3)
  embers.setAttribute('position', new BufferAttribute(verts, 3))
  const sparks = new Points(
    embers,
    new PointsMaterial({
      size: 0.024,
      color: new Color(5, 1.63, 0.26),
      transparent: true,
      reactive: 1,
      depthWrite: false,
      map: painted(32, 32, (c) => {
        const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
        g.addColorStop(0, 'white')
        g.addColorStop(0.34, '#ffffffea')
        g.addColorStop(1, '#ffffff00')
        c.fillStyle = g
        c.fillRect(0, 0, 32, 32)
      }),
    }),
  )
  if (!boxed) fire.add(sparks)
  return (t: number, amount: number, wind = gust(t)) => {
    fire.visible = amount > 0
    clock.value = t
    const flicker = 0.89 + 0.067 * Math.sin(t * 14) + 0.072 * Math.cos(t * 7) + 0.035 * Math.sin(t * 38)
    lightSource.intensity = power * amount * flicker * (boxed ? 0.85 : 0.54)
    heat.material.opacity = (boxed ? 0.085 : 0.12) * flicker * amount
    fire.scale.setScalar(size * (0.78 + 0.22 * amount))
    const rise = boxed ? 0 : 0.096 * Math.cos(5.33 * t) + 0.061 * Math.cos(t * 8.87)
    volume.scale.x = (boxed ? 1.075 : 1.23) + rise
    volume.scale.z = (boxed ? 0.345 : 1.17) - rise * 0.63
    if (boxed) return
    for (let i = 0; i < 26; i++) {
      const u = (t * 0.54 + i / 26) % 1
      verts[i * 3] = Math.sin(i * 357 + t * 2) * (0.24 + 0.13 * u) + u * u * 0.46 * wind
      verts[i * 3 + 1] = u * (1 + Math.cos(i) * 0.38)
      verts[i * 3 + 2] = Math.sin(i * 232 + t) * 0.3
    }
    embers.attributes.position.needsUpdate = true
  }
}
// Each log end has a cambium layer, irregular growth rings and fine radial checking.
let cutFace: SurfaceMaterial
export function cut() {
  if (cutFace) return cutFace
  const rand = sequence(92)
  const map = painted(512, 512, (c) => {
    c.fillStyle = '#ce9c62'
    c.fillRect(0, 0, 512, 512)
    c.translate(261, 229)
    for (let i = 0; i < 22000; i++) {
      c.fillStyle = i % 2 ? '#431e0715' : '#fffbe525'
      c.fillRect(rand() * 512 - 261, rand() * 512 - 229, rand() + 1, rand() * 3)
    }
    for (let i = 3; i < 306; i += 4 + rand() * 21) {
      c.beginPath()
      for (let j = 0; j <= 256; j++) {
        const a = (j * tau) / 256,
          r = i * (1 + 0.039 * Math.sin(4 * a) + 0.023 * Math.sin(7 * a + i / 85)) + 0.97 * rand()
        c.lineTo(r * Math.cos(a), r * Math.sin(a))
      }
      c.strokeStyle = '#5d2b11b2'
      c.lineWidth = 1.8 + rand() * 3.8
      c.stroke()
    }
    for (let j = 0; j < 24; j++) {
      c.rotate(2.399)
      c.beginPath()
      c.moveTo(278, 1)
      c.lineTo(235, -2)
      c.lineTo(229, 3)
      c.lineTo(225 - rand() ** 3 * 125, rand() * 13)
      c.lineWidth = rand() * 3
      c.strokeStyle = '#47210cb0'
      c.stroke()
    }
  })
  cutFace = new SurfaceMaterial({ map, bumpMap: map, bumpScale: 0.009, roughness: 0.86 })
  return cutFace
}
export function billet(b: Batch, p: Palette, x: number, y: number, z: number, r: number, h: number) {
  const twist = Math.sin(12 * x - 67 * y + z) * 4
  b.pole(p.bark, x, y, z, r, h, Math.PI * 0.5, 0, r * 0.96, 14)
  for (const s of [-1, 1])
    b.add(
      new CircleGeometry(r * 0.883, 14),
      cut(),
      x,
      y,
      z + s * (h * 0.5 + 0.001),
      0,
      s < 0 ? Math.PI : 0,
      twist,
    )
}
