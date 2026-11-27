import * as THREE from 'three';

const lakeVertexShader = /* glsl */ `
uniform mat4 uMirrorMatrix;
varying vec3 vWorldPos;
varying vec4 vMirrorClip;
varying float vBedDepth;

attribute float aBedDepth;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vMirrorClip = uMirrorMatrix * worldPos;
  vBedDepth = aBedDepth;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const lakeFragmentShader = /* glsl */ `
uniform sampler2D uMirrorTex;
uniform vec2 uMirrorSize;
uniform float uTime;
uniform float uNightPhase;
uniform float uStorm;
uniform float uGolden;
uniform vec3 uCameraPos;
uniform vec2 uBoatPos;
uniform vec2 uBoatVel;
uniform float uBoatYaw;
uniform float uBoatY;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorldPos;
varying vec4 vMirrorClip;
varying float vBedDepth;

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

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = rot * p * 2.03 + vec2(7.3, 13.1);
    a *= 0.5;
  }
  return v;
}

// Multi-scale wind-streak wave field + shore-parallel lapping + dynamic Kelvin boat wake
float evalWaveHeight(vec2 p, float t, float depth, float windGain) {
  float w = 0.0;
  // Long-wavelength Nordic lake swell
  w += sin(dot(p, vec2(0.55, 1.38)) + t * 0.88) * 0.24;
  w += sin(dot(p, vec2(-0.84, 1.06)) - t * 1.12) * 0.17;

  // Medium directional wind packets modulated by cat's-paw wind streaks
  vec2 warp = vec2(noise2(p * 0.14 + vec2(t * 0.06, -t * 0.04)), noise2(p * 0.14 + 5.7)) - 0.5;
  vec2 wp = p + warp * 1.15;
  float packet1 = 0.38 + 0.62 * noise2(wp * 0.24 + vec2(t * 0.09, -t * 0.06));
  w += sin(dot(wp, vec2(1.75, 3.85)) + t * 1.92) * 0.145 * packet1 * windGain;
  w += sin(dot(wp, vec2(-2.15, 4.35)) - t * 2.25) * 0.115 * packet1 * windGain;

  // High-frequency crisp capillary facets
  w += (noise2(vec2(wp.x * 2.4, wp.y * 5.2) + vec2(t * 0.26, -t * 0.34)) - 0.5) * 0.34 * windGain;
  w += (noise2(vec2(wp.x * 6.0, wp.y * 11.4) + vec2(-t * 0.38, t * 0.30)) - 0.5) * 0.17 * windGain;

  // Shore-parallel gentle lapping waves near shallow granite ledges
  float shore = exp(-max(0.0, depth) * 2.1);
  if (shore > 0.02) {
    float lapPhase = depth * 6.8 + 2.1 * warp.x - t * 3.1;
    w += (0.08 * cos(lapPhase) + 0.04 * cos(lapPhase * 1.6 + 0.7)) * shore;
  }

  // Idle ring + trailing V-shaped Kelvin boat wake
  float dBoat = length(p - uBoatPos);
  w += sin(dBoat * 7.8 - t * 2.8) * exp(-dBoat * 0.55) * smoothstep(0.65, 1.25, dBoat) * 0.22;

  float speed = length(uBoatVel);
  if (speed > 0.04) {
    vec2 fwd = uBoatVel / speed;
    vec2 side = vec2(-fwd.y, fwd.x);
    vec2 rel = p - uBoatPos;
    float behind = -dot(rel, fwd);
    float lat = abs(dot(rel, side));
    if (behind > -0.8 && behind < 22.0) {
      float armDist = abs(lat - max(0.0, behind + 0.7) * 0.36);
      float armBand = exp(-pow(armDist / (0.28 + max(0.0, behind) * 0.08), 2.0));
      float wakeRipple = sin(behind * 5.4 - t * 6.8) * armBand * exp(-max(0.0, behind) * 0.14);
      w += wakeRipple * clamp(speed * 0.85, 0.0, 1.45) * smoothstep(-0.8, 0.6, behind);
    }
  }
  return w;
}

