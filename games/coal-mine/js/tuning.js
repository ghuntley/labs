// Every feel and balance number for Hard Graft. Units are in the names.
// The shared pit rules (pit.js) keep their own copy of the few limits the
// hub enforces; tests assert the two agree.

export const T = {
  // Simulation
  stepSec: 1 / 60,
  maxCatchUpSec: 0.25,

  // Walking
  walkMps: 2.1,
  startSec: 0.16,
  stopSec: 0.14,
  loadedStartSec: 0.55,
  loadedStopSec: 0.4,
  turnRadPerSec: 9,
  loadedTurnRadPerSec: 3.6,
  bodyRadiusM: 0.34,
  strideM: 0.72,
  loadedStrideM: 0.5,

  // Load. `comfortKg` comes from the harness; load ratio = kg / comfortKg.
  freeLoadKg: 6,
  speedLossAtComfort: 0.5,
  speedLossMax: 0.68,
  overloadRatio: 1.6,
  uphillPenalty: 1.1,
  uphillLoadedPenalty: 0.9,
  downhillGain: 0.25,
  minSpeedMps: 0.6,

  // Surfaces: speed multiplier and grip
  mudSpeed: 0.58,
  mudLoadedSpeed: 0.46,
  waterSpeed: 0.74,
  rubbleSpeed: 0.82,
  plankSpeed: 1.12,
  stoopSpeed: 0.7,
  stoopBelowM: 1.75,

  // Wind (stamina), 0..100
  windMax: 100,
  windRegenPerSec: 15,
  windRegenWalkingPerSec: 6,
  windRegenRestPerSec: 24,
  windRegenDelaySec: 0.55,
  haulDrainPerSec: 1.7,
  haulUphillDrain: 4.4,
  mudDrain: 1.4,
  stoopDrain: 0.8,
  braceDrainPerSec: 3,
  windedUntil: 38,
  windedSpeed: 0.55,
  swingWind: 3.0,
  heavySwingWind: 4.2,
  heaveWindPerKg: 0.45,

  // Balance. lean in -1..1; ±1 is a fall.
  balanceFromRatio: 0.35,
  leanDrift: 0.55,
  leanBias: 0.5,
  leanTopHeavy: 0.9,
  leanInstability: 0.85,
  leanSelfRight: 1.5,
  leanDamping: 2.6,
  braceAccel: 3.4,
  steadyDamping: 5,
  steadySpeed: 0.55,
  turnLean: 0.22,
  kickRubble: 0.75,
  kickSleeper: 0.4,
  kickMud: 0.55,
  kickEveryM: 2.6,
  warnLean: 0.62,
  fallSec: 2.6,
  riseSec: 1.3,
  spillMin: 1,
  spillMax: 3,
  mercySec: 3,
  courseStability: 0.05,
  snugStability: 0.15,
  stabilityFloor: 0.78,

  // Hewing
  reachM: 2.3,
  liftSec: 0.95,
  cleanFrom: 0.7,
  cleanTo: 0.9,
  perfectFrom: 0.78,
  perfectTo: 0.85,
  overholdSec: 0.9,
  overholdWindPerSec: 9,
  downswingSec: 0.13,
  recoverSec: 0.62,
  glanceRecoverSec: 0.75,
  swingBufferMs: 260,
  minCharge: 0.12,
  dmgWeak: 3,
  dmgGood: 8,
  dmgClean: 12,
  dmgPerfect: 15,
  dmgOverhold: 6,
  cleatMult: 1.5,
  cleatRadiusM: 0.15,
  streakStep: 0.06,
  streakMax: 5,
  maxHit: 60,
  lodgeChance: 0.09,
  lodgeAfter: 0.35,
  wrenches: 3,
  wrenchSec: 0.22,
  leverSec: 2.6,
  edgeLossPerHit: 0.3,
  edgeMin: 0.55,
  sharpenSec: 3.2,
  aimMps: 1.5,
  hitStopMs: 55,
  hitStopCleanMs: 85,
  hitStopBreakMs: 120,

  // Handling lumps
  pickReachM: 1.7,
  heaveBaseSec: 1.3,
  heavePerKgSec: 0.12,
  heaveDecay: 0.9,
  tapCreditSec: 0.4, // each fresh press shoves a held job along
  tapGraceSec: 0.6,
  splitSec: 2.2,
  knapSec: 1.6,
  setDownSec: 0.9,
  shoulderSec: 1.5,
  unloadBaseSec: 0.9,
  unloadPerKgSec: 0.06,
  drinkSec: 1.8,
  teaWind: 70,
  teaRegenSec: 40,

  // Mates
  helpReachM: 2.4,
  shoulderRelief: 0.45,
  shoulderSteady: 0.6,
  helpUpSec: 0.8,

  // Camera
  camDistM: 3.0,
  camShoulderM: 0.55,
  camHeightM: 1.55,
  camFollowK: 10,
  camAutoK: 1.6,
  camAutoDelaySec: 1.2,
  fovDeg: 62,
  lookRadPerPx: 0.0042,
  touchLookRadPerPx: 0.0065,
  keyTurnRadPerSec: 2.2,
  bobM: 0.025,
  shakeDecayPerSec: 1.8,
  shakeMaxM: 0.06,
  shakeMaxRad: 0.025,

  // Input
  stickDeadRatio: 0.16,
  stickPower: 1.5,
  stickRadiusPx: 56,
  repeatDelayMs: 220,
  repeatEveryMs: 90,

  // Interface
  countUpSec: 0.9,
  toastSec: 3.6,
  hintAfterSec: 25,
  captionSec: 5.5,

  // Network
  sendSec: 0.12,
  peerDelayMs: 140,
  retryMs: 1000,
  retryMaxMs: 20000,
};

// Pattern switches, for comparing feel with and without each one.
export const F = {
  swingBuffer: true,
  hitStop: true,
  cleat: true,
  lodging: true,
  streak: true,
  balance: true,
  mercy: true,
  camAuto: true,
  headBob: true,
  dulling: true,
};

// `?pace=quick` compresses labour for automated runs. It never saves or ranks.
export const PACE = { work: 1, move: 1 };
export function quickPace() {
  PACE.work = 8;
  PACE.move = 2.2;
}

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const wrap = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
