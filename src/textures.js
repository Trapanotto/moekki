import * as THREE from 'three';
import { clamp, fbm2, lerp, mulberry32, smoothstep, valueNoise2 } from './noise.js';

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function configureTexture(canvas, { repeat = [1, 1], srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeWoodTexture(baseHex, darkHex, seed = 42, { knots = true, planks = 0, repeat = [1, 1], size = 512, weathered = false } = {}) {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const cImg = cctx.createImageData(size, size);
  const bImg = bctx.createImageData(size, size);

  const base = hexToRgb(baseHex);
  const dark = hexToRgb(darkHex);
  const rng = mulberry32(seed);

  const knotList = [];
  if (knots) {
    for (let i = 0; i < 6; i++) {
      knotList.push({
        u: rng(),
        v: rng(),
        ru: 0.038 + rng() * 0.032,
        rv: 0.014 + rng() * 0.012,
      });
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm2(u * 5.2, v * 16.0, 4, 2.0, 0.5, seed) * 0.30;
      let ringCoord = v * 32.0 + warp * 9.0 + Math.sin(u * Math.PI * 2.0) * 0.45;

      let knotMask = 0;
      for (let k = 0; k < knotList.length; k++) {
        const kn = knotList[k];
        let du = Math.abs(u - kn.u);
        let dv = Math.abs(v - kn.v);
        du = Math.min(du, 1 - du) / kn.ru;
        dv = Math.min(dv, 1 - dv) / kn.rv;
        const d = Math.sqrt(du * du + dv * dv);
        if (d < 2.2) {
          ringCoord += (2.2 - d) * 2.1;
          knotMask = Math.max(knotMask, 1 - smoothstep(0.28, 1.35, d));
        }
      }

      const grain = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI);
      const fine = valueNoise2(u * 130.0, v * 26.0, seed + 17);
      const checkCrack = smoothstep(0.88, 0.96, valueNoise2(u * 6.0, v * 48.0, seed + 205)) * 0.35;
      let t = clamp(grain * 0.58 + fine * 0.42 - checkCrack, 0, 1);
      t = clamp(t - knotMask * 0.68, 0, 1);

      let groove = 0;
      if (planks > 0) {
        const pv = (v * planks) % 1;
        const seam = Math.min(pv, 1 - pv);
        groove = 1 - smoothstep(0.0, 0.04, seam);
        const plankId = Math.floor(v * planks);
        const plankVar = ((plankId * 73) % 11) / 11 - 0.5;
        t = clamp(t + plankVar * 0.14 - groove * 0.65, 0, 1);
      }

      let cr = lerp(dark[0], base[0], t);
      let cg = lerp(dark[1], base[1], t);
      let cb = lerp(dark[2], base[2], t);

      if (weathered) {
        const silvering = smoothstep(0.45, 0.85, fbm2(u * 9, v * 9, 3, 2, 0.5, seed + 303)) * 0.24;
        cr = lerp(cr, 118, silvering);
        cg = lerp(cg, 116, silvering);
        cb = lerp(cb, 114, silvering);
      }

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(clamp(cr, 0, 255));
      cImg.data[idx + 1] = Math.round(clamp(cg, 0, 255));
      cImg.data[idx + 2] = Math.round(clamp(cb, 0, 255));
      cImg.data[idx + 3] = 255;

      const h = Math.round(clamp(128 + (t - 0.5) * 145 - groove * 115 - checkCrack * 90, 0, 255));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = h;
      bImg.data[idx + 3] = 255;
    }
  }

  cctx.putImageData(cImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);
  return {
    map: configureTexture(colorCanvas, { repeat, srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeat, srgb: false }),
  };
}

export function makeLogEndTexture(seed = 108, size = 256) {
  const canvas = document.createElement('canvas');
  const bump = document.createElement('canvas');
  canvas.width = bump.width = size;
  canvas.height = bump.height = size;
  const ctx = canvas.getContext('2d');
  const bctx = bump.getContext('2d');
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / size) * 2 - 1;
      const dy = (y / size) * 2 - 1;
      const r = Math.sqrt(dx * dx + dy * dy);
      const ang = Math.atan2(dy, dx);
      const wobble = (fbm2(dx * 3.5, dy * 3.5, 3, 2.0, 0.5, seed) - 0.5) * 0.08;
      const rings = 0.5 + 0.5 * Math.sin((r + wobble) * 58.0);
      const heart = 1 - smoothstep(0.15, 0.72, r);

      const crackNoise = Math.abs(Math.sin(ang * 3.0 + 0.7)) * Math.abs(Math.sin(ang * 5.0 - 1.1));
      const crack = smoothstep(0.92, 0.995, crackNoise) * smoothstep(0.08, 0.65, r);

      const barkRim = smoothstep(0.86, 0.96, r);
      const tone = clamp(0.66 + rings * 0.26 - heart * 0.18 - crack * 0.68, 0.06, 1.0);

      let cr = lerp(168, 228, tone);
      let cg = lerp(124, 190, tone);
      let cb = lerp(82, 138, tone);

      cr = lerp(cr, 64, barkRim);
      cg = lerp(cg, 50, barkRim);
      cb = lerp(cb, 40, barkRim);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(cr);
      img.data[idx + 1] = Math.round(cg);
      img.data[idx + 2] = Math.round(cb);
      img.data[idx + 3] = 255;

      const bh = Math.round(clamp(150 + rings * 62 - crack * 140 - barkRim * 50, 0, 255));
      bimg.data[idx] = bimg.data[idx + 1] = bimg.data[idx + 2] = bh;
      bimg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(canvas, { repeat: [1, 1], srgb: true }),
    bumpMap: configureTexture(bump, { repeat: [1, 1], srgb: false }),
  };
}

