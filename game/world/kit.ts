import { handheld } from '../device.ts'
import {
  AdditiveBlending,
  BoxGeometry,
  Geometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Material,
  Matrix4,
  Mesh,
  UnlitMaterial,
  SurfaceMaterial,
  MirroredRepeatWrapping,
  Node3D,
  PointLight,
  Quaternion,
  RepeatWrapping,
  RoundedBoxGeometry,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector2,
  Vector3,
  mergeGeometries,
  within,
  InstancedMesh,
} from '../engine/index.ts'
import { finishes } from '../engine/glsl.ts'
import type { Point } from '../grounds.ts'

export function sequence(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const tau = Math.PI * 2
export const half = Math.PI / 2
export const random = sequence(21913)
const wideGrain = new WeakSet<Texture>()
// ImageBitmap decodes away from the main thread and applies the Y orientation
// there. WebGL ignores UNPACK_FLIP_Y_WEBGL for a bitmap, so the fallback
// keeps the untouched HTML image. Phones keep a quarter of the pixels.
async function picture(src: string) {
  if (typeof createImageBitmap === 'function')
    try {
      const blob = await (await fetch(src)).blob()
      const options: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none' }
      const full = await createImageBitmap(blob, options)
      if (!handheld || full.width <= 1024) return full
      full.close()
      return await createImageBitmap(blob, { ...options, resizeWidth: 1024, resizeQuality: 'high' })
    } catch {
      /* WebGL can also upload the decoded HTML image directly. */
    }
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}
export function textures() {
  // Mesh construction only needs stable texture references and material
  // properties. Let downloads and image decoding overlap CPU and GL work.
  const jobs: Promise<void>[] = []
  const embedded: Record<string, string> = JSON.parse(
    document.getElementById('embedded-maps')?.textContent || '{}',
  )
  const [timber, tree, sky, aspen, smoke, slate, towel, branch, bark, snow, yarn, leather, fingertip] = [
    'honka',
    'kuusi',
    'taivas',
    'haapa',
    'savu',
    'vuolukivi',
    'frotee',
    'havu',
    'kaarna',
    'hanki',
    'villa',
    'nahka',
    'sormet',
  ].map((key) => {
    const map = new Texture()
    const src = embedded[key] ?? import.meta.env.BASE_URL + key + '.webp'
    jobs.push(
      picture(src).then((image) => {
        map.width = image.width
        map.height = image.height
        map.image = image
      }),
    )
    map.colorSpace = SRGBColorSpace
    return map
  })
  wideGrain.add(smoke)
  timber.wrapS = timber.wrapT = RepeatWrapping
  timber.anisotropy = 8
  sky.wrapS = MirroredRepeatWrapping
  for (const tex of [aspen, smoke, slate, towel, bark, snow]) {
    tex.wrapS = tex.wrapT = MirroredRepeatWrapping
    tex.anisotropy = 12
  }
  const wear = wearMap()
  woodFinish(timber, 0.36, 0.19, 0.17)
  woodFinish(smoke, 0.1, 0.078, 0.34)
  woodFinish(aspen, 0.854, 0.131, 0.14)
  return {
    timber,
    tree,
    sky,
    aspen,
    smoke,
    slate,
    towel,
    branch,
    bark,
    snow,
    wear,
    yarn,
    leather,
    fingertip,
    ready: Promise.allSettled(jobs),
  }
}
export type Maps = Awaited<ReturnType<typeof textures>>

export function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}
export function grainMap() {
  const noise = painted(512, 512, (ctx) => {
    const pix = ctx.createImageData(512, 512)
    const data = pix.data
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 212 + random() * 43
      data[i + 3] = 255
    }
    ctx.putImageData(pix, 0, 0)
    for (let i = 0; i < 7000; i++) {
      const r = 1 + random() ** 3 * 32
      ctx.fillStyle = 'rgba(108,0,0,.018)'
      const x = random() * 512,
        y = random() * 512
      for (const dx of [0, x > 256 ? -512 : 512])
        for (const dy of [0, y > 256 ? -512 : 512]) {
          ctx.beginPath()
          ctx.ellipse(x + dx, y + dy, r, 0.52 * r, -0.24, 0, tau)
          ctx.fill()
        }
    }
    // Red remains the metal height field. Finger grease (green) and
    // broad wiping marks (blue) only disturb the reflected highlight.
    const rng = sequence(8460)
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 13; i++) {
      ctx.save()
      ctx.translate(45 + 422 * rng(), 59 + 394 * rng())
      ctx.rotate(1.4 * (rng() - 0.5))
      ctx.scale(0.66 + 0.21 * rng(), 1)
      const smear = ctx.createRadialGradient(0, 0, 1, 2, 3, 45)
      smear.addColorStop(0, '#0000d0')
      smear.addColorStop(1, '#000000')
      ctx.fillStyle = smear
      ctx.fillRect(-45, -45, 90, 90)
      const lean = 0.08 + 0.35 * rng()
      for (let ring = 1; ring < 16; ring++) {
        ctx.beginPath()
        for (let k = 0; k < 48; k++) {
          const a = (k / 48) * tau
          const r = ring * 2.35 + 0.7 * Math.sin(a * 3 + 0.18 * ring) + 0.3 * rng()
          const y = r * Math.sin(a)
          const x = r * Math.cos(a) + lean * y - 0.009 * y * y
          if (k === 0 || rng() < 0.066) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.lineWidth = 0.96 + rng() * 0.5
        ctx.strokeStyle = 'rgba(0,255,0,' + (1 - (ring / 16) ** 3) + ')'
        ctx.stroke()
      }
      ctx.restore()
    }
  })
  noise.wrapS = noise.wrapT = RepeatWrapping
  noise.anisotropy = 4
  return noise
}

