import { Vector3, type Node3D } from '../engine/index.ts'
import { clamp } from '../grounds.ts'
import type { XZ } from '../region.ts'

// Store impacts in world space so the rings stay behind the boat.
// Zero amplitudes mark unused slots. A single uniform upload serves
// rowing, swimming and filling the pail.
export class Ripples {
  values = new Float32Array(8 * 4)
  private head = 0
  private wet = [false, false]
  private dipped = false
  private filling = false
  private lastBreath = 0
  private tip = new Vector3()
  add(x: number, z: number, t: number, strength: number) {
    this.values.set([x, z, t, strength], 4 * this.head)
    this.head = (this.head + 1) % 8
  }
  update(t: number, oars: readonly Node3D[], speed: number, swimmer: XZ | boolean, filling: boolean) {
    const swimming = !!swimmer
    const [sx, sz] = typeof swimmer === 'object' ? swimmer : [-6.21, -12.68]
    for (let i = 0; i < oars.length; i++) {
      const point = oars[i].localToWorld(this.tip.set(i ? 1.54 : -1.54, 0, 0))
      const wet = point.y < 0.016 && speed > 0.1
      if (this.wet[i] !== wet && speed > 0.1) {
        this.add(point.x, point.z, t, clamp(speed, 0, 1) * (wet ? 0.95 : 0.54))
      }
      this.wet[i] = wet
    }
    if (swimming !== this.dipped || (swimming && t - this.lastBreath > 1.44)) {
      this.add(sx, sz, t, swimming === this.dipped ? 0.42 : 1.7)
      this.lastBreath = t
    }
    this.dipped = swimming
    if (filling !== this.filling) this.add(-9.78, -10.48, t, filling ? 0.69 : 0.38)
    this.filling = filling
  }
}

export const wakeShader = `
uniform vec4 rings[8];
// A packet of dispersing capillary waves. The envelope moves outwards,
// tilting the reflection in the radial direction, also when viewed side-on.
vec3 wavePacket(vec2 p,float t){
  vec3 total=vec3(0.);
  for(int i=0;i<8;i++){
    vec4 event=rings[i];
    float age=t-event.z;
    if(event.w<=0.||age>2.25||age<0.)continue;
    vec2 delta=p-event.xy;
    float radius=length(delta)*(1.+.09*(noise(p*2.6+event.xy)-.5));
    float front=radius-(.056+age*(1.45-.19*age));
    if(abs(front)>.67)continue;
    float phase=front*(39.-age*6.)-age*5.+.83*(noise(p*7.+age*.31)-.5);
    float envelope=event.w*exp(-age*1.41-front*front*(front>0.?38.:14.))*smoothstep(0.,.065,age)*(1.-smoothstep(1.43,2.25,age));
    total.xy+=delta/max(.045,radius)*(sin(phase)+.18*sin(phase*1.83))*envelope;
    total.z+=envelope*pow(max(0.,cos(phase)),4.)*.6*smoothstep(.3,.75,noise(p*5.3+age));
  }
  return total;
}
vec3 lanternTrail(vec3 ray,vec3 point,vec3 origin){
  vec3 d=point-origin;
  float len=length(d);
  vec3 dir=d/len;
  vec3 delta=(ray-dir)*vec3(1.25,.37,1.25);
  float curve=dot(delta,delta);
  float spread=exp(-curve*85.);
  float glitter=exp(-curve*860.);
  return vec3(1.,.388,.076)*(.42*spread+2.9*glitter)/(1.+.27*len*len);
}
`
