// Every feel and balance number for Ludicrous Compute. Distances are arena
// units (the floor is 1200 x 700), times are seconds unless named Ms.
// Shared with the realtime hub, so keep this module free of browser APIs.

export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 6,

  // Floor
  arenaW: 1200,
  arenaH: 700,
  wallPad: 26,
  baseInset: 105,
  baseRadius: 84,
  bodyRadius: 24,

  // Movement
  runSpeed: 320,
  accelSec: 0.08,
  stopSec: 0.06,
  turnMul: 2,
  iceAccelMul: 0.32,
  iceStopMul: 0.16,
  loadSlowPerUnit: 0.028,
  loadSlowMax: 0.3,
  stickDeadZone: 0.18,
  stickCurve: 1.5,

  // Ludicrous boost
  boostCharges: 2,
  boostRechargeSec: 2.4,
  boostSec: 0.17,
  boostSpeedMul: 3.1,
  boostCarryMul: 1.25,
  boostCarryDecaySec: 0.5,
  boostGraceSec: 0.1,
  inputBufferSec: 0.18,
  closeCallSec: 0.25,

  // Pickups
  grabRadius: 46,
  magnetRadius: 72,
  magnetPull: 900,
  dropSec: 0.7,
  itemLifeSec: 22,
  spillLifeSec: 7,
  spillLockSec: 0.55,
  maxItems: 46,
  maxLoad: 14,

  // Banking multiplier tiers: [load needed, multiplier]
  tiers: [[0, 1], [3, 1.25], [6, 1.5], [10, 2]],

  // Posting
  postCooldownSec: 6,
  postSpeed: 980,
  postRange: 760,
  postRadius: 46,
  postGrabRadius: 70,
  postAimConeDeg: 40,
  postTouchConeDeg: 90,
  distractSec: 1.3,
  distractImmuneSec: 3.5,

  // Snagging a chip off a rival's stack mid-boost
  snagRadius: 70,
  snagCount: 2,
  snagCooldownSec: 6,
  snagGapSec: 4,

  // Getting caught
  hurtRadius: 15,
  spillFrac: 0.4,
  stuckSec: 0.75,
  coopStuckSec: 2.2,
  mercySec: 1.6,
  rescueRadius: 70,

  // Hype and going viral
  hypeMax: 100,
  hypePerGpu: 1.2,
  hypePerToken: 0.6,
  hypePerGold: 10,
  hypePerCell: 12,
  hypeCloseCall: 12,
  hypePost: 7,
  hypeSnag: 7,
  hypeBigBank: 4,
  hypeRescue: 15,
  viralSec: 7,
  viralWarnSec: 2,
  viralMagnet: 200,
  viralMul: 1.5,
  viralSpeedMul: 1.15,

  // Rival moves
  reviewTrackSec: 0.7,
  reviewTrackSpeed: 420,
  reviewLockSec: 0.55,
  reviewRadius: 104,
  railWarnSec: 0.75,
  railSec: 4.5,
  railLen: 300,
  railThick: 16,
  essayWarnSec: 0.85,
  essayRollSec: 0.75,
  essayWidth: 140,
  limitWarnSec: 0.8,
  limitSec: 5,
  limitRadius: 120,
  limitSlowMul: 0.5,
  thinkSec: 2.8,
  thinkRadius: 330,
  thinkMax: 4,
  thinkBuffSec: 4,
  refuseWarnSec: 0.6,
  refuseSec: 4.5,
  refuseRadius: 150,

  // Round flow
  countdownSec: 2.4,
  roundSec: 75,
  surgeAtSec: 55,
  surgeMul: 1.5,
  overtimeMaxSec: 20,

  // Co-op
  syncWindowSec: 3,
  syncMul: 1.25,
  rubberBand: 0.08,
  rubberIncome: 0.2,

  // Style points (leaderboard score only)
  ptsPerCompute: 10,
  ptsCloseCall: 250,
  ptsPost: 150,
  ptsSnag: 200,
  ptsRescue: 300,
  ptsSync: 200,
  ptsWin: 3000,
  ptsPerSecLeft: 60,
  maxScore: 9999999,
};

// Switches for comparing feel with and without each pattern.
export const FEEL = {
  inputBuffer: true,
  boostGrace: true,
  hitStop: true,
  shake: true,
  slowMo: true,
  magnet: true,
  aimAssist: true,
  rubberBand: true,
  squash: true,
};

// Presentation only.
export const FX = {
  hitStopLightSec: 0.035,
  hitStopMedSec: 0.08,
  hitStopHeavySec: 0.16,
  traumaDecayPerSec: 1.6,
  shakeMaxFrac: 0.012,
  shakeMaxDeg: 1.2,
  slowMoScale: 0.3,
  slowMoSec: 0.7,
  squashMax: 0.3,
  squashStiffness: 320,
  squashDamping: 18,
  leanDeg: 8,
  camZoomViral: 1.04,
  streakResetSec: 0.9,
  countUpSec: 0.8,
  duckDb: 5,
  duckSec: 0.35,
  maxParticles: 420,
  vibrateTapMs: 18,
  vibrateHitMs: 120,
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
