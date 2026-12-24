import type { Weather } from '../weather.ts'
import { spindrift } from './spindrift.ts'
import { bursts } from './burst.ts'
import { lumber } from './lumber.ts'
import { Timber, kept } from '../timber.ts'
import type { Sled } from '../snowmobile.ts'
import {
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Geometry,
  LinearFilter,
  Mesh,
  UnlitMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  coarse,
  standIn,
  within,
} from '../engine/index.ts'
import { fibreLight } from './fibreLight.ts'
import {
  clamp,
  deckHeight,
  dockX,
  inHome,
  onPier,
  pitX,
  pitZ,
  shore,
  snow,
  type Grounds,
  aside,
  lakeView,
} from '../grounds.ts'
import {
  SnowMarks,
  snowTrail,
  retireLegacySteps,
  SnowCover,
  visibleFraction,
  type SnowPrint,
  type MarkAnimal,
  atlasSize,
  snowPixel,
  snowDensity,
  snowProjection,
  townSheet,
} from './snowprint.ts'
import { boughs, clearance } from './branches.ts'
import { berryBeds, willows } from './understory.ts'
import { boulder, mineral, Scree } from './mineral.ts'
import { banks, lakesidePath } from './snowbanks.ts'
import { Batch, sequence, random, type Maps, type Palette } from './kit.ts'
import { island, northCoast, isleSnow, isleRadius, runout } from '../region.ts'
import { backcountry } from './backcountry.ts'
import { horizon } from './horizon.ts'
import { pasture } from '../reindeer.ts'
import { woods } from './woods.ts'
import { pineSheet } from './pine.ts'
import { daylit } from './woodlight.ts'
import { sway } from './sway.ts'
import { woodlandWind } from './wind.ts'

