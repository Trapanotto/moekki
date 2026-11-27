import * as THREE from 'three';
import { clamp, lerp, mulberry32 } from './noise.js';
import { buildSculptedRoofSnow, createStormLantern } from './mokki.js';

function createHalfLogGeometry(radius, height) {
  const halfCyl = new THREE.CylinderGeometry(radius, radius, height, 8, 1, false, 0, Math.PI);
  const splitFace = new THREE.PlaneGeometry(radius * 2, height);
  splitFace.rotateY(Math.PI / 2);

  // Combine into a group helper returning two meshes for bark vs split heartwood
  return { halfCyl, splitFace };
}

export function buildChoppingYard(scene, groundHeight, textures, { onChopImpact, onPickupLog } = {}) {
  const cx = 0.25;
  const cz = 8.75;
  const baseY = groundHeight(cx, cz);

  const root = new THREE.Group();
  root.name = 'chopping-yard';

  const birchBarkMat = new THREE.MeshStandardMaterial({
    map: textures.birchBark,
    roughness: 0.85,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    map: textures.logEnd.map,
    bumpMap: textures.logEnd.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
  });
  const freshSplitMat = new THREE.MeshStandardMaterial({
    color: '#e6caa2',
    bumpMap: textures.woodInterior.bumpMap,
    bumpScale: 0.015,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const shedWoodMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
    bumpScale: 0.02,
    roughness: 0.86,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.025,
  });

  // ---------------- WOODSHED (LIITERI) ----------------
  const shed = new THREE.Group();
  const shedX = 1.95;
  const shedZ = 10.75;
  const shedY = groundHeight(shedX, shedZ);
  shed.position.set(shedX, shedY, shedZ);
  shed.rotation.y = -0.25;

  const sW = 2.35;
  const sD = 1.45;
  const sH = 1.78;
  // Base skids & floor slats
  const shedFloor = new THREE.Mesh(new THREE.BoxGeometry(sW, 0.08, sD), shedWoodMat);
  shedFloor.position.y = 0.06;
  shedFloor.receiveShadow = true;
  shed.add(shedFloor);

  // Corner posts (taller in front for sloped roof)
  for (const [px, pz, ph] of [
    [-sW * 0.46, -sD * 0.44, sH + 0.16],
    [sW * 0.46, -sD * 0.44, sH + 0.16],
    [-sW * 0.46, sD * 0.44, sH - 0.16],
    [sW * 0.46, sD * 0.44, sH - 0.16],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, ph, 0.1), shedWoodMat);
    post.position.set(px, ph * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    shed.add(post);
  }

  // Back & side slatted boards
  for (let row = 0; row < 5; row++) {
    const by = 0.25 + row * 0.30;
    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(sW - 0.08, 0.14, 0.04), shedWoodMat);
    backBoard.position.set(0, by, sD * 0.46);
    backBoard.castShadow = true;
    shed.add(backBoard);

    for (const sx of [-sW * 0.48, sW * 0.48]) {
      const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, sD - 0.08), shedWoodMat);
      sideBoard.position.set(sx, by, 0);
      sideBoard.castShadow = true;
      shed.add(sideBoard);
    }
  }

  // Sloped woodshed roof + snow layer
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.42, 0.08, sD + 0.52), shedWoodMat);
  shedRoof.position.set(0, sH + 0.04, 0);
  shedRoof.rotation.x = 0.22;
  shedRoof.castShadow = true;
  shedRoof.receiveShadow = true;
  const shedSnow = buildSculptedRoofSnow(sW + 0.40, sD + 0.50, 0.15, 91, snowMat);
  shedSnow.position.set(0, sH + 0.14, 0);
  shedSnow.rotation.x = 0.22;
  shed.add(shedRoof, shedSnow);

  // Stacked firewood inside the woodshed (instanced birch billets)
  const shedLogGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.44, 7);
  shedLogGeo.rotateX(Math.PI / 2);
  const shedLogs = new THREE.InstancedMesh(shedLogGeo, [birchBarkMat, logEndMat, logEndMat], 66);
  shedLogs.castShadow = true;
  shedLogs.receiveShadow = true;
  const rng = mulberry32(3399);
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 11; col++) {
      dummy.position.set(
        -0.96 + col * 0.19 + (row % 2) * 0.04 + (rng() - 0.5) * 0.02,
        0.16 + row * 0.125,
        0.12 + (rng() - 0.5) * 0.06
      );
      dummy.rotation.set((rng() - 0.5) * 0.06, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.1);
      dummy.scale.setScalar(0.88 + rng() * 0.24);
      dummy.updateMatrix();
      shedLogs.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  shedLogs.instanceMatrix.needsUpdate = true;
  shed.add(shedLogs);
  root.add(shed);

  // ---------------- YARD LANTERN POST ----------------
  const postX = -0.62;
  const postZ = 8.95;
  const postY = groundHeight(postX, postZ);
  const lanternPost = new THREE.Group();
  lanternPost.position.set(postX, postY, postZ);

  const postPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.95, 8), shedWoodMat);
  postPole.position.y = 0.96;
  postPole.castShadow = true;
  const postArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.065), shedWoodMat);
  postArm.position.set(0.18, 1.88, 0);
  postArm.castShadow = true;
  const yardLantern = createStormLantern('#ffaa4f', 3.4, 11.5);
  yardLantern.group.position.set(0.35, 1.56, 0);
  lanternPost.add(postPole, postArm, yardLantern.group);
  root.add(lanternPost);

  // ---------------- CHOPPING BLOCK (HAKKUUPÖLKKY) ----------------
  const blockH = 0.68;
  const blockR = 0.30;
  const blockGeo = new THREE.CylinderGeometry(blockR, blockR * 1.07, blockH, 14);
  const blockMesh = new THREE.Mesh(blockGeo, [birchBarkMat, logEndMat, logEndMat]);
  blockMesh.position.set(cx, baseY + blockH * 0.5 - 0.02, cz);
  blockMesh.castShadow = true;
  blockMesh.receiveShadow = true;
  root.add(blockMesh);

  const blockTopY = baseY + blockH - 0.02;

  // Scattered woodchips around the chopping block in the snow
  const chipGeo = new THREE.BoxGeometry(0.06, 0.012, 0.025);
  const chipInst = new THREE.InstancedMesh(chipGeo, freshSplitMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = rng() * Math.PI * 2;
    const d = 0.34 + rng() * 0.95;
    const wx = cx + Math.cos(a) * d;
    const wz = cz + Math.sin(a) * d;
    dummy.position.set(wx, groundHeight(wx, wz) + 0.015, wz);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
    dummy.scale.set(0.7 + rng() * 0.8, 1, 0.7 + rng() * 0.7);
    dummy.updateMatrix();
    chipInst.setMatrixAt(i, dummy.matrix);
  }
  chipInst.instanceMatrix.needsUpdate = true;
  root.add(chipInst);

  // Active unsplit birch log on block
  const targetLogH = 0.36;
  const targetLogR = 0.105;
  const activeLog = new THREE.Mesh(
    new THREE.CylinderGeometry(targetLogR, targetLogR * 1.04, targetLogH, 12),
    [birchBarkMat, logEndMat, logEndMat]
  );
  activeLog.position.set(cx, blockTopY + targetLogH * 0.5, cz);
  activeLog.castShadow = true;
  activeLog.receiveShadow = true;
  root.add(activeLog);

  // ---------------- FINNISH CHOPPING AXE ----------------
  const axePivot = new THREE.Group();
  const restPivotPos = new THREE.Vector3(cx + 0.32, blockTopY + 0.15, cz + 0.16);
  axePivot.position.copy(restPivotPos);

  const axeModel = new THREE.Group();
  // Ash wood handle
  const handleMat = new THREE.MeshStandardMaterial({ color: '#c79a66', roughness: 0.65 });
  const handleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.72, 8), handleMat);
  handleMesh.position.set(0, -0.28, 0);
  handleMesh.castShadow = true;
  axeModel.add(handleMesh);

  // Forged steel axe head
  const steelMat = new THREE.MeshStandardMaterial({ color: '#394048', metalness: 0.82, roughness: 0.34 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#b7c2cc', metalness: 0.9, roughness: 0.2 });
  const headCore = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.065, 0.13), steelMat);
  headCore.position.set(0, 0.04, -0.04);
  headCore.castShadow = true;
  const headBlade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.095, 0.065), edgeMat);
  headBlade.position.set(0, 0.04, -0.11);
  axeModel.add(headCore, headBlade);

  axePivot.add(axeModel);
  // Rest pose: leaned beside the log
  const restRot = new THREE.Euler(0.65, -0.45, -0.35);
  axePivot.rotation.copy(restRot);
  root.add(axePivot);

  // ---------------- SPLIT LOG HALVES & GROWING WOODPILE ----------------
  const { halfCyl, splitFace } = createHalfLogGeometry(targetLogR, targetLogH);

  function makeSplitHalfMesh() {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(halfCyl, [birchBarkMat, logEndMat, logEndMat]);
    outer.castShadow = true;
    outer.receiveShadow = true;
    const inner = new THREE.Mesh(splitFace, freshSplitMat);
    inner.castShadow = true;
    inner.receiveShadow = true;
    g.add(outer, inner);
    return g;
  }

  // Growing chopped pile beside block
  const pileGroup = new THREE.Group();
  root.add(pileGroup);
  let pileCount = 4; // Start with a few freshly chopped halves already stacked
  function addToChoppedPile(idx) {
    if (idx >= 24) return;
    const mesh = makeSplitHalfMesh();
    const layer = Math.floor(idx / 5);
    const slot = idx % 5;
    const px = cx + 0.82 + slot * 0.13 + (layer % 2) * 0.04;
    const pz = cz - 0.15 + (layer % 2) * 0.06;
    const py = groundHeight(px, pz) + 0.06 + layer * 0.095;
    mesh.position.set(px, py, pz);
    mesh.rotation.set(Math.PI / 2, (idx * 0.27) % 0.4 - 0.2, Math.PI * 0.5 + (layer % 2) * 0.2);
    pileGroup.add(mesh);
  }
  for (let i = 0; i < pileCount; i++) addToChoppedPile(i);

  // Flying split pieces pool
  const activeFlying = [];
  const chipParticles = [];
  const flyingChipGeo = new THREE.BoxGeometry(0.045, 0.015, 0.02);

  function spawnSplitHalves() {
    for (const side of [-1, 1]) {
      const half = makeSplitHalfMesh();
      half.position.set(cx + side * 0.04, blockTopY + targetLogH * 0.5, cz);
      half.rotation.set(0, side > 0 ? 0 : Math.PI, 0);
      root.add(half);
      activeFlying.push({
        mesh: half,
        vx: side * (1.35 + Math.random() * 0.65),
        vy: 1.85 + Math.random() * 0.6,
        vz: (Math.random() - 0.5) * 0.9,
        rx: (Math.random() - 0.5) * 8.0,
        ry: (Math.random() - 0.5) * 6.0,
        rz: -side * (5.5 + Math.random() * 3.5),
        life: 0,
        bounced: false,
      });
    }

    for (let i = 0; i < 14; i++) {
      const chip = new THREE.Mesh(flyingChipGeo, freshSplitMat);
      chip.position.set(cx, blockTopY + targetLogH * 0.65, cz);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.4;
      root.add(chip);
      chipParticles.push({
        mesh: chip,
        vx: Math.cos(a) * spd,
        vy: 1.6 + Math.random() * 1.9,
        vz: Math.sin(a) * spd,
        life: 0,
      });
    }
  }

  // Chop animation state
  let chopState = 'idle'; // 'idle' | 'swing' | 'cooldown'
  let chopTimer = 0;
  let impactDone = false;
  let logAvailable = true;

  function triggerChop() {
    if (chopState !== 'idle' || !logAvailable) return false;
    chopState = 'swing';
    chopTimer = 0;
    impactDone = false;
    return true;
  }

  scene.add(root);

  const colliders = [
    // Woodshed box
    { type: 'aabb', minX: shedX - 1.32, maxX: shedX + 1.32, minZ: shedZ - 0.88, maxZ: shedZ + 0.88, active: true },
    // Chopping block cylinder
    { type: 'circle', x: cx, z: cz, r: 0.44 },
    // Lantern post
    { type: 'circle', x: postX, z: postZ, r: 0.16 },
  ];

  const triggerWorld = new THREE.Vector3(cx, blockTopY + 0.18, cz);
  const pilePickupWorld = new THREE.Vector3(cx + 1.05, baseY + 0.25, cz - 0.15);
  const pileHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.45, 0.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pileHitMesh.position.copy(pilePickupWorld);
  root.add(pileHitMesh);

  const interactables = [
    {
      id: 'chop-wood',
      mesh: blockMesh,
      extraMeshes: [activeLog],
      position: triggerWorld,
      maxDist: 2.8,
      getLabel: () => (chopState === 'idle' && logAvailable ? 'Holz hacken' : null),
      trigger: triggerChop,
    },
    {
      id: 'pickup-log',
      mesh: pileHitMesh,
      position: pilePickupWorld,
      maxDist: 2.6,
      getLabel: (carriedLogs) => (carriedLogs < 3 ? 'Holzscheit aufnehmen' : null),
      trigger: (hand) => {
        if (hand && hand.addLog && hand.addLog()) {
          if (onPickupLog) onPickupLog(pilePickupWorld);
        }
      },
    },
  ];

  function update(time, dt) {
    // Animate chopping swing
    if (chopState === 'swing') {
      chopTimer += dt;
      if (chopTimer < 0.24) {
        // Lift high overhead
        const k = clamp(chopTimer / 0.24, 0, 1);
        const e = k * k * (3 - 2 * k);
        axePivot.position.set(
          lerp(restPivotPos.x, cx + 0.04, e),
          lerp(restPivotPos.y, blockTopY + 1.15, e),
          lerp(restPivotPos.z, cz + 0.42, e)
        );
        axePivot.rotation.set(lerp(restRot.x, -1.35, e), lerp(restRot.y, 0, e), lerp(restRot.z, 0, e));
      } else if (chopTimer < 0.36) {
        // Crisp downward strike
        const k = clamp((chopTimer - 0.24) / 0.12, 0, 1);
        const e = k * k;
        axePivot.position.set(
          lerp(cx + 0.04, cx, e),
          lerp(blockTopY + 1.15, blockTopY + 0.24, e),
          lerp(cz + 0.42, cz + 0.06, e)
        );
        axePivot.rotation.set(lerp(-1.35, 1.48, e), 0, 0);

        if (!impactDone && k >= 0.85) {
          impactDone = true;
          logAvailable = false;
          activeLog.visible = false;
          spawnSplitHalves();
          if (onChopImpact) onChopImpact(triggerWorld);
        }
      } else if (chopTimer < 0.95) {
        // Return to rest
        const k = clamp((chopTimer - 0.36) / 0.59, 0, 1);
        const e = k * k * (3 - 2 * k);
        axePivot.position.set(
          lerp(cx, restPivotPos.x, e),
          lerp(blockTopY + 0.24, restPivotPos.y, e),
          lerp(cz + 0.06, restPivotPos.z, e)
        );
        axePivot.rotation.set(lerp(1.48, restRot.x, e), lerp(0, restRot.y, e), lerp(0, restRot.z, e));
      } else {
        axePivot.position.copy(restPivotPos);
        axePivot.rotation.copy(restRot);
        chopState = 'cooldown';
        chopTimer = 0;
      }
    } else if (chopState === 'cooldown') {
      chopTimer += dt;
      if (chopTimer > 0.35) {
        activeLog.visible = true;
        activeLog.scale.setScalar(0.01);
        logAvailable = true;
        chopState = 'idle';
      }
    }

    if (logAvailable && activeLog.scale.x < 1) {
      const s = Math.min(1, activeLog.scale.x + dt * 6.0);
      activeLog.scale.setScalar(s);
    }

    // Update flying split log halves
    for (let i = activeFlying.length - 1; i >= 0; i--) {
      const f = activeFlying[i];
      f.life += dt;
      f.vy -= 9.8 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.rx * dt;
      f.mesh.rotation.y += f.ry * dt;
      f.mesh.rotation.z += f.rz * dt;

      const gy = groundHeight(f.mesh.position.x, f.mesh.position.z) + 0.08;
      if (f.mesh.position.y < gy) {
        f.mesh.position.y = gy;
        if (!f.bounced) {
          f.bounced = true;
          f.vy = Math.abs(f.vy) * 0.28;
          f.vx *= 0.42;
          f.vz *= 0.42;
          f.rx *= 0.25;
          f.ry *= 0.25;
          f.rz *= 0.25;
        } else {
          f.vx *= 0.8;
          f.vz *= 0.8;
          f.vy = 0;
          f.rx = f.ry = f.rz = 0;
        }
      }

      if (f.life > 3.2) {
        root.remove(f.mesh);
        activeFlying.splice(i, 1);
        addToChoppedPile(pileCount++);
      }
    }

    // Update flying woodchips
    for (let i = chipParticles.length - 1; i >= 0; i--) {
      const c = chipParticles[i];
      c.life += dt;
      c.vy -= 9.8 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += 9 * dt;
      c.mesh.rotation.z += 7 * dt;
      const gy = groundHeight(c.mesh.position.x, c.mesh.position.z) + 0.015;
      if (c.mesh.position.y < gy) {
        c.mesh.position.y = gy;
        c.vx = c.vy = c.vz = 0;
      }
      if (c.life > 3.5) {
        root.remove(c.mesh);
        chipParticles.splice(i, 1);
      }
    }

    yardLantern.light.intensity = 3.3 + 0.16 * Math.sin(time * 7.2 + 0.9);
  }

  return {
    root,
    colliders,
    interactables,
    triggerChop,
    update,
  };
}
