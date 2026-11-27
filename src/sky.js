import * as THREE from 'three';
import { clamp, lerp } from './noise.js';

export const SKY_MODES = [
  { id: 'aurora', label: 'Polarnacht · Nordlichter', night: 1, storm: 0, golden: 0 },
  { id: 'blizzard', label: 'Schneegestöber', night: 0.85, storm: 1, golden: 0 },
  { id: 'dusk', label: 'Blaue Stunde · Dämmerung', night: 0, storm: 0, golden: 0 },
  { id: 'golden', label: 'Goldene arktische Sonne', night: 0, storm: 0, golden: 1 },
];

const quadVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Pass A: Electron precipitation oval with multi-vortex curls & fine magnetic ray structure
const precipFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uAuroraPower;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec3 noise3v(vec2 p, float t) {
  float n1 = noise2(p + vec2(t * 0.11, -t * 0.07));
  float n2 = noise2(p * 1.73 + vec2(-t * 0.09, t * 0.13) + vec2(19.3, 7.1));
  float n3 = noise2(p * 2.41 + vec2(t * 0.15, t * 0.05) + vec2(5.7, 31.4));
  return vec3(n1, n2, n3);
}

vec2 flowVortex(vec2 p, vec2 core, float radius, float turn) {
  vec2 d = p - core;
  float a = turn * exp(-dot(d, d) / (radius * radius));
  float c = cos(a);
  float s = sin(a);
  return core + mat2(c, s, -s, c) * d;
}

