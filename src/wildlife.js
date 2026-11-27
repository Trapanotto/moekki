import * as THREE from 'three';
import { clamp, lerp } from './noise.js';

const TMP_V3 = new THREE.Vector3();

function wrapAngleDiff(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function frac(x) {
  return x - Math.floor(x);
}

/**
 * Builds a closed, smooth vertex-colored organic mesh along -Z (rings[0] = rear, rings[last] = front).
 * Top vertices use `color`, bottom vertices smoothly blend to `bellyColor`.
 */
function createLoftedBodyGeometry(rings, radialSegs = 16) {
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];

  const nRings = rings.length;
  const stride = radialSegs + 1;
  const topC = new THREE.Color();
  const botC = new THREE.Color();
  const tmpC = new THREE.Color();

  // Rear pole
  const first = rings[0];
  pos.push(first.x || 0, first.y, first.z);
  uv.push(0.5, 0);
  topC.set(first.color);
  col.push(topC.r, topC.g, topC.b);

  for (let i = 0; i < nRings; i++) {
    const r = rings[i];
    const vCoord = i / (nRings - 1);
    topC.set(r.color);
    botC.set(r.bellyColor || r.color);

    for (let k = 0; k <= radialSegs; k++) {
      const uCoord = k / radialSegs;
      const theta = uCoord * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const x = (r.x || 0) + sinT * r.rx;
      const y = r.y + cosT * r.ry;
      pos.push(x, y, r.z);
      uv.push(uCoord, vCoord);

      const bellyWeight = Math.pow(Math.max(0, -cosT), 1.35);
      tmpC.copy(topC).lerp(botC, bellyWeight);
      col.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  // Front pole
  const last = rings[nRings - 1];
  const frontPoleIdx = pos.length / 3;
  pos.push(last.x || 0, last.y, last.z);
  uv.push(0.5, 1);
  topC.set(last.color);
  col.push(topC.r, topC.g, topC.b);

  // Rear cap (outward normal +Z)
  for (let k = 0; k < radialSegs; k++) {
    idx.push(0, 1 + k + 1, 1 + k);
  }

  // Ring quads (CCW outward when traversing +Z -> -Z)
  for (let i = 0; i < nRings - 1; i++) {
    const row0 = 1 + i * stride;
    const row1 = 1 + (i + 1) * stride;
    for (let k = 0; k < radialSegs; k++) {
      const a = row0 + k;
      const b = row0 + k + 1;
      const c = row1 + k;
      const d = row1 + k + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  // Front cap (outward normal -Z)
  const lastRow = 1 + (nRings - 1) * stride;
  for (let k = 0; k < radialSegs; k++) {
    idx.push(lastRow + k, lastRow + k + 1, frontPoleIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered organic tube along a 3D curve using parallel transport frames (zero Frenet twist flips).
 */
function createTaperedTubeGeometry(curve, rStart, rEnd, tubularSegs = 12, radialSegs = 6) {
  const pos = [];
  const uv = [];
  const idx = [];
  const stride = radialSegs + 1;

  let prevT = curve.getTangentAt(0).normalize();
  const up = Math.abs(prevT.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const norm = new THREE.Vector3().crossVectors(up, prevT).normalize();
  const binorm = new THREE.Vector3().crossVectors(prevT, norm).normalize();
  const rotQ = new THREE.Quaternion();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const currT = curve.getTangentAt(t).normalize();
    if (i > 0) {
      rotQ.setFromUnitVectors(prevT, currT);
      norm.applyQuaternion(rotQ).normalize();
      binorm.crossVectors(currT, norm).normalize();
      prevT = currT;
    }

    const r = lerp(rStart, rEnd, Math.pow(t, 0.85));
    for (let k = 0; k <= radialSegs; k++) {
      const ang = (k / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const vx = pt.x + (norm.x * ca + binorm.x * sa) * r;
      const vy = pt.y + (norm.y * ca + binorm.y * sa) * r;
      const vz = pt.z + (norm.z * ca + binorm.z * sa) * r;
      pos.push(vx, vy, vz);
      uv.push(k / radialSegs, t);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    const r0 = i * stride;
    const r1 = (i + 1) * stride;
    for (let k = 0; k < radialSegs; k++) {
      const a = r0 + k;
      const b = r0 + k + 1;
      const c = r1 + k;
      const d = r1 + k + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  const tipIdx = pos.length / 3;
  const endPt = curve.getPointAt(1);
  pos.push(endPt.x, endPt.y, endPt.z);
  uv.push(0.5, 1);
  const endRow = tubularSegs * stride;
  for (let k = 0; k < radialSegs; k++) {
    idx.push(endRow + k, endRow + k + 1, tipIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shared quadruped leg kinematics helper:
 * - phase in [0, 1): [0, swingFrac) = airborne swing, [swingFrac, 1) = ground stance
 * - Detects touchdown event (swing -> stance) and returns true so caller stamps track.
 */
function solveQuadrupedLeg(leg, phase, prevPhase, strideAmp, ampScale, isHind) {
  const swingFrac = 0.38;
  const p = frac(phase);
  const pp = frac(prevPhase);

  const touchedDown = pp < swingFrac && p >= swingFrac;

  let swingPos;
  let lift = 0;

  if (p < swingFrac) {
    const u = p / swingFrac;
    swingPos = lerp(-1, 1, 0.5 - 0.5 * Math.cos(u * Math.PI));
    lift = Math.sin(u * Math.PI) * ampScale;
  } else {
    const s = (p - swingFrac) / (1 - swingFrac);
    swingPos = lerp(1, -1, s);
    lift = 0;
  }

  const hipDelta = swingPos * strideAmp * ampScale;

  if (!isHind) {
    const kneeFlex = -0.96 * lift - Math.max(0, -swingPos) * 0.14 * ampScale;
    const targetHip = leg.hipBase + hipDelta + 0.18 * lift;
    const targetKnee = leg.kneeBase + kneeFlex;
    const worldLegPitch = targetHip + targetKnee;
    const trail = p < swingFrac ? -0.45 * Math.sin((p / swingFrac) * Math.PI) * ampScale : 0;
    const targetFetlock = -worldLegPitch + trail;

    leg.hipPivot.rotation.x = targetHip;
    leg.kneePivot.rotation.x = targetKnee;
    leg.fetlockPivot.rotation.x = targetFetlock;
  } else {
    const pushExtend = p >= swingFrac ? -0.22 * ((p - swingFrac) / (1 - swingFrac)) * ampScale : 0;
    const targetHip = leg.hipBase + hipDelta + 0.28 * lift;
    const targetStifle = leg.stifleBase - 0.32 * lift + pushExtend * 0.4;
    const targetHock = leg.hockBase + 0.66 * lift + pushExtend;
    const worldCannonPitch = targetHip + targetStifle + targetHock;
    const trail = p < swingFrac ? -0.38 * lift : 0;

    leg.hipPivot.rotation.x = targetHip;
    leg.stiflePivot.rotation.x = targetStifle;
    leg.hockPivot.rotation.x = targetHock;
    leg.fetlockPivot.rotation.x = -worldCannonPitch + trail;
  }

  return touchedDown;
}

function buildClovenHoof(darkMat) {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.068, 6), darkMat);
    toe.position.set(side * 0.014, -0.072, -0.008);
    toe.rotation.x = -0.14;
    toe.castShadow = true;
    g.add(toe);
  }
  const dewL = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.025, 5), darkMat);
  dewL.position.set(-0.012, -0.032, 0.022);
  dewL.rotation.x = 0.55;
  const dewR = dewL.clone();
  dewR.position.x = 0.012;
  g.add(dewL, dewR);
  return g;
}

function buildReindeerMesh(textures) {
  const root = new THREE.Group();
  root.name = 'reindeer-poro';

  const slopePivot = new THREE.Group();
  root.add(slopePivot);

  const torsoMat = new THREE.MeshStandardMaterial({
    map: textures.reindeerFur.map,
    bumpMap: textures.reindeerFur.bumpMap,
    bumpScale: 0.026,
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.92,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    map: textures.reindeerFur.map,
    bumpMap: textures.reindeerFur.bumpMap,
    bumpScale: 0.024,
    color: '#9e8f81',
    roughness: 0.92,
  });
  const ruffMat = new THREE.MeshStandardMaterial({
    map: textures.reindeerRuff.map,
    bumpMap: textures.reindeerRuff.bumpMap,
    bumpScale: 0.028,
    roughness: 0.94,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#241f1c', roughness: 0.78 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#100e10', roughness: 0.12, metalness: 0.14 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#f6fbff' });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#c4b5a7', roughness: 0.92 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: '#a89680', roughness: 0.70 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.94;
  slopePivot.add(bodyPivot);

  // Seamless lofted cervid torso: bright cream rump/belly/brisket vs warm reindeer-taupe dorsal coat
  const torsoGeo = createLoftedBodyGeometry([
    { z: 0.54, y: 0.03, rx: 0.02, ry: 0.02, color: '#ffffff', bellyColor: '#ffffff' },
    { z: 0.45, y: 0.04, rx: 0.14, ry: 0.15, color: '#f3efe9', bellyColor: '#ffffff' },
    { z: 0.28, y: 0.03, rx: 0.19, ry: 0.205, color: '#a8998a', bellyColor: '#ffffff' },
    { z: 0.06, y: 0.00, rx: 0.195, ry: 0.225, color: '#9c8d7e', bellyColor: '#f7f4ee' },
    { z: -0.14, y: 0.01, rx: 0.185, ry: 0.23, color: '#998a7c', bellyColor: '#faf7f2' },
    { z: -0.27, y: 0.055, rx: 0.175, ry: 0.235, color: '#948577', bellyColor: '#ffffff' },
    { z: -0.39, y: 0.04, rx: 0.145, ry: 0.195, color: '#eae4dc', bellyColor: '#ffffff' },
    { z: -0.49, y: 0.03, rx: 0.05, ry: 0.06, color: '#f6f2ec', bellyColor: '#ffffff' },
  ], 18);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // Articulated short white winter tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.09, 0.49);
  const tailGeo = createLoftedBodyGeometry([
    { z: 0.14, y: -0.04, rx: 0.01, ry: 0.01, color: '#ffffff', bellyColor: '#ffffff' },
    { z: 0.08, y: -0.02, rx: 0.046, ry: 0.04, color: '#ffffff', bellyColor: '#f3efe9' },
    { z: 0.0, y: 0.0, rx: 0.038, ry: 0.036, color: '#efeae3', bellyColor: '#ffffff' },
  ], 10);
  const tailMesh = new THREE.Mesh(tailGeo, ruffMat);
  tailPivot.add(tailMesh);
  bodyPivot.add(tailPivot);

  // Seamless forward-sloping curved lofted neck with cream throat fur blended by vertex colors
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.07, -0.34);
  neckPivot.rotation.x = -0.56;
  bodyPivot.add(neckPivot);

  const neckGeo = createLoftedBodyGeometry([
    { z: 0.02, y: 0.0, rx: 0.14, ry: 0.16, color: '#b5a697', bellyColor: '#ffffff' },
    { z: -0.10, y: 0.01, rx: 0.12, ry: 0.145, color: '#ac9d8e', bellyColor: '#ffffff' },
    { z: -0.23, y: 0.005, rx: 0.098, ry: 0.125, color: '#a59687', bellyColor: '#faf7f2' },
    { z: -0.36, y: 0.0, rx: 0.082, ry: 0.098, color: '#9e8f81', bellyColor: '#ebe4db' },
    { z: -0.43, y: 0.0, rx: 0.045, ry: 0.055, color: '#9e8f81', bellyColor: '#dfd7cd' },
  ], 16);
  const neckMesh = new THREE.Mesh(neckGeo, torsoMat);
  // Rotate -Z forward loft upward by +PI/2 around X so length lies along +Y and ventral cream faces forward (-Z)
  neckMesh.rotation.x = Math.PI / 2;
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  // Sculpted cervid head seamlessly lofted from occiput to velvety muzzle
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.40, 0);
  headPivot.rotation.x = 0.34;
  neckPivot.add(headPivot);

  const headGeo = createLoftedBodyGeometry([
    { z: 0.10, y: 0.0, rx: 0.04, ry: 0.04, color: '#c9bfb4', bellyColor: '#c9bfb4' },
    { z: 0.04, y: 0.01, rx: 0.088, ry: 0.094, color: '#ccc2b7', bellyColor: '#ebe4db' },
    { z: -0.04, y: 0.012, rx: 0.076, ry: 0.082, color: '#c0b6aa', bellyColor: '#dfd8ce' },
    { z: -0.11, y: -0.012, rx: 0.056, ry: 0.058, color: '#aba094', bellyColor: '#c5bbb0' },
    { z: -0.19, y: -0.032, rx: 0.044, ry: 0.042, color: '#453b35', bellyColor: '#362e29' },
    { z: -0.235, y: -0.040, rx: 0.036, ry: 0.032, color: '#2b2521', bellyColor: '#241f1c' },
    { z: -0.255, y: -0.042, rx: 0.012, ry: 0.012, color: '#241f1c', bellyColor: '#241f1c' },
  ], 16);
  const headMesh = new THREE.Mesh(headGeo, torsoMat);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  const breathOrigin = new THREE.Object3D();
  breathOrigin.position.set(0, -0.045, -0.265);
  headPivot.add(breathOrigin);

  // Cupped two-tone ears + glossy eyes with catchlights + subtle nostril indentations
  const ears = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.076, 0.068, 0.035);
    earPivot.rotation.z = -side * 0.62;
    earPivot.rotation.x = 0.24;

    const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 7), limbMat);
    outerEar.scale.set(0.65, 1.9, 0.42);
    outerEar.position.y = 0.052;
    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), innerEarMat);
    innerEar.scale.set(0.55, 1.65, 0.22);
    innerEar.position.set(0, 0.052, -0.010);
    earPivot.add(outerEar, innerEar);
    headPivot.add(earPivot);
    ears.push(earPivot);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 8, 8), eyeMat);
    eye.position.set(side * 0.073, 0.022, -0.046);
    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 5, 5), catchlightMat);
    catchlight.position.set(side * 0.079, 0.028, -0.056);
    headPivot.add(eye, catchlight);

    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 6), eyeMat);
    nostril.position.set(side * 0.022, -0.036, -0.242);
    headPivot.add(nostril);
  }

  // Tapered branched Nordic antlers (sweeping tapered main beam, palmate brow shovel, bez & 3 crown tines)
  for (const side of [-1, 1]) {
    const asym = side === 1 ? 1.05 : 0.94;
    const beamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.038, 0.072, 0.012),
      new THREE.Vector3(side * 0.115 * asym, 0.23, 0.145),
      new THREE.Vector3(side * 0.185 * asym, 0.44, 0.125),
      new THREE.Vector3(side * 0.165, 0.59, -0.045),
      new THREE.Vector3(side * 0.11, 0.65, -0.15),
    ]);
    const mainBeam = new THREE.Mesh(createTaperedTubeGeometry(beamCurve, 0.015, 0.004, 14, 7), antlerMat);
    mainBeam.castShadow = true;

    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.065, 0.15, 0.062),
      new THREE.Vector3(side * 0.046, 0.162, -0.06),
      new THREE.Vector3(side * 0.020, 0.112, -0.195),
    ]);
    const browTine = new THREE.Mesh(createTaperedTubeGeometry(browCurve, 0.010, 0.003, 8, 5), antlerMat);
    browTine.castShadow = true;

    const bezCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.098, 0.215, 0.118),
      new THREE.Vector3(side * 0.132, 0.28, -0.01),
      new THREE.Vector3(side * 0.105, 0.345, -0.115),
    ]);
    const bezTine = new THREE.Mesh(createTaperedTubeGeometry(bezCurve, 0.009, 0.0025, 7, 5), antlerMat);

    const crownC1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.172, 0.41, 0.125),
      new THREE.Vector3(side * 0.205, 0.51, 0.16),
      new THREE.Vector3(side * 0.215, 0.59, 0.18),
    ]);
    const crownA = new THREE.Mesh(createTaperedTubeGeometry(crownC1, 0.0095, 0.0025, 7, 5), antlerMat);
    crownA.castShadow = true;

    const crownC2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.175, 0.52, 0.05),
      new THREE.Vector3(side * 0.195, 0.62, 0.05),
    ]);
    const crownB = new THREE.Mesh(createTaperedTubeGeometry(crownC2, 0.0085, 0.0025, 6, 5), antlerMat);

    headPivot.add(mainBeam, browTine, bezTine, crownA, crownB);
  }

  // Four multi-segment articulated legs (front 3-joint, hind 4-joint zigzag)
  const frontLegs = [];
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.145, 0.869, -0.29);
    slopePivot.add(hipPivot);

    const shoulderBulge = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 7), limbMat);
    shoulderBulge.scale.set(0.85, 1.35, 1.0);
    shoulderBulge.position.y = -0.06;
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.031, 0.39, 8), limbMat);
    upperArm.position.y = -0.195;
    upperArm.castShadow = true;
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.030, 7, 6), limbMat);
    elbowCap.position.y = -0.39;
    hipPivot.add(shoulderBulge, upperArm, elbowCap);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.39;
    hipPivot.add(kneePivot);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.020, 0.36, 7), limbMat);
    cannon.position.y = -0.18;
    cannon.castShadow = true;
    kneePivot.add(cannon);

    const fetlockPivot = new THREE.Group();
    fetlockPivot.position.y = -0.36;
    kneePivot.add(fetlockPivot);

    const pastern = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.06, 6), limbMat);
    pastern.position.y = -0.03;
    const hoof = buildClovenHoof(darkMat);
    const hoofContact = new THREE.Object3D();
    hoofContact.position.y = -0.105;
    fetlockPivot.add(pastern, hoof, hoofContact);

    frontLegs.push({
      isHind: false,
      isLeft: side < 0,
      hipPivot,
      kneePivot,
      fetlockPivot,
      hoofContact,
      hipBase: -0.08,
      kneeBase: 0.08,
      prevPhase: 0,
    });
  }

  const hindLegs = [];
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.15, 0.903, 0.30);
    slopePivot.add(hipPivot);

    const thighBulge = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 7), limbMat);
    thighBulge.scale.set(0.82, 1.45, 1.18);
    thighBulge.position.y = -0.07;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.041, 0.24, 8), limbMat);
    thigh.position.y = -0.12;
    thigh.castShadow = true;
    hipPivot.add(thighBulge, thigh);

    const stiflePivot = new THREE.Group();
    stiflePivot.position.y = -0.24;
    hipPivot.add(stiflePivot);

    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.027, 0.30, 8), limbMat);
    tibia.position.y = -0.15;
    tibia.castShadow = true;
    const hockCap = new THREE.Mesh(new THREE.SphereGeometry(0.029, 7, 6), limbMat);
    hockCap.position.y = -0.30;
    stiflePivot.add(tibia, hockCap);

    const hockPivot = new THREE.Group();
    hockPivot.position.y = -0.30;
    stiflePivot.add(hockPivot);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.019, 0.30, 7), limbMat);
    cannon.position.y = -0.15;
    cannon.castShadow = true;
    hockPivot.add(cannon);

    const fetlockPivot = new THREE.Group();
    fetlockPivot.position.y = -0.30;
    hockPivot.add(fetlockPivot);

    const pastern = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.06, 6), limbMat);
    pastern.position.y = -0.03;
    const hoof = buildClovenHoof(darkMat);
    const hoofContact = new THREE.Object3D();
    hoofContact.position.y = -0.105;
    fetlockPivot.add(pastern, hoof, hoofContact);

    hindLegs.push({
      isHind: true,
      isLeft: side < 0,
      hipPivot,
      stiflePivot,
      hockPivot,
      fetlockPivot,
      hoofContact,
      hipBase: 0.38,
      stifleBase: -0.82,
      hockBase: 0.52,
      prevPhase: 0,
    });
  }

  return {
    root,
    slopePivot,
    bodyPivot,
    torsoMesh,
    neckMesh,
    headMesh,
    tailPivot,
    neckPivot,
    headPivot,
    ears,
    breathOrigin,
    legs: {
      LF: frontLegs[0],
      RF: frontLegs[1],
      LH: hindLegs[0],
      RH: hindLegs[1],
    },
  };
}

