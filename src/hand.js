import * as THREE from 'three';
import { clamp, lerp } from './noise.js';
import { createStormLantern } from './mokki.js';

export function buildHandSystem(scene, camera, textures) {
  const handGroup = new THREE.Group();
  handGroup.name = 'first-person-hand';
  camera.add(handGroup);

  // ---------------- 1. CARRIED SPLIT BIRCH LOGS (LOWER RIGHT) ----------------
  const logBundle = new THREE.Group();
  logBundle.position.set(0.32, -0.30, -0.44);
  logBundle.rotation.set(0.24, -0.45, 0.14);

  const barkMat = new THREE.MeshStandardMaterial({ map: textures.birchBark, roughness: 0.86 });
  const endMat = new THREE.MeshStandardMaterial({ map: textures.logEnd.map, roughness: 0.82 });
  const splitMat = new THREE.MeshStandardMaterial({ color: '#e6caa2', roughness: 0.74, side: THREE.DoubleSide });

  const carriedMeshes = [];
  const halfGeo = new THREE.CylinderGeometry(0.055, 0.058, 0.34, 8, 1, false, 0, Math.PI);
  const faceGeo = new THREE.PlaneGeometry(0.11, 0.34);
  faceGeo.rotateY(Math.PI / 2);

  const slots = [
    [0, 0, 0, 0.1],
    [-0.08, 0.05, 0.04, -0.15],
    [0.04, 0.09, -0.03, 0.25],
  ];
  for (const [sx, sy, sz, rot] of slots) {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(halfGeo, [barkMat, endMat, endMat]);
    const inner = new THREE.Mesh(faceGeo, splitMat);
    g.add(outer, inner);
    g.rotation.set(Math.PI / 2, rot, 0.2);
    g.position.set(sx, sy, sz);
    g.visible = false;
    logBundle.add(g);
    carriedMeshes.push(g);
  }
  handGroup.add(logBundle);

  // ---------------- 2. HANDHELD STORM LANTERN (LOWER LEFT, KEY L) ----------------
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(-0.34, -0.58, -0.48);
  const lanternObj = createStormLantern('#ffaa52', 2.6, 10.5);
  lanternObj.group.scale.setScalar(0.82);
  lanternPivot.add(lanternObj.group);
  handGroup.add(lanternPivot);

  // ---------------- 2B. HANDHELD STEAMING KUKSA COFFEE MUG ----------------
  const kuksaPivot = new THREE.Group();
  kuksaPivot.position.set(0.22, -0.28, -0.39);
  const kuksaWoodMat = new THREE.MeshStandardMaterial({
    map: textures.woodInterior.map,
    color: '#9c6a3e',
    roughness: 0.62,
  });
  const kuksaCup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.062, 12), kuksaWoodMat);
  const kuksaHandle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 6, 10), kuksaWoodMat);
  kuksaHandle.position.set(0.052, 0.005, 0);
  const coffeeSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.038, 12),
    new THREE.MeshStandardMaterial({ color: '#1b100a', roughness: 0.14, metalness: 0.12 })
  );
  coffeeSurface.rotation.x = -Math.PI / 2;
  coffeeSurface.position.y = 0.028;

  const cupSteamSprites = [];
  for (let i = 0; i < 2; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.particle,
        color: '#f2f6fa',
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    sp.scale.setScalar(0.055);
    sp.position.set((i - 0.5) * 0.014, 0.065 + i * 0.035, 0);
    kuksaPivot.add(sp);
    cupSteamSprites.push(sp);
  }
  kuksaPivot.add(kuksaCup, kuksaHandle, coffeeSurface);
  kuksaPivot.visible = false;
  handGroup.add(kuksaPivot);

  let carriedLogs = 0;
  let lanternOn = false;
  let lanternLift = 0;
  let visible = true;
  let coffeeSips = 0;
  let sipTimer = -1;

  // ---------------- 3. VISIBLE COLD BREATH IN WINTER AIR ----------------
  const breathPool = [];
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.particle,
      color: '#e5eef6',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    scene.add(sp);
    breathPool.push({
      sprite: sp,
      active: false,
      age: 0,
      life: 1.4,
      vel: new THREE.Vector3(),
    });
  }

  let breathTimer = 1.6;
  const fwdVec = new THREE.Vector3();
  const spawnPos = new THREE.Vector3();

  function spawnBreath() {
    for (let i = 0; i < breathPool.length; i++) {
      const b = breathPool[i];
      if (!b.active) {
        b.active = true;
        b.age = 0;
        b.life = 1.35 + Math.random() * 0.3;
        camera.getWorldDirection(fwdVec);
        spawnPos.copy(camera.position).addScaledVector(fwdVec, 0.38);
        spawnPos.y -= 0.14;
        b.sprite.position.copy(spawnPos);
        b.sprite.scale.setScalar(0.11);
        b.vel.copy(fwdVec).multiplyScalar(0.42);
        b.vel.y += 0.14;
        b.vel.x += (Math.random() - 0.5) * 0.08;
        b.sprite.visible = true;
        return;
      }
    }
  }

  function addLog() {
    if (carriedLogs >= 3) return false;
    carriedLogs++;
    carriedMeshes.forEach((m, i) => {
      m.visible = i < carriedLogs;
    });
    return true;
  }

  function consumeLog() {
    if (carriedLogs <= 0) return false;
    carriedLogs--;
    carriedMeshes.forEach((m, i) => {
      m.visible = i < carriedLogs;
    });
    return true;
  }

  function toggleLantern() {
    lanternOn = !lanternOn;
    return lanternOn;
  }

  function giveCoffee() {
    coffeeSips = 3;
    sipTimer = -1;
    coffeeSurface.visible = true;
    return true;
  }

  function sipCoffee() {
    if (coffeeSips <= 0 || sipTimer >= 0) return false;
    sipTimer = 0;
    return true;
  }

  function setVisible(v) {
    visible = Boolean(v);
    handGroup.visible = visible;
    lanternObj.light.intensity = visible && lanternOn ? 2.6 * lanternLift : 0;
  }

  function update(time, dt, isInside, walkSpeed) {
    lanternLift = lerp(lanternLift, lanternOn ? 1 : 0, Math.min(1, dt * 6.5));
    const swayX = Math.sin(time * 2.2) * 0.012 + Math.sin(time * 6.5) * Math.min(0.018, walkSpeed * 0.005);
    const swayY = Math.cos(time * 4.4) * Math.min(0.02, walkSpeed * 0.006);

    lanternPivot.position.set(-0.32 + swayX * 0.8, lerp(-0.62, -0.25, lanternLift) + swayY, -0.48);
    lanternPivot.rotation.set(0.08 * (1 - lanternLift), 0, swayX * 1.4);
    lanternPivot.visible = visible && lanternLift > 0.02;
    lanternObj.light.intensity = visible ? 2.8 * lanternLift * (0.94 + 0.06 * Math.sin(time * 9.0)) : 0;

    logBundle.position.set(0.32 + swayX, -0.30 + swayY, -0.44);
    logBundle.visible = visible && carriedLogs > 0;

    // Kuksa coffee mug lift/sip animation & rising cup steam
    if (sipTimer >= 0) {
      sipTimer += dt;
      if (sipTimer >= 1.15) {
        sipTimer = -1;
        coffeeSips = Math.max(0, coffeeSips - 1);
      }
    }
    const sipT = sipTimer >= 0 ? Math.sin((sipTimer / 1.15) * Math.PI) : 0;
    kuksaPivot.visible = visible && coffeeSips > 0;
    if (kuksaPivot.visible) {
      const baseX = carriedLogs > 0 ? 0.14 : 0.22;
      kuksaPivot.position.set(
        lerp(baseX + swayX * 0.7, 0.04, sipT),
        lerp(-0.27 + swayY, -0.10, sipT),
        lerp(-0.39, -0.24, sipT)
      );
      kuksaPivot.rotation.set(sipT * 0.58, 0.25 * (1 - sipT), -sipT * 0.18);
      for (let i = 0; i < cupSteamSprites.length; i++) {
        const sp = cupSteamSprites[i];
        const phase = (time * 0.9 + i * 0.5) % 1;
        sp.position.y = 0.045 + phase * 0.11;
        sp.position.x = Math.sin(time * 2.5 + i * 2.0) * 0.014;
        sp.scale.setScalar(lerp(0.04, 0.095, phase));
        sp.material.opacity = Math.sin(phase * Math.PI) * 0.28 * (1 - sipT * 0.6);
      }
    }

    // Cold breath outdoors only (hidden inside warm cabins or during cinema/review mode)
    if (visible && !isInside) {
      breathTimer -= dt;
      if (breathTimer <= 0) {
        breathTimer = 3.2 + Math.random() * 0.7;
        spawnBreath();
      }
    }

    for (let i = 0; i < breathPool.length; i++) {
      const b = breathPool[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        b.sprite.visible = false;
        continue;
      }
      const t = b.age / b.life;
      b.sprite.position.addScaledVector(b.vel, dt);
      b.vel.multiplyScalar(1 - dt * 1.1);
      b.sprite.scale.setScalar(lerp(0.10, 0.38, Math.pow(t, 0.75)));
      const fadeIn = clamp(t / 0.16, 0, 1);
      const fadeOut = 1 - clamp((t - 0.35) / 0.65, 0, 1);
      b.sprite.material.opacity = 0.16 * fadeIn * fadeOut;
    }
  }

  return {
    addLog,
    consumeLog,
    getCarriedLogs: () => carriedLogs,
    toggleLantern,
    giveCoffee,
    sipCoffee,
    get hasCoffee() {
      return coffeeSips > 0;
    },
    get isLanternOn() {
      return lanternOn;
    },
    setVisible,
    update,
  };
}
