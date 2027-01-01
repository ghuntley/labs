// Every feel and balance number lives here, with units in the name.
// `feel` switches individual patterns off for comparison while tuning.
export const T = {
  // simulation
  stepHz: 60,
  maxCatchUpSteps: 6,

  // exploration movement (world pixels; one tile is 16 px)
  walkPxPerSec: 92,
  runPxPerSec: 138,
  accelSec: 0.06,
  stopSec: 0.05,
  turnAccelMul: 2,
  bodyHalfWPx: 5,
  bodyHalfHPx: 3,
  cornerSlipPx: 6,
  followGapPx: 15,
  interactReachPx: 22,
  interactConeDot: 0.2,
  interactBufferMs: 180,
  stickDeadZone: 0.18,
  stickCurve: 1.4,
  stickRadiusPx: 46,
  tapArriveDistPx: 3,
  walkCycleHz: 9,
  dustEverySteps: 2,

  // camera
  camFollowPerSec: 7,
  camLookAheadPx: 14,
  camLookAheadPerSec: 2.5,
  camBattlePerSec: 4,
  viewShortPx: 264,
  viewShortPortraitPx: 250,

  // encounters
  aggroRadiusPx: 54,
  contactRadiusPx: 13,
  enemyChasePxPerSec: 46,
  enemyLeashPx: 90,
  ambushGraceSec: 1.6,
  engageFreezeSec: 0.35,
  formationSec: 0.45,

  // menus and text
  repeatDelayMs: 220,
  repeatEveryMs: 70,
  textCharsPerSec: 60,
  toastSec: 2.8,
  bannerSec: 2.6,

  // battle clock
  atbFillPerSec: 34,          // gauge points per second at speed 10 (full = 100)
  atbStartMin: 25,
  atbStartMax: 70,
  enemyAtbStartMax: 45,
  enemyAtbMul: 0.85,
  bossAtbMul: 1.5,
  bossBusyFill: 0.6,
  focusBonus: 1.25,
  brokenSec: 3,
  actionGapSec: 0.15,
  waitModeDefault: true,
  autoDelaySec: 0.35,
  coopIdleSec: 14,            // an idle co-op hero acts on its own after this
  chargeSec: 3.2,             // telegraphed heavy attack wind-up

  // action durations (seconds the action holds the stage)
  durAttackSec: 0.62,
  durTechSec: 1.05,
  durComboSec: 1.6,
  durTripleSec: 2.3,
  durSummonSec: 2.4,
  durLimitSec: 1.9,
  durItemSec: 0.7,
  durEnemySec: 0.7,

  // timed strikes
  timingWindowMs: 260,
  timingPerfectMs: 90,
  timingBonus: 0.25,
  timingPerfectBonus: 0.5,
  guardTimedCut: 0.4,

  // damage model: enemy hits as a share of a typical hero's health
  foeHitOne: 0.2,
  foeHitAll: 0.12,
  foeCharge: 0.42,
  bossHitOne: 0.36,
  bossHitAll: 0.25,
  bossChargeOne: 0.75,
  bossChargeAll: 0.5,
  variance: 0.08,
  critChance: 0.08,
  critMul: 1.6,
  weakMul: 1.6,
  resistMul: 0.5,
  guardCut: 0.5,
  defScale: 60,
  comboHumanBonus: 0.3,       // Resonance when two people share a combo
  lastStandFrac: 0.5,         // once per battle a hit from above this fraction leaves 1 HP (off in raids)
  resolvePerHurt: 70,         // resolve gained per full health bar lost
  resolvePerAct: 7,
  resolveStart: 0,
  mpRegenOnAttack: 1,
  postBattleHealFrac: 0.35,
  postBattleMpFrac: 0.3,
  fleeChance: 0.75,
  assistDamageCut: 0.45,
  assistDamageBoost: 0.3,
  adaptiveStep: 0.12,
  adaptiveMax: 0.36,

  // impact
  hitStopLightMs: 50,
  hitStopHeavyMs: 110,
  hitStopKillMs: 150,
  flashMs: 80,
  knockbackPx: 6,
  knockbackSec: 0.18,
  shakeMaxPx: 6,
  shakeDecayPerSec: 1.8,
  slowMoScale: 0.3,
  slowMoSec: 0.6,
  barLagHoldSec: 0.4,
  barLagDrainPerSec: 1.5,
  numberRiseSec: 0.9,
  deathFadeSec: 0.7,
  countUpSec: 0.7,

  // teaching
  hintAfterIdleSec: 50,

  // audio
  musicFadeSec: 0.8,
  duckDb: 4,
  duckSec: 0.35,
  sfxPitchJitter: 0.06,
  maxVoicesPerSfx: 3,

  // network
  sendEveryMs: 120,
  interpDelayMs: 140,
  staleMs: 4000,
  retryMs: 1000,
  maxRetryMs: 20000,
  hubTickMs: 100,
  hubPushMs: 200,
};

export const feel = {
  hitStop: true,
  shake: true,
  flash: true,
  knockback: true,
  particles: true,
  lighting: true,
  lookAhead: true,
  cornerSlip: true,
  slowMo: true,
  timing: true,
  lastStand: true,
  adaptive: true,
};

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeIn = t => t * t * t;
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Timed strikes: 2 perfect, 1 good, 0 miss, from the absolute error in ms.
export const gradeTiming = errMs => (errMs <= T.timingPerfectMs ? 2 : errMs <= T.timingWindowMs ? 1 : 0);
