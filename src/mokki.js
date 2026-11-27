import * as THREE from 'three';
import { fbm2 } from './noise.js';

const fireVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fireFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float t = uTime * 3.2;
  float n1 = noise(vec2(uv.x * 5.0, uv.y * 4.5 - t));
  float n2 = noise(vec2(uv.x * 10.0 + 3.1, uv.y * 8.0 - t * 1.6));
  float flameShape = (1.0 - uv.y) * (1.0 - pow(abs(uv.x - 0.5) * 2.0, 1.6));
  float fire = flameShape + (n1 * 0.42 + n2 * 0.25 - 0.34) * (1.0 - uv.y * 0.5);
  fire *= uIntensity;

  float alpha = smoothstep(0.14, 0.52, fire);
  if (alpha < 0.01) discard;

  vec3 red = vec3(0.88, 0.20, 0.04);
  vec3 orange = vec3(1.0, 0.55, 0.12);
  vec3 yellow = vec3(1.0, 0.92, 0.62);

  vec3 col = mix(red, orange, smoothstep(0.2, 0.55, fire));
  col = mix(col, yellow, smoothstep(0.55, 0.95, fire));
  gl_FragColor = vec4(col * 1.45, alpha);
}
`;

export function createFireShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: fireVertexShader,
    fragmentShader: fireFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function createStormLantern(warmColor = '#ffb35c', intensity = 3.2, distance = 11.5) {
  const group = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#202428',
    roughness: 0.55,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b4',
    emissive: warmColor,
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.045, 10), ironMat);
  base.position.y = 0.022;
  group.add(base);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.16, 10), glassMat);
  glass.position.y = 0.125;
  group.add(glass);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.075, 10), ironMat);
  cap.position.y = 0.235;
  group.add(cap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 12), ironMat);
  ring.position.y = 0.285;
  group.add(ring);

  // Thin vertical guard struts
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 4), ironMat);
    strut.position.set(Math.cos(a) * 0.075, 0.125, Math.sin(a) * 0.075);
    group.add(strut);
  }

  const light = new THREE.PointLight(warmColor, intensity, distance, 1.7);
  light.position.set(0, 0.12, 0);
  group.add(light);

  return { group, light, glassMat };
}

export function addLogSegment(group, x1, z1, x2, z2, y, radius, logMat, endMat, overhangStart = 0.28, overhangEnd = overhangStart) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const baseLen = Math.hypot(dx, dz);
  if (baseLen < 1e-4) return null;
  const ux = dx / baseLen;
  const uz = dz / baseLen;
  const sx = x1 - ux * overhangStart;
  const sz = z1 - uz * overhangStart;
  const ex = x2 + ux * overhangEnd;
  const ez = z2 + uz * overhangEnd;
  const len = Math.hypot(ex - sx, ez - sz);
  const angle = Math.atan2(dx, dz);

  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, [logMat, endMat, endMat]);
  mesh.position.set((sx + ex) * 0.5, y, (sz + ez) * 0.5);
  mesh.rotation.y = angle;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildSculptedRoofSnow(width, depth, thickness, seed, snowMat) {
  const geo = new THREE.BoxGeometry(width, thickness, depth, 20, 2, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / (width * 0.5);
    const nz = z / (depth * 0.5);
    const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
    const pillow = Math.max(0, 1 - edgeDist * edgeDist);
    const drift = (fbm2(x * 0.9 + seed, z * 0.9 - seed, 3, 2.0, 0.5, seed) - 0.5) * 0.08;
    const droop = Math.max(0, edgeDist - 0.84) * 0.35;
    if (y > 0) {
      pos.setY(i, y * (0.65 + 0.58 * pillow) + drift - droop);
    } else {
      pos.setY(i, y - droop * 0.75);
    }
    // Slight organic lip bulge along outer eaves
    if (edgeDist > 0.9) {
      pos.setX(i, x * 1.018);
      pos.setZ(i, z * 1.018);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, snowMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWindowAssembly(width, height, frameMat, glassMat, snowMat = null) {
  const win = new THREE.Group();
  const frameT = 0.068;
  const frameD = 0.21;

  const top = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2.2, frameT, frameD), frameMat);
  top.position.y = height * 0.5 + frameT * 0.5;
  // Projecting weather drip-cap molding
  const dripCap = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2.8, 0.036, frameD * 1.48), frameMat);
  dripCap.position.set(0, height * 0.5 + frameT + 0.015, -0.02);

  const bot = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2.6, frameT * 1.25, frameD * 1.52), frameMat);
  bot.position.set(0, -height * 0.5 - frameT * 0.45, -0.01);
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), frameMat);
  left.position.x = -width * 0.5 - frameT * 0.5;
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), frameMat);
  right.position.x = width * 0.5 + frameT * 0.5;

  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, height, 0.045), frameMat);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.032, 0.045), frameMat);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMat);

  win.add(top, dripCap, bot, left, right, vBar, hBar, pane);

  if (snowMat) {
    const sillSnow = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 1.8, 0.032, 0.085), snowMat);
    sillSnow.position.set(0, -height * 0.5 - frameT * 0.02, -frameD * 0.48);
    const capSnow = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2.4, 0.038, 0.095), snowMat);
    capSnow.position.set(0, height * 0.5 + frameT + 0.048, -frameD * 0.42);
    win.add(sillSnow, capSnow);
  }

  return win;
}

export function buildMokki(scene, textures, { onDoorToggle, onFireplaceStoke, onCandleToggle, onSitToggle } = {}) {
  const cx = -7.5;
  const cz = 11.5;
  const floorY = 1.65;

  const root = new THREE.Group();
  root.name = 'hirsimokki';
  root.position.set(cx, floorY, cz);

  const logExtMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
    bumpScale: 0.025,
    roughness: 0.85,
  });
  const logDampMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
    bumpScale: 0.03,
    color: '#9b958e',
    roughness: 0.92,
  });
  const logAltMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
    bumpScale: 0.025,
    color: '#ece6df',
    roughness: 0.84,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    map: textures.logEnd.map,
    bumpMap: textures.logEnd.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloor.map,
    bumpMap: textures.woodFloor.bumpMap,
    bumpScale: 0.018,
    roughness: 0.72,
  });
  const interiorWoodMat = new THREE.MeshStandardMaterial({
    map: textures.woodInterior.map,
    bumpMap: textures.woodInterior.bumpMap,
    bumpScale: 0.015,
    roughness: 0.74,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#462c1c',
    roughness: 0.82,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#252120',
    roughness: 0.9,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dfe9f4',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.025,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.masonry.map,
    bumpMap: textures.masonry.bumpMap,
    bumpScale: 0.035,
    roughness: 0.9,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.granite.map,
    bumpMap: textures.granite.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#fff0d4',
    emissive: '#ffaa55',
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.32,
    roughness: 0.14,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Cabin footprint in local space
  const halfW = 2.6;
  const zFront = -2.1;
  const zBack = 2.2;
  const zPorch = -3.55;
  const logR = 0.112;
  const courseH = 0.205;
  const wallCourses = 11; // top ~2.25m

  // Foundation plinth stones under corners & midpoints
  const plinthCoords = [
    [-2.5, -2.0], [0, -2.0], [2.5, -2.0],
    [-2.5, 0.1], [2.5, 0.1],
    [-2.5, 2.1], [0, 2.1], [2.5, 2.1],
    [-2.5, -3.45], [2.5, -3.45],
  ];
  for (const [px, pz] of plinthCoords) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), graniteMat);
    plinth.position.set(px, -0.22, pz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    root.add(plinth);
  }

  // Interior plank floor & front veranda deck
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.15, 0.1, zBack - zFront + 0.15), floorMat);
  mainFloor.position.set(0, -0.05, (zFront + zBack) * 0.5);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.15, 0.09, zFront - zPorch), floorMat);
  porchDeck.position.set(0, -0.055, (zFront + zPorch) * 0.5);
  porchDeck.receiveShadow = true;
  porchDeck.castShadow = true;
  root.add(porchDeck);

  // Two wooden porch steps down to the snow
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.34), floorMat);
  step1.position.set(0, -0.14, zPorch - 0.17);
  step1.castShadow = true;
  step1.receiveShadow = true;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.34), floorMat);
  step2.position.set(0, -0.26, zPorch - 0.48);
  step2.castShadow = true;
  step2.receiveShadow = true;
  root.add(step1, step2);

  // Horizontal round-log walls with real openings for door & windows
  // Doorway: x in [-0.46, 0.46], y < 1.98
  // Front-left window: x in [-2.05, -1.05], y in [0.78, 1.68]
  // Front-right window: x in [1.05, 2.05], y in [0.78, 1.68]
  // East window (right wall): z in [-0.45, 0.65], y in [0.78, 1.68]
  for (let c = 0; c < wallCourses; c++) {
    const ly = 0.08 + c * courseH;
    const isDoor = ly < 1.96;
    const isWin = ly > 0.78 && ly < 1.68;
    const courseMat = c === 0 ? logDampMat : c % 3 === 1 ? logAltMat : logExtMat;

    // Back wall (full)
    addLogSegment(root, -halfW, zBack, halfW, zBack, ly, logR, courseMat, logEndMat, 0.32);

    // West wall (full - fireplace backs onto it)
    addLogSegment(root, -halfW, zFront, -halfW, zBack, ly, logR, courseMat, logEndMat, 0.32);

    // East wall (with window opening)
    if (isWin) {
      addLogSegment(root, halfW, zFront, halfW, -0.46, ly, logR, courseMat, logEndMat, 0.32, 0.0);
      addLogSegment(root, halfW, 0.66, halfW, zBack, ly, logR, courseMat, logEndMat, 0.0, 0.32);
    } else {
      addLogSegment(root, halfW, zFront, halfW, zBack, ly, logR, courseMat, logEndMat, 0.32);
    }

    // Front wall (with doorway + two lake-view windows)
    if (!isDoor && !isWin) {
      addLogSegment(root, -halfW, zFront, halfW, zFront, ly, logR, courseMat, logEndMat, 0.32);
    } else {
      const cuts = [];
      if (isWin) cuts.push([-2.06, -1.04]);
      if (isDoor) cuts.push([-0.47, 0.47]);
      if (isWin) cuts.push([1.04, 2.06]);

      let cursor = -halfW;
      for (const [oStart, oEnd] of cuts) {
        const overhangStart = cursor === -halfW ? 0.32 : 0.0;
        addLogSegment(root, cursor, zFront, oStart, zFront, ly, logR, courseMat, logEndMat, overhangStart, 0.0);
        cursor = oEnd;
      }
      addLogSegment(root, cursor, zFront, halfW, zFront, ly, logR, courseMat, logEndMat, 0.0, 0.32);
    }
  }

  // Front and back gable triangles
  const wallTopY = 0.08 + (wallCourses - 1) * courseH + 0.12;
  const ridgeY = 3.72;
  const gableCourses = 7;
  for (let g = 0; g < gableCourses; g++) {
    const t = (g + 0.5) / gableCourses;
    const gy = wallTopY + g * courseH;
    const span = halfW * (1 - t * 0.92);
    if (span > 0.25) {
      addLogSegment(root, -span, zFront, span, zFront, gy, logR * 0.92, logExtMat, logEndMat, 0.12);
      addLogSegment(root, -span, zBack, span, zBack, gy, logR * 0.92, logExtMat, logEndMat, 0.12);
    }
  }
  // Ridge beam extending out over front veranda
  addLogSegment(root, 0, zPorch - 0.15, 0, zBack + 0.2, ridgeY - 0.16, 0.12, logExtMat, logEndMat, 0.2);

  // Window assemblies with deep sills & exterior snow cushions
  const winFL = buildWindowAssembly(1.0, 0.88, trimMat, glassMat, snowMat);
  winFL.position.set(-1.55, 1.23, zFront);
  const winFR = buildWindowAssembly(1.0, 0.88, trimMat, glassMat, snowMat);
  winFR.position.set(1.55, 1.23, zFront);
  const winE = buildWindowAssembly(1.08, 0.88, trimMat, glassMat, snowMat);
  winE.rotation.y = Math.PI / 2;
  winE.position.set(halfW, 1.23, 0.1);
  root.add(winFL, winFR, winE);

  // Porch posts & railings with snow caps
  const postXs = [-halfW + 0.15, -0.88, 0.88, halfW - 0.15];
  for (const px of postXs) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.24, 0.14), trimMat);
    post.position.set(px, 1.09, zPorch + 0.12);
    post.castShadow = true;
    post.receiveShadow = true;
    root.add(post);
  }
  const railConfigs = [
    [(-halfW + 0.15 - 0.88) * 0.5, zPorch + 0.12, 1.58, 0.08],
    [(halfW - 0.15 + 0.88) * 0.5, zPorch + 0.12, 1.58, 0.08],
  ];
  for (const [rx, rz, rw, rd] of railConfigs) {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.07, rd), trimMat);
    topRail.position.set(rx, 0.84, rz);
    const railSnow = new THREE.Mesh(new THREE.BoxGeometry(rw * 0.94, 0.032, rd * 0.88), snowMat);
    railSnow.position.set(rx, 0.89, rz);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.05, rd * 0.8), trimMat);
    midRail.position.set(rx, 0.42, rz);
    root.add(topRail, railSnow, midRail);
  }
  for (const sx of [-halfW + 0.15, halfW - 0.15]) {
    const sTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.38), trimMat);
    sTop.position.set(sx, 0.84, (zFront + zPorch) * 0.5);
    const sSnow = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.03, 1.3), snowMat);
    sSnow.position.set(sx, 0.89, (zFront + zPorch) * 0.5);
    const sMid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.38), trimMat);
    sMid.position.set(sx, 0.42, (zFront + zPorch) * 0.5);
    root.add(sTop, sSnow, sMid);
  }

  // Pitched roof slopes, fascia boards, ridge cap & sculpted pillowy snow blanket
  const roofRise = ridgeY - wallTopY + 0.14;
  const roofRun = halfW + 0.52;
  const slopeLen = Math.hypot(roofRun, roofRise);
  const slopeAngle = Math.atan2(roofRise, roofRun);
  const roofDepth = zBack - zPorch + 0.92;
  const roofCenterZ = (zBack + zPorch) * 0.5 - 0.05;

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, roofDepth), roofMat);
    panel.position.set(side * roofRun * 0.5, wallTopY + roofRise * 0.5 - 0.04, roofCenterZ);
    panel.rotation.z = -side * slopeAngle;
    panel.castShadow = true;
    panel.receiveShadow = true;
    root.add(panel);

    // Timber eave fascia board
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, roofDepth + 0.04), trimMat);
    fascia.position.set(side * (roofRun - 0.02), wallTopY - 0.06, roofCenterZ);
    root.add(fascia);

    const snowRoof = buildSculptedRoofSnow(slopeLen * 1.02, roofDepth * 1.01, 0.19, 17 + side * 9, snowMat);
    snowRoof.position.set(side * roofRun * 0.5, wallTopY + roofRise * 0.5 + 0.11, roofCenterZ);
    snowRoof.rotation.z = -side * slopeAngle;
    root.add(snowRoof);
  }

  // Dark metal chimney flashing collar at roof intersection
  const flashing = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.18, 0.92),
    new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.65, roughness: 0.45 })
  );
  flashing.position.set(-1.92, 2.74, 0.55);
  root.add(flashing);

  // Subtle icicles along eaves
  const icicleMat = new THREE.MeshStandardMaterial({
    color: '#d9ecff',
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  for (let i = 0; i < 16; i++) {
    const iz = zPorch - 0.25 + (i / 15) * (roofDepth - 0.4);
    for (const side of [-1, 1]) {
      const hIc = 0.14 + ((i * 37 + (side > 0 ? 5 : 0)) % 9) * 0.024;
      const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.018, hIc, 5), icicleMat);
      icicle.rotation.x = Math.PI;
      icicle.position.set(side * (roofRun - 0.06), wallTopY - 0.18 - hIc * 0.4, iz);
      root.add(icicle);
    }
  }

  // Stone chimney rising from top of fireplace hood up through the roof
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.28, 0.76), stoneMat);
  chimney.position.set(-1.92, 3.38, 0.55);
  chimney.castShadow = true;
  chimney.receiveShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), stoneMat);
  chimneyCap.position.set(-1.92, 4.54, 0.55);
  root.add(chimney, chimneyCap);

  // Porch storm lantern
  const porchLantern = createStormLantern('#ffaa50', 3.4, 12.0);
  porchLantern.group.position.set(0.95, 1.92, zFront - 0.16);
  root.add(porchLantern.group);

  // ---------------- WALKABLE INTERIOR (STUBE) ----------------
  // Interior ceiling beams
  for (let bz = -1.2; bz <= 1.5; bz += 1.35) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.2, 0.14, 0.16), trimMat);
    beam.position.set(0, 2.25, bz);
    root.add(beam);
  }

  // Masonry Fireplace (Takka) on west wall (-X)
  const fireplace = new THREE.Group();
  fireplace.position.set(-1.98, 0, 0.55);

  const hearthSlab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.45), graniteMat);
  hearthSlab.position.set(0.12, 0.07, 0);
  hearthSlab.receiveShadow = true;
  fireplace.add(hearthSlab);

  // Firebox surround pillars + mantle + hood
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.92, 0.28), stoneMat);
  pillarL.position.set(-0.02, 0.56, 0.5);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.92, 0.28), stoneMat);
  pillarR.position.set(-0.02, 0.56, -0.5);
  const fireBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.92, 1.25), stoneMat);
  fireBack.position.set(-0.34, 0.56, 0);
  const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 1.38), trimMat);
  mantle.position.set(0.02, 1.07, 0);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.64, 1.22, 4), stoneMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-0.04, 1.72, 0);
  fireplace.add(pillarL, pillarR, fireBack, mantle, hood);

  // Burning logs + ember bed + animated flame shader + warm flickering light
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#22100a',
    emissive: '#ff4810',
    emissiveIntensity: 1.8,
    roughness: 0.9,
  });
  const emberBed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.64), emberMat);
  emberBed.position.set(0.04, 0.17, 0);
  fireplace.add(emberBed);

  for (let l = 0; l < 3; l++) {
    const fLog = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.58, 7), logExtMat);
    fLog.rotation.x = Math.PI / 2 + (l - 1) * 0.24;
    fLog.rotation.z = (l - 1) * 0.16;
    fLog.position.set(0.05 + l * 0.03, 0.24 + l * 0.04, (l - 1) * 0.08);
    fireplace.add(fLog);
  }

  const fireMat = createFireShaderMaterial();
  const flame1 = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.62), fireMat);
  flame1.rotation.y = Math.PI / 2;
  flame1.position.set(0.08, 0.45, 0);
  const flame2 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.56), fireMat);
  flame2.rotation.y = Math.PI / 4;
  flame2.position.set(0.06, 0.44, 0);
  fireplace.add(flame1, flame2);

  const fireLight = new THREE.PointLight('#ff8a38', 5.8, 10.5, 1.6);
  fireLight.position.set(0.42, 0.55, 0);
  fireplace.add(fireLight);

  root.add(fireplace);

  // Finnish woven rag rug (Räsymatto)
  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.ragRug,
    roughness: 0.95,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.015, 1.15), rugMat);
  rug.position.set(-0.25, 0.008, 0.45);
  rug.receiveShadow = true;
  root.add(rug);

  // Heavy pine table & benches on east side (+X)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.065, 0.84), interiorWoodMat);
  tableTop.position.set(1.32, 0.74, 0.15);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  root.add(tableTop);

  for (const lx of [0.76, 1.88]) {
    for (const lz of [-0.18, 0.48]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.72, 0.075), interiorWoodMat);
      leg.position.set(lx, 0.36, lz);
      root.add(leg);
    }
  }
  let sitBenchSeat = null;
  for (const bz of [-0.46, 0.76]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.055, 0.32), interiorWoodMat);
    benchSeat.position.set(1.32, 0.43, bz);
    benchSeat.receiveShadow = true;
    const bLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.41, 0.24), interiorWoodMat);
    bLeg1.position.set(0.84, 0.205, bz);
    const bLeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.41, 0.24), interiorWoodMat);
    bLeg2.position.set(1.8, 0.205, bz);
    root.add(benchSeat, bLeg1, bLeg2);
    if (bz > 0) sitBenchSeat = benchSeat;
  }

  // Carved table candlestick & toggleable warm beeswax candle + wooden Kuksa mug
  const candleHolder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.062, 0.022, 10),
    new THREE.MeshStandardMaterial({ color: '#4f3522', roughness: 0.75 })
  );
  candleHolder.position.set(1.22, 0.782, 0.12);
  const candleWax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.028, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.6 })
  );
  candleWax.position.set(1.22, 0.85, 0.12);
  const candleFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.017, 6, 6),
    new THREE.MeshBasicMaterial({ color: '#ffd98a' })
  );
  candleFlame.scale.set(0.7, 1.65, 0.7);
  candleFlame.position.set(1.22, 0.93, 0.12);
  const candleLight = new THREE.PointLight('#ffb85c', 1.65, 6.2, 1.8);
  candleLight.position.set(1.22, 0.98, 0.12);
  root.add(candleHolder, candleWax, candleFlame, candleLight);

  const kuksa = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.038, 0.065, 10),
    new THREE.MeshStandardMaterial({ color: '#7a4b26', roughness: 0.65 })
  );
  kuksa.position.set(1.48, 0.805, 0.22);
  root.add(kuksa);

  // Forged iron fireplace grate + resting fire poker beside hearth
  const ironToolMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.78, roughness: 0.38 });
  const grateBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.66), ironToolMat);
  grateBar.position.set(-1.72, 0.19, 0.55);
  const pokerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.78, 6), ironToolMat);
  pokerRod.rotation.z = 0.24;
  pokerRod.position.set(-1.62, 0.45, 1.20);
  root.add(grateBar, pokerRod);

  // Cozy folded wool throw blanket on bench & south wall shelf with mugs
  const blanketMat = new THREE.MeshStandardMaterial({ color: '#6b2722', roughness: 0.96 });
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.34), blanketMat);
  blanket.position.set(1.62, 0.48, 0.76);
  const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.045, 0.24), interiorWoodMat);
  wallShelf.position.set(0.55, 1.52, zBack - 0.18);
  const cup1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.036, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: '#d8d2c7', roughness: 0.35 })
  );
  cup1.position.set(0.32, 1.59, zBack - 0.18);
  const cup2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.036, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: '#2b4a62', roughness: 0.35 })
  );
  cup2.position.set(0.52, 1.59, zBack - 0.17);
  root.add(blanket, wallShelf, cup1, cup2);

  // Indoor firewood basket beside fireplace
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const fwood = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.42, 7), [
      new THREE.MeshStandardMaterial({ map: textures.birchBark, roughness: 0.85 }),
      logEndMat,
      logEndMat,
    ]);
    fwood.rotation.z = Math.PI / 2;
    fwood.position.set(-1.95, 0.08 + row * 0.11, -0.78 + col * 0.12);
    root.add(fwood);
  }

  // ---------------- HINGED FRONT DOOR & FRAME ----------------
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.0, 0.24), trimMat);
  jambL.position.set(-0.47, 1.0, zFront);
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.0, 0.24), trimMat);
  jambR.position.set(0.47, 1.0, zFront);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.25), trimMat);
  lintel.position.set(0, 1.98, zFront);
  root.add(jambL, jambR, lintel);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.44, 0, zFront);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.94, 0.075), trimMat);
  doorPanel.position.set(0.44, 0.97, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Small door window pane
  const doorWin = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.48), glassMat);
  doorWin.position.set(0.44, 1.38, -0.042);
  doorPivot.add(doorWin);
  const doorWinBack = doorWin.clone();
  doorWinBack.position.z = 0.042;
  doorPivot.add(doorWinBack);

  const handleMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.78, roughness: 0.4 });
  const doorHandleOut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.05), handleMat);
  doorHandleOut.position.set(0.78, 0.96, -0.055);
  const doorHandleIn = doorHandleOut.clone();
  doorHandleIn.position.z = 0.055;
  doorPivot.add(doorHandleOut, doorHandleIn);

  root.add(doorPivot);
  scene.add(root);

  // ---------------- COLLIDERS, FLOOR ZONES & INTERACTABLES ----------------
  const doorCollider = {
    type: 'aabb',
    minX: cx - 0.48,
    maxX: cx + 0.48,
    minZ: cz + zFront - 0.18,
    maxZ: cz + zFront + 0.18,
    active: true,
  };

  const colliders = [
    // Cabin outer walls (relative to cx, cz)
    { type: 'aabb', minX: cx - halfW - 0.18, maxX: cx - halfW + 0.18, minZ: cz + zFront - 0.16, maxZ: cz + zBack + 0.16, active: true },
    { type: 'aabb', minX: cx + halfW - 0.18, maxX: cx + halfW + 0.18, minZ: cz + zFront - 0.16, maxZ: cz + zBack + 0.16, active: true },
    { type: 'aabb', minX: cx - halfW - 0.16, maxX: cx + halfW + 0.16, minZ: cz + zBack - 0.18, maxZ: cz + zBack + 0.18, active: true },
    // Front wall left & right of doorway
    { type: 'aabb', minX: cx - halfW - 0.16, maxX: cx - 0.46, minZ: cz + zFront - 0.16, maxZ: cz + zFront + 0.16, active: true },
    { type: 'aabb', minX: cx + 0.46, maxX: cx + halfW + 0.16, minZ: cz + zFront - 0.16, maxZ: cz + zFront + 0.16, active: true },
    // Porch railings
    { type: 'aabb', minX: cx - halfW - 0.1, maxX: cx - 0.85, minZ: cz + zPorch - 0.06, maxZ: cz + zPorch + 0.24, active: true },
    { type: 'aabb', minX: cx + 0.85, maxX: cx + halfW + 0.1, minZ: cz + zPorch - 0.06, maxZ: cz + zPorch + 0.24, active: true },
    { type: 'aabb', minX: cx - halfW - 0.08, maxX: cx - halfW + 0.22, minZ: cz + zPorch, maxZ: cz + zFront, active: true },
    { type: 'aabb', minX: cx + halfW - 0.22, maxX: cx + halfW + 0.08, minZ: cz + zPorch, maxZ: cz + zFront, active: true },
    // Interior fireplace & table
    { type: 'aabb', minX: cx - 2.48, maxX: cx - 1.38, minZ: cz - 0.22, maxZ: cz + 1.32, active: true },
    { type: 'aabb', minX: cx + 0.56, maxX: cx + 2.08, minZ: cz - 0.62, maxZ: cz + 0.92, active: true },
    doorCollider,
  ];

  const floorZones = [
    {
      name: 'mokki',
      minX: cx - halfW - 0.1,
      maxX: cx + halfW + 0.1,
      minZ: cz + zPorch,
      maxZ: cz + zBack + 0.1,
      y: floorY,
    },
    {
      name: 'mokki',
      minX: cx - 0.9,
      maxX: cx + 0.9,
      minZ: cz + zPorch - 0.65,
      maxZ: cz + zPorch,
      y: (x, z) => {
        const t = Math.max(0, Math.min(1, (cz + zPorch - z) / 0.65));
        return floorY - t * 0.30;
      },
    },
  ];

  let doorOpen = false;
  let doorAngle = 0;
  let fireBoost = 0.0;
  let candleLit = true;

  function setDoorOpen(open, silent = false) {
    doorOpen = Boolean(open);
    if (!silent && onDoorToggle) onDoorToggle(doorOpen, new THREE.Vector3(cx, floorY + 1.0, cz + zFront));
  }

  function stokeFireplace(hasLog = false) {
    fireBoost = Math.min(0.85, fireBoost + (hasLog ? 0.55 : 0.25));
    if (onFireplaceStoke) onFireplaceStoke(new THREE.Vector3(cx - 1.9, floorY + 0.5, cz + 0.55));
  }

  const doorTriggerWorld = new THREE.Vector3(cx, floorY + 1.0, cz + zFront);
  const fireTriggerWorld = new THREE.Vector3(cx - 1.9, floorY + 0.45, cz + 0.55);
  const candleWorld = new THREE.Vector3(cx + 1.22, floorY + 0.88, cz + 0.12);
  const benchSitWorld = new THREE.Vector3(cx + 1.15, floorY + 0.46, cz + 0.76);

  const interactables = [
    {
      id: 'mokki-door',
      mesh: doorPanel,
      position: doorTriggerWorld,
      maxDist: 2.6,
      getLabel: () => (doorOpen ? 'Hüttentür schließen' : 'Hüttentür öffnen'),
      trigger: () => setDoorOpen(!doorOpen),
    },
    {
      id: 'mokki-fireplace',
      mesh: emberBed,
      extraMeshes: [hearthSlab, fireBack],
      position: fireTriggerWorld,
      maxDist: 2.6,
      getLabel: (carriedLogs) => (carriedLogs > 0 ? 'Holzscheit in Kamin legen' : 'Kamin schüren'),
      trigger: (hand) => {
        const usedLog = hand && hand.consumeLog ? hand.consumeLog() : false;
        stokeFireplace(usedLog);
      },
    },
    {
      id: 'mokki-candle',
      mesh: candleWax,
      extraMeshes: [candleHolder, candleFlame],
      position: candleWorld,
      maxDist: 2.5,
      getLabel: () => (candleLit ? 'Tischkerze löschen' : 'Tischkerze anzünden'),
      trigger: () => {
        candleLit = !candleLit;
        candleFlame.visible = candleLit;
        if (onCandleToggle) onCandleToggle(candleLit);
      },
    },
    {
      id: 'mokki-sit',
      mesh: sitBenchSeat,
      position: benchSitWorld,
      maxDist: 2.6,
      getLabel: () => 'In der Mökki sitzen',
      trigger: () => {
        if (onSitToggle) {
          onSitToggle({
            pos: [cx + 1.05, floorY + 1.15, cz + 0.76],
            lookAt: [cx - 1.8, floorY + 0.82, cz + 0.42],
          });
        }
      },
    },
  ];

  function insideTest(pos) {
    return (
      pos.x > cx - halfW + 0.1 &&
      pos.x < cx + halfW - 0.1 &&
      pos.z > cz + zFront + 0.05 &&
      pos.z < cz + zBack - 0.1 &&
      pos.y >= floorY - 0.2 &&
      pos.y <= floorY + 2.6
    );
  }

  function update(time, dt) {
    const targetAngle = doorOpen ? -1.48 : 0;
    doorAngle += (targetAngle - doorAngle) * Math.min(1, dt * 6.5);
    doorPivot.rotation.y = doorAngle;
    doorCollider.active = Math.abs(doorAngle) < 0.72;

    fireBoost = Math.max(0, fireBoost - dt * 0.045);
    fireMat.uniforms.uTime.value = time;
    fireMat.uniforms.uIntensity.value = 1.0 + fireBoost * 0.65;
    const flicker = 0.88 + 0.12 * Math.sin(time * 9.5) + 0.08 * Math.sin(time * 16.3);
    fireLight.intensity = (5.6 + fireBoost * 3.8) * flicker;
    emberMat.emissiveIntensity = (1.65 + fireBoost * 0.9) + 0.35 * flicker;
    candleLight.intensity = candleLit ? 1.55 + 0.25 * Math.sin(time * 11.7 + 1.4) : 0;
    if (candleLit) candleFlame.scale.set(0.7, 1.65 + 0.18 * Math.sin(time * 13.0), 0.7);
  }

  return {
    root,
    colliders,
    floorZones,
    interactables,
    chimneyTop: new THREE.Vector3(cx - 1.92, floorY + 4.65, cz + 0.55),
    fireplaceWorld: new THREE.Vector3(cx - 1.9, floorY + 0.5, cz + 0.55),
    insideTest,
    setDoorOpen,
    update,
  };
}