export { trail } from './snowfield.ts'
import { columns, track, terrain, type Snowfield } from './snowfield.ts'
export function snowAtlas(p: Palette) {
  const texture = new DataTexture(new Uint8Array(atlasSize * atlasSize * 4), atlasSize, atlasSize)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.colorSpace = SRGBColorSpace
  const town = new DataTexture(new Uint8Array(townSheet.width * townSheet.height * 4), townSheet.width, townSheet.height)
  town.minFilter = town.magFilter = LinearFilter
  town.colorSpace = SRGBColorSpace
  const animal = { value: new Vector4() },
    bunny = { value: new Vector3() }
  const mat = p.snow.clone()
  mat.vertexColors = true
  const mantle = { value: new Vector4() }
  // One profile for geometry and shading. Leave the stones supported,
  // concentrate meltwater in a shallow ring beyond the embers.
  const melt = `
    uniform vec4 mantle;
    float thawRing(vec2 p) {
      vec2 d=p-vec2(${pitX},${pitZ});
      float r=dot(d,d);
      return smoothstep(.19,.49,r)*(1.-smoothstep(.68,1.14+mantle.y*1.15,r));
    }
  `
  mat.outdoor = true
  mat.customize = (s) => {
    s.uniforms.bunny = bunny
    s.uniforms.animal = animal
    s.uniforms.mantle = mantle
    s.uniforms.tracks = { value: texture }
    s.uniforms.townTracks = { value: town }
    s.vertexShader =
      snowProjection +
      melt +
      'uniform highp sampler2D tracks,townTracks;\n' +
      s.vertexShader.replace(
        '/*deform*/',
        `/*deform*/
        float strip=sin(position.x*1.64+sin(position.z*3.81)+position.z*4.2);
        float ripples=.7*strip+.3*cos(position.z*8.71+position.x*2.81);
        vec4 imprint=townPrint(position.xz)?textureLod(townTracks,townUV(position.xz),0.):textureLod(tracks,printUV(position.xz),0.);
        float shovel=smoothstep(.19,.71,imprint.g-imprint.b);
        float bank=smoothstep(.19,.71,imprint.r-imprint.b);
        float packedPath=smoothstep(.02,.08,1.-color.r/max(.01,color.g));
        float softPowder=smoothstep(.02,.295,position.y)*color.r*(1.-.57*packedPath);
        float snowDepth=softPowder*(mantle.x*.047+mantle.w*.075*pow(max(ripples,0.),2.));
        float basin=thawRing(position.xz)*mantle.y;
        transformed.y+=snowDepth*(1.-basin)-.054*basin;
        // Compact first the fresh powder then the base. A pale raised
        // edge on a boot or runner is displaced snow, not another hole.
        float rim=smoothstep(.47,.85,imprint.b)*(1.-shovel);
        float push=mix(mix(.47,1.,shovel),-.61,bank);
        float relief=mix(mix(-.026,-.082,shovel),.082,bank)-push*snowDepth;
        transformed.y+=imprint.a*mix(relief,.009+.17*snowDepth,rim)*(1.-.68*basin);`,
      )
    s.fragmentShader =
      snowProjection +
      melt +
      'uniform highp sampler2D tracks,townTracks;uniform vec4 animal;uniform vec3 bunny;\n' +
      s.fragmentShader
        .replace(
          '/*pigment*/',
          `/*pigment*/
      // The photographed powder carries its own shadows. Relief does that here.
      diffuseColor.rgb*=mix(vec3(1.),textureLod(map,st,9.).rgb/max(texel.rgb,vec3(.12)),.5);
      vec4 foot=townPrint(worldSurface.xz)?textureLod(townTracks,townUV(worldSurface.xz),0.):textureLod(tracks,printUV(worldSurface.xz),0.);
      float lane=smoothstep(.19,.71,foot.g-foot.b);
      float lip=smoothstep(.19,.71,foot.r-foot.b);
      vec2 soil=worldSurface.xz;
      float nearSnow=1.-smoothstep(5.,18.,length(vViewPosition));
      vec2 offset=soil-animal.xy;
      float paw=dot(offset,animal.zw);
      float crossPaw=dot(offset,vec2(-animal.w,animal.z));
      diffuseColor.rgb*=1.-.68*exp(-paw*paw*6.2-crossPaw*crossPaw*32.);
      vec2 rabbit=soil-bunny.xy;
      diffuseColor.rgb*=1.-(.63-.51*bunny.z)*exp(-dot(rabbit,rabbit)*32.);
      // The blue cast stored in the terrain's vertex colours marks old
      // tracks. Tread and thaw polish this crust while the edges stay dry.
      float packedTrail=smoothstep(.024,.083,1.-vColor.r/max(.01,vColor.g))*smoothstep(.25,.65,vColor.g);
      vec2 ridge=vec2(soil.x*.86+soil.y*.5,soil.y*.86-soil.x*.5);
      vec2 flow=texture(map,ridge*vec2(.13,.41)).rg-.67;
      ridge+=vec2(.132,.273)*flow;
      vec3 fineSnow=texture(map,ridge*vec2(.82,1.63)).rgb;
      vec3 dust=texture(map,ridge*4.1).rgb;
      float crust=.62*fineSnow.r+.38*dust.g;
      float crustIce=smoothstep(.555,.736,.52*crust+.48*texel.r);
      float meltMask=thawRing(soil+flow*.094);
      float wet=meltMask*mantle.z;
      float glaze=meltMask*mantle.y;
      float compacted=clamp(foot.a*.93*(1.-lip)+packedTrail*(.35+.44*crustIce)+glaze,0.,1.);
      // Snow compressed by boots darkens between the broken, upturned
      // edges of the tread. A centimetre of relief is enough at this scale.
      float edge=foot.a*(foot.r-.35-.49*lane+.19*lip);
      vec3 stampColor=vec3(.5,.6,.74)+foot.r*.78;
      // Dark flecks in compressed ice and the loose powder deposited
      // alongside the blade occupy separate mask channels.
      vec3 iceTint=mix(vec3(.46,.56,.67),vec3(.233,.207,.19),1.-smoothstep(.42,.637,crust));
      stampColor=mix(stampColor,iceTint,lane);
      stampColor=mix(stampColor,vec3(1.21,1.27,1.34),lip);
      diffuseColor.rgb*=mix(vec3(1.),stampColor,foot.a);
      diffuseColor.rgb*=1.+nearSnow*(crust-.66)*.2*(1.-.5*packedTrail);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.899,.93,.969),compacted);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.62,.72),glaze)*(1.-.41*wet);
      float reliefHeight=nearSnow*(edge*(.027+.013*mantle.x)+(.0068*crust+.0016*dust.r)*(1.-.86*compacted))*(1.-.72*wet);
      // Beyond the reach of single grains, wind crust and soft pockets
      // still break up an open slope. Mipmaps fade them with distance.
      vec2 windward=vec2(soil.x*.83+soil.y*.56,soil.y*.83-soil.x*.56);
      vec2 weave=texture(map,windward*.021).rg-.6;
      vec2 crestA=windward*vec2(.055,.19)+weave*.21,crestB=windward*vec2(.017,.043)+weave*.13;
      float sastrugi=texture(map,crestA).r;
      float scour=texture(map,crestB).g;
      // The map has 256 levels stretched over metres. Neighbouring pixels
      // see its steps, so take the slope across a hand's width instead.
      const float span=.13;
      vec2 rise=vec2(
        .052*(texture(map,crestA+vec2(span*.055,0.)).r-sastrugi)+.03*(texture(map,crestB+vec2(span*.017,0.)).g-scour),
        .078*(texture(map,crestA+vec2(0.,span*.19)).r-sastrugi)+.042*(texture(map,crestB+vec2(0.,span*.043)).g-scour))/span;
      rise*=1.7;
      float open=smoothstep(2.,8.,length(vViewPosition))*(1.-.8*compacted);
      // Overlapping, half-filled footprints break up the trodden floor.
      vec2 tread=soil*vec2(.61,.53)+.09*flow;
      float hollow=texture(map,tread).g;
      float steps=hollow*.6+fineSnow.r*.4;
      // The plough and the cars leave the village street smooth.
      float trodden=packedTrail*(1.-foot.a)*(townPrint(soil)?.22:1.);
      vec2 pressed=.05*trodden*vec2(
        texture(map,tread+vec2(.03,0.)).g-hollow,
        texture(map,tread+vec2(0.,.03)).g-hollow)/.05;
      diffuseColor.rgb*=1.+trodden*(.2*(steps-.62));
      vec2 broadSlope=open*vec2(dot(rise,dFdx(windward)),dot(rise,dFdy(windward)))
        +vec2(dot(pressed,dFdx(soil)),dot(pressed,dFdy(soil)));
      diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.95,.966,.988),vec3(1.02,1.02,1.015),smoothstep(.42,.8,.5*sastrugi+.5*scour)),open);
      // Tiny facets fixed in world space glint only near their reflection angle.
      vec2 facet=soil*89.;
      vec2 iceCell=floor(facet);
      vec3 rnd=fract(iceCell.xyx*vec3(.1031,.11369,.13787));
      rnd+=dot(rnd,rnd.yzx+19.19);
      float seed=fract((rnd.x+rnd.y)*rnd.z);
      float px=max(.20,length(fwidth(facet)));
      vec2 sparkCenter=fract(facet)-.5;
      float spark=exp(-dot(sparkCenter,sparkCenter)/(.021+.14*px*px));
      vec3 eyeDir=normalize(cameraPosition-worldSurface);
      // Tilt a few crystalline faces towards the low moon. Broader haze
      // and the smooth, compressed film share the same material normal.
      vec3 facetNormal=normalize(vec3(fract(rnd.xz)-.5,1.).xzy);
      float matchAngle=max(.0,dot(facetNormal,normalize(eyeDir+sunAxis)));
      float glitter=pow(matchAngle,186.);
      float crystal=(1.-smoothstep(12.,34.,length(vViewPosition)))*(1.-compacted)*spark*glitter*smoothstep(.32,.83,seed)/(1.+px*px);
      `,
        )
        .replace(
          'float grain=roughness;',
          `
        surfaceNormal=raisedNormal(surfaceNormal,vec2(dFdx(reliefHeight),dFdy(reliefHeight))+broadSlope,.43);
        float grain=max(.095,roughness-.287*compacted-.115*crustIce*nearSnow-.32*wet-.16*glaze);`,
        )
        .replace(
          '/*response*/',
          `
        // Light-dependent sparkle disappears in the shadow of a tree.
        vec3 incident=min(vec3(.83),lightSum.directDiffuse);
        lightSum.directSpecular+=incident*crystal*7.5;
        float forward=pow(max(.0,dot(-eyeDir,sunAxis)),4.);
        lightSum.directDiffuse+=incident*vec3(.083,.155,.227)*forward*(1.-compacted);`,
        )
  }
  return { texture, town, animal, bunny, mat, mantle }
}
// Planting takes seconds on a slow machine. Pause between the sections, so
// the loading bar can be painted. The order of the seeded draws is unchanged.
export async function grove(
  scene: Scene,
  grounds: Grounds,
  m: Maps,
  p: Palette,
  data: Snowfield,
  surface: ReturnType<typeof snowAtlas>,
  pause: (share: number) => Promise<void> = async () => {},
) {
  const geo = terrain(data),
    pos = geo.attributes.position,
    field = sequence(data.seed)
  const { animal, bunny, mantle, mat } = surface
  // The yard was authored with this seeded stream. Changing the number
  // of terrain samples must not reshuffle the original tree placements.
  for (let n = 0; n < 321 * 251 * 3; n++) random()
  // Share the position, colour, normal and UV buffers, including boundary
  // samples. Only the triangle ranges and culling bounds are per tile.
  const indices = geo.index!.array
  const rows = pos.count / (columns + 1) - 1
  for (let j = 0; j < rows; j += 76)
    for (let i = 0; i < columns; i += 100) {
      const tile = new Geometry()
      tile.attributes = geo.attributes
      const w = Math.min(100, columns - i),
        h = Math.min(76, rows - j)
      const cells = new Uint32Array(w * h * 6)
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity
      for (let v = 0; v <= h; v++) {
        const begin = ((j + v) * columns + i) * 6
        if (v < h) cells.set(indices.subarray(begin, begin + w * 6), v * w * 6)
        for (let u = 0; u <= w; u++) {
          const k = (j + v) * (columns + 1) + i + u
          const x = pos.getX(k),
            y = pos.getY(k),
            z = pos.getZ(k)
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
          z0 = Math.min(z0, z)
          z1 = Math.max(z1, z)
        }
      }
      tile.setIndex(cells)
      tile.bounds = {
        center: new Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
        radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.5 + 0.12,
        box: {
          center: new Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
          half: new Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2),
        },
      }
      const terrain = new Mesh(tile, mat)
      // Its shader is the dearest of all. Let everything else cover it first.
      terrain.renderOrder = 1
      terrain.receiveShadow = true
      scene.add(terrain)
      // From afar larger triangles do. The rim keeps every point, so no gap
      // opens towards the next tile.
      const rim = (k: number) => {
        const u = (k % (columns + 1)) - i,
          v = Math.floor(k / (columns + 1)) - j
        return u === 0 || v === 0 || u === w || v === h
      }
      const span = Math.hypot(x1 - x0, z1 - z0)
      scene.add(standIn(terrain, coarse(tile, span / 26, rim), 45))
    }
  await pause(0.1)
  const edges = banks(scene, p, pos, columns + 1)

  const reflected = new Batch()
  const trunks = new Batch(),
    brush = new Batch(),
    stones = new Scree(14)
  // Bake broad contact shadows under trunks, stones and posts into the vertex colours.
  const contacts: { x: number; z: number; r: number; opacity: number }[] = []
  const shadeUnder = (x: number, z: number, r: number, opacity: number) => {
    if (Math.abs(x) < 152 && z < 156) contacts.push({ x, z, r, opacity })
  }
  for (const [x, z] of [
    [-1.12, 7.93],
    [-4.97, -1.67],
    [2.11, 5.6],
    [0.25, 5.25],
  ])
    shadeUnder(x, z, 0.68, 0.71)
  for (let i = -1; i <= 1; i += 0.245) shadeUnder(-4.35, 1.31 + i, 0.54, 0.465)
  shadeUnder(pitX, pitZ, 1.52, 0.76)
  for (const [x, z, h] of willows) shadeUnder(x, z, 0.33 + 0.43 * h, 0.54)
  for (const [x, z] of berryBeds) {
    shadeUnder(x, z, 0.74, 0.66)
    for (let j = 0; j < 6; j++) {
      shadeUnder(x + Math.sin(j * 2.4) * 0.294, z + Math.cos(j * 2.4) * 0.294, 0.21, 0.39)
    }
  }
  const timber = new Timber(grounds)
  const logs = lumber(scene, p, timber, m.branch)
  const spray = bursts(scene)
  const branches = boughs(m, p, trunks)
  const spruce = new UnlitMaterial({
    map: m.tree,
    alphaTest: 0.48,
    side: DoubleSide,
    color: 0x6b87b3,
  })
  const shade = spruce.clone()
  shade.color.setHex(0x435878)
  const wind = { value: 0 },
    clock = { value: 0 }
  // Snow catches the light on the outside of each distant crown. Keep the
  // bases dark so several rows of trees read as separate forest margins.
  for (const tree of [shade, spruce]) {
    tree.alphaToCoverage = true
    tree.customize = (shader) => {
      shader.uniforms.treeWind = wind
      shader.uniforms.treeClock = clock
      shader.vertexShader =
        'uniform float treeWind,treeClock;\n' +
        woodlandWind +
        shader.vertexShader
          .replace(
            '/*deform*/',
            `
          vec3 air=breeze(treeClock,position,uv.y*.52);
          transformed.xz+=air.xz*treeWind*uv.y*uv.y*.056;
        `,
          )
          .replace(
            'st=uv;',
            `st=uv;
          vColor*=(.47+1.12*uv.y)*(.82+.42*uv.x);
        `,
          )
      daylit(shader)
    }
  }
  function pine(x: number, y: number, z: number, height: number) {
    const size = height * (0.35 + random() * 0.19)
    const angle = random() * Math.PI
    const tint = random() < 0.38 ? shade : spruce
    if (lakeView(x, z) || runout(x, z, 2.2)) return
    if (Math.hypot(x, z) < 17) {
      if (!branches.plant(x, y, z, height, size * (height < 3 ? 0.746 : 0.55))) return
      const reflectedWidth = Math.min(1.7 * clearance(x, z), size * 0.964)
      for (const turn of [0, Math.PI / 2])
        reflected.add(
          new PlaneGeometry(reflectedWidth, height),
          tint,
          x,
          y + height * 0.48,
          z,
          0,
          angle + turn,
        )
    } else {
      // The wider forest replaces flat tree cards outside the yard.
      return
    }
    shadeUnder(x, z, 0.66 + size * 0.68, 0.72)
    if (Math.hypot(x, z) < 21) grounds.add(x, z, size * 0.27, size * 0.27)
  }
  for (let i = 0; i < 820; i++) {
    const x = (random() - 0.5) * 77,
      z = shore(x) + 0.62 + random() * 38
    const r = Math.hypot(x, z)
    if (r < 11.4 || (x < -4 && z < 5 && x > -18) || (x > -9 && x < 7 && z > 4 && z < 16) || r > 38) continue
    pine(x, snow(x, z), z, 3 + random() ** 1.4 * 10)
  }
  await pause(0.2)
  const frost = new UnlitMaterial({ color: '#91add5', map: m.snow })
  frost.customize = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      'st=uv;',
      `st=uv;
      vec3 n=normalize(normal);
      float rim=max(0.,dot(n,vec3(-.51,.79,.32)));
      float bank=.12+.55*rim+.24*max(0.,n.y);
      float waterline=smoothstep(-.12,.37,position.y);
      vColor*=bank*mix(vec3(.18,.26,.34),vec3(.96,.98,1.),waterline);
    `,
    )
    daylit(shader)
  }
  const rand = sequence(4172)
  const beach = northCoast
  for (let j = -56; j <= 56; j++) {
    const x = j * 2.89
    for (let k = 0; k < 6; k++) {
      const xx = x + rand() * 2.89,
        zz = beach(xx) + rand() * 2.64
      mineral(trunks, frost, xx, 0.021, zz, 0.34 + rand() * 0.921, 0.134 + rand() * 0.341, 0.82, true, 1)
    }
  }
  // The far forest once drew from this stream. Keep the later, hand-placed
  // trees around the yard exactly where they are.
  for (let i = 0; i < 560 * 6; i++) random()
  const flurries: number[][] = []
  for (const [x, z, h] of [
    [13.9, -4.3, 11],
    [14.2, 0.6, 8.8],
    [13.6, 3.7, 4.4],
    [12, 6, 9.4],
    [12.4, -7.4, 8.6],
    [2.22, -6.02, 7.6],
    [1.96, -7.2, 4.6],
    [-5.0, -5.3, 5.1],
    [-4.4, -7.2, 3.6],
    [-17.9, -1.2, 5.8],
    [-10.7, 5.7, 7],
    [-10.1, 8.4, 5],
    [-6.8, 8.4, 2.4],
    [6.85, 8.4, 2.73],
    [9.4, 9.6, 8.1],
    [1.55, 9.32, 2.23],
    [-1.17, 11.47, 1.58],
  ]) {
    pine(x, snow(x, z), z, h)
    flurries.push([x + Math.min(0.86, h * 0.092), z, snow(x, z) + h * 0.4])
  }
  await pause(0.3)
  reflected.finish(scene, false).traverse((node) => node.layers.set(2))
  const crowns = branches.finish(scene)
  trunks.finish(scene)
  await pause(0.4)
  const stems = p.end.clone()
  stems.outdoor = true
  stems.lightingModel = fibreLight
  const sedges = { value: new Vector2() }
  stems.customize = sway('bank', sedges, p.end.map!)
  const tufts = sequence(224)
  for (let i = 0; i < 440; i++) {
    let x = (random() - 0.5) * 43
    const z = shore(x) + random() ** 3 * 25
    x = aside(x, z, 1.5)
    if (
      (Math.abs(x - dockX) < 1.46 && z < 0.6) ||
      onPier(x, z) ||
      inHome(x, z, 'cabin', 1.5) ||
      inHome(x, z, 'sauna', 1.4) ||
      track(x, z) < 1.5 ||
      Math.hypot(x + 2.7, z - 1.4) < 2.6
    )
      continue
    // Keep the broad cross-yard approach between the pier path and the
    // chopping block clear of large boulders, even if the forest changes.
    const approach = x > -9.9 && x < 6 && z > -2.6 && z < 7.9
    const r = Math.min(approach ? 0.187 : 0.8, 0.11 + random() ** 3 * 0.69),
      y = snow(x, z)
    // The reindeer browse in a loop. Nothing may lie under their hooves.
    const loop = Math.hypot((x - pasture.x) / 1.61, (z - pasture.z) / 1.32)
    const clear = Math.abs(loop - 1) > 0.42 + r * 0.7
    random()
    if (clear) {
      // A pebble under the snow throws hardly any shade.
      shadeUnder(x, z, 0.21 + r * 1.5, 0.05 + 0.81 * Math.min(1, r / 0.42) ** 2)
      // Smaller stones vanish under half a metre of snow.
      if (r > 0.29) boulder(stones.at(x, z), p, x, y - r * (r < 0.35 ? 0.42 : 0.26), z, r)
      if (r > 0.29) edges.rock(x, z, r)
      if (r > 0.45) grounds.add(x, z, r * 1.26, r * 1.04)
    }
    const tuftX = x + r * 0.92
    const tuftZ = z + (tufts() - 0.5) * r * 1.14
    const base = snow(tuftX, tuftZ)
    const length = 0.23 + tufts() * 0.27
    shadeUnder(tuftX, tuftZ, 0.37, 0.56)
    for (let j = 0; j < 9; j++) {
      const dx = (random() - 0.5) * 0.56,
        dz = (random() - 0.5) * 0.38
      const h = length * (0.21 + random() * 0.84)
      if (j > 4 && (Math.hypot(x, z) > 10 || tufts() < 0.51)) continue
      const joint: [number, number, number] = [tuftX + dx * 0.55, base + h * 0.62, tuftZ + dz * 0.67]
      const tip: [number, number, number] = [tuftX + dx * 0.91, base + h, tuftZ + dz * 1.18]
      brush.stick(stems, [tuftX + dx * 0.22, base - 0.079, tuftZ + dz * 0.23], joint, 0.0057, 0.0039, 3)
      brush.stick(stems, joint, tip, 0.004, 0.0011, 3)
      if (j % 3 === 0 && h > 0.21)
        brush.stick(stems, tip, [tip[0] + dx * 0.14, tip[1] + 0.038, tip[2] + dz * 0.19], 0.009, 0.002, 4)
    }
  }
  await pause(0.5)
  const trees = woods(scene, p)
  for (let i = 0; i < 70; i++) {
    let x = (random() - 0.5) * 39
    const z = shore(x) + random() * 27
    x = lakeView(x, z) && Math.abs(z) >= 5.3 ? x + 3.9 : aside(x, z, 2.5, 3)
    if (
      (x < 7 && z < 14) ||
      track(x, z) < 1.6 ||
      inHome(x, z, 'cabin', 2.5) ||
      inHome(x, z, 'sauna', 2) ||
      Math.hypot(x, z) < 8 ||
      Math.abs(x - dockX) < 1.5
    )
      continue
    // Nothing may stand between the sofa and the lake.
    const hidden = [-1.3, 0, 1.3].some((d) => lakeView(x + d, z))
    const y = snow(x, z),
      h = 3.4 + random() * 7
    // The old model took this many draws from the shared stream.
    for (let k = 0; k < 95 * 3 + 22 * 17; k++) random()
    if (hidden || (runout(x, z) && !kept(x, z))) continue
    shadeUnder(x, z, 0.6, 0.6)
    const box = grounds.scatter(x, z, 0.25)
    if (h > 5.2 || Math.hypot(x, z) > 13) {
      const plant = trees.birch(x, y - 0.05, z, h * 0.94, x * 1.7 + z)
      timber.add({ x, z, y: y - 0.05, h: h * 0.94, r: 0.018 * h, wood: 'birch', box, pose: (m) => plant.pose?.(m) })
    }
  }
  await pause(0.6)
  within(brush.finish(scene, false), 60)
  stones.finish(scene)
  edges.finish()
  const pines = pineSheet()
  await pause(0.7)
  const distance = horizon(scene, m, p, pines)
  await pause(0.8)
  const forest = backcountry(scene, m, p, grounds, shadeUnder, trees, timber)
  await pause(0.9)
  trees.finish()
  const isle = new PlaneGeometry(30, 24, 148, 116)
  const islandPoints = isle.attributes.position
  const tint = []
  for (let i = 0; i < islandPoints.count; i++) {
    const x = island.x + islandPoints.getX(i),
      z = island.z - islandPoints.getY(i)
    const d = isleRadius(x, z)
    const y = isleSnow(x, z)
    const rough = 1 + 0.065 * field() - 0.35 * clamp((d - 0.76) * 4, 0, 1)
    tint.push(rough * 0.96, rough, rough)
    islandPoints.setXYZ(i, x, y, z)
    isle.attributes.uv.setXY(i, x * 0.42, z * 0.42)
  }
  isle.setAttribute('color', new Float32BufferAttribute(tint, 3))
  isle.computeVertexNormals()
  const islandSurface = new Mesh(isle, mat)
  islandSurface.receiveShadow = true
  islandSurface.renderOrder = 1
  scene.add(islandSurface)
  await pause(0.95)
  // Bin the static occluders to keep construction linear in the mesh size.
  const bins = new Map<number, typeof contacts>()
  for (const o of contacts) {
    for (let i = Math.floor((o.x - o.r) / 4); i <= Math.floor((o.x + o.r) / 4); i++)
      for (let j = Math.floor((o.z - o.r) / 4); j <= Math.floor((o.z + o.r) / 4); j++) {
        const key = i + j * 128
        if (!bins.has(key)) bins.set(key, [])
        bins.get(key)!.push(o)
      }
  }
  for (const mesh of [geo, isle]) {
    const color = mesh.attributes.color,
      pos = mesh.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      const set = bins.get(Math.floor(x / 4) + Math.floor(z / 4) * 128)
      if (!set) continue
      let shade = 1
      for (const o of set) {
        const d = ((o.x - x) ** 2 + (o.z - z) ** 2) / (o.r * o.r)
        shade *= 1 - o.opacity * Math.max(0, 1 - d) ** 2
      }
      const k = Math.max(0.114, shade)
      color.setXYZ(i, color.getX(i) * k, color.getY(i) * Math.pow(k, 0.91), color.getZ(i) * Math.pow(k, 0.78))
    }
  }
  // Project indentations directly onto the terrain. The mask follows the actual snow surface on slopes.
  const density = 20
  const sheets = [
    { map: surface.texture, w: atlasSize, h: atlasSize, x: snowPixel, z: snowPixel, dx: snowDensity, dz: snowDensity, from: -Infinity, to: townSheet.seam + 2 },
    {
      map: surface.town,
      w: townSheet.width,
      h: townSheet.height,
      x: (x: number) => (x - townSheet.x) * townSheet.density,
      z: (z: number) => (z - townSheet.z) * townSheet.density,
      dx: () => townSheet.density,
      dz: () => townSheet.density,
      from: townSheet.seam - 2,
      to: Infinity,
    },
  ]
  const wipe = () => sheets.forEach(({ map }) => map.data!.fill(0))
  // First upload and full resets include all the cleared texels.
  const fresh = () => {
    for (const { map } of sheets) {
      map.clearUpdateRanges()
      map.needsUpdate = true
    }
  }
  const brushCanvas = document.createElement('canvas')
  brushCanvas.width = brushCanvas.height = Math.ceil(1.28 * snowDensity(0)) * 2 + 6
  const ctx = brushCanvas.getContext('2d', { willReadFrequently: true })!
  const powder = spindrift(scene, flurries)
  const cover = new SnowCover()
  const marks = new SnowMarks(refresh)
  const extent = (point: SnowPrint) =>
    point.radius ? point.radius + 0.55 : point.gear === 'runner' ? 0.72 : point.gear ? 0.423 : 0.23
  function refresh(mark: SnowPrint) {
    for (const sheet of sheets) if (mark.x > sheet.from && mark.x < sheet.to) stampOn(sheet, mark)
  }
  function stampOn(sheet: (typeof sheets)[number], mark: SnowPrint) {
    const reach = extent(mark)
    const w = Math.ceil(reach * sheet.dx(mark.x)) + 2,
      h = Math.ceil(reach * sheet.dz(mark.z)) + 2
    const x0 = Math.floor(sheet.x(mark.x)) - w,
      z0 = Math.floor(sheet.z(mark.z)) - h
    if (x0 < 0 || z0 < 0 || x0 + 2 * w > sheet.w || z0 + 2 * h > sheet.h) return
    const prints = sheet.map,
      pixels = prints.data!
    ctx.clearRect(0, 0, 2 * w, 2 * h)
    for (const pt of marks.strokes) {
      // Redraw nearby prints when an old print in a crossed trail expires.
      const margin = (reach + extent(pt)) * 1.27 + 0.24
      if (Math.abs(pt.x - mark.x) > margin || Math.abs(pt.z - mark.z) > margin) continue
      const opacity = visibleFraction(pt, marks.depth)
      if (!opacity) continue
      ctx.save()
      ctx.globalAlpha = opacity
      ctx.translate(sheet.x(pt.x) - x0, sheet.z(pt.z) - z0)
      ctx.scale(sheet.dx(pt.x) / density, sheet.dz(pt.z) / density)
      // Drifting powder advances from the windward rim in world space,
      // independent of the direction in which the player was facing.
      // Keep ski segments joined and the shovelled berm in place.
      if (!pt.radius && pt.gear !== 'ski' && pt.gear !== 'steel' && pt.gear !== 'runner' && pt.gear !== 'tread') {
        const refill = 1 - opacity
        ctx.translate(density * refill * (pt.animal ? 0.014 : 0.032), 0)
        ctx.scale(1 - 0.39 * refill, 1 - 0.18 * refill)
      }
      ctx.rotate(-pt.yaw)
      if (pt.gear) {
        ctx.scale(density, density)
        if (pt.gear === 'runner') {
          // Both steering skis leave a narrow cut from the metal wear
          // bar down the middle of the compacted runner bed.
          for (const side of [-1, 1]) {
            const x = side * 0.49
            ctx.fillStyle = '#e9f2ffd4'
            ctx.fillRect(x + side * 0.101 - 0.024, -0.286, 0.048, 0.572)
            ctx.fillStyle = '#728badd9'
            ctx.fillRect(x - 0.0845, -0.286, 0.169, 0.572)
            ctx.fillStyle = '#223249db'
            ctx.fillRect(x - 0.019, -0.286, 0.038, 0.572)
          }
        } else if (pt.gear === 'tread') {
          ctx.fillStyle = '#d6e4f2b9'
          ctx.fillRect(-0.245, -0.224, 0.49, 0.448)
          ctx.fillStyle = '#69839be6'
          ctx.fillRect(-0.203, -0.224, 0.406, 0.448)
          ctx.beginPath()
          for (let j = -2; j <= 2; j++) {
            const z = j * 0.079
            ctx.moveTo(-0.199, z + 0.02)
            ctx.lineTo(-0.058, z - 0.014)
            ctx.lineTo(0.058, z - 0.014)
            ctx.lineTo(0.199, z + 0.02)
          }
          ctx.strokeStyle = '#162238e9'
          ctx.lineWidth = 0.034
          ctx.stroke()
        } else if (pt.gear === 'sleigh') {
          for (const side of [-1, 1]) {
            const x = side * 0.33
            ctx.fillStyle = '#eeeef9a0'
            ctx.fillRect(x + side * 0.05 - 0.02, -0.285, 0.04, 0.57)
            ctx.fillStyle = '#4a6078d8'
            ctx.fillRect(x - 0.034, -0.285, 0.068, 0.57)
          }
        } else if (pt.gear === 'steel') {
          // A kick sled only draws two thin lines on packed snow.
          for (const side of [-1, 1]) {
            const x = side * 0.2
            ctx.fillStyle = '#eeeef980'
            ctx.fillRect(x + side * 0.034 - 0.012, -0.285, 0.024, 0.57)
            ctx.fillStyle = '#40566fd0'
            ctx.fillRect(x - 0.02, -0.285, 0.04, 0.57)
          }
        } else if (pt.gear === 'ski') {
          // Two shallow runners with packed bottoms and displaced powder
          // outboard. Pad both ends so consecutive segments overlap.
          for (const side of [-1, 1]) {
            const x = side * 0.158
            ctx.fillStyle = '#eeeef9d1'
            ctx.fillRect(x + side * 0.069 - 0.018, -0.285, 0.036, 0.57)
            ctx.fillStyle = '#31465fcf'
            ctx.fillRect(x - 0.053, -0.285, 0.106, 0.57)
            ctx.fillStyle = '#90a2bee9'
            ctx.fillRect(x - 0.019, -0.285, 0.038, 0.57)
          }
        } else if (pt.gear === 'shoe') {
          // A broad frame, transverse straps and a narrow trailing heel.
          ctx.beginPath()
          ctx.moveTo(0, -0.313)
          ctx.bezierCurveTo(-0.161, -0.314, -0.161, 0.03, -0.069, 0.223)
          ctx.lineTo(-0.054, 0.29)
          ctx.lineTo(0.054, 0.29)
          ctx.lineTo(0.069, 0.223)
          ctx.bezierCurveTo(0.161, 0.03, 0.161, -0.314, 0, -0.313)
          ctx.closePath()
          ctx.fillStyle = '#637f99d0'
          ctx.fill()
          ctx.lineWidth = 0.039
          ctx.strokeStyle = '#e1f0ffab'
          ctx.stroke()
          ctx.lineWidth = 0.02
          ctx.strokeStyle = '#233248e8'
          ctx.stroke()
          ctx.fillStyle = '#1b2535d9'
          for (let j = 0; j < 4; j++) ctx.fillRect(-0.086, -0.201 + 0.061 * j, 0.172, 0.024)
          ctx.fillRect(-0.044, 0.058, 0.088, 0.099)
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, 0.041, 0, Math.PI * 2)
          ctx.fillStyle = '#101825df'
          ctx.fill()
          ctx.strokeStyle = '#ebf6ff9b'
          ctx.lineWidth = 0.017
          ctx.stroke()
        }
        ctx.restore()
        continue
      }
      if (pt.animal) {
        // Stamp the actual foot contacts. A hare leaves two long parallel
        // hind prints ahead of its small, staggered forefoot pair.
        ctx.scale(density, density)
        const imprint = (x: number, z: number, w: number, d: number, roll = 0) => {
          ctx.beginPath()
          ctx.ellipse(x, z, w, d, roll, 0, 2 * Math.PI)
          ctx.lineWidth = 0.025
          ctx.strokeStyle = '#abc5e78f'
          ctx.stroke()
          ctx.fillStyle = '#0c1621e7'
          ctx.fill()
        }
        if (pt.animal === 'hare') {
          for (const side of [-1, 1]) {
            imprint(side * 0.067, -0.071, 0.038, 0.089, side * 0.148)
            imprint(side * 0.026, 0.104 + side * 0.053, 0.031, 0.043)
          }
        } else if (pt.animal === 'fox') {
          imprint(0, 0.019, 0.046, 0.037)
          for (const side of [-1, 1]) {
            imprint(side * 0.042, -0.016, 0.016, 0.021, side * 0.39)
            imprint(side * 0.016, -0.046, 0.014, 0.021, side * 0.07)
          }
        } else {
          if (pt.animal === 'calf') ctx.scale(0.76, 0.76)
          for (const side of [-1, 1]) imprint(side * 0.042, 0, 0.032, 0.074, side * -0.181)
        }
        ctx.restore()
        continue
      }
      if (pt.radius) {
        const width = pt.radius * density
        const start = -0.57 * density
        const finish = 0.56 * density
        ctx.fillStyle = '#20ff1c'
        ctx.beginPath()
        ctx.roundRect(-width, start, 2 * width, finish - start, 2.3)
        ctx.fill()
        // The lip holds most at the far edge. Deterministic clumps never
        // dance when an overlapping footprint is updated or a save reopens.
        ctx.fillStyle = '#ff351ad9'
        for (let i = 0; i <= 40; i++) {
          const f = i / 40
          // Long swells with a little grit instead of even teeth.
          const k = 0.62 * Math.sin(8.3 * f + pt.x * 3 + pt.z * 6) + 0.38 * Math.sin(21 * f + pt.z * 5)
          for (const side of [-1, 1]) {
            ctx.beginPath()
            ctx.ellipse(
              side * (width + 0.61 + k * 0.46),
              start + (finish - start) * f,
              1.29 + 0.67 * k,
              1.5,
              0,
              0,
              2 * Math.PI,
            )
            ctx.fill()
          }
          ctx.beginPath()
          ctx.ellipse(width * (f * 2 - 1), start - 0.7 + k * 0.54, 1.6, 1.73 + 0.86 * k, 0, 0, 2 * Math.PI)
          ctx.fill()
        }
        ctx.restore()
        continue
      }
      const scale = (density * 42) / 2048
      ctx.scale(scale, scale)
      // Broken ridges squeezed out beside the toe. Use a stable seed so
      // refreshing an overlapping track never reshuffles the clumps.
      ctx.fillStyle = '#f7fbffab'
      for (let j = 0; j < 7; j++) {
        const q = Math.sin(pt.x * 103.4 + pt.z * 71.6 + j * 32.7)
        const side = j % 2 ? -1 : 1
        ctx.beginPath()
        ctx.ellipse(
          side * (4.42 + 0.74 * q),
          -5.2 + j * 1.74 + 0.63 * q,
          0.81 + 0.22 * q,
          1.41 - 0.34 * q,
          0.27 * side * q,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
      const grad = ctx.createLinearGradient(-4, 0, 4, 0)
      grad.addColorStop(0, '#edf5ffeb')
      grad.addColorStop(0.26, '#050714dc')
      grad.addColorStop(0.74, '#344271bd')
      grad.addColorStop(1, '#eff8ffaa')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.roundRect(-3.65, -7.55, 7.3, 9.65, 3)
      ctx.roundRect(-3.09, 2.76, 6.18, 5.31, 1.36)
      ctx.strokeStyle = '#eef6ffe4'
      ctx.lineWidth = 1.72
      ctx.stroke()
      ctx.fill()
      ctx.fillStyle = '#0c2037a0'
      for (let i = 0; i < 4; i++) {
        const d = i * 2.05 - 5.9
        ctx.beginPath()
        ctx.moveTo(-2.52, d)
        ctx.lineTo(0, d + 0.86)
        ctx.lineTo(2.52, d)
        ctx.lineTo(0, d + 1.92)
        ctx.fill()
      }
      ctx.restore()
    }
    const data = ctx.getImageData(0, 0, 2 * w, 2 * h).data
    for (let row = 0; row < 2 * h; row++) {
      const offset = ((z0 + row) * sheet.w + x0) * 4
      pixels.set(data.subarray(row * w * 8, (row + 1) * w * 8), offset)
      prints.addUpdateRange(offset, w * 8)
    }
    prints.needsUpdate = true
  }
  const { stamp, trailStep, ride, resetTrail } = snowTrail(
    marks,
    (x, z) => deckHeight(x, z) === undefined && snow(x, z) > 0.045,
  )
  function drawClear(x: number, z: number, yaw: number, radius = 0.5) {
    if (deckHeight(x, z) !== undefined || snow(x, z) < 0.05) return false
    return marks.add(x, z, yaw, radius)
  }
  const markAnimal: MarkAnimal = (x, z, yaw, kind) => {
    if (deckHeight(x, z) === undefined && snow(x, z) > 0.045) marks.add(x, z, yaw, 0, kind)
  }
  function restoreTracks(data: unknown, depth = 0, mantle?: unknown) {
    if (!marks.restore(data, depth)) return false
    resetTrail()
    retireLegacySteps(marks, lakesidePath)
    cover.restore(mantle, depth)
    wipe()
    for (const mark of marks.strokes) refresh(mark)
    fresh()
    return true
  }
  function resetTracks(depth = 0) {
    cover.reset(depth)
    marks.clear(depth)
    resetTrail()
    wipe()
    // An incoming pair of tracks crosses the footpath, then turns uphill
    // into the sheltered willows behind the cabin.
    for (let j = 0; j < 17; j++) {
      const t = j / 16,
        x = 0.56 + 3.86 * t + 0.38 * Math.sin(t * 4.87)
      const z = 6.33 + 4.09 * t * t
      const yaw = Math.atan2(-3.86 - 1.85 * Math.cos(t * 4.87), -8.18 * t)
      const side = (j % 2 ? 1 : -1) * 0.121
      markAnimal(x + Math.cos(yaw) * side, z - Math.sin(yaw) * side, yaw, 'deer')
      markAnimal(
        x + Math.cos(yaw) * (side * 0.76 + 0.53),
        z - Math.sin(yaw) * (side * 0.76 + 0.53),
        yaw,
        'calf',
      )
    }
    fresh()
  }
  resetTracks()
  function animate(t: number, weather: Weather, x: number, z: number, fuel = 0, dt = 0, sled?: Sled) {
    forest(x, z, t, weather.wind)
    distance(t, weather.wind)
    trees.animate(t, weather.wind)
    wind.value = weather.wind
    clock.value = t
    sedges.value.set(t, weather.wind)
    cover.advance(weather, fuel, dt)
    branches.animate(t, weather.wind, cover.load)
    powder(weather, cover, t, sled)
    const depth = weather.depth
    mantle.value.set(Math.min(1, depth * 1.96), cover.basin, cover.water, cover.drift)
    // Amortize fading tracks. Changing weather never forces a full texture upload.
    marks.snowfall(depth)
    ride(sled)
    spray.update(t)
    return logs.update(t)
  }
  return {
    // The detailed trees of the yard.
    crowns,
    timber,
    burst: spray.emit,
    regrow: logs.reset,
    stamp,
    trailStep,
    markAnimal,
    surface: { texture: surface.texture },
    resetTracks,
    snowCover: cover,
    exportTracks: () => marks.export(),
    restoreTracks,
    drawClear,
    animate,
    animal: animal.value,
    bunny: bunny.value,
  }
}
