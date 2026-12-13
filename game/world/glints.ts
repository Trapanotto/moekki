import type { Shader } from '../engine/index.ts'

// These small glossy surfaces use the same room lighting and vary only in
// their thin outer layer. A uniform branch selects one finish per draw call.
const finishes = { coffee: 1, water: 2, chimney: 3, scales: 4, fin: 5, dorsal: 6, fish: 7 } as const
export function glints(kind: keyof typeof finishes, clock = { value: 0 }) {
  return (shader: Shader) => {
    shader.uniforms.filmKind = { value: finishes[kind] }
    shader.uniforms.filmClock = clock
    shader.vertexShader =
      'uniform int filmKind;uniform float filmClock;\n' +
      (shader.vertexShader ?? '').replace(
        '/*deform*/',
        `
    if(filmKind>=4){
      float bend=smoothstep(-.04,.17,position.x);
      float a=filmClock-position.x*16.;
      transformed.z+=.039*bend*sin(a);
      transformed.x-=.006*bend*sin(a)*sin(a);
      transformed.y+=.006*bend*cos(a);
    }`,
      )
    shader.fragmentShader =
      'uniform int filmKind;uniform float filmClock;\n' +
      shader.fragmentShader
        .replace('/*pigment*/', pigment)
        .replace('/*finish*/', meniscus)
        .replace('float extinction=', reflection + '\n float extinction=')
  }
}
const pigment = `
 if(filmKind==2){
   vec2 p=st-.5;
   float d=length(p);
   float w=sin(p.y*71.+4.*p.x+filmClock*3.)*.043
          +sin(p.x*34.-17.*p.y+filmClock*2.1)*.028;
   float arc=pow(max(0.,1.-abs(p.y+.19+w)*4.),3.);
   float rim=smoothstep(.23,.49,d);
   diffuseColor.rgb*=1.1-.53*rim;
   totalEmissiveRadiance+=vec3(.133,.223,.28)*arc;
   totalEmissiveRadiance+=vec3(.36,.54,.67)*smoothstep(.47,.498,d)*(.5+w*5.);
 }else if(filmKind==5||filmKind==6){
   float ray=st.x+.021*sin(5.*st.y+st.x);
   float filaments=.5+.5*cos(25.133*ray+sin(31.*st.y+ray)*.34);
   float flecks=fract(83.*sin(dot(floor(st*vec2(19.,63.)),vec2(2.147,1.532))));
   float ridges=.5+.5*cos(6.283*ray);
   float thin=smoothstep(.0,.89,st.y);
   float rim=smoothstep(.915,1.,st.y);
   diffuseColor.rgb*=.27+.38*thin+.29*ridges+.17*flecks;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.69,.37),rim*.32);
   totalEmissiveRadiance+=(filmKind==6?vec3(.083,.127,.12):vec3(.18,.049,.012))*
      (thin*(.39+.22*filaments+.19*flecks)+rim*.34)*(.72+.24*ridges);
 }`
const meniscus = `
 if(filmKind==1){
   vec2 q=st-.5;
   float radius=length(q);
   float ring=sin(radius*60.-filmClock*4.)*.008+cos(dot(q,vec2(22.,32.))+filmClock*3.1)*.015;
   vec2 slope=q*(ring+smoothstep(.443,.505,radius)*.19);
   surfaceNormal=normalize(surfaceNormal+vec3(slope.x,0.,slope.y));
 }`
const reflection = `
 if(filmKind==1){
   float radius=length(st-.5);
   vec3 ray=reflect(-eye,surfaceNormal);
   float edge=pow(1.-clamp(dot(eye,surfaceNormal),0.,1.),4.);
   float arc=smoothstep(.29,.48,radius)*(.5+.5*ray.y);
   vec3 sky=mix(vec3(.29,.43,.68),vec3(.41,.77,.73),smoothstep(.22,.78,ray.y));
   result+=sky*(.025+edge*.245+arc*.037)+vec3(.048,.014,.004)*(1.-smoothstep(.14,.49,radius));
 }else if(filmKind==3){
   float f=pow(max(0.,1.-abs(dot(eye,surfaceNormal))),3.);
   vec3 ray=reflect(-eye,surfaceNormal);
   vec2 horizontal=ray.xz*inversesqrt(max(1e-7,dot(ray.xz,ray.xz)));
   float stripe=pow(max(0.,dot(horizontal,vec2(-.8,.6))),100.);
   float warm=pow(max(0.,dot(horizontal,vec2(.94868,.31623))),34.);
   result=result*.38+vec3(.58,.84,1.)*(f+.9*stripe)+vec3(1.,.47,.15)*warm;
   diffuseColor.a=clamp(.075+f*.53+stripe*.24+warm*.24,.07,.8);
 }else if(filmKind==4){
   vec3 ray=reflect(-eye,surfaceNormal);
   float band=ray.y-.4+.09*ray.x;
   float coat=pow(max(.0,1.-dot(eye,surfaceNormal)),3.);
   vec3 sheen=vec3(.34,.66,.74)*(.17+coat);
   result+=sheen*(.42*exp(-22.*band*band)+.55*exp(-280.*band*band)+.12);
 }`
