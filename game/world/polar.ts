import { lodging } from './lodging.ts'
import { island, offing } from '../region.ts'
import {
  BackSide,
  BufferAttribute,
  Geometry,
  LakeMirror,
  Mesh,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector2,
  Vector4,
} from '../engine/index.ts'
import { Ripples, wakeShader } from './ripples.ts'
import { iceFloes } from './floes.ts'
import { half, random, sequence } from './kit.ts'
import type { Weather } from '../weather.ts'
import { homes, type Point } from '../grounds.ts'
import { skyWheel } from './stars.ts'

const field = `
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}`
// Position shared by the lunar disc and the glitter on open water.
export const lunarAxis = [-0.12522, 0.21823, -0.96782] as const
const moon = `
const vec3 moonAxis=vec3(${lunarAxis.join(',')});
`
export function heavens(scene: Scene, sky: Texture) {
  const clock = { value: 0 },
    activity = { value: 1 },
    storm = { value: new Vector2() },
    cover = { value: 0 }
  const daylight = { value: new Vector4(0, 0, 0, 0) }
  const lakeWind = { value: 0 }
  const climate = { value: new Vector4() }
  const dome = new Mesh(
    new SphereGeometry(285, 64, 32),
    new ShaderMaterial({
      uniforms: { sky: { value: sky }, turn: skyWheel, time: clock, activity, storm, cover, daylight, climate },
      side: BackSide,
      depthWrite: false,
      vertexShader: `out vec3 dir;
      void main(){
        // The dome travels with the eye. Fixed to the yard, its far side
        // would leave the view range of somebody in the village.
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
      fragmentShader:
        field +
        moon +
        `
      uniform sampler2D sky;
      uniform mat4 turn;
      uniform float time,activity,cover;
      // How far the arc has broken up, and the head start of its curtains.
      uniform vec2 storm;
      uniform vec4 daylight,climate,haze;
      in vec3 dir;
      vec3 groundAir(){return haze.rgb;}
      // Angularly stable points. The filter radius tracks a pixel in the current
      // projection, including the lower-resolution view reflected in the lake.
      vec3 stars(vec2 uv,float spacing,float density){
        vec2 p=uv*spacing;
        vec2 cell=floor(p);
        float lum=hash(cell+21.6);
        vec2 offset=.18+.64*vec2(hash(cell-5.12),hash(cell+7.91));
        vec2 v=fract(p)-offset;
        float px=max(length(dFdx(p)),length(dFdy(p)));
        float radius=.00056*spacing*(.69+.58*lum);
        float r2=radius*radius+.63*px*px;
        float r=dot(v,v)/r2;
        float intensity=pow(max(0.,(lum+density-1.)/density),2.5);
        float core=exp(-1.28*r)*radius*radius/r2;
        float halo=.043*exp(-r*.084)*intensity;
        vec3 color=mix(vec3(.53,.75,1.),vec3(1.,.865,.663),hash(cell+54.3));
        return color*intensity*(core+halo);
      }
      float vapour(vec2 p){
        mat2 turn=mat2(1.63,1.28,-1.28,1.63);
        float sum=0.;
        float amp=.53;
        for(int i=0;i<5;i++){
          sum+=amp*noise(p);
          p=turn*p+vec2(36.4,13.9);
          amp*=.49;
        }
        return sum;
      }
      vec3 nightSky(vec3 d,float el){
        // A stereographic map avoids a pinched grid of stars overhead.
        // It turns with the named stars around the celestial pole.
        vec3 e=(vec4(d,0.)*turn).xyz;
        vec2 dome=e.xy/(1.05+e.z);
        float dust=vapour(dome*19.2);
        float galactic=dot(e,vec3(-.8676,-.1981,.456))+.132*(dust-.53);
        float band=exp(-abs(galactic)*8.);
        vec3 cloud=vec3(.03,.037,.074)*band*smoothstep(.26,.84,dust);
        vec3 points=stars(dome,78.,.059)*1.9+
                    stars(dome+13.84,183.,.104)*.44+
                    stars(dome-2.1,338.,.15)*(.054+band*.24);
        return (points+cloud)*smoothstep(.091,.394,el);
      }
      // An auroral arc is a thin sheet of light, a hundred kilometres up and
      // hundreds long. March the view ray through that layer. The sheet
      // follows a warped line across the ground, so its folds, the pale
      // lower hem and the converging rays all follow from perspective.
      // The field lines lean, so an edge seen along a fold is never plumb.
      vec2 lean(vec2 q,float a){return q*(1.+a)+vec2(.26,-.34)*a;}
      vec2 fold(vec2 q,float t){
        q.x+=1.22*sin(q.y*1.33+t*1.1+.6)+.21*sin(q.y*3.1-t*1.9);
        q.y+=.62*sin(q.x*.83-t*.8+.4)+.19*sin(q.x*2.05+t*1.4)+.045*sin(q.x*5.1-t*2.3);
        return q;
      }
      // Mean of a thin sech^2 sheet between two samples. Integrating it
      // keeps the ribbon smooth where one step is longer than its width.
      float crossing(float a,float b,float w){
        float span=b-a;
        if(abs(span)<.02*w){a=1./cosh(min(1.2*abs(a)/w,20.));return a*a;}
        return w*.8333*(tanh(1.2*b/w)-tanh(1.2*a/w))/span;
      }
      vec3 aurora(vec3 d){
        if(d.y<.07)return vec3(0.);
        float t=(time+storm.y)*.021;
        float wild=storm.x;
        const int steps=40;
        float dh=1.1/float(steps);
        vec2 flat2=d.xz/d.y;
        float px=length(fwidth(flat2));
        vec3 sum=vec3(0.);
        vec2 q0=fold(flat2,t);
        vec2 m0=vec2(q0.y+3.05-.2*q0.x,q0.y+5.6+.3*q0.x);
        // In an outburst two more curtains hang overhead and in the south.
        vec2 far0=vec2(q0.y+.35+.45*q0.x,q0.y-2.3-.25*q0.x);
        for(int i=0;i<steps;i++){
          vec2 q1=fold(lean(flat2,float(i+1)*dh),t);
          vec2 far1=vec2(q1.y+.35+.45*q1.x,q1.y-2.3-.25*q1.x);
          vec2 m1=vec2(q1.y+3.05-.2*q1.x,q1.y+5.6+.3*q1.x);
          float sheet=2.1*crossing(m0.x,m1.x,.062);
          float second=(.42+1.5*wild)*crossing(m0.y,m1.y,.13);
          float third=0.,fourth=0.;
          if(wild>.01){
            third=1.5*wild*crossing(far0.x,far1.x,.075);
            fourth=1.2*wild*crossing(far0.y,far1.y,.11);
          }
          float centre=m0.x+m1.x;
          float veil=(.04+.05*wild)/(1.+(1.1-.8*wild)*centre*centre);
          float extra=max(third,fourth);
          if(sheet+second+third+fourth+veil>.002){
            // Shade the ribbon where the ray meets it, not at the step.
            // Rays run through the full thickness of the sheet. Neighbouring
            // steps extrapolate to the same centre line, or the curtain
            // would show each step of the march as a faint layer.
            vec3 way=second>sheet?vec3(m0.y,m1.y,.13):vec3(m0.x,m1.x,.062);
            if(extra>max(sheet,second))way=third>fourth?vec3(far0.x,far1.x,.075):vec3(far0.y,far1.y,.11);
            float gap=way.y-way.x;
            float s=clamp(-way.x/(abs(gap)>1e-4?gap:1e-4),-1.,2.);
            s=mix(.5,s,smoothstep(.3,1.2,abs(gap)/way.z));
            float a=(float(i)+s)*dh;
            vec2 q=fold(lean(flat2,a),t);
            float lively=noise(vec2(q.x*.83-t*.9,t*.7+3.));
            float fine=1.-smoothstep(.01,.05,px);
            float rays=mix(.5,noise(vec2(q.x*9.+t*2.,t*2.6)),.62)+(noise(vec2(q.x*25.-t*3.,t*3.1))-.5)*.4*fine;
            // Looking along a fold, many rays overlap into an even glow.
            rays=mix(rays,smoothstep(.2,.8,rays),wild*.8);
            rays=mix(.5,rays,smoothstep(.7-.3*wild,2.6-1.2*wild,abs(gap)/way.z));
            float striped=smoothstep(.42,.76,noise(vec2(q.x*.71+7.,t*.5)));
            striped=mix(striped,.35+.65*smoothstep(.3,.6,noise(vec2(q.x*1.7+3.,t*.9))),wild*.9);
            float hem=smoothstep(0.,.06,a);
            float height=mix(8.,2.7,striped*rays);
            float column=hem*exp(-a*height)*mix(1.,.3+2.3*rays*rays,striped*.8);
            float strength=(sheet+second+third+fourth)*(.16+2.1*lively*lively+.8*wild*smoothstep(.12,.6,noise(vec2(q.x*2.3+t*3.,t*2.1+9.))))*column+veil*exp(-(float(i)+.5)*dh*3.)*(.35+.65*lively);
            vec3 tone=mix(vec3(.22,1.,.42),vec3(.12,.62,.52),smoothstep(.12,.6,a));
            tone=mix(tone,vec3(.4,.2,.5),smoothstep(.45,1.1,a)*.6*striped);
            // Fast electrons reach the nitrogen below: a rose hem on green.
            tone=mix(tone,vec3(1.25,.3,.62),min(1.,1.25*wild)*(1.-smoothstep(.03,.13,a))*smoothstep(.34,.72,noise(vec2(q.x*1.9-t*4.,t*1.7+5.))+.25*rays));
            tone=mix(tone,vec3(.62,.16,.34),wild*smoothstep(.5,1.,a)*.6);
            sum+=tone*strength;
          }
          m0=m1;
          far0=far1;
        }
        return sum*dh*2.6*pow(min(1./d.y,4.),.42)*smoothstep(.07,.2,d.y);
      }
      // Fells and forest on the horizon. They take their light from the sky
      // behind them, so dusk, noon and an approaching front all agree.
      float crest(vec2 n,float f,float seed){
        return noise(n*f+seed)*.61+noise(n*f*2.31+seed*1.7)*.27+noise(n*f*5.3-seed)*.12;
      }
      // Value noise that closes on itself around the compass.
      float ring(float turn,float y,float cells){
        vec2 p=vec2(turn*cells,y),i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        float l=mod(i.x,cells),r=mod(i.x+1.,cells);
        return mix(mix(hash(vec2(l,i.y)),hash(vec2(r,i.y)),f.x),mix(hash(vec2(l,i.y+1.)),hash(vec2(r,i.y+1.)),f.x),f.y);
      }
      vec3 fells(vec3 d,float el,vec3 air,float veil){
        float turn=atan(d.x,-d.z)/6.2831853+.5;
        vec2 n=normalize(d.xz+vec2(1e-5));
        float px=max(fwidth(el),1e-4);
        vec3 c=air;
        vec3 glow=air+vec3(.012,.02,.034);
        for(int i=0;i<3;i++){
          float k=float(i);
          float r=smoothstep(.3,.72,crest(n,1.9+1.1*k,11.3+7.9*k));
          float top=(i==0?.02+.1*r:i==1?.012+.062*r:.004+.022*r);
          // Single crowns only where they are wider than a pixel.
          float fuzz=(noise(n*(240.+150.*k))-.5)*.0016+(noise(n*(610.+260.*k))-.5)*.0013;
          top+=fuzz*(1.-smoothstep(.0011,.003,px))*(i==0?.35:1.);
          float cover=smoothstep(-px*.7,px*.7,top-el);
          if(cover<=0.)continue;
          float patches=ring(turn,el*64.+k*9.,130.+40.*k)*.5+ring(turn,el*190.,411.+90.*k)*.3+ring(turn,el*620.,1310.)*.2;
          // Bald, wind-packed summits rise above the last birches.
          float bald=i==2?0.:smoothstep(.022,.066,el+.03*(patches-.5));
          float mire=smoothstep(.56,.9,patches)*.3;
          float slope=.8+.4*ring(turn+el*.35,3.+k,57.);
          vec3 wood=glow*vec3(.3,.31,.36);
          vec3 snowy=glow*vec3(.7,.79,.93)*slope;
          vec3 rock=mix(wood,snowy,max(bald*.88,mire));
          float haze=clamp((i==0?.5:i==1?.33:.16)+.18*exp(-max(el,0.)*90.)+veil,0.,1.);
          c=mix(c,mix(rock,air,haze),cover);
        }
        return c;
      }
      vec3 lunar(vec3 d, vec3 skyColor) {
        vec3 axis=normalize(moonAxis);
        float radius=.014;
        float offset=distance(d,axis);
        float edge=max(.0001,fwidth(offset)*.7);
        float haze=offset/.091;
        vec3 silver=vec3(1.,.902,.723);
        // Forward scatter is concentrated around the disc. Ice crystals
        // make a very faint, irregular lunar corona with a warmer outer rim.
        float halo=offset+dot(d.xz,vec2(.00085,-.00047));
        skyColor+=vec3(.06,.087,.126)*exp(-haze*1.15)
                  +silver*(.261*exp(-offset*49.)+.012*exp(-pow((halo-.066)*52.,2.)))
                  ;
        if(offset<radius+edge){
          vec3 x=normalize(cross(axis,vec3(0.,1.,0.))), y=cross(x,axis);
          vec2 p=vec2(dot(d,x),dot(d,y))/radius;
          vec3 normal=vec3(p,sqrt(max(0.,1.-dot(p,p))));
          float sun=dot(normal,normalize(vec3(.77,.48,.54)));
          float maria=vapour(p*3.+normal.z*2.5);
          float dust=noise(p*46.);
          float reflectance=.62+.36*smoothstep(.35,.59,maria)+.071*dust;
          vec3 albedo=silver*reflectance*(.96+max(0.,sun)*2.56);
          vec3 sphere=mix(skyColor*.65+vec3(.017),albedo,smoothstep(-.065,.073,sun));
          skyColor=mix(sphere,skyColor,smoothstep(radius-edge,radius+edge,offset));
        }
        return skyColor;
      }
      void main(){
        vec3 d=normalize(dir);
        float a=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.));
        // The painted hills at the foot of the picture stay out of frame.
        vec2 coord=vec2(.5+a/3.141593,max(.094,.017+el*.87));
        // Due south the angle leaps by a full turn. Taken for a slope, the leap
        // would draw a dark line up the sky.
        vec2 across=dFdx(coord),down=dFdy(coord);
        across.x-=2.*round(across.x*.5);
        down.x-=2.*round(down.x*.5);
        // Blur the lowest rows, or single pixels of cloud would run down
        // to the horizon as vertical streaks.
        vec3 base=mix(textureLod(sky,vec2(coord.x,.15),6.5).rgb,textureGrad(sky,coord,across,down).rgb,smoothstep(.1,.19,coord.y));
        base=mix(base,vec3(.002,.008,.037),smoothstep(.74,1.,coord.y));
        base=mix(vec3(dot(base,vec3(.21,.71,.08))),base,.56)*vec3(.49,.52,.6)+vec3(.001,.004,.009);
        base*=1.-.46*smoothstep(.075,.51,el);
        base+=vec3(.07,.03,.016)*exp(-abs(el-.02)*15.)*max(0.,cos(a+.48));
        base+=nightSky(d,el)*(1.-daylight.x);
        base=lunar(d,base);
        base*=1.-.54*daylight.z;
        // Wind-sheared high cloud, low on the horizon, picks up the last rose light.
        vec2 wind=d.xz/(.20+max(el,0.));
        float haze=vapour(wind*vec2(2.1,4.7)-vec2(climate.x*.0026,0.));
        float cloud=smoothstep(.49,.856,haze)*smoothstep(.04,.128,el)*(1.-smoothstep(.13,.47,el));
        base+=vec3(.047,.035,.046)*cloud;
        base+=aurora(d)*activity*(1.-daylight.x);
        // Low stratocumulus moves faster than the high ice veil. Backlighting
        // from the aurora colours the windward edges through thin sections.
        vec2 lower=wind*vec2(2.41,3.66)-vec2(climate.x*.017,climate.x*.003);
        float mass=vapour(lower+1.21*haze);
        // Thin cirrus passes between the observer and the aurora.
        // A second density sample on the light-facing slope keeps lit edges
        // attached to the same moving structure as the shadowed underside.
        float night=1.-smoothstep(.45,.88,cover);
        float heightBand=smoothstep(.012,.084,el)*(1.-smoothstep(.23,.58,el));
        if(heightBand*night>.001){
          vec2 layer=lower*vec2(.93,2.17)+vec2(.42*haze,1.88*mass);
          float wisps=noise(layer*3.1+vec2(.0,.8*haze))*.26
                    +noise(layer*vec2(7.3,13.1))*.093;
          float opticalDepth=mass+.29*haze+wisps;
          float opacity=smoothstep(.776,1.087,opticalDepth)*heightBand*night;
          vec2 approach=normalize(moonAxis.xz-d.xz+vec2(.0001));
          float bank=noise(layer*3.1+vec2(.0,.8*haze)+approach*.34);
          float rim=smoothstep(.026,.196,opticalDepth-(mass+.29*haze+bank*.26+.06));
          float angle=max(0.,dot(normalize(moonAxis),d));
          float lunarPower=pow(angle,29.);
          vec3 ice=vec3(.012,.025,.052)+base*.162;
          ice+=vec3(.093,.127,.155)*(.29+1.63*rim)*lunarPower;
          ice+=vec3(.102,.049,.034)*exp(-abs(el-.045)*13.);
          float veil=.57*opacity*(1.-smoothstep(.9986,.99995,angle)*.72);
          base=mix(base,ice,veil);
        }
        // At midday in the polar night the sun stays below the southern
        // horizon. Violet in the north, long bands of peach towards the sun.
        vec3 south=vec3(-sin(daylight.w),0.,cos(daylight.w));
        float lit=max(0.,dot(d,south));
        float dawn=daylight.x,rose=daylight.y;
        float rays=pow(lit,24.)*exp(-abs(el)*5.);
        vec3 twilight=mix(vec3(.77,.612,.564),vec3(.108,.285,.582),smoothstep(-.045,.43,el));
        // Opposite the sun the shadow of the earth lies blue on the horizon,
        // below the rose belt.
        float away=smoothstep(.35,-.5,dot(d,south));
        twilight=mix(twilight,vec3(.33,.43,.6),away*.86*(1.-smoothstep(.0,.15,el)));
        twilight+=vec3(.1,.02,.02)*away*exp(-pow((el-.2)*9.,2.));
        twilight+=vec3(.302,.161,.078)*lit*exp(-abs(el)*9.);
        twilight=mix(twilight,vec3(.025,.115,.292),smoothstep(.39,1.45,el));
        twilight+=vec3(.21,.135,.108)*cloud+vec3(.47,.226,.09)*rays;
        base=mix(base,twilight,dawn);
        base+=rose*vec3(.73,.225,.084)*(.32+.68*lit)*exp(-abs(el-.047)*9.)*(.33+.9*haze);
        // A short meteor train across the northern sky on clear nights.
        float streak=mod(time+122.,197.);
        if(streak<1.3&&d.z<0.){
          vec2 path=vec2(a+.73,el-.64);
          float along=dot(path,vec2(.8944,-.4472));
          float side=dot(path,vec2(.4472,.8944));
          float tail=streak*.52-along;
          float visibility=smoothstep(0.,.06,along)*(1.-smoothstep(.37,.54,along));
          float width=max(.00081,fwidth(el)*.57);
          base+=vec3(1.04,1.46,1.65)*visibility*exp(-abs(side)/width)
            *exp(-abs(tail)*(tail<0.?400.:14.))*(1.-dawn)*(1.-cover);
        }
        // The western sky closes first. When the front passes, light
        // returns on that side while the east still carries the snow band.
        float overcast=clamp(cover-climate.y*(.62*d.x+.12*d.z),0.,1.);
        float solid=smoothstep(.79-overcast*.49,1.14-overcast*.56,mass+.18*haze);
        float sheet=smoothstep(.13,1.,overcast);
        // A closed snow sky lets neither stars nor blue through.
        float shut=smoothstep(.72,.97,overcast);
        solid=mix(solid,.84+.16*solid,shut);
        float extinction=mix(sheet*(.21+.71*solid),1.,shut);
        vec3 mist=mix(vec3(.066,.107,.189),vec3(.15,.225,.31),1.-solid);
        mist+=base*.205*(1.-solid)*(1.-shut)+vec3(.085,.038,.018)*exp(-abs(el)*5.);
        mist+=dawn*vec3(.25,.27,.286)+rose*.12*vec3(1.,.48,.24);
        base=mix(base,mist,extinction);
        base=mix(base,vec3(.125,.212,.321),sheet*.71*exp(-abs(el)*4.5));
        // The same falling snow that hides the far shore hides the fells behind it.
        float murk=1.-exp(-pow(cover*cover*10.5,2.));
        if(el<.13)base=fells(d,el,base,max(sheet*.8,murk));
        // Forest, water and cloud base dissolve into one and the same grey.
        base=mix(base,groundAir(),murk*(1.-smoothstep(.02,.34,el)));
        pixel=vec4(base,1.);
        /*display*/
      }`,
    }),
  )
  // Fill only uncovered pixels after the opaque landscape and water.
  dome.renderOrder = 6
  dome.frustumCulled = false
  scene.add(dome)

  const disturbances = new Ripples()
  const boat = { value: new Vector4(-10.25, -12.74, 0, 0) }
  scene.add(iceFloes(field, climate, daylight, boat))
  const water = new LakeMirror(new PlaneGeometry(370, 260), {
    textureWidth: 1280,
    textureHeight: 720,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        color: { value: null },
        time: { value: 0 },
        boat,
        climate,
        rings: { value: disturbances.values },
      },
      vertexShader: `uniform mat4 textureMatrix;
      out vec4 proj;out vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        proj=textureMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:
        field +
        moon +
        wakeShader +
        `
      uniform bool reflections;
      uniform sampler2D tDiffuse;uniform vec4 boat,climate;uniform float cover,lakeWind; uniform vec4 daylight,haze;
      uniform float time;
      in vec4 proj;in vec3 world;
      void main(){
        vec2 p=world.xz;
        vec3 v=normalize(cameraPosition-world);
        // Several oblique capillary wave trains and a pair of diverging bow waves.
        vec2 off=p-boat.xy;
        float a=boat.z;
        off=mat2(cos(a),sin(a),-sin(a),cos(a))*off;
        float radial=length(off*vec2(1.,.43));
        float wake=(abs(off.x)-.668-(off.y+.7)*.32);
        float ripple=sin(21.*radial-3.4*time)*.125*exp(-abs(radial-.657)*3.);
        float wash=boat.w*exp(-abs(wake)*2.16)*smoothstep(-1.31,.21,off.y)*(1.-smoothstep(1.,7.,off.y));
        ripple+=wash*.67*sin(wake*18.-time*4.);
        float d=length(cameraPosition-world);
        float nearWave=1.-smoothstep(3.,23.,d);
        vec2 k=p*vec2(1.31,4.65);
        float wind=noise(p*.418+time*.218);
        // Close by, short ripples cross each other. Only distance and the low
        // angle draw them out into parallel lines.
        float close=1.-smoothstep(8.,42.,d);
        vec2 q=mat2(.883,.469,-.469,.883)*p,q2=mat2(.755,-.656,.656,.755)*p;
        float n=mix(noise(k+vec2(time*.23,time*.44)),noise(q*vec2(1.7,2.9)+vec2(time*.23,time*.44)),close)-.5;
        n+=.55*(mix(noise(k*2.47-vec2(.17,.67)*time),noise(q2*vec2(4.1,6.6)-vec2(.17,.67)*time),close)-.5);
        n+=.47*(mix(noise(k*vec2(6.3,5.8)+time*.62),noise(q*vec2(12.,17.)+time*.62),close)-.5)*(.41+nearWave);
        // Calm patches lie like glass between the breaths of wind.
        n*=.38+.8*smoothstep(.3,.68,noise(p*vec2(.05,.085)+time*.013));
        n+=.077*sin(p.x*5.+p.y*17.+time*2.44+wind*9.3);
        // The finest chop only roughens the surface. Were it to bend the
        // mirror image as well, trees would fold into marbled loops.
        float smoothN=n;
        n+=.059*sin(p.y*37.-p.x*8.-time*2.7+wind*11.8)*nearWave;
        n+=.127*(noise(vec2(31.,52.)*q2+time*1.37)-.5)*nearWave;
        // Two crossing swell trains travel at different phase speeds.
        float swell=sin(dot(p,vec2(1.1,3.4))+time*2.85)+.47*sin(dot(p,vec2(3.86,-1.2))-time*3.3);
        float force=.685+wind*.47+lakeWind*.19;
        smoothN=smoothN*force+swell*.059*lakeWind+ripple;
        n=n*force+swell*.059*lakeWind+ripple;
        float lateral=noise(k*vec2(2.42,1.43)+time*.52)-.5;
        vec3 waves=vec3(0.);
        if(d<12. || length(off)<6.)waves=wavePacket(p,time);
        vec2 uv=proj.xy/proj.w;
        // Wind-aligned wavelets and the wakes share one reflection normal.
        vec3 normal=normalize(vec3(.027*lateral+.086*waves.x,1.,.156*n+.086*waves.y));
        vec2 refractUV=vec2(.0045*lateral,mix(.044,.013,nearWave)*smoothN)+waves.xy*.029;
        uv+=clamp(refractUV*(.57+v.y),vec2(-.093),vec2(.093));
        // Filter the stretched reflection vertically along each capillary
        // wave. Keep a narrow horizontal footprint for slender silhouettes.
        vec2 ts=vec2(textureSize(tDiffuse,0));
        float slope=length(vec2(dFdx(uv.y),dFdy(uv.y)))*ts.y;
        float lod=clamp(log2(1.+slope*.31),.0,3.2);
        vec2 ext=vec2(.13,1.)*min(.008,slope*.31/ts.y);
        vec3 c=textureLod(tDiffuse,uv,lod).rgb*.50+
          .25*(textureLod(tDiffuse,uv-ext,lod).rgb+textureLod(tDiffuse,uv+ext,lod).rgb);
        vec3 ray=reflect(-v,normal);
        vec3 diff=ray-normalize(moonAxis);
        float glow=exp(-365.*dot(diff,diff));
        float spark=exp(-1750.*dot(diff,diff));
        c+=vec3(.88,.865,.72)*(.14*glow+.83*spark)*(1.-cover)*(1.-daylight.x);
        // Stretched highlights from both lanterns on the dock.
        if(abs(p.x+8.2)<10.&&abs(p.y+14.)<11.){
          c+=1.7*(lanternTrail(ray,vec3(-7.2,1.136,-14.),world)
            +lanternTrail(ray,vec3(-9.2,1.136,-14.),world));
        }
        // Schlick for water: two per cent straight down, a mirror at the horizon.
        float fresnel=.02+.98*pow(1.-clamp(dot(v,normal),0.,1.),5.);
        // Peat stains Inari's water. By day the deep parts look slate, not navy.
        c=mix(c,vec3(dot(c,vec3(.21,.71,.08)))*vec3(.97,1.,1.06),.5*daylight.x);
        vec3 diffuse=mix(vec3(.003,.019,.041),vec3(.016,.023,.029),daylight.x)*(1.+.57*n);
        vec3 foam=vec3(.16,.29,.34)*(.58*wash+cover*cover*.2)*smoothstep(.61,1.12,n)*(.34+.66*noise(p*45.+time*.38));
        diffuse=mix(diffuse,vec3(.095,.157,.244),cover*cover*smoothstep(2.,38.,d)*.72);
        vec3 result=diffuse+fresnel*(reflections?c:vec3(.033,.066,.111))+foam+vec3(.028,.054,.077)*waves.z;
        // A ragged shelf of milk-blue shore ice with a translucent leading lip.
        if(p.y>-35. || length(p-vec2(-8.2,${island.z.toFixed(1)}))<16.){
          float outer=-10.-19.*exp(-pow(abs(p.x+47.)/14.,2.))+9.*exp(-pow(abs(p.x-49.)/15.,2.))
                     -10.*exp(-pow(abs(p.x-76.)/11.,2.))+2.1*sin(p.x*.14);
          float bank=mix(-9.55+max(0.,-p.x-5.)*.6,outer,smoothstep(14.,35.,abs(p.x)))+sin(.6*p.x)*.46+sin(.18*p.x);
          vec2 skerry=p+vec2(0.,${offing.toFixed(1)});
          float island=length((skerry-vec2(-8.2,-61.))/vec2(13.,10.))+.024*sin(dot(skerry,vec2(.79,.42)))+.031*sin(dot(skerry,vec2(.39,-.73)));
          float depth=min(bank-p.y,(island-.9)*10.);
          float edgeNoise=noise(p*3.54)+.26*noise(p*13.93)+.091*noise(p*61.);
          // Fast ice grows into sheltered coves but stays narrow beside
          // both piers and the island landing. Active oars break the rim.
          float channel=smoothstep(1.37,3.83,min(abs(p.x+8.2),abs(p.x-49.)));
          float lee=1.-smoothstep(4.,15.,abs(p.x-49.));
          float freeze=climate.z*channel;
          float shelf=.09+freeze*(.73+.43*lee);
          float edge=shelf+.45*edgeNoise-depth-.22*waves.z;
          float slush=smoothstep(-.044,.014,edge);
          // The wind lays snow over black ice in long tongues. It comes off
          // the bank as a closed blanket and tears into streaks further out.
          vec2 gale=vec2(p.x*.83+p.y*.56,p.y*.83-p.x*.56);
          gale+=vec2(.9,.34)*(noise(p*.37)-.5);
          float tongue=noise(gale*vec2(.31,1.27))*.56+noise(gale*vec2(.93,3.9)+7.)*.29+noise(gale*vec2(3.1,9.7))*.15;
          float inland=smoothstep(.1,.95+.5*freeze,edge);
          float seamless=fwidth(tongue)+.012;
          float broken=smoothstep(.5-seamless,.6+seamless,tongue+.44*inland-.1);
          float thinSnow=smoothstep(.3,.6,tongue+.4*inland-.06)*.34;
          float lightIce=smoothstep(.012,.215,edge);
          // Black ice shows the peat-dark water, milky where it froze wet.
          vec3 ice=mix(vec3(.035,.078,.116),vec3(.13,.2,.275),.35*lightIce+.5*noise(p*vec2(.8,1.1)+3.));
          float bubbles=smoothstep(.74,.9,noise(p*21.))*smoothstep(.5,.7,noise(p*1.7+11.));
          ice+=vec3(.09,.12,.14)*bubbles;
          ice+=vec3(.137,.195,.214)*exp(-abs(edge)*48.);
          float grit=noise(p*92.);
          // A few long cracks cross the sheet, with short branches.
          vec2 bend=p+.55*vec2(noise(p*.9)-.5,noise(p*.9+17.)-.5)+.07*vec2(noise(p*6.)-.5,noise(p*6.+5.)-.5);
          float first=abs(fract(dot(bend,vec2(.21,.13))+.17)-.5);
          float second=abs(fract(dot(bend,vec2(-.17,.29))+.4)-.5)+.5*smoothstep(.45,.6,noise(p*.31+4.));
          float vein=min(first*4.,second*3.);
          float width=max(.004,fwidth(vein));
          float cracks=(1.-smoothstep(.004,.012+width,vein))*min(1.,.02/width);
          ice+=vec3(.2,.26,.3)*cracks*smoothstep(.04,.15,edge);
          ice+=fresnel*(reflections?c:vec3(.033,.066,.111))*.7;
          ice+=vec3(.05,.052,.055)*daylight.x;
          vec3 powder=(vec3(.3,.41,.575)+vec3(.115,.11,.12)*daylight.x)*(.82+.24*grit+.1*noise(gale*vec2(2.1,7.)));
          ice=mix(ice,powder,max(broken,thinSnow));
          result=mix(result,ice+result*.06,slush*.94);
          if(depth>.28&&depth<3.45&&channel>.01){
            vec2 pos=(p+vec2(.084*sin(climate.x*.21+p.y),.07*sin(climate.x*.32+p.x)))*1.14;
            vec2 id=floor(pos);
            vec2 part=fract(pos)-.5;
            float seed=hash(id);
            float bias=seed*5.6+sin(.53*climate.x+seed*102.)*.15;
            part=mat2(cos(bias),-sin(bias),sin(bias),cos(bias))*part;
            float bound=max(abs(part.y)*1.36,max(abs(part.x),dot(abs(part),vec2(.87,.71))));
            float contour=mix(bound,length(part*vec2(1.,1.+.7*fract(seed*7.3)))*1.13,.45)-.13-.3*seed*seed+.17*noise(p*3.7)+.05*noise(p*14.);
            float patchiness=smoothstep(.52-.19*freeze,.85,seed)*(1.-smoothstep(.88,2.04+1.34*freeze,depth));
            patchiness*=channel*(1.-slush)*(.22+.66*freeze)*smoothstep(.86,1.42,radial);
            float width=max(fwidth(contour),.003);
            float floe=patchiness*(1.-smoothstep(-width,width,contour));
            vec3 crust=mix(vec3(.12,.18,.25),powder,smoothstep(.02,.2,-contour+.1*noise(p*7.)))+result*.12;
            result=mix(result,crust,floe);
            result+=vec3(.05,.066,.075)*patchiness*exp(-abs(contour)*42.);
          }
        }
        // Distant water sinks into the same air as the shore behind it.
        result=mix(haze.rgb,result,exp(-haze.w*haze.w*d*d));
        pixel=vec4(result,1.);
        /*display*/
      }`,
    },
  })
  // Layer 0 is shared scenery, 1 near details, 2 the lower detail reflection forest.
  const reflection = water.getReflectionCamera()
  reflection.layers.set(0)
  reflection.layers.enable(2)
  water.margin = 0.105
  water.renderOrder = 5
  water.rotation.x = -half
  water.position.z = -100.5
  scene.add(water)
  const waterMat = water.material as ShaderMaterial
  waterMat.uniforms.reflections = water.reflections
  waterMat.uniforms.time = clock
  waterMat.uniforms.cover = cover
  waterMat.uniforms.lakeWind = lakeWind
  waterMat.uniforms.daylight = daylight
  waterMat.uniforms.boat = boat
  const snowGeo = new Geometry()
  // One part falls in the distance and only shows in dense snow. The last
  // part joins the flakes around the walker when a storm drives them.
  const flakes = new Float32Array(37200 * 3)
  const more = sequence(5939)
  for (let i = 0; i < flakes.length; i++) flakes[i] = i < 5500 * 3 ? random() : more()
  snowGeo.setAttribute('position', new BufferAttribute(flakes, 3))
  const density = { value: 1 },
    wind = { value: new Vector2() },
    flame = { value: 1 }
  const flakesMaterial = new ShaderMaterial({
    uniforms: {
      time: clock,
      daylight,
      density,
      wind,
      flame,
      ...lodging.uniforms,
      cabin: {
        value: new Vector4(homes.cabin.x, homes.cabin.z, homes.cabin.w / 2 + 0.38, homes.cabin.d / 2 + 0.7),
      },
      sauna: {
        value: new Vector4(homes.sauna.x, homes.sauna.z, homes.sauna.w / 2 + 0.38, homes.sauna.d / 2 + 0.68),
      },
    },
    transparent: true,
    reactive: 1,
    depthWrite: false,
    vertexShader:
      moon +
      `
    uniform float time,density,flame;uniform vec4 guestRoom,guestHall;uniform vec4 cabin,sauna,daylight;
    uniform vec2 wind;
    out vec4 crystal;
    out vec2 spin;
    out vec3 streak;
    void main(){
      bool driven=gl_VertexID>=23200;
      bool distant=gl_VertexID>=14200&&!driven;
      float gale=smoothstep(2.2,3.6,wind.y)*smoothstep(1.,2.,density);
      vec3 span=distant?vec3(92.,30.,92.):vec3(34.,14.,34.);
      vec3 low=distant?vec3(46.,9.,46.):vec3(17.,5.,17.);
      // Speeds need their own dice. Tied to the starting place, they would
      // fold the whole field into clumps.
      vec3 dice=fract(sin(float(gl_VertexID)*vec3(12.9898,78.233,37.719))*vec3(4375.85,2351.7,3907.3));
      float size=.25+.75*dice.x*dice.x;
      vec3 p=position*span;
      float t=time*(.65+position.z);
      p.x+=wind.x*(.55+.34*dice.y)+sin(p.z+t*.84)*.39+.12*cos(1.89*t);
      p.z+=cos(p.y+t*.63)*.23+wind.y*.25*sin(t*.68);
      p.y-=time*(.34+.66*size+.19*dice.y)+.105*cos(t*2.45);
      p=mod(p-cameraPosition+low,span)-low+cameraPosition;
      vec4 v=viewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      // Flakes smear along their fall during the exposure.
      vec2 course=(mat3(viewMatrix)*vec3(wind.y*(1.5+.9*dice.y),-(.5+.8*size),0.)).xy;
      float rush=length(course);
      streak=vec3(course/max(.001,rush),1.+smoothstep(.9,3.2,rush)*(2.1+gale*3.4));
      size*=1.+.35*gale;
      float d=max(.1,-v.z);
      gl_PointSize=clamp((8.+size*31.)*(1.+.75*gale)/d*(distant?1.9:1.),1.+.6*gale,distant?5.:17.+5.*gale)*streak.z;
      float a=(.29+position.z*.47)*density;
      a*=distant?smoothstep(11.,18.,d)*(1.-smoothstep(33.,46.,d))*smoothstep(.8,2.,density)*mix(.26,.62,daylight.x)
                :smoothstep(.23,1.47,d)*(1.-smoothstep(11.,17.,d));
      if(driven)a*=gale;
      a*=1.+.5*gale;
      a/=mix(1.,streak.z,.45-.33*gale);
      // Seen from the room, the storm passes right in front of the panes.
      vec2 gap=all(lessThan(abs(cameraPosition.xz-cabin.xy),cabin.zw))?vec2(-.3,-.62):vec2(.1,.98);
      if((p.y<8.75&&abs(p.x+26.)<2.9&&p.z>87.4&&p.z<93.4) || (p.y<6.4&&all(lessThan(abs(p.xz-cabin.xy-vec2(0.,gap.y>0.?.53:0.)),cabin.zw+gap))) ||
        (p.y<4.49&&all(lessThan(abs(p.xz-sauna.xy-vec2(0.,.53)),sauna.zw+vec2(.1,.98))))) a=0.;
      if(p.y<9.&&(all(lessThan(abs(p.xz-guestRoom.xy),guestRoom.zw+.22))||all(lessThan(abs(p.xz-guestHall.xy),guestHall.zw+.22))))a=0.;
      float fire=flame*exp(-length(p-vec3(-2.7,1.,1.2))*.91);
      float lamp=exp(-distance(p,vec3(-4.97,1.52,-1.67))*1.09);
      float glow=exp(-distance(p,vec3(clamp(p.x,4.,8.4),2.7,3.9))*.66)+exp(-distance(p,vec3(-12.8,2.55,0.6))*.66);
      // Flakes tilt as they fall. In front of a backlight only a few
      // facets return a strong glint at a given instant.
      vec3 toward=normalize(p-cameraPosition);
      float back=pow(max(0.,dot(toward,normalize(moonAxis))),12.);
      float glint=pow(max(0.,sin(t*3.13+position.x*234.)),14.);
      vec3 light=vec3(.49,.657,.921)*(.9+back*(.35+glint*2.35))
          +daylight.x*vec3(.52,.42,.22)
          +vec3(2.6,.96,.22)*(fire*2.17+lamp+.98*glow)*(.79+.86*glint);
      crystal=vec4(light,a*(.77+.23*cos(3.57*t+p.z)));
      spin=vec2(.38+.61*abs(cos(t*2.4)),t*1.63);
    }`,
    fragmentShader: `in vec4 crystal;
    in vec2 spin;
    in vec3 streak;
    void main(){
      float s=sin(spin.y),c=cos(spin.y);
      vec2 q=(gl_PointCoord-.5)*vec2(1.,-1.);
      q=streak.xy*dot(q,streak.xy)+(q-streak.xy*dot(q,streak.xy))*streak.z;
      vec2 d=mat2(c,s,-s,c)*q;
      d.x/=spin.x;
      float r=length(d);
      float edge=.414+.064*cos(6.*atan(d.y,d.x+.00001));
      float opacity=(1.-smoothstep(.056,edge,r));
      pixel=vec4(crystal.rgb,crystal.a*opacity);
      /*display*/
    }`,
  })
  // The driven flakes are a draw of their own, left out in calm weather.
  const [, driven] = [
    [0, 23200],
    [23200, 14000],
  ].map(([start, count]) => {
    const part = new Geometry().setAttribute('position', snowGeo.attributes.position)
    part.addGroup(start, count, 0)
    const flakes = new Points(part, [flakesMaterial])
    flakes.frustumCulled = false
    scene.add(flakes)
    return flakes
  })
  return {
    disturbances,
    reflections: water.reflections,
    quality: (fine: boolean) => water.getRenderTarget().setSize(fine ? 1280 : 640, fine ? 720 : 360),
    update: (t: number, watch: boolean, weather: Weather, hull?: Point, speed = 0, fire = 1) => {
      wind.value.set(weather.travel, weather.wind)
      climate.value.set(0.38 * t + 0.62 * weather.travel, weather.front, weather.ice, weather.wind)
      cover.value = weather.cover
      const { blue, peach, midnight, bearing } = weather.light
      daylight.value.set(blue, peach, midnight, bearing)
      lakeWind.value = weather.wind
      flame.value = Math.min(1, fire / 15)
      clock.value = t
      boat.value.set(...(hull ?? ([-10.25, -12.74, 0] as Point)), speed)
      activity.value = (watch ? 1.45 : 1) + 0.18 * Math.sin(t * 0.065) + 0.07 * Math.sin(t * 0.17) + 0.55 * weather.storm
      storm.value.set(weather.storm, weather.surge)
      density.value = weather.density
      driven.visible = weather.density > 1 && weather.wind > 2.2
    },
  }
}
