import * as THREE from 'three';
import { clamp, lerp } from './noise.js';

function resolveCircleAabb(px, pz, r, box) {
  const closestX = clamp(px, box.minX, box.maxX);
  const closestZ = clamp(pz, box.minZ, box.maxZ);
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= r * r) return [px, pz];

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    return [px + (dx / dist) * push, pz + (dz / dist) * push];
  }

  // Inside AABB: push out along shallowest axis
  const leftPen = px - box.minX;
  const rightPen = box.maxX - px;
  const topPen = pz - box.minZ;
  const botPen = box.maxZ - pz;
  const minPen = Math.min(leftPen, rightPen, topPen, botPen);
  if (minPen === leftPen) return [box.minX - r, pz];
  if (minPen === rightPen) return [box.maxX + r, pz];
  if (minPen === topPen) return [px, box.minZ - r];
  return [px, box.maxZ + r];
}

function resolveCircleCircle(px, pz, r, col) {
  const minD = r + col.r;
  const dx = px - col.x;
  const dz = pz - col.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minD * minD) return [px, pz];
  const d = Math.sqrt(Math.max(1e-8, d2));
  return [col.x + (dx / d) * minD, col.z + (dz / d) * minD];
}

export function createWalker(canvas, camera, {
  groundHeight,
  surfaceType,
  colliders = [],
  floorZones = [],
  spawn = [-1.0, 14.5],
  lookAtTarget = [0.2, 1.8, 0.0],
  onFootfall,
  onJump,
  onLand,
  onMoveStart,
} = {}) {
  const playerRadius = 0.28;
  const eyeHeight = 1.62;

  let posX = spawn[0];
  let posZ = spawn[1];
  let posY = groundHeight(posX, posZ);

  // Compute initial yaw & pitch from spawn -> lookAtTarget
  const initDx = lookAtTarget[0] - posX;
  const initDy = lookAtTarget[1] - (posY + eyeHeight);
  const initDz = lookAtTarget[2] - posZ;
  let yaw = Math.atan2(-initDx, -initDz);
  let pitch = clamp(Math.atan2(initDy, Math.hypot(initDx, initDz)), -1.35, 1.35);

  let velX = 0;
  let velZ = 0;
  let strideAccum = 0;
  let leftFoot = true;
  let bobPhase = 0;
  let hasMoved = false;
  let jumpOffset = 0;
  let jumpVel = 0;
  let isGrounded = true;
  let landingDip = 0;

  // Seated contemplation state (e.g. dock bench)
  let seated = false;
  let seatSavePos = null;
  let seatCamPos = new THREE.Vector3();
  let seatTargetYaw = 0;
  let seatTargetPitch = 0;

  const keys = new Set();
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let touchLookId = null;
  let touchMoveId = null;
  let touchMoveOrigin = { x: 0, y: 0 };
  let touchMoveDelta = { x: 0, y: 0 };

  function notifyMoved() {
    if (!hasMoved) {
      hasMoved = true;
      if (onMoveStart) onMoveStart();
    }
  }

  function applyRotation(dx, dy) {
    yaw -= dx * 0.0022;
    pitch = clamp(pitch - dy * 0.0022, -1.38, 1.38);
  }

  canvas.addEventListener('click', () => {
    notifyMoved();
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch {}
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      applyRotation(e.movementX, e.movementY);
    } else if (dragging) {
      applyRotation(e.clientX - lastMouseX, e.clientY - lastMouseY);
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    dragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      notifyMoved();
      if (seated) standUp();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      notifyMoved();
      if (seated) {
        standUp();
      } else if (!held && isGrounded) {
        jumpVel = 4.65;
        isGrounded = false;
        if (onJump) {
          const fl = sampleFloor(posX, posZ);
          onJump(surfaceType(posX, posZ, fl.zone), posX, posY, posZ, yaw);
        }
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    dragging = false;
  });

  canvas.addEventListener('touchstart', (e) => {
    notifyMoved();
    for (const t of e.changedTouches) {
      if (t.clientX < window.innerWidth * 0.45 && touchMoveId === null) {
        touchMoveId = t.identifier;
        touchMoveOrigin = { x: t.clientX, y: t.clientY };
        touchMoveDelta = { x: 0, y: 0 };
      } else if (touchLookId === null) {
        touchLookId = t.identifier;
        lastMouseX = t.clientX;
        lastMouseY = t.clientY;
      }
    }
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchMoveId) {
        touchMoveDelta.x = clamp((t.clientX - touchMoveOrigin.x) / 48, -1, 1);
        touchMoveDelta.y = clamp((t.clientY - touchMoveOrigin.y) / 48, -1, 1);
      } else if (t.identifier === touchLookId) {
        applyRotation((t.clientX - lastMouseX) * 1.4, (t.clientY - lastMouseY) * 1.4);
        lastMouseX = t.clientX;
        lastMouseY = t.clientY;
      }
    }
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchMoveId) {
        touchMoveId = null;
        touchMoveDelta = { x: 0, y: 0 };
      } else if (t.identifier === touchLookId) {
        touchLookId = null;
      }
    }
  });

  function findFloorZone(x, z) {
    let best = null;
    let bestY = -Infinity;
    for (let i = 0; i < floorZones.length; i++) {
      const f = floorZones[i];
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
        const fy = typeof f.y === 'function' ? f.y(x, z) : f.y;
        if (fy > bestY) {
          bestY = fy;
          best = { name: f.name, y: fy };
        }
      }
    }
    return best;
  }

  function sampleFloor(x, z) {
    const zone = findFloorZone(x, z);
    const gh = groundHeight(x, z);
    if (zone && zone.y >= gh - 0.15) {
      return { y: zone.y, zone: zone.name };
    }
    return { y: gh, zone: null };
  }

  function resolvePosition(nx, nz, prevX, prevZ) {
    let rx = clamp(nx, -72, 72);
    let rz = clamp(nz, -16, 68);

    // Prevent stepping off shore into deep water unless on dock or stairs
    const zone = findFloorZone(rx, rz);
    if (!zone && groundHeight(rx, rz) < -0.12) {
      // Slide along shoreline by testing axis moves separately
      const zX = findFloorZone(rx, prevZ);
      const canX = zX || groundHeight(rx, prevZ) >= -0.12;
      const zZ = findFloorZone(prevX, rz);
      const canZ = zZ || groundHeight(prevX, rz) >= -0.12;
      if (canX && !canZ) rz = prevZ;
      else if (canZ && !canX) rx = prevX;
      else {
        rx = prevX;
        rz = prevZ;
      }
    }

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.active === false) continue;
        if (c.type === 'aabb') {
          [rx, rz] = resolveCircleAabb(rx, rz, playerRadius, c);
        } else if (c.type === 'circle') {
          [rx, rz] = resolveCircleCircle(rx, rz, playerRadius, c);
        }
      }
    }
    return [rx, rz];
  }

  function sit(spec) {
    if (seated) {
      standUp();
      return false;
    }
    seated = true;
    seatSavePos = { x: posX, y: posY, z: posZ };
    seatCamPos.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    const dx = spec.lookAt[0] - seatCamPos.x;
    const dy = spec.lookAt[1] - seatCamPos.y;
    const dz = spec.lookAt[2] - seatCamPos.z;
    seatTargetYaw = Math.atan2(-dx, -dz);
    seatTargetPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.1, 1.1);
    yaw = seatTargetYaw;
    pitch = seatTargetPitch;
    velX = velZ = 0;
    jumpOffset = 0;
    jumpVel = 0;
    isGrounded = true;
    landingDip = 0;
    return true;
  }

  function standUp() {
    if (!seated) return;
    seated = false;
    if (seatSavePos) {
      posX = seatSavePos.x;
      posY = seatSavePos.y;
      posZ = seatSavePos.z;
    }
  }

  let held = false;
  let lastSpeed = 0;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function update(dt) {
    if (held) {
      lastSpeed = 0;
      return;
    }

    if (seated) {
      camera.position.lerp(seatCamPos, Math.min(1, dt * 5.0));
      euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      return;
    }

    let forwardInput = 0;
    let strafeInput = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) forwardInput += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forwardInput -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) strafeInput += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) strafeInput -= 1;

    forwardInput -= touchMoveDelta.y;
    strafeInput += touchMoveDelta.x;

    const len = Math.hypot(forwardInput, strafeInput);
    if (len > 1) {
      forwardInput /= len;
      strafeInput /= len;
    }

    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const maxSpeed = sprint ? 4.2 : 2.35;

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const targetVx = (fwdX * forwardInput + rightX * strafeInput) * maxSpeed;
    const targetVz = (fwdZ * forwardInput + rightZ * strafeInput) * maxSpeed;

    const accel = len > 0.05 ? 11.0 : 12.5;
    velX = lerp(velX, targetVx, Math.min(1, dt * accel));
    velZ = lerp(velZ, targetVz, Math.min(1, dt * accel));

    const prevX = posX;
    const prevZ = posZ;
    const [nx, nz] = resolvePosition(posX + velX * dt, posZ + velZ * dt, prevX, prevZ);
    const movedDist = Math.hypot(nx - posX, nz - posZ);
    posX = nx;
    posZ = nz;

    const floor = sampleFloor(posX, posZ);
    posY = lerp(posY, floor.y, Math.min(1, dt * 14.0));

    if (!isGrounded) {
      jumpVel -= 13.2 * dt;
      jumpOffset += jumpVel * dt;
      if (jumpOffset <= 0) {
        jumpOffset = 0;
        jumpVel = 0;
        isGrounded = true;
        landingDip = -0.11;
        if (onLand) {
          onLand(surfaceType(posX, posZ, floor.zone), posX, posY, posZ, yaw);
        }
      }
    }
    landingDip = lerp(landingDip, 0, Math.min(1, dt * 11.0));

    const speed = movedDist / Math.max(1e-4, dt);
    lastSpeed = speed;
    if (isGrounded && speed > 0.25) {
      bobPhase += movedDist * 3.1;
      strideAccum += movedDist;
      const stepLen = sprint ? 0.92 : 0.72;
      if (strideAccum >= stepLen) {
        strideAccum -= stepLen;
        leftFoot = !leftFoot;
        if (onFootfall) {
          const surf = surfaceType(posX, posZ, floor.zone);
          onFootfall(surf, posX, posY, posZ, yaw, leftFoot);
        }
      }
    }

    const bobY = isGrounded ? Math.sin(bobPhase) * Math.min(0.038, speed * 0.011) : 0;
    camera.position.set(posX, posY + eyeHeight + bobY + jumpOffset + landingDip, posZ);
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  // Set initial camera orientation immediately
  const startFloor = sampleFloor(posX, posZ);
  posY = startFloor.y;
  camera.position.set(posX, posY + eyeHeight, posZ);
  euler.set(pitch, yaw, 0, 'YXZ');
  camera.quaternion.setFromEuler(euler);

  return {
    get position() {
      return camera.position;
    },
    get isSeated() {
      return seated;
    },
    get speed() {
      return lastSpeed;
    },
    keys,
    getLookAngles: () => ({ yaw, pitch }),
    setLookAngles(newYaw, newPitch) {
      yaw = newYaw;
      pitch = clamp(newPitch, -1.38, 1.38);
    },
    teleport(x, z) {
      posX = x;
      posZ = z;
      const fl = sampleFloor(posX, posZ);
      posY = fl.y;
      velX = velZ = 0;
      jumpOffset = 0;
      jumpVel = 0;
      isGrounded = true;
      landingDip = 0;
    },
    sit,
    standUp,
    hold() {
      held = true;
    },
    release() {
      held = false;
    },
    update,
  };
}
