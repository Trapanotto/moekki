import * as THREE from 'three';
import { clamp, fbm2, lerp, mulberry32, ridged2, smoothstep } from './noise.js';

function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? clamp((wx * vx + wz * vz) / lenSq, 0, 1) : 0;
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

export function pathMask(x, z) {
  const segs = [
    [-7.5, 7.6, 0.4, 8.2],
    [0.4, 8.2, 4.9, 3.3],
    [4.9, 3.3, 4.2, 2.0],
    [-7.5, 7.6, -1.2, 14.0],
    [-5.8, 7.2, -3.2, 4.4],
    // Scenic expanded wilderness trails: West Shore, Ridge Trail to Laavu, East Shore
    [-7.5, 7.6, -21.0, 7.2],
    [-21.0, 7.2, -35.0, 8.8],
    [-1.2, 14.0, -3.5, 25.0],
    [-3.5, 25.0, -8.0, 42.5],
    [4.9, 3.3, 19.5, 6.2],
    [19.5, 6.2, 36.0, 9.2],
  ];
  let minD2 = Infinity;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const d2 = distToSegmentSq(x, z, s[0], s[1], s[2], s[3]);
    if (d2 < minD2) minD2 = d2;
  }
  const d = Math.sqrt(minD2);
  return 1 - smoothstep(0.55, 1.45, d);
}

export function groundHeight(x, z) {
  const shoreCurve =
    1.15 * Math.sin(x * 0.085 + 0.6) +
    0.55 * Math.cos(x * 0.21 - 0.4) +
    0.85 * (fbm2(x * 0.04, 1.7, 3, 2.0, 0.5, 301) - 0.5);

  const zShore = 1.6 + shoreCurve;
  const inland = z - zShore;

  let h;
  if (inland >= 0) {
    const rise = 0.22 * inland + 0.45 * Math.sqrt(inland);
    const undulation = (fbm2(x * 0.045, z * 0.045, 4, 2.0, 0.5, 512) - 0.5) * 1.45 * smoothstep(0.5, 8.0, inland);
    const backRidge = smoothstep(22, 55, z) * (2.6 + 2.2 * ridged2(x * 0.03, z * 0.03, 3, 777));
    // Subtle wind-sculpted 3D sastrugi snowdrift dunes on snowy slopes
    const sastrugi =
      (Math.sin(x * 0.68 + z * 0.34 + fbm2(x * 0.25, z * 0.25, 2, 2, 0.5, 111) * 2.5) * 0.048 +
        (fbm2(x * 0.32, z * 0.72, 3, 2, 0.5, 222) - 0.5) * 0.085) *
      smoothstep(0.8, 3.2, inland);
    h = 0.14 + rise * 0.48 + undulation + backRidge + sastrugi;
  } else {
    const d = -inland;
    const shelf = -0.35 * smoothstep(0, 3.2, d) - 1.9 * smoothstep(1.5, 14.0, d);
    const bedNoise = (fbm2(x * 0.07, z * 0.07, 3, 2.0, 0.5, 619) - 0.5) * 0.3;
    h = 0.14 + shelf + bedNoise * smoothstep(1.0, 6.0, d);
  }

  // Grade flat building pads & dock shore approach
  const dMokki = Math.hypot((x + 7.5) / 4.4, (z - 11.0) / 4.2);
  h = lerp(h, 1.35, 1 - smoothstep(0.65, 1.28, dMokki));

  const dChop = Math.hypot((x - 0.8) / 3.8, (z - 9.5) / 3.6);
  h = lerp(h, 1.25, 1 - smoothstep(0.6, 1.25, dChop));

  const dSauna = Math.hypot((x - 6.2) / 3.2, (z - 4.0) / 3.0);
  h = lerp(h, 0.68, 1 - smoothstep(0.62, 1.22, dSauna));

  const dDock = Math.hypot((x - 4.2) / 1.8, (z - 2.15) / 1.5);
  h = lerp(h, 0.36, 1 - smoothstep(0.5, 1.18, dDock));

  // Grade gentle pads for expanded wilderness landmarks: Lapland Laavu ridge & Western Lookout
  const dLaavu = Math.hypot((x + 8.0) / 4.2, (z - 44.0) / 4.0);
  h = lerp(h, 7.6, 1 - smoothstep(0.55, 1.25, dLaavu));

  const dWestLookout = Math.hypot((x + 35.0) / 3.4, (z - 8.8) / 3.2);
  h = lerp(h, 1.45, 1 - smoothstep(0.55, 1.25, dWestLookout));

  const inDockChannel = (1 - smoothstep(1.2, 3.8, Math.abs(x - 4.2))) * smoothstep(0.8, -2.5, z);
  h = lerp(h, Math.min(h, -0.75 - 0.12 * Math.max(0, -z)), inDockChannel * 0.85);

  return h;
}