export function makeBirchBarkTexture(seed = 211, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const paper = fbm2(u * 5, v * 12, 4, 2.0, 0.5, seed);
      const band = fbm2(u * 4.5, v * 58, 4, 2.2, 0.55, seed + 51);
      const lenticel = smoothstep(0.60, 0.76, band) * smoothstep(0.32, 0.72, valueNoise2(u * 14, v * 38, seed + 99));
      const darkFissure = smoothstep(0.64, 0.85, fbm2(u * 8, v * 8, 3, 2, 0.5, seed + 17));
      // Deeply furrowed dark bark near lower base of birch trunk (v < 0.24)
      const baseBark = (1 - smoothstep(0.06, 0.24, v + (paper - 0.5) * 0.08)) * smoothstep(0.32, 0.68, fbm2(u * 22, v * 12, 3, 2, 0.5, seed + 221));

      const dark = clamp(lenticel * 0.88 + darkFissure * 0.22 + baseBark * 0.92, 0, 0.95);
      const white = lerp(214, 242, paper);
      const r = lerp(white, 38, dark);
      const g = lerp(white - 4, 34, dark);
      const b = lerp(white - 10, 31, dark);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(r);
      img.data[idx + 1] = Math.round(g);
      img.data[idx + 2] = Math.round(b);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeat: [1, 1], srgb: true });
}

export function makePineBarkTexture(seed = 313, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ridge = fbm2(u * 22, v * 6, 4, 2.1, 0.55, seed);
      const plate = valueNoise2(u * 13, v * 18, seed + 44);
      const crevice = smoothstep(0.28, 0.52, ridge);
      const t = clamp(ridge * 0.65 + plate * 0.35, 0, 1) * (0.45 + 0.55 * crevice);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(lerp(28, 96, t));
      img.data[idx + 1] = Math.round(lerp(20, 62, t));
      img.data[idx + 2] = Math.round(lerp(16, 44, t));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeat: [1, 2], srgb: true });
}

export function makeGraniteTexture(seed = 409, size = 512) {
  const canvas = document.createElement('canvas');
  const bump = document.createElement('canvas');
  canvas.width = bump.width = size;
  canvas.height = bump.height = size;
  const ctx = canvas.getContext('2d');
  const bctx = bump.getContext('2d');
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbm2(u * 7, v * 7, 4, 2.0, 0.5, seed);
      const foliation = fbm2(u * 14 + macro * 1.4, v * 4.5, 4, 2.0, 0.5, seed + 41);
      const speck = valueNoise2(u * 85, v * 85, seed + 83);
      const crack = 1 - smoothstep(0.015, 0.06, Math.abs(fbm2(u * 5, v * 5, 3, 2, 0.5, seed + 177) - 0.5));
      const rose = smoothstep(0.48, 0.78, fbm2(u * 15, v * 15, 3, 2, 0.5, seed + 129));
      const lichen = smoothstep(0.69, 0.86, fbm2(u * 9, v * 9, 3, 2, 0.5, seed + 240));

      let baseV = lerp(52, 128, foliation * 0.55 + macro * 0.25 + speck * 0.20) * (1 - crack * 0.48);
      let r = baseV + rose * 16;
      let g = baseV + rose * 4;
      let b = baseV + 4;

      r = lerp(r, 92, lichen * 0.42);
      g = lerp(g, 108, lichen * 0.42);
      b = lerp(b, 80, lichen * 0.42);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(clamp(r, 0, 255));
      img.data[idx + 1] = Math.round(clamp(g, 0, 255));
      img.data[idx + 2] = Math.round(clamp(b, 0, 255));
      img.data[idx + 3] = 255;

      const bh = Math.round(clamp(75 + foliation * 95 + speck * 65 - crack * 110, 0, 255));
      bimg.data[idx] = bimg.data[idx + 1] = bimg.data[idx + 2] = bh;
      bimg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(canvas, { repeat: [2, 2], srgb: true }),
    bumpMap: configureTexture(bump, { repeat: [2, 2], srgb: false }),
  };
}