// A single linear tile stores broad changes in polish, elongated dry
// fibres and isolated cuts. Filtered mip levels keep the cuts from
// crawling as a plank recedes. Preserve the world's original RNG stream.
function wearMap() {
  const rng = sequence(97969)
  const map = painted(1536, 768, (c) => {
    c.fillStyle = '#180000'
    c.fillRect(0, 0, 1536, 768)
    c.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 445; i++) {
      c.save()
      c.translate(rng() * 1536, rng() * 768)
      c.rotate((rng() - 0.5) * 0.34)
      c.scale(18 + 283 * rng(), 7 + 67 * rng())
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      grad.addColorStop(0, '#ff00003b')
      grad.addColorStop(1, '#ff000000')
      c.fillStyle = grad
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (let i = 0; i < 12300; i++) {
      const x = rng() * 1536,
        y = rng() * 768
      const cut = i < 280
      const length = 3 + (cut ? 83 : 133) * rng() ** 3
      const slope = (rng() - 0.5) * (cut ? 0.51 : 0.022)
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(
        x + 0.6 * length,
        y + 0.6 * length * slope + rng() * 2 - 1,
        x + length,
        y + length * slope,
      )
      c.lineWidth = (cut ? 0.66 : 0.4) + rng() ** 3 * 1.4
      c.strokeStyle = cut ? '#0000ffcc' : '#00ff0074'
      c.stroke()
    }
  })
  map.colorSpace = 'linear'
  map.wrapS = map.wrapT = MirroredRepeatWrapping
  map.anisotropy = 4
  return map
}