function buildArcticFoxMesh(textures) {
  const root = new THREE.Group();
  root.name = 'arctic-fox-naali';

  const slopePivot = new THREE.Group();
  root.add(slopePivot);

  const furTorsoMat = new THREE.MeshStandardMaterial({
    map: textures.foxFur.map,
    bumpMap: textures.foxFur.bumpMap,
    bumpScale: 0.022,
    vertexColors: true,
    roughness: 0.90,
  });
  const furMat = new THREE.MeshStandardMaterial({
    map: textures.foxFur.map,
    bumpMap: textures.foxFur.bumpMap,
    bumpScale: 0.022,
    roughness: 0.90,
  });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#eef4fa', roughness: 0.94 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.22 });
  const amberEyeMat = new THREE.MeshStandardMaterial({ color: '#2b1e10', roughness: 0.14 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#f8fcff' });
  const earTipMat = new THREE.MeshStandardMaterial({ color: '#39414d', roughness: 0.88 });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: '#cad2dc', roughness: 0.92 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.355;
  slopePivot.add(bodyPivot);

  // Seamless sleek 8-ring lofted Arctic fox torso (plush chest ruff -> athletic waist -> muscular haunches)
  const foxTorsoGeo = createLoftedBodyGeometry([
    { z: 0.24, y: 0.02, rx: 0.02, ry: 0.02, color: '#dfe7ef', bellyColor: '#f5f9fd' },
    { z: 0.18, y: 0.015, rx: 0.075, ry: 0.082, color: '#dce5ee', bellyColor: '#f5f9fd' },
    { z: 0.06, y: 0.0, rx: 0.074, ry: 0.080, color: '#dce5ee', bellyColor: '#f6fafe' },
    { z: -0.08, y: -0.005, rx: 0.078, ry: 0.090, color: '#e4ecf3', bellyColor: '#f8fbff' },
    { z: -0.18, y: -0.005, rx: 0.084, ry: 0.098, color: '#eef3f8', bellyColor: '#fafdff' },
    { z: -0.25, y: 0.015, rx: 0.042, ry: 0.050, color: '#eef4fa', bellyColor: '#fafdff' },
  ], 16);
  const torsoMesh = new THREE.Mesh(foxTorsoGeo, furTorsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // Seamless tapered 3-segment bushy fox tail
  const tailSegments = [];
  let tailParent = bodyPivot;
  const tailGeos = [
    createLoftedBodyGeometry([
      { z: 0.14, y: 0, rx: 0.054, ry: 0.052, color: '#e8eff6', bellyColor: '#f7fafe' },
      { z: 0.07, y: 0, rx: 0.056, ry: 0.054, color: '#e5edf4', bellyColor: '#f5f9fd' },
      { z: 0.0, y: 0, rx: 0.036, ry: 0.036, color: '#dde6ef', bellyColor: '#edf3f8' },
    ], 12),
    createLoftedBodyGeometry([
      { z: 0.15, y: 0, rx: 0.052, ry: 0.050, color: '#e8eff6', bellyColor: '#f7fafe' },
      { z: 0.075, y: 0, rx: 0.066, ry: 0.064, color: '#eef4f9', bellyColor: '#fafdff' },
      { z: 0.0, y: 0, rx: 0.052, ry: 0.050, color: '#e8eff6', bellyColor: '#f7fafe' },
    ], 12),
    createLoftedBodyGeometry([
      { z: 0.14, y: 0, rx: 0.008, ry: 0.008, color: '#fafdff', bellyColor: '#fafdff' },
      { z: 0.07, y: 0, rx: 0.048, ry: 0.046, color: '#f6fafe', bellyColor: '#fafdff' },
      { z: 0.0, y: 0, rx: 0.052, ry: 0.050, color: '#eef4fa', bellyColor: '#fafdff' },
    ], 12),
  ];
  const tailOffsets = [
    [0, 0.02, 0.21],
    [0, 0, 0.11],
    [0, 0, 0.115],
  ];
  for (let i = 0; i < 3; i++) {
    const tp = new THREE.Group();
    tp.position.set(...tailOffsets[i]);
    const mesh = new THREE.Mesh(tailGeos[i], furTorsoMat);
    mesh.castShadow = true;
    tp.add(mesh);
    tailParent.add(tp);
    tailParent = tp;
    tailSegments.push(tp);
  }

  // Fox neck + detailed sculpted head with cheek tufts
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.035, -0.15);
  neckPivot.rotation.x = -0.45;
  bodyPivot.add(neckPivot);

  const neckGeo = createLoftedBodyGeometry([
    { z: 0.0, y: 0, rx: 0.070, ry: 0.072, color: '#e4ecf3', bellyColor: '#f8fbff' },
    { z: -0.06, y: 0, rx: 0.060, ry: 0.064, color: '#e8eff5', bellyColor: '#fafdff' },
    { z: -0.125, y: 0, rx: 0.046, ry: 0.048, color: '#eef4fa', bellyColor: '#fafdff' },
  ], 14);
  const neckMesh = new THREE.Mesh(neckGeo, furTorsoMat);
  neckMesh.rotation.x = Math.PI / 2;
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.125, 0);
  headPivot.rotation.x = 0.36;
  neckPivot.add(headPivot);

  const foxHeadGeo = createLoftedBodyGeometry([
    { z: 0.05, y: 0.0, rx: 0.03, ry: 0.03, color: '#e8eff5', bellyColor: '#fafdff' },
    { z: 0.01, y: 0.005, rx: 0.078, ry: 0.062, color: '#ebf1f7', bellyColor: '#fafdff' },
    { z: -0.035, y: 0.004, rx: 0.056, ry: 0.046, color: '#eef4fa', bellyColor: '#fafdff' },
    { z: -0.085, y: -0.010, rx: 0.032, ry: 0.028, color: '#f4f8fc', bellyColor: '#fafdff' },
    { z: -0.145, y: -0.016, rx: 0.012, ry: 0.012, color: '#f8fbff', bellyColor: '#f8fbff' },
  ], 14);
  const headMesh = new THREE.Mesh(foxHeadGeo, furTorsoMat);
  headMesh.castShadow = true;

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 7, 7), noseMat);
  nose.position.set(0, -0.016, -0.148);
  headPivot.add(headMesh, nose);

  for (const side of [-1, 1]) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.044, 0.054, 0.008);
    earGroup.rotation.z = -side * 0.24;
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.064, 7), furMat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.022, 6), earTipMat);
    tip.position.y = 0.028;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.042, 5), earInnerMat);
    inner.position.set(0, -0.002, -0.008);
    earGroup.add(ear, tip, inner);
    headPivot.add(earGroup);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.010, 7, 7), amberEyeMat);
    eye.position.set(side * 0.041, 0.014, -0.044);
    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.003, 5, 5), catchlightMat);
    catchlight.position.set(side * 0.045, 0.018, -0.051);
    headPivot.add(eye, catchlight);
  }

  // Nimble articulated fox legs with seamless joint spheres
  const frontLegs = [];
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.062, 0.342, -0.15);
    slopePivot.add(hipPivot);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), furMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.16, 7), furMat);
    upper.position.y = -0.08;
    upper.castShadow = true;
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.017, 7, 6), furMat);
    elbowCap.position.y = -0.16;
    hipPivot.add(shoulderCap, upper, elbowCap);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.16;
    hipPivot.add(kneePivot);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.15, 6), furMat);
    lower.position.y = -0.075;
    lower.castShadow = true;
    const wristCap = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 6, 5), furMat);
    wristCap.position.y = -0.15;
    kneePivot.add(lower, wristCap);

    const fetlockPivot = new THREE.Group();
    fetlockPivot.position.y = -0.15;
    kneePivot.add(fetlockPivot);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.018, 7, 6), bellyMat);
    paw.scale.set(0.95, 0.65, 1.35);
    paw.position.set(0, -0.010, -0.008);
    const hoofContact = new THREE.Object3D();
    hoofContact.position.y = -0.020;
    fetlockPivot.add(paw, hoofContact);

    frontLegs.push({
      isHind: false,
      isLeft: side < 0,
      hipPivot,
      kneePivot,
      fetlockPivot,
      hoofContact,
      hipBase: -0.06,
      kneeBase: 0.06,
      prevPhase: 0,
    });
  }

  const hindLegs = [];
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.065, 0.358, 0.16);
    slopePivot.add(hipPivot);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.033, 7, 6), furMat);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.11, 7), furMat);
    thigh.position.y = -0.055;
    thigh.castShadow = true;
    const stifleCap = new THREE.Mesh(new THREE.SphereGeometry(0.021, 7, 6), furMat);
    stifleCap.position.y = -0.11;
    hipPivot.add(hipCap, thigh, stifleCap);

    const stiflePivot = new THREE.Group();
    stiflePivot.position.y = -0.11;
    hipPivot.add(stiflePivot);

    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.014, 0.13, 6), furMat);
    tibia.position.y = -0.065;
    tibia.castShadow = true;
    const hockCap = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 7, 6), furMat);
    hockCap.position.y = -0.13;
    stiflePivot.add(tibia, hockCap);

    const hockPivot = new THREE.Group();
    hockPivot.position.y = -0.13;
    stiflePivot.add(hockPivot);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.105, 6), furMat);
    cannon.position.y = -0.052;
    cannon.castShadow = true;
    const ankleCap = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 6, 5), furMat);
    ankleCap.position.y = -0.105;
    hockPivot.add(cannon, ankleCap);

    const fetlockPivot = new THREE.Group();
    fetlockPivot.position.y = -0.105;
    hockPivot.add(fetlockPivot);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.017, 7, 6), bellyMat);
    paw.scale.set(0.95, 0.65, 1.35);
    paw.position.set(0, -0.010, -0.008);
    const hoofContact = new THREE.Object3D();
    hoofContact.position.y = -0.020;
    fetlockPivot.add(paw, hoofContact);

    hindLegs.push({
      isHind: true,
      isLeft: side < 0,
      hipPivot,
      stiflePivot,
      hockPivot,
      fetlockPivot,
      hoofContact,
      hipBase: 0.34,
      stifleBase: -0.74,
      hockBase: 0.48,
      prevPhase: 0,
    });
  }

  return {
    root,
    slopePivot,
    bodyPivot,
    tailSegments,
    neckPivot,
    headPivot,
    legs: {
      LF: frontLegs[0],
      RF: frontLegs[1],
      LH: hindLegs[0],
      RH: hindLegs[1],
    },
  };
}

