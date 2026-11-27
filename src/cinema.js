import * as THREE from 'three';

const shots = [
  {
    duration: 9.5,
    fromPos: new THREE.Vector3(-4.5, 2.2, -13.5),
    toPos: new THREE.Vector3(6.8, 3.4, -11.5),
    fromLook: new THREE.Vector3(-3.0, 1.9, 7.5),
    toLook: new THREE.Vector3(-1.5, 2.1, 8.2),
  },
  {
    duration: 9.0,
    fromPos: new THREE.Vector3(1.2, 2.1, 2.2),
    toPos: new THREE.Vector3(-6.2, 2.5, 6.2),
    fromLook: new THREE.Vector3(-5.0, 1.8, 6.8),
    toLook: new THREE.Vector3(-7.4, 2.3, 10.6),
  },
  {
    duration: 8.5,
    fromPos: new THREE.Vector3(-2.6, 2.4, 13.8),
    toPos: new THREE.Vector3(3.4, 2.2, 7.6),
    fromLook: new THREE.Vector3(1.2, 1.8, 8.8),
    toLook: new THREE.Vector3(6.2, 1.9, 3.8),
  },
  {
    duration: 9.5,
    fromPos: new THREE.Vector3(5.6, 1.6, 1.4),
    toPos: new THREE.Vector3(3.6, 1.9, -11.2),
    fromLook: new THREE.Vector3(1.8, 0.8, -8.5),
    toLook: new THREE.Vector3(-2.0, 4.0, -36.0),
  },
];

export function createCinemaMode({ onStateChange } = {}) {
  let active = false;
  let shotIndex = 0;
  let shotTime = 0;

  const curPos = new THREE.Vector3();
  const curLook = new THREE.Vector3();

  function start() {
    if (active) return;
    active = true;
    shotIndex = 0;
    shotTime = 0;
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    if (onStateChange) onStateChange(true);
  }

  function stop() {
    if (!active) return;
    active = false;
    if (onStateChange) onStateChange(false);
  }

  function toggle() {
    if (active) stop();
    else start();
    return active;
  }

  function update(dt, camera) {
    if (!active) return;
    shotTime += dt;
    let s = shots[shotIndex];
    if (shotTime >= s.duration) {
      shotTime = 0;
      shotIndex = (shotIndex + 1) % shots.length;
      s = shots[shotIndex];
    }

    const u = Math.min(1, shotTime / s.duration);
    // Smooth sine-in-out ease
    const k = u * u * (3 - 2 * u);

    curPos.lerpVectors(s.fromPos, s.toPos, k);
    curLook.lerpVectors(s.fromLook, s.toLook, k);
    camera.position.copy(curPos);
    camera.lookAt(curLook);
  }

  return {
    get isActive() {
      return active;
    },
    start,
    stop,
    toggle,
    update,
  };
}
