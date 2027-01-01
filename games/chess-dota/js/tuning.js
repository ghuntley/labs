// Feel tuning for Gambitfall. Match rules live in core/rules.js.
// Each switch in `on` turns one pattern off so it can be compared.
export const F = {
  on: {
    shake: true, flash: true, hitStop: true, squash: true, lean: true, recoil: true, particles: true, debris: true, scorch: true,
    numbers: true, slowmo: true, lookahead: true, buffer: true, aimAssist: true, ducking: true, haptics: true, streakPitch: true,
    ambient: true, dynRes: true, barLag: true, idle: true, threatTiles: true, clockTicks: true, clockFly: true,
  },
  // Input
  bufferMs: 250,            // an early press is remembered this long
  pickPadPx: 14,
  touchPickPadPx: 30,
  holdMoveRepeatMs: 120,
  stickDeadZone: 0.18,
  stickCurve: 1.3,
  stickRadiusPx: 56,
  aimDragPx: 18,            // drag this far from a button to aim by hand
  aimDragRangePx: 90,
  tapMaxMs: 350,
  assistConeDeg: 50,

  // Camera
  camDist: 22, camMinDist: 13, camMaxDist: 32, camPortraitDist: 27,
  camPitchDeg: 56, camFovDeg: 36,
  camFollowK: 9, camZoomK: 10, camZoomStep: 1.12,
  camLookahead: 1.6, camLookaheadK: 2.2,

  // Pieces
  heroScale: 1.2, creepScale: 1.1, kingScale: 1.5, towerScale: 0.72, bossScale: 1.1,
  turnK: 16,
  hopHeight: 0.12, hopRate: 2.6,
  leanDeg: 9,
  landSquash: 7, squashK: 14, // spring impulse and stiffness
  leapHeight: 1.5,
  lungeDist: 0.35, knockDist: 0.14,
  swingSec: 0.38, castSec: 0.45,
  spawnSec: 0.4, corpseSec: 1.6, toppleSec: 0.5,

  // Impact
  hitFlashSec: 0.1,
  hitStopMs: 45, heavyStopMs: 90,
  traumaDecayPerSec: 1.7, shakeMax: 0.55, shakeRollDeg: 1.0,
  traumaHit: 0.08, traumaHeavy: 0.28, traumaUlt: 0.45, traumaKill: 0.35, traumaTower: 0.6, traumaMate: 1,
  slowmoScale: 0.25, slowmoSec: 1.8,
  endDelaySec: 3.6,

  // Interface
  barLagDelaySec: 0.4, barLagPerSec: 1.4,
  numberSec: 0.9, markerSec: 0.5, bannerSec: 2.6, toastSec: 1.8, feedSec: 6,
  hudHz: 12, minimapHz: 8,
  goldRollK: 12,
  hintIdleSec: 12,
  lowHpFrac: 0.3,

  // Blitz clocks
  clockTenthsSec: 20,       // show tenths below this
  clockTickSec: 10,         // audible ticks in the final seconds
  clockWarnSec: 20,         // second warning, after time trouble
  clockPopSec: 1.3,         // how long a +2s tag lingers
  clockFlySec: 0.55,        // time for earned seconds to fly to the clock
  clockRollK: 14,
  starGapMs: 320,

  // Audio
  maxVoices: 18, pitchJitter: 0.07, duckDepth: 0.5, duckSec: 0.5, streakResetSec: 4, hearRange: 16,

  // Network
  sendMs: 100, correctK: 10, snapDist: 4,
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeBack = t => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// Round dead zone, rescaled and curved.
export function shapeStick(x, y, dz = F.stickDeadZone, curve = F.stickCurve) {
  const l = Math.hypot(x, y);
  if (l < dz) return [0, 0];
  const m = Math.min(1, (l - dz) / (1 - dz)) ** curve;
  return [x / l * m, y / l * m];
}

// One remembered press.
export class Buffer {
  constructor(ms = F.bufferMs) { this.ms = ms; this.a = null; this.t = 0; }
  push(a, now) { if (!F.on.buffer) return; this.a = a; this.t = now; }
  take(now) { const a = this.a && now - this.t <= this.ms ? this.a : null; this.a = null; return a; }
  peek(now) { if (this.a && now - this.t > this.ms) this.a = null; return this.a; }
  clear() { this.a = null; }
}
