import * as THREE from 'three';
import { clamp, lerp } from './noise.js';
import { addLogSegment, buildSculptedRoofSnow, buildWindowAssembly, createFireShaderMaterial, createStormLantern } from './mokki.js';

export function buildSauna(scene, textures, { onDoorToggle, onLoyly, onStoke, onVihta, onSitToggle } = {}) {
  const cx = 6.2;
  const cz = 4.2;
  const floorY = 0.95;

  const root = new THREE.Group();
  root.name = 'rantasauna';
  root.position.set(cx, floorY, cz);

  const logMat = new THREE.MeshStandardMaterial({
    map: textures.logSauna.map,
    bumpMap: textures.logSauna.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    map: textures.logEnd.map,
    bumpMap: textures.logEnd.bumpMap,
    bumpScale: 0.02,
    roughness: 0.84,
  });
  const benchMat = new THREE.MeshStandardMaterial({
    map: textures.saunaBench.map,
    bumpMap: textures.saunaBench.bumpMap,
    bumpScale: 0.015,
    roughness: 0.72,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloor.map,
    bumpMap: textures.woodFloor.bumpMap,
    bumpScale: 0.018,
    roughness: 0.76,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#382518', roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#221f1e', roughness: 0.92 });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.025,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.granite.map,
    bumpMap: textures.granite.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#202226',
    roughness: 0.55,
    metalness: 0.68,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#ffe8c8',
    emissive: '#ff9642',
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.34,
    roughness: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const halfW = 1.85;
  const zFront = -1.55;
  const zBack = 1.65;
  const zPorch = -2.65;
  const logR = 0.098;
  const courseH = 0.185;
  const wallCourses = 11; // ~2.04m walls

  // Corner stone footings
  for (const [px, pz] of [
    [-1.75, -1.5], [1.75, -1.5], [-1.75, 1.55], [1.75, 1.55], [-1.75, -2.55], [1.75, -2.55],
  ]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.36), graniteMat);
    plinth.position.set(px, -0.22, pz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    root.add(plinth);
  }

  // Plank floor + porch deck + step toward path/dock
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.12, 0.09, zBack - zFront + 0.12), floorMat);
  mainFloor.position.set(0, -0.045, (zFront + zBack) * 0.5);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.12, 0.09, zFront - zPorch), floorMat);
  porchDeck.position.set(0, -0.05, (zFront + zPorch) * 0.5);
  porchDeck.receiveShadow = true;
  porchDeck.castShadow = true;
  root.add(porchDeck);

  // Steps centered on left-front porch (-0.85) connecting smoothly to path -> dock
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.13, 0.32), floorMat);
  step1.position.set(-0.65, -0.14, zPorch - 0.16);
  step1.receiveShadow = true;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.13, 0.32), floorMat);
  step2.position.set(-0.65, -0.24, zPorch - 0.46);
  step2.receiveShadow = true;
  root.add(step1, step2);

  // Stacked round logs
  // Doorway on front wall: x in [-1.05, -0.21], y < 1.82
  // Lake-view window on front wall: x in [0.35, 1.35], y in [0.80, 1.50]
  for (let c = 0; c < wallCourses; c++) {
    const ly = 0.07 + c * courseH;
    const isDoor = ly < 1.82;
    const isWin = ly > 0.80 && ly < 1.50;

    addLogSegment(root, -halfW, zBack, halfW, zBack, ly, logR, logMat, logEndMat, 0.26);
    addLogSegment(root, -halfW, zFront, -halfW, zBack, ly, logR, logMat, logEndMat, 0.26);
    addLogSegment(root, halfW, zFront, halfW, zBack, ly, logR, logMat, logEndMat, 0.26);

    if (!isDoor && !isWin) {
      addLogSegment(root, -halfW, zFront, halfW, zFront, ly, logR, logMat, logEndMat, 0.26);
    } else {
      const cuts = [];
      if (isDoor) cuts.push([-1.06, -0.20]);
      if (isWin) cuts.push([0.34, 1.36]);
      let cursor = -halfW;
      for (const [os, oe] of cuts) {
        addLogSegment(root, cursor, zFront, os, zFront, ly, logR, logMat, logEndMat, cursor === -halfW ? 0.26 : 0.0, 0.0);
        cursor = oe;
      }
      addLogSegment(root, cursor, zFront, halfW, zFront, ly, logR, logMat, logEndMat, 0.0, 0.26);
    }
  }

  // Gables
  const wallTopY = 0.07 + (wallCourses - 1) * courseH + 0.11;
  const ridgeY = 3.05;
  for (let g = 0; g < 5; g++) {
    const t = (g + 0.5) / 5;
    const gy = wallTopY + g * courseH;
    const span = halfW * (1 - t * 0.9);
    if (span > 0.2) {
      addLogSegment(root, -span, zFront, span, zFront, gy, logR * 0.9, logMat, logEndMat, 0.1);
      addLogSegment(root, -span, zBack, span, zBack, gy, logR * 0.9, logMat, logEndMat, 0.1);
    }
  }

  // Front lake-facing window with drip-cap & sill snow
  const win = buildWindowAssembly(1.0, 0.70, trimMat, glassMat, snowMat);
  win.position.set(0.85, 1.15, zFront);
  root.add(win);

  // Porch posts & small porch bench
  for (const px of [-halfW + 0.14, halfW - 0.14]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.02, 0.12), trimMat);
    post.position.set(px, 0.98, zPorch + 0.12);
    post.castShadow = true;
    root.add(post);
  }
  const porchBench = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.34), benchMat);
  porchBench.position.set(0.92, 0.42, zFront - 0.32);
  porchBench.castShadow = true;
  root.add(porchBench);
  for (const bx of [0.52, 1.32]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.28), trimMat);
    bl.position.set(bx, 0.2, zFront - 0.32);
    root.add(bl);
  }

  // Hanging birch whisk (Vihta) on porch wall
  const vihta = new THREE.Group();
  vihta.position.set(0.12, 1.45, zFront - 0.12);
  const twigLeafMat = new THREE.MeshStandardMaterial({ color: '#4c5733', roughness: 0.9 });
  const vihtaBundle = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.44, 7), twigLeafMat);
  vihtaBundle.rotation.z = 0.12;
  vihta.add(vihtaBundle);
  root.add(vihta);

  // Porch storm lantern
  const porchLantern = createStormLantern('#ffa84c', 2.8, 10.0);
  porchLantern.group.position.set(-1.32, 1.72, zFront - 0.15);
  root.add(porchLantern.group);

  // Pitched roof & snow blanket
  const roofRise = ridgeY - wallTopY + 0.12;
  const roofRun = halfW + 0.42;
  const slopeLen = Math.hypot(roofRun, roofRise);
  const slopeAngle = Math.atan2(roofRise, roofRun);
  const roofDepth = zBack - zPorch + 0.72;
  const roofCenterZ = (zBack + zPorch) * 0.5;

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.12, roofDepth), roofMat);
    panel.position.set(side * roofRun * 0.5, wallTopY + roofRise * 0.5 - 0.03, roofCenterZ);
    panel.rotation.z = -side * slopeAngle;
    panel.castShadow = true;
    panel.receiveShadow = true;
    root.add(panel);

    const snowRoof = buildSculptedRoofSnow(slopeLen * 1.01, roofDepth * 1.01, 0.17, 43 + side * 7, snowMat);
    snowRoof.position.set(side * roofRun * 0.5, wallTopY + roofRise * 0.5 + 0.10, roofCenterZ);
    snowRoof.rotation.z = -side * slopeAngle;
    root.add(snowRoof);
  }

  // Wooden slatted floor duckboards (Ritilä), headrest, & wall thermometer inside sauna
  for (let d = 0; d < 5; d++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.028, 0.095), benchMat);
    slat.position.set(-0.62, 0.014, -0.58 + d * 0.14);
    slat.receiveShadow = true;
    root.add(slat);
  }
  const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.24), benchMat);
  headRest.position.set(-1.12, 0.99, 1.38);
  headRest.rotation.x = 0.18;
  root.add(headRest);

  // Sauna wall thermometer mounted on the front wall beside the window (+Z facing room)
  const thermBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 16), benchMat);
  thermBase.rotation.x = Math.PI / 2;
  thermBase.position.set(0.06, 1.44, zFront + 0.11);
  const thermFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.070, 16),
    new THREE.MeshStandardMaterial({ color: '#ece3d0', roughness: 0.4 })
  );
  thermFace.position.set(0.06, 1.44, zFront + 0.123);

  const needlePivot = new THREE.Group();
  needlePivot.position.set(0.06, 1.44, zFront + 0.127);
  const needleBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.009, 0.054, 0.004),
    new THREE.MeshStandardMaterial({ color: '#b8251a', roughness: 0.35 })
  );
  needleBar.position.y = 0.022;
  needlePivot.add(needleBar);
  root.add(thermBase, thermFace, needlePivot);

  // ---------------- WALKABLE SAUNA INTERIOR ----------------
  // Two-tier aspen benches (Lauteet) along south back wall
  const upperBenchSlats = [];
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.045, 0.13), benchMat);
    slat.position.set(0, 0.94, 0.92 + i * 0.16);
    slat.receiveShadow = true;
    root.add(slat);
    upperBenchSlats.push(slat);
  }
  for (let i = 0; i < 3; i++) {
    const slatLow = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.045, 0.13), benchMat);
    slatLow.position.set(-0.32, 0.50, 0.44 + i * 0.15);
    slatLow.receiveShadow = true;
    root.add(slatLow);
  }
  // Tied leafy Birch Whisk (Vihta / Vasta) built from fanning twig stems + layered olive birch leaf sprigs
  const indoorVihta = new THREE.Group();
  indoorVihta.position.set(0.56, 0.565, 0.54);
  indoorVihta.rotation.set(0.08, -0.55, 0.12);
  const vihtaHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 7), benchMat);
  vihtaHandle.rotation.x = Math.PI / 2;
  vihtaHandle.position.z = 0.12;
  const vihtaBind = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 5, 10), logMat);
  vihtaBind.position.z = 0.04;
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#3b5128', roughness: 0.88 });
  const leafMidMat = new THREE.MeshStandardMaterial({ color: '#4f6838', roughness: 0.86 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: '#647e42', roughness: 0.85 });
  const vihtaBunch = new THREE.Group();
  const vihtaLeafGeo = new THREE.SphereGeometry(0.038, 6, 5);
  vihtaLeafGeo.scale(0.85, 0.35, 1.35);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const az = (i * 2.399) % (Math.PI * 2);
    const spread = 0.025 + Math.sqrt(t) * 0.085;
    const zPos = -0.02 - t * 0.28;
    const sprig = new THREE.Mesh(
      vihtaLeafGeo,
      i % 3 === 0 ? leafDarkMat : i % 3 === 1 ? leafMidMat : leafLightMat
    );
    sprig.position.set(Math.cos(az) * spread, Math.sin(az) * spread * 0.55, zPos);
    sprig.rotation.set((Math.sin(az) - 0.2) * 0.35, Math.cos(az) * 0.4, az * 0.25);
    sprig.castShadow = true;
    vihtaBunch.add(sprig);
  }
  for (let w = 0; w < 5; w++) {
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.26, 4), benchMat);
    twig.rotation.set(-Math.PI / 2 + (w - 2) * 0.06, 0, (w - 2) * 0.14);
    twig.position.set((w - 2) * 0.018, (w % 2 - 0.5) * 0.015, -0.10);
    vihtaBunch.add(twig);
  }
  indoorVihta.add(vihtaHandle, vihtaBind, vihtaBunch);
  root.add(indoorVihta);
  // Backrest slats & bench supports
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.12, 0.04), benchMat);
  backrest.position.set(0, 1.38, 1.51);
  root.add(backrest);
  for (const sx of [-1.45, 0, 1.45]) {
    const sup = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), trimMat);
    sup.position.set(sx, 0.46, 0.95);
    root.add(sup);
  }

  // Foot stool in front of benches
  const stepStool = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.34), benchMat);
  stepStool.position.set(-0.78, 0.12, 0.08);
  stepStool.receiveShadow = true;
  root.add(stepStool);

  // Warm ambient sconce behind upper bench
  const saunaLight = new THREE.PointLight('#ff9a46', 2.8, 7.5, 1.7);
  saunaLight.position.set(-0.95, 1.62, 1.25);
  root.add(saunaLight);

  // Wood-fired Sauna Stove (Kiuas) at front-right (+1.12, -0.78)
  const kiuasGroup = new THREE.Group();
  kiuasGroup.position.set(1.12, 0, -0.78);

  const stovePad = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.78), graniteMat);
  stovePad.position.y = 0.025;
  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.56), ironMat);
  stoveBody.position.y = 0.41;
  stoveBody.castShadow = true;

  // Stovepipe rising straight up through roof
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 3.25, 10), ironMat);
  pipe.position.set(0, 2.38, 0.1);
  pipe.castShadow = true;
  const pipeCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 10), ironMat);
  pipeCap.position.set(0, 4.08, 0.1);

  // Glowing firebox glass window facing into room (-X)
  const fireboxFireMat = createFireShaderMaterial();
  const fireboxFlame = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.22), fireboxFireMat);
  fireboxFlame.rotation.y = -Math.PI / 2;
  fireboxFlame.position.set(-0.285, 0.28, 0);

  const stoveLight = new THREE.PointLight('#ff762b', 2.4, 6.0, 1.8);
  stoveLight.position.set(-0.44, 0.32, 0);

  // Sauna stones (Kiuaskivet): glowing inner stones beneath darker olivine top stones
  const stoneBasketMat = new THREE.MeshStandardMaterial({
    color: '#2a2c30',
    emissive: '#ff4210',
    emissiveIntensity: 0.35,
    roughness: 0.92,
  });
  const stoneCoolMat = new THREE.MeshStandardMaterial({
    color: '#2b2e33',
    emissive: '#a82206',
    emissiveIntensity: 0.08,
    roughness: 0.94,
  });
  const kiuasStones = new THREE.Group();
  kiuasStones.position.set(0, 0.80, 0);
  const stoneOffsets = [
    [0, 0.04, 0, 0.11, true], [-0.14, 0.02, -0.11, 0.09, false], [0.14, 0.02, -0.1, 0.09, false],
    [-0.13, 0.03, 0.12, 0.095, false], [0.13, 0.02, 0.12, 0.088, true], [0, 0.09, -0.09, 0.08, false],
    [0.08, 0.08, 0.07, 0.085, false], [-0.08, 0.08, 0.06, 0.08, false],
  ];
  for (const [sx, sy, sz, sr, hot] of stoneOffsets) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 1), hot ? stoneBasketMat : stoneCoolMat);
    st.position.set(sx, sy, sz);
    st.scale.set(1.1, 0.78, 1.0);
    kiuasStones.add(st);
  }

  kiuasGroup.add(stovePad, stoveBody, pipe, pipeCap, fireboxFlame, stoveLight, kiuasStones);
  root.add(kiuasGroup);

  // Wooden Bucket (Kiulu) & Ladle (Kauha) on low stool beside stove
  const bucketStool = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), benchMat);
  bucketStool.position.set(0.42, 0.16, -0.22);
  root.add(bucketStool);

  const bucket = new THREE.Group();
  bucket.position.set(0.42, 0.32, -0.22);
  const bucketWall = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 12, 1, true), benchMat);
  bucketWall.position.y = 0.12;
  const bucketBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), benchMat);
  bucketBottom.position.y = 0.01;
  const waterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.135, 12),
    new THREE.MeshStandardMaterial({ color: '#1b3848', roughness: 0.08, metalness: 0.25 })
  );
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.19;
  const copperMat = new THREE.MeshStandardMaterial({ color: '#b47244', metalness: 0.72, roughness: 0.34 });
  const hoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.007, 6, 18), copperMat);
  hoop1.rotation.x = Math.PI / 2;
  hoop1.position.y = 0.07;
  const hoop2 = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.007, 6, 18), copperMat);
  hoop2.rotation.x = Math.PI / 2;
  hoop2.position.y = 0.19;
  bucket.add(bucketWall, bucketBottom, waterDisc, hoop1, hoop2);
  root.add(bucket);

  // Ladle (Kauha) pivot for animated Löyly pour!
  const ladlePivot = new THREE.Group();
  ladlePivot.position.set(0.42, 0.50, -0.22);
  const ladleHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 6), benchMat);
  ladleHandle.rotation.z = -0.55;
  ladleHandle.position.set(0.08, 0.12, 0);
  const ladleCup = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: '#b97e48', roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide })
  );
  ladleCup.position.set(-0.04, -0.02, 0);
  ladlePivot.add(ladleHandle, ladleCup);
  root.add(ladlePivot);

  // Small indoor firewood stack near stove
  for (let i = 0; i < 4; i++) {
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.36, 7), [
      new THREE.MeshStandardMaterial({ map: textures.birchBark, roughness: 0.85 }),
      logEndMat,
      logEndMat,
    ]);
    fw.rotation.z = Math.PI / 2;
    fw.position.set(1.26, 0.06 + Math.floor(i / 2) * 0.095, -0.04 + (i % 2) * 0.11);
    root.add(fw);
  }

  // ---------------- HINGED SAUNA DOOR & FRAME ----------------
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.86, 0.22), trimMat);
  jambL.position.set(-1.06, 0.93, zFront);
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.86, 0.22), trimMat);
  jambR.position.set(-0.20, 0.93, zFront);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.075, 0.23), trimMat);
  lintel.position.set(-0.63, 1.84, zFront);
  root.add(jambL, jambR, lintel);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.04, 0, zFront);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.80, 1.80, 0.07), trimMat);
  doorPanel.position.set(0.40, 0.90, 0);
  doorPanel.castShadow = true;
  root.add(doorPivot);
  doorPivot.add(doorPanel);

  const doorWin = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.56), glassMat);
  doorWin.position.set(0.40, 1.24, -0.04);
  const doorWinBack = doorWin.clone();
  doorWinBack.position.z = 0.04;
  doorPivot.add(doorWin, doorWinBack);

  const woodKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 8), benchMat);
  woodKnob.rotation.x = Math.PI / 2;
  woodKnob.position.set(0.71, 0.92, 0);
  doorPivot.add(woodKnob);

  scene.add(root);

  // ---------------- COLLIDERS, FLOOR ZONES & INTERACTABLES ----------------
  const doorCollider = {
    type: 'aabb',
    minX: cx - 1.08,
    maxX: cx - 0.18,
    minZ: cz + zFront - 0.18,
    maxZ: cz + zFront + 0.18,
    active: true,
  };

  const colliders = [
    { type: 'aabb', minX: cx - halfW - 0.16, maxX: cx - halfW + 0.16, minZ: cz + zFront - 0.14, maxZ: cz + zBack + 0.14, active: true },
    { type: 'aabb', minX: cx + halfW - 0.16, maxX: cx + halfW + 0.16, minZ: cz + zFront - 0.14, maxZ: cz + zBack + 0.14, active: true },
    { type: 'aabb', minX: cx - halfW - 0.14, maxX: cx + halfW + 0.14, minZ: cz + zBack - 0.16, maxZ: cz + zBack + 0.16, active: true },
    // Front wall left & right of door
    { type: 'aabb', minX: cx - halfW - 0.14, maxX: cx - 1.06, minZ: cz + zFront - 0.14, maxZ: cz + zFront + 0.14, active: true },
    { type: 'aabb', minX: cx - 0.20, maxX: cx + halfW + 0.14, minZ: cz + zFront - 0.14, maxZ: cz + zFront + 0.14, active: true },
    // Interior stove & upper bench
    { type: 'aabb', minX: cx + 0.72, maxX: cx + 1.56, minZ: cz - 1.18, maxZ: cz - 0.36, active: true },
    { type: 'aabb', minX: cx - 1.65, maxX: cx + 1.65, minZ: cz + 0.42, maxZ: cz + 1.55, active: true },
    doorCollider,
  ];

  const floorZones = [
    {
      name: 'sauna',
      minX: cx - halfW - 0.08,
      maxX: cx + halfW + 0.08,
      minZ: cz + zPorch,
      maxZ: cz + zBack + 0.08,
      y: floorY,
    },
    {
      name: 'sauna',
      minX: cx - 1.38,
      maxX: cx + 0.1,
      minZ: cz + zPorch - 0.65,
      maxZ: cz + zPorch,
      y: (x, z) => {
        const t = clamp((cz + zPorch - z) / 0.65, 0, 1);
        return floorY - t * 0.28;
      },
    },
  ];

  let doorOpen = false;
  let doorAngle = 0;
  let stoveHeat = 0.45;
  let steamIntensity = 0;
  let pourTimer = -1;
  let steamTriggeredForPour = false;
  let vihtaTimer = -1;

  const stoveTopWorld = new THREE.Vector3(cx + 1.12, floorY + 0.90, cz - 0.78);
  const chimneyTopWorld = new THREE.Vector3(cx + 1.12, floorY + 4.02, cz - 0.68);
  const doorWorld = new THREE.Vector3(cx - 0.62, floorY + 0.95, cz + zFront);
  const bucketWorld = new THREE.Vector3(cx + 0.42, floorY + 0.48, cz - 0.22);
  const vihtaWorld = new THREE.Vector3(cx + 0.56, floorY + 0.565, cz + 0.54);
  const benchSitWorld = new THREE.Vector3(cx - 0.55, floorY + 0.96, cz + 1.12);

  function setDoorOpen(open, silent = false) {
    doorOpen = Boolean(open);
    if (!silent && onDoorToggle) onDoorToggle(doorOpen, doorWorld);
  }

  function triggerStoke(hasLog = false) {
    stoveHeat = Math.min(1.0, stoveHeat + (hasLog ? 0.42 : 0.22));
    if (onStoke) onStoke(stoveTopWorld, hasLog);
  }

  function triggerLoyly() {
    if (pourTimer >= 0) return;
    pourTimer = 0;
    steamTriggeredForPour = false;
  }

  const interactables = [
    {
      id: 'sauna-door',
      mesh: doorPanel,
      position: doorWorld,
      maxDist: 2.5,
      getLabel: () => (doorOpen ? 'Saunatür schließen' : 'Saunatür öffnen'),
      trigger: () => setDoorOpen(!doorOpen),
    },
    {
      id: 'sauna-stoke',
      mesh: stoveBody,
      position: new THREE.Vector3(cx + 0.92, floorY + 0.4, cz - 0.78),
      maxDist: 2.6,
      getLabel: (carriedLogs) => (carriedLogs > 0 ? 'Holzscheit in Kiuas legen' : 'Ofen nachlegen (Kiuas)'),
      trigger: (hand) => {
        const usedLog = hand && hand.consumeLog ? hand.consumeLog() : false;
        triggerStoke(usedLog);
      },
    },
    {
      id: 'sauna-loyly',
      mesh: bucketWall,
      position: bucketWorld,
      maxDist: 2.7,
      getLabel: () => 'Aufguss werfen (Löyly)',
      trigger: triggerLoyly,
    },
  ];

  interactables.push(
    {
      id: 'sauna-stones',
      mesh: kiuasStones,
      position: stoveTopWorld,
      maxDist: 2.6,
      getLabel: () => 'Aufguss werfen (Löyly)',
      trigger: triggerLoyly,
    },
    {
      id: 'sauna-vihta',
      mesh: vihtaBunch.children[0],
      extraMeshes: [vihtaHandle, vihtaBind, ...vihtaBunch.children.slice(1)],
      position: vihtaWorld,
      maxDist: 2.5,
      getLabel: () => 'Birkenquast schwingen (Vihta)',
      trigger: () => {
        if (vihtaTimer >= 0) return;
        vihtaTimer = 0;
        if (onVihta) onVihta();
      },
    },
    {
      id: 'sauna-sit',
      mesh: upperBenchSlats[0],
      extraMeshes: upperBenchSlats.slice(1),
      position: benchSitWorld,
      maxDist: 2.6,
      getLabel: () => 'Auf Saunabank setzen',
      trigger: () => {
        if (onSitToggle) {
          onSitToggle({
            pos: [cx - 0.55, floorY + 1.58, cz + 1.18],
            lookAt: [cx + 0.78, floorY + 1.05, cz - 0.78],
          });
        }
      },
    }
  );

  function insideTest(pos) {
    return (
      pos.x > cx - halfW + 0.08 &&
      pos.x < cx + halfW - 0.08 &&
      pos.z > cz + zFront + 0.04 &&
      pos.z < cz + zBack - 0.08 &&
      pos.y >= floorY - 0.2 &&
      pos.y <= floorY + 2.4
    );
  }

  function update(time, dt) {
    const targetAngle = doorOpen ? -1.45 : 0;
    doorAngle += (targetAngle - doorAngle) * Math.min(1, dt * 6.5);
    doorPivot.rotation.y = doorAngle;
    doorCollider.active = Math.abs(doorAngle) < 0.72;

    // Gentle heat decay toward baseline warm coals
    stoveHeat = Math.max(0.36, stoveHeat - dt * 0.018);
    steamIntensity = Math.max(0, steamIntensity - dt * 0.13);

    // Animated ladle dip & pour over stones
    if (pourTimer >= 0) {
      pourTimer += dt;
      if (pourTimer < 0.35) {
        const k = pourTimer / 0.35;
        ladlePivot.position.set(lerp(0.42, 0.78, k), lerp(0.50, 0.96, k), lerp(-0.22, -0.58, k));
        ladlePivot.rotation.set(0, 0, lerp(0, -0.45, k));
      } else if (pourTimer < 0.75) {
        const k = (pourTimer - 0.35) / 0.40;
        ladlePivot.position.set(lerp(0.78, 0.95, k), lerp(0.96, 1.04, k), lerp(-0.58, -0.74, k));
        ladlePivot.rotation.set(0, 0, lerp(-0.45, -1.25, Math.sin(k * Math.PI * 0.5)));
        if (!steamTriggeredForPour && k > 0.35) {
          steamTriggeredForPour = true;
          steamIntensity = 1.0;
          if (onLoyly) onLoyly(stoveTopWorld, stoveHeat);
        }
      } else if (pourTimer < 1.25) {
        const k = (pourTimer - 0.75) / 0.50;
        ladlePivot.position.set(lerp(0.95, 0.42, k), lerp(1.04, 0.50, k), lerp(-0.74, -0.22, k));
        ladlePivot.rotation.set(0, 0, lerp(-1.25, 0, k));
      } else {
        ladlePivot.position.set(0.42, 0.50, -0.22);
        ladlePivot.rotation.set(0, 0, 0);
        pourTimer = -1;
      }
    }

    // Animated birch whisk (Vihta) swish
    if (vihtaTimer >= 0) {
      vihtaTimer += dt;
      if (vihtaTimer < 0.82) {
        const sw = Math.sin((vihtaTimer / 0.82) * Math.PI);
        const flap = Math.sin(vihtaTimer * 18.0);
        indoorVihta.position.set(0.56 - sw * 0.45, 0.565 + sw * 0.62, 0.54 + sw * 0.25);
        indoorVihta.rotation.set(0.08 + sw * 0.45, -0.55 + flap * 0.55, 0.12 + flap * 0.4);
      } else {
        indoorVihta.position.set(0.56, 0.565, 0.54);
        indoorVihta.rotation.set(0.08, -0.55, 0.12);
        vihtaTimer = -1;
      }
    }

    fireboxFireMat.uniforms.uTime.value = time;
    fireboxFireMat.uniforms.uIntensity.value = 0.65 + stoveHeat * 0.75;

    const flicker = 0.9 + 0.1 * Math.sin(time * 10.2) + 0.06 * Math.sin(time * 17.1);
    stoveLight.intensity = (1.8 + stoveHeat * 2.6) * flicker;
    stoneBasketMat.emissiveIntensity = 0.15 + stoveHeat * 0.72;
    stoneCoolMat.emissiveIntensity = 0.03 + stoveHeat * 0.12;
    saunaLight.intensity = 2.6 + 0.18 * Math.sin(time * 3.1);

    // Move wall thermometer needle smoothly between ~55°C and ~95°C (Z-axis on front wall)
    needlePivot.rotation.z = lerp(1.1, -1.35, clamp((stoveHeat - 0.35) / 0.65, 0, 1));
  }

  return {
    root,
    colliders,
    floorZones,
    interactables,
    chimneyTop: chimneyTopWorld,
    stoveTop: stoveTopWorld,
    stoveWorld: new THREE.Vector3(cx + 1.12, floorY + 0.45, cz - 0.78),
    insideTest,
    setDoorOpen,
    triggerStoke,
    triggerLoyly,
    get steamIntensity() {
      return steamIntensity;
    },
    get stoveHeat() {
      return stoveHeat;
    },
    update,
  };
}
