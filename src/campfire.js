import * as THREE from 'three';
import { clamp, lerp, mulberry32 } from './noise.js';
import { createFireShaderMaterial } from './mokki.js';

export function buildCampfire(scene, groundHeight, textures, { onStoke, onCoffeePour, onSitToggle } = {}) {
  const cx = -3.2;
  const cz = 4.4;
  const baseY = groundHeight(cx, cz);

  const root = new THREE.Group();
  root.name = 'campfire-nuotio';

  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.granite.map,
    bumpMap: textures.granite.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
  });
  const charredMat = new THREE.MeshStandardMaterial({
    color: '#181412',
    emissive: '#ff3b08',
    emissiveIntensity: 1.35,
    roughness: 0.94,
  });
  const logMat = new THREE.MeshStandardMaterial({
    map: textures.birchBark,
    roughness: 0.85,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    map: textures.logEnd.map,
    bumpMap: textures.logEnd.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
  });
  const poleMat = new THREE.MeshStandardMaterial({
    map: textures.logExterior.map,
    roughness: 0.88,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.86,
    bumpMap: textures.snowBump,
    bumpScale: 0.025,
  });

  // Ring of granite cobble stones nestled into the snow
  const rng = mulberry32(4141);
  const stoneCount = 13;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const rad = 0.56 + (rng() - 0.5) * 0.05;
    const sx = cx + Math.cos(a) * rad;
    const sz = cz + Math.sin(a) * rad;
    const sy = groundHeight(sx, sz);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + rng() * 0.05, 1), graniteMat);
    stone.position.set(sx, sy + 0.05, sz);
    stone.scale.set(1.25, 0.72, 1.05);
    stone.rotation.set(rng() * 0.4, a, rng() * 0.4);
    stone.castShadow = true;
    stone.receiveShadow = true;
    root.add(stone);
  }

  // Melted dark hearth pit & glowing ember bed
  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.05, 14), charredMat);
  ashBed.position.set(cx, baseY + 0.015, cz);
  ashBed.receiveShadow = true;
  root.add(ashBed);

  // Crossed burning birch logs
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.62, 8), [logMat, logEndMat, logEndMat]);
    const ang = (i * Math.PI) / 4 + 0.25;
    log.position.set(cx + Math.cos(ang) * 0.04, baseY + 0.09 + (i % 2) * 0.03, cz + Math.sin(ang) * 0.04);
    log.rotation.set(Math.PI / 2 - 0.22, ang, 0);
    log.castShadow = true;
    root.add(log);
  }

  // Animated GLSL fire planes + warm flickering PointLight
  const fireMat = createFireShaderMaterial();
  const flameA = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.72), fireMat);
  flameA.position.set(cx, baseY + 0.36, cz);
  const flameB = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.66), fireMat);
  flameB.position.set(cx, baseY + 0.34, cz);
  flameB.rotation.y = Math.PI / 2;
  root.add(flameA, flameB);

  const fireLight = new THREE.PointLight('#ff8232', 6.2, 14.5, 1.55);
  fireLight.position.set(cx, baseY + 0.62, cz);
  root.add(fireLight);

  // 3-pole wooden tripod with hanging chain and soot-blackened Nokipannu coffee kettle
  const apex = new THREE.Vector3(cx, baseY + 1.48, cz);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.45;
    const fx = cx + Math.cos(a) * 0.88;
    const fz = cz + Math.sin(a) * 0.88;
    const fy = groundHeight(fx, fz);
    const foot = new THREE.Vector3(fx, fy - 0.04, fz);
    const dir = new THREE.Vector3().subVectors(apex, foot);
    const len = dir.length() + 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, len, 7), poleMat);
    pole.position.copy(foot).lerp(apex, 0.52);
    pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    pole.castShadow = true;
    root.add(pole);
  }

  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.72, roughness: 0.48 });
  const chainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 5), ironMat);
  chainRod.position.set(cx, baseY + 1.15, cz);
  root.add(chainRod);

  const kettle = new THREE.Group();
  kettle.position.set(cx, baseY + 0.78, cz);
  const kettleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.17, 12), ironMat);
  kettleBody.castShadow = true;
  const kettleLid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.095, 0.035, 12), ironMat);
  kettleLid.position.y = 0.10;
  const kettleSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.13, 7), ironMat);
  kettleSpout.position.set(0.11, 0.02, 0);
  kettleSpout.rotation.z = -0.68;
  const kettleBail = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.007, 5, 14, Math.PI), ironMat);
  kettleBail.position.y = 0.08;
  kettle.add(kettleBody, kettleLid, kettleSpout, kettleBail);
  root.add(kettle);

  // Two snow-dusted split-log benches flanking the campfire (sittable)
  const benchSpecs = [
    { x: cx - 1.38, z: cz + 0.55, rotY: 0.42 },
    { x: cx + 1.32, z: cz + 0.72, rotY: -0.52 },
  ];
  const colliders = [{ type: 'circle', x: cx, z: cz, r: 0.68 }];
  const benchSeats = [];

  for (const b of benchSpecs) {
    const by = groundHeight(b.x, b.z);
    const bench = new THREE.Group();
    bench.position.set(b.x, by, b.z);
    bench.rotation.y = b.rotY;

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 1.48, 10), [poleMat, logEndMat, logEndMat]);
    seat.rotation.z = Math.PI / 2;
    seat.position.y = 0.34;
    seat.castShadow = true;
    seat.receiveShadow = true;

    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.024, 0.16), snowMat);
    snowTop.position.set(0, 0.49, 0.02);

    for (const lx of [-0.52, 0.52]) {
      const chock = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.24, 8), poleMat);
      chock.position.set(lx, 0.12, 0);
      bench.add(chock);
    }
    bench.add(seat, snowTop);
    root.add(bench);
    colliders.push({ type: 'circle', x: b.x, z: b.z, r: 0.52 });
    benchSeats.push({ mesh: seat, pos: new THREE.Vector3(b.x, by + 0.36, b.z), camY: by + 1.12 });
  }

  scene.add(root);

  let heat = 0.68;
  const fireWorld = new THREE.Vector3(cx, baseY + 0.42, cz);
  const kettleTop = new THREE.Vector3(cx, baseY + 0.94, cz);

  function stoke(hasLog = false) {
    heat = clamp(heat + (hasLog ? 0.38 : 0.18), 0.4, 1.0);
    if (onStoke) onStoke(fireWorld, hasLog);
  }

  const triggerMesh = ashBed;
  const interactables = [
    {
      id: 'campfire-stoke',
      mesh: triggerMesh,
      position: fireWorld,
      maxDist: 2.9,
      getLabel: (carriedLogs) => (carriedLogs > 0 ? 'Holzscheit ins Lagerfeuer legen' : 'Lagerfeuer schüren'),
      trigger: (hand) => {
        const usedLog = hand && hand.consumeLog ? hand.consumeLog() : false;
        stoke(usedLog);
      },
    },
    {
      id: 'campfire-coffee',
      mesh: kettleBody,
      extraMeshes: [kettleLid, kettleSpout],
      position: kettleTop,
      maxDist: 2.8,
      getLabel: () => 'Heißen Kaffee einschenken (Kuksa)',
      trigger: () => {
        if (onCoffeePour) onCoffeePour();
      },
    },
  ];
  benchSeats.forEach((bs, idx) => {
    interactables.push({
      id: `campfire-sit-${idx}`,
      mesh: bs.mesh,
      position: bs.pos,
      maxDist: 2.6,
      getLabel: () => 'Am Lagerfeuer sitzen',
      trigger: () => {
        if (onSitToggle) {
          onSitToggle({
            pos: [bs.pos.x, bs.camY, bs.pos.z],
            lookAt: [cx, baseY + 0.55, cz - 1.2],
          });
        }
      },
    });
  });

  function update(time, dt) {
    heat = Math.max(0.52, heat - dt * 0.015);
    fireMat.uniforms.uTime.value = time;
    fireMat.uniforms.uIntensity.value = 0.72 + heat * 0.58;

    const flicker = 0.88 + 0.12 * Math.sin(time * 9.8 + 0.5) + 0.08 * Math.sin(time * 17.4);
    fireLight.intensity = (4.8 + heat * 3.4) * flicker;
    charredMat.emissiveIntensity = 1.0 + heat * 0.85 * flicker;
    kettle.rotation.z = Math.sin(time * 0.8) * 0.025;
  }

  return {
    root,
    colliders,
    interactables,
    fireWorld,
    kettleTop,
    stoke,
    get heat() {
      return heat;
    },
    update,
  };
}