void main() {
  vec2 place = (vUv - 0.5) * vec2(1160.0, 934.0) + vec2(0.0, 135.0);
  float t = uTime;

  vec2 oval = flowVortex(place, vec2(-77.0 + 7.0 * sin(t * 0.022), 171.0), 42.0, 1.84 + 0.20 * sin(t * 0.028));
  oval = flowVortex(oval, vec2(129.0, 198.0 + 6.0 * sin(t * 0.015)), 66.0, -1.24 + 0.15 * cos(t * 0.022));
  oval = flowVortex(oval, vec2(218.0 + 5.0 * sin(t * 0.021), 236.0), 52.0, 1.46 + 0.12 * sin(t * 0.024));

  float e = oval.x;
  float n = oval.y;

  vec3 q0 = noise3v(vec2(e * 0.0085 - t * 0.009, n * 0.006 + 1.3), t * 0.06);
  float a = e * 0.0127 + 0.63 * sin(e * 0.0057 + 0.77) + t * 0.012;
  float folds = 34.0 * sin(a) + 16.0 * sin(2.31 * a - 0.39) + 7.8 * sin(4.56 * a + 0.85);
  float across = n - 0.19 * e - folds - 20.0 * (q0.g - 0.5);
  float curl = 15.0 * sin(e * 0.036 + (n - 207.0) * 0.020 + t * 0.022) * exp(-pow((e + 31.0) / 148.0, 2.0));
  across += curl;

  float foot = e + 19.0 * sin((n - 140.0) * 0.028 + e * 0.0062) + 0.13 * (n - 160.0);
  vec3 wide = noise3v(vec2(foot * 0.048 - t * 0.028, 2.87), t * 0.12);
  float section = foot + 9.4 * (wide.g - 0.5) + 4.6 * sin(foot * 0.063 + wide.r * 4.1);
  vec3 rays = noise3v(vec2(section * 0.34 + 3.42 * wide.r - t * 0.11, 7.80), t * 0.18);
  vec3 slim = noise3v(vec2(foot * 0.88 + rays.g * 0.58 - t * 0.19, 17.1), t * 0.25);
  vec3 sector = noise3v(vec2(foot * 0.0135 - t * 0.007, 13.91), t * 0.04);

  float energetic = smoothstep(0.32, 0.72, 0.47 * sector.b + 0.34 * wide.b + 0.19 * rays.g);
  float diffuse = smoothstep(0.36, 0.74, 0.69 * sector.r + 0.31 * wide.r);
  float eastern = smoothstep(57.0, 171.0, place.x);
  float middle = exp(-pow((place.x - 39.0) / 37.0, 2.0));
  float waveTrain = sin(foot * 0.119 + 1.82 * sin(foot * 0.039) + t * 0.036);
  float width = (1.35 + 2.35 * q0.g + 1.1 * wide.g) * (1.0 + 1.48 * diffuse) * (1.0 - 0.34 * eastern);

  across += eastern * (9.7 * sin(e * 0.042 + 0.67) + 3.2 * waveTrain);
  float principal = exp(-0.5 * pow((across - 182.0) / width, 2.0));
  float divide = 10.0 + 12.0 * q0.r + 6.0 * sin(foot * 0.030);
  float split = exp(-0.5 * pow((across - 182.0 + divide) / (width * 0.89), 2.0)) * smoothstep(0.28, 0.77, wide.b) * 0.58;

  float companion = place.y - 110.0 + 0.32 * place.x - 39.0 * sin(place.x * 0.0107 + 0.55 - t * 0.007) -
                    12.0 * sin(place.x * 0.0281 - 1.17 + t * 0.010);
  float upper = exp(-0.5 * pow(companion / (2.9 + 3.2 * wide.r), 2.0)) * 0.36 * smoothstep(-0.58, 0.61, sin(place.x * 0.0117 - 1.45));
  float veil = exp(-0.5 * pow((across - 235.0 - 23.0 * sin(a * 0.79)) / 22.0, 2.0)) * 0.18;

  float strand = smoothstep(0.30, 0.72, rays.r * 0.58 + slim.g * 0.42);
  float packets = max(
    0.74 * eastern * smoothstep(-0.83, 0.72, waveTrain + 0.56 * wide.r),
    smoothstep(0.42, 0.70, 0.60 * sector.r + 0.40 * q0.b) * smoothstep(0.33, 0.70, wide.b)
  );
  float continuous = 0.55 + 0.28 * wide.r + 0.15 * sector.b;
  float raysInFold = 0.12 + 0.32 * wide.r + 1.32 * pow(rays.r, 2.85) + strand * 1.62 * pow(slim.b, 2.0);
  float filaments = mix(continuous, raysInFold, packets * (1.0 - 0.48 * diffuse));
  float knot = 0.42 + 0.72 * smoothstep(0.18, 0.84, 0.70 * q0.r + 0.30 * wide.b);

  float flux = ((principal + split * (1.0 - 0.82 * middle)) * 2.35 / (1.0 + 0.78 * diffuse) + upper + veil * 0.95) * filaments * knot;
  flux *= (1.0 - middle * 0.32) * uAuroraPower;

  float halo = exp(-0.5 * pow((across - 183.0) / (12.0 + 25.0 * diffuse), 2.0)) * (0.14 + 0.28 * diffuse) * knot * uAuroraPower;
  float fade = 1.0 - smoothstep(0.82, 0.996, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0);

  gl_FragColor = vec4(
    flux * fade,
    0.04 + 0.38 * wide.g + 0.27 * rays.b + 0.24 * slim.r,
    mix(0.35 + 0.43 * sector.b, max(energetic * 0.86, strand * (0.26 + 0.69 * wide.r)), packets) * (1.0 - 0.62 * middle),
    (halo * 1.28 + veil * 0.35) * fade
  );
}
`;

// Pass B: 3D Spherical-Shell Volumetric Aurora integration (Earth radius = 6371 km, h = 91..295 km)
const polarSkyFragmentShader = /* glsl */ `
uniform sampler2D uPrecipitation;
varying vec2 vUv;

float shell(float sinEl, float h) {
  const float Earth = 6371.0;
  float chord = Earth * sinEl;
  return h * (2.0 * Earth + h) / (sqrt(chord * chord + h * (2.0 * Earth + h)) + chord);
}

