// One gust front crosses reeds, birches and spruces. A small crosswind
// changes direction behind the crest. Flexing tips follow their stems.
export const woodlandWind = `
  vec3 breeze(float t, vec3 p, float lag) {
    float front=t*1.56-dot(p.xz,vec2(.63,-.25))-.16*p.y-lag;
    float wave=sin(front+.39*sin(.48*front-.24*p.z));
    float curl=sin(front*2.63-.64*p.z+.51*p.y-lag);
    float crest=.72+.43*wave+.13*curl;
    return vec3(crest,.42*wave+.34*curl,.23*wave-.16*curl);
  }
`