export function surfaceType(x, z, floorZone) {
  if (floorZone === 'mokki' || floorZone === 'sauna') return 'wood';
  if (floorZone === 'dock') return 'dock';
  const h = groundHeight(x, z);
  if (h < 0.22) return 'stone';
  return 'snow';
}

export function buildTerrain(scene, textures) {
  const sizeX = 220;
  const sizeZ = 160;
  const segX = 320;
  const segZ = 256;
  const centerZ = 34;

  const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const snowMasks = new Float32Array(pos.count);

  const snowBright = new THREE.Color('#dfe8f2');
  const snowShadow = new THREE.Color('#b6c5d6');
  const pathSnow = new THREE.Color('#97a4b2');
  const graniteWet = new THREE.Color('#1d2026');
  const graniteDry = new THREE.Color('#5a5b5f');
  const mossColor = new THREE.Color('#4d583e');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + centerZ;
    pos.setZ(i, z);

    const h = groundHeight(x, z);
    pos.setY(i, h);

    const n1 = fbm2(x * 0.22, z * 0.22, 3, 2.0, 0.5, 901);
    const n2 = fbm2(x * 0.08, z * 0.08, 3, 2.0, 0.5, 912);
    const path = pathMask(x, z);

    const snowCover = smoothstep(0.14, 0.52, h + (n1 - 0.45) * 0.28);
    const mossPatch = smoothstep(0.58, 0.8, n2) * (1 - smoothstep(0.25, 0.9, h));

    tmpColor.copy(graniteDry).lerp(mossColor, mossPatch * 0.65);
    const wetBlend = 1 - smoothstep(-0.06, 0.24, h);
    tmpColor.lerp(graniteWet, wetBlend);

    const snowTone = snowShadow.clone().lerp(snowBright, clamp(0.45 + n1 * 0.55, 0, 1));
    tmpColor.lerp(snowTone, snowCover * (1 - path * 0.25));
    tmpColor.lerp(pathSnow, path * snowCover * 0.64);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
    snowMasks[i] = snowCover;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSnowMask', new THREE.BufferAttribute(snowMasks, 1));
  geo.computeVertexNormals();

  // ---------------- DYNAMIC 2048x2048 3D SNOW FOOTPRINT, HOOF & PAW HEIGHTFIELD ----------------
  const trackRes = 2048;
  const trackMinX = -24;
  const trackMinZ = -2;
  const trackSpanX = 48;
  const trackSpanZ = 34;

  const trackCanvas = document.createElement('canvas');
  trackCanvas.width = trackCanvas.height = trackRes;
  const trackCtx = trackCanvas.getContext('2d');
  trackCtx.fillStyle = 'rgb(128,128,128)';
  trackCtx.fillRect(0, 0, trackRes, trackRes);

  const trackTex = new THREE.CanvasTexture(trackCanvas);
  trackTex.wrapS = THREE.ClampToEdgeWrapping;
  trackTex.wrapT = THREE.ClampToEdgeWrapping;
  trackTex.minFilter = THREE.LinearFilter;
  trackTex.magFilter = THREE.LinearFilter;
  trackTex.generateMipmaps = false;
  trackTex.needsUpdate = true;

  const pxPerMX = trackRes / trackSpanX;
  const pxPerMZ = trackRes / trackSpanZ;
  const ppm = (pxPerMX + pxPerMZ) * 0.5;

  function fillSoftEllipse(ctx, cx, cy, rx, ry, innerVal, innerAlpha, midAlpha = 0.65) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.0);
    g.addColorStop(0.0, `rgba(${innerVal},${innerVal},${innerVal},${innerAlpha})`);
    g.addColorStop(0.72, `rgba(${innerVal + 14},${innerVal + 14},${innerVal + 14},${innerAlpha * midAlpha})`);
    g.addColorStop(1.0, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function stampTrack(x, z, yaw, isLeft = true, depth = 1.0, scale = 1.0, type = 'boot') {
    const sideOffset = isLeft === null ? 0 : (isLeft ? -0.115 : 0.115) * scale;
    const rx = x + Math.cos(yaw) * sideOffset;
    const rz = z - Math.sin(yaw) * sideOffset;
    const u = (rx - trackMinX) / trackSpanX;
    const v = (rz - trackMinZ) / trackSpanZ;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;

    const px = u * trackRes;
    const py = (1 - v) * trackRes;
    const d = clamp(depth, 0.15, 1.15);

    trackCtx.save();
    trackCtx.translate(px, py);
    trackCtx.rotate(yaw);
    // Normalize meter space so print shapes stay true in world meters
    trackCtx.scale(pxPerMX / ppm, pxPerMZ / ppm);
    const m = ppm * scale;

    if (type === 'hoof') {
      // Reindeer (Poro) cloven hoof + cleft ridge + dual rear dewclaws
      fillSoftEllipse(trackCtx, 0, 0.005 * m, 0.072 * m, 0.082 * m, 228, 0.68 * d, 0.65);

      for (const side of [-1, 1]) {
        trackCtx.save();
        trackCtx.translate(side * 0.026 * m, 0.014 * m);
        trackCtx.rotate(side * -0.22);
        fillSoftEllipse(trackCtx, 0, 0, 0.019 * m, 0.046 * m, 18, 0.95 * d, 0.72);
        trackCtx.restore();

        // Small rear dewclaw dimples
        fillSoftEllipse(trackCtx, side * 0.022 * m, -0.048 * m, 0.011 * m, 0.012 * m, 34, 0.85 * d, 0.6);
      }

      // Uncompacted raised central snow ridge cleft separating the two hoof halves
      fillSoftEllipse(trackCtx, 0, 0.010 * m, 0.008 * m, 0.036 * m, 148, 0.86 * d, 0.5);
    } else if (type === 'paw') {
      // Arctic Fox (Naali) dainty canine paw: 1 central heel pad + 4 oval toe pads
      fillSoftEllipse(trackCtx, 0, 0, 0.044 * m, 0.052 * m, 214, 0.58 * d, 0.6);
      // Central metacarpal pad
      fillSoftEllipse(trackCtx, 0, -0.019 * m, 0.014 * m, 0.012 * m, 24, 0.92 * d, 0.7);
      // Inner and outer toes in arc
      const toes = [
        [-0.011, 0.022, -0.14],
        [0.011, 0.022, 0.14],
        [-0.024, 0.006, -0.35],
        [0.024, 0.006, 0.35],
      ];
      for (const [tx, ty, rot] of toes) {
        trackCtx.save();
        trackCtx.translate(tx * m, ty * m);
        trackCtx.rotate(rot);
        fillSoftEllipse(trackCtx, 0, 0, 0.0085 * m, 0.0115 * m, 22, 0.92 * d, 0.72);
        trackCtx.restore();
      }
    } else {
      // Detailed winter boot: displaced snow rim, anatomical sole, arch waist, heel block & lug treads
      const mirror = isLeft ? -1 : 1;
      trackCtx.scale(mirror, 1);

      // Displaced outer snow rim (fuller at toe push-off +Y)
      fillSoftEllipse(trackCtx, 0.004 * m, 0.055 * m, 0.088 * m, 0.145 * m, 234, 0.74 * d, 0.62);
      fillSoftEllipse(trackCtx, 0.0, -0.088 * m, 0.076 * m, 0.095 * m, 228, 0.66 * d, 0.6);

      // Heel block cavity
      fillSoftEllipse(trackCtx, -0.002 * m, -0.096 * m, 0.046 * m, 0.054 * m, 16, 0.96 * d, 0.78);
      // Raised arched midfoot waist
      fillSoftEllipse(trackCtx, 0.004 * m, -0.016 * m, 0.036 * m, 0.042 * m, 76, 0.74 * d, 0.65);
      // Forefoot ball + rounded toe box cavity
      fillSoftEllipse(trackCtx, 0.005 * m, 0.068 * m, 0.057 * m, 0.086 * m, 22, 0.94 * d, 0.78);

      // Transverse snow-boot lug tread ridges pressing slightly up inside forefoot & heel
      trackCtx.lineCap = 'round';
      trackCtx.strokeStyle = `rgba(98,98,98,${(0.76 * d).toFixed(2)})`;
      trackCtx.lineWidth = Math.max(1.2, 0.009 * m);
      for (const ly of [0.024, 0.050, 0.076, 0.102, 0.125]) {
        const w = ly > 0.11 ? 0.028 : 0.040;
        trackCtx.beginPath();
        trackCtx.moveTo((0.005 - w) * m, ly * m);
        trackCtx.lineTo((0.005 + w) * m, ly * m);
        trackCtx.stroke();
      }
      for (const hy of [-0.122, -0.098, -0.074]) {
        trackCtx.beginPath();
        trackCtx.moveTo(-0.032 * m, hy * m);
        trackCtx.lineTo(0.028 * m, hy * m);
        trackCtx.stroke();
      }
    }

    trackCtx.restore();
    trackTex.needsUpdate = true;
  }

  // Pre-stamp weathered footsteps connecting Mökki porch -> chopping yard -> campfire -> dock
  const trailPts = [
    [-7.5, 7.2, -1.6], [-6.8, 7.35, -1.55], [-6.1, 7.5, -1.5], [-5.3, 7.65, -1.5],
    [-4.5, 7.8, -1.5], [-3.7, 7.95, -1.5], [-2.9, 8.05, -1.5], [-2.1, 8.12, -1.5],
    [-1.3, 8.2, -1.48], [-0.5, 8.28, -1.45], [0.25, 8.15, -1.9], [0.95, 7.65, -2.3],
    [1.65, 6.85, -2.4], [2.35, 6.05, -2.4], [3.05, 5.2, -2.45], [3.65, 4.35, -2.5],
    [4.05, 3.45, -2.85], [4.2, 2.55, -3.1],
    [-4.8, 6.2, -2.5], [-4.25, 5.55, -2.5], [-3.75, 4.9, -2.4],
  ];
  trailPts.forEach((p, idx) => stampTrack(p[0], p[1], p[2], idx % 2 === 0, 0.86, 1.0, 'boot'));

  // Pre-stamp subtle reindeer cloven hoof prints & arctic fox paw prints
  const reindeerTrail = [
    [-8.5, 4.9, -1.15], [-8.0, 4.7, -1.15], [-7.5, 4.55, -1.15], [-6.95, 4.4, -1.15],
  ];
  reindeerTrail.forEach((p, idx) => stampTrack(p[0], p[1], p[2], idx % 2 === 0, 0.88, 1.0, 'hoof'));

  const foxTrail = [
    [1.55, 6.38, 1.25], [1.85, 6.32, 1.25], [2.15, 6.26, 1.25], [2.45, 6.2, 1.25], [2.85, 6.14, 1.25],
  ];
  foxTrail.forEach((p, idx) => stampTrack(p[0], p[1], p[2], idx % 2 === 0, 0.82, 1.0, 'paw'));

  const terrainUniforms = {
    uSnowGrains: { value: textures.snowGrains },
    uTrackMap: { value: trackTex },
    uNightPhase: { value: 1.0 },
    uGolden: { value: 0.0 },
    uSparkleLightDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.02,
  });

  // High-detail snow shader: Sastrugi grains + 3D boot-track heightmap + Glacial SSS + Ice-crystal sparkle
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowGrains = terrainUniforms.uSnowGrains;
    shader.uniforms.uTrackMap = terrainUniforms.uTrackMap;
    shader.uniforms.uNightPhase = terrainUniforms.uNightPhase;
    shader.uniforms.uGolden = terrainUniforms.uGolden;
    shader.uniforms.uSparkleLightDir = terrainUniforms.uSparkleLightDir;

    shader.vertexShader =
      'attribute float aSnowMask;\nvarying vec3 vTerrainWp;\nvarying float vSnowMask;\n' +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vTerrainWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vSnowMask = aSnowMask;`
    );

    shader.fragmentShader =
      `uniform sampler2D uSnowGrains;
      uniform sampler2D uTrackMap;
      uniform float uNightPhase;
      uniform float uGolden;
      uniform vec3 uSparkleLightDir;
      varying vec3 vTerrainWp;
      varying float vSnowMask;
      float sparkleHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }\n` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 snowUv = vTerrainWp.xz / 1.68;
      mat2 rotGrains = mat2(0.766, 0.643, -0.643, 0.766);
      vec4 g1 = texture2D(uSnowGrains, snowUv);
      vec4 g2 = texture2D(uSnowGrains, rotGrains * (snowUv * 2.57) + vec2(0.19, 0.31));
      float windHollowAO = (g1.b * 0.74 + g2.b * 0.32) * vSnowMask;
      float glintTex = (g1.a + g2.a * 0.38) * vSnowMask;

      // Dynamic 2048x2048 3D boot/hoof/paw track heightmap with 4-step steep parallax relief
      vec3 viewW = normalize(cameraPosition - vTerrainWp);
      vec2 tUv = (vTerrainWp.xz - vec2(${trackMinX.toFixed(1)}, ${trackMinZ.toFixed(1)})) / vec2(${trackSpanX.toFixed(1)}, ${trackSpanZ.toFixed(1)});
      float inTrackBounds = step(0.01, tUv.x) * step(tUv.x, 0.99) * step(0.01, tUv.y) * step(tUv.y, 0.99);
      float tRaw = mix(0.5, texture2D(uTrackMap, clamp(tUv, 0.0, 1.0)).r, inTrackBounds);
      vec2 tUvP = clamp(tUv, 0.0, 1.0);
      if (inTrackBounds > 0.5 && abs(tRaw - 0.5) > 0.006) {
        vec2 pDir = viewW.xz / max(0.35, viewW.y);
        vec2 maxParallaxUv = (pDir * min(1.0, 1.8 / max(0.01, length(pDir))) * 0.042) / vec2(${trackSpanX.toFixed(1)}, ${trackSpanZ.toFixed(1)});
        for (int pi = 0; pi < 4; pi++) {
          float hSamp = texture2D(uTrackMap, tUvP).r;
          vec2 targetUv = clamp(tUv + maxParallaxUv * ((hSamp - 0.5) * 2.0), 0.0, 1.0);
          tUvP = mix(tUvP, targetUv, 0.55);
        }
      }

      float texelTrack = 1.0 / ${trackRes}.0;
      float tC = mix(0.5, texture2D(uTrackMap, tUvP).r, inTrackBounds);
      float tL = mix(0.5, texture2D(uTrackMap, clamp(tUvP - vec2(texelTrack, 0.0), 0.0, 1.0)).r, inTrackBounds);
      float tR = mix(0.5, texture2D(uTrackMap, clamp(tUvP + vec2(texelTrack, 0.0), 0.0, 1.0)).r, inTrackBounds);
      float tD = mix(0.5, texture2D(uTrackMap, clamp(tUvP - vec2(0.0, texelTrack), 0.0, 1.0)).r, inTrackBounds);
      float tU = mix(0.5, texture2D(uTrackMap, clamp(tUvP + vec2(0.0, texelTrack), 0.0, 1.0)).r, inTrackBounds);

      vec2 sunTrackDir = normalize(uSparkleLightDir.xz + vec2(1e-5)) * texelTrack;
      float tSun1 = mix(0.5, texture2D(uTrackMap, clamp(tUvP + sunTrackDir * 2.2, 0.0, 1.0)).r, inTrackBounds);
      float tSun2 = mix(0.5, texture2D(uTrackMap, clamp(tUvP + sunTrackDir * 4.5, 0.0, 1.0)).r, inTrackBounds);
      float trackShadow = clamp((max(tSun1, tSun2) - tC) * 3.4, 0.0, 0.85) * vSnowMask * inTrackBounds;

      float trackCavity = clamp((0.5 - tC) * 2.1, 0.0, 1.0) * vSnowMask;
      float trackLip = clamp((tC - 0.5) * 2.1, 0.0, 1.0) * vSnowMask;

      // Glacial ice-blue Subsurface Scattering & cavity micro-shadows in wind hollows & tracks
      vec3 sssTint = mix(vec3(1.0), vec3(0.62, 0.80, 1.0), clamp(windHollowAO * 0.70 + trackCavity * 0.92 + trackShadow * 0.45, 0.0, 1.0));
      diffuseColor.rgb *= sssTint * (1.0 - windHollowAO * 0.22 - trackCavity * 0.26 - trackShadow * 0.28) + trackLip * 0.085;

      // Warm forward/back subsurface glow along sunlit snow crests
      float forwardScatter = pow(max(0.0, dot(viewW, -uSparkleLightDir)), 3.0) * (1.0 - windHollowAO);
      diffuseColor.rgb += vec3(0.18, 0.13, 0.08) * forwardScatter * (1.0 - uNightPhase) * (0.4 + 0.8 * uGolden) * vSnowMask;

      // View-dependent snow ice-crystal micro-sparkle (jittered sub-cell pinpoint glints)
      vec2 spCoord = vTerrainWp.xz * 42.0;
      vec2 spCell = floor(spCoord);
      vec2 spF = fract(spCoord);
      float spRnd = sparkleHash(spCell);
      float spRnd2 = sparkleHash(spCell + 19.7);
      vec2 spCenter = vec2(spRnd, spRnd2) * 0.72 + 0.14;
      float spPinpoint = smoothstep(0.26, 0.03, length(spF - spCenter));
      vec3 crystalN = normalize(vec3((spRnd - 0.5) * 0.9, 1.0, (spRnd2 - 0.5) * 0.9));
      vec3 halfSp = normalize(uSparkleLightDir + viewW);
      float specFlash = pow(max(0.0, dot(crystalN, halfSp)), 72.0) * step(0.88, spRnd) * spPinpoint;
      float distSpFade = 1.0 - smoothstep(9.0, 28.0, length(cameraPosition - vTerrainWp));
      vec3 spCol = mix(vec3(0.72, 0.92, 1.0), vec3(1.0, 0.90, 0.76), uGolden * (1.0 - uNightPhase));
      diffuseColor.rgb += (vec3(0.045, 0.060, 0.080) * glintTex + spCol * specFlash * 0.78) * distSpFade * vSnowMask;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float wetShore = 1.0 - smoothstep(-0.04, 0.25, vTerrainWp.y);
      roughnessFactor = mix(roughnessFactor, 0.56, smoothstep(0.35, 0.85, trackCavity));
      roughnessFactor = mix(roughnessFactor, 0.28, wetShore * (1.0 - vSnowMask));`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      mat2 invRotGrains = mat2(0.766, -0.643, 0.643, 0.766);
      vec2 sSlope = ((g1.rg - 0.5) / 0.30 * 0.54 + invRotGrains * (g2.rg - 0.5) * 0.58) * vSnowMask;
      vec2 tSlope = vec2((tL - tR) * 7.2, (tD - tU) * 7.2) * vSnowMask;
      normal = normalize(normal + (viewMatrix * vec4((sSlope.x * 0.40 + tSlope.x), 0.0, (sSlope.y * 0.40 + tSlope.y), 0.0)).xyz);`
    );
  };

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'terrain';
  scene.add(terrainMesh);

  // ---------------- DISTANT LAPLAND FELLS (VAARA / TUNTURI) & FORESTED ISLANDS ----------------
  const backdropGroup = new THREE.Group();
  backdropGroup.name = 'distant-hills';

  const fellMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
  });

  function createFellRidge(width, depth, height, segsW, segsD, seed, snowBias = 0.0) {
    const g = new THREE.PlaneGeometry(width, depth, segsW, segsD);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const lz = p.getZ(i);
      const nx = lx / (width * 0.5);
      const nz = lz / (depth * 0.5);
      const radial = clamp(1 - (nx * nx * 0.92 + nz * nz), 0, 1);
      const profile = Math.pow(radial, 1.25);
      const ridge = ridged2(lx * 0.017, lz * 0.021, 4, seed);
      const micro = fbm2(lx * 0.055, lz * 0.055, 3, 2.0, 0.5, seed + 19);
      const y = -1.4 + profile * height * (0.48 + 0.68 * ridge + 0.16 * micro);
      p.setY(i, y);
    }
    g.computeVertexNormals();

    const nrm = g.attributes.normal;
    const cols = new Float32Array(p.count * 3);
    const rockDark = new THREE.Color('#1f252e');
    const rockLit = new THREE.Color('#343c48');
    const snowCol = new THREE.Color('#cfdce9');
    const forestCol = new THREE.Color('#1b2621');
    const c = new THREE.Color();

    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i);
      const ny = nrm.getY(i);
      const lx = p.getX(i);
      const lz = p.getZ(i);
      const gully = fbm2(lx * 0.04, lz * 0.04, 3, 2.0, 0.5, seed + 71);
      const holdSnow = smoothstep(0.68 - snowBias, 0.88 - snowBias, ny + (gully - 0.5) * 0.24) * smoothstep(1.2, 6.0, py);
      const baseRock = rockDark.clone().lerp(rockLit, gully);
      const lowForest = 1 - smoothstep(2.0, 9.5, py);
      baseRock.lerp(forestCol, lowForest * 0.55);
      c.copy(baseRock).lerp(snowCol, holdSnow);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const m = new THREE.Mesh(g, fellMat);
    m.receiveShadow = false;
    return m;
  }

  const islandSpecs = [
    { x: -58, z: -78, w: 68, d: 34, h: 9.5, seed: 101, bias: -0.08 },
    { x: 46, z: -92, w: 78, d: 38, h: 11.2, seed: 202, bias: -0.06 },
    { x: -8, z: -135, w: 120, d: 48, h: 15.0, seed: 303, bias: 0.02 },
    { x: -125, z: -115, w: 110, d: 60, h: 18.0, seed: 404, bias: 0.05 },
    { x: 130, z: -120, w: 115, d: 62, h: 16.5, seed: 505, bias: 0.04 },
  ];

  for (const spec of islandSpecs) {
    const isl = createFellRidge(spec.w, spec.d, spec.h, 40, 24, spec.seed, spec.bias);
    isl.position.set(spec.x, 0, spec.z);
    backdropGroup.add(isl);
  }

  const farSpecs = [
    { x: 0, z: -260, w: 700, d: 130, h: 42, seed: 606, bias: 0.10 },
    { x: -255, z: -175, w: 290, d: 185, h: 35, seed: 707, bias: 0.08 },
    { x: 260, z: -170, w: 290, d: 185, h: 33, seed: 808, bias: 0.08 },
    { x: 0, z: 138, w: 420, d: 120, h: 26, seed: 909, bias: 0.06 },
  ];

  for (const spec of farSpecs) {
    const hill = createFellRidge(spec.w, spec.d, spec.h, 54, 26, spec.seed, spec.bias);
    hill.position.set(spec.x, 0, spec.z);
    backdropGroup.add(hill);
  }

  scene.add(backdropGroup);

  // ---------------- FRACTURED GRANITE SHORE CRAGS & SNOW COLLARS ----------------
  const rockColliders = [];
  const rng = mulberry32(4242);
  const boulderMat = new THREE.MeshStandardMaterial({
    map: textures.granite.map,
    bumpMap: textures.granite.bumpMap,
    bumpScale: 0.055,
    roughness: 0.80,
    metalness: 0.05,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.85,
    bumpMap: textures.snowBump,
    bumpScale: 0.028,
  });

  const boulderGroup = new THREE.Group();
  boulderGroup.name = 'boulders';

  function makeBoulder(x, z, rx, ry, rz, seed) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const crag = 0.72 + 0.44 * ridged2(vx * 1.6 + seed * 0.3, vz * 1.6 + vy * 1.1, 3, seed);
      const flatTop = vy > 0.35 ? 0.86 : 1.0;
      p.setXYZ(i, vx * rx * crag, vy * ry * crag * flatTop, vz * rz * crag);
    }
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, boulderMat);
    const gy = groundHeight(x, z);
    mesh.position.set(x, gy + ry * 0.22, z);
    mesh.rotation.y = rng() * Math.PI * 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    boulderGroup.add(mesh);

    if (gy > 0.14) {
      const capGeo = new THREE.SphereGeometry(1, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.44);
      const cp = capGeo.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const vx = cp.getX(i);
        const vy = cp.getY(i);
        const vz = cp.getZ(i);
        const bump = 0.9 + 0.2 * fbm2(vx * 2.5, vz * 2.5, 2, 2, 0.5, seed + 13);
        cp.setXYZ(i, vx * bump, vy * bump, vz * bump);
      }
      capGeo.computeVertexNormals();
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.scale.set(rx * 0.84, ry * 0.46, rz * 0.84);
      cap.position.set(x, gy + ry * 0.48, z);
      cap.rotation.y = mesh.rotation.y;
      cap.receiveShadow = true;
      boulderGroup.add(cap);

      // Soft wind-drifted snow collar around boulder base
      if (gy > 0.26) {
        const collarGeo = new THREE.CylinderGeometry(rx * 0.95, rx * 1.38, ry * 0.34, 12);
        const collar = new THREE.Mesh(collarGeo, snowCapMat);
        collar.scale.set(1.0, 1.0, rz / Math.max(0.1, rx));
        collar.position.set(x + 0.08, gy + ry * 0.06, z + 0.05);
        collar.receiveShadow = true;
        boulderGroup.add(collar);
      }
    }

    const rCol = Math.max(rx, rz) * 0.82;
    if (rCol > 0.38) {
      rockColliders.push({ type: 'circle', x, z, r: rCol });
    }
  }

  const featuredRocks = [
    [-2.4, 0.6, 0.98, 0.58, 0.84],
    [-4.1, 1.3, 1.32, 0.76, 1.08],
    [1.8, 0.5, 0.78, 0.46, 0.70],
    [8.9, 1.1, 1.38, 0.82, 1.18],
    [11.4, 0.2, 1.15, 0.65, 0.94],
    [-12.5, 2.2, 1.55, 0.92, 1.25],
    [-14.2, 9.8, 1.42, 0.95, 1.25],
    [10.8, 9.2, 1.25, 0.74, 1.08],
  ];
  featuredRocks.forEach((r, idx) => makeBoulder(r[0], r[1], r[2], r[3], r[4], 100 + idx * 17));

  for (let i = 0; i < 115; i++) {
    const x = lerp(-82, 82, rng());
    const z = lerp(-2.0, 64.0, rng());
    if (Math.abs(x - 4.2) < 2.6 && z < 4.5) continue;
    if (Math.hypot(x + 7.5, z - 11.2) < 5.6) continue;
    if (Math.hypot(x - 0.8, z - 9.5) < 4.2) continue;
    if (Math.hypot(x - 6.2, z - 4.2) < 4.0) continue;
    if (Math.hypot(x + 3.2, z - 4.4) < 3.1) continue;
    if (Math.hypot(x + 8.0, z - 44.0) < 5.5) continue;
    if (Math.hypot(x + 35.0, z - 8.8) < 4.5) continue;
    if (x > -11.2 && x < -2.6 && z > 1.8 && z < 7.2) continue;
    if (pathMask(x, z) > 0.15) continue;

    const s = 0.32 + rng() * 0.88;
    makeBoulder(x, z, s * (0.9 + rng() * 0.4), s * (0.52 + rng() * 0.32), s * (0.85 + rng() * 0.4), 500 + i * 29);
  }

  scene.add(boulderGroup);

  function update(time, skyState) {
    terrainUniforms.uNightPhase.value = skyState.nightPhase;
    terrainUniforms.uGolden.value = skyState.goldenPhase ?? 0;
    const p = skyState.nightPhase;
    const g = skyState.goldenPhase ?? 0;
    terrainUniforms.uSparkleLightDir.value
      .set(lerp(lerp(-34, -40, g), 24, p), lerp(lerp(10.5, 13.5, g), 26, p), lerp(lerp(-42, -36, g), -32, p))
      .normalize();
  }

  return {
    groundHeight,
    pathMask,
    surfaceType,
    rockColliders,
    stampTrack,
    update,
  };
}
