import {
  FullScreenQuad,
  type Uniform,
  Matrix4,
  PerspectiveCamera,
  RenderTarget,
  Renderer,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from '../engine/index.ts'

import type { Optics } from '../camera.ts'
import { irradiance, indirect, reconstructIndirect } from './indirect.ts'
import { air, reconstructAir } from './air.ts'
import { diffraction, meter, opticsShader } from './optics.ts'
import { environment, type Place } from './environment.ts'
import {
  accumulate,
  grid,
  grow,
  longest,
  motionBlur,
  neighbours,
  path,
  shrink,
  space,
  tileSize,
} from './temporal.ts'

const levels = 6

// 1. Linear HDR scene with depth, roughness and object motion
// 2. Compose light that needs the whole picture: ambient visibility, bounce,
//    reflections and air
// 3. Accumulate over time
// 4. The camera: shutter, focus, bloom, exposure, film
export function film(renderer: Renderer, camera: PerspectiveCamera) {
  const sceneTarget = new RenderTarget(1, 1, {
    samples: 2,
    depthTexture: new Texture(),
  })
  const plain = () => new RenderTarget(1, 1, { depthBuffer: false })
  const motionTarget = plain()
  motionTarget.share = sceneTarget
  const composed = plain()
  const histories = [plain(), plain()]
  const down = Array.from({ length: levels }, plain)
  const up = Array.from({ length: levels - 1 }, plain)
  const tiles = plain(),
    paths = plain()
  const cameraPose = { value: camera.matrixWorld }
  const weather = { value: new Vector4() }
  const size = { value: new Vector2() }
  function shader(fragmentShader: string, uniforms: Record<string, Uniform>, input = 'v') {
    const vertexShader = `out vec2 ${input}; void main(){ ${input}=uv; gl_Position=vec4(position.xy,0.,1.); }`
    return new FullScreenQuad(
      new ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }),
    )
  }
  const projection = { value: new Matrix4() }
  const fog = plain()
  const airMap = { value: fog.texture }
  const shafts = { value: true }
  const depthMap = { value: sceneTarget.depthTexture }
  const optics = { value: new Vector4() }
  const mount = { value: 0 }
  // A new noise pattern in each frame, averaged by the accumulation.
  const turn = { value: 0 }
  const volumes = shader(air, { cameraPose, weather, depthMap, unproject: projection, turn })
  const radiance = plain()
  radiance.mipmapped = true
  const seen = plain()
  seen.mipmapped = true
  const returned = plain()
  const bounce = { value: true },
    reflections = { value: true }
  const indirectMap = { value: returned.texture },
    hasIndirect = { value: true }
  const reduceSource = { value: sceneTarget.texture }
  const downsample = shader(irradiance, { source: reduceSource })
  const reflect = shader(indirect, {
    source: { value: sceneTarget.texture },
    radiance: { value: radiance.texture },
    cameraPose,
    size,
    depthMap,
    unproject: projection,
    bounce,
    reflections,
    turn,
  })
  const compose = shader(
    space +
      reconstructIndirect +
      reconstructAir +
      `
    in vec2 v;
    uniform sampler2D source;
    uniform vec2 size;
    uniform mat4 cameraPose;
    uniform vec4 weather,haze;
    uniform vec3 sunAxis,sunTint;
    uniform float turn;
    // Integrate local light along the part of the view ray before its first
    // opaque hit. Smoothly truncate the halo when the lamp is behind a wall.
    float scatter(vec3 pos,vec3 ray,float distanceToSurface,float radius){
      vec3 delta=pos-cameraPose[3].xyz;
      float centre=dot(delta,ray);
      float t=clamp(centre,0.,distanceToSurface);
      vec3 miss=(delta-t*ray)/radius;
      float d=dot(miss,miss);
      float path=smoothstep(-.8,.26,(distanceToSurface-centre)/radius);
      return path*(1.-smoothstep(1.,5.,d))*min(t,1.)/(1.+5.7*d);
    }
    // Integrate a short shaft of illuminated mist before the first opaque
    // hit. Distance to the lamp axis gives the radius at closest approach;
    // looking straight down the beam falls back to the midpoint of the ray.
    float shaft(vec3 delta,vec2 tilt,vec3 ray,float stop){
      vec3 axis=normalize(vec3(tilt.x,-1.,tilt.y));
      float along=dot(ray,axis);
      vec3 lateral=ray-axis*along;
      float t=clamp((dot(delta,lateral)+.016*min(stop,2.))/(dot(lateral,lateral)+.032),0.,stop);
      vec3 offset=ray*t-delta;
      float height=dot(offset,axis);
      float width=.128+.46*max(0.,height);
      vec3 miss=(offset-height*axis)/width;
      float beam=exp(-1.41*dot(miss,miss));
      float extent=smoothstep(-.083,.147,height)*(1.-smoothstep(.72,2.33,height));
      return beam*extent*smoothstep(0.,.52,t)/(1.+1.67*height*height);
    }
    // One where the ray crosses a room before it stops. The mist on the lake
    // lies behind its panes, which are darkened for the lamp light inside.
    float crosses(vec3 pos,vec3 ray,float stop,vec3 middle,vec3 extent){
      vec3 k=1./(abs(ray)+1.e-5)*(step(0.,ray)*2.-1.);
      vec3 a=(middle-pos)*k,b=extent*abs(k);
      vec3 near=a-b,far=a+b;
      float enter=max(near.x,max(near.y,near.z)),leave=min(far.x,min(far.y,far.z));
      return step(enter,leave)*step(0.,leave)*step(enter,stop);
    }
    vec3 atmosphere(vec3 p,vec3 c){
      vec3 pos=cameraPose[3].xyz;
      float stop=length(p);
      vec3 ray=mat3(cameraPose)*p/stop;
      float depth=weather.x;
      float drift=weather.y;
      vec3 honey=vec3(1.,.434,.124);
      vec2 cabin=abs(pos.xz-vec2(5.4,0.))-vec2(4.6,2.8);
      vec2 sauna=abs(pos.xz-vec2(-12.8,-2.4))-vec2(2.2,1.8);
      float outside=smoothstep(-.33,.32,min(max(cabin.x,cabin.y),max(sauna.x,sauna.y)));
      if(outside<1. && shafts){
        float lampBeams;
        if(pos.x> -6.){
          lampBeams=.077*shaft(vec3(3.78,2.798,.24)-pos,vec2(0.),ray,stop)
            +.064*shaft(vec3(8.45,2.798,1.42)-pos,vec2(0.),ray,stop)
            +.041*shaft(vec3(2.799,3.25,-.683)-pos,vec2(-.25,-.22),ray,stop)
            +.041*shaft(vec3(5.825,3.25,.017)-pos,vec2(0.),ray,stop);
        }else{
          lampBeams=.064*shaft(vec3(-11.602,2.706,-2.045)-pos,vec2(.014,-.1),ray,stop)
            +.064*shaft(vec3(-13.48,2.706,-2.746)-pos,vec2(-.25,-.57),ray,stop);
        }
        c+=vec3(.71,.441,.236)*lampBeams*(1.-outside);
      }
      if(outside>0.){
        vec3 fog=honey*(scatter(vec3(-12.77,2.52,0.56),ray,stop,1.16)*.061+
          scatter(vec3(4.,2.92,3.94),ray,stop,1.31)*.072+
          scatter(vec3(-4.97,1.18,-1.67),ray,stop,.76)*.073+
          scatter(vec3(2.11,.985,5.6),ray,stop,.73)*.059+
          scatter(vec3(-1.12,1.18,7.93),ray,stop,.76)*.059);
        if(pos.z< -3.||ray.z<-.4){
          // Black water behind the pier lamps must stay black.
          fog+=vec3(1.,.62,.3)*.012*(scatter(vec3(-7.2,1.12,-14.),ray,stop,.3)+
            scatter(vec3(-9.2,1.12,-14.),ray,stop,.3));
        }
        fog+=vec3(1.,.275,.06)*weather.z*scatter(vec3(-2.7,.932,1.2),ray,stop,.88)*.103;
        c+=fog*(.72+1.36*depth)*outside;
      }
      // Cold mist lies over the open water. Its height falls off toward the
      // camera so the pier, boat, fishing tackle and sky remain crisp.
      if(stop>6.){
        vec3 at=pos+ray*min(24.,stop*.65);
        float fogHeight=.35+.19*sin(.68*at.x+.26*at.z+drift*.21);
        float layer=exp(-abs(at.y-fogHeight)*.88);
        float cloudPatch=.69+.2*sin(at.x*.91-drift*.193)+.11*cos(at.x*1.65+at.z*.86+drift*.31);
        float mist=layer*cloudPatch*(.43+.27*depth)*smoothstep(6.,39.,stop)*smoothstep(7.,16.,-at.z);
        mist*=1.-.94*max(crosses(pos,ray,stop,vec3(-12.8,1.6,-2.4),vec3(2.1,1.2,1.7)),
          crosses(pos,ray,stop,vec3(5.4,1.7,0.),vec3(4.5,1.4,2.7)));
        c=mix(c,vec3(.126,.231,.316),mist);
      }
      return c;
    }
    // Cold air thins out with height. Integrate it exactly along the ray, so
    // a valley, the far shore and a tree top each get their own share. Ice in
    // the air scatters moonlight forward, towards the viewer.
    vec3 depthOfAir(vec3 p,vec3 c){
      vec3 pos=cameraPose[3].xyz;
      float stop=length(p);
      vec3 ray=mat3(cameraPose)*p/stop;
      vec2 cabin=abs(pos.xz-vec2(5.4,0.))-vec2(4.6,2.8);
      vec2 sauna=abs(pos.xz-vec2(-12.8,-2.4))-vec2(2.2,1.8);
      vec2 refuge=abs(pos.xz-vec2(-26.,91.))-vec2(2.5,2.);
      float outside=smoothstep(-.33,.32,min(max(refuge.x,refuge.y),min(max(cabin.x,cabin.y),max(sauna.x,sauna.y))));
      if(outside<=0.)return c;
      const float scale=1./7.;
      float t=min(stop,240.),rise=ray.y*t*scale;
      float mean=abs(rise)>.002?(1.-exp(-rise))/rise:1.-.5*rise;
      float optical=(.00085+.0019*weather.x)*t*exp(-max(0.,pos.y-.5)*scale)*min(mean,6.);
      float cosine=dot(ray,sunAxis);
      const float g=.78;
      float phase=.0796*(1.-g*g)/pow(1.+g*g-2.*g*cosine,1.5);
      vec3 glow=haze.rgb*1.06+sunTint*phase*.09*(1.-.8*weather.x);
      optical*=1.-.94*max(crosses(pos,ray,stop,vec3(-12.8,1.6,-2.4),vec3(2.1,1.2,1.7)),
        crosses(pos,ray,stop,vec3(5.4,1.7,0.),vec3(4.5,1.4,2.7)));
      return mix(c,glow,(1.-exp(-optical))*outside);
    }
    // Horizon-based ambient visibility. Two slices through the hemisphere
    // turn with every pixel and frame. The arc between their horizons gives
    // the cosine-weighted share of open sky.
    float visibility(vec3 p,vec3 n,float noise,float shift){
      vec3 view=normalize(-p);
      const float reach=.55;
      float radius=clamp(.5*reach/(-p.z*unproject[1][1]),4./size.y,.17);
      float sum=0.;
      for(int s=0;s<2;s++){
        float a=(float(s)+noise)*1.5707963;
        vec2 dir=vec2(cos(a),sin(a));
        vec3 along=vec3(dir,0.);
        vec3 tangent=along-dot(along,view)*view;
        vec3 axis=normalize(cross(along,view));
        vec3 flat3=n-axis*dot(n,axis);
        float len=max(1e-4,length(flat3));
        float cosine=clamp(dot(flat3,view)/len,0.,1.);
        float bend=sign(dot(tangent,flat3))*acos(cosine);
        vec2 horizon=vec2(cos(bend-1.5707963),cos(bend+1.5707963));
        vec2 low=horizon;
        for(int j=0;j<4;j++){
          float f=(float(j)+shift)*.25;
          vec2 off=dir*vec2(size.y/size.x,1.)*(radius*f*f+1.3/size.y);
          for(int side=0;side<2;side++){
            // Depth is known at pixel centres. In between, a slanted floor
            // would rise above itself and cast its own shade.
            vec2 at=(floor((side==0?v+off:v-off)*size)+.5)/size;
            vec3 delta=viewPosition(at)-p;
            float d=length(delta);
            float c=dot(delta,view)/max(.0005,d);
            float near=1.-smoothstep(.35*reach,reach,d);
            if(side==0)horizon.y=max(horizon.y,mix(low.y,c,near));
            else horizon.x=max(horizon.x,mix(low.x,c,near));
          }
        }
        float h0=bend+max(-acos(clamp(horizon.x,-1.,1.))-bend,-1.5707963);
        float h1=bend+min(acos(clamp(horizon.y,-1.,1.))-bend,1.5707963);
        float wave=sin(bend);
        sum+=len*.25*(2.*cosine+2.*(h0+h1)*wave-cos(2.*h0-bend)-cos(2.*h1-bend));
      }
      return clamp(sum*.5,0.,1.);
    }
    void main(){
      vec4 surface=texelFetch(source,ivec2(gl_FragCoord.xy),0);
      vec3 c=surface.rgb;
      vec3 p=viewPosition(v);
      float ign=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
      // Signed indirect light includes the occluded direct component.
      // Cap that loss against this receiver at discontinuities in albedo.
      c+=max(-.6*c,returnLight(v,-p.z));
      if(p.z> -48.){
        vec2 dx=vec2(1./size.x,0.),dy=vec2(0.,1./size.y);
        vec3 l=p-viewPosition(v-dx),r=viewPosition(v+dx)-p;
        vec3 b=p-viewPosition(v-dy),a=viewPosition(v+dy)-p;
        vec3 u=abs(l.z)<abs(r.z)?l:r;
        vec3 w=abs(b.z)<abs(a.z)?b:a;
        float gradient=max(abs(u.z),abs(w.z));
        float continuity=1.-smoothstep(12.,28.,gradient*size.y/max(.05,-p.z));
        // Far away the depth buffer only resolves whole triangles.
        continuity*=1.-smoothstep(24.,48.,-p.z);
        if(continuity>0.){
          float open=visibility(p,normalize(cross(u,w)),fract(ign+turn*.618034),fract(ign*7.31+turn*.754878)*.9+.1);
          // Light bounces inside a pale crevice. Snow never turns black.
          vec3 tone=clamp(c*1.6,vec3(.04),vec3(.86));
          vec3 lit=max(vec3(open),((open*(2.0404*tone-.3324)+(-4.7951*tone+.6417))*open+(2.7552*tone+.6903))*open);
          // Lamps and flames shine on their own.
          float own=smoothstep(1.2,3.2,max(c.r,max(c.g,c.b)));
          c*=mix(vec3(1.),lit,continuity*.85*(1.-own));
        }
      }
      c=depthOfAir(p,c);
      c=atmosphere(p,c)+volume(v,length(p));
      pixel=vec4(max(vec3(0.),c),surface.a);
    }`,
    {
      source: { value: sceneTarget.texture },
      depthMap,
      airMap,
      indirectMap,
      hasIndirect,
      shafts,
      cameraPose,
      weather,
      unproject: projection,
      size,
      turn,
    },
  )
  const motionMap = { value: motionTarget.texture }
  const reproject = { value: new Matrix4() }
  const jitter = { value: new Vector2() }
  const keep = { value: 0 }
  const past = { value: histories[0].texture }
  const settle = shader(accumulate, {
    source: { value: composed.texture },
    history: past,
    depthMap,
    motionMap,
    reproject,
    unproject: projection,
    size,
    jitter,
    keep,
  })
  // The finished, stable picture that the camera looks at.
  const picture = { value: histories[0].texture }
  const shutter = { value: 0 }
  const tilePass = shader(longest, { depthMap, motionMap, reproject, unproject: projection, size, shutter })
  const spreadPass = shader(neighbours, { tiles: { value: tiles.texture } })
  const shrinkSource = { value: picture.value },
    first = { value: true }
  const shrinkPass = shader(shrink, { source: shrinkSource, first })
  const growSource = { value: down[0].texture },
    growBelow = { value: down[1].texture }
  const growPass = shader(grow, { source: growSource, below: growBelow, width: { value: 0.62 } })
  const surroundings = environment(renderer)
  const reports = [
    new RenderTarget(8, 1, { depthBuffer: false }),
    new RenderTarget(8, 1, { depthBuffer: false }),
  ]
  let current = 0,
    adapted = false,
    measured = false,
    ticks = 0
  const previous = { value: sceneTarget.texture }
  const measurements = { value: reports[0].texture }
  const elapsed = { value: -1 },
    autoExposure = { value: true },
    glare = { value: true }
  const original = { value: sceneTarget.texture }
  const metering = { value: seen.texture }
  const meterDepth = { value: sceneTarget.depthTexture! }
  const readings = shader(meter, {
    cameraPose,
    depthMap: meterDepth,
    unproject: projection,
    previous,
    elapsed,
    autoExposure,
    glare,
    size,
    source: original,
    metering,
  })
  const lastClip = new Matrix4(),
    clip = new Matrix4(),
    worldToCamera = new Matrix4()
  const lastPose = new Vector3(),
    lastAxis = new Vector3()
  const pose = new Vector3(),
    axis = new Vector3()
  const output = shader(
    opticsShader +
      space +
      path +
      motionBlur +
      diffraction +
      `
    in vec2 st;uniform sampler2D lightMap,wideMap,seen;
    uniform vec4 weather;
    vec3 localContrast(vec3 c){
      if(optics.y<=0.)return c;
      const vec3 weights=vec3(.2126,.7152,.0722);
      float wide=dot(textureLod(seen,v,2.7).rgb,weights);
      float small=dot(textureLod(seen,v,.52).rgb,weights);
      // The bounded log difference recovers structure across the curved
      // lens without drawing dark outlines around bare bulbs and icicles.
      float detail=log2((.025+small)/(.025+wide));
      float gain=.203-.09*smoothstep(.48,1.32,small);
      return c*exp2(clamp(detail,-.87,.83)*gain*optics.y);
    }
    // The circle of confusion grows with the difference in reciprocal
    // depth. Reject taps on foreground silhouettes to avoid colour fringes.
    float diopters(vec2 xy){
      return max(.001,-1./viewPosition(xy).z);
    }
    vec3 focusLens(vec3 c,float z){
      float a=diopters(vec2(.495,.50));
      float b=diopters(vec2(.505,.50));
      float f=clamp(diopters(vec2(.5)),min(a,b),max(a,b));
      float band=max(.004,.116*f);
      float radius=clamp((abs(z-f)-band)*weather.w,0.,.011)*size.y;
      if(radius<.65) return c;
      vec2 dir=vec2(1.,0.);
      vec3 sum=c;
      float weight=1.;
      for(int i=0;i<36;i++){
        dir=mat2(-.737369,-.67549,.67549,-.737369)*dir;
        vec2 tap=v+dir*sqrt((float(i)+.5)/36.)*radius/size;
        float depth=diopters(tap);
        float w=1.-smoothstep(.012,.08,depth-z);
        vec3 sampleLight=textureLod(source,tap,0.).rgb;
        w*=1.+min(1.4,dot(sampleLight,vec3(.21,.71,.08))*.41);
        sum+=w*sampleLight;
        weight+=w;
      }
      return mix(c,sum/weight,smoothstep(.65,1.72,radius));
    }
    void main(){
      v=lensUV(st);
      float noise=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
      vec3 c=sweep(resolveDetail(st),noise);
      if(weather.w>0.)c=focusLens(c,-1./viewPosition(v).z);
      c=localContrast(c);
      // Halation through the rear layers of the negative returns a warmer
      // and much wider fringe than the lens itself.
      vec3 bloom=textureLod(lightMap,v,0.).rgb,wide=textureLod(wideMap,v,0.).rgb;
      c=mix(c,bloom,.055)+max(vec3(0.),wide-.12)*vec3(.07,.043,.026);
      c+=starbursts();
      c*=exp2(texelFetch(measurements,ivec2(0),0).r);
      pixel=vec4(negative(c),1.);
      /*display*/
      pixel.rgb=develop(pixel.rgb,st);
    }`,
    {
      source: picture,
      depthMap,
      motionMap,
      reproject,
      paths: { value: paths.texture },
      measurements,
      shutter,
      optics,
      mount,
      lightMap: { value: up[0].texture },
      wideMap: { value: up[3].texture },
      seen: { value: seen.texture },
      weather,
      unproject: projection,
      size,
    },
    'st',
  )
  // Both quality levels target linear HDR. Switching to the default
  // framebuffer here would recompile every material with display conversion.
  const hdr = renderer.device.targets.hdr
  const small = new RenderTarget(1, 1, { samples: 2 })
  const display = shader(
    opticsShader +
      `
    in vec2 st;
    uniform sampler2D measurements;
    void main(){
      v=lensUV(st);
      pixel=vec4(negative(resolveDetail(st)*exp2(texelFetch(measurements,ivec2(0),0).r)),1.);
      /*display*/
      pixel.rgb=develop(pixel.rgb,st);
    }
  `,
    { source: { value: small.texture }, size, optics, mount, measurements },
    'st',
  )
  let active = true
  const draw = (pass: FullScreenQuad, target: RenderTarget | null) => {
    renderer.setRenderTarget(target)
    pass.render(renderer)
  }
  // Keep exposure history across resolution changes. The accumulated
  // picture starts over, because its pixels no longer line up.
  function expose(settings: Optics, dt: number) {
    elapsed.value = adapted && autoExposure.value === settings.autoExposure ? dt : -1
    autoExposure.value = settings.autoExposure
    glare.value = active && settings.glare
    original.value = active ? picture.value : small.texture
    metering.value = active ? seen.texture : small.texture
    meterDepth.value = active ? sceneTarget.depthTexture! : small.texture
    previous.value = adapted ? reports[current].texture : original.value
    current = 1 - current
    measurements.value = reports[current].texture
    draw(readings, reports[current])
    adapted = true
  }
  return {
    surroundings,
    reserve() {
      if (!hdr) return
      const frames = active
        ? [
            sceneTarget,
            motionTarget,
            composed,
            ...histories,
            ...down,
            ...up,
            tiles,
            paths,
            radiance,
            seen,
            returned,
            fog,
            ...reports,
          ]
        : [small, ...reports]
      renderer.device.targets.reserve([...frames, ...surroundings.targets])
    },
    queue() {
      if (!hdr) return
      for (const pass of [
        downsample,
        reflect,
        volumes,
        compose,
        settle,
        tilePass,
        spreadPass,
        shrinkPass,
        growPass,
        readings,
      ])
        renderer.queueScreen(pass)
      surroundings.queue()
      renderer.queueScreen(output, true)
      renderer.queueScreen(display, true)
      renderer.gl.flush()
    },
    resize(high: boolean) {
      active = high && hdr
      if (!hdr) return
      const { x: w, y: h } = renderer.getDrawingBufferSize(size.value)
      if (sceneTarget.width !== (high ? w : 1) || sceneTarget.height !== (high ? h : 1)) measured = false
      sceneTarget.setSize(high ? w : 1, high ? h : 1)
      small.setSize(high ? 1 : w, high ? 1 : h)
      const { width, height } = sceneTarget
      const part = (target: RenderTarget, n: number) =>
        target.setSize(Math.max(1, Math.ceil(width / n)), Math.max(1, Math.ceil(height / n)))
      for (const target of [motionTarget, composed, ...histories]) part(target, 1)
      part(fog, 3)
      part(returned, 2)
      part(radiance, 4)
      part(seen, 4)
      part(tiles, tileSize)
      part(paths, tileSize)
      down.forEach((target, i) => part(target, 2 << i))
      up.forEach((target, i) => part(target, 2 << i))
    },
    // Compile the same material variants as the first visible frame. In HDR
    // mode the final display conversion happens in a separate fullscreen pass.
    async prepare(scene: Scene, report?: (share: number) => void) {
      const previous = renderer.getRenderTarget()
      try {
        renderer.setRenderTarget(!hdr ? null : active ? sceneTarget : small)
        await renderer.compileAsync(scene, report)
      } finally {
        renderer.setRenderTarget(previous)
      }
    },
    render(
      scene: Scene,
      cover: number,
      drift: number,
      flame: number,
      aperture: number,
      settings: Optics,
      moving: boolean,
      time: number,
      dt: number,
      photo = false,
      place: Place = 'outdoors',
    ) {
      mount.value = Number(photo)
      optics.value.set(settings.distortion * 0.01, settings.sharpness * 0.01, time, Number(settings.glare))
      weather.value.set(cover, drift, Math.min(1, flame / 14), aperture)
      if (!hdr) {
        renderer.render(scene, camera)
        return
      }
      if (!active) {
        renderer.setRenderTarget(small)
        renderer.render(scene, camera)
        surroundings.update(place, camera.position, dt, false)
        expose(settings, dt)
        draw(display, null)
        return
      }
      projection.value.copy(camera.projectionMatrixInverse)
      camera.updateWorldMatrix(true, false)
      clip.multiply(camera.projectionMatrix, worldToCamera.copy(camera.matrixWorld).invert())
      // A jump to another place is a cut. Nothing of the old picture is left.
      pose.set(0, 0, 0).applyMatrix4(camera.matrixWorld)
      const e = camera.matrixWorld.elements
      axis.set(e[8], e[9], e[10])
      if (pose.distanceTo(lastPose) > 1.6 || axis.dot(lastAxis) < 0.55 || dt > 0.4) measured = false
      if (!measured) lastClip.copy(clip)
      lastPose.copy(pose)
      lastAxis.copy(axis)
      reproject.value.multiply(lastClip, camera.matrixWorld)
      ticks = (ticks + 1) % 1024
      const [jx, jy] = settings.smoothing ? grid[ticks % grid.length] : [0, 0]
      jitter.value.set(jx, jy)
      turn.value = settings.smoothing ? ticks % 32 : 0
      keep.value = Number(measured && settings.smoothing)
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, camera, {
        target: motionTarget,
        jitter: jitter.value,
        clip,
        previous: lastClip,
      })
      // The shutter stays open for a fixed time, whatever the frame rate.
      shutter.value =
        moving && measured && dt > 0 && dt < 0.085
          ? Math.min(0.9, (settings.blur * 0.01) / 48 / dt)
          : 0
      bounce.value = settings.bounce
      reflections.value = settings.reflections
      hasIndirect.value = settings.bounce || settings.reflections
      indirectMap.value = hasIndirect.value ? returned.texture : sceneTarget.texture
      reduceSource.value = sceneTarget.texture
      draw(downsample, radiance)
      renderer.device.targets.mipmaps(radiance)
      if (hasIndirect.value) draw(reflect, returned)
      shafts.value = settings.shafts
      airMap.value = settings.shafts ? fog.texture : sceneTarget.texture
      if (settings.shafts) draw(volumes, fog)
      draw(compose, composed)
      const [next, last] = ticks % 2 ? histories : [histories[1], histories[0]]
      past.value = last.texture
      draw(settle, next)
      picture.value = next.texture
      reduceSource.value = next.texture
      draw(downsample, seen)
      renderer.device.targets.mipmaps(seen)
      if (shutter.value > 0) {
        draw(tilePass, tiles)
        draw(spreadPass, paths)
      }
      for (let i = 0; i < levels; i++) {
        shrinkSource.value = i ? down[i - 1].texture : next.texture
        first.value = !i
        draw(shrinkPass, down[i])
      }
      for (let i = levels - 2; i >= 0; i--) {
        growSource.value = down[i].texture
        growBelow.value = i === levels - 2 ? down[i + 1].texture : up[i + 1].texture
        draw(growPass, up[i])
      }
      expose(settings, dt)
      draw(output, null)
      lastClip.copy(clip)
      measured = true
      // Last, because it reuses the scene and the shadows of this frame.
      surroundings.update(place, camera.position, dt, ticks % 2 === 0)
      renderer.setRenderTarget(null)
    },
  }
}
