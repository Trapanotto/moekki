import * as THREE from 'three';
import { clamp, lerp, mulberry32 } from './noise.js';

function isClearedForTree(x, z, pathMask, groundHeight) {
  const h = groundHeight(x, z);
  if (h < 0.25) return true;
  if (pathMask(x, z) > 0.08) return true;

  // Keep central sightlines and overview camera zone clear
  if (x > -12.5 && x < 11.0 && z > -2.0 && z < 16.5) return true;
  if (x > -6.5 && x < 7.5 && z > -1.0 && z < 22.0) return true;

  if (Math.hypot(x + 7.5, z - 11.5) < 6.4) return true;
  if (Math.hypot(x - 0.8, z - 9.5) < 4.8) return true;
  if (Math.hypot(x - 6.2, z - 4.2) < 4.5) return true;
  if (Math.hypot(x - 4.2, z - 2.0) < 3.0) return true;
  if (Math.hypot(x + 8.0, z - 44.0) < 5.2) return true;
  if (Math.hypot(x + 35.0, z - 8.8) < 4.2) return true;
  if (Math.hypot(x + 4.8, z - 16.2) < 2.2) return true;

  return false;
}

function attachWindShader(material, windTimeUniform, stormUniform, extraFlutter = 0.0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.uniforms.uStorm = stormUniform;
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uStorm;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 wOrig = vec2(0.0);
      #ifdef USE_INSTANCING
        wOrig = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #endif
      float hFactor = clamp(transformed.y / 7.5, 0.0, 1.4);
      float amp = (0.045 + uStorm * 0.22) * hFactor * hFactor;
      float gust = sin(uWindTime * 1.35 + wOrig.x * 0.37 + wOrig.y * 0.29)
                 + 0.45 * sin(uWindTime * 2.45 - wOrig.x * 0.61 + wOrig.y * 0.43);
      transformed.x += gust * amp;
      transformed.z += gust * amp * 0.48;
      ${
        extraFlutter > 0
          ? `float tipFlutter = sin(uWindTime * 4.2 + transformed.x * 3.1 + transformed.z * 2.7 + wOrig.x) * (${extraFlutter.toFixed(4)} + uStorm * 0.055);
             transformed.y += tipFlutter * hFactor;`
          : ''
      }`
    );
  };
}

function buildTrunkWithButtress(rTop, rBot, height, bendAmp, seed) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, height, 9, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    const y = p.getY(i) + height * 0.5;
    let z = p.getZ(i);
    const t = clamp(y / height, 0, 1);

    // Flared root buttresses near snowline
    if (y < 0.75) {
      const rootT = 1 - y / 0.75;
      const ang = Math.atan2(z, x);
      const flare = 1 + rootT * rootT * (0.48 + 0.38 * Math.sin(ang * 5.0 + seed));
      x *= flare;
      z *= flare;
    }

    // Organic gentle trunk curve
    const sway = Math.sin(t * Math.PI * 0.92 + seed) * bendAmp;
    p.setXYZ(i, x + sway, y, z + sway * 0.35);
  }
  geo.computeVertexNormals();
  return geo;
}

// Curved drooping 3D foliage card appended into buffer arrays
function appendFoliageCard(pos, norm, uv, col, idx, origin, dirAngle, reach, width, pitchDown, roll, droopAmt, innerShade = 0.65, flipV = false) {
  const segU = 2;
  const segV = 3;
  const baseV = pos.length / 3;

  const cosY = Math.cos(dirAngle);
  const sinY = Math.sin(dirAngle);
  const sinR = Math.sin(roll);
  const cosR = Math.cos(roll);

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = attached near trunk, 1 = outer tip
    const forward = v * reach;
    const drop = -Math.sin(pitchDown) * forward - droopAmt * v * v;
    const halfW = width * 0.5 * (0.85 + 0.25 * Math.sin(v * Math.PI));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const s = (u - 0.5) * 2.0; // -1..1
      const arch = -Math.abs(s) * 0.08 * width;
      const lx = s * halfW * cosR;
      const ly = drop + arch + s * halfW * sinR;
      const lz = forward * Math.cos(pitchDown);

      // Rotate around Y by dirAngle
      const wx = origin.x + lx * cosY + lz * sinY;
      const wy = origin.y + ly;
      const wz = origin.z - lx * sinY + lz * cosY;

      pos.push(wx, wy, wz);
      norm.push(sinY * 0.35, 0.88, cosY * 0.35);
      uv.push(u, flipV ? 1 - v : v);

      const shade = lerp(innerShade, 1.0, Math.pow(v, 0.72));
      col.push(shade, shade, shade);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const i0 = baseV + iv * stride + iu;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
}

function createSpruceVariantGeometry({ height, reachScale, cardCount, seed }) {
  const rng = mulberry32(seed);
  const trunkGeo = buildTrunkWithButtress(0.042, 0.195, height, 0.08, seed * 0.1);

  const lPos = [], lNorm = [], lUv = [], lCol = [], lIdx = [];
  const sPos = [], sNorm = [], sUv = [], sCol = [], sIdx = [];

  for (let i = 0; i < cardCount; i++) {
    const t = i / (cardCount - 1);
    const y = lerp(1.55, height - 0.25, Math.pow(t, 0.94));
    const angle = i * 2.39996 + (rng() - 0.5) * 0.45;
    const reach = lerp(2.15, 0.42, Math.pow(t, 0.85)) * reachScale * (0.82 + rng() * 0.34);
    const width = reach * (0.82 + rng() * 0.22);
    const pitch = lerp(0.42, 0.12, t) + (rng() - 0.5) * 0.14;
    const roll = (rng() - 0.5) * 0.48;
    const droop = lerp(0.32, 0.06, t);

    const origin = new THREE.Vector3(0, y, 0);
    // Upper/outer boughs hold heavier snow cards
    const useSnowCard = t > 0.22 && rng() < (0.35 + t * 0.58);
    if (useSnowCard) {
      appendFoliageCard(sPos, sNorm, sUv, sCol, sIdx, origin, angle, reach, width, pitch, roll, droop, 0.62);
    } else {
      appendFoliageCard(lPos, lNorm, lUv, lCol, lIdx, origin, angle, reach, width, pitch, roll, droop, 0.52);
    }
  }

  // Crown spire tip cards (crossed vertical cards)
  const tipOrigin = new THREE.Vector3(0, height - 0.42, 0);
  appendFoliageCard(sPos, sNorm, sUv, sCol, sIdx, tipOrigin, 0.2, 0.85, 0.65, -1.18, 0.0, 0.02, 0.72);
  appendFoliageCard(sPos, sNorm, sUv, sCol, sIdx, tipOrigin, 1.77, 0.85, 0.65, -1.18, 0.0, 0.02, 0.72);

  function toGeo(p, n, u, c, ix) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  }

  return {
    trunkGeo,
    lightGeo: toGeo(lPos, lNorm, lUv, lCol, lIdx),
    snowGeo: toGeo(sPos, sNorm, sUv, sCol, sIdx),
  };
}

function buildSpruces(textures, instances, windTime, stormUniform) {
  const group = new THREE.Group();
  group.name = 'spruces';
  if (instances.length === 0) return group;

  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.pineBark,
    roughness: 0.92,
  });
  attachWindShader(trunkMat, windTime, stormUniform, 0.0);

  const boughLightMat = new THREE.MeshStandardMaterial({
    map: textures.spruceBough,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.88,
  });
  attachWindShader(boughLightMat, windTime, stormUniform, 0.032);

  const boughSnowMat = new THREE.MeshStandardMaterial({
    map: textures.spruceSnowBough,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.86,
  });
  attachWindShader(boughSnowMat, windTime, stormUniform, 0.028);

  const lightDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.spruceBough,
    alphaTest: 0.42,
  });
  attachWindShader(lightDepthMat, windTime, stormUniform, 0.032);

  const snowDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.spruceSnowBough,
    alphaTest: 0.42,
  });
  attachWindShader(snowDepthMat, windTime, stormUniform, 0.028);

  const variantSpecs = [
    { height: 9.0, reachScale: 0.74, cardCount: 52, seed: 101 }, // Narrow Lapland candle spruce
    { height: 7.8, reachScale: 1.12, cardCount: 48, seed: 202 }, // Broad mature snowy spruce
    { height: 8.2, reachScale: 0.94, cardCount: 46, seed: 303 }, // Medium dense spruce
  ];

  const buckets = [[], [], []];
  instances.forEach((inst, i) => buckets[i % 3].push(inst));

  const dummy = new THREE.Object3D();

  for (let v = 0; v < 3; v++) {
    const list = buckets[v];
    if (list.length === 0) continue;
    const { trunkGeo, lightGeo, snowGeo } = createSpruceVariantGeometry(variantSpecs[v]);

    const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    tInst.castShadow = true;
    tInst.receiveShadow = true;

    const lInst = new THREE.InstancedMesh(lightGeo, boughLightMat, list.length);
    lInst.castShadow = true;
    lInst.receiveShadow = true;
    lInst.customDepthMaterial = lightDepthMat;

    const sInst = new THREE.InstancedMesh(snowGeo, boughSnowMat, list.length);
    sInst.castShadow = true;
    sInst.receiveShadow = true;
    sInst.customDepthMaterial = snowDepthMat;

    for (let i = 0; i < list.length; i++) {
      const inst = list[i];
      dummy.position.set(inst.x, inst.y - 0.08, inst.z);
      dummy.rotation.set(inst.tiltX, inst.rotY, inst.tiltZ);
      dummy.scale.setScalar(inst.scale);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      lInst.setMatrixAt(i, dummy.matrix);
      sInst.setMatrixAt(i, dummy.matrix);
    }
    tInst.instanceMatrix.needsUpdate = true;
    lInst.instanceMatrix.needsUpdate = true;
    sInst.instanceMatrix.needsUpdate = true;

    group.add(tInst, lInst, sInst);
  }

  return group;
}

// Finnish Scots Pine (Mänty): sinuous trunk, orange upper bark, umbrella crown of needle rosettes
function createScotsPineGeometries(seed = 404) {
  const rng = mulberry32(seed);
  const height = 8.6;
  const trunkGeo = buildTrunkWithButtress(0.075, 0.21, height * 0.88, 0.24, seed * 0.2);

  const lPos = [], lNorm = [], lCol = [], lIdx = [];
  const fPos = [], fNorm = [], fUv = [], fCol = [], fIdx = [];

  const barkDark = new THREE.Color('#6b442b');

  function addBranchLimb(pts, r0, r1) {
    const sides = 5;
    const base = lPos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const r = lerp(r0, r1, i / (pts.length - 1));
      const p = pts[i];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        lPos.push(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
        lNorm.push(Math.cos(a), 0.35, Math.sin(a));
        lCol.push(barkDark.r, barkDark.g, barkDark.b);
      }
      if (i > 0) {
        const prev = base + (i - 1) * sides;
        const curr = base + i * sides;
        for (let k = 0; k < sides; k++) {
          const kn = (k + 1) % sides;
          lIdx.push(prev + k, curr + k, prev + kn, prev + kn, curr + k, curr + kn);
        }
      }
    }
  }

  // Gnarled lower dead snags
  for (let s = 0; s < 4; s++) {
    const sy = 2.6 + s * 0.72;
    const ang = s * 2.1 + 0.5;
    const bx = Math.sin((sy / (height * 0.88)) * Math.PI * 0.92 + seed * 0.2) * 0.24;
    addBranchLimb(
      [new THREE.Vector3(bx, sy, bx * 0.35), new THREE.Vector3(bx + Math.cos(ang) * 0.55, sy - 0.14, bx * 0.35 + Math.sin(ang) * 0.55)],
      0.025,
      0.008
    );
  }

  // Spreading umbrella upper crown limbs + tufted pine foliage cards
  const limbCount = 9;
  for (let i = 0; i < limbCount; i++) {
    const t = i / (limbCount - 1);
    const sy = lerp(5.4, 7.6, t);
    const trunkSway = Math.sin((sy / (height * 0.88)) * Math.PI * 0.92 + seed * 0.2) * 0.24;
    const az = i * 2.399 + (rng() - 0.5) * 0.35;
    const reach = lerp(2.1, 0.95, t) * (0.85 + rng() * 0.3);
    const dx = Math.cos(az);
    const dz = Math.sin(az);

    const p0 = new THREE.Vector3(trunkSway, sy, trunkSway * 0.35);
    const p1 = new THREE.Vector3(trunkSway + dx * reach * 0.5, sy + 0.35, trunkSway * 0.35 + dz * reach * 0.5);
    const p2 = new THREE.Vector3(trunkSway + dx * reach, sy + 0.52 + rng() * 0.25, trunkSway * 0.35 + dz * reach);
    addBranchLimb([p0, p1, p2], 0.055 * (1 - t * 0.35), 0.016);

    // Crossed pine needle tuft cards at each crown limb end
    for (let c = 0; c < 3; c++) {
      const cardOrigin = p1.clone().lerp(p2, 0.55 + c * 0.22);
      const cardAng = az + (c - 1) * 0.85;
      appendFoliageCard(fPos, fNorm, fUv, fCol, fIdx, cardOrigin, cardAng, 1.35, 1.45, -0.15 + c * 0.1, (c - 1) * 0.35, 0.08, 0.72);
    }
  }

  const limbGeo = new THREE.BufferGeometry();
  limbGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
  limbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(lNorm, 3));
  limbGeo.setAttribute('color', new THREE.Float32BufferAttribute(lCol, 3));
  limbGeo.setIndex(lIdx);
  limbGeo.computeVertexNormals();

  const foliageGeo = new THREE.BufferGeometry();
  foliageGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  foliageGeo.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
  foliageGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  foliageGeo.setAttribute('color', new THREE.Float32BufferAttribute(fCol, 3));
  foliageGeo.setIndex(fIdx);
  foliageGeo.computeVertexNormals();

  return { trunkGeo, limbGeo, foliageGeo };
}

function buildScotsPines(textures, instances, windTime, stormUniform) {
  const group = new THREE.Group();
  group.name = 'scots-pines';
  if (instances.length === 0) return group;

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.scotsPineBark,
    roughness: 0.90,
  });
  attachWindShader(barkMat, windTime, stormUniform, 0.0);

  const limbMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.90,
  });
  attachWindShader(limbMat, windTime, stormUniform, 0.0);

  const foliageMat = new THREE.MeshStandardMaterial({
    map: textures.pineFoliage,
    alphaTest: 0.40,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.88,
  });
  attachWindShader(foliageMat, windTime, stormUniform, 0.025);

  const foliageDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.pineFoliage,
    alphaTest: 0.40,
  });
  attachWindShader(foliageDepthMat, windTime, stormUniform, 0.025);

  const { trunkGeo, limbGeo, foliageGeo } = createScotsPineGeometries(404);
  const tInst = new THREE.InstancedMesh(trunkGeo, barkMat, instances.length);
  tInst.castShadow = true;
  tInst.receiveShadow = true;

  const lInst = new THREE.InstancedMesh(limbGeo, limbMat, instances.length);
  lInst.castShadow = true;

  const fInst = new THREE.InstancedMesh(foliageGeo, foliageMat, instances.length);
  fInst.castShadow = true;
  fInst.receiveShadow = true;
  fInst.customDepthMaterial = foliageDepthMat;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < instances.length; i++) {
    const inst = instances[i];
    dummy.position.set(inst.x, inst.y - 0.08, inst.z);
    dummy.rotation.set(inst.tiltX, inst.rotY, inst.tiltZ);
    dummy.scale.setScalar(inst.scale);
    dummy.updateMatrix();
    tInst.setMatrixAt(i, dummy.matrix);
    lInst.setMatrixAt(i, dummy.matrix);
    fInst.setMatrixAt(i, dummy.matrix);
  }

  tInst.instanceMatrix.needsUpdate = true;
  lInst.instanceMatrix.needsUpdate = true;
  fInst.instanceMatrix.needsUpdate = true;

  group.add(tInst, lInst, fInst);
  return group;
}

// Hoarfrost Silver Birch (Rauduskoivu): multi-order curved limbs + airy weeping twig veil cards
function createBirchCrownGeometries(seed = 808) {
  const rng = mulberry32(seed);
  const bPos = [], bNorm = [], bCol = [], bIdx = [];
  const tPos = [], tNorm = [], tUv = [], tCol = [], tIdx = [];

  const darkBark = new THREE.Color('#4a3c35');
  const twigTint = new THREE.Color('#6b5449');

  function addBranchTube(pts, rStart, rEnd, sides, col) {
    const baseIdx = bPos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const t = i / (pts.length - 1);
      const r = lerp(rStart, rEnd, t);
      const p = pts[i];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        bPos.push(p.x + nx * r, p.y, p.z + nz * r);
        bNorm.push(nx, 0.3, nz);
        bCol.push(col.r, col.g, col.b);
      }
      if (i > 0) {
        const prev = baseIdx + (i - 1) * sides;
        const curr = baseIdx + i * sides;
        for (let k = 0; k < sides; k++) {
          const kn = (k + 1) % sides;
          bIdx.push(prev + k, curr + k, prev + kn, prev + kn, curr + k, curr + kn);
        }
      }
    }
  }

  const limbCount = 11;
  for (let l = 0; l < limbCount; l++) {
    const tY = l / (limbCount - 1);
    const startY = 2.45 + tY * 3.15;
    const trunkOffset = Math.sin((startY / 6.2) * Math.PI * 0.92 + seed * 0.1) * 0.22;
    const az = l * 2.4 + (rng() - 0.5) * 0.5;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const len = lerp(2.15, 0.90, tY) * (0.85 + rng() * 0.3);

    const pts = [];
    for (let s = 0; s <= 5; s++) {
      const u = s / 5;
      const arc = Math.sin(u * Math.PI) * 0.14;
      pts.push(
        new THREE.Vector3(
          trunkOffset + dx * len * u * 0.78,
          startY + len * u * 0.65 + arc - u * u * 0.18,
          dz * len * u * 0.78
        )
      );
    }
    addBranchTube(pts, 0.030 * (1 - tY * 0.45), 0.006, 5, darkBark);

    for (let f = 0; f < 3; f++) {
      const origin = pts[2 + f];
      const subAz = az + (f % 2 === 0 ? 0.65 : -0.65) + (rng() - 0.5) * 0.4;
      const subDx = Math.cos(subAz);
      const subDz = Math.sin(subAz);
      const subLen = len * (0.44 + rng() * 0.22);
      const subPts = [];
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        subPts.push(
          new THREE.Vector3(
            origin.x + subDx * subLen * u,
            origin.y + subLen * u * 0.46 - u * u * 0.26,
            origin.z + subDz * subLen * u
          )
        );
      }
      addBranchTube(subPts, 0.009, 0.0022, 4, twigTint);
    }

    // Airy crossed hoarfrost weeping twig-veil cards hanging directly from outer limbs (flipV aligns texture top y=0 with v=0 attachment)
    const veilOrigin = pts[3].clone().lerp(pts[4], 0.35);
    appendFoliageCard(tPos, tNorm, tUv, tCol, tIdx, veilOrigin, az, 1.05, 1.05, 1.38, 0.0, 0.05, 0.85, true);
    appendFoliageCard(tPos, tNorm, tUv, tCol, tIdx, veilOrigin, az + Math.PI * 0.5, 1.05, 1.05, 1.38, 0.0, 0.05, 0.85, true);
  }

  const branchGeo = new THREE.BufferGeometry();
  branchGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  branchGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bNorm, 3));
  branchGeo.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
  branchGeo.setIndex(bIdx);
  branchGeo.computeVertexNormals();

  const veilGeo = new THREE.BufferGeometry();
  veilGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  veilGeo.setAttribute('normal', new THREE.Float32BufferAttribute(tNorm, 3));
  veilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  veilGeo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
  veilGeo.setIndex(tIdx);
  veilGeo.computeVertexNormals();

  return { branchGeo, veilGeo };
}

function buildBirches(textures, instances, windTime, stormUniform) {
  const group = new THREE.Group();
  group.name = 'birches';
  if (instances.length === 0) return group;

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.birchBark,
    roughness: 0.82,
  });
  attachWindShader(barkMat, windTime, stormUniform, 0.0);

  const limbMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.90,
  });
  attachWindShader(limbMat, windTime, stormUniform, 0.0);

  const veilMat = new THREE.MeshStandardMaterial({
    map: textures.birchTwigs,
    alphaTest: 0.30,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.88,
  });
  attachWindShader(veilMat, windTime, stormUniform, 0.036);

  const veilDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.birchTwigs,
    alphaTest: 0.30,
  });
  attachWindShader(veilDepthMat, windTime, stormUniform, 0.036);

  const buckets = [[], []];
  instances.forEach((inst, i) => buckets[i % 2].push(inst));

  const dummy = new THREE.Object3D();

  for (let v = 0; v < 2; v++) {
    const list = buckets[v];
    if (list.length === 0) continue;

    const trunkGeo = buildTrunkWithButtress(0.012, 0.148, 6.2, 0.22, (v === 0 ? 808 : 909) * 0.1);
    const { branchGeo, veilGeo } = createBirchCrownGeometries(v === 0 ? 808 : 909);

    const tInst = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
    tInst.castShadow = true;
    tInst.receiveShadow = true;

    const bInst = new THREE.InstancedMesh(branchGeo, limbMat, list.length);
    bInst.castShadow = true;

    const vInst = new THREE.InstancedMesh(veilGeo, veilMat, list.length);
    vInst.castShadow = true;
    vInst.customDepthMaterial = veilDepthMat;

    for (let i = 0; i < list.length; i++) {
      const inst = list[i];
      dummy.position.set(inst.x, inst.y - 0.05, inst.z);
      dummy.rotation.set(inst.tiltX, inst.rotY, inst.tiltZ);
      dummy.scale.setScalar(inst.scale);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      bInst.setMatrixAt(i, dummy.matrix);
      vInst.setMatrixAt(i, dummy.matrix);
    }

    tInst.instanceMatrix.needsUpdate = true;
    bInst.instanceMatrix.needsUpdate = true;
    vInst.instanceMatrix.needsUpdate = true;

    group.add(tInst, bInst, vInst);
  }

  return group;
}

function buildDistantIslandTrees(scene) {
  const rng = mulberry32(9911);
  const mat = new THREE.MeshStandardMaterial({
    color: '#14221c',
    roughness: 0.95,
  });
  const geo = new THREE.ConeGeometry(1.15, 4.9, 6);
  geo.translate(0, 2.45, 0);

  const spots = [
    { cx: -58, cz: -78, rx: 28, rz: 12, baseH: 5.5, n: 65 },
    { cx: 46, cz: -92, rx: 32, rz: 14, baseH: 6.5, n: 75 },
    { cx: -8, cz: -135, rx: 50, rz: 18, baseH: 8.5, n: 95 },
  ];

  const total = spots.reduce((s, p) => s + p.n, 0);
  const inst = new THREE.InstancedMesh(geo, mat, total);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (const sp of spots) {
    for (let i = 0; i < sp.n; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.78;
      const x = sp.cx + Math.cos(a) * sp.rx * r;
      const z = sp.cz + Math.sin(a) * sp.rz * r;
      const y = sp.baseH * (1 - r * r * 0.75) * 0.52;
      const s = 0.78 + rng() * 0.92;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.9 + rng() * 0.4), s);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.name = 'island-pines';
  scene.add(inst);
}

export function buildForest(scene, groundHeight, pathMask, textures) {
  const rng = mulberry32(8472);
  const spruces = [];
  const pines = [];
  const birches = [];
  const treeColliders = [];

  const windTime = { value: 0 };
  const stormUniform = { value: 0 };

  const heroBirches = [
    [-12.6, 8.2, 0.98],
    [-11.8, 15.8, 1.08],
    [-3.4, 14.8, 0.92],
    [10.2, 6.4, 1.05],
    [11.4, 2.6, 0.95],
    [2.6, 13.8, 1.02],
  ];
  for (const [x, z, scale] of heroBirches) {
    birches.push({
      x, y: groundHeight(x, z), z, scale,
      rotY: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.06,
      tiltZ: (rng() - 0.5) * 0.06,
    });
    treeColliders.push({ type: 'circle', x, z, r: 0.25 * scale });
  }

  const heroSpruces = [
    [-13.5, 12.2, 1.15],
    [-11.2, 4.2, 0.95],
    [-15.2, 6.5, 1.25],
    [11.8, 9.6, 1.22],
    [9.8, 12.4, 1.08],
    [-9.2, 18.6, 1.3],
  ];
  for (const [x, z, scale] of heroSpruces) {
    spruces.push({
      x, y: groundHeight(x, z), z, scale,
      rotY: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.04,
      tiltZ: (rng() - 0.5) * 0.04,
    });
    treeColliders.push({ type: 'circle', x, z, r: 0.42 * scale });
  }

  // Hero Scots pines framing the ridge behind Mökki and eastern clearing
  const heroPines = [
    [3.8, 16.8, 1.12],
    [-9.5, 17.5, 1.08],
    [12.8, 4.4, 1.05],
  ];
  for (const [x, z, scale] of heroPines) {
    pines.push({
      x, y: groundHeight(x, z), z, scale,
      rotY: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.05,
      tiltZ: (rng() - 0.5) * 0.05,
    });
    treeColliders.push({ type: 'circle', x, z, r: 0.34 * scale });
  }

  const placed = [
    ...heroBirches.map((p) => [p[0], p[1]]),
    ...heroSpruces.map((p) => [p[0], p[1]]),
    ...heroPines.map((p) => [p[0], p[1]]),
  ];

  for (let attempt = 0; attempt < 1600 && spruces.length + birches.length + pines.length < 420; attempt++) {
    const x = lerp(-92, 92, rng());
    const z = lerp(-2, 86, rng());

    if (isClearedForTree(x, z, pathMask, groundHeight)) continue;

    let tooClose = false;
    for (let j = 0; j < placed.length; j++) {
      const dx = x - placed[j][0];
      const dz = z - placed[j][1];
      if (dx * dx + dz * dz < 8.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const y = groundHeight(x, z);
    placed.push([x, z]);

    const nearShore = z < 8.5;
    const roll = rng();
    const scale = 0.78 + rng() * 0.56;

    if ((nearShore && roll < 0.48) || (!nearShore && roll < 0.24)) {
      birches.push({
        x, y, z, scale,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.08,
        tiltZ: (rng() - 0.5) * 0.08,
      });
      if (Math.abs(x) < 74 && z < 70) {
        treeColliders.push({ type: 'circle', x, z, r: 0.24 * scale });
      }
    } else if (roll > 0.76) {
      pines.push({
        x, y, z, scale: scale * 1.04,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.05,
        tiltZ: (rng() - 0.5) * 0.05,
      });
      if (Math.abs(x) < 74 && z < 70) {
        treeColliders.push({ type: 'circle', x, z, r: 0.34 * scale });
      }
    } else {
      spruces.push({
        x, y, z, scale: scale * 1.05,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.04,
        tiltZ: (rng() - 0.5) * 0.04,
      });
      if (Math.abs(x) < 74 && z < 70) {
        treeColliders.push({ type: 'circle', x, z, r: 0.42 * scale });
      }
    }
  }

  scene.add(buildSpruces(textures, spruces, windTime, stormUniform));
  scene.add(buildScotsPines(textures, pines, windTime, stormUniform));
  scene.add(buildBirches(textures, birches, windTime, stormUniform));
  buildDistantIslandTrees(scene);

  return {
    treeColliders,
    update(time, stormIntensity = 0) {
      windTime.value = time;
      stormUniform.value = stormIntensity;
    },
  };
}
