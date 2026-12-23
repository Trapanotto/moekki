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
  Vector4,
} from '../engine/index.ts'

import type { Optics } from '../camera.ts'
import { irradiance, indirect, reconstructIndirect } from './indirect.ts'
import { air, reconstructAir } from './air.ts'
import { diffraction, meter, opticsShader } from './optics.ts'

// HDR scene, quarter-resolution light diffusion, depth-based contact shading, display conversion.
export function film(renderer: Renderer, camera: PerspectiveCamera) {
  const sceneTarget = new RenderTarget(1, 1, {
    samples: 4,
    depthTexture: new Texture(),
  })
  const flare = new RenderTarget(1, 1, { depthBuffer: false })
  const blur = flare.clone()
  const broad = flare.clone(),
    diffusion = flare.clone()
  const cameraPose = { value: camera.matrixWorld }
  const weather = { value: new Vector4() }
  const size = { value: new Vector2() }
  function shader(fragmentShader: string, uniforms: Record<string, Uniform>, input = 'v') {
    const vertexShader = `out vec2 ${input}; void main(){ ${input}=uv; gl_Position=vec4(position.xy,0.,1.); }`
    return new FullScreenQuad(
      new ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }),
    )
  }
  const spread = `
    uniform sampler2D source;
    uniform vec2 stepUV;
    uniform bool threshold;
    in vec2 v;
    void main(){
      vec3 sum=vec3(0.);float weight=0.;
      // The first pass downsamples the HDR image. Sample straddling
      // scanlines to avoid flicker from moving subpixel light sources.
      for(int i=-6;i<=6;i++){
        float k=float(i);
        float f=exp(-.068*k*k);
        vec2 uv=v+k*stepUV;
        vec3 c;
        if(threshold){
          vec2 offset=vec2(0.,1./float(textureSize(source,0).y));
          c=.5*(texture(source,uv-offset).rgb+texture(source,uv+offset).rgb);
          // A soft knee passes only the brighter parts of the snow. A
          // shoulder limits the halo around the hottest part of a fire.
          float peak=max(max(c.r,c.g),c.b);
          c*=smoothstep(.53,1.19,peak)/(1.+.18*max(0.,peak-1.));
        }else c=texture(source,uv).rgb;
        sum+=c*f;weight+=f;
      }
      pixel=vec4(sum/weight,1.);
    }`
  const xstep = { value: new Vector2() },
    ystep = { value: new Vector2() }
  const horizontal = shader(spread, {
    source: { value: sceneTarget.texture },
    stepUV: xstep,
    threshold: { value: true },
  })
  const vertical = shader(spread, {
    source: { value: flare.texture },
    stepUV: ystep,
    threshold: { value: false },
  })
  const wideX = { value: new Vector2() },
    wideY = { value: new Vector2() }
  const hazeX = shader(spread, {
    source: { value: blur.texture },
    stepUV: wideX,
    threshold: { value: false },
  })
  const hazeY = shader(spread, {
    source: { value: broad.texture },
    stepUV: wideY,
    threshold: { value: false },
  })
  const projection = { value: new Matrix4() }
  const fog = new RenderTarget(1, 1, { depthBuffer: false })
  const airMap = { value: fog.texture }
  const shafts = { value: true }
  const depthMap = { value: sceneTarget.depthTexture }
  const optics = { value: new Vector4() }
  const mount = { value: 0 }
  const volumes = shader(air, { cameraPose, weather, depthMap, unproject: projection })
  const radiance = flare.clone()
  radiance.mipmapped = true
  const returned = flare.clone()
  const bounce = { value: true },
    reflections = { value: true }
  const indirectMap = { value: returned.texture },
    hasIndirect = { value: true }
  const downsample = shader(irradiance, { source: { value: sceneTarget.texture } })
  const reflect = shader(indirect, {
    source: { value: sceneTarget.texture },
    radiance: { value: radiance.texture },
    cameraPose,
    size,
    depthMap,
    unproject: projection,
    bounce,
    reflections,
  })
  const reports = [
    new RenderTarget(8, 1, { depthBuffer: false }),
    new RenderTarget(8, 1, { depthBuffer: false }),
  ]
  let current = 0,
    adapted = false,
    measured = false
  const previous = { value: sceneTarget.texture }
  const measurements = { value: reports[0].texture }
  const elapsed = { value: -1 },
    autoExposure = { value: true },
    glare = { value: true }
  const original = { value: sceneTarget.texture }
  const metering = { value: radiance.texture }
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
  const shutter = { value: 0 }
  const lastView = new Matrix4(),
    previousProjection = { value: new Matrix4() }
  const worldToCamera = new Matrix4()
  const output = shader(
    opticsShader +
      reconstructIndirect +
      reconstructAir +
      diffraction +
      `
    in vec2 st;uniform sampler2D depthMap,lightMap,softMap,radiance;
    vec3 localContrast(vec3 c){
      if(optics.y<=0.)return c;
      const vec3 weights=vec3(.2126,.7152,.0722);
      float wide=dot(textureLod(radiance,v,2.7).rgb,weights);
      float small=dot(textureLod(radiance,v,.52).rgb,weights);
      // The bounded log difference recovers structure across the curved
      // lens without drawing dark outlines around bare bulbs and icicles.
      float detail=log2((.025+small)/(.025+wide));
      float gain=.203-.09*smoothstep(.48,1.32,small);
      return c*exp2(clamp(detail,-.87,.83)*gain*optics.y);
    }
    uniform mat4 unproject;
    uniform mat4 cameraPose, previousProjection;
    uniform vec4 weather;
    uniform float shutter;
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
    vec3 atmosphere(vec3 p,vec3 c){
      vec3 pos=cameraPose[3].xyz;
      float stop=length(p);
      vec3 ray=mat3(cameraPose)*p/stop;
      float depth=weather.x;
      float drift=weather.y;
      vec3 honey=vec3(1.,.434,.124);
      vec2 cabin=abs(pos.xz-vec2(4.,0.))-vec2(3.2,2.8);
      vec2 sauna=abs(pos.xz-vec2(-2.2,-6.1))-vec2(2.2,1.8);
      float outside=smoothstep(-.33,.32,min(max(cabin.x,cabin.y),max(sauna.x,sauna.y)));
      if(outside<1. && shafts){
        float lampBeams;
        if(pos.z> -3.85){
          lampBeams=.077*shaft(vec3(3.78,2.798,.24)-pos,vec2(0.),ray,stop)
            +.041*shaft(vec3(2.799,3.25,-.683)-pos,vec2(-.25,-.22),ray,stop)
            +.041*shaft(vec3(5.825,3.25,.017)-pos,vec2(0.),ray,stop);
        }else{
          lampBeams=.064*shaft(vec3(-1.002,2.706,-5.745)-pos,vec2(.014,-.1),ray,stop)
            +.064*shaft(vec3(-2.88,2.706,-6.446)-pos,vec2(-.25,-.57),ray,stop);
        }
        c+=vec3(.71,.441,.236)*lampBeams*(1.-outside);
      }
      if(outside>0.){
        vec3 fog=honey*(scatter(vec3(-2.17,2.52,-3.14),ray,stop,1.16)*.061+
          scatter(vec3(4.,2.92,3.94),ray,stop,1.31)*.072+
          scatter(vec3(-4.97,1.18,-1.67),ray,stop,.76)*.073+
          scatter(vec3(2.11,.985,5.6),ray,stop,.73)*.059+
          scatter(vec3(-1.12,1.18,7.93),ray,stop,.76)*.059);
        if(pos.z< -3.||ray.z<-.4){
          fog+=honey*.021*(scatter(vec3(-7.2,1.12,-14.),ray,stop,.63)+
            scatter(vec3(-9.2,1.12,-14.),ray,stop,.63));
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
        c=mix(c,vec3(.126,.231,.316),mist);
      }
      return c;
    }
    vec3 viewPosition(vec2 at){
      float d=textureLod(depthMap,at,0.).r*2.-1.;
      float z=(d*unproject[2][2]+unproject[3][2])/(d*unproject[2][3]+unproject[3][3]);
      return vec3((1.-2.*at)*vec2(unproject[0][0],unproject[1][1])*z,z);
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
    // Reproject the actual view-space point over a short exposure. Only
    // peripheral detail is integrated. Centre aim and held props stay crisp.
    vec3 integrateMotion(vec3 p,vec3 c,vec2 screen){
      if(shutter<=0.||p.z>-.59)return c;
      vec4 old=previousProjection*vec4(p,1.);
      if(old.w<=.1)return c;
      vec2 velocity=(.5+.5*old.xy/old.w-v)*size;
      float travel=length(velocity);
      float edge=smoothstep(.1,.75,length(screen-.5)*1.5);
      float span=min(3.2,travel*shutter)*edge*smoothstep(.59,1.36,-p.z);
      if(span<.49||travel>.18*size.y)return c;
      vec2 offset=velocity*(span/travel)/size;
      vec3 colour=vec3(0.);
      float total=0.;
      for(int i=0;i<4;i++){
        float f=(float(i)-1.5)*.58;
        vec2 at=v+offset*f;
        float z=viewPosition(at).z;
        float weight=1.-smoothstep(.024,.132,abs(z/p.z-1.));
        colour+=textureLod(source,at,0.).rgb*weight;
        total+=weight;
      }
      return mix(c,(c+colour)/(1.+total),.75*smoothstep(.49,1.22,span));
    }
    float occlusion(vec3 p,vec3 n,float angle){
      float ao=0.;
      // Long directional occlusion is evaluated at half resolution.
      // Reserve this pass for fine contacts at the native sensor scale.
      float radius=clamp(.168/(-p.z*unproject[1][1]),.0015,.088);
      vec2 dir=vec2(cos(angle),sin(angle));
      for(int j=0;j<10;j++){
        dir=mat2(-.737,-.676,.676,-.737)*dir;
        float f=(float(j)+.72)*.1;
        vec2 diff=dir*vec2(size.y/size.x,1.)*radius*f*(.48+.52*f);
        vec3 delta=viewPosition(v+diff)-p;
        float len=length(delta);
        float term=max(0.,(dot(n,delta)-.0021)/max(.001,len)-.095);
        ao+=term*(1.-smoothstep(.028,.432,len));
      }
      return max(.38,exp(-ao*.291));
    }
    void main(){
      v=lensUV(st);
      vec3 p=viewPosition(v);

      float grain=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
      vec3 c=integrateMotion(p,resolveDetail(st),st);
      if(weather.w>0.)c=focusLens(c,-1./p.z);
      // Signed indirect light includes the occluded direct component.
      // Cap that loss against this receiver at discontinuities in albedo.
      c+=max(-.54*c,returnLight(v,-p.z));
      // Nearest depth under radial distortion duplicates or skips texels.
      // Estimate the tangent on the source grid, choosing the continuous
      // side of each silhouette. Derivatives in display space alias in rings.
      float contact=1.;
      if(p.z> -29.){
        vec2 pixelSize=1./size;
        vec2 dx=vec2(pixelSize.x,0.),dy=vec2(0.,pixelSize.y);
        vec3 l=p-viewPosition(v-dx),r=viewPosition(v+dx)-p;
        vec3 b=p-viewPosition(v-dy),a=viewPosition(v+dy)-p;
        vec3 u=abs(l.z)<abs(r.z)?l:r;
        vec3 w=abs(b.z)<abs(a.z)?b:a;
        float gradient=max(abs(u.z),abs(w.z));
        float continuity=1.-smoothstep(1.8,4.,gradient*size.y/max(.05,-p.z));
        // Far away the depth buffer only resolves whole triangles.
        continuity*=1.-smoothstep(13.,27.,-p.z);
        contact=mix(1.,occlusion(p,normalize(cross(u,w)),grain*1.3),continuity);
      }
      // Every pixel turns its samples differently. Average each block of
      // four, or soft shade would show the pattern as a woven screen.
      vec2 odd=step(.5,fract(gl_FragCoord.xy*.5));
      contact+=clamp(dFdx(contact)*(.5-odd.x),-.12,.12);
      contact+=clamp(dFdy(contact)*(.5-odd.y),-.12,.12);
      c*=contact;
      c=localContrast(c);
      vec3 halo=texture(lightMap,v).rgb;
      c=atmosphere(p,c)+volume(v,length(p))+starbursts();
      vec3 broad=texture(softMap,v).rgb;
      // The short lobe is almost neutral. Halation through the rear
      // layers of the negative returns a warmer, much wider fringe.
      c+=halo*vec3(.238,.228,.221)+broad*vec3(.118,.076,.05);
      c*=exp2(texelFetch(measurements,ivec2(0),0).r);
      pixel=vec4(negative(c),1.);
      /*display*/
      pixel.rgb=develop(pixel.rgb,st);
    }`,
    {
      source: { value: sceneTarget.texture },
      depthMap,
      airMap,
      indirectMap,
      hasIndirect,
      shafts,
      measurements,
      previousProjection,
      shutter,
      optics,
      mount,
      lightMap: { value: blur.texture },
      softMap: { value: diffusion.texture },
      radiance: { value: radiance.texture },
      cameraPose,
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
  // Keep exposure history across resolution changes. Motion reprojection
  // has separate history because the lighter path omits motion blur.
  function expose(settings: Optics, dt: number) {
    elapsed.value = adapted && autoExposure.value === settings.autoExposure ? dt : -1
    autoExposure.value = settings.autoExposure
    glare.value = active && settings.glare
    original.value = active ? sceneTarget.texture : small.texture
    metering.value = active ? radiance.texture : small.texture
    meterDepth.value = active ? sceneTarget.depthTexture! : small.texture
    previous.value = adapted ? reports[current].texture : original.value
    current = 1 - current
    measurements.value = reports[current].texture
    renderer.setRenderTarget(reports[current])
    readings.render(renderer)
    adapted = true
  }
  return {
    reserve() {
      if (!hdr) return
      const frames = active
        ? [sceneTarget, flare, radiance, returned, blur, broad, diffusion, fog, ...reports]
        : [small, ...reports]
      renderer.device.targets.reserve(frames)
    },
    queue() {
      if (!hdr) return
      for (const pass of [downsample, reflect, volumes, readings, horizontal, vertical, hazeX, hazeY])
        renderer.queueScreen(pass)
      renderer.queueScreen(output, true)
      renderer.queueScreen(display, true)
      renderer.gl.flush()
    },
    resize(high: boolean) {
      active = high && hdr
      if (!hdr) return
      const { x: w, y: h } = renderer.getDrawingBufferSize(size.value)
      sceneTarget.setSize(high ? w : 1, high ? h : 1)
      small.setSize(high ? 1 : w, high ? 1 : h)
      fog.setSize(Math.ceil(sceneTarget.width / 3), Math.ceil(sceneTarget.height / 3))
      if (!active) measured = false
      flare.setSize(Math.ceil(sceneTarget.width / 4), Math.ceil(sceneTarget.height / 4))
      radiance.setSize(flare.width, flare.height)
      returned.setSize(Math.ceil(sceneTarget.width / 2), Math.ceil(sceneTarget.height / 2))
      blur.setSize(flare.width, flare.height)
      broad.setSize(Math.ceil(sceneTarget.width / 12), Math.ceil(sceneTarget.height / 12))
      diffusion.setSize(broad.width, broad.height)
      wideX.value.set(1.32 / broad.width, 0)
      wideY.value.set(0, 1.32 / broad.height)
      xstep.value.set(1 / flare.width, 0)
      ystep.value.set(0, 1 / flare.height)
    },
    // Compile the same material variants as the first visible frame. In HDR
    // mode the final display conversion happens in a separate fullscreen pass.
    async prepare(scene: Scene) {
      const previous = renderer.getRenderTarget()
      try {
        renderer.setRenderTarget(!hdr ? null : active ? sceneTarget : small)
        await renderer.compileAsync(scene)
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
      walking: boolean,
      time: number,
      dt: number,
      photo = false,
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
        expose(settings, dt)
        renderer.setRenderTarget(null)
        display.render(renderer)
        return
      }
      projection.value.copy(camera.projectionMatrixInverse)
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, camera)
      // The physical shutter duration is independent of refresh rate.
      shutter.value =
        walking && measured && dt > 0 && dt < 0.085
          ? settings.movement * 0.01 * Math.min(0.46, 0.0032 / dt)
          : 0
      previousProjection.value.multiply(lastView, camera.matrixWorld)
      lastView.multiply(camera.projectionMatrix, worldToCamera.copy(camera.matrixWorld).invert())
      bounce.value = settings.bounce
      reflections.value = settings.reflections
      hasIndirect.value = settings.bounce || settings.reflections
      indirectMap.value = hasIndirect.value ? returned.texture : sceneTarget.texture
      renderer.setRenderTarget(radiance)
      downsample.render(renderer)
      renderer.device.targets.mipmaps(radiance)
      if (hasIndirect.value) {
        renderer.setRenderTarget(returned)
        reflect.render(renderer)
      }
      shafts.value = settings.shafts
      airMap.value = settings.shafts ? fog.texture : sceneTarget.texture
      if (settings.shafts) {
        renderer.setRenderTarget(fog)
        volumes.render(renderer)
      }
      expose(settings, dt)
      measured = true
      renderer.setRenderTarget(flare)
      horizontal.render(renderer)
      renderer.setRenderTarget(blur)
      vertical.render(renderer)
      renderer.setRenderTarget(broad)
      hazeX.render(renderer)
      renderer.setRenderTarget(diffusion)
      hazeY.render(renderer)
      renderer.setRenderTarget(null)
      output.render(renderer)
    },
  }
}
