import * as THREE from 'three';
import { clamp, lerp } from './noise.js';

export function buildParticles(scene, textures, { mokkiChimney, saunaChimney, campfireFire, campfireKettle } = {}) {
  const group = new THREE.Group();
  group.name = 'particles';

  // ---------------- 1. AMBIENT ARCTIC SNOWFALL ----------------
  const snowCount = 1800;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSeeds = new Float32Array(snowCount * 2);
  const boxW = 38;
  const boxH = 18;

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * boxW;
    snowPositions[i * 3 + 1] = Math.random() * boxH;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * boxW;
    snowSeeds[i * 2] = Math.random() * Math.PI * 2;
    snowSeeds[i * 2 + 1] = 0.65 + Math.random() * 0.7;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: textures.particle,
    color: '#e8f1fa',
    size: 0.11,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  group.add(snowPoints);

  // ---------------- 2. CHIMNEY SMOKE & SAUNA LÖYLY STEAM ----------------
  const smokePool = [];
  for (let i = 0; i < 44; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.particle,
      color: '#cfd9e3',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    smokePool.push({
      sprite: sp,
      active: false,
      age: 0,
      life: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.3,
      endScale: 1.5,
      maxOpacity: 0.25,
    });
  }

  function spawnPuff(origin, opts = {}) {
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = opts.life ?? 3.6;
        p.vx = opts.vx ?? 0.32 + (Math.random() - 0.5) * 0.12;
        p.vy = opts.vy ?? 0.55 + Math.random() * 0.2;
        p.vz = opts.vz ?? 0.14 + (Math.random() - 0.5) * 0.1;
        p.startScale = opts.startScale ?? 0.32;
        p.endScale = opts.endScale ?? 1.65;
        p.maxOpacity = opts.maxOpacity ?? 0.22;
        p.sprite.material.color.set(opts.color ?? '#cfd8e2');
        p.sprite.position.set(
          origin.x + (Math.random() - 0.5) * (opts.spread ?? 0.14),
          origin.y,
          origin.z + (Math.random() - 0.5) * (opts.spread ?? 0.14)
        );
        p.sprite.scale.setScalar(p.startScale);
        p.sprite.visible = true;
        return;
      }
    }
  }

  const steamPool = [];
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.particle,
      color: '#f2f6fa',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    steamPool.push({
      sprite: sp,
      active: false,
      age: 0,
      life: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.25,
      endScale: 1.4,
      maxOpacity: 0.42,
    });
  }

  function burstSteam(origin, heat = 0.7) {
    const count = Math.round(14 + heat * 12);
    let spawned = 0;
    for (let i = 0; i < steamPool.length && spawned < count; i++) {
      const p = steamPool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = 2.4 + Math.random() * 1.8;
        const a = Math.random() * Math.PI * 2;
        const rad = Math.random() * 0.42;
        p.vx = Math.cos(a) * rad;
        p.vy = 0.62 + Math.random() * 0.55;
        p.vz = Math.sin(a) * rad;
        p.startScale = 0.22 + Math.random() * 0.15;
        p.endScale = 1.25 + Math.random() * 0.65;
        p.maxOpacity = 0.26 + heat * 0.18;
        p.sprite.position.set(
          origin.x + (Math.random() - 0.5) * 0.26,
          origin.y + 0.06,
          origin.z + (Math.random() - 0.5) * 0.26
        );
        p.sprite.scale.setScalar(p.startScale);
        p.sprite.visible = true;
        spawned++;
      }
    }
  }

  // ---------------- 2B. CAMPFIRE EMBER SPARKS ----------------
  const sparkPool = [];
  for (let i = 0; i < 28; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.particle,
      color: i % 2 === 0 ? '#ffb14a' : '#ff6822',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    sparkPool.push({
      sprite: sp,
      active: false,
      age: 0,
      life: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.04,
      endScale: 0.015,
      maxOpacity: 0.9,
    });
  }

  function burstSparks(origin, count = 12) {
    let spawned = 0;
    for (let i = 0; i < sparkPool.length && spawned < count; i++) {
      const p = sparkPool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = 1.1 + Math.random() * 1.1;
        p.vx = (Math.random() - 0.5) * 0.65;
        p.vy = 0.85 + Math.random() * 1.05;
        p.vz = (Math.random() - 0.5) * 0.65;
        p.startScale = 0.035 + Math.random() * 0.025;
        p.endScale = 0.01;
        p.maxOpacity = 0.95;
        p.sprite.position.set(
          origin.x + (Math.random() - 0.5) * 0.25,
          origin.y + 0.05,
          origin.z + (Math.random() - 0.5) * 0.25
        );
        p.sprite.scale.setScalar(p.startScale);
        p.sprite.visible = true;
        spawned++;
      }
    }
  }

  // ---------------- 2C. SNOW POWDER BURSTS & POOLED 3D SNOWBALL PROJECTILES ----------------
  const snowBurstPool = [];
  for (let i = 0; i < 36; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.particle,
      color: '#edf5fc',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    snowBurstPool.push({
      sprite: sp,
      active: false,
      age: 0,
      life: 0.7,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.12,
      endScale: 0.42,
      maxOpacity: 0.65,
    });
  }

  function burstSnowPuff(origin, count = 14) {
    let spawned = 0;
    for (let i = 0; i < snowBurstPool.length && spawned < count; i++) {
      const p = snowBurstPool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = 0.55 + Math.random() * 0.45;
        const a = Math.random() * Math.PI * 2;
        const spd = 0.65 + Math.random() * 1.45;
        p.vx = Math.cos(a) * spd;
        p.vy = 1.2 + Math.random() * 1.5;
        p.vz = Math.sin(a) * spd;
        p.startScale = 0.08 + Math.random() * 0.07;
        p.endScale = 0.34 + Math.random() * 0.24;
        p.maxOpacity = 0.55 + Math.random() * 0.25;
        p.sprite.position.set(origin.x, origin.y + 0.04, origin.z);
        p.sprite.scale.setScalar(p.startScale);
        p.sprite.visible = true;
        spawned++;
      }
    }
  }

  const snowballGeo = new THREE.SphereGeometry(0.055, 8, 7);
  const snowballMat = new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.88 });
  const snowballPool = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(snowballGeo, snowballMat);
    mesh.castShadow = true;
    mesh.visible = false;
    group.add(mesh);
    snowballPool.push({
      mesh,
      active: false,
      age: 0,
      vel: new THREE.Vector3(),
      groundHeight: null,
      onImpact: null,
    });
  }

  function throwSnowball(origin, dir, groundHeight, onImpact) {
    const slot = snowballPool.find((b) => !b.active);
    if (!slot) return false;
    slot.active = true;
    slot.age = 0;
    slot.groundHeight = groundHeight;
    slot.onImpact = onImpact;
    slot.mesh.position.copy(origin).addScaledVector(dir, 0.45);
    slot.mesh.position.y -= 0.08;
    slot.vel.copy(dir).multiplyScalar(14.5);
    slot.vel.y += 2.2;
    slot.mesh.visible = true;
    return true;
  }

  scene.add(group);

  let smokeTimer = 0;
  let sparkTimer = 0;

  function updatePool(pool, dt, gravityLift = 0) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += (p.vy + gravityLift) * dt;
      p.sprite.position.z += p.vz * dt;
      p.vy *= 1 - dt * 0.22;

      const s = lerp(p.startScale, p.endScale, Math.pow(t, 0.72));
      p.sprite.scale.setScalar(s);

      const fadeIn = clamp(t / 0.14, 0, 1);
      const fadeOut = 1 - Math.pow(clamp((t - 0.25) / 0.75, 0, 1), 1.4);
      p.sprite.material.opacity = p.maxOpacity * fadeIn * fadeOut;
    }
  }

  function update(camera, time, dt, stormIntensity = 0) {
    // Update snowfall wrapping cleanly around camera (slanted & faster during blizzard)
    const pos = snowGeo.attributes.position;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const halfW = boxW * 0.5;
    const halfH = boxH * 0.5;

    const windX = 0.28 + stormIntensity * 4.4;
    const windZ = 0.12 + stormIntensity * 1.65;
    const fallMult = 1.0 + stormIntensity * 1.55;
    snowMat.opacity = 0.62 + stormIntensity * 0.26;
    snowMat.size = 0.11 + stormIntensity * 0.04;

    for (let i = 0; i < snowCount; i++) {
      const i3 = i * 3;
      const phase = snowSeeds[i * 2];
      const speed = snowSeeds[i * 2 + 1];

      let x = snowPositions[i3] + (windX + Math.sin(time * 0.7 + phase) * (0.24 + stormIntensity * 0.65)) * dt;
      let y = snowPositions[i3 + 1] - 0.82 * speed * fallMult * dt;
      let z = snowPositions[i3 + 2] + (windZ + Math.cos(time * 0.6 + phase) * (0.18 + stormIntensity * 0.45)) * dt;

      if (x - cx > halfW) x -= boxW;
      else if (x - cx < -halfW) x += boxW;
      if (z - cz > halfW) z -= boxW;
      else if (z - cz < -halfW) z += boxW;
      if (y < Math.max(0.08, cy - 4)) y += boxH;
      else if (y - cy > halfH + 4) y -= boxH;

      // Keep snowfall outside solid Mökki & Sauna roofs
      const inMokki = x > -10.4 && x < -4.6 && z > 8.1 && z < 14.0 && y < 5.5;
      const inSauna = x > 4.1 && x < 8.3 && z > 1.7 && z < 6.1 && y < 4.2;
      if (inMokki || inSauna) {
        y += 5.0;
      }

      snowPositions[i3] = x;
      snowPositions[i3 + 1] = y;
      snowPositions[i3 + 2] = z;
    }
    pos.needsUpdate = true;

    // Emit gentle chimney smoke & coffee kettle steam
    smokeTimer += dt;
    if (smokeTimer >= 0.24) {
      smokeTimer = 0;
      if (mokkiChimney) {
        spawnPuff(mokkiChimney, { life: 4.4, maxOpacity: 0.22, endScale: 2.1, vy: 0.62 });
      }
      if (saunaChimney) {
        spawnPuff(saunaChimney, { life: 3.6, maxOpacity: 0.18, endScale: 1.5, vy: 0.52, startScale: 0.22 });
      }
      if (campfireKettle) {
        spawnPuff(campfireKettle, { life: 1.8, maxOpacity: 0.14, startScale: 0.08, endScale: 0.42, vy: 0.34, vx: 0.06, vz: 0.02, spread: 0.04 });
      }
    }

    if (campfireFire) {
      sparkTimer -= dt;
      if (sparkTimer <= 0) {
        sparkTimer = 0.22 + Math.random() * 0.28;
        burstSparks(campfireFire, 1);
      }
    }

    for (const b of snowballPool) {
      if (!b.active) continue;
      b.age += dt;
      b.vel.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const gh = b.groundHeight ? b.groundHeight(b.mesh.position.x, b.mesh.position.z) : 0;
      const isOverWater = gh < -0.02;
      const hitFloor = isOverWater ? 0.02 : gh + 0.04;
      if (b.mesh.position.y <= hitFloor || b.age > 4.2) {
        b.active = false;
        b.mesh.visible = false;
        const hitPos = b.mesh.position.clone();
        hitPos.y = Math.max(0.02, hitFloor);
        burstSnowPuff(hitPos, isOverWater ? 10 : 16);
        if (b.onImpact && b.age <= 4.2) b.onImpact(hitPos, isOverWater);
      }
    }

    updatePool(smokePool, dt, 0.04);
    updatePool(steamPool, dt, -0.14);
    updatePool(sparkPool, dt, 0.25);
    updatePool(snowBurstPool, dt, -3.4);
  }

  return {
    burstSteam,
    burstSparks,
    burstSnowPuff,
    throwSnowball,
    update,
  };
}
