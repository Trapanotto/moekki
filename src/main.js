import * as THREE from 'three';
import { createTextures } from './textures.js';
import { buildTerrain } from './terrain.js';
import { buildForest } from './forest.js';
import { buildShorePlants } from './shore-plants.js';
import { buildSky } from './sky.js';
import { buildLake } from './lake.js';
import { buildMokki } from './mokki.js';
import { buildSauna } from './sauna.js';
import { buildChoppingYard } from './chopping.js';
import { buildCampfire } from './campfire.js';
import { buildDock } from './dock.js';
import { buildWildlife } from './wildlife.js';
import { buildLandmarks } from './landmarks.js';
import { buildHandSystem } from './hand.js';
import { createCinemaMode } from './cinema.js';
import { buildParticles } from './particles.js';
import { createPhotographicLens } from './lens.js';
import { createWalker } from './walk.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';

const canvas = document.querySelector('#mokki');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
} catch (err) {
  const message = document.createElement('p');
  message.id = 'error';
  message.textContent = 'Dieses Erlebnis benötigt WebGL 2. Bitte Hardwarebeschleunigung im Browser aktivieren.';
  canvas.replaceWith(message);
  throw err;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.06, 1500);
scene.add(camera);

const textures = createTextures();
const ui = createUI();
const sky = buildSky(scene, renderer);
const terrain = buildTerrain(scene, textures);
const forest = buildForest(scene, terrain.groundHeight, terrain.pathMask, textures);
const shorePlants = buildShorePlants(scene, terrain.groundHeight, terrain.pathMask);
const lens = createPhotographicLens(renderer, scene, camera);

let audio = null;
let particles = null;
let walker = null;
let reviewHeld = false;

const mokki = buildMokki(scene, textures, {
  onDoorToggle: () => audio?.playDoor(),
  onFireplaceStoke: (pos) => {
    audio?.playStoke();
    particles?.burstSparks(pos, 10);
  },
  onCandleToggle: (lit) => {
    audio?.playStoke();
    ui.showToast(lit ? 'Tischkerze angezündet' : 'Tischkerze gelöscht');
  },
  onSitToggle: (seatSpec) => walker?.sit(seatSpec),
});

const sauna = buildSauna(scene, textures, {
  onDoorToggle: () => audio?.playDoor(),
  onStoke: () => audio?.playStoke(),
  onLoyly: (origin, heat) => {
    particles?.burstSteam(origin, heat);
    audio?.playLoyly(heat);
  },
  onVihta: () => {
    audio?.playVihta();
    ui.showToast('Frischer Birkenduft · Vihta');
  },
  onSitToggle: (seatSpec) => walker?.sit(seatSpec),
});

const chopping = buildChoppingYard(scene, terrain.groundHeight, textures, {
  onChopImpact: () => audio?.playChop(),
  onPickupLog: () => audio?.playWoodPickup(),
});

const campfire = buildCampfire(scene, terrain.groundHeight, textures, {
  onStoke: (pos, hasLog) => {
    audio?.playStoke();
    particles?.burstSparks(pos, hasLog ? 18 : 8);
  },
  onCoffeePour: () => {
    hand.giveCoffee();
    audio?.playPour();
    ui.showToast('Heißer Lagerfeuer-Kaffee · [F] Trinken');
  },
  onSitToggle: (seatSpec) => walker?.sit(seatSpec),
});

const dock = buildDock(scene, terrain.groundHeight, textures, {
  onSitToggle: (seatSpec) => walker?.sit(seatSpec),
  onRowToggle: (rowing, boatYaw) => {
    if (rowing) {
      walker?.hold();
      walker?.setLookAngles(boatYaw, -0.05);
      ui.showToast('Ruderboot · WASD Rudern · E Anlegen');
    }
  },
  onOarSplash: () => audio?.playOarSplash(),
});