// Periodic 1.68 m wind-packed snow grain field inspired by Hamnøy's snow-grains.js:
// R: slopeX, G: slopeY, B: wind-hollow ambient occlusion, A: crystalline surface glint
export function makeSnowGrainsTexture(seed = 81913) {
  const size = 512;
  const metres = 1.68;
  const spacing = metres / size;
  const rng = mulberry32(seed);
  const bed = new Float32Array(size * size);
  const glints = new Uint8Array(size * size);
  const mask = size - 1;
  const idx = (x, y) => (x & mask) + size * (y & mask);

  for (let k = 0; k < 5600; k++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const scale = k < 90 ? 1 : k < 760 ? 0.29 : 0.072;
    const rx = (12 + 28 * rng()) * scale;
    const ry = rx * (0.24 + 0.43 * rng());
    const angle = (rng() - 0.5) * (k < 760 ? 1.12 : 2.84);
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    const bend = (rng() - 0.46) * 1.2;
    const tail = 0.25 + 0.55 * rng();
    const phase = rng() * 6.28;
    const amplitude = (0.0032 + 0.012 * rng()) * Math.sqrt(scale) * (rng() < 0.44 ? -1 : 1);
    const tear = rng() * 0.5 - 0.22;
    const skew = (rng() - 0.5) * 0.81;
    const broken = rng() > 0.36;

    const minJ = Math.floor(cy - rx - 2);
    const maxJ = Math.ceil(cy + rx + 2);
    const minI = Math.floor(cx - rx - 2);
    const maxI = Math.ceil(cx + rx + 2);

    for (let j = minJ; j <= maxJ; j++) {
      for (let i = minI; i <= maxI; i++) {
        const x = (cs * (i - cx) + sn * (j - cy)) / rx;
        const y = (-sn * (i - cx) + cs * (j - cy)) / ry;
        const radius = x * x + y * y;
        if (radius > 1) continue;

        let edge;
        if (k < 760) {
          const arc = bend * (x * x - 0.34) + 0.13 * Math.sin(x * 3.7 + phase) - 0.15 * x;
          const cross = y - arc;
          const along = Math.max(0, 1 - x * x);
          const taper = along * along * along;
          const slope = cross < 0 ? 0.17 + 0.13 * tail : 0.57 + 0.35 * tail;
          const feather = (1 - radius) * (1 - radius);
          edge = Math.exp(-((cross / slope) ** 2)) * taper * feather * (0.60 + 0.32 * Math.cos(x * 3.1 + phase));
        } else {
          const up = Math.min(1, (1 - radius) * 3.7);
          const face = broken ? clamp((x + skew * y - tear) * 6.7 + 0.5, 0, 1) : 1;
          edge = up * (0.26 + 0.74 * face) * (0.72 - 0.28 * x);
        }

        const index = idx(i, j);
        bed[index] += edge * amplitude;
        if (k > 760 && amplitude > 0) {
          glints[index] = Math.min(255, glints[index] + edge * 112);
        }
      }
    }
  }

  const rgba = new Uint8Array(bed.length * 4);
  const dirs = [[3, 1], [-2, 3], [1, -4], [-7, -3], [5, 8], [-11, 5]];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = idx(i, j);
      const sx = (bed[idx(i + 1, j)] - bed[idx(i - 1, j)]) / (2 * spacing);
      const sy = (bed[idx(i, j + 1)] - bed[idx(i, j - 1)]) / (2 * spacing);
      let lip = 0;
      for (let d = 0; d < dirs.length; d++) {
        const [ox, oy] = dirs[d];
        lip += clamp((bed[idx(i + ox, j + oy)] - bed[k]) / (Math.hypot(ox, oy) * spacing), 0, 1.5);
      }
      rgba[k * 4] = Math.round(255 * clamp(0.5 + 0.30 * sx, 0, 1));
      rgba[k * 4 + 1] = Math.round(255 * clamp(0.5 + 0.30 * sy, 0, 1));
      rgba[k * 4 + 2] = Math.round(255 * clamp(lip / 4.4, 0, 1));
      rgba[k * 4 + 3] = glints[k];
    }
  }

  const map = new THREE.DataTexture(rgba, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function makeSnowBumpTexture(seed = 503, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = mulberry32(seed);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const drift = fbm2(u * 4, v * 9, 4, 2.0, 0.5, seed);
      const grain = valueNoise2(u * 48, v * 48, seed + 67);
      const sparkle = rng() > 0.992 ? 42 : 0;
      const h = Math.round(clamp(100 + drift * 80 + grain * 45 + sparkle, 0, 255));
      const idx = (y * size + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = h;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeat: [12, 12], srgb: false });
}

