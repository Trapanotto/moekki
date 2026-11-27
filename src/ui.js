export function createUI() {
  const reticleEl = document.getElementById('reticle');
  const promptEl = document.getElementById('prompt');
  const toastEl = document.getElementById('toast');
  const hintEl = document.getElementById('hint');
  const steamEl = document.getElementById('steam-vignette');

  let toastTimeout = null;
  let hintDismissed = false;

  const autoHideTimer = setTimeout(() => {
    fadeHint();
  }, 11000);

  function fadeHint() {
    if (hintDismissed) return;
    hintDismissed = true;
    clearTimeout(autoHideTimer);
    if (hintEl) hintEl.classList.add('hidden');
  }

  function setPrompt(text) {
    if (!promptEl || !reticleEl) return;
    if (text) {
      promptEl.textContent = `[E] ${text}`;
      promptEl.classList.add('visible');
      reticleEl.classList.add('active');
    } else {
      promptEl.classList.remove('visible');
      reticleEl.classList.remove('active');
    }
  }

  function showToast(text, duration = 2200) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('visible');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, duration);
  }

  function setSteamVignette(intensity) {
    if (!steamEl) return;
    steamEl.style.opacity = String(Math.max(0, Math.min(0.85, intensity * 0.85)));
  }

  return {
    fadeHint,
    setPrompt,
    showToast,
    setSteamVignette,
  };
}