const wildlife = buildWildlife(scene, terrain.groundHeight, textures, {
  onAnimalStep: (x, z, yaw, isLeft, scale, type = 'hoof') => terrain.stampTrack(x, z, yaw, isLeft, 0.88, scale, type),
  onReindeerFeed: () => {
    audio?.playReindeerCall();
    ui.showToast('Poro freut sich über Flechten');
  },
});
const landmarks = buildLandmarks(scene, terrain.groundHeight, textures, {
  onSitToggle: (seatSpec) => walker?.sit(seatSpec),
  onStoke: (pos, hasLog) => {
    audio?.playStoke();
    particles?.burstSparks(pos, hasLog ? 14 : 8);
  },
});
const hand = buildHandSystem(scene, camera, textures);
const lake = buildLake(scene, renderer, terrain.groundHeight, dock.boatPos, dock.boatVel);

particles = buildParticles(scene, textures, {
  mokkiChimney: mokki.chimneyTop,
  saunaChimney: sauna.chimneyTop,
  campfireFire: campfire.fireWorld,
  campfireKettle: campfire.kettleTop,
});

audio = createAudio({
  mokkiFirePos: mokki.fireplaceWorld,
  saunaStovePos: sauna.stoveWorld,
  campfirePos: campfire.fireWorld,
  lakeEdgeZ: 1.4,
});

const cinema = createCinemaMode({
  onStateChange: (active) => {
    if (active) {
      walker?.hold();
      ui.showToast('Kino-Modus · C zum Beenden');
    } else if (!dock.isRowing && !reviewHeld) {
      walker?.release();
      ui.showToast('Spaziergang fortsetzen');
    }
  },
});

const allColliders = [
  ...terrain.rockColliders,
  ...forest.treeColliders,
  ...mokki.colliders,
  ...sauna.colliders,
  ...chopping.colliders,
  ...campfire.colliders,
  ...dock.colliders,
  ...landmarks.colliders,
];

const allFloorZones = [
  ...mokki.floorZones,
  ...sauna.floorZones,
  ...dock.floorZones,
];

const allInteractables = [
  ...mokki.interactables,
  ...sauna.interactables,
  ...chopping.interactables,
  ...campfire.interactables,
  ...dock.interactables,
  ...wildlife.interactables,
  ...landmarks.interactables,
];

walker = createWalker(canvas, camera, {
  groundHeight: terrain.groundHeight,
  surfaceType: terrain.surfaceType,
  colliders: allColliders,
  floorZones: allFloorZones,
  spawn: [-1.0, 14.5],
  lookAtTarget: [0.0, 2.0, -4.0],
  onFootfall: (surface, x, y, z, yaw, isLeft) => {
    audio.playStep(surface);
    if (surface === 'snow') {
      terrain.stampTrack(x, z, yaw, isLeft, 1.0, 1.0, 'boot');
    }
  },
  onJump: (surface) => {
    audio.playStep(surface);
  },
  onLand: (surface, x, y, z, yaw) => {
    audio.playStep(surface);
    if (surface === 'snow') {
      audio.playSnowImpact(false);
      terrain.stampTrack(x, z, yaw, true, 1.15, 1.0, 'boot');
      terrain.stampTrack(x, z, yaw, false, 1.15, 1.0, 'boot');
      particles?.burstSnowPuff(new THREE.Vector3(x, y, z), 8);
    }
  },
  onMoveStart: () => {
    ui.fadeHint();
    audio.ensureStarted();
    if (cinema.isActive) cinema.stop();
  },
});

// ---------------- INTERACTION RAYCAST & INPUT ----------------
const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
const camFwd = new THREE.Vector3();
const toTarget = new THREE.Vector3();

const interactMeshes = [];
const meshToInteractable = new Map();
for (const item of allInteractables) {
  if (item.mesh) {
    interactMeshes.push(item.mesh);
    meshToInteractable.set(item.mesh, item);
  }
  if (item.extraMeshes) {
    for (const em of item.extraMeshes) {
      interactMeshes.push(em);
      meshToInteractable.set(em, item);
    }
  }
}

let activeInteractable = null;

