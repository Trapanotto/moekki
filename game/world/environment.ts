import {
  FullScreenQuad,
  Matrix4,
  RenderTarget,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Renderer,
  type Scene,
} from '../engine/index.ts'
import { homes } from '../grounds.ts'
import { forestCabin } from '../region.ts'

// High dynamic range photographs of the surroundings, taken inside the world.
// Aurora, moon, snow, lit windows and embers are measured where they are, so
// every material reflects the actual weather and the room it stands in.
export const tile = 128
export const border = 2
const face = 128
const rows = 5
export const places = ['outdoors', 'cabin', 'sauna', 'refuge'] as const
export type Place = (typeof places)[number]

const axes: [Vector3, Vector3][] = [
  [new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, -1, 0), new Vector3(0, 0, -1)],
  [new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
  [new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
]
// The view matrix of one face of the cube around a point.
export function faceView(index: number, at: Vector3) {
  const [f, u] = axes[index]
  const r = f.clone().cross(u)
  const m = new Matrix4()
  const e = m.elements
  for (const [row, v] of [r, u, f.clone().multiplyScalar(-1)].entries()) {
    e[row] = v.x
    e[row + 4] = v.y
    e[row + 8] = v.z
    e[row + 12] = -v.dot(at)
  }
  return m
}
const glsl = (v: Vector3) => `vec3(${[v.x, v.y, v.z].map((n) => n.toFixed(1)).join(',')})`

// Filtered importance sampling. Every sample reads the mip level whose texels
// cover its share of the lobe, so forty of them stay free of bright specks.
const filter = `
uniform sampler2D faces;
uniform vec2 corner;
uniform float rough,strength;
uniform int row;
const vec3 F[6]=vec3[6](${axes.map(([f]) => glsl(f)).join(',')});
const vec3 U[6]=vec3[6](${axes.map(([, u]) => glsl(u)).join(',')});
vec3 look(vec3 d,float level){
  vec3 a=abs(d);
  int i=a.x>a.y&&a.x>a.z?(d.x>0.?0:1):a.y>a.z?(d.y>0.?2:3):(d.z>0.?4:5);
  vec3 f=F[i],u=U[i];
  vec2 p=vec2(dot(d,cross(f,u)),dot(d,u))/dot(d,f);
  // Lower levels blend across the seams of the sheet. Stay inside the face.
  float limit=1.-exp2(level)/float(${face});
  p=.5+.5*clamp(p,-limit,limit);
  vec3 c=textureLod(faces,(vec2(i%3,i/3)+p)/vec2(3.,2.),level).rgb;
  return min(c,vec3(14.));
}
vec3 decode(vec2 p){
  // One step past the edge of the octahedron lands on its far side.
  if(abs(p.x)>1.)p=vec2(sign(p.x)*2.-p.x,-p.y);
  if(abs(p.y)>1.)p=vec2(-p.x,sign(p.y)*2.-p.y);
  vec3 d=vec3(p.x,1.-abs(p.x)-abs(p.y),p.y);
  if(d.y<0.)d.xz=(1.-abs(d.zx))*vec2(d.x<0.?-1.:1.,d.z<0.?-1.:1.);
  return normalize(d);
}
vec2 sequence2(int i,int n){
  uint b=uint(i);
  b=(b<<16u)|(b>>16u);
  b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u);
  b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u);
  b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u);
  b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u);
  return vec2((float(i)+.5)/float(n),float(b)*2.3283064365386963e-10);
}
void main(){
  vec3 n=decode((gl_FragCoord.xy-corner-${(tile / 2).toFixed(1)})/${(tile / 2 - border).toFixed(1)});
  vec3 x=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),y=cross(n,x);
  vec3 sum=vec3(0.);
  if(row==0)sum=look(n,0.);
  else if(row<4){
    float a=rough*rough,total=0.;
    for(int i=0;i<40;i++){
      vec2 s=sequence2(i,40);
      float cosine=sqrt((1.-s.x)/(1.+(a*a-1.)*s.x)),sine=sqrt(max(0.,1.-cosine*cosine));
      vec3 h=sine*cos(6.2831853*s.y)*x+sine*sin(6.2831853*s.y)*y+cosine*n;
      vec3 l=2.*dot(n,h)*h-n;
      float nl=dot(n,l);
      if(nl<=0.)continue;
      float d=(cosine*cosine*(a*a-1.)+1.);
      float pdf=a*a/(3.141593*d*d)*.25;
      float level=.5*log2(1./(40.*pdf)/(12.566371/(6.*${face}.*${face}.)))+.6;
      sum+=look(l,clamp(level,0.,5.))*nl;
      total+=nl;
    }
    sum/=max(total,.001);
  }else{
    for(int i=0;i<128;i++){
      vec2 s=sequence2(i,128);
      float r=sqrt(s.x);
      vec3 l=r*cos(6.2831853*s.y)*x+r*sin(6.2831853*s.y)*y+sqrt(1.-s.x)*n;
      sum+=look(l,4.)/128.;
    }
    // Irradiance is stored relative to that of flat, open ground, so snow
    // keeps its calibrated brightness and everything else follows from it.
    float ground=0.;
    for(int i=0;i<24;i++){
      vec2 s=sequence2(i,24);
      float r=sqrt(s.x);
      ground+=dot(look(vec3(r*cos(6.2831853*s.y),sqrt(1.-s.x),r*sin(6.2831853*s.y)),4.),vec3(.2126,.7152,.0722))/24.;
    }
    sum=clamp(sum/max(ground,.0001),vec3(.12),vec3(3.2));
  }
  pixel=vec4(sum,strength);
}
`
export function environment(renderer: Renderer) {
  const faces = new RenderTarget(face * 3, face * 2)
  faces.mipmapped = true
  const atlas = new RenderTarget(tile * places.length, tile * rows, { depthBuffer: false })
  const uniforms = {
    faces: { value: faces.texture },
    corner: { value: new Vector2() },
    rough: { value: 0 },
    strength: { value: 1 },
    row: { value: 0 },
  }
  const develop = new FullScreenQuad(
    new ShaderMaterial({
      uniforms,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: filter,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  )
  const { cabin, sauna } = homes
  // Clear of the lamp, the stove and the furniture.
  const stands = [
    new Vector3(-6, 2.2, 6),
    new Vector3(cabin.x + cabin.door - 0.35, cabin.floor + 1.45, cabin.z + 0.25),
    new Vector3(sauna.x - 0.1, sauna.floor + 1.3, sauna.z + 0.45),
    new Vector3(forestCabin.x, forestCabin.floor + 1.5, forestCabin.z),
  ]
  const probes = new Float32Array(16)
  const visible = new Float32Array(16)
  const shots = [0, 0, 0, 0]
  const projection = new Matrix4().perspective(90, 1, 0.05, 420)
  const spot = new Vector3()
  let step = 0,
    place = 0,
    turn = 0
  // A place is photographed one face at a time, then developed one lobe at
  // a time. The visitor's own place gets three turns out of four.
  function advance(here: number, player: Vector3) {
    if (!step) {
      const missing = shots.indexOf(0)
      place = !shots[here]
        ? here
        : missing >= 0
          ? missing
          : ++turn % 4
            ? here
            : (here + 1 + (((turn / 4) | 0) % 3)) % 4
      // The light of a room far away can wait until somebody comes near.
      if (place && place !== here && shots[place] && Math.hypot(stands[place].x - player.x, stands[place].z - player.z) > 40)
        place = here
      if (!place && !here) stands[0].set(player.x, player.y + 0.5, player.z)
      spot.copy(stands[place])
    }
    if (step < 6) {
      const x = (step % 3) * face,
        y = Math.floor(step / 3) * face
      renderer.photograph(faces, [x, y, face, face], faceView(step, spot), projection, place ? 0b1001 : 0b101)
      if (step === 5) renderer.device.targets.mipmaps(faces)
    } else {
      const row = step - 6
      uniforms.row.value = row
      uniforms.rough.value = row / 4
      uniforms.corner.value.set(place * tile, row * tile)
      uniforms.strength.value = shots[place] ? 0.4 : 1
      const old = renderer.getRenderTarget()
      renderer.setRenderTarget(atlas)
      renderer.screen(develop, [place * tile, row * tile, tile, tile])
      renderer.setRenderTarget(old)
    }
    if (++step === 6 + rows) {
      step = 0
      shots[place]++
      probes.set([spot.x, spot.y, spot.z, 1], place * 4)
    }
  }
  return {
    targets: [faces, atlas],
    queue: () => renderer.queueScreen(develop),
    attach(scene: Scene) {
      Object.assign(scene.lighting.uniforms, {
        environment: { value: atlas.texture },
        probes: { value: visible },
      })
    },
    // Called after a frame, with the scene it has just collected.
    update(here: Place, player: Vector3, dt: number, fine: boolean) {
      const index = places.indexOf(here)
      // Fill in quickly at the start. Later one small step per frame is enough.
      const steps = !shots[index] ? 3 : 1
      if (fine || !shots[index]) for (let i = 0; i < steps; i++) advance(index, player)
      for (let i = 0; i < 16; i++) {
        const fade = i % 4 === 3 ? Math.min(1, dt * 2.5) : 1
        visible[i] += (probes[i] - visible[i]) * fade
      }
    },
  }
}
