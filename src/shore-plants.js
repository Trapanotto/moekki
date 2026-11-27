import * as THREE from 'three';
import { clamp, lerp, mulberry32 } from './noise.js';

function buildTussockGeometry(seed) {
  const rng = mulberry32(seed);
  const positions = [];
  const normals = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  const palette = ['#88775b', '#b09a73', '#aa976f', '#c7b38b', '#ae9976', '#7b6d54'];
  const bladeCount = 26;

  for (let b = 0; b < bladeCount; b++) {
    const a = rng() * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const cx = -dz;
    const cz = dx;

    const h = 0.22 + Math.pow(rng(), 1.15) * 0.36;
    const lean = 0.10 + rng() * 0.32;
    const width = 0.0055 + rng() * 0.0045;
    const rx = (rng() - 0.5) * 0.12;
    const rz = (rng() - 0.5) * 0.12;
    const flattened = b % 3 === 0 ? 0.56 : 1.0;
    const col = new THREE.Color(palette[Math.floor(rng() * palette.length)]);

    const baseIdx = positions.length / 3;
    const segs = 5;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const px = rx + dx * lean * t * t;
      const pz = rz + dz * lean * t * t;
      const py = flattened * h * t - 0.06 * t * t * t;
      const w = width * (1 - t * 0.92);

      const shade = 0.62 + 0.42 * t;
      const r = col.r * shade;
      const g = col.g * shade;
      const bl = col.b * shade;

      positions.push(px - cx * w, py, pz - cz * w);
      positions.push(px + cx * w, py, pz + cz * w);
      normals.push(0, 1, 0, 0, 1, 0);
      colors.push(r, g, bl, r, g, bl);
      uvs.push(0, t, 1, t);

      if (s > 0) {
        const i0 = baseIdx + (s - 1) * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDwarfShrubGeometry(seed) {
  const rng = mulberry32(seed);
  const positions = [];
  const normals = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  const barkCol = new THREE.Color('#6a5444');
  const tipCol = new THREE.Color('#8c6852');

  function addStem(sx, sy, sz, dx, dy, dz, len, rStart, order) {
    const segs = 5;
    const sides = 5;
    const curveX = (rng() - 0.5) * 0.25;
    const curveZ = (rng() - 0.5) * 0.25;
    const pts = [];

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      pts.push(
        new THREE.Vector3(
          sx + dx * len * t + curveX * len * t * t,
          sy + dy * len * t + 0.08 * len * t * t,
          sz + dz * len * t + curveZ * len * t * t
        )
      );
    }

    const baseIdx = positions.length / 3;
    const col = order === 0 ? barkCol : tipCol;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const p = pts[s];
      const r = rStart * Math.max(0.18, 1 - t * 0.85);
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const nx = Math.cos(ang);
        const nz = Math.sin(ang);
        positions.push(p.x + nx * r, p.y, p.z + nz * r);
        normals.push(nx, 0.25, nz);
        colors.push(col.r, col.g, col.b);
        uvs.push(k / sides, t);
      }
      if (s > 0) {
        const prev = baseIdx + (s - 1) * sides;
        const curr = baseIdx + s * sides;
        for (let k = 0; k < sides; k++) {
          const kn = (k + 1) % sides;
          indices.push(prev + k, curr + k, prev + kn, prev + kn, curr + k, curr + kn);
        }
      }
    }

    if (order < 1) {
      for (let b = 0; b < 3; b++) {
        const pt = pts[2 + b];
        const ba = rng() * Math.PI * 2;
        const bdx = dx * 0.5 + Math.cos(ba) * 0.7;
        const bdy = 0.35 + rng() * 0.45;
        const bdz = dz * 0.5 + Math.sin(ba) * 0.7;
        const inv = 1 / Math.hypot(bdx, bdy, bdz);
        addStem(pt.x, pt.y, pt.z, bdx * inv, bdy * inv, bdz * inv, len * (0.45 + rng() * 0.25), rStart * 0.52, 1);
      }
    }
  }

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.5;
    const dx = Math.cos(a) * 0.75;
    const dy = 0.52 + rng() * 0.35;
    const dz = Math.sin(a) * 0.75;
    const inv = 1 / Math.hypot(dx, dy, dz);
    addStem(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, dx * inv, dy * inv, dz * inv, 0.36 + rng() * 0.26, 0.014, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildShorePlants(scene, groundHeight, pathMask) {
  const windUniform = { value: 0 };

  const plantMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });

  plantMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(uWindTime * 1.9 + instOrigin.x * 0.7 + instOrigin.z * 0.5) * 0.035;
      transformed.x += sway * uv.y * uv.y;
      transformed.z += sway * 0.6 * uv.y * uv.y;`
    );
  };

  const rng = mulberry32(668203);
  const dummy = new THREE.Object3D();

  // Scatter ~260 winter sedge tussocks along shoreline & clearing margins
  const tussockSpots = [];
  for (let i = 0; i < 1200 && tussockSpots.length < 260; i++) {
    const x = lerp(-76, 76, rng());
    const z = lerp(-2.0, 42.0, rng());
    const h = groundHeight(x, z);
    if (h < 0.20 || h > 6.5) continue;
    if (pathMask(x, z) > 0.35) continue;
    if (Math.abs(x - 4.2) < 1.6 && z < 3.5) continue;
    if (Math.hypot(x + 7.5, z - 11.4) < 4.3) continue;
    if (Math.hypot(x - 0.8, z - 9.5) < 2.2) continue;
    if (Math.hypot(x - 6.2, z - 4.2) < 3.1) continue;
    if (Math.hypot(x + 8.0, z - 44.0) < 4.5) continue;
    if (Math.hypot(x + 35.0, z - 8.8) < 3.6) continue;
    tussockSpots.push({ x, y: h - 0.02, z, s: 0.72 + rng() * 0.65, r: rng() * Math.PI * 2 });
  }

  const tussockGeo = buildTussockGeometry(101);
  const tussockInst = new THREE.InstancedMesh(tussockGeo, plantMat, tussockSpots.length);
  tussockInst.castShadow = true;
  tussockInst.receiveShadow = true;
  for (let i = 0; i < tussockSpots.length; i++) {
    const p = tussockSpots[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    tussockInst.setMatrixAt(i, dummy.matrix);
  }
  tussockInst.instanceMatrix.needsUpdate = true;
  tussockInst.name = 'shore-tussocks';
  scene.add(tussockInst);

  // Scatter ~120 bare arctic dwarf willow bushes across the expanded shore & ridge
  const shrubSpots = [];
  for (let i = 0; i < 950 && shrubSpots.length < 120; i++) {
    const x = lerp(-72, 72, rng());
    const z = lerp(0.4, 48.0, rng());
    const h = groundHeight(x, z);
    if (h < 0.28 || h > 7.4) continue;
    if (pathMask(x, z) > 0.22) continue;
    if (Math.abs(x - 4.2) < 1.8 && z < 4.0) continue;
    if (Math.hypot(x + 7.5, z - 11.4) < 4.8) continue;
    if (Math.hypot(x - 0.8, z - 9.5) < 3.2) continue;
    if (Math.hypot(x - 6.2, z - 4.2) < 3.6) continue;
    if (Math.hypot(x + 8.0, z - 44.0) < 4.8) continue;
    if (Math.hypot(x + 35.0, z - 8.8) < 3.8) continue;
    shrubSpots.push({ x, y: h - 0.02, z, s: 0.78 + rng() * 0.6, r: rng() * Math.PI * 2 });
  }

  const shrubGeo = buildDwarfShrubGeometry(202);
  const shrubInst = new THREE.InstancedMesh(shrubGeo, plantMat, shrubSpots.length);
  shrubInst.castShadow = true;
  for (let i = 0; i < shrubSpots.length; i++) {
    const p = shrubSpots[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    shrubInst.setMatrixAt(i, dummy.matrix);
  }
  shrubInst.instanceMatrix.needsUpdate = true;
  shrubInst.name = 'arctic-willows';
  scene.add(shrubInst);

  return {
    update(time) {
      windUniform.value = time;
    },
  };
}
