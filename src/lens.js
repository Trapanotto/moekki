import * as THREE from 'three';

const fullscreenVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const bloomExtractFrag = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(0.88, 1.65, lum);
  gl_FragColor = vec4(c * soft * 0.65, 1.0);
}
`;

const bloomBlurFrag = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uTexelStep;
varying vec2 vUv;

void main() {
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
  sum += texture2D(tDiffuse, vUv + uTexelStep * 1.3846).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv - uTexelStep * 1.3846).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv + uTexelStep * 3.2308).rgb * 0.070270;
  sum += texture2D(tDiffuse, vUv - uTexelStep * 3.2308).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}
`;

const lensCompositeFrag = /* glsl */ `
uniform sampler2D uRadiance;
uniform sampler2D uBloom;
uniform sampler2D uDepthMap;
uniform vec2 uTexel;
uniform vec2 uClipRange;
uniform float uSensorPixels;
uniform float uGrainFrame;
uniform float uBloomStrength;
varying vec2 vUv;

float perceptualY(vec3 v) {
  return sqrt(max(0.0, dot(v, vec3(0.2126, 0.7152, 0.0722))));
}

float filmGrain(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * vec3(0.1031, 0.11369, 0.13787));
  h += dot(h, h.yzx + 19.19);
  return fract((h.x + h.y) * h.z);
}

void main() {
  vec2 q = vUv;
  vec3 C = texture2D(uRadiance, q).rgb;
  vec3 NW = texture2D(uRadiance, q + uTexel * vec2(-0.66, 0.66)).rgb;
  vec3 NE = texture2D(uRadiance, q + uTexel * vec2(0.66, 0.66)).rgb;
  vec3 SW = texture2D(uRadiance, q + uTexel * vec2(-0.66, -0.66)).rgb;
  vec3 SE = texture2D(uRadiance, q + uTexel * vec2(0.66, -0.66)).rgb;

  float nw = perceptualY(NW);
  float ne = perceptualY(NE);
  float sw = perceptualY(SW);
  float se = perceptualY(SE);
  float center = perceptualY(C);

  float low = min(center, min(min(nw, ne), min(sw, se)));
  float high = max(center, max(max(nw, ne), max(sw, se)));

  if (high - low > max(0.028, high * 0.11)) {
    vec2 axis = vec2(sw + se - nw - ne, nw + sw - ne - se);
    axis = clamp(axis / (min(abs(axis.x), abs(axis.y)) + 0.02 + 0.028 * (nw + ne + sw + se)), -3.0, 3.0) * uTexel;
    vec3 edge = 0.5 * (texture2D(uRadiance, q - axis * 0.30).rgb + texture2D(uRadiance, q + axis * 0.30).rgb);
    if (perceptualY(edge) >= low && perceptualY(edge) <= high) {
      C = mix(C, edge, 0.65);
    }
  }

  // Subtle 24mm landscape depth-of-field softening for distant / ultra-near blur
  float d = texture2D(uDepthMap, q).r;
  float z = uClipRange.x * uClipRange.y / max(0.0001, uClipRange.y - d * (uClipRange.y - uClipRange.x));
  float coc = clamp(0.00105 * uSensorPixels * abs(1.0 / max(0.12, z) - 1.0 / 8.5), 0.0, 1.0);
  C = mix(C, (NW + NE + SW + SE) * 0.25, 0.42 * coc * coc);

  // Subtle optical halation / bloom on lanterns, flames & aurora core
  vec3 bloom = texture2D(uBloom, q).rgb;
  C += bloom * uBloomStrength;

  // Optical fall-off of a corrected 24mm lens
  vec2 r = (q - 0.5) * vec2(1.42, 1.0);
  C *= 1.0 - 0.095 * dot(r, r);

  gl_FragColor = vec4(C, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  // Subtle sensor grain weighted toward darker shadows
  float density = 0.0022 * (0.58 + 0.55 * (1.0 - smoothstep(0.18, 0.82, center)));
  gl_FragColor.rgb += density * (filmGrain(gl_FragCoord.xy + uGrainFrame) - filmGrain(gl_FragCoord.yx + uGrainFrame + 173.0));
}
`;

export function createPhotographicLens(renderer, scene, camera) {
  const hdrTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  hdrTarget.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);

  const bloomA = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const bloomB = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const extractMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: hdrTarget.texture } },
    vertexShader: fullscreenVertexShader,
    fragmentShader: bloomExtractFrag,
    depthTest: false,
    depthWrite: false,
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: bloomA.texture },
      uTexelStep: { value: new THREE.Vector2(1 / 320, 0) },
    },
    vertexShader: fullscreenVertexShader,
    fragmentShader: bloomBlurFrag,
    depthTest: false,
    depthWrite: false,
  });

  const compUniforms = {
    uRadiance: { value: hdrTarget.texture },
    uBloom: { value: bloomA.texture },
    uDepthMap: { value: hdrTarget.depthTexture },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uClipRange: { value: new THREE.Vector2(camera.near, camera.far) },
    uSensorPixels: { value: 720 },
    uGrainFrame: { value: 0 },
    uBloomStrength: { value: 0.28 },
  };

  const compMat = new THREE.ShaderMaterial({
    uniforms: compUniforms,
    vertexShader: fullscreenVertexShader,
    fragmentShader: lensCompositeFrag,
    depthTest: false,
    depthWrite: false,
  });

  const quadMesh = new THREE.Mesh(quadGeo, compMat);
  quadMesh.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(quadMesh);

  let bloomW = 320;
  let bloomH = 180;
  const drawSize = new THREE.Vector2();

  function resize() {
    renderer.getDrawingBufferSize(drawSize);
    const w = Math.max(1, drawSize.x);
    const h = Math.max(1, drawSize.y);
    hdrTarget.setSize(w, h);
    compUniforms.uTexel.value.set(1 / w, 1 / h);
    compUniforms.uSensorPixels.value = h;

    bloomW = Math.max(120, Math.round(w * 0.25));
    bloomH = Math.max(80, Math.round(h * 0.25));
    bloomA.setSize(bloomW, bloomH);
    bloomB.setSize(bloomW, bloomH);
  }

  function render(time) {
    compUniforms.uGrainFrame.value = Math.floor(time * 12) % 251;
    compUniforms.uClipRange.value.set(camera.near, camera.far);

    // 1. Render scene into linear HDR target
    renderer.setRenderTarget(hdrTarget);
    renderer.clear();
    renderer.render(scene, camera);

    // 2. Extract highlights + 2-pass separable soft bloom at quarter res
    quadMesh.material = extractMat;
    renderer.setRenderTarget(bloomA);
    renderer.render(postScene, orthoCam);

    quadMesh.material = blurMat;
    blurMat.uniforms.tDiffuse.value = bloomA.texture;
    blurMat.uniforms.uTexelStep.value.set(1.25 / bloomW, 0);
    renderer.setRenderTarget(bloomB);
    renderer.render(postScene, orthoCam);

    blurMat.uniforms.tDiffuse.value = bloomB.texture;
    blurMat.uniforms.uTexelStep.value.set(0, 1.25 / bloomH);
    renderer.setRenderTarget(bloomA);
    renderer.render(postScene, orthoCam);

    // 3. Final ACESFilmic composite + FXAA + DoF + vignette + film grain to screen
    quadMesh.material = compMat;
    renderer.setRenderTarget(null);
    renderer.render(postScene, orthoCam);
  }

  return {
    resize,
    render,
  };
}