function buildOwlWingHalf(side, uMin, uMax, spanLen, chordRoot, chordTip, wingMat) {
  const segX = 4;
  const segZ = 2;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let ix = 0; ix <= segX; ix++) {
    const tx = ix / segX;
    const u = lerp(uMin, uMax, tx);
    const x = side * tx * spanLen;
    const chord = lerp(chordRoot, chordTip, tx);
    const camber = Math.sin(tx * Math.PI) * 0.018;
    const sweepBack = tx * spanLen * 0.14;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ; // 0 = leading edge (-Z, v = 1), 1 = trailing edge (+Z, v = 0)
      const z = lerp(-0.22 * chord, 0.78 * chord, tz) + sweepBack;
      const y = camber * (1 - tz * 0.4);
      pos.push(x, y, z);
      uv.push(u, 1 - tz);
    }
  }

  const stride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * stride + iz;
      const b = a + 1;
      const c = (ix + 1) * stride + iz;
      const d = c + 1;
      if (side > 0) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, wingMat);
  mesh.castShadow = true;
  return mesh;
}

function buildSnowyOwlMesh(textures) {
  const root = new THREE.Group();
  root.name = 'snowy-owl-tunturipollo';

  const plumageMat = new THREE.MeshStandardMaterial({
    map: textures.owlPlumage.map,
    bumpMap: textures.owlPlumage.bumpMap,
    bumpScale: 0.018,
    vertexColors: true,
    roughness: 0.88,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f7fb', roughness: 0.88 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.45 });
  const amberMat = new THREE.MeshStandardMaterial({
    color: '#f2be22',
    emissive: '#6e4e00',
    emissiveIntensity: 0.35,
    roughness: 0.22,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const wingMat = new THREE.MeshStandardMaterial({
    map: textures.owlWing,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });

  // Plump barred-white owl torso lofted cleanly along -Z
  const bodyGeo = createLoftedBodyGeometry([
    { z: 0.28, y: 0.0, rx: 0.01, ry: 0.01, color: '#dce4ec', bellyColor: '#edf3f8' },
    { z: 0.16, y: 0.0, rx: 0.105, ry: 0.088, color: '#dfe7ef', bellyColor: '#f3f7fb' },
    { z: 0.02, y: 0.0, rx: 0.132, ry: 0.118, color: '#e6edf4', bellyColor: '#f8fbff' },
    { z: -0.13, y: 0.01, rx: 0.118, ry: 0.110, color: '#edf3f8', bellyColor: '#fafdff' },
    { z: -0.22, y: 0.02, rx: 0.055, ry: 0.055, color: '#f2f6fa', bellyColor: '#fafdff' },
  ], 16);
  const body = new THREE.Mesh(bodyGeo, plumageMat);
  body.castShadow = true;
  root.add(body);

  // Fanned snowy tail feathers (fan extends backward +Z when rotated +PI/2 around X)
  const tailFanMat = new THREE.MeshStandardMaterial({
    map: textures.owlPlumage.map,
    color: '#f2f6fa',
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const tailFan = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10, Math.PI * 0.28, Math.PI * 0.44), tailFanMat);
  tailFan.rotation.x = Math.PI / 2;
  tailFan.position.set(0, 0.0, 0.22);
  root.add(tailFan);

  // Round head + crisp white facial disc + bright golden-amber owl eyes + hooked black beak
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.04, -0.22);
  root.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.102, 12, 10), whiteMat);
  head.scale.set(1.06, 0.94, 0.96);
  head.castShadow = true;
  const facialDisc = new THREE.Mesh(new THREE.CircleGeometry(0.088, 12), whiteMat);
  facialDisc.position.set(0, 0.004, -0.082);
  facialDisc.rotation.y = Math.PI;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.038, 6), beakMat);
  beak.rotation.x = -Math.PI * 0.62;
  beak.position.set(0, -0.012, -0.108);
  headPivot.add(head, facialDisc, beak);

  for (const side of [-1, 1]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), amberMat);
    iris.position.set(side * 0.038, 0.018, -0.086);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 7, 7), beakMat);
    pupil.position.set(side * 0.039, 0.018, -0.102);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.004, 5, 5), catchlightMat);
    glint.position.set(side * 0.044, 0.024, -0.108);
    headPivot.add(iris, pupil, glint);
  }

  // Tucked feathered talons below tail
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), whiteMat);
    foot.scale.set(0.8, 0.7, 1.5);
    foot.position.set(side * 0.045, -0.095, 0.10);
    root.add(foot);
  }

  // Articulated 2-segment wings (wingspan ~1.44m) with fanned primary flight feathers
  const wings = [];
  for (const side of [-1, 1]) {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(side * 0.11, 0.035, -0.06);
    root.add(innerPivot);

    const innerMesh = buildOwlWingHalf(side, 0.0, 0.52, 0.34, 0.36, 0.34, wingMat);
    innerPivot.add(innerMesh);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 0.34, 0, 0.045);
    innerPivot.add(outerPivot);

    const outerMesh = buildOwlWingHalf(side, 0.50, 1.0, 0.38, 0.34, 0.22, wingMat);
    outerPivot.add(outerMesh);

    wings.push({ side, innerPivot, outerPivot });
  }

  return { root, headPivot, wings };
}

