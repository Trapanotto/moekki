import type { Shader, Texture, Vector2 } from '../engine/index.ts'
import { woodlandWind } from './wind.ts'
import { snowProjection } from './snowprint.ts'

// Wind and snow contact share the same vertex program. A uniform branch
// is constant across the draw, including for the far instanced reeds.
export function sway(kind: 'patch' | 'bank' | 'reed', wind: { value: Vector2 }, surface: Texture) {
  return (shader: Shader) => {
    shader.uniforms.sedgeWind = wind
    shader.uniforms.vegetation = { value: kind === 'patch' ? 0 : kind === 'bank' ? 1 : 2 }
    shader.uniforms.pressedSnow = { value: surface }
    shader.vertexShader =
      'layout(location=9) in float bend; uniform int vegetation;uniform vec2 sedgeWind;uniform highp sampler2D pressedSnow;\n' +
      snowProjection +
      woodlandWind +
      shader.vertexShader.replace(
        '/*deform*/',
        `
   if(vegetation==1){
     float exposed=clamp(position.y-.23,0.,.68);
     transformed.xz+=exposed*exposed*sedgeWind.y*.11*breeze(sedgeWind.x,position,exposed*.64).xz;
   }else if(vegetation==2){
     transformed.xz+=breeze(sedgeWind.x,instanceMatrix[3].xyz,.6*position.y).xz*.094*sedgeWind.y*position.y*position.y;
   }else{
    vec4 mark=textureLod(pressedSnow,printUV(position.xz),0.);
    float scrape=smoothstep(.19,.71,mark.g-mark.b)*mark.a;
    float drift=clamp(position.y-.28,.0,.77);
    vec2 sway=breeze(sedgeWind.x,position,drift*.46).xz;
    transformed.xz+=sway*drift*drift*sedgeWind.y*.047;
    vec2 away=position.xz-cameraPosition.xz;
    float distance2=dot(away,away);
    float stepped=(1.-smoothstep(.01,.217,distance2))*smoothstep(.0,.28,drift);
    transformed.xz+=stepped*away*inversesqrt(.012+distance2)*.167;
    transformed.y-=stepped*drift*.52;
    transformed.y-=scrape*drift*.85;
    transformed.x+=scrape*.56*drift;
     if(bend!=0.){
       float force=sedgeWind.y*bend*.061;
       vec3 air=breeze(sedgeWind.x,position,drift*.46+.55*bend);
       transformed.xz+=force*air.xz;transformed.y-=force*force*air.x;
     }
   }`,
      )
  }
}
