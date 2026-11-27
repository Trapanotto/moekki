import * as THREE from 'three';
import { clamp, mulberry32 } from './noise.js';
import { createStormLantern } from './mokki.js';

function buildRowboat(textures) {
  const boat = new THREE.Group();
  boat.name = 'rowboat';

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.boatWood.map,
    bumpMap: textures.boatWood.bumpMap,
    bumpScale: 0.018,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#8f6541',
    roughness: 0.76,
  });
  const snowDustMat = new THREE.MeshStandardMaterial({
    color: '#d9e5f0',
    roughness: 0.88,
  });

  // Lofted curved clinker rowboat hull (length 3.6m, beam 1.24m)
  const slices = 18;
  const profilePts = 9;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= slices; i++) {
    const t = i / slices; // 0 = stern (+Z), 1 = bow (-Z)
    const z = (0.5 - t) * 3.6;
    // Pointed bow, softly tapered stern
    const beam = Math.sin(Math.pow(t, 0.78) * Math.PI) * 0.62 + 0.04 * (1 - t);
    const sheerY = 0.36 + 0.14 * Math.pow(Math.abs(t - 0.5) * 2, 2.0);
    const keelY = -0.14 + 0.16 * Math.pow(Math.abs(t - 0.5) * 2, 2.6);

    for (let j = 0; j <= profilePts; j++) {
      const s = (j / profilePts) * 2 - 1; // -1 = port gunwale, 0 = keel, +1 = starboard gunwale
      const absS = Math.abs(s);
      const x = Math.sign(s) * beam * Math.pow(absS, 0.72);
      const y = keelY + (sheerY - keelY) * Math.pow(absS, 1.55);
      positions.push(x, y, z);
      uvs.push(t * 2, (s + 1) * 0.5);
    }
  }

  const rowStride = profilePts + 1;
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < profilePts; j++) {
      const a = i * rowStride + j;
      const b = a + 1;
      const c = (i + 1) * rowStride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hullGeo.setIndex(indices);
  hullGeo.computeVertexNormals();

  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Wooden thwarts (seats) fitted cleanly inside curved hull beams
  for (const [tz, tw] of [
    [-0.85, 0.76],
    [0.05, 1.02],
    [0.95, 0.72],
  ]) {
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.045, 0.24), trimMat);
    thwart.position.set(0, 0.24, tz);
    thwart.castShadow = true;
    thwart.receiveShadow = true;
    boat.add(thwart);
  }

  // Slatted bottom floorboards & hull-conforming internal ribs (stays 100% dry above keel)
  for (const fx of [-0.15, 0, 0.15]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.026, 2.15), trimMat);
    slat.position.set(fx, -0.03, 0.05);
    slat.receiveShadow = true;
    boat.add(slat);
  }
  for (const bz of [-0.65, 0.05, 0.75]) {
    const batten = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.05), trimMat);
    batten.position.set(0, -0.052, bz);
    boat.add(batten);
  }

  for (const rz of [-1.0, -0.45, 0.1, 0.65, 1.15]) {
    const t = 0.5 - rz / 3.6;
    const beam = Math.sin(Math.pow(t, 0.78) * Math.PI) * 0.62 + 0.04 * (1 - t);
    const sheerY = 0.36 + 0.14 * Math.pow(Math.abs(t - 0.5) * 2, 2.0);
    const keelY = -0.14 + 0.16 * Math.pow(Math.abs(t - 0.5) * 2, 2.6);
    const pts = [];
    for (let k = -4; k <= 4; k++) {
      const s = (k / 4) * 0.90;
      const absS = Math.abs(s);
      const rx = Math.sign(s) * beam * Math.pow(absS, 0.72) * 0.94;
      const ry = keelY + (sheerY - keelY) * Math.pow(absS, 1.55) + 0.012;
      pts.push(new THREE.Vector3(rx, ry, rz));
    }
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.013, 5, false), trimMat);
    boat.add(rib);
  }

  // Iron bow mooring ring
  const bowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.035, 0.008, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#2b3036', metalness: 0.78, roughness: 0.35 })
  );
  bowRing.position.set(0, 0.46, -1.76);
  boat.add(bowRing);

  // Resting / animated wooden oars (pivoted on gunwale oarlocks)
  const oars = [];
  for (const ox of [-0.52, 0.52]) {
    const oarPivot = new THREE.Group();
    oarPivot.position.set(ox, 0.36, -0.02);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.85, 6), trimMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(Math.sign(ox) * 0.25, 0, 0.28);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.014, 0.45), trimMat);
    blade.position.set(Math.sign(ox) * 0.48, 0, 1.15);
    oarPivot.add(shaft, blade);
    boat.add(oarPivot);
    oars.push(oarPivot);
  }

  // Light dusting of frost/snow on seats
  const seatFrost = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.18), snowDustMat);
  seatFrost.position.set(0, 0.27, 0.05);
  boat.add(seatFrost);

  return { boat, hull, oars };
}