const lumber = new WeakSet<Texture>()
// The three local wood scans have very different linear red levels. Use
// deviations about each scan's centre so dark stain does not imply grit.
function woodFinish(map: Texture, centre: number, span: number, polish: number) {
  lumber.add(map)
  finishes.set(map, (s) => {
    s.uniforms.woodCut = { value: new Vector3(centre, span, polish) }
  })
}
// Use a shared surface program so the driver only has to compile the
// expensive indoor, window and outdoor light transport once.
function standardFinish(m: Maps) {
  const plain = new Vector3()
  return (s: import('../engine/index.ts').Shader) => {
    s.uniforms.woodCut ??= { value: plain }
    s.uniforms.woodWear = { value: m.wear }
    s.uniforms.seam ??= { value: new Vector2(0, 1) }
    s.uniforms.checks ??= s.uniforms.woodWear
    s.uniforms.cladding ??= { value: 0 }
    // Structural lumber, exterior siding and panel seams share one program.
    s.fragmentShader =
      'uniform vec2 seam;uniform sampler2D checks;uniform int cladding;\n' +
      s.fragmentShader
        .replace(
          '/*pigment*/',
          `
      float frost=0., fleck=0., grainIce=0.;
      if(cladding==3){
        vec2 board=vec2(worldSurface.x-seam.x,-worldSurface.z-5.23);
        float joint=abs(fract(board.y/.198+.5)-.5);
        float end=smoothstep(.48,.88,abs(board.x));
        float gap=smoothstep(.32,.49,joint);
        grainIce=texture(checks,board*vec2(.81,2.51)).r;
        fleck=texture(checks,st*vec2(5.33,2.63)).r;
        float nail=1.-smoothstep(.008,.057,length(vec2(abs(board.x)-.836,.198*joint)));
        frost=smoothstep(.52,.835,.31*end+.18*gap+.24*nail+.116*max(0.,1.-board.y)
             +.33*grainIce+.24*fleck+.055*sin(board.y*8.1+board.x*2.65));
        frost*=max(0.,worldNormal.y);
        diffuseColor.rgb*=.82+.097*cos(floor(board.y/.198+.5)*2.37)+.11*grainIce;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.69,.86)*(.41+fleck*.81),.92*frost);
      }else if(cladding>0){
        vec3 fibres=texture(checks,st*vec2(1.184,1.073)).rgb;
        diffuseColor.rgb*=mix(vec3(1.),fibres*1.43,.78);
        if(cladding==2){
          float streak=texture(map,worldSurface.xz*vec2(1.7,1.31)+vec2(.019,.037)*worldSurface.y).g;
          float splash=(1.-smoothstep(.5,1.23,worldSurface.y))*smoothstep(.15,.68,streak);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.59,.66),splash);
          diffuseColor.rgb+=vec3(.084,.046,.012)*smoothstep(.76,.98,fibres.r);
        }
      }`,
        )
        .replace('float grain=roughness;', 'float grain=cladding==3?.616+.32*frost+.085*grainIce:roughness;')
        .replace(
          '/*response*/',
          `
      // Frost softens the grazing moon reflection across the wet planks.
      if(cladding==3){
        float peak=max(lightSum.directSpecular.r,lightSum.directSpecular.b);
        lightSum.directSpecular/=1.+peak*(1.82+.89*frost+.54*fleck);
      }else if(cladding==1){
        float joint=abs(fract((worldSurface.y-seam.x)/seam.y+.5)-.5)*seam.y;
        float recess=1.-smoothstep(.0012,.0068,joint);
        float lip=smoothstep(.04,.64,abs(worldNormal.y));
        float shadow=1.-recess*(.56+.37*lip);
        lightSum.indirectDiffuse*=shadow;
        lightSum.directDiffuse*=shadow;
        lightSum.indirectSpecular*=shadow*shadow;
        lightSum.directSpecular*=shadow*shadow;
      }`,
        )
    s.vertexShader =
      'layout(location=12) in vec4 cutFace; layout(location=13) in float cutTag; out vec4 plank; flat out float sawn;\n' +
      s.vertexShader.replace('st=uv;', 'st=uv; plank=cutFace; sawn=cutTag;')
    s.fragmentShader =
      'in vec4 plank; flat in float sawn; uniform sampler2D woodWear;uniform vec3 woodCut;\n' +
      s.fragmentShader.replace(
        '/*finish*/',
        `
      if(woodCut.x>0.){
      float nearCut=1.-smoothstep(6.,17.,length(vViewPosition));
      vec3 wear=texture(woodWear,st*vec2(1.441,1.239)).rgb;
      vec3 fine=texture(woodWear,st*vec2(3.27,3.92)+vec2(.47,.26)).rgb;
      float latewood=clamp((woodCut.x-texel.r)/woodCut.y,-1.,1.);
      float openPore=smoothstep(.22,.93,latewood);
      // Dimensions of each cut survive batching. Wear tends to expose
      // fresh wood at the ends and on the eased lips of adjacent planks.
      vec2 margins=max(vec2(0.),plank.zw-abs(plank.xy));
      float border=min(margins.x,margins.y);
      float pixelSpan=fwidth(border);
      float milled=step(.003,abs(sawn));
      float seasoning=milled*(abs(sawn)-.51);
      float rim=milled*(1.-smoothstep(.001,.007+.011*wear.r,border));
      rim*=1.-smoothstep(.014,.052,pixelSpan);
      float sanding=smoothstep(.10,.84,.7*wear.r+.3*fine.r);
      float scuff=clamp(wear.b*1.19+fine.b*.58,0.,1.);
      float splinter=nearCut*(rim*(.14+.52*sanding+.58*wear.g)+.44*scuff);
      float up=smoothstep(.64,.92,worldNormal.y);
      float lustre=woodCut.z*(.29+.71*up)*(.57+.65*sanding);
      float fibre=nearCut*(.61*wear.g+.49*fine.g);
      // The same cut retains its hue across faces. End grain absorbs more
      // stain, and its growth rings continue across the bevel. Filter the
      // bands before they reach the pixel frequency.
      float endGrain=step(.003,-sawn);
      vec2 heart=plank.xy+vec2(.11*seasoning,.092+.106*seasoning);
      float rings=length(heart*vec2(.973,1.17))*(186.+64.*seasoning)+wear.r*.49;
      float band=cos(rings*6.283185);
      float porous=endGrain*(.5+.5*band*(1.-smoothstep(.24,.65,fwidth(rings))));
      float hairline=nearCut*(1.-smoothstep(.002,.013+.009*sanding,border))*milled;
      float stain=clamp(.5+.74*seasoning+.69*(wear.r-.39),0.,1.);
      diffuseColor.rgb*=vec3(1.)+seasoning*vec3(.28,.37,.47);
      diffuseColor.rgb*=1.+.193*fibre-.147*latewood-.159*sanding-.34*porous-.36*hairline;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.27+vec3(.073,.051,.034),splinter*(1.-.79*hairline));
      grain=clamp(mix(grain,roughness,.26)+.085*openPore+.116*scuff-.085*fibre-lustre-.067*rim+.13*porous+.109*(stain-.5),.273,.89);
      float waterBeads=0.;
      #ifdef ROOM_VAPOUR
      vec3 water=worldSurface-saunaOrigin;
      vec3 oak=worldSurface-cabinOrigin;
      if(all(lessThan(abs(water.xz),vec2(2.15,1.76))) && water.y<2.35){
        float soak=smoothstep(.19,.74,.68*wear.r+.32*fine.r+.153*openPore);
        // Moisture collects along cut edges and embedded splinters.
        // Preserve a fine sheen where water clings to the sanded bench.
        float rimWet=1.-smoothstep(.003,.029,border);
        waterBeads=mistFilm*nearCut*smoothstep(.21,.76,fine.g+.39*wear.g+.38*rimWet*milled);
        float film=min(1.,mistFilm*(.31+.65*soak)*(.65+.35*up)+.31*waterBeads);
        diffuseColor.rgb*=vec3(1.)-film*vec3(.32,.44,.51);
        grain=max(.178,grain-.36*film-.112*waterBeads);
      }else if(all(lessThan(abs(oak.xz),vec2(3.14,2.74))) && oak.y<2.88){
        // Wear is continuous across adjacent boards, but hard grain and
        // recessed seams keep their finish. The door threshold and the
        // walk beside the rug carry the most polished streaks.
        float passage=abs(oak.x+.85*smoothstep(.16,1.48,2.74-oak.z));
        float path=1.-smoothstep(.24,1.03,passage+.13*wear.r);
        float floorPolish=path*(1.-smoothstep(.02,.13,abs(oak.y)))*up;
        float exposed=floorPolish*(1.-.71*hairline)*(.44+.54*sanding);
        diffuseColor.rgb*=vec3(1.)+exposed*vec3(.25,.18,.094);
        grain=max(.248,grain-.13*exposed);
        // A small irregular patch of meltwater at the threshold. The
        // warm floor near a lit stove retains far less surface water.
        vec2 sill=(oak.xz-vec2(0.,2.64))*vec2(1.46,1.28);
        float damp=1.-smoothstep(.27,.69,dot(sill,sill)+.39*wear.r-.18*openPore);
        damp*=up*(1.-smoothstep(.01,.085,abs(oak.y)))*(1.-fireLight.z);
        diffuseColor.rgb*=vec3(1.)-damp*vec3(.31,.42,.48);
        grain=max(.192,grain-.295*damp);
        // Soot accumulates above the flue and fades into the ceiling.
        vec2 flue=oak.xz-vec2(-2.04,-1.78);
        float charred=smoothstep(.8,2.69,oak.y)*(1.-smoothstep(.08,1.74,dot(flue,flue)+.19*wear.r));
        diffuseColor.rgb*=1.-.32*charred;
      }
      #endif
      float emboss=nearCut*(.00098*wear.g+.00053*fine.g-.00183*scuff-.0013*hairline-.00062*porous+.00041*rim)+.00084*waterBeads;
      surfaceNormal=raisedNormal(surfaceNormal,vec2(dFdx(emboss),dFdy(emboss)),.147);
      }
      /*metal*/
      `,
      )
    metallicFinish(s)
  }
}