export function makeRagRugTexture(seed = 612, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  const palette = ['#7b2d26', '#243a52', '#d7cbb8', '#9f6b33', '#385241', '#c7b8a1', '#5a2220'];
  let y = 0;
  while (y < size) {
    const h = 4 + Math.floor(rng() * 11);
    const col = palette[Math.floor(rng() * palette.length)];
    ctx.fillStyle = col;
    ctx.fillRect(0, y, size, h);
    y += h;
  }

  const img = ctx.getImageData(0, 0, size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const weave = 0.88 + 0.16 * Math.sin(px * 0.9) * Math.cos(py * 1.4);
      const idx = (py * size + px) * 4;
      img.data[idx] = Math.round(clamp(img.data[idx] * weave, 0, 255));
      img.data[idx + 1] = Math.round(clamp(img.data[idx + 1] * weave, 0, 255));
      img.data[idx + 2] = Math.round(clamp(img.data[idx + 2] * weave, 0, 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeat: [1, 1], srgb: true });
}

export function makeStoneMasonryTexture(seed = 719, size = 512) {
  const canvas = document.createElement('canvas');
  const bump = document.createElement('canvas');
  canvas.width = bump.width = size;
  canvas.height = bump.height = size;
  const ctx = canvas.getContext('2d');
  const bctx = bump.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = '#333437';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -42;
    while (x < size) {
      const w = 64 + rng() * 58;
      const g = 74 + Math.floor(rng() * 48);
      const warm = Math.floor(rng() * 16);
      ctx.fillStyle = `rgb(${g + warm}, ${g + Math.floor(warm * 0.5)}, ${g - 4})`;
      ctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);
      const bh = 140 + Math.floor(rng() * 82);
      bctx.fillStyle = `rgb(${bh}, ${bh}, ${bh})`;
      bctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);
      x += w;
    }
  }

  return {
    map: configureTexture(canvas, { repeat: [2, 2], srgb: true }),
    bumpMap: configureTexture(bump, { repeat: [2, 2], srgb: false }),
  };
}

function configureClampedTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeSpruceBoughTexture(seed = 601, snowAmount = 0.55, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  ctx.clearRect(0, 0, size, size);

  function drawShoot(x0, y0, x1, y1, needleLen, density) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(8, Math.floor(len * density));
    const ang = Math.atan2(dy, dx);

    // Individual radiating spruce needles
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = lerp(x0, x1, t);
      const sy = lerp(y0, y1, t);
      const nLen = needleLen * (0.65 + 0.5 * Math.sin(t * Math.PI * 0.9)) * (0.75 + rng() * 0.45);
      for (const side of [-1, 1]) {
        const spread = (0.42 + rng() * 0.42) * side;
        const nAng = ang + spread;
        const ex = sx + Math.cos(nAng) * nLen;
        const ey = sy + Math.sin(nAng) * nLen;

        const shade = Math.floor(rng() * 3);
        ctx.strokeStyle =
          shade === 0 ? '#142619' : shade === 1 ? '#1e3924' : '#2a4c2f';
        ctx.lineWidth = 2.0 + rng() * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
    }

    // Woody twig spine
    ctx.strokeStyle = '#3b291e';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Lateral drooping conifer shoots
  const pairCount = 6;
  for (let p = 0; p < pairCount; p++) {
    const t = 0.14 + (p / pairCount) * 0.72;
    const bx = size * 0.5 + (rng() - 0.5) * 8;
    const by = lerp(size * 0.94, size * 0.14, t);
    const reach = lerp(195, 68, t) * (0.85 + rng() * 0.28);

    for (const side of [-1, 1]) {
      const ex = bx + side * reach;
      const ey = by - reach * lerp(0.55, 0.75, t) + (rng() - 0.5) * 18;
      drawShoot(bx, by, ex, ey, lerp(28, 17, t), 0.78);

      // Sub-twiglets on lower/mid shoots
      if (p < 4) {
        const mx = lerp(bx, ex, 0.52);
        const my = lerp(by, ey, 0.52);
        drawShoot(mx, my, mx + side * reach * 0.34, my - reach * 0.32, 18, 0.72);
      }
    }
  }

  // Central leader shoot
  drawShoot(size * 0.5, size * 0.96, size * 0.5, size * 0.08, 22, 0.85);

  // Organic snow cushions clinging along upper needle clusters
  if (snowAmount > 0.05) {
    const clumps = Math.round(38 + snowAmount * 52);
    for (let c = 0; c < clumps; c++) {
      const t = 0.15 + rng() * 0.78;
      const spreadX = lerp(165, 36, t);
      const cx = size * 0.5 + (rng() - 0.5) * spreadX * 1.4;
      const cy = lerp(size * 0.84, size * 0.14, t) + (rng() - 0.5) * 28;
      const rx = (12 + rng() * 24) * (0.65 + snowAmount * 0.55);
      const ry = rx * (0.45 + rng() * 0.32);

      const grad = ctx.createRadialGradient(cx, cy - ry * 0.25, rx * 0.1, cx, cy, rx);
      grad.addColorStop(0, 'rgba(238, 246, 254, 0.96)');
      grad.addColorStop(0.65, 'rgba(208, 224, 240, 0.88)');
      grad.addColorStop(1, 'rgba(182, 202, 224, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return configureClampedTexture(canvas, true);
}

export function makePineFoliageTexture(seed = 701, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  ctx.clearRect(0, 0, size, size);

  const tufts = [
    [256, 390, 0.9], [160, 290, 0.85], [352, 295, 0.85],
    [118, 190, 0.78], [256, 220, 1.0], [395, 195, 0.78],
    [192, 118, 0.72], [320, 122, 0.72], [256, 82, 0.65],
  ];

  // Woody Scots pine twig connectors
  ctx.strokeStyle = '#5a3a26';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const [tx, ty] of tufts) {
    ctx.beginPath();
    ctx.moveTo(256, 470);
    ctx.quadraticCurveTo(256 + (tx - 256) * 0.4, (470 + ty) * 0.55, tx, ty);
    ctx.stroke();
  }

  // Long radiating Scots pine needle rosettes
  for (const [tx, ty, sc] of tufts) {
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const len = (42 + rng() * 34) * sc;
      ctx.strokeStyle = i % 3 === 0 ? '#1d3625' : i % 3 === 1 ? '#294b34' : '#385f42';
      ctx.lineWidth = 2.0 + rng() * 1.1;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len);
      ctx.stroke();
    }
    // Snow tuft resting on upper rosette
    if (rng() < 0.78) {
      const rx = 28 * sc;
      const ry = 16 * sc;
      const grad = ctx.createRadialGradient(tx, ty - 6, 3, tx, ty - 2, rx);
      grad.addColorStop(0, 'rgba(238, 246, 254, 0.94)');
      grad.addColorStop(0.7, 'rgba(205, 222, 238, 0.80)');
      grad.addColorStop(1, 'rgba(182, 202, 224, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(tx, ty - 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return configureClampedTexture(canvas, true);
}

export function makeBirchTwigsTexture(seed = 801, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  ctx.clearRect(0, 0, size, size);

  function drawTwig(x, y, ang, len, width, depth) {
    if (depth > 3 || len < 14) return;
    const ctrlAng = ang + (rng() - 0.5) * 0.35;
    const mx = x + Math.cos(ctrlAng) * len * 0.52;
    const my = y + Math.sin(ctrlAng) * len * 0.52;
    // Droop downward gracefully under gravity & hoarfrost
    const droopAng = lerp(ang, Math.PI * 0.5, 0.25 + depth * 0.14);
    const ex = x + Math.cos(droopAng) * len;
    const ey = y + Math.sin(droopAng) * len;

    // Fine hoarfrost (Huurre) crystalline halo along twig
    if (depth >= 1) {
      ctx.strokeStyle = 'rgba(222, 235, 248, 0.62)';
      ctx.lineWidth = width + 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y - 0.8);
      ctx.quadraticCurveTo(mx, my - 0.8, ex, ey - 0.8);
      ctx.stroke();
    }

    ctx.strokeStyle = depth === 0 ? '#3f3028' : '#564137';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    const branches = depth === 0 ? 4 : 2;
    for (let b = 0; b < branches; b++) {
      const t = 0.28 + (b / branches) * 0.65;
      const bx = lerp(x, ex, t);
      const by = lerp(y, ey, t);
      const side = b % 2 === 0 ? 1 : -1;
      drawTwig(bx, by, droopAng + side * (0.32 + rng() * 0.38), len * (0.58 + rng() * 0.18), width * 0.64, depth + 1);
    }
  }

  for (let i = 0; i < 5; i++) {
    const sx = size * (0.24 + (i / 4) * 0.52);
    const sy = size * 0.008 + rng() * 6;
    const ang = Math.PI * 0.5 + (i - 2) * 0.24;
    drawTwig(sx, sy, ang, 165 + rng() * 48, 3.8, 0);
  }

  return configureClampedTexture(canvas, true);
}

export function makeScotsPineBarkTexture(seed = 901, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = 1 - y / size; // 0 = bottom, 1 = crown
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const plate = fbm2(u * 14, v * 8, 4, 2.1, 0.55, seed);
      const crack = smoothstep(0.32, 0.55, fbm2(u * 26, v * 7, 3, 2.0, 0.5, seed + 37));
      const orangeBand = smoothstep(0.26, 0.58, v + (plate - 0.5) * 0.16);

      // Lower deeply fissured dark grey-brown bark
      const lowR = lerp(34, 86, plate * crack);
      const lowG = lerp(28, 66, plate * crack);
      const lowB = lerp(24, 52, plate * crack);

      // Upper flaky warm terracotta-orange Scots pine bark
      const upR = lerp(82, 168, plate * (0.45 + 0.55 * crack));
      const upG = lerp(42, 98, plate * (0.45 + 0.55 * crack));
      const upB = lerp(24, 56, plate * (0.45 + 0.55 * crack));

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(lerp(lowR, upR, orangeBand));
      img.data[idx + 1] = Math.round(lerp(lowG, upG, orangeBand));
      img.data[idx + 2] = Math.round(lerp(lowB, upB, orangeBand));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeat: [1, 2], srgb: true });
}

