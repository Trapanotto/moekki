import {
  FullScreenQuad,
  Uniform,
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
  const vertexShader = `out vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
  const size = { value: new Vector2() }
  function shader(fragmentShader: string, uniforms: Record<string, Uniform>) {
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
      for(int i=-7;i<=7;i++){
        float k=float(i);
        float f=exp(-.053*k*k);
        vec3 c=texture(source,v+k*stepUV).rgb;
        if(threshold){
          // A soft knee attenuates dim surfaces while retaining warm highlights.
          float peak=max(max(c.r,c.g),c.b);
          c*=smoothstep(.39,1.04,peak)*min(1.,4./max(peak,.001));
        }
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
  const output = shader(
    `
    in vec2 v;uniform sampler2D source,depthMap,lightMap,softMap;
    uniform vec2 size;
    uniform mat4 unproject;
    uniform mat4 cameraPose;
    uniform vec4 weather;
    // Integrate local light along the part of the view ray before its first
    // opaque hit. Smoothly truncate the halo when the lamp is behind a wall.
    float scatter(vec3 pos,vec3 ray,float distanceToSurface,float radius){
      vec3 delta=pos-cameraPose[3].xyz;
      float t=clamp(dot(delta,ray),0.,distanceToSurface);
      vec3 miss=(delta-t*ray)/radius;
      float d=dot(miss,miss);
      return (1.-smoothstep(1.,5.,d))*min(t,1.)/(1.+5.7*d);
    }
    vec3 atmosphere(vec3 p,vec3 c){
      vec3 pos=cameraPose[3].xyz;
      float stop=length(p);
      vec3 ray=mat3(cameraPose)*p/stop;
      float depth=weather.x;
      float drift=weather.y;
      vec3 honey=vec3(1.,.434,.124);
      vec3 fog=honey*(scatter(vec3(-2.17,2.52,-3.14),ray,stop,1.16)*.045+
        scatter(vec3(4.,2.92,3.94),ray,stop,1.31)*.052+
        scatter(vec3(-4.97,1.18,-1.67),ray,stop,.76)*.056+
        scatter(vec3(-7.2,1.12,-14.),ray,stop,.63)*.051+
        scatter(vec3(-9.2,1.12,-14.),ray,stop,.63)*.051);
      fog+=vec3(1.,.275,.06)*weather.z*scatter(vec3(-2.7,.932,1.2),ray,stop,.88)*.084;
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
      return c+fog*(.72+1.36*depth);
    }
    vec3 viewPosition(vec2 at){
      float d=texture(depthMap,at).r;
      vec4 p=unproject*vec4(at*2.-1.,d*2.-1.,1.);
      return p.xyz/p.w;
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
    float occlusion(vec3 p,vec3 n,float angle){
      float ao=0.;
      float radius=clamp(.275/-p.z,.0015,.091);
      vec2 dir=vec2(cos(angle),sin(angle));
      for(int j=0;j<20;j++){
        dir=mat2(-.737,-.676,.676,-.737)*dir;
        vec2 diff=dir*vec2(size.y/size.x,1.)*radius*((float(j)+.7)/20.);
        vec3 delta=viewPosition(v+diff)-p;
        float len=length(delta);
        float term=max(0.,dot(n,delta)/max(.001,len)-.105);
        ao+=term*(1.-smoothstep(.024,.54,len));
      }
      return clamp(1.-ao*.135,.32,1.);
    }
    void main(){
      vec3 p=viewPosition(v);
      vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
      float grain=fract(52.982*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
      vec3 c=texture(source,v).rgb;
      if(weather.w>0.)c=focusLens(c,-1./p.z);
      float gradient=max(abs(dFdx(p.z)),abs(dFdy(p.z)));
      float continuity=1.-smoothstep(1.8,4.,gradient*size.y/max(.05,-p.z));
      if(p.z> -29. && gl_FragCoord.x>1. && gl_FragCoord.y>1.)
        c*=mix(1.,occlusion(p,normal,grain*6.283),continuity);
      vec3 halo=texture(lightMap,v).rgb;
      c=atmosphere(p,c);
      vec3 broad=texture(softMap,v).rgb;
      c+=halo*.174+broad*vec3(.164,.135,.126);
      // Moderate peripheral falloff around the optical axis.
      vec2 radius=v-.5;
      c*=1.-.162*dot(radius,radius);
      c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,.91);
      pixel=vec4(c,1.);
      /*display*/
      pixel.rgb+=(grain-.5)*.016;
    }`,
    {
      source: { value: sceneTarget.texture },
      depthMap: { value: sceneTarget.depthTexture },
      lightMap: { value: blur.texture },
      softMap: { value: diffusion.texture },
      cameraPose,
      weather,
      unproject: projection,
      size,
    },
  )
  // Both quality levels target linear HDR. Switching to the default
  // framebuffer here would recompile every material with display conversion.
  const hdr = renderer.device.targets.hdr
  const small = new RenderTarget(1, 1, { samples: 2 })
  const display = shader(
    `
    in vec2 v;
    uniform sampler2D source;
    void main(){
      pixel=texture(source,v);
      /*display*/
    }
  `,
    { source: { value: small.texture } },
  )
  let active = true
  return {
    resize(high: boolean) {
      active = high && hdr
      if (!hdr) return
      const { x: w, y: h } = renderer.getDrawingBufferSize(size.value)
      sceneTarget.setSize(high ? w : 1, high ? h : 1)
      small.setSize(high ? 1 : w, high ? 1 : h)
      flare.setSize(Math.ceil(sceneTarget.width / 4), Math.ceil(sceneTarget.height / 4))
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
    render(scene: Scene, cover: number, drift: number, flame: number, aperture: number) {
      weather.value.set(cover, drift, Math.min(1, flame / 14), aperture)
      if (!hdr) {
        renderer.render(scene, camera)
        return
      }
      if (!active) {
        renderer.setRenderTarget(small)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)
        display.render(renderer)
        return
      }
      projection.value.copy(camera.projectionMatrixInverse)
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, camera)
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