// Refracted granite & pebble lakebed illuminated with Beer-Lambert absorption
vec3 evalLakebed(vec2 p, float depth, vec3 refractedRay) {
  vec2 bedXZ = p + refractedRay.xz * (depth / max(0.25, -refractedRay.y));
  float rockNoise = fbm2(bedXZ * 1.4);
  float pebbles = noise2(bedXZ * 8.5);
  vec3 granite = mix(vec3(0.048, 0.052, 0.058), vec3(0.165, 0.152, 0.136), smoothstep(0.25, 0.78, rockNoise * 0.68 + pebbles * 0.32));
  granite = mix(granite, granite * vec3(0.54, 0.59, 0.42), smoothstep(0.45, 0.78, noise2(bedXZ * 2.8)) * 0.55);
  // Subtle sunlight / moonlight attenuation by water depth
  float path = depth / max(0.30, -refractedRay.y) + 0.65 * depth;
  vec3 transmission = exp(-vec3(0.58, 0.32, 0.25) * path);
  return granite * transmission * mix(1.0, 0.22, uNightPhase);
}

void main() {
  float depth = vBedDepth;
  if (depth < -0.06) discard;

  vec2 p = vWorldPos.xz;

  // Discard lake surface fragments inside the wooden rowboat hull perimeter so interior stays dry
  vec2 bFwd = vec2(-sin(uBoatYaw), -cos(uBoatYaw));
  vec2 bRight = vec2(cos(uBoatYaw), -sin(uBoatYaw));
  vec2 relBoat = p - uBoatPos;
  float bLx = dot(relBoat, bRight);
  float bLz = -dot(relBoat, bFwd);
  float bT = 0.5 - bLz / 3.6;
  if (bT > 0.0 && bT < 1.0) {
    float beam = sin(pow(bT, 0.78) * 3.14159265) * 0.62 + 0.04 * (1.0 - bT);
    float sheerY = 0.36 + 0.14 * pow(abs(bT - 0.5) * 2.0, 2.0);
    float keelY = -0.14 + 0.16 * pow(abs(bT - 0.5) * 2.0, 2.6);
    float localWaterY = -uBoatY + 0.045;
    if (localWaterY > keelY) {
      float sFrac = clamp((localWaterY - keelY) / max(0.01, sheerY - keelY), 0.0, 1.0);
      float absS = pow(sFrac, 1.0 / 1.55);
      float halfW = beam * pow(absS, 0.72) * 0.985;
      if (abs(bLx) < halfW) discard;
    }
  }

  vec3 view = normalize(uCameraPos - vWorldPos);
  float distCam = length(uCameraPos - vWorldPos);

  // Wind-streak gust modulation ("cat's-paws") + sheltered shoreline lee calm pockets
  float gust = noise2(p * 0.055 + vec2(uTime * 0.045, -uTime * 0.025));
  float streak = noise2(vec2(dot(p, vec2(0.83, 0.55)) * 0.09, dot(p, vec2(-0.55, 0.83)) * 0.62) + vec2(0.0, uTime * 0.08));
  float leeCalm = exp(-pow((p.x + 1.5) / 14.0, 2.0)) * smoothstep(2.0, -14.0, p.y) * (1.0 - smoothstep(-24.0, -55.0, p.y));
  float windGain = (0.38 + 0.72 * smoothstep(0.25, 0.80, streak)) * (0.62 + 0.65 * gust) * (1.0 + uStorm * 1.15);
  windGain *= 1.0 - leeCalm * (0.42 + 0.15 * uNightPhase);

  float eps = 0.06;
  float h0 = evalWaveHeight(p, uTime, depth, windGain);
  float hx = evalWaveHeight(p + vec2(eps, 0.0), uTime, depth, windGain);
  float hz = evalWaveHeight(p + vec2(0.0, eps), uTime, depth, windGain);

  float distDamp = mix(1.0, 0.44, smoothstep(14.0, 100.0, distCam));
  float waveScale = smoothstep(0.0, 0.48, depth) * 0.048 * distDamp;
  vec3 n = normalize(vec3((h0 - hx) / eps * waveScale * 15.0, 1.0, (h0 - hz) / eps * waveScale * 15.0));

  // Grazing micro-facet screening so far wave troughs softly dampen downward reflections
  vec3 reflRay = reflect(-view, n);
  float openLake = smoothstep(10.0, 28.0, distCam);
  float roughSlope = (0.036 + 0.072 * windGain) * (1.0 - 0.40 * uNightPhase);
  float rise = max(0.0, reflRay.y);
  float visibleFacet = 2.0 * rise / (rise + sqrt(rise * rise + roughSlope * roughSlope) + 0.0001);

  // 5-tap anisotropic reflection sampling with distance & roughness mip LOD
  vec2 projUv = vMirrorClip.xy / max(0.0001, vMirrorClip.w) * 0.5 + 0.5;
  float distortScale = mix(0.036, 0.012, smoothstep(8.0, 95.0, distCam)) * smoothstep(0.0, 0.35, depth);
  vec2 uvCenter = clamp(projUv + vec2(n.x * 0.62, n.z * 1.42) * distortScale, vec2(0.004), vec2(0.996));

  float blurRad = (1.1 + windGain * 2.2 + smoothstep(14.0, 85.0, distCam) * 2.6) * (1.0 - leeCalm * 0.45);
  float mipLod = clamp(log2(max(1.0, blurRad)) * 0.72, 0.0, 4.2);
  vec2 hStep = vec2(blurRad * 0.55 / max(1.0, uMirrorSize.x), 0.0);
  vec2 vStep = vec2(0.0, blurRad * 1.28 / max(1.0, uMirrorSize.y));

  vec3 refl = textureLod(uMirrorTex, uvCenter, mipLod).rgb * 0.36
            + textureLod(uMirrorTex, clamp(uvCenter + vStep, vec2(0.003), vec2(0.997)), mipLod).rgb * 0.17
            + textureLod(uMirrorTex, clamp(uvCenter - vStep, vec2(0.003), vec2(0.997)), mipLod).rgb * 0.17
            + textureLod(uMirrorTex, clamp(uvCenter + hStep, vec2(0.003), vec2(0.997)), mipLod).rgb * 0.15
            + textureLod(uMirrorTex, clamp(uvCenter - hStep, vec2(0.003), vec2(0.997)), mipLod).rgb * 0.15;

  refl *= 1.0 - 0.34 * openLake * (1.0 - visibleFacet);

  // Exact unpolarized dielectric Fresnel for water (n = 1.334) + grazing roughness tail
  float cosI = clamp(dot(view, n), 0.015, 1.0);
  float cosT = sqrt(1.0 - (1.0 - cosI * cosI) / (1.334 * 1.334));
  float rs = (cosI - 1.334 * cosT) / (cosI + 1.334 * cosT);
  float rp = (1.334 * cosI - cosT) / (1.334 * cosI + cosT);
  float fresnel = 0.5 * (rs * rs + rp * rp);
  float grazingTail = pow(1.0 - max(0.02, cosI - 0.10 - 0.08 * windGain), 5.0);
  float avgF = mix(fresnel, 0.0204 + 0.9796 * grazingTail, clamp(0.22 + 0.22 * windGain, 0.0, 0.60));

  // Deep cold water body + shallow shoreline bed refraction
  vec3 deepDay = mix(vec3(0.0052, 0.0142, 0.0267), vec3(0.0068, 0.0165, 0.030), uGolden);
  vec3 deepNight = vec3(0.0018, 0.0044, 0.0068);
  vec3 deep = mix(deepDay, deepNight, uNightPhase);
  vec3 body = deep;

  if (depth > 0.0 && depth < 3.6 && distCam < 95.0) {
    vec3 refracted = refract(-view, n, 1.0 / 1.334);
    vec3 bed = evalLakebed(p, depth, refracted);
    body = mix(deep, bed, smoothstep(3.6, 0.05, depth));
  }

  vec3 waterCol = mix(body, refl, avgF);

  // Specular sun / moon glints across capillary wave crests
  vec3 lightDir = normalize(mix(
    mix(vec3(-0.56, 0.085, -0.82), vec3(-0.68, 0.15, -0.71), uGolden),
    vec3(0.32, 0.38, -0.78),
    uNightPhase
  ));
  vec3 halfVec = normalize(lightDir + view);
  float spec = pow(max(0.0, dot(n, halfVec)), 175.0) * smoothstep(0.04, 0.45, depth) * (1.0 - uStorm * 0.82);
  vec3 specCol = mix(mix(vec3(1.0, 0.62, 0.40), vec3(1.5, 1.05, 0.65), uGolden), vec3(0.68, 0.86, 1.0), uNightPhase);
  waterCol += specCol * spec * mix(1.05, 0.72, uNightPhase);

  // Subtle frothy Kelvin wake crest highlight when rowing
  float speed = length(uBoatVel);
  if (speed > 0.15) {
    vec2 fwd = uBoatVel / speed;
    vec2 side = vec2(-fwd.y, fwd.x);
    vec2 rel = p - uBoatPos;
    float behind = -dot(rel, fwd);
    float lat = abs(dot(rel, side));
    if (behind > -0.6 && behind < 12.0) {
      float armDist = abs(lat - max(0.0, behind + 0.6) * 0.36);
      float foam = exp(-pow(armDist / 0.18, 2.0)) * exp(-max(0.0, behind) * 0.22) * clamp(speed * 0.55, 0.0, 1.0);
      waterCol += vec3(0.16, 0.20, 0.24) * foam * 0.48;
    }
  }

  // Early-winter fractured crystalline shore-ice rim along shallow ledges
  float icePlate = noise2(p * 1.9) * 0.16 + noise2(p * 7.2) * 0.08;
  float iceRim = 1.0 - smoothstep(0.02, 0.32, depth + icePlate - 0.08);
  vec3 iceColNight = vec3(0.09, 0.14, 0.19) + refl * 0.32;
  vec3 iceColDusk = vec3(0.34, 0.42, 0.53) + refl * 0.32;
  vec3 iceCol = mix(iceColDusk, iceColNight, uNightPhase);
  float iceSparkle = smoothstep(0.84, 0.98, noise2(p * 22.0)) * 0.16;

  vec3 col = mix(waterCol, iceCol + iceSparkle, iceRim * 0.76);

  float fogFactor = 1.0 - exp(-pow(distCam * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  float edgeAlpha = smoothstep(-0.04, 0.05, depth);
  gl_FragColor = vec4(col, edgeAlpha);
}
`;

export function buildLake(scene, renderer, groundHeight, boatPos = new THREE.Vector2(1.8, -7.2), boatVel = new THREE.Vector2(0, 0)) {
  const target = new THREE.WebGLRenderTarget(640, 400, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: true,
  });
  target.texture.generateMipmaps = true;

  const mirrorCam = new THREE.PerspectiveCamera(65, 1, 0.1, 1400);
  const mirrorMatrix = new THREE.Matrix4();
  const clipPlane = new THREE.Plane();
  const clipVec = new THREE.Vector4();
  const qVec = new THREE.Vector4();
  const waterNormal = new THREE.Vector3(0, 1, 0);
  const lookDir = new THREE.Vector3();
  const targetPoint = new THREE.Vector3();

  const width = 520;
  const depth = 360;
  const segX = 110;
  const segZ = 90;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const bedDepths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 165;
    pos.setZ(i, z);
    const gh = groundHeight(x, z);
    bedDepths[i] = z < -30 ? 3.5 : -gh;
  }
  geo.setAttribute('aBedDepth', new THREE.BufferAttribute(bedDepths, 1));

  const uniforms = {
    uMirrorTex: { value: target.texture },
    uMirrorSize: { value: new THREE.Vector2(640, 400) },
    uMirrorMatrix: { value: mirrorMatrix },
    uTime: { value: 0 },
    uNightPhase: { value: 1.0 },
    uStorm: { value: 0.0 },
    uGolden: { value: 0.0 },
    uCameraPos: { value: new THREE.Vector3() },
    uBoatPos: { value: boatPos },
    uBoatVel: { value: boatVel },
    uBoatYaw: { value: 0.26 },
    uBoatY: { value: 0.05 },
    uFogColor: { value: new THREE.Color('#09131e') },
    uFogDensity: { value: 0.0044 },
  };

  const lakeMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: lakeVertexShader,
    fragmentShader: lakeFragmentShader,
    transparent: true,
    depthWrite: true,
  });

  const lakeMesh = new THREE.Mesh(geo, lakeMat);
  lakeMesh.position.y = 0;
  lakeMesh.name = 'lake';
  scene.add(lakeMesh);

  function resize(w, h) {
    const scale = 0.60;
    const rw = Math.max(256, Math.round(w * scale));
    const rh = Math.max(160, Math.round(h * scale));
    target.setSize(rw, rh);
    uniforms.uMirrorSize.value.set(rw, rh);
  }

  function update(camera, time, skyState, boatYaw = 0.26, boatY = 0.05) {
    uniforms.uTime.value = time;
    uniforms.uNightPhase.value = skyState.nightPhase;
    uniforms.uStorm.value = skyState.stormIntensity ?? 0;
    uniforms.uGolden.value = skyState.goldenPhase ?? 0;
    uniforms.uBoatYaw.value = boatYaw;
    uniforms.uBoatY.value = boatY;
    uniforms.uCameraPos.value.copy(camera.position);
    if (scene.fog) {
      uniforms.uFogColor.value.copy(scene.fog.color);
      uniforms.uFogDensity.value = scene.fog.density;
    }

    camera.updateMatrixWorld();
    camera.getWorldDirection(lookDir);
    lookDir.y *= -1;

    mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    mirrorCam.up.set(0, 1, 0);
    targetPoint.copy(mirrorCam.position).add(lookDir);
    mirrorCam.lookAt(targetPoint);
    mirrorCam.fov = Math.min(110, camera.fov * 1.18);
    mirrorCam.aspect = camera.aspect;
    mirrorCam.near = camera.near;
    mirrorCam.far = camera.far;
    mirrorCam.updateProjectionMatrix();
    mirrorCam.updateMatrixWorld();

    const p = mirrorCam.projectionMatrix.elements;
    clipPlane.set(waterNormal, 0.03).applyMatrix4(mirrorCam.matrixWorldInverse);
    clipVec.set(clipPlane.normal.x, clipPlane.normal.y, clipPlane.normal.z, clipPlane.constant);
    qVec.set(
      (Math.sign(clipVec.x) + p[8]) / p[0],
      (Math.sign(clipVec.y) + p[9]) / p[5],
      -1,
      (1 + p[10]) / p[14]
    );
    const denom = clipVec.dot(qVec);
    if (Math.abs(denom) > 1e-4) {
      clipVec.multiplyScalar(2.0 / denom);
      p[2] = clipVec.x;
      p[6] = clipVec.y;
      p[10] = clipVec.z + 1.0;
      p[14] = clipVec.w;
    }

    mirrorMatrix.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    lakeMesh.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    lakeMesh.visible = true;
  }

  return {
    mesh: lakeMesh,
    resize,
    update,
  };
}