function findInteractable() {
  if (cinema.isActive || reviewHeld) return null;

  if (dock.isRowing) {
    return {
      id: 'exit-boat',
      getLabel: () => 'Boot am Steg anlegen',
      trigger: () => {
        const shore = dock.exitBoat();
        if (shore) {
          walker.teleport(shore.x, shore.z);
          walker.release();
        }
      },
    };
  }

  if (walker.isSeated) {
    return {
      id: 'stand-up',
      getLabel: () => 'Aufstehen',
      trigger: () => walker.standUp(),
    };
  }

  const carriedLogs = hand.getCarriedLogs();
  raycaster.setFromCamera(centerNdc, camera);
  const hits = raycaster.intersectObjects(interactMeshes, false);
  for (const h of hits) {
    const item = meshToInteractable.get(h.object);
    if (item && h.distance <= item.maxDist) {
      const label = item.getLabel(carriedLogs);
      if (label) return item;
    }
  }

  camera.getWorldDirection(camFwd);
  let best = null;
  let bestScore = -1;
  for (const item of allInteractables) {
    const label = item.getLabel(carriedLogs);
    if (!label) continue;
    const dist = camera.position.distanceTo(item.position);
    if (dist > item.maxDist) continue;
    toTarget.subVectors(item.position, camera.position).normalize();
    const dot = camFwd.dot(toTarget);
    if (dot > 0.78) {
      const score = dot - dist * 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
  }
  return best;
}

function triggerCurrentInteraction() {
  audio.ensureStarted();
  ui.fadeHint();
  if (activeInteractable) {
    activeInteractable.trigger(hand);
  }
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey) return;
  audio.ensureStarted();
  if (e.code === 'KeyE') {
    triggerCurrentInteraction();
  } else if (e.code === 'KeyF') {
    ui.fadeHint();
    if (hand.hasCoffee) {
      if (hand.sipCoffee()) {
        audio.playPour();
        ui.showToast('Warmer Kaffee · Genuss');
      }
    } else if (!cinema.isActive && !reviewHeld && !dock.isRowing && !mokki.insideTest(camera.position) && !sauna.insideTest(camera.position)) {
      camera.getWorldDirection(camFwd);
      const thrown = particles.throwSnowball(camera.position, camFwd, terrain.groundHeight, (hitPos, isWater) => {
        audio.playSnowImpact(isWater);
        wildlife.reactToImpact(hitPos);
      });
      if (thrown) audio.playSnowThrow();
    }
  } else if (e.code === 'KeyL') {
    const on = hand.toggleLantern();
    ui.showToast(on ? 'Sturmlaterne an' : 'Sturmlaterne aus');
  } else if (e.code === 'KeyC') {
    if (dock.isRowing) {
      const shore = dock.exitBoat();
      if (shore) walker.teleport(shore.x, shore.z);
    }
    cinema.toggle();
  } else if (e.code === 'Escape' && cinema.isActive) {
    cinema.stop();
  } else if (e.code === 'KeyN') {
    const m = sky.cycleMode();
    ui.showToast(m.label);
  } else if (e.code === 'Digit1') {
    ui.showToast(sky.setMode(0).label);
  } else if (e.code === 'Digit2') {
    ui.showToast(sky.setMode(1).label);
  } else if (e.code === 'Digit3') {
    ui.showToast(sky.setMode(2).label);
  } else if (e.code === 'Digit4') {
    ui.showToast(sky.setMode(3).label);
  } else if (e.code === 'KeyM') {
    const isMuted = audio.toggleMute();
    ui.showToast(isMuted ? 'Ton aus' : 'Ton an');
  }
});