// Local metric coordinates along and across each board. They are kept
// separate from the scan coordinates, whose phase changes for each cut.
function cutCoordinates(g: BoxGeometry, tag: number) {
  const p = g.attributes.position
  const data = new Float32Array(4 * p.count)
  const tags = new Float32Array(p.count)
  const extents = [0, 0, 0]
  for (let i = 0; i < p.count; i++)
    for (let axis = 0; axis < 3; axis++)
      extents[axis] = Math.max(extents[axis], Math.abs(p.array[i * 3 + axis]))
  const longAxis = extents.indexOf(Math.max(...extents))
  for (let i = 0; i < p.count; i++) {
    const normal = g.attributes.normal
    // Standard sawn planks use equal subdivisions on all six faces.
    // Adzed siding has extra rows across the crown and split face normals.
    const x = Math.abs(normal.getX(i)),
      y = Math.abs(normal.getY(i)),
      z = Math.abs(normal.getZ(i))
    const axis =
      g instanceof RoundedBoxGeometry ? Math.floor((i * 3) / p.count) : x > y && x > z ? 0 : y > z ? 1 : 2
    const u = axis === 0 ? 2 : 0,
      v = axis === 1 ? 2 : 1
    tags[i] = axis === longAxis ? -tag : tag
    data[i * 4] = p.array[i * 3 + u]
    data[i * 4 + 1] = p.array[i * 3 + v]
    data[i * 4 + 2] = extents[u]
    data[i * 4 + 3] = extents[v]
  }
  g.setAttribute('cutFace', new Float32BufferAttribute(data, 4))
  g.setAttribute('cutTag', new Float32BufferAttribute(tags, 1))
}
export type Mat = Material
export const plain = (color: string) => new SurfaceMaterial({ color, roughness: 0.88 })
export const luminous = (r: number, g: number, b: number) => new UnlitMaterial({ color: new Color(r, g, b) })
function surface(map: Texture, color: string, bumpScale: number, roughness = 0.71) {
  const mat = new SurfaceMaterial({
    map,
    color,
    bumpMap: map,
    bumpScale,
    roughnessMap: map,
    roughness,
  })
  return mat
}
// Nothing real is perfectly smooth. Lacquer, paper, enamel and ice without a
// map of their own share the fine relief of handled things. Eyes, lamps and
// clear glass stay polished, fur and leaves have their own shading.
export function handled(scene: Scene, relief: Texture) {
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || !o.geometry.attributes.uv) return
    for (const mat of [o.material].flat()) {
      if (!(mat instanceof SurfaceMaterial) || mat.bumpMap || mat.transparent || mat.side === DoubleSide) continue
      if (mat.roughness < 0.2 || mat.roughness > 0.95) continue
      mat.bumpMap = relief
      mat.bumpScale = mat.roughness < 0.5 ? 0.00009 : 0.0002
    }
  })
}
function metallicFinish(s: import('../engine/index.ts').Shader) {
  s.uniforms.patinated ??= { value: false }
  s.fragmentShader =
    'uniform bool patinated;\n' +
    s.fragmentShader.replace(
      '/*metal*/',
      `
        if(patinated){
        vec3 abrasions=texture(woodWear,st*vec2(1.39,1.78)).rgb;
        // Keep contact prints in local coordinates when a prop is lifted.
        // Suppress oversized marks on broad panels with metre-scale UVs.
        vec2 uvDx=dFdx(st),uvDy=dFdy(st);
        float uvArea=abs(uvDx.x*uvDy.y-uvDx.y*uvDy.x);
        float area=length(cross(dFdx(worldSurface),dFdy(worldSurface)));
        float detail=smoothstep(1.8,11.,uvArea/max(area,1.e-10))*(1.-smoothstep(.68,2.9,length(vViewPosition)));
        vec2 mark=texture(relief,st*vec2(2.13,1.19)).gb*detail;
        float oxide=smoothstep(.31,.91,abrasions.r);
        float scratch=abrasions.b+.29*abrasions.g;
        grain=clamp(grain-.035+.125*oxide+.135*scratch+.16*mark.x+.073*mark.y,.161,.68);
        diffuseColor.rgb*=1.-.13*oxide-.047*mark.x;
        diffuseColor.rgb+=vec3(.027,.024,.019)*scratch;
        // The narrow rim of an abrasion catches a reflected source even
        // on blackened iron. Screen derivatives filter receding scratches.
        float score=.00046*abrasions.b-.00013*abrasions.g;
        surfaceNormal=raisedNormal(surfaceNormal,vec2(dFdx(score),dFdy(score)),.056);
        }
        `,
    )
}
export function palette(m: Maps) {
  const wood = (color: string) => surface(m.timber, color, 0.023, 0.785)
  const relief = grainMap()
  // Fingerprints and small tool marks primarily break the reflected
  // image. Keep their contribution to the base metal colour very low.
  const metal = (color: string, metalness: number, roughness: number) => {
    const mat = new SurfaceMaterial({ color, metalness, roughness, bumpMap: relief, bumpScale: 0.00023 })
    mat.customize = (s) => {
      s.uniforms.patinated = { value: true }
    }
    return mat
  }
  const snowtex = m.snow
  const snow = new SurfaceMaterial({
    color: 0xeff8ff,
    map: snowtex,
    bumpMap: snowtex,
    bumpScale: 0.0075,
    roughness: 0.84,
  })
  // The low eaves reach into the box that marks each room. Without this the
  // snow on them would be lit as if it lay on the floor inside.
  snow.outdoor = true
  return {
    standardFinish: standardFinish(m),
    yarn: m.yarn,
    leather: m.leather,
    fingertip: m.fingertip,
    pine: surface(m.aspen, '#c8a17e', 0.013),
    aspen: surface(m.aspen, '#ffeecd', 0.009),
    ash: surface(m.aspen, '#d8b893', 0.008),
    carbon: surface(m.smoke, '#656264', 0.007),
    smoked: surface(m.smoke, '#efeeea', 0.008),
    smokedLight: surface(m.smoke, '#ffead4', 0.006),
    slate: surface(m.slate, '#dddada', 0.014, 0.52),
    bark: surface(m.bark, '#efdfcf', 0.046),
    linen: surface(m.towel, '#fffdf9', 0.007),
    moss: surface(m.towel, '#6a786a', 0.005),
    linenDark: surface(m.towel, '#46474b', 0.005),
    graphite: metal('#353538', 0.54, 0.37),
    nickel: metal('#c8beb0', 0.84, 0.28),
    enamel: new SurfaceMaterial({ color: '#eae2d5', metalness: 0.05, roughness: 0.19 }),
    dark: wood('#896252'),
    red: wood('#a56e60'),
    light: wood('#fff4dd'),
    end: wood('#cba873'),
    rail: wood('#785748'),
    snow,
    iron: metal('#282830', 0.47, 0.45),
    brass: metal('#e0ae69', 0.78, 0.28),
    black: plain('#100c0b'),
    fieldstone: surface(m.slate, '#d9d5d0', 0.033),
    rock: surface(m.slate, '#868892', 0.027),
    white: plain('#fff3d9'),
    fabric: surface(m.towel, '#872c22', 0.005),
    blue: plain('#384c62'),
    glow: luminous(7, 2.1, 0.32),
    filament: luminous(13, 6.2, 1.9),
  }
}
export type Palette = ReturnType<typeof palette>

