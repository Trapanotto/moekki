// The near rig is shortened along the viewing ray to protect the forearm
// from clipping. A room-occupancy lookup there can project the radio or the
// chair onto a wrist. Evaluate the local window, fire and reflected ceiling
// at the actual contact instead. The same sources are reflected in the cup.
const functions = `
uniform vec3 cabinOrigin,saunaOrigin;
uniform vec4 fireLight,doorLight;
uniform bool bounced;
vec3 closeLobe(vec3 ray,vec3 n,vec3 eye,vec3 colour,float focus) {
 float d2=dot(ray,ray);
 vec3 l=ray*inversesqrt(max(d2,.0001));
 float falloff=1./(1.+.93*d2);
 float wrap=clamp(.35+.65*dot(n,l),0.,1.);
 float gloss=pow(max(.0,dot(l,reflect(-eye,n))),mix(focus,2.,surfaceRoughness));
 float f=pow(1.-clamp(dot(n,eye),.0,1.),4.);
 lightSum.indirectSpecular+=colour*falloff*gloss*(f0+.25*f);
 return (wrap*falloff)*colour;
}
`
const base = `
 vec3 n=surfaceNormal;
 vec3 rel=worldSurface-cabinOrigin;
 vec3 steamRoom=worldSurface-saunaOrigin;
 bool sauna=all(lessThan(abs(steamRoom.xz),vec2(2.13,1.76)))&&steamRoom.y<2.53;
 bool cabin=all(lessThan(abs(rel.xz-vec2(1.4,0.)),vec2(4.54,2.76)))&&rel.y<3.05;
 bool forest=all(lessThan(abs(worldSurface.xz-vec2(-26.,91.)),vec2(2.46,1.94)));
 bool indoors=cabin||sauna||forest;
 vec3 centre=sauna?saunaOrigin:forest?vec3(-26.,4.5,91.):cabinOrigin;
 vec3 room=sauna?vec3(2.2,2.43,1.8):forest?vec3(2.5,3.93,2.):vec3(4.6,2.88,2.8);
 // The middle of the lake cabin lies east of its door.
 vec3 middle=vec3(sauna||forest?0.:1.4,0.,0.);
 if(enterGuest(worldSurface,centre,room)){indoors=true;middle=vec3(0.);}
 illuminate(n,eye,indoors,centre+middle,room);
 vec3 localPos=worldSurface-centre;
 vec3 ember=sauna?vec3(-1.34,.52,-.51):forest?vec3(1.834,.58,.31):vec3(-2.04,.71,-1.04);
 vec3 fromFlame=guesting?vec3(0.,1.7,0.)-localPos:indoors?ember-localPos:vec3(-2.7,.82,1.2)-worldSurface;
 float fuel=guesting?.4:sauna?fireLight.y:cabin?fireLight.z:forest?.68:fireLight.x;
 vec3 orange=vec3(1.,.294,.061)*fuel;
 vec3 fill=closeLobe(fromFlame,n,eye,orange*2.16,21.);
 if(indoors){
    lightSum.indirectDiffuse*=.164;
    lightSum.indirectSpecular*=.64;
    if(bounced){
      vec3 cold=vec3(.41,.61,1.)*(.56+.42*skyLight.b);
      float bay=cabin&&localPos.x>2.22?4.45:0.;
      vec3 pane=vec3(clamp(localPos.x,bay-.82,bay+.82),1.52,-room.z);
      vec3 side=vec3(middle.x+sign(localPos.x-middle.x)*room.x,1.5,.12);
      fill+=closeLobe(pane-localPos,n,eye,cold*.82,30.);
      fill+=closeLobe(side-localPos,n,eye,cold*.62,21.);
      float opened=guesting?0.:sauna?doorLight.y:cabin?doorLight.x:doorLight.z;
      fill+=closeLobe(vec3(0.,1.24,room.z)-localPos,n,eye,cold*opened,19.);
      fill+=vec3(.227,.108,.047)*(.68+.32*n.y);
      if(cabin)fill+=closeLobe(vec3(1.84,1.15,.15)-localPos,n,eye,vec3(.51,.235,.075)*doorLight.w,31.);
    }
 }
 lightSum.indirectDiffuse+=albedo*fill;
`
export const glassLight = { functions, shade: base }
export const handLight = {
  functions: functions + 'uniform bool exposedSkin;uniform int part;\n',
  shade:
    base +
    `
 float silhouette=1.-clamp(dot(n,eye),0.,1.);
 vec3 fringe=mix(vec3(.23,.34,.48),vec3(.35,.21,.109),float(indoors));
 if(part==2){
   // Rough spun yarn scatters light close to the silhouette.
   lightSum.indirectSpecular+=fringe*silhouette*silhouette*.26;
 }else if(exposedSkin){
   vec3 l=fromFlame*inversesqrt(.001+dot(fromFlame,fromFlame));
   float back=max(.0,-dot(n,l))*(.5+.5*silhouette);
   float thin=part==0?.64:.23;
   vec3 transmit=vec3(.43,.064,.024)*back*fuel*thin/(.18+dot(fromFlame,fromFlame));
   lightSum.indirectDiffuse+=transmit+vec3(.047,.012,.007)*albedo*(silhouette+.28);
   lightSum.indirectSpecular+=fringe*.053*silhouette;
   // Keep the top of a finger and the nail below the highlight shoulder.
   lightSum.directDiffuse/=1.+lightSum.directDiffuse*.32;
 }else{
   lightSum.indirectSpecular+=fringe*.083*silhouette*silhouette;
 }
`,
}
