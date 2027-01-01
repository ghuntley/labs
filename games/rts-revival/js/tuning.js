// Feel tuning for Crownswell. Match rules live in core/rules.js.
export const F = {
  on: {
    shake: true, flash: true, recoil: true, squash: true, particles: true, debris: true, scorch: true,
    inertia: true, pickAssist: true, slowmo: true, ducking: true, haptics: true,
    streakPitch: true, countUp: true, hints: true, reveal: true, dynRes: true,
  },
  // Input
  dragThresholdPx: 6,
  touchDragThresholdPx: 12,
  doubleClickMs: 320,
  longPressMs: 320,
  pickPadPx: 10,
  touchPickPadPx: 24,
  attackSnapCells: 1.2, // right-clicks this close to an enemy still attack it
  // Camera
  camMinDist: 16, camMaxDist: 78, camStartDist: 42, camTouchDist: 50,
  camPitchNearDeg: 46, camPitchFarDeg: 60, camFovDeg: 38,
  camPanCellsPerSec: 34, camAccelSec: 0.08, camStopSec: 0.06,
  camEdgePx: 6, camZoomStep: 1.14, camZoomK: 14, camGlideK: 9,
  camInertiaDecayK: 5, camInertiaMax: 80,
  revealSec: 2.2,
  // Units
  turnK: 14,
  unitScale: 1.4,
  spawnPopSec: 0.35, selectPulseSec: 0.25,
  recoilCells: 0.18, lungeCells: 0.4, knockCells: 0.15,
  hitFlashSec: 0.09, barLagDelaySec: 0.35, barLagDrainPerSec: 1.6,
  corpseSec: 3,
  // Impact
  traumaDecayPerSec: 1.6, shakeMaxCells: 0.7, shakeRollDeg: 0.8,
  traumaSiege: 0.06, traumaRaze: 0.45, traumaPower: 0.4, traumaChampion: 0.3, traumaHq: 1,
  slowmoScale: 0.3, slowmoSec: 1.6,
  maxParticles: 2400, maxScorch: 80,
  // Interface
  markerSec: 0.6, toastSec: 2.6, alertCooldownSec: 12, bannerSec: 2.8,
  countUpK: 10, hintIdleSec: 25, minimapHz: 10, hudHz: 8,
  // Audio and network
  maxVoices: 16, pitchJitter: 0.07, duckDepth: 0.55, duckSec: 0.4, heartbeatMs: 110,
};

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeBack = t => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
