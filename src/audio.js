import { clamp, lerp } from './noise.js';

export function createAudio({ mokkiFirePos, saunaStovePos, campfirePos, lakeEdgeZ = 1.2 } = {}) {
  let ctx = null;
  let masterGain = null;
  let exteriorFilter = null;
  let windGain = null;
  let windBand = null;
  let lakeGain = null;
  let fireGain = null;
  let noiseBuffer = null;

  let muted = false;
  let initialized = false;
  let crackleTimer = 0;

  function makeNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 3;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = white * 0.5 + lastOut * 1.4;
    }
    return buffer;
  }

  function ensureStarted() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      noiseBuffer = makeNoiseBuffer(ctx);

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);

      // Exterior ambiance routed through indoor muffling filter
      exteriorFilter = ctx.createBiquadFilter();
      exteriorFilter.type = 'lowpass';
      exteriorFilter.frequency.value = 9500;
      exteriorFilter.connect(masterGain);

      // Wind bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      windBand = ctx.createBiquadFilter();
      windBand.type = 'bandpass';
      windBand.frequency.value = 340;
      windBand.Q.value = 1.4;
      windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      windSrc.connect(windBand);
      windBand.connect(windGain);
      windGain.connect(exteriorFilter);
      windSrc.start();

      // Gentle lake water lapping bed
      const lakeSrc = ctx.createBufferSource();
      lakeSrc.buffer = noiseBuffer;
      lakeSrc.loop = true;
      const lakeLow = ctx.createBiquadFilter();
      lakeLow.type = 'lowpass';
      lakeLow.frequency.value = 520;
      lakeGain = ctx.createGain();
      lakeGain.gain.value = 0.04;
      lakeSrc.connect(lakeLow);
      lakeLow.connect(lakeGain);
      lakeGain.connect(exteriorFilter);
      lakeSrc.start();

      // Warm fireplace / stove rumble bed
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = noiseBuffer;
      fireSrc.loop = true;
      const fireLow = ctx.createBiquadFilter();
      fireLow.type = 'lowpass';
      fireLow.frequency.value = 260;
      fireGain = ctx.createGain();
      fireGain.gain.value = 0.0;
      fireSrc.connect(fireLow);
      fireLow.connect(fireGain);
      fireGain.connect(masterGain);
      fireSrc.start();

      initialized = true;
    }

    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playBurst({ duration = 0.14, freq = 600, q = 1.0, filterType = 'bandpass', gain = 0.25, pitchDrop = 0, attack = 0.005 }) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.setValueAtTime(1.0, now);
    if (pitchDrop > 0) {
      src.playbackRate.exponentialRampToValueAtTime(Math.max(0.25, 1.0 - pitchDrop), now + duration);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);

    src.start(now, Math.random() * 1.5, duration + 0.05);
    src.stop(now + duration + 0.06);
  }

  function playTone({ duration = 0.12, startFreq = 140, endFreq = 60, type = 'triangle', gain = 0.22 }) {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playStep(surface = 'snow') {
    if (!initialized || muted) return;
    if (surface === 'dock') {
      playTone({ duration: 0.09, startFreq: 135, endFreq: 72, type: 'sine', gain: 0.14 });
      playBurst({ duration: 0.06, freq: 380, q: 1.8, gain: 0.09 });
    } else if (surface === 'wood') {
      playTone({ duration: 0.075, startFreq: 115, endFreq: 68, type: 'triangle', gain: 0.09 });
      playBurst({ duration: 0.045, freq: 520, q: 1.2, gain: 0.05 });
    } else if (surface === 'stone') {
      playBurst({ duration: 0.07, freq: 1450, q: 1.5, gain: 0.11 });
    } else {
      // Crisp frosty snow crunch
      playBurst({ duration: 0.11, freq: 1850 + Math.random() * 450, q: 0.9, gain: 0.13, attack: 0.01 });
      playBurst({ duration: 0.08, freq: 420, q: 1.4, gain: 0.08, attack: 0.008 });
    }
  }

  function playChop() {
    ensureStarted();
    if (!initialized || muted) return;
    // Heavy block thud + crisp wood fiber split
    playTone({ duration: 0.16, startFreq: 165, endFreq: 48, type: 'triangle', gain: 0.36 });
    playBurst({ duration: 0.13, freq: 920, q: 1.1, gain: 0.32, attack: 0.002 });
    setTimeout(() => {
      playBurst({ duration: 0.18, freq: 2400, q: 1.8, filterType: 'highpass', gain: 0.18, attack: 0.003 });
    }, 38);
  }

  function playLoyly(heat = 0.7) {
    ensureStarted();
    if (!initialized || muted || !ctx) return;
    const dur = 2.6 + heat * 1.4;
    // Initial bright splash hiss + long sizzling stone steam
    playBurst({ duration: 0.55, freq: 3200, q: 0.7, filterType: 'highpass', gain: 0.28, attack: 0.02 });
    playBurst({ duration: dur, freq: 2200, q: 0.65, filterType: 'bandpass', gain: 0.24, pitchDrop: 0.35, attack: 0.05 });
    playBurst({ duration: dur * 0.85, freq: 950, q: 0.9, filterType: 'lowpass', gain: 0.16, attack: 0.08 });
  }

  function playStoke() {
    ensureStarted();
    if (!initialized || muted) return;
    playTone({ duration: 0.14, startFreq: 105, endFreq: 42, type: 'sine', gain: 0.24 });
    playBurst({ duration: 0.22, freq: 1600, q: 1.2, gain: 0.14, attack: 0.01 });
  }

  function playDoor() {
    ensureStarted();
    if (!initialized || muted) return;
    playTone({ duration: 0.26, startFreq: 195, endFreq: 145, type: 'sawtooth', gain: 0.045 });
    playBurst({ duration: 0.08, freq: 640, q: 2.2, gain: 0.09, attack: 0.004 });
  }

  function playOarSplash() {
    ensureStarted();
    if (!initialized || muted) return;
    playBurst({ duration: 0.32, freq: 720, q: 0.85, gain: 0.16, pitchDrop: 0.45, attack: 0.025 });
    playTone({ duration: 0.14, startFreq: 140, endFreq: 85, type: 'sine', gain: 0.06 });
  }

  function playWoodPickup() {
    ensureStarted();
    if (!initialized || muted) return;
    playTone({ duration: 0.08, startFreq: 210, endFreq: 115, type: 'triangle', gain: 0.15 });
    playBurst({ duration: 0.05, freq: 1100, q: 1.6, gain: 0.10, attack: 0.003 });
  }

  function playPour() {
    ensureStarted();
    if (!initialized || muted) return;
    playBurst({ duration: 0.52, freq: 1450, q: 1.35, filterType: 'bandpass', gain: 0.18, pitchDrop: 0.45, attack: 0.03 });
    playTone({ duration: 0.18, startFreq: 280, endFreq: 420, type: 'sine', gain: 0.06 });
  }

  function playVihta() {
    ensureStarted();
    if (!initialized || muted) return;
    playBurst({ duration: 0.16, freq: 2100, q: 0.9, filterType: 'bandpass', gain: 0.22, attack: 0.015 });
    setTimeout(() => {
      playBurst({ duration: 0.18, freq: 1850, q: 0.95, filterType: 'bandpass', gain: 0.20, attack: 0.015 });
    }, 240);
  }

  function playSnowThrow() {
    ensureStarted();
    if (!initialized || muted) return;
    playBurst({ duration: 0.14, freq: 1200, q: 0.8, filterType: 'bandpass', gain: 0.16, pitchDrop: 0.4, attack: 0.01 });
  }

  function playSnowImpact(isWater = false) {
    ensureStarted();
    if (!initialized || muted) return;
    if (isWater) {
      playOarSplash();
      return;
    }
    playTone({ duration: 0.075, startFreq: 120, endFreq: 45, type: 'sine', gain: 0.14 });
    playBurst({ duration: 0.11, freq: 1550, q: 1.1, gain: 0.15, attack: 0.005 });
  }

  function playReindeerCall() {
    ensureStarted();
    if (!initialized || muted) return;
    playBurst({ duration: 0.26, freq: 520, q: 1.4, filterType: 'lowpass', gain: 0.16, attack: 0.03 });
    playTone({ duration: 0.26, startFreq: 135, endFreq: 102, type: 'triangle', gain: 0.11 });
  }

  function toggleMute() {
    ensureStarted();
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.06);
    }
    return muted;
  }

  function update(time, dt, cameraPos, isInside, stormIntensity = 0) {
    if (!initialized || !ctx) return;

    const targetCutoff = isInside ? 1050 : 9500;
    exteriorFilter.frequency.setTargetAtTime(targetCutoff, ctx.currentTime, 0.18);

    // Wind gust modulation scaled by stormIntensity (blizzard)
    const gust = (0.055 + 0.035 * Math.sin(time * 0.27) + 0.02 * Math.sin(time * 0.71)) * (1 + stormIntensity * 2.1);
    windGain.gain.setTargetAtTime(isInside ? gust * 0.36 : gust, ctx.currentTime, 0.2);
    if (windBand) {
      windBand.frequency.setTargetAtTime(340 + stormIntensity * 320 + Math.sin(time * 0.4) * 55, ctx.currentTime, 0.25);
    }

    // Shoreline water lapping (louder near z <= 2)
    const distLake = Math.max(0, cameraPos.z - lakeEdgeZ);
    const lakeProx = clamp(1 - distLake / 16.0, 0.08, 1.0);
    const lapMod = 0.65 + 0.35 * Math.sin(time * 0.85);
    lakeGain.gain.setTargetAtTime((isInside ? 0.008 : 0.065) * lakeProx * lapMod, ctx.currentTime, 0.2);

    // Distance to fires (Mökki fireplace, Sauna stove & lakeside campfire)
    const dMokki = mokkiFirePos ? cameraPos.distanceTo(mokkiFirePos) : 99;
    const dSauna = saunaStovePos ? cameraPos.distanceTo(saunaStovePos) : 99;
    const dCamp = campfirePos ? cameraPos.distanceTo(campfirePos) : 99;
    const minFireDist = Math.min(dMokki, dSauna, dCamp);
    const fireProx = clamp(1 - minFireDist / 8.0, 0, 1);
    fireGain.gain.setTargetAtTime(fireProx * 0.11, ctx.currentTime, 0.12);

    // Subtle organic wood fire crackle pops
    if (fireProx > 0.08 && !muted) {
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.16 + Math.random() * 0.55;
        playBurst({
          duration: 0.028 + Math.random() * 0.03,
          freq: 2400 + Math.random() * 2600,
          q: 2.5,
          filterType: 'bandpass',
          gain: fireProx * (0.045 + Math.random() * 0.055),
          attack: 0.002,
        });
      }
    }
  }

  return {
    ensureStarted,
    playStep,
    playChop,
    playLoyly,
    playStoke,
    playDoor,
    playOarSplash,
    playWoodPickup,
    playPour,
    playVihta,
    playSnowThrow,
    playSnowImpact,
    playReindeerCall,
    toggleMute,
    update,
    get isMuted() {
      return muted;
    },
  };
}
