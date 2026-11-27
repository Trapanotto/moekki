import * as THREE from 'three';
import { clamp } from './noise.js';
import {
  addLogSegment,
  buildSculptedRoofSnow,
  createFireShaderMaterial,
  createStormLantern,
} from './mokki.js';

export function buildLandmarks(scene, groundHeight, textures, { onSitToggle, onStoke } = {}) {
  const root = new THREE.Group();
  root.name = 'wilderness-landmarks';

  const logMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    bumpMap: textures.logExterior.bumpMap,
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
    map: textures.dockPlanks.map,
    bumpMap: textures.dockPlanks.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: textures.woodInterior.map,
    color: '#c89b66',
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#272322', roughness: 0.90 });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.granite.map,
    bumpMap: textures.granite.bumpMap,
    bumpScale: 0.035,
    roughness: 0.88,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dfe9f4',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.025,
  });

  const colliders = [];
  const interactables = [];

  // ---------------- 1. LAPLAND LAAVU (LOG LEAN-TO SHELTER) AT (-8.0, 44.0) ----------------
  const lx = -8.0;
  const lz = 44.0;
  const ly = groundHeight(lx, lz);
  const laavu = new THREE.Group();
  laavu.position.set(lx, ly, lz);

  const halfW = 1.55;
  const zFront = -0.95;
  const zBack = 1.05;
  const logR = 0.095;
  const courseH = 0.17;

  // Timber deck platform inside lean-to
  const laavuDeck = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.14, 1.92), benchMat);
  laavuDeck.position.set(0, 0.24, 0.05);
  laavuDeck.castShadow = true;
  laavuDeck.receiveShadow = true;
  laavu.add(laavuDeck);
  for (const sx of [-1.25, 0, 1.25]) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 1.85), logMat);
    sleeper.position.set(sx, 0.08, 0.05);
    laavu.add(sleeper);
  }

  // Back log wall (8 courses) + sloped side log walls rising toward front eave
  const backCourses = 8;
  for (let c = 0; c < backCourses; c++) {
    const cy = 0.18 + c * courseH;
    addLogSegment(laavu, -halfW, zBack, halfW, zBack, cy, logR, logMat, logEndMat, 0.22);
    const sideTop = 1.38 + (c / backCourses) * 0.62;
    if (cy <= sideTop) {
      addLogSegment(laavu, -halfW, zFront, -halfW, zBack, cy, logR, logMat, logEndMat, 0.18);
      addLogSegment(laavu, halfW, zFront, halfW, zBack, cy, logR, logMat, logEndMat, 0.18);
    }
  }
  // Front header beam + support posts
  addLogSegment(laavu, -halfW, zFront, halfW, zFront, 2.02, logR * 1.05, logMat, logEndMat, 0.25);
  for (const px of [-halfW + 0.04, halfW - 0.04]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 2.05, 8), logMat);
    post.position.set(px, 1.02, zFront);
    post.castShadow = true;
    laavu.add(post);
  }

  // Sloped shed roof & thick snow cap over lean-to
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.12, 2.85), roofMat);
  roofPanel.position.set(0, 1.84, 0.06);
  roofPanel.rotation.x = 0.30;
  roofPanel.castShadow = true;
  roofPanel.receiveShadow = true;
  const roofSnow = buildSculptedRoofSnow(3.88, 2.88, 0.22, 811, snowMat);
  roofSnow.position.set(0, 1.98, 0.06);
  roofSnow.rotation.x = 0.30;
  laavu.add(roofPanel, roofSnow);

  // Warm storm lantern hanging under front header beam
  const laavuLantern = createStormLantern('#ffa852', 3.4, 13.0);
  laavuLantern.group.position.set(0.95, 1.68, zFront - 0.08);
  laavu.add(laavuLantern.group);

  // Stone-ringed trail firepit right in front of the Laavu opening
  const pitZ = -2.25;
  const pitRelY = groundHeight(lx, lz + pitZ) - ly;
  const pitStones = new THREE.Group();
  pitStones.position.set(0, pitRelY, pitZ);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), graniteMat);
    st.position.set(Math.cos(a) * 0.44, 0.06, Math.sin(a) * 0.44);
    st.scale.set(1.2, 0.72, 1.0);
    st.rotation.y = a;
    pitStones.add(st);
  }
  const pitAsh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.40, 0.04, 10),
    new THREE.MeshStandardMaterial({ color: '#1b1614', emissive: '#ff3b08', emissiveIntensity: 1.15, roughness: 0.94 })
  );
  pitAsh.position.y = 0.03;
  const laavuFireMat = createFireShaderMaterial();
  const flame1 = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.58), laavuFireMat);
  flame1.position.y = 0.32;
  const flame2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.54), laavuFireMat);
  flame2.rotation.y = Math.PI / 2;
  flame2.position.y = 0.30;
  const laavuFireLight = new THREE.PointLight('#ff8438', 5.2, 14.0, 1.6);
  laavuFireLight.position.y = 0.56;
  pitStones.add(pitAsh, flame1, flame2, laavuFireLight);
  laavu.add(pitStones);

  root.add(laavu);

  // Colliders & Interactables for Laavu
  colliders.push(
    { type: 'aabb', minX: lx - halfW - 0.16, maxX: lx + halfW + 0.16, minZ: lz - 0.1, maxZ: lz + zBack + 0.22, active: true },
    { type: 'circle', x: lx, z: lz + pitZ, r: 0.58 }
  );

  let laavuHeat = 0.65;
  const laavuFireWorld = new THREE.Vector3(lx, ly + pitRelY + 0.4, lz + pitZ);
  const laavuSitWorld = new THREE.Vector3(lx, ly + 0.36, lz + 0.15);

  interactables.push(
    {
      id: 'laavu-sit',
      mesh: laavuDeck,
      position: laavuSitWorld,
      maxDist: 2.8,
      getLabel: () => 'Im Laavu ausruhen',
      trigger: () => {
        if (onSitToggle) {
          onSitToggle({
            pos: [lx, ly + 1.05, lz + 0.22],
            lookAt: [-2.0, 1.8, -10.0],
          });
        }
      },
    },
    {
      id: 'laavu-fire',
      mesh: pitAsh,
      position: laavuFireWorld,
      maxDist: 2.8,
      getLabel: (carriedLogs) => (carriedLogs > 0 ? 'Holzscheit ins Rastfeuer legen' : 'Rastfeuer schüren'),
      trigger: (hand) => {
        const usedLog = hand && hand.consumeLog ? hand.consumeLog() : false;
        laavuHeat = clamp(laavuHeat + (usedLog ? 0.42 : 0.22), 0.45, 1.0);
        if (onStoke) onStoke(laavuFireWorld, usedLog);
      },
    }
  );

  // ---------------- 2. WESTERN SHORE PANORAMA LOOKOUT AT (-35.0, 8.8) ----------------
  const wx = -35.0;
  const wz = 8.8;
  const wy = groundHeight(wx, wz);
  const lookout = new THREE.Group();
  lookout.position.set(wx, wy, wz);
  lookout.rotation.y = -1.35; // Faces E/NE toward Mökki, bay, and fells

  const benchLog = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 1.75, 10), [logMat, logEndMat, logEndMat]);
  benchLog.rotation.z = Math.PI / 2;
  benchLog.position.y = 0.36;
  benchLog.castShadow = true;
  benchLog.receiveShadow = true;
  const benchSnow = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.024, 0.16), snowMat);
  benchSnow.position.set(0, 0.52, 0.02);
  for (const bx of [-0.62, 0.62]) {
    const chock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 8), logMat);
    chock.position.set(bx, 0.13, 0);
    lookout.add(chock);
  }
  lookout.add(benchLog, benchSnow);

  // Tall lantern post beside lookout bench
  const postGroup = new THREE.Group();
  postGroup.position.set(1.25, 0, 0.15);
  const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 2.25, 8), logMat);
  lPole.position.y = 1.12;
  lPole.castShadow = true;
  const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), logMat);
  lArm.position.set(-0.18, 2.16, 0);
  const westLantern = createStormLantern('#ffa64c', 3.4, 13.5);
  westLantern.group.position.set(-0.34, 1.85, 0);
  postGroup.add(lPole, lArm, westLantern.group);
  lookout.add(postGroup);

  root.add(lookout);

  colliders.push(
    { type: 'circle', x: wx, z: wz, r: 0.65 },
    { type: 'circle', x: wx + 1.05, z: wz + 0.72, r: 0.22 }
  );
  interactables.push({
    id: 'west-lookout-sit',
    mesh: benchLog,
    position: new THREE.Vector3(wx, wy + 0.42, wz),
    maxDist: 2.7,
    getLabel: () => 'Aussicht genießen',
    trigger: () => {
      if (onSitToggle) {
        onSitToggle({
          pos: [wx, wy + 1.15, wz],
          lookAt: [-4.0, 1.6, 2.0],
        });
      }
    },
  });

  // ---------------- 3. FINNISH WOODEN TRAIL SIGNPOST AT (-4.8, 16.2) ----------------
  const sx = -4.8;
  const sz = 16.2;
  const sy = groundHeight(sx, sz);
  const signpost = new THREE.Group();
  signpost.position.set(sx, sy, sz);

  const mainPost = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.88, 0.13), benchMat);
  mainPost.position.y = 0.94;
  mainPost.castShadow = true;
  const capSnow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.16), snowMat);
  capSnow.position.y = 1.90;
  signpost.add(mainPost, capSnow);

  const arrowSpecs = [
    { y: 1.62, rotY: 2.09, len: 0.58 }, // Points toward Mökki / shore (-7.5, 11.5)
    { y: 1.40, rotY: -1.68, len: 0.64 }, // Points uphill south toward Laavu (-8.0, 44.0)
    { y: 1.18, rotY: 2.90, len: 0.60 }, // Points west toward Lookout (-35.0, 8.8)
  ];
  for (const ar of arrowSpecs) {
    const board = new THREE.Group();
    board.position.y = ar.y;
    board.rotation.y = ar.rotY;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(ar.len, 0.13, 0.028), signMat);
    plank.position.set(ar.len * 0.42, 0, 0);
    plank.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 4), signMat);
    tip.rotation.z = -Math.PI / 2;
    tip.scale.set(1.0, 1.0, 0.22);
    tip.position.set(ar.len * 0.92 + 0.05, 0, 0);
    const arrowSnow = new THREE.Mesh(new THREE.BoxGeometry(ar.len * 0.85, 0.018, 0.026), snowMat);
    arrowSnow.position.set(ar.len * 0.42, 0.072, 0);
    board.add(plank, tip, arrowSnow);
    signpost.add(board);
  }
  root.add(signpost);
  colliders.push({ type: 'circle', x: sx, z: sz, r: 0.22 });

  scene.add(root);

  function update(time, dt) {
    laavuHeat = Math.max(0.55, laavuHeat - dt * 0.012);
    laavuFireMat.uniforms.uTime.value = time;
    laavuFireMat.uniforms.uIntensity.value = 0.7 + laavuHeat * 0.55;
    const flicker = 0.90 + 0.10 * Math.sin(time * 9.3 + 0.4) + 0.06 * Math.sin(time * 16.7);
    laavuFireLight.intensity = (4.6 + laavuHeat * 2.8) * flicker;
    laavuLantern.light.intensity = 3.2 + 0.20 * Math.sin(time * 7.8 + 0.8);
    westLantern.light.intensity = 3.3 + 0.22 * Math.sin(time * 8.4 + 2.1);
  }

  return {
    root,
    colliders,
    interactables,
    laavuFireWorld,
    update,
  };
}