export function makeSoftParticleTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function makeFurTexture(baseHex, midHex, tipHex, seed = 1011, size = 512) {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const rng = mulberry32(seed);

  const base = hexToRgb(baseHex);
  const mid = hexToRgb(midHex);
  const tip = hexToRgb(tipHex);

  // Soft mottled undercoat layer + gentle undercoat height base
  const cImg = cctx.createImageData(size, size);
  const bImg = bctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbm2(u * 8.0, v * 8.0, 3, 2.0, 0.5, seed);
      const t = clamp(n * 0.85, 0, 1);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(lerp(base[0], mid[0], t));
      cImg.data[idx + 1] = Math.round(lerp(base[1], mid[1], t));
      cImg.data[idx + 2] = Math.round(lerp(base[2], mid[2], t));
      cImg.data[idx + 3] = 255;

      const bh = Math.round(70 + t * 55);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bh;
      bImg.data[idx + 3] = 255;
    }
  }
  cctx.putImageData(cImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // ~9,000 fine short overlapping fur strands with gentle organic variance (no hard pinstripes)
  cctx.lineCap = 'round';
  bctx.lineCap = 'round';
  const strandCount = 9000;
  for (let i = 0; i < strandCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 10;
    const width = 0.7 + rng() * 1.25;
    const tilt = (rng() - 0.5) * 0.48;
    const bend = (rng() - 0.5) * 3.0;
    const ex = x + Math.sin(tilt) * len;
    const ey = y + Math.cos(tilt) * len;
    const cx = (x + ex) * 0.5 + bend;
    const cy = (y + ey) * 0.5;

    const layerT = i / strandCount;
    const shade = 0.88 + rng() * 0.24;
    let r, g, b;
    if (layerT < 0.35) {
      const k = clamp(rng(), 0, 1);
      r = lerp(base[0], mid[0], k);
      g = lerp(base[1], mid[1], k);
      b = lerp(base[2], mid[2], k);
    } else if (layerT < 0.78) {
      const k = clamp(rng(), 0, 1);
      r = lerp(mid[0], tip[0], k * 0.75);
      g = lerp(mid[1], tip[1], k * 0.75);
      b = lerp(mid[2], tip[2], k * 0.75);
    } else {
      r = tip[0];
      g = tip[1];
      b = tip[2];
    }

    const cr = clamp(Math.round(r * shade), 0, 255);
    const cg = clamp(Math.round(g * shade), 0, 255);
    const cb = clamp(Math.round(b * shade), 0, 255);
    const alpha = 0.32 + rng() * 0.36;

    const bumpVal = clamp(Math.round(135 + layerT * 95 + (rng() - 0.5) * 30), 40, 255);
    cctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
    cctx.lineWidth = width;
    bctx.strokeStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},0.55)`;
    bctx.lineWidth = width * 0.9;

    for (const ox of [-size, 0, size]) {
      if (x + ox < -18 || x + ox > size + 18) continue;
      for (const oy of [0, -size]) {
        if (oy === -size && ey <= size) continue;
        cctx.beginPath();
        cctx.moveTo(x + ox, y + oy);
        cctx.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
        cctx.stroke();

        bctx.beginPath();
        bctx.moveTo(x + ox, y + oy);
        bctx.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
        bctx.stroke();
      }
    }
  }

  return {
    map: configureTexture(colorCanvas, { repeat: [3, 2], srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeat: [3, 2], srgb: false }),
  };
}

export function makeOwlPlumageTexture(seed = 1033, size = 512) {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const rng = mulberry32(seed);

  cctx.fillStyle = '#e8eef4';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Scalloped winter-white layered owl feathers + dark crescent barring (*Bubo scandiacus*)
  const rows = 20;
  const cols = 14;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = -1; r <= rows + 1; r++) {
    const cy = r * rowH;
    const xOffset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const cx = c * colW + xOffset + (rng() - 0.5) * 4;
      const rx = colW * (0.58 + rng() * 0.14);
      const ry = rowH * (0.85 + rng() * 0.25);

      for (const ox of [-size, 0, size]) {
        if (cx + ox + rx < 0 || cx + ox - rx > size) continue;
        const px = cx + ox;

        const fGrad = cctx.createRadialGradient(px, cy - ry * 0.25, rx * 0.1, px, cy + ry * 0.1, Math.max(rx, ry));
        fGrad.addColorStop(0.0, '#f6f9fc');
        fGrad.addColorStop(0.75, '#e2e9f0');
        fGrad.addColorStop(1.0, '#c8d1db');
        cctx.fillStyle = fGrad;
        cctx.beginPath();
        cctx.ellipse(px, cy, rx, ry, 0, 0, Math.PI * 2);
        cctx.fill();

        const bGrad = bctx.createRadialGradient(px, cy - ry * 0.2, rx * 0.1, px, cy + ry * 0.15, Math.max(rx, ry));
        bGrad.addColorStop(0.0, '#e8e8e8');
        bGrad.addColorStop(0.8, '#a0a0a0');
        bGrad.addColorStop(1.0, '#484848');
        bctx.fillStyle = bGrad;
        bctx.beginPath();
        bctx.ellipse(px, cy, rx, ry, 0, 0, Math.PI * 2);
        bctx.fill();

        // Dark charcoal-brown crescent barring on alternating / lower feathers
        if (rng() < 0.62) {
          cctx.strokeStyle = rng() < 0.5 ? 'rgba(61, 56, 52, 0.72)' : 'rgba(84, 76, 68, 0.55)';
          cctx.lineWidth = 2.2 + rng() * 1.4;
          cctx.beginPath();
          cctx.arc(px, cy + ry * 0.15, rx * 0.55, 0.35, Math.PI - 0.35);
          cctx.stroke();
        }
      }
    }
  }

  return {
    map: configureTexture(colorCanvas, { repeat: [2, 2], srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeat: [2, 2], srgb: false }),
  };
}

export function makeOwlWingTexture(seed = 1041, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  ctx.clearRect(0, 0, size, size);

  function drawFeather(bx, by, tx, ty, width, barCount, bright = true) {
    const dx = tx - bx;
    const dy = ty - by;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);

    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0.0, bright ? '#eef3f8' : '#dde5ee');
    grad.addColorStop(0.82, bright ? '#f6f9fc' : '#e6edf4');
    grad.addColorStop(1.0, '#d8dfe8');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, -width * 0.42);
    ctx.quadraticCurveTo(len * 0.55, -width * 0.62, len, 0);
    ctx.quadraticCurveTo(len * 0.55, width * 0.62, 0, width * 0.42);
    ctx.closePath();
    ctx.fill();

    // Subtle dark-brown barring bars & dark tip marking
    ctx.save();
    ctx.clip();
    for (let b = 1; b <= barCount; b++) {
      const fx = len * (0.28 + (b / (barCount + 1)) * 0.66);
      ctx.fillStyle = b === barCount ? 'rgba(54, 48, 43, 0.82)' : 'rgba(65, 58, 52, 0.68)';
      ctx.fillRect(fx - 4, -width, 7 + rng() * 4, width * 2);
    }
    ctx.restore();

    // Fine bright central feather shaft (rachis)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len * 0.94, 0);
    ctx.stroke();

    ctx.restore();
  }

  // Secondary flight feathers along trailing edge (inner half u = 0..0.58)
  const secCount = 11;
  for (let i = 0; i < secCount; i++) {
    const t = i / (secCount - 1);
    const bx = lerp(10, size * 0.52, t);
    const by = lerp(size * 0.24, size * 0.28, t);
    const tx = bx + 28 + t * 55;
    const ty = lerp(size * 0.84, size * 0.88, Math.sin(t * Math.PI * 0.7));
    drawFeather(bx, by, tx, ty, 44, 3, false);
  }

  // 9 separated fanning outer primary flight feathers with distinct gaps between tips
  const primCount = 9;
  for (let p = 0; p < primCount; p++) {
    const t = p / (primCount - 1);
    const bx = lerp(size * 0.44, size * 0.60, t);
    const by = lerp(size * 0.22, size * 0.30, t);
    const sweepAng = lerp(0.72, -0.14, t);
    const flen = lerp(290, 215, Math.abs(t - 0.35));
    const tx = clamp(bx + Math.cos(sweepAng) * flen, 0, size - 4);
    const ty = clamp(by + Math.sin(sweepAng) * flen, size * 0.14, size - 8);
    drawFeather(bx, by, tx, ty, lerp(34, 24, t), 4, true);
  }

  // Upper wing coverts layering smoothly over feather bases
  const covRows = 3;
  for (let r = 0; r < covRows; r++) {
    const count = 12 - r * 2;
    for (let c = 0; c < count; c++) {
      const t = c / Math.max(1, count - 1);
      const bx = lerp(8, size * (0.64 - r * 0.08), t);
      const by = size * (0.15 + r * 0.06);
      const tx = bx + 22 + t * 24;
      const ty = by + 72 - r * 12;
      drawFeather(bx, by, tx, ty, 38, r === 2 ? 2 : 1, true);
    }
  }

  return configureClampedTexture(canvas, true);
}

export function createTextures() {
  return {
    logExterior: makeWoodTexture('#6b482e', '#3c2516', 11, { knots: true, repeat: [2, 1], weathered: true }),
    logSauna: makeWoodTexture('#4e3627', '#2b1d14', 22, { knots: true, repeat: [2, 1], weathered: true }),
    woodInterior: makeWoodTexture('#c28a52', '#8f5d32', 33, { knots: true, planks: 4, repeat: [2, 2] }),
    woodFloor: makeWoodTexture('#a67546', '#724c28', 44, { knots: true, planks: 6, repeat: [3, 3] }),
    saunaBench: makeWoodTexture('#d8b88c', '#b38c5e', 55, { knots: false, planks: 5, repeat: [2, 1] }),
    dockPlanks: makeWoodTexture('#665c53', '#423b34', 66, { knots: true, planks: 6, repeat: [1, 4], weathered: true }),
    boatWood: makeWoodTexture('#593b27', '#352114', 77, { knots: false, planks: 5, repeat: [2, 1] }),
    logEnd: makeLogEndTexture(108),
    birchBark: makeBirchBarkTexture(211),
    pineBark: makePineBarkTexture(313),
    scotsPineBark: makeScotsPineBarkTexture(901),
    spruceBough: makeSpruceBoughTexture(601, 0.35),
    spruceSnowBough: makeSpruceBoughTexture(602, 0.85),
    pineFoliage: makePineFoliageTexture(701),
    birchTwigs: makeBirchTwigsTexture(801),
    granite: makeGraniteTexture(409),
    snowGrains: makeSnowGrainsTexture(81913),
    snowBump: makeSnowBumpTexture(503),
    ragRug: makeRagRugTexture(612),
    masonry: makeStoneMasonryTexture(719),
    particle: makeSoftParticleTexture(128),
    reindeerFur: makeFurTexture('#8c7f72', '#b3a79a', '#f2ede6', 1011),
    reindeerRuff: makeFurTexture('#cbc7bf', '#e2dfd8', '#f7f6f2', 1019),
    foxFur: makeFurTexture('#c8d2dc', '#e8eef4', '#fafdff', 1027),
    owlPlumage: makeOwlPlumageTexture(1033),
    owlWing: makeOwlWingTexture(1041),
  };
}