function buildPtarmiganMesh(textures) {
  const root = new THREE.Group();
  root.name = 'ptarmigan-riekko';

  const whitePlumageMat = new THREE.MeshStandardMaterial({
    map: textures.foxFur.map,
    bumpMap: textures.foxFur.bumpMap,
    bumpScale: 0.015,
    vertexColors: true,
    color: '#f9fcff',
    roughness: 0.90,
  });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.65 });
  const combMat = new THREE.MeshStandardMaterial({ color: '#cf2a2a', roughness: 0.55 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#f3f7fc', roughness: 0.92 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.088;
  root.add(bodyPivot);

  // Plump pear-shaped winter Willow Ptarmigan torso
  const torsoGeo = createLoftedBodyGeometry([
    { z: 0.135, y: 0.025, rx: 0.012, ry: 0.008, color: '#22262e', bellyColor: '#22262e' },
    { z: 0.075, y: 0.015, rx: 0.056, ry: 0.048, color: '#edf3f8', bellyColor: '#fafdff' },
    { z: 0.0, y: 0.0, rx: 0.068, ry: 0.062, color: '#f4f8fc', bellyColor: '#ffffff' },
    { z: -0.068, y: 0.012, rx: 0.056, ry: 0.056, color: '#f6fafe', bellyColor: '#ffffff' },
    { z: -0.105, y: 0.032, rx: 0.025, ry: 0.025, color: '#f9fcff', bellyColor: '#ffffff' },
  ], 14);
  const torso = new THREE.Mesh(torsoGeo, whitePlumageMat);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Folded snowy wing shells
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 7), legMat);
    wing.scale.set(0.35, 0.85, 1.55);
    wing.position.set(side * 0.056, 0.01, 0.015);
    wing.rotation.y = side * -0.12;
    wing.castShadow = true;
    bodyPivot.add(wing);
  }

  // Head pivot for pecking & curious glances
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.048, -0.088);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), legMat);
  head.position.set(0, 0.042, -0.012);
  head.castShadow = true;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.022, 6), blackMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.038, -0.054);
  headPivot.add(head, beak);

  for (const side of [-1, 1]) {
    const lore = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.026), blackMat);
    lore.position.set(side * 0.031, 0.044, -0.032);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 6), blackMat);
    eye.position.set(side * 0.033, 0.048, -0.026);
    const comb = new THREE.Mesh(new THREE.SphereGeometry(0.007, 5, 5), combMat);
    comb.scale.set(0.6, 0.7, 1.4);
    comb.position.set(side * 0.026, 0.060, -0.024);
    headPivot.add(lore, eye, comb);
  }

  // Articulated feathered snowshoe bird legs
  const legs = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.028, 0.082, 0.005);
    root.add(legPivot);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.068, 6), legMat);
    shin.position.y = -0.034;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), legMat);
    foot.scale.set(0.95, 0.45, 1.45);
    foot.position.set(0, -0.072, -0.008);
    legPivot.add(shin, foot);
    legs.push(legPivot);
  }

  return { root, bodyPivot, headPivot, legs };
}