canvas.addEventListener('mousedown', (e) => {
  audio.ensureStarted();
  ui.fadeHint();
  if (e.button === 0 && document.pointerLockElement === canvas && activeInteractable) {
    activeInteractable.trigger(hand);
  }
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  lake.resize(w, h);
  lens.resize();
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

// ---------------- MAIN LOOP ----------------
let lastTime = performance.now();
let elapsed = 0;
let frozenTime = null;

function renderFrame(dt, time) {
  if (cinema.isActive) {
    cinema.update(dt, camera);
  } else if (dock.isRowing && !reviewHeld) {
    const look = walker.getLookAngles();
    dock.updateRowing(dt, walker.keys, look.yaw, look.pitch, camera);
  } else {
    walker.update(dt);
  }

  sky.update(time, dt, camera);
  terrain.update(time, sky);
  forest.update(time, sky.stormIntensity);
  mokki.update(time, dt);
  sauna.update(time, dt);
  chopping.update(time, dt);
  campfire.update(time, dt);
  dock.update(time);
  landmarks.update(time, dt);
  shorePlants.update(time);
  wildlife.update(time, dt, camera.position, sky.nightPhase, sky.stormIntensity);
  particles.update(camera, time, dt, sky.stormIntensity);

  const isInside = mokki.insideTest(camera.position) || sauna.insideTest(camera.position);
  hand.setVisible(!cinema.isActive && !reviewHeld && !dock.isRowing);
  hand.update(time, dt, isInside, walker.speed);

  audio.update(time, dt, camera.position, isInside, sky.stormIntensity);

  activeInteractable = findInteractable();
  ui.setPrompt(activeInteractable ? activeInteractable.getLabel(hand.getCarriedLogs()) : null);

  const inSauna = sauna.insideTest(camera.position);
  ui.setSteamVignette(inSauna ? sauna.steamIntensity : sauna.steamIntensity * 0.12);

  lake.update(camera, time, sky, dock.boatYaw, dock.boatY);
  lens.render(time);
}

function loop() {
  const now = performance.now();
  const wallDelta = Math.max(0, (now - lastTime) / 1000);
  const dt = Math.min(0.06, wallDelta);
  lastTime = now;

  if (!document.hidden && frozenTime === null) {
    elapsed += dt;
  }
  const time = frozenTime ?? elapsed;
  renderFrame(dt, time);
}

renderer.setAnimationLoop(loop);

if (import.meta.env.DEV) {
  window.mokkiReview = {
    scene,
    camera,
    renderer,
    sky,
    lake,
    mokki,
    sauna,
    chopping,
    campfire,
    dock,
    wildlife,
    hand,
    cinema,
    walker,
    view(pos, target, fov = 58) {
      reviewHeld = true;
      walker.hold();
      camera.position.fromArray(pos);
      camera.lookAt(...target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      renderFrame(0.016, frozenTime ?? elapsed);
    },
    release() {
      reviewHeld = false;
      walker.release();
    },
    setMode(idx, t = 14) {
      frozenTime = t;
      sky.setImmediateMode(idx, t);
      renderFrame(0.016, t);
    },
    setNight(phase, t = 12) {
      frozenTime = t;
      sky.setImmediate(phase, t);
      renderFrame(0.016, t);
    },
    openDoors(open = true) {
      mokki.setDoorOpen(open, true);
      sauna.setDoorOpen(open, true);
      for (let i = 0; i < 40; i++) renderFrame(0.03, frozenTime ?? elapsed);
    },
    chop() {
      chopping.triggerChop();
    },
    loyly() {
      sauna.triggerLoyly();
    },
    step(steps = 10, dt = 0.04) {
      for (let i = 0; i < steps; i++) {
        elapsed += dt;
        frozenTime = elapsed;
        renderFrame(dt, elapsed);
      }
    },
    stats: () => ({ ...renderer.info.render, ...renderer.info.memory }),
  };

  const viewPreset = new URLSearchParams(window.location.search).get('view');
  if (viewPreset) {
    ui.fadeHint();
    if (viewPreset === 'hero') {
      window.mokkiReview.setMode(0, 14);
      window.mokkiReview.view([-1.5, 4.2, 18.0], [0.5, 1.8, -5.0]);
    } else if (viewPreset === 'blizzard') {
      window.mokkiReview.setMode(1, 14);
      window.mokkiReview.step(18, 0.04);
      window.mokkiReview.view([-1.5, 3.6, 16.5], [-2.5, 2.0, 2.0]);
    } else if (viewPreset === 'dusk') {
      window.mokkiReview.setMode(2, 14);
      window.mokkiReview.view([-1.5, 4.2, 18.0], [0.5, 1.8, -5.0]);
    } else if (viewPreset === 'golden') {
      window.mokkiReview.setMode(3, 14);
      window.mokkiReview.view([-1.5, 4.2, 18.0], [0.5, 1.8, -5.0]);
    } else if (viewPreset === 'chop') {
      window.mokkiReview.setMode(0, 16);
      window.mokkiReview.chop();
      window.mokkiReview.step(11, 0.04);
      window.mokkiReview.view([-1.5, 2.65, 7.2], [0.45, 1.85, 9.0]);
    } else if (viewPreset === 'mokki') {
      window.mokkiReview.setMode(0, 14);
      window.mokkiReview.openDoors(true);
      window.mokkiReview.view([-5.65, 2.82, 12.75], [-7.5, 2.32, 11.5]);
    } else if (viewPreset === 'sauna') {
      window.mokkiReview.setMode(0, 14);
      window.mokkiReview.openDoors(true);
      sauna.triggerStoke(true);
      window.mokkiReview.loyly();
      window.mokkiReview.step(24, 0.04);
      window.mokkiReview.view([5.45, 2.35, 5.45], [6.8, 1.72, 3.85]);
    } else if (viewPreset === 'dock') {
      window.mokkiReview.setMode(3, 14);
      window.mokkiReview.view([4.8, 2.05, -4.1], [1.9, 0.22, -7.5]);
    } else if (viewPreset === 'campfire') {
      window.mokkiReview.setMode(0, 14);
      campfire.stoke(true);
      window.mokkiReview.step(14, 0.04);
      window.mokkiReview.view([-0.8, 2.3, 6.8], [-3.4, 1.2, 4.1]);
    } else if (viewPreset === 'boat') {
      window.mokkiReview.setMode(3, 14);
      dock.setReviewBoatPose(-4.2, -14.5, 2.85);
      window.mokkiReview.view([-5.9, 1.95, -16.9], [-3.8, 0.35, -13.6]);
    } else if (viewPreset === 'reindeer') {
      window.mokkiReview.setMode(3, 14);
      wildlife.setReviewPose(-6.0, 4.1, -1.10, 0.94);
      window.mokkiReview.view([-4.1, 1.92, 1.85], [-6.0, 1.48, 4.1]);
    } else if (viewPreset === 'fox') {
      window.mokkiReview.setMode(3, 14);
      wildlife.setFoxReviewPose(2.4, 6.2, -2.35, 0.19);
      const gyFox = terrain.groundHeight(2.4, 6.2);
      const camYFox = Math.max(gyFox + 0.68, terrain.groundHeight(3.75, 7.65) + 0.48);
      window.mokkiReview.view([3.75, camYFox, 7.65], [2.4, gyFox + 0.26, 6.2]);
    } else if (viewPreset === 'fauna') {
      window.mokkiReview.setMode(3, 14);
      wildlife.setFaunaReviewPose();
      window.mokkiReview.view([-2.8, 2.35, 9.2], [-2.7, 2.05, 5.8]);
    } else if (viewPreset === 'forest') {
      window.mokkiReview.setMode(3, 14);
      window.mokkiReview.view([3.8, 2.4, 10.5], [11.6, 3.8, 6.8]);
    } else if (viewPreset === 'tracks') {
      window.mokkiReview.setMode(3, 14);
      // Stamp crisp comparison cluster of boot prints, reindeer cloven hooves & arctic fox paws on sunlit snow
      terrain.stampTrack(-2.05, 8.15, -1.45, true, 1.05, 1.0, 'boot');
      terrain.stampTrack(-1.55, 8.05, -1.45, false, 1.05, 1.0, 'boot');
      terrain.stampTrack(-1.05, 8.10, -1.45, true, 1.05, 1.0, 'boot');
      terrain.stampTrack(-1.85, 7.62, -1.10, null, 1.0, 1.0, 'hoof');
      terrain.stampTrack(-1.42, 7.52, -1.10, null, 1.0, 1.0, 'hoof');
      terrain.stampTrack(-1.62, 8.50, 1.25, null, 0.95, 1.0, 'paw');
      terrain.stampTrack(-1.38, 8.44, 1.25, null, 0.95, 1.0, 'paw');
      terrain.stampTrack(-1.14, 8.48, 1.25, null, 0.95, 1.0, 'paw');
      const gy = terrain.groundHeight(-1.55, 8.05);
      const camY = terrain.groundHeight(-1.55, 9.55) + 0.85;
      window.mokkiReview.view([-1.55, camY, 9.55], [-1.55, gy, 8.02], 46);
    } else if (viewPreset === 'expanse') {
      window.mokkiReview.setMode(3, 14);
      const ridgeY = terrain.groundHeight(-11.8, 49.5);
      window.mokkiReview.view([-11.8, ridgeY + 4.4, 49.5], [-4.0, 2.2, 6.0]);
    }
  }
}
