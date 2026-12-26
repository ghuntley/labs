import { storage } from '../../progress.js';
import { tuning } from './tuning.js';

// A device preference, never part of the workshop or leaderboard payload.
export function motionSettings(scene) {
  const key = 'toward_the_sky_reduce_motion_v1';
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.getElementById('reduce-motion');
  const overlay = document.getElementById('fx-flash');
  const fx = tuning.effects;
  let preferStill = storage.get(key) === 'true';
  let flashLeftSec = 0, cooldownSec = 0;

  function clear() {
    flashLeftSec = 0;
    overlay.style.opacity = '0';
  }
  function sync() {
    toggle.disabled = system.matches || !fx.enabled;
    scene.reducedMotion = toggle.checked = toggle.disabled || preferStill;
    document.getElementById('motion-system').hidden = !system.matches;
    document.body.classList.toggle('reduced-motion', scene.reducedMotion);
    if (scene.reducedMotion) clear();
  }
  toggle.onchange = () => {
    preferStill = toggle.checked;
    storage.set(key, String(preferStill));
    sync();
  };
  system.addEventListener('change', sync);
  sync();

  return {
    clear,
    flash(color) {
      if (scene.reducedMotion || cooldownSec > 0 || !fx.flashOpacityRatio || !fx.flashFadeSec) return;
      cooldownSec = fx.flashSpacingSec;
      flashLeftSec = fx.flashFadeSec;
      overlay.style.setProperty('--flash', color);
      overlay.style.opacity = String(fx.flashOpacityRatio);
    },
    tick(dt) {
      cooldownSec = Math.max(0, cooldownSec - dt);
      if (flashLeftSec <= 0) return;
      flashLeftSec = Math.max(0, flashLeftSec - dt);
      overlay.style.opacity = String(fx.flashOpacityRatio * flashLeftSec / fx.flashFadeSec);
    },
  };
}