export function buildWildlife(scene, groundHeight, textures, callbacks = {}) {
  const onAnimalStep = callbacks.onAnimalStep;
  const reindeer = buildReindeerMesh(textures);
  const fox = buildArcticFoxMesh(textures);
  const owl = buildSnowyOwlMesh(textures);
  const ptarmigans = [
    buildPtarmiganMesh(textures),
    buildPtarmiganMesh(textures),
  ];
  scene.add(reindeer.root, fox.root, owl.root, ptarmigans[0].root, ptarmigans[1].root);

  // Pooled cold nostril breath puffs for the reindeer
  const breathPool = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.particle,
        color: '#ddeeff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    sp.visible = false;
    scene.add(sp);
    breathPool.push({ sp, age: 99, maxAge: 1.5, vel: new THREE.Vector3(), scale0: 0.08 });
  }
  let breathCooldown = 0.8;

  function emitReindeerBreath(forwardYaw) {
    const slot = breathPool.find((b) => !b.sp.visible);
    if (!slot) return;
    reindeer.root.updateMatrixWorld(true);
    reindeer.breathOrigin.getWorldPosition(TMP_V3);
    slot.sp.position.copy(TMP_V3);
    slot.sp.visible = true;
    slot.age = 0;
    slot.maxAge = 1.35;
    slot.scale0 = 0.075;
    slot.vel.set(-Math.sin(forwardYaw) * 0.24, 0.22, -Math.cos(forwardYaw) * 0.24);
  }

  function updateBreathPool(dt) {
    for (const b of breathPool) {
      if (!b.sp.visible) continue;
      b.age += dt;
      const t = b.age / b.maxAge;
      if (t >= 1) {
        b.sp.visible = false;
        continue;
      }
      b.sp.position.addScaledVector(b.vel, dt);
      const sc = b.scale0 * (1 + t * 3.4);
      b.sp.scale.set(sc, sc, 1);
      b.sp.material.opacity = Math.sin(t * Math.PI) * 0.34;
    }
  }

  // ---------------- REINDEER STATE & GAIT ----------------
  const reindeerWaypoints = [
    new THREE.Vector2(-9.2, 3.6),
    new THREE.Vector2(-6.0, 2.8),
    new THREE.Vector2(-5.2, 5.4),
    new THREE.Vector2(-8.6, 6.4),
  ];
  let rWpIdx = 0;
  let rPosX = reindeerWaypoints[0].x;
  let rPosZ = reindeerWaypoints[0].y;
  let rYaw = 0.6;
  let rGaitPhase = 0;
  let rSpeedNorm = 0;
  let rGrazeBlend = 0;
  let rGrazeTimer = 2.5;
  let rIsGrazing = false;
  let rFrozen = false;
  let rFriendlyTimer = 0;
  let rFeedTimer = -1;

  function applyReindeerGait(gaitPhase, speedNorm, grazeBlend, time, stampSteps = true) {
    const trotBlend = clamp((speedNorm - 0.65) / 0.35, 0, 1);
    const phases = {
      LH: gaitPhase,
      LF: lerp(gaitPhase + 0.25, gaitPhase + 0.54, trotBlend),
      RH: gaitPhase + 0.5,
      RF: lerp(gaitPhase + 0.75, gaitPhase + 0.04, trotBlend),
    };
    const stride = lerp(0.32, 0.44, trotBlend);
    const ampScale = clamp(speedNorm, 0, 1.15);

    const hF = groundHeight(rPosX - Math.sin(rYaw) * 0.45, rPosZ - Math.cos(rYaw) * 0.45);
    const hB = groundHeight(rPosX + Math.sin(rYaw) * 0.45, rPosZ + Math.cos(rYaw) * 0.45);
    reindeer.slopePivot.rotation.x = clamp(Math.atan2(hF - hB, 0.9), -0.35, 0.35);

    for (const key of ['LH', 'LF', 'RH', 'RF']) {
      const leg = reindeer.legs[key];
      const landed = solveQuadrupedLeg(leg, phases[key], leg.prevPhase, stride, ampScale, leg.isHind);
      leg.prevPhase = phases[key];
      if (landed && stampSteps && speedNorm > 0.15 && onAnimalStep) {
        reindeer.root.updateMatrixWorld(true);
        leg.hoofContact.getWorldPosition(TMP_V3);
        onAnimalStep(TMP_V3.x, TMP_V3.z, rYaw, null, 1.0, 'hoof');
      }
    }

    const bob = Math.cos(gaitPhase * Math.PI * 4) * 0.022 * ampScale;
    const roll = Math.sin(gaitPhase * Math.PI * 2) * 0.030 * ampScale;
    reindeer.bodyPivot.position.y = 0.94 + bob - grazeBlend * 0.015;
    reindeer.bodyPivot.rotation.z = roll;
    reindeer.bodyPivot.rotation.x = Math.sin(gaitPhase * Math.PI * 4 + 0.6) * 0.022 * ampScale - grazeBlend * 0.05;

    const neckWalkBob = Math.sin(gaitPhase * Math.PI * 4 + 0.9) * 0.055 * ampScale;
    const feedNod = rFeedTimer >= 0 ? Math.sin((rFeedTimer / 1.4) * Math.PI) * 0.65 : 0;
    const targetNeck = lerp(-0.56 + neckWalkBob - feedNod, -1.62 + Math.sin(time * 3.0) * 0.05, grazeBlend);
    reindeer.neckPivot.rotation.x = targetNeck;
    reindeer.headPivot.rotation.x = -0.22 - targetNeck + (grazeBlend > 0.3 ? Math.sin(time * 4.4) * 0.04 : 0);

    const earFlick = Math.pow(Math.max(0, Math.sin(time * 1.9 + 1.2)), 14) * 0.32 + (rFeedTimer >= 0 ? Math.sin(time * 22.0) * 0.22 : 0);
    reindeer.ears[0].rotation.x = 0.24 + earFlick;
    reindeer.ears[1].rotation.x = 0.24 - Math.sin(time * 1.3) * 0.05;
    reindeer.tailPivot.rotation.z = Math.sin(time * 2.4 + gaitPhase * 6.28) * 0.14 * (0.3 + ampScale);
  }

  // ---------------- ARCTIC FOX STATE & GAIT ----------------
  const foxWaypoints = [
    new THREE.Vector2(1.4, 6.4),
    new THREE.Vector2(4.2, 6.8),
    new THREE.Vector2(8.2, 7.4),
    new THREE.Vector2(9.4, 3.0),
    new THREE.Vector2(3.4, 3.2),
  ];
  let fWpIdx = 1;
  let fPosX = foxWaypoints[0].x;
  let fPosZ = foxWaypoints[0].y;
  let fYaw = 1.25;
  let fGaitPhase = 0;
  let fSpeedNorm = 0;
  let fSniffBlend = 0;
  let fPauseTimer = 3.2;
  let fIsSniffing = false;
  let fFrozen = false;

  function applyFoxGait(gaitPhase, speedNorm, sniffBlend, time, stampSteps = true) {
    const phases = {
      LH: gaitPhase,
      RF: gaitPhase + 0.04,
      RH: gaitPhase + 0.5,
      LF: gaitPhase + 0.54,
    };
    const ampScale = clamp(speedNorm, 0, 1.15);

    const hF = groundHeight(fPosX - Math.sin(fYaw) * 0.22, fPosZ - Math.cos(fYaw) * 0.22);
    const hB = groundHeight(fPosX + Math.sin(fYaw) * 0.22, fPosZ + Math.cos(fYaw) * 0.22);
    fox.slopePivot.rotation.x = clamp(Math.atan2(hF - hB, 0.44), -0.4, 0.4);

    for (const key of ['LH', 'LF', 'RH', 'RF']) {
      const leg = fox.legs[key];
      const landed = solveQuadrupedLeg(leg, phases[key], leg.prevPhase, 0.36, ampScale, leg.isHind);
      leg.prevPhase = phases[key];
      if (landed && stampSteps && speedNorm > 0.15 && onAnimalStep) {
        fox.root.updateMatrixWorld(true);
        leg.hoofContact.getWorldPosition(TMP_V3);
        onAnimalStep(TMP_V3.x, TMP_V3.z, fYaw, null, 1.0, 'paw');
      }
    }

    const bounce = Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * 0.018 * ampScale;
    fox.bodyPivot.position.y = 0.355 + bounce - sniffBlend * 0.01;
    fox.bodyPivot.rotation.z = Math.sin(gaitPhase * Math.PI * 2) * 0.045 * ampScale;

    const neckTarget = lerp(-0.45 + Math.sin(gaitPhase * Math.PI * 4) * 0.04 * ampScale, -1.35 + Math.sin(time * 5.2) * 0.08, sniffBlend);
    fox.neckPivot.rotation.x = neckTarget;
    fox.headPivot.rotation.x = -0.10 - neckTarget;

    for (let i = 0; i < fox.tailSegments.length; i++) {
      const seg = fox.tailSegments[i];
      const wave = Math.sin(time * (3.2 + ampScale * 3.5) - i * 0.72) * (0.14 + 0.12 * ampScale);
      seg.rotation.y = wave;
      seg.rotation.x = i === 0 ? lerp(0.24, 0.06, ampScale) : -0.05 + Math.cos(time * 3.0 - i) * 0.03;
    }
  }

  // ---------------- SNOWY OWL SOARING STATE ----------------
  let oFrozen = false;
  let owlU = 0.4;
  let prevOwlYaw = 0;

  function applyOwlWingPose(flapAngle, outerLag) {
    for (const w of owl.wings) {
      w.innerPivot.rotation.z = w.side * flapAngle;
      w.outerPivot.rotation.z = w.side * outerLag;
    }
  }

  function updateOwl(time, dt) {
    owlU += dt * 0.18;
    const x = -1.5 + Math.sin(owlU) * 20.0;
    const z = 5.5 + Math.sin(owlU * 2.0) * 9.5;
    const dx = Math.cos(owlU) * 20.0 * 0.18;
    const dz = Math.cos(owlU * 2.0) * 19.0 * 0.18;
    const y = 9.0 + Math.sin(owlU * 3.0 + 0.5) * 2.1;

    const targetYaw = Math.atan2(-dx, -dz);
    const turnRate = wrapAngleDiff(targetYaw, prevOwlYaw) / Math.max(0.005, dt);
    prevOwlYaw = targetYaw;

    owl.root.position.set(x, y, z);
    owl.root.rotation.y = targetYaw;
    owl.root.rotation.z = lerp(owl.root.rotation.z, clamp(-turnRate * 0.55, -0.45, 0.45), Math.min(1, dt * 3.5));

    // Realistic flap-and-glide cycle (~7.5s period: 4s silent beats + 3.5s thermal glide)
    const cycle = time % 7.5;
    let innerFlap = 0.08;
    let outerLag = -0.06;
    if (cycle < 4.2) {
      const beatPhase = (cycle / 4.2) * Math.PI * 2 * 4.5;
      innerFlap = Math.sin(beatPhase) * 0.44 + 0.06;
      outerLag = Math.sin(beatPhase - 0.85) * 0.48;
      owl.root.position.y += Math.sin(beatPhase - 1.2) * 0.14;
    } else {
      const glideT = (cycle - 4.2) / 3.3;
      innerFlap = 0.08 + Math.sin(glideT * Math.PI) * 0.06;
      outerLag = -0.05;
    }
    applyOwlWingPose(innerFlap, outerLag);
    owl.headPivot.rotation.y = Math.sin(time * 0.9) * 0.22;
  }

  // ---------------- WILLOW PTARMIGAN PAIR ----------------
  const pStates = [
    { homeX: -4.4, homeZ: 6.2, x: -4.4, z: 6.2, tx: -3.9, tz: 6.4, yaw: 0.7, phase: 0, wait: 1.4, hopY: 0, hopVy: 0 },
    { homeX: -3.8, homeZ: 6.7, x: -3.8, z: 6.7, tx: -4.3, tz: 6.5, yaw: -1.8, phase: 0.4, wait: 0.6, hopY: 0, hopVy: 0 },
  ];
  let pFrozen = false;

  function updatePtarmigans(time, dt, playerPos) {
    for (let i = 0; i < ptarmigans.length; i++) {
      const mesh = ptarmigans[i];
      const st = pStates[i];
      const distPlayer = playerPos ? Math.hypot(playerPos.x - st.x, playerPos.z - st.z) : 99;

      if (distPlayer < 3.0 && st.hopY <= 0.001) {
        st.hopVy = 1.65;
        st.wait = 0;
        const ax = st.x - playerPos.x;
        const az = st.z - playerPos.z;
        const inv = 1 / Math.max(0.1, Math.hypot(ax, az));
        st.tx = clamp(st.homeX + ax * inv * 1.4, -10.5, -1.5);
        st.tz = clamp(st.homeZ + az * inv * 1.4, 2.5, 8.8);
      }

      if (st.hopY > 0 || st.hopVy > 0) {
        st.hopVy -= 7.8 * dt;
        st.hopY = Math.max(0, st.hopY + st.hopVy * dt);
        if (st.hopY === 0) st.hopVy = 0;
      }

      const dx = st.tx - st.x;
      const dz = st.tz - st.z;
      const distT = Math.hypot(dx, dz);

      if (distT > 0.14 && st.wait <= 0) {
        const targetYaw = Math.atan2(-dx, -dz);
        st.yaw += wrapAngleDiff(targetYaw, st.yaw) * Math.min(1, dt * 6);
        const speed = st.hopY > 0.02 ? 1.35 : 0.42;
        st.x += -Math.sin(st.yaw) * speed * dt;
        st.z += -Math.cos(st.yaw) * speed * dt;
        st.phase += dt * speed * 16.0;

        mesh.legs[0].rotation.x = Math.sin(st.phase) * 0.48;
        mesh.legs[1].rotation.x = -Math.sin(st.phase) * 0.48;
        mesh.bodyPivot.position.y = 0.088 + Math.abs(Math.sin(st.phase)) * 0.008;
        mesh.headPivot.rotation.x = Math.sin(st.phase * 2) * 0.14;
      } else {
        if (st.wait <= 0) {
          st.wait = 1.8 + Math.random() * 2.2;
          const a = Math.random() * Math.PI * 2;
          const rad = 0.55 + Math.random() * 0.85;
          st.tx = st.homeX + Math.cos(a) * rad;
          st.tz = st.homeZ + Math.sin(a) * rad;
        }
        st.wait -= dt;
        mesh.legs[0].rotation.x = lerp(mesh.legs[0].rotation.x, 0, Math.min(1, dt * 8));
        mesh.legs[1].rotation.x = lerp(mesh.legs[1].rotation.x, 0, Math.min(1, dt * 8));
        // Gentle pecking into snow / willow twigs
        const peck = Math.pow(Math.max(0, Math.sin(time * 4.2 + i * 2.1)), 6);
        mesh.headPivot.rotation.x = -0.65 * peck;
        mesh.headPivot.rotation.y = Math.sin(time * 1.4 + i) * 0.25 * (1 - peck);
      }

      mesh.root.position.set(st.x, groundHeight(st.x, st.z) + st.hopY - 0.005, st.z);
      mesh.root.rotation.y = st.yaw;
    }
  }

  // ---------------- SHOOTING STARS ----------------
  const starGeo = new THREE.BufferGeometry();
  const starPositions = new Float32Array(6);
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.LineBasicMaterial({
    color: '#d8f6ff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shootingStar = new THREE.Line(starGeo, starMat);
  shootingStar.frustumCulled = false;
  scene.add(shootingStar);

  let nextMeteorIn = 5.5;
  let meteorAge = -1;
  const meteorStart = new THREE.Vector3();
  const meteorDir = new THREE.Vector3();

  function spawnMeteor(camPos) {
    meteorAge = 0;
    const startX = camPos.x + (Math.random() - 0.5) * 140;
    const startY = 48 + Math.random() * 44;
    const startZ = camPos.z - 120 - Math.random() * 70;
    meteorStart.set(startX, startY, startZ);
    meteorDir
      .set((Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.45), -0.45 - Math.random() * 0.25, 0.12)
      .normalize();
  }

  function setReviewPose(x = -7.2, z = 4.5, targetYaw = -1.15, gaitPhase = 0.94) {
    rFrozen = true;
    rPosX = x;
    rPosZ = z;
    rYaw = targetYaw;
    const y = groundHeight(rPosX, rPosZ) - 0.01;
    reindeer.root.position.set(rPosX, y, rPosZ);
    reindeer.root.rotation.y = rYaw;
    applyReindeerGait(gaitPhase, 0.72, 0.0, 2.0, false);
    reindeer.headPivot.rotation.y = 0.34;
    emitReindeerBreath(rYaw);
    updateBreathPool(0.28);
    if (onAnimalStep) {
      onAnimalStep(x + Math.sin(rYaw) * 0.48 - Math.cos(rYaw) * 0.14, z + Math.cos(rYaw) * 0.48 + Math.sin(rYaw) * 0.14, rYaw, null, 1.0, 'hoof');
      onAnimalStep(x + Math.sin(rYaw) * 0.12 + Math.cos(rYaw) * 0.14, z + Math.cos(rYaw) * 0.12 - Math.sin(rYaw) * 0.14, rYaw, null, 1.0, 'hoof');
    }
  }

  function setFoxReviewPose(x = 2.4, z = 6.2, targetYaw = -2.35, gaitPhase = 0.19) {
    fFrozen = true;
    fPosX = x;
    fPosZ = z;
    fYaw = targetYaw;
    const y = groundHeight(fPosX, fPosZ) + 0.005;
    fox.root.position.set(fPosX, y, fPosZ);
    fox.root.rotation.y = fYaw;
    applyFoxGait(gaitPhase, 0.92, 0.0, 2.0, false);
    fox.headPivot.rotation.y = -0.35;
    if (onAnimalStep) {
      onAnimalStep(x + Math.sin(fYaw) * 0.42 - Math.cos(fYaw) * 0.06, z + Math.cos(fYaw) * 0.42 + Math.sin(fYaw) * 0.06, fYaw, null, 1.0, 'paw');
      onAnimalStep(x + Math.sin(fYaw) * 0.15 + Math.cos(fYaw) * 0.06, z + Math.cos(fYaw) * 0.15 - Math.sin(fYaw) * 0.06, fYaw, null, 1.0, 'paw');
    }
  }

  function setFaunaReviewPose() {
    oFrozen = true;
    pFrozen = true;
    // Dramatic mid-glide banking Snowy Owl overhead
    owl.root.position.set(-2.3, 2.75, 5.4);
    owl.root.rotation.set(-0.18, -2.55, 0.36);
    owl.headPivot.rotation.set(0.12, -0.35, 0);
    applyOwlWingPose(0.24, -0.14);

    // Willow Ptarmigan pair clearly grounded in foreground sunlit snow
    ptarmigans[0].root.position.set(-3.15, groundHeight(-3.15, 6.45) - 0.005, 6.45);
    ptarmigans[0].root.rotation.y = -2.45;
    ptarmigans[0].legs[0].rotation.x = 0.32;
    ptarmigans[0].legs[1].rotation.x = -0.25;
    ptarmigans[0].headPivot.rotation.set(-0.12, 0.25, 0);

    ptarmigans[1].root.position.set(-2.45, groundHeight(-2.45, 6.65) - 0.005, 6.65);
    ptarmigans[1].root.rotation.y = 2.65;
    ptarmigans[1].headPivot.rotation.set(-0.42, -0.18, 0);
  }

  function updateReindeer(time, dt, playerPos) {
    if (rFriendlyTimer > 0) rFriendlyTimer = Math.max(0, rFriendlyTimer - dt);
    if (rFeedTimer >= 0) {
      rFeedTimer += dt;
      if (rFeedTimer >= 1.4) rFeedTimer = -1;
    }

    const target = reindeerWaypoints[rWpIdx];
    const dx = target.x - rPosX;
    const dz = target.y - rPosZ;
    const distWp = Math.hypot(dx, dz);
    const distPlayer = playerPos ? Math.hypot(playerPos.x - rPosX, playerPos.z - rPosZ) : 99;

    let targetSpeed = 0.65;
    if (distPlayer < 4.5 && playerPos && rFriendlyTimer <= 0) {
      const targetYaw = Math.atan2(-(rPosX - playerPos.x), -(rPosZ - playerPos.z));
      rYaw += wrapAngleDiff(targetYaw, rYaw) * Math.min(1, dt * 3.0);
      targetSpeed = 1.12;
      rIsGrazing = false;
      reindeer.headPivot.rotation.y = lerp(reindeer.headPivot.rotation.y, 0, Math.min(1, dt * 4));
    } else if (distPlayer < 9.0 && playerPos) {
      targetSpeed = 0;
      rIsGrazing = false;
      const lookYaw = Math.atan2(-(playerPos.x - rPosX), -(playerPos.z - rPosZ));
      const rel = clamp(wrapAngleDiff(lookYaw, rYaw), -0.78, 0.78);
      reindeer.headPivot.rotation.y = lerp(reindeer.headPivot.rotation.y, rel, Math.min(1, dt * 4));
    } else {
      reindeer.headPivot.rotation.y = lerp(reindeer.headPivot.rotation.y, 0, Math.min(1, dt * 2.5));
      rGrazeTimer -= dt;
      if (rGrazeTimer <= 0) {
        rIsGrazing = !rIsGrazing;
        rGrazeTimer = rIsGrazing ? 2.6 + Math.random() * 2.2 : 4.2 + Math.random() * 3.2;
      }
      if (rIsGrazing) targetSpeed = 0;
    }

    rSpeedNorm = lerp(rSpeedNorm, targetSpeed, Math.min(1, dt * 5.0));
    rGrazeBlend = lerp(rGrazeBlend, rIsGrazing ? 1 : 0, Math.min(1, dt * 2.8));

    if (rSpeedNorm > 0.05) {
      if (distWp < 0.45) {
        rWpIdx = (rWpIdx + 1) % reindeerWaypoints.length;
      } else if (distPlayer >= 4.5) {
        const targetYaw = Math.atan2(-dx, -dz);
        rYaw += wrapAngleDiff(targetYaw, rYaw) * Math.min(1, dt * 2.2);
      }

      const nx = rPosX - Math.sin(rYaw) * rSpeedNorm * dt;
      const nz = rPosZ - Math.cos(rYaw) * rSpeedNorm * dt;
      if (groundHeight(nx, nz) > 0.24) {
        rPosX = nx;
        rPosZ = nz;
      } else {
        rWpIdx = (rWpIdx + 1) % reindeerWaypoints.length;
      }
      rGaitPhase = frac(rGaitPhase + dt * rSpeedNorm * 1.15);
    }

    reindeer.root.position.set(rPosX, groundHeight(rPosX, rPosZ) - 0.02, rPosZ);
    reindeer.root.rotation.y = rYaw;
    applyReindeerGait(rGaitPhase, rSpeedNorm, rGrazeBlend, time, true);

    breathCooldown -= dt;
    if (breathCooldown <= 0) {
      breathCooldown = rSpeedNorm > 0.7 ? 1.15 : 2.1;
      emitReindeerBreath(rYaw);
    }
  }

  function updateFox(time, dt, playerPos) {
    const target = foxWaypoints[fWpIdx];
    const dx = target.x - fPosX;
    const dz = target.y - fPosZ;
    const distWp = Math.hypot(dx, dz);
    const distPlayer = playerPos ? Math.hypot(playerPos.x - fPosX, playerPos.z - fPosZ) : 99;

    let targetSpeed = 1.05;
    if (distPlayer < 3.6 && playerPos) {
      const targetYaw = Math.atan2(-(fPosX - playerPos.x), -(fPosZ - playerPos.z));
      fYaw += wrapAngleDiff(targetYaw, fYaw) * Math.min(1, dt * 4.5);
      targetSpeed = 1.55;
      fIsSniffing = false;
      fox.headPivot.rotation.y = lerp(fox.headPivot.rotation.y, 0, Math.min(1, dt * 5));
    } else if (distPlayer < 7.5 && playerPos) {
      targetSpeed = 0;
      fIsSniffing = false;
      const lookYaw = Math.atan2(-(playerPos.x - fPosX), -(playerPos.z - fPosZ));
      const rel = clamp(wrapAngleDiff(lookYaw, fYaw), -0.85, 0.85);
      fox.headPivot.rotation.y = lerp(fox.headPivot.rotation.y, rel, Math.min(1, dt * 5));
    } else {
      fox.headPivot.rotation.y = lerp(fox.headPivot.rotation.y, 0, Math.min(1, dt * 3));
      fPauseTimer -= dt;
      if (fPauseTimer <= 0) {
        fIsSniffing = !fIsSniffing;
        fPauseTimer = fIsSniffing ? 1.8 + Math.random() * 1.8 : 4.5 + Math.random() * 3.5;
      }
      if (fIsSniffing) targetSpeed = 0;
    }

    fSpeedNorm = lerp(fSpeedNorm, targetSpeed, Math.min(1, dt * 6.5));
    fSniffBlend = lerp(fSniffBlend, fIsSniffing ? 1 : 0, Math.min(1, dt * 4.0));

    if (fSpeedNorm > 0.05) {
      if (distWp < 0.45) {
        fWpIdx = (fWpIdx + 1) % foxWaypoints.length;
      } else if (distPlayer >= 3.6) {
        const targetYaw = Math.atan2(-dx, -dz);
        fYaw += wrapAngleDiff(targetYaw, fYaw) * Math.min(1, dt * 3.2);
      }

      const nx = fPosX - Math.sin(fYaw) * fSpeedNorm * dt;
      const nz = fPosZ - Math.cos(fYaw) * fSpeedNorm * dt;
      if (groundHeight(nx, nz) > 0.24) {
        fPosX = nx;
        fPosZ = nz;
      } else {
        fWpIdx = (fWpIdx + 1) % foxWaypoints.length;
      }
      fGaitPhase = frac(fGaitPhase + dt * fSpeedNorm * 1.85);
    }

    fox.root.position.set(fPosX, groundHeight(fPosX, fPosZ) + 0.005, fPosZ);
    fox.root.rotation.y = fYaw;
    applyFoxGait(fGaitPhase, fSpeedNorm, fSniffBlend, time, true);
  }

  function update(time, dt, playerPos, nightPhase, stormIntensity) {
    if (!rFrozen) updateReindeer(time, dt, playerPos);
    if (!fFrozen) updateFox(time, dt, playerPos);
    if (!oFrozen) updateOwl(time, dt);
    if (!pFrozen) updatePtarmigans(time, dt, playerPos);
    updateBreathPool(dt);

    // Shooting stars in clear polar night
    if (nightPhase > 0.72 && stormIntensity < 0.25 && playerPos) {
      if (meteorAge < 0) {
        nextMeteorIn -= dt;
        if (nextMeteorIn <= 0) {
          nextMeteorIn = 8.0 + Math.random() * 7.0;
          spawnMeteor(playerPos);
        }
      } else {
        meteorAge += dt;
        const dur = 0.85;
        if (meteorAge >= dur) {
          meteorAge = -1;
          starMat.opacity = 0;
        } else {
          const t = meteorAge / dur;
          const speed = 78;
          const headDist = meteorAge * speed;
          const tailDist = Math.max(0, headDist - 12.0 * Math.sin(t * Math.PI));
          const posArr = starGeo.attributes.position.array;
          posArr[0] = meteorStart.x + meteorDir.x * tailDist;
          posArr[1] = meteorStart.y + meteorDir.y * tailDist;
          posArr[2] = meteorStart.z + meteorDir.z * tailDist;
          posArr[3] = meteorStart.x + meteorDir.x * headDist;
          posArr[4] = meteorStart.y + meteorDir.y * headDist;
          posArr[5] = meteorStart.z + meteorDir.z * headDist;
          starGeo.attributes.position.needsUpdate = true;
          starMat.opacity = Math.sin(t * Math.PI) * 0.92;
        }
      }
    } else {
      starMat.opacity = 0;
      meteorAge = -1;
    }
  }

  function feedReindeer() {
    rFriendlyTimer = 25.0;
    rFeedTimer = 0;
    rIsGrazing = false;
    emitReindeerBreath(rYaw);
    if (callbacks.onReindeerFeed) callbacks.onReindeerFeed();
  }

  function reactToImpact(pos) {
    if (!pos) return;
    for (const st of pStates) {
      if (Math.hypot(pos.x - st.x, pos.z - st.z) < 4.5 && st.hopY <= 0.01) {
        st.hopVy = 2.0 + Math.random() * 0.55;
        st.wait = 0;
        const ax = st.x - pos.x;
        const az = st.z - pos.z;
        const inv = 1 / Math.max(0.1, Math.hypot(ax, az));
        st.tx = clamp(st.homeX + ax * inv * 1.5, -10.5, -1.5);
        st.tz = clamp(st.homeZ + az * inv * 1.5, 2.5, 8.8);
      }
    }
    if (Math.hypot(pos.x - fPosX, pos.z - fPosZ) < 3.6) {
      fIsSniffing = false;
      fWpIdx = (fWpIdx + 1) % foxWaypoints.length;
    }
  }

  const interactables = [
    {
      id: 'reindeer-feed',
      mesh: reindeer.torsoMesh,
      extraMeshes: [reindeer.neckMesh, reindeer.headMesh],
      position: reindeer.root.position,
      maxDist: 3.6,
      getLabel: () => 'Rentier füttern (Poro)',
      trigger: feedReindeer,
    },
  ];

  return {
    root: reindeer.root,
    foxRoot: fox.root,
    owlRoot: owl.root,
    ptarmiganRoots: ptarmigans.map((p) => p.root),
    interactables,
    get reindeerPos() {
      return reindeer.root.position;
    },
    get foxPos() {
      return fox.root.position;
    },
    setReviewPose,
    setFoxReviewPose,
    setFaunaReviewPose,
    reactToImpact,
    update,
  };
}