export function buildDock(scene, groundHeight, textures, { onSitToggle, onRowToggle, onOarSplash } = {}) {
  const dockX = 4.2;
  const dockStartZ = 2.05;
  const dockEndZ = -10.5;
  const deckY = 0.44;
  const dockWidth = 1.85;

  const root = new THREE.Group();
  root.name = 'dock-and-boat';

  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.dockPlanks.map,
    bumpMap: textures.dockPlanks.bumpMap,
    bumpScale: 0.02,
    roughness: 0.84,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
  });
  const iceRingMat = new THREE.MeshStandardMaterial({
    color: '#344757',
    roughness: 0.28,
    transparent: true,
    opacity: 0.22,
  });

  // Under-deck stringer beams
  const dockLen = dockStartZ - dockEndZ;
  const centerZ = (dockStartZ + dockEndZ) * 0.5;
  for (const bx of [dockX - 0.72, dockX, dockX + 0.72]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, dockLen), timberMat);
    beam.position.set(bx, deckY - 0.11, centerZ);
    beam.castShadow = true;
    root.add(beam);
  }

  // Wooden pilings along both edges + thin early-winter ice collars
  const pilingZs = [1.4, -0.9, -3.2, -5.5, -7.8, -10.1];
  for (const pz of pilingZs) {
    for (const px of [dockX - 0.82, dockX + 0.82]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 2.7, 9), timberMat);
      piling.position.set(px, -0.78, pz);
      piling.castShadow = true;
      piling.receiveShadow = true;
      root.add(piling);

      if (pz < 0.2) {
        const iceRing = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 10), iceRingMat);
        iceRing.rotation.x = -Math.PI / 2;
        iceRing.position.set(px, 0.012, pz);
        root.add(iceRing);
      }
    }
  }

  // Individual weathered cross planks (instanced for crisp gaps & speed)
  const plankCount = Math.floor(dockLen / 0.19);
  const plankGeo = new THREE.BoxGeometry(dockWidth, 0.048, 0.165);
  const plankInst = new THREE.InstancedMesh(plankGeo, plankMat, plankCount);
  plankInst.castShadow = true;
  plankInst.receiveShadow = true;

  const rng = mulberry32(5511);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < plankCount; i++) {
    const pz = dockStartZ - 0.09 - i * 0.19;
    dummy.position.set(dockX + (rng() - 0.5) * 0.015, deckY - 0.024 + (rng() - 0.5) * 0.005, pz);
    dummy.rotation.set(0, (rng() - 0.5) * 0.008, 0);
    dummy.updateMatrix();
    plankInst.setMatrixAt(i, dummy.matrix);
  }
  plankInst.instanceMatrix.needsUpdate = true;
  root.add(plankInst);

  // Subtle snow patches on shore end & edges of dock
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.02,
  });
  const shoreRamp = new THREE.Mesh(new THREE.BoxGeometry(dockWidth * 0.96, 0.06, 0.55), plankMat);
  shoreRamp.position.set(dockX, deckY - 0.055, dockStartZ + 0.22);
  shoreRamp.rotation.x = -0.14;
  shoreRamp.receiveShadow = true;
  root.add(shoreRamp);

  // Dock corner lantern post near lake end
  const lanternPost = new THREE.Group();
  lanternPost.position.set(dockX - 0.78, deckY, dockEndZ + 0.45);
  const postPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.85, 8), timberMat);
  postPole.position.y = 0.92;
  postPole.castShadow = true;
  const postArm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.055), timberMat);
  postArm.position.set(0.15, 1.78, 0);
  const dockLantern = createStormLantern('#ffa64c', 3.8, 13.5);
  dockLantern.group.position.set(0.30, 1.47, 0);
  lanternPost.add(postPole, postArm, dockLantern.group);
  root.add(lanternPost);

  // Wooden pier bench facing the open lake & aurora
  const benchGroup = new THREE.Group();
  benchGroup.position.set(dockX + 0.48, deckY, dockEndZ + 1.25);
  benchGroup.rotation.y = 0.28;
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 1.28), plankMat);
  benchSeat.position.y = 0.44;
  benchSeat.castShadow = true;
  benchSeat.receiveShadow = true;
  const benchLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.08), timberMat);
  benchLeg1.position.set(0, 0.21, -0.46);
  const benchLeg2 = benchLeg1.clone();
  benchLeg2.position.z = 0.46;
  const benchSnow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 1.18), snowMat);
  benchSnow.position.y = 0.47;
  benchGroup.add(benchSeat, benchLeg1, benchLeg2, benchSnow);
  root.add(benchGroup);

  // Mooring cleat + coiled spare rope on dock
  const cleat = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.05, 0.22),
    new THREE.MeshStandardMaterial({ color: '#272b30', metalness: 0.72, roughness: 0.42 })
  );
  cleat.position.set(dockX - 0.82, deckY + 0.03, -7.75);
  root.add(cleat);

  const ropeCoilMat = new THREE.MeshStandardMaterial({ color: '#8f7d61', roughness: 0.95 });
  for (let c = 0; c < 3; c++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11 - c * 0.022, 0.013, 6, 18), ropeCoilMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(dockX - 0.60, deckY + 0.015 + c * 0.008, -7.75);
    root.add(coil);
  }

  // Moored Finnish Rowboat floating beside dock
  const mooredPos = new THREE.Vector2(1.8, -7.2);
  const mooredYaw = 0.26;
  const boatPos = mooredPos.clone();
  const boatVel = new THREE.Vector2(0, 0);
  let boatYaw = mooredYaw;
  let boatSpeed = 0;
  let oarPhase = 0;
  let lastSplashSign = 1;
  let isRowing = false;

  const { boat, hull: boatHull, oars } = buildRowboat(textures);
  boat.position.set(boatPos.x, 0.05, boatPos.y);
  boat.rotation.y = boatYaw;
  root.add(boat);

  function resetOarsResting() {
    oars[0].position.set(-0.24, 0.29, 0.25);
    oars[0].rotation.set(0, -0.04, 0);
    oars[1].position.set(0.24, 0.29, 0.25);
    oars[1].rotation.set(0, 0.04, 0);
  }
  resetOarsResting();

  // Dynamic mooring rope from cleat to boat iron bow ring
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#8f7d61', roughness: 0.95 });
  const ropeStart = new THREE.Vector3(dockX - 0.82, deckY + 0.04, -7.75);
  const ropeEnd = new THREE.Vector3(
    mooredPos.x - Math.sin(mooredYaw) * 1.76,
    0.51,
    mooredPos.y - Math.cos(mooredYaw) * 1.76
  );
  const ropeMid = ropeStart.clone().lerp(ropeEnd, 0.5);
  ropeMid.y = 0.08;
  const ropeCurve = new THREE.CatmullRomCurve3([ropeStart, ropeMid, ropeEnd]);
  const ropeMesh = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 12, 0.014, 5, false), ropeMat);
  root.add(ropeMesh);

  scene.add(root);

  const colliders = [
    // Pier bench & lantern post
    { type: 'aabb', minX: dockX + 0.18, maxX: dockX + 0.78, minZ: dockEndZ + 0.55, maxZ: dockEndZ + 1.95, active: true },
    { type: 'circle', x: dockX - 0.78, z: dockEndZ + 0.45, r: 0.16 },
  ];

  const floorZones = [
    {
      name: 'dock',
      minX: dockX - dockWidth * 0.48,
      maxX: dockX + dockWidth * 0.48,
      minZ: dockEndZ + 0.08,
      maxZ: dockStartZ + 0.45,
      y: (x, z) => {
        if (z <= dockStartZ) return deckY;
        const t = clamp((z - dockStartZ) / 0.45, 0, 1);
        const shoreY = groundHeight(dockX, dockStartZ + 0.45);
        return deckY * (1 - t) + shoreY * t;
      },
    },
  ];

  const benchWorld = new THREE.Vector3(dockX + 0.48, deckY + 0.46, dockEndZ + 1.25);
  const boatInteractPos = new THREE.Vector3(boatPos.x, 0.35, boatPos.y);

  function enterBoat() {
    if (isRowing) return;
    isRowing = true;
    ropeMesh.visible = false;
    oars[0].position.set(-0.54, 0.36, -0.04);
    oars[1].position.set(0.54, 0.36, -0.04);
    if (onRowToggle) onRowToggle(true, boatYaw);
  }

  function exitBoat() {
    if (!isRowing) return null;
    isRowing = false;
    boatSpeed = 0;
    boatVel.set(0, 0);
    boatPos.copy(mooredPos);
    boatYaw = mooredYaw;
    boat.position.set(boatPos.x, 0.05, boatPos.y);
    boat.rotation.y = boatYaw;
    ropeMesh.visible = true;
    resetOarsResting();
    if (onRowToggle) onRowToggle(false, boatYaw);
    return { x: dockX - 0.35, z: -7.2 };
  }

  function setReviewBoatPose(x = -6.5, z = -15.5, yaw = 2.65) {
    isRowing = true;
    ropeMesh.visible = false;
    boatPos.set(x, z);
    boatYaw = yaw;
    boatVel.set(-Math.sin(yaw) * 1.4, -Math.cos(yaw) * 1.4);
    boat.position.set(x, 0.05, z);
    boat.rotation.y = yaw;
    oars[0].position.set(-0.54, 0.36, -0.04);
    oars[0].rotation.set(0.18, 0.42, 0.12);
    oars[1].position.set(0.54, 0.36, -0.04);
    oars[1].rotation.set(0.18, -0.42, -0.12);
  }

  const rowEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  function updateRowing(dt, keys, lookYaw, lookPitch, camera) {
    if (!isRowing) return;
    let thrust = 0;
    let steer = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) thrust += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) thrust -= 0.65;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) steer += 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) steer -= 1;

    boatYaw += steer * (0.72 + Math.abs(boatSpeed) * 0.25) * dt;
    const targetSpeed = thrust * 2.85;
    boatSpeed += (targetSpeed - boatSpeed) * Math.min(1, dt * (thrust !== 0 ? 2.4 : 1.3));

    const fwdX = -Math.sin(boatYaw);
    const fwdZ = -Math.cos(boatYaw);
    const nx = boatPos.x + fwdX * boatSpeed * dt;
    const nz = boatPos.y + fwdZ * boatSpeed * dt;

    // Keep rowboat safely in navigable expanded lake bay (away from shore, dock, and islands)
    const inDockBox = nx > dockX - 1.55 && nx < dockX + 1.55 && nz > dockEndZ - 0.9 && nz < dockStartZ + 0.5;
    const waterDepthOk = nz < -2.3 && nz > -115.0 && nx > -92.0 && nx < 92.0 && groundHeight(nx, nz) < -0.42;
    if (waterDepthOk && !inDockBox) {
      boatPos.set(nx, nz);
      boatVel.set(fwdX * boatSpeed, fwdZ * boatSpeed);
    } else {
      boatSpeed *= 0.2;
      boatVel.set(0, 0);
    }

    // Oar rowing stroke & splash trigger
    if (Math.abs(thrust) > 0.05 || Math.abs(boatSpeed) > 0.25) {
      oarPhase += dt * (2.6 + Math.abs(boatSpeed) * 0.85) * (thrust < 0 ? -1 : 1);
      const dip = Math.sin(oarPhase);
      if (dip > 0.82 && lastSplashSign <= 0) {
        lastSplashSign = 1;
        if (onOarSplash) onOarSplash();
      } else if (dip < 0.2) {
        lastSplashSign = 0;
      }
      const sweep = Math.cos(oarPhase) * 0.55;
      const lift = Math.sin(oarPhase) * 0.22;
      oars[0].rotation.set(lift, sweep, 0.14);
      oars[1].rotation.set(lift, -sweep, -0.14);
    } else {
      oars[0].rotation.x += (0.12 - oars[0].rotation.x) * Math.min(1, dt * 4);
      oars[1].rotation.x += (0.12 - oars[1].rotation.x) * Math.min(1, dt * 4);
    }

    boat.position.set(boatPos.x, 0.05, boatPos.y);
    boat.rotation.y = boatYaw;
    boatInteractPos.set(boatPos.x, 0.35, boatPos.y);

    camera.position.set(boatPos.x, boat.position.y + 1.06, boatPos.y);
    rowEuler.set(lookPitch, lookYaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(rowEuler);
  }

  const interactables = [
    {
      id: 'dock-bench',
      mesh: benchSeat,
      position: benchWorld,
      maxDist: 2.6,
      getLabel: () => (isRowing ? null : 'Auf Stegbank setzen'),
      trigger: () => {
        if (onSitToggle) {
          onSitToggle({
            pos: [dockX + 0.35, deckY + 1.32, dockEndZ + 1.25],
            lookAt: [-2.0, 3.8, -36.0],
          });
        }
      },
    },
    {
      id: 'dock-boat',
      mesh: boatHull,
      position: boatInteractPos,
      maxDist: 3.4,
      getLabel: () => (isRowing ? null : 'Ins Ruderboot steigen'),
      trigger: () => enterBoat(),
    },
  ];

  function update(time) {
    boat.position.y = 0.05 + Math.sin(time * 1.15) * 0.025;
    boat.rotation.z = Math.sin(time * 0.95 + 0.6) * 0.032;
    boat.rotation.x = Math.cos(time * 0.8 + 0.2) * 0.018 - Math.abs(boatSpeed) * 0.015;
    dockLantern.light.intensity = 3.7 + 0.22 * Math.sin(time * 8.1 + 1.7);
    boatInteractPos.set(boatPos.x, 0.35, boatPos.y);
  }

  return {
    root,
    boatPos,
    boatVel,
    get boatYaw() {
      return boatYaw;
    },
    get boatY() {
      return boat.position.y;
    },
    colliders,
    floorZones,
    interactables,
    shorePoint: new THREE.Vector3(dockX, deckY, dockStartZ),
    get isRowing() {
      return isRowing;
    },
    enterBoat,
    exitBoat,
    setReviewBoatPose,
    updateRowing,
    update,
  };
}
