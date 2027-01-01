// Every feel and pacing number in one place. Units are in the names.
export const T = {
  // simulation
  simHz: 20,
  maxCatchUpSteps: 6,
  arenaRadiusM: 27,
  gateRadiusM: 31,

  // movement
  runSpeedMps: 7.6,
  backpedalFactor: 0.6,
  accelS: 0.07,
  stopS: 0.06,
  turnAccelFactor: 2,
  turnRateRadS: 3.4,
  faceRateRadS: 16,
  jumpHeightM: 1.15,
  jumpApexS: 0.36,
  fallGravityFactor: 1.35,
  jumpBufferMs: 120,
  airControl: 0.7,
  bodyRadiusM: 0.6,

  // evade roll
  rollDistM: 6,
  rollS: 0.34,
  rollInvulnS: 0.3,
  rollCooldownS: 5,
  rollCarry: 0.5,
  perfectDodgeMs: 350,

  // input
  queueMs: 400,
  gcdS: 1.0,
  rangeSlackM: 1.5,
  tabRangeM: 40,
  tabConeDeg: 75,
  stickDeadZone: 0.18,
  stickCurve: 1.5,
  clickSlopPx: 6,
  mouseRadPerPx: 0.0055,
  touchRadPerPx: 0.0075,
  refuseGapMs: 350,

  // camera
  camDistM: 9.5,
  camMinM: 3.5,
  camMaxM: 18,
  camPitch: 0.36,
  camFollowK: 14,
  camZoomK: 10,
  camHeightM: 2.0,
  camFovDeg: 55,
  camAutoFollowK: 2.2,
  camThreatWeight: 0.12,
  camRollFovDeg: 5,

  // impact
  hitStopLightMs: 35,
  hitStopHeavyMs: 75,
  hitStopKillMs: 110,
  hitFlashMs: 90,
  shakeDecayPerS: 1.6,
  shakeMaxM: 0.35,
  shakeMaxDeg: 1.4,
  knockbackM: 0.5,
  slowMoScale: 0.3,
  slowMoS: 0.9,
  corpseS: 5,
  maxCorpses: 14,

  // combat rules
  threatMeleePull: 1.1,
  threatRangedPull: 1.3,
  telegraphGraceM: 0.35,
  critMult: 1.75,
  variancePct: 8,
  reviveHpPct: 50,
  reviveChannelS: 2.5,
  reviveRangeM: 3,
  spawnGraceS: 1.0,
  potionHealPct: 40,
  potionCooldownS: 40,
  interruptLockS: 3,

  // opposition
  foeHp: 0.9,
  foeHpGrowth: 0.27,
  foeDmg: 1,
  foeDmgGrowth: 0.17,
  bossHp: 0.9,
  bossDmg: 1,
  packScale: 1.6,
  packGapS: 9,
  botLapse: 0.12,
  allyPower: 0.8,

  // pacing
  firstPrepS: 12,
  prepS: 30,
  bossPrepS: 40,
  maxAlive: 16,
  spawnGapS: 0.35,
  parTimeS: 40,
  bossParTimeS: 85,
  endDelayS: 3.5,

  // crowd favour
  favourPerKill: 1.6,
  favourPerInterrupt: 10,
  favourPerDodge: 3,
  favourZonePerS: 3.5,
  favourDecayPerS: 0.8,
  favourCampS: 9,
  favourCampRadiusM: 5,
  favourZoneRadiusM: 6,
  favourZoneMoveS: 22,
  roarS: 10,

  // interface
  barLagMs: 400,
  barDrainS: 0.35,
  combatTextS: 1.1,
  bannerS: 3,
  hintAfterS: 6,

  // audio
  duckDb: 5,
  duckS: 0.4,
  pitchJitter: 0.07,
  maxVoices: 24,

  // network
  sendHz: 10,
  interpMs: 130,
  maxScore: 9999990,
};

// Switches for individual feel patterns.
export const F = {
  queue: true,
  hitStop: true,
  hitFlash: true,
  knockback: true,
  slowMo: true,
  autoFace: true,
  autoTarget: true,
  camFollow: true,
  fovKick: true,
  favour: true,
};