void main() {
  float az = (vUv.x - 0.5) * 6.2831853;
  float el = vUv.y * 1.6907963 - 0.12;
  float up = sin(el);
  if (up < 0.015) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 ray = vec2(sin(az), cos(az)) * cos(el);
  vec3 light = vec3(0.0);

  const int STEPS = 56;
  for (int i = 0; i < STEPS; i++) {
    float f0 = float(i) / float(STEPS);
    float f1 = float(i + 1) / float(STEPS);
    float lo = 91.0 + 204.0 * pow(f0, 1.54);
    float hi = 91.0 + 204.0 * pow(f1, 1.54);
    float h = 0.5 * (lo + hi);
    float d = shell(up, h);
    float stride = shell(up, hi) - shell(up, lo);

    vec2 place = ray * d;
    vec2 bend = vec2(0.040 * sin(place.y * 0.0091 + place.x * 0.0038), 0.026 * cos(place.x * 0.0103));
    vec2 p = place - (vec2(0.059, 0.178) + bend) * (h - 108.0);
    vec2 coord = (p - vec2(0.0, 135.0)) / vec2(1160.0, 934.0) + 0.5;
    if (any(lessThan(coord, vec2(0.0))) || any(greaterThan(coord, vec2(1.0)))) continue;

    vec4 f = texture2D(uPrecipitation, coord);
    float spread = smoothstep(108.0, 208.0, h);
    vec2 wing = vec2(0.0014 + 0.0048 * spread, 0.0010 + 0.0020 * spread);
    f = mix(f, 0.5 * (texture2D(uPrecipitation, coord + wing) + texture2D(uPrecipitation, coord - wing)), spread * 0.72);

    float onset = 95.0 + 17.9 * f.g;
    float above = h - onset;
    float tail = 8.0 + 87.0 * f.b * f.b;
    float quench = 1.0 - smoothstep(140.0 + 31.0 * f.g + 26.0 * f.b, 194.0 + 101.0 * f.b, h);
    float energy = smoothstep(-1.1, 2.2 + 5.0 * (1.0 - f.b), above) * exp(-max(0.0, above) / tail) * quench;
    float haze = f.a * smoothstep(89.0, 124.0, h) * exp(-max(0.0, h - 126.0) / (19.0 + 28.0 * f.g));

    float green = f.r * energy + haze;
    float cyan = f.r * smoothstep(-1.0, 7.0, above) * exp(-max(0.0, above) / 9.0) * (0.16 + 0.39 * f.b);
    float red = f.r * 0.068 * exp(-0.5 * pow((h - 166.0) / 20.0, 2.0));
    float edge = exp(-0.5 * pow((above - 5.0) / 3.65, 2.0));

    light += stride * (
      green * vec3(0.0026, 0.0155, 0.0031) * (1.0 + 1.85 * edge) +
      cyan * vec3(0.00010, 0.00175, 0.0041) +
      red * vec3(0.0165, 0.0012, 0.0026)
    );
  }

  vec3 extinction = exp(-vec3(0.070, 0.095, 0.153) / max(0.056, up));
  gl_FragColor = vec4(light * extinction, 1.0);
}
`;

// Main Sky Dome: 3D Volumetric Aurora + Milky Way + Multi-Magnitude Stars + Volumetric Ray-Marched Clouds
const skyVertexShader = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const skyFragmentShader = /* glsl */ `
uniform sampler2D uPolarLight;
uniform float uTime;
uniform float uNightPhase;
uniform float uStorm;
uniform float uGolden;

varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

vec2 aerialUV(vec3 d) {
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y, -0.999, 0.999));
  return vec2(az / 6.2831853 + 0.5, (el + 0.12) / 1.6907963);
}

float starLayer(vec3 dir, float scale, float threshold, float sizeMax) {
  vec3 grid = dir * scale;
  vec3 id = floor(grid);
  vec3 f = fract(grid) - 0.5;
  float rnd = hash31(id);
  if (rnd < threshold) return 0.0;
  vec3 offset = vec3(
    hash31(id + 1.3) - 0.5,
    hash31(id + 2.7) - 0.5,
    hash31(id + 5.1) - 0.5
  ) * 0.62;
  float d = length(f - offset);
  float mag = smoothstep(threshold, 1.0, rnd);
  float size = mix(0.030, sizeMax, mag * mag);
  float twinkle = 0.84 + 0.16 * sin(uTime * (1.2 + rnd * 2.6) + rnd * 62.8);
  return smoothstep(size, 0.0, d) * twinkle * (0.28 + 0.95 * mag);
}