// Static geometry is grouped by surface. A cabin or a stand of trees has one draw per material.
const cuts = sequence(86731)
export class Batch {
  turn(m: Mat, x: number, y: number, z: number, profile: [number, number][], segments = 40) {
    const points = profile.map(([r, h]) => new Vector2(r, h))
    this.add(new LatheGeometry(points, segments), m, x, y, z)
  }
  pieces = new Map<Mat, Geometry[]>()
  // Take over the parts of a batch drawn around another centre line.
  adopt(other: Batch, x: number) {
    for (const [m, parts] of other.pieces) {
      for (const g of parts) g.translate(x, 0, 0)
      this.pieces.set(m, [...(this.pieces.get(m) ?? []), ...parts])
    }
    other.pieces.clear()
  }
  add(g: Geometry, m: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    if (g instanceof BoxGeometry && m.map && lumber.has(m.map)) {
      const seed = Math.sin(x * 19.837 + y * 17.74 + z * 12.413) * 3547.378
      cutCoordinates(g, 0.01 + seed - Math.floor(seed))
    }
    if (rx || ry || rz) g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz, 'YXZ')))
    g.translate(x, y, z)
    if (!this.pieces.has(m)) this.pieces.set(m, [])
    this.pieces.get(m)!.push(g)
  }
  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    const g = new BoxGeometry(w, h, d)
    const uv = g.attributes.uv
    const a = random(),
      b = random()
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const horiz = i < 8 ? d : w,
        vert = i >= 8 && i < 16 ? d : h
      if (vert > horiz * 1.2) uv.setXY(i, a + (v * vert) / 3, b + (u * horiz) / 2)
      else uv.setXY(i, a + (u * horiz) / 3, b + (v * vert) / 2)
    }
    this.add(g, m, x, y, z, rx, ry, rz)
  }
  // Rounded boards in metres. Grain follows the long axis, with a new cut for each piece.
  board(
    m: Mat,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.005,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w / 3, h / 3, d / 3, r))
    const uv = g.attributes.uv,
      pos = g.attributes.position
    const u = cuts() * 3,
      v = cuts() * 3
    const scale = m instanceof SurfaceMaterial && m.map && wideGrain.has(m.map) ? 2.4 : 1.55
    for (let i = 0; i < uv.count; i++) {
      const a = pos.getX(i),
        b = pos.getY(i),
        c = pos.getZ(i)
      const major = w >= d && w >= h ? a : h >= d ? b : c
      const minor = w >= d && w >= h ? b + c : h >= d ? a + c : a + b
      uv.setXY(i, u + major / scale, v + minor / 0.87)
    }
    this.add(g, m, x, y, z, rx, ry, rz)
  }
  pole(m: Mat, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0, top = r, n = 12) {
    this.add(new CylinderGeometry(top, r, h, n), m, x, y, z, rx, 0, rz)
  }
  // A turned piece with its grain in metres along the axis.
  shaft(m: Mat, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0, top = r, n = 14) {
    const g = new CylinderGeometry(top, r, h, n)
    const { uv } = g.attributes
    const u = cuts() * 3
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + (uv.getY(i) * h) / 1.55, (uv.getX(i) * tau * r) / 0.87)
    this.add(g, m, x, y, z, rx, 0, rz)
  }
  oval(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, n = 10) {
    this.add(new SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(w, h, d), m, x, y, z)
  }
  stick(m: Mat, a: Point, b: Point, r: number, r2 = r, n = 8) {
    const start = new Vector3(...a),
      end = new Vector3(...b)
    const dir = end.clone().sub(start)
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize())
    const g = new CylinderGeometry(r2, r, dir.length(), n).applyQuaternion(q)
    const mid = start.lerp(end, 0.5)
    this.add(g, m, mid.x, mid.y, mid.z)
  }
  // For things strewn over a wide area: one group per place, so those behind
  // the viewer stay undrawn. Whatever is small fades from view with distance.
  strew(parent: Node3D, size: number, shadow = true, near = 70) {
    const places = new Map<string, Batch>()
    for (const [m, parts] of this.pieces)
      for (const g of parts) {
        const { center, radius } = g.computeBoundingSphere()
        const small = radius < 0.75
        const id = [Math.floor(center.x / size), Math.floor(center.z / size), small].join()
        let place = places.get(id)
        if (!place) places.set(id, (place = new Batch()))
        const list = place.pieces.get(m)
        if (list) list.push(g)
        else place.pieces.set(m, [g])
      }
    this.pieces.clear()
    for (const [id, place] of places) {
      const group = place.finish(parent, shadow)
      if (id.endsWith('true')) within(group, near)
    }
  }
  finish(parent: Node3D, shadow = true) {
    const group = new Group()
    for (const [m, geo] of this.pieces) {
      const mesh = new Mesh(mergeGeometries(geo), m)
      mesh.castShadow = shadow && !(m instanceof UnlitMaterial) && !m.transparent
      mesh.receiveShadow = true
      group.add(mesh)
    }
    parent.add(group)
    this.pieces.clear()
    return group
  }
}
let halo: Texture
export function glow(
  parent: Node3D,
  x: number,
  y: number,
  z: number,
  diameter: number,
  opacity = 0.36,
  color = 0xff903b,
) {
  halo ??= painted(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [r, a] of [
      [0, 1],
      [0.12, 0.76],
      [0.33, 0.31],
      [0.61, 0.095],
      [1, 0],
    ])
      g.addColorStop(r, 'rgba(255,255,255,' + a + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  const mat = new SpriteMaterial({
    map: halo,
    color,
    opacity,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const sprite = new Sprite(mat)
  sprite.scale.setScalar(diameter)
  sprite.position.set(x, y, z)
  parent.add(sprite)
  return sprite
}
// Many equal halos that never change, drawn in one go.
export function glows(parent: Node3D, at: Point[], diameter: number, opacity: number, color = 0xff903b) {
  const one = glow(parent, 0, 0, 0, diameter, opacity, color)
  parent.remove(one)
  const mesh = new InstancedMesh(one.geometry, one.material, at.length)
  at.forEach(([x, y, z], i) =>
    mesh.setMatrixAt(i, new Matrix4().makeScale(diameter, diameter, diameter).setPosition(x, y, z)),
  )
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}
export function light(
  parent: Node3D,
  x: number,
  y: number,
  z: number,
  power: number,
  range: number,
  color = 0xff9a45,
) {
  const bulb = new PointLight(color, power, range, 1.8)
  bulb.position.set(x, y, z)
  parent.add(bulb)
  return bulb
}