// 3D cloud density in metre-scale world coordinates (y = 320 .. 1450m)
float cloudDensity(vec3 p) {
  float alt = smoothstep(320.0, 560.0, p.y) * (1.0 - smoothstep(1050.0, 1480.0, p.y));
  if (alt < 0.01) return 0.0;
  vec2 q = p.xz * 0.00058 + vec2(uTime * 0.0038, uTime * 0.0014);
  float n1 = fbm(q);
  float n2 = fbm(q * 2.45 + vec2(n1 * 0.85, -n1 * 0.55));
  float billow = smoothstep(0.46, 0.78, n1 * 0.64 + n2 * 0.40);
  return billow * alt * 0.0032;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float y = clamp(dir.y, -0.2, 1.0);
  float h = clamp(y, 0.0, 1.0);

  vec3 sunDir = normalize(mix(vec3(-0.56, 0.075, -0.82), vec3(-0.68, 0.15, -0.71), uGolden));
  float sunDot = max(0.0, dot(dir, sunDir));
  vec3 solarEnergy = mix(vec3(1.15, 0.56, 0.34), vec3(1.55, 0.96, 0.58), uGolden);

  // 1. Daytime / Blue Hour / Golden Arctic Sun clear sky
  vec3 duskZenith = vec3(0.095, 0.165, 0.295);
  vec3 duskMid = vec3(0.20, 0.27, 0.41);
  vec3 duskHorizon = vec3(0.42, 0.39, 0.47);
  vec3 duskCol = mix(duskHorizon, duskMid, smoothstep(0.0, 0.24, h));
  duskCol = mix(duskCol, duskZenith, smoothstep(0.20, 0.80, h));

  vec3 goldZenith = vec3(0.20, 0.36, 0.59);
  vec3 goldMid = vec3(0.39, 0.52, 0.69);
  vec3 goldHorizon = vec3(0.76, 0.64, 0.58);
  vec3 goldCol = mix(goldHorizon, goldMid, smoothstep(0.0, 0.28, h));
  goldCol = mix(goldCol, goldZenith, smoothstep(0.22, 0.82, h));

  vec3 dayCol = mix(duskCol, goldCol, uGolden);
  dayCol += solarEnergy * pow(sunDot, 5.5) * exp(-h * 4.0) * mix(0.55, 0.92, uGolden);
  dayCol += solarEnergy * pow(sunDot, 1.8) * exp(-h * 5.2) * mix(0.22, 0.36, uGolden);
  dayCol += vec3(2.8, 2.0, 1.25) * smoothstep(0.9980, 0.9996, dot(dir, sunDir)) * uGolden;

  // High-altitude wind-sheared ice cirrus streaks (matching sky.glsl afternoonSky)
  if (uNightPhase < 0.98 && dir.y > 0.02) {
    vec2 pIce = dir.xz * (5350.0 / max(0.06, dir.y));
    vec2 q = vec2(pIce.x * 0.000125 - uTime * 0.00077, pIce.y * 0.00019 - uTime * 0.00028);
    float bank = fbm(q * 2.2);
    float stream = fbm(vec2(q.x * 1.8 + q.y * 1.1, q.y * 8.2 + bank * 1.4));
    float ice = smoothstep(0.46, 0.72, 0.55 * bank + 0.45 * stream);
    float scatter = (1.0 - exp(-ice * 0.26 / (0.28 + dir.y))) * smoothstep(0.02, 0.14, dir.y);
    vec3 cirrusCol = mix(vec3(0.28, 0.36, 0.48), vec3(0.42, 0.48, 0.58), uGolden) + solarEnergy * (0.22 + 0.58 * pow(sunDot, 4.0));
    dayCol = mix(dayCol, cirrusCol, scatter);
  }

  // Volumetric 3D Ray-Marched Arctic Clouds with directional sun self-shadowing (clouds.glsl)
  if (uNightPhase < 0.98 && uStorm < 0.95 && dir.y > 0.015) {
    float rStart = 320.0 / max(0.055, dir.y);
    float rEnd = min(6500.0, 1480.0 / max(0.055, dir.y));
    const int CSTEPS = 16;
    float stride = (rEnd - rStart) / float(CSTEPS);
    vec4 accum = vec4(0.0, 0.0, 0.0, 1.0);
    float forward = pow(sunDot, 4.0);

    for (int i = 0; i < CSTEPS; i++) {
      if (accum.a < 0.02) break;
      float r = rStart + (float(i) + 0.5) * stride;
      vec3 cp = dir * r;
      float sigma = cloudDensity(cp);
      if (sigma < 0.00002) continue;

      float trans = exp(-sigma * stride);
      float shade = cloudDensity(cp + sunDir * 110.0) * 140.0 + cloudDensity(cp + sunDir * 290.0) * 290.0;
      float sunVis = exp(-shade * 0.85);
      float topLit = smoothstep(350.0, 1250.0, cp.y);

      vec3 diffuse = mix(vec3(0.08, 0.12, 0.22), vec3(0.26, 0.33, 0.46), topLit);
      vec3 direct = solarEnergy * sunVis * (0.24 + 0.85 * forward) * (0.35 + 0.65 * topLit);
      vec3 radiance = diffuse + direct;

      accum.rgb += accum.a * (1.0 - trans) * radiance;
      accum.a *= trans;
    }
    dayCol = dayCol * accum.a + accum.rgb;
  }

  // 2. Polar Night sky: Milky Way galactic band + multi-magnitude stars + 3D volumetric Aurora
  float altitude = smoothstep(-0.012, 0.53, dir.y);
  vec3 nightBackdrop = mix(vec3(0.020, 0.032, 0.044), vec3(0.006, 0.011, 0.022), altitude);

  // Subtle Milky Way galactic band & cosmic dust
  float galaxy = exp(-pow(dot(dir, normalize(vec3(0.64, 0.22, -0.735))) / 0.165, 2.0));
  float dust = fbm(dir.xz * 3.2 + vec2(dir.y * 2.1, 1.7));
  nightBackdrop += vec3(0.010, 0.013, 0.020) * galaxy * (0.35 + 0.95 * dust) * smoothstep(0.04, 0.3, dir.y);

  float clearNight = smoothstep(0.22, 0.92, uNightPhase) * (1.0 - smoothstep(0.1, 0.75, uStorm));
  float starVis = smoothstep(0.02, 0.24, dir.y) * clearNight;
  float sBright = starLayer(dir, 95.0, 0.994, 0.11);
  float sMid = starLayer(dir + vec3(0.19, 0.41, 0.27), 165.0, 0.991, 0.075) * 0.62;
  float sFaint = starLayer(dir + vec3(0.53, 0.11, 0.67), 270.0, 0.989, 0.055) * 0.35;
  float tempHash = hash31(floor(dir * 95.0));
  vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.90, 0.76), tempHash);
  float starStrength = sBright + sMid + sFaint;
  nightBackdrop += starTint * (starStrength * starStrength * 2.1 + starStrength * 0.45) * starVis;

  // Sample pre-integrated 3D volumetric spherical-shell aurora texture
  vec2 uvSky = aerialUV(dir);
  vec3 polarLight = texture2D(uPolarLight, clamp(uvSky, vec2(0.0, 0.002), vec2(1.0, 0.998))).rgb;
  vec3 nightCol = nightBackdrop + polarLight * (1.0 - smoothstep(0.1, 0.75, uStorm));

  vec3 col = mix(dayCol, nightCol, uNightPhase);

  // Overcast churning snowstorm cloud cover (Schneegestöber)
  if (uStorm > 0.01) {
    vec2 stormP = dir.xz / (max(0.08, dir.y) + 0.18);
    float billow = fbm(stormP * 1.1 + vec2(uTime * 0.06, uTime * 0.02));
    vec3 stormSky = mix(vec3(0.07, 0.10, 0.15), vec3(0.13, 0.17, 0.23), billow * smoothstep(0.0, 0.6, h));
    col = mix(col, stormSky, smoothstep(0.0, 0.85, uStorm));
  }

  if (dir.y < 0.0) {
    vec3 underCol = mix(mix(duskHorizon, goldHorizon, uGolden) * 0.72, vec3(0.020, 0.032, 0.044), uNightPhase);
    underCol = mix(underCol, vec3(0.07, 0.10, 0.14), uStorm);
    col = mix(col, underCol, smoothstep(0.0, -0.08, dir.y));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export function buildSky(scene, renderer) {
  // 2-Pass GPU Volumetric Aurora targets
  const precipTarget = new THREE.WebGLRenderTarget(256, 256, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const auroraTarget = new THREE.WebGLRenderTarget(512, 256, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
  });
  auroraTarget.texture.wrapS = THREE.RepeatWrapping;
  auroraTarget.texture.wrapT = THREE.ClampToEdgeWrapping;

  const passOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const passQuadGeo = new THREE.PlaneGeometry(2, 2);
  const precipMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAuroraPower: { value: 1.0 },
    },
    vertexShader: quadVertexShader,
    fragmentShader: precipFragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const polarMat = new THREE.ShaderMaterial({
    uniforms: {
      uPrecipitation: { value: precipTarget.texture },
    },
    vertexShader: quadVertexShader,
    fragmentShader: polarSkyFragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const passQuad = new THREE.Mesh(passQuadGeo, precipMat);
  passQuad.frustumCulled = false;
  const passScene = new THREE.Scene();
  passScene.add(passQuad);

  const skyUniforms = {
    uPolarLight: { value: auroraTarget.texture },
    uTime: { value: 0 },
    uNightPhase: { value: 1.0 },
    uStorm: { value: 0.0 },
    uGolden: { value: 0.0 },
  };

  const skyGeo = new THREE.SphereGeometry(1200, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'sky-dome';
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const fogDusk = new THREE.Color('#5a5f72');
  const fogGold = new THREE.Color('#8e7f7a');
  const fogNight = new THREE.Color('#09131e');
  const fogStorm = new THREE.Color('#19222e');
  const fog = new THREE.FogExp2('#09131e', 0.0044);
  scene.fog = fog;

  const dirLight = new THREE.DirectionalLight('#8cb8e8', 0.58);
  dirLight.position.set(-28, 19, -36);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 95;
  dirLight.shadow.camera.left = -26;
  dirLight.shadow.camera.right = 26;
  dirLight.shadow.camera.top = 24;
  dirLight.shadow.camera.bottom = -24;
  dirLight.shadow.bias = -0.0008;
  dirLight.shadow.normalBias = 0.03;
  dirLight.shadow.radius = 2.6;
  scene.add(dirLight);

  const hemiLight = new THREE.HemisphereLight('#2c6a5b', '#172230', 0.52);
  scene.add(hemiLight);

  const auroraLight = new THREE.DirectionalLight('#26d87e', 0.26);
  auroraLight.position.set(8, 32, -38);
  scene.add(auroraLight);

  const moonColor = new THREE.Color('#80b2e8');
  const sunsetColor = new THREE.Color('#ffc28e');
  const goldenSunColor = new THREE.Color('#ffd398');
  const stormLightColor = new THREE.Color('#7088a4');

  const hemiSkyNight = new THREE.Color('#255c50');
  const hemiSkyDusk = new THREE.Color('#708bb4');
  const hemiSkyGold = new THREE.Color('#89a8d4');
  const hemiSkyStorm = new THREE.Color('#3a4a60');

  const hemiGroundNight = new THREE.Color('#131d2a');
  const hemiGroundDusk = new THREE.Color('#34455d');
  const hemiGroundGold = new THREE.Color('#475c7a');
  const hemiGroundStorm = new THREE.Color('#1d2735');

  const tmpSun = new THREE.Color();
  const tmpSky = new THREE.Color();
  const tmpGround = new THREE.Color();
  const tmpFog = new THREE.Color();

  let modeIndex = 0;
  let currentNight = 1.0;
  let targetNight = 1.0;
  let currentStorm = 0.0;
  let targetStorm = 0.0;
  let currentGolden = 0.0;
  let targetGolden = 0.0;
  let auroraPower = 1.0;
  let lastAuroraBake = -100;

  function renderAuroraPasses(time, force = false) {
    if (!renderer) return;
    if (currentNight <= 0.02 || currentStorm >= 0.98) return;
    if (!force && Math.abs(time - lastAuroraBake) < 0.032) return;
    lastAuroraBake = time;

    precipMat.uniforms.uTime.value = time;
    precipMat.uniforms.uAuroraPower.value = auroraPower;

    const prevTarget = renderer.getRenderTarget();
    passQuad.material = precipMat;
    renderer.setRenderTarget(precipTarget);
    renderer.render(passScene, passOrtho);

    passQuad.material = polarMat;
    renderer.setRenderTarget(auroraTarget);
    renderer.render(passScene, passOrtho);

    renderer.setRenderTarget(prevTarget);
  }

  function applyPhase(time, forceAurora = false) {
    const p = currentNight;
    const s = currentStorm;
    const g = currentGolden;

    auroraPower = 1.02 + 0.28 * Math.sin(time * 0.085) + 0.08 * Math.sin(time * 0.23);

    skyUniforms.uTime.value = time;
    skyUniforms.uNightPhase.value = p;
    skyUniforms.uStorm.value = s;
    skyUniforms.uGolden.value = g;

    renderAuroraPasses(time, forceAurora);

    const clearNight = p * (1 - s);
    auroraLight.intensity = 0.28 * clearNight * auroraPower;

    tmpSun.copy(sunsetColor).lerp(goldenSunColor, g).lerp(moonColor, p).lerp(stormLightColor, s);
    dirLight.color.copy(tmpSun);
    const dayIntensity = lerp(1.85, 2.38, g);
    dirLight.intensity = lerp(lerp(dayIntensity, 0.54, p), 0.28, s);
    dirLight.position.set(
      lerp(lerp(-34, -40, g), 24, p),
      lerp(lerp(10.5, 13.5, g), 26, p),
      lerp(lerp(-42, -36, g), -32, p)
    );

    tmpSky.copy(hemiSkyDusk).lerp(hemiSkyGold, g).lerp(hemiSkyNight, p).lerp(hemiSkyStorm, s);
    tmpGround.copy(hemiGroundDusk).lerp(hemiGroundGold, g).lerp(hemiGroundNight, p).lerp(hemiGroundStorm, s);
    hemiLight.color.copy(tmpSky);
    hemiLight.groundColor.copy(tmpGround);
    hemiLight.intensity = lerp(lerp(0.92, 1.05, g), 0.56, p) * (1 - s * 0.15);

    tmpFog.copy(fogDusk).lerp(fogGold, g).lerp(fogNight, p).lerp(fogStorm, s);
    fog.color.copy(tmpFog);
    fog.density = lerp(lerp(0.0034, 0.0026, g), 0.0044, p) + s * 0.0135;
  }

  function setMode(idx) {
    modeIndex = ((idx % SKY_MODES.length) + SKY_MODES.length) % SKY_MODES.length;
    const m = SKY_MODES[modeIndex];
    targetNight = m.night;
    targetStorm = m.storm;
    targetGolden = m.golden;
    return m;
  }

  function cycleMode() {
    return setMode(modeIndex + 1);
  }

  function setImmediateMode(idx, time = 0) {
    const m = setMode(idx);
    currentNight = targetNight;
    currentStorm = targetStorm;
    currentGolden = targetGolden;
    applyPhase(time, true);
    return m;
  }

  function setTargetPhase(target) {
    setMode(target > 0.5 ? 0 : 2);
  }

  function togglePhase() {
    const m = cycleMode();
    return m.night;
  }

  function update(time, dt, camera) {
    const rate = Math.min(1, dt * 1.15);
    currentNight = lerp(currentNight, targetNight, rate);
    currentStorm = lerp(currentStorm, targetStorm, rate);
    currentGolden = lerp(currentGolden, targetGolden, rate);
    if (camera) {
      skyMesh.position.set(camera.position.x, 0, camera.position.z);
    }
    applyPhase(time, false);
  }

  applyPhase(0, true);

  return {
    get modeIndex() {
      return modeIndex;
    },
    get modeName() {
      return SKY_MODES[modeIndex].label;
    },
    get nightPhase() {
      return currentNight;
    },
    get stormIntensity() {
      return currentStorm;
    },
    get goldenPhase() {
      return currentGolden;
    },
    get auroraPower() {
      return auroraPower;
    },
    setMode,
    cycleMode,
    setImmediateMode,
    setTargetPhase,
    togglePhase,
    setImmediate(phase, time = 0) {
      setImmediateMode(phase > 0.5 ? 0 : 2, time);
    },
    update,
  };
}
