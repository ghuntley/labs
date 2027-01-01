// Every feel number in one place. Units are in the names.
export const T = {
  // switches for individual feel patterns
  on: {
    buffer: true, autoApproach: true, hitStop: true, shake: true, flash: true, knockback: true,
    lastStand: true, coyote: true, camFollow: true, fovKick: true, decals: true, adaptive: true, magnetism: true,
  },

  // simulation
  stepSec: 1 / 60,
  maxCatchUpSec: 0.25,

  // movement
  runSpeedMps: 8.2,
  strideBonusRatio: 1.55, // out-of-combat "quickened stride"
  strideDelaySec: 4,
  accelSec: 0.09,
  stopSec: 0.06,
  turnBoostRatio: 2,
  turnRatePerSec: 16,
  bodyRadiusM: 0.45,
  jumpHeightM: 1.25,
  jumpApexSec: 0.34,
  fallGravityRatio: 1.5,
  airControlRatio: 0.7,
  coyoteTimeMs: 100,
  jumpBufferMs: 120,
  stepUpM: 0.6,

  // sidestep
  dodgeDistM: 6.5,
  dodgeSec: 0.24,
  dodgeIFrameSec: 0.32,
  dodgeCdSec: 3.5,
  dodgeCarryRatio: 0.35,

  // input
  stickRadiusPx: 56,
  stickDeadRatio: 0.16,
  stickPower: 1.4,
  dragThresholdPx: 7,
  orbitRadPerPx: 0.0062,
  tapPickPadPx: 26,

  // combat
  gcdSec: 1.0,
  queueWindowMs: 350,
  meleeRangeM: 3.6,
  rangeSlackM: 1.2,
  tabRangeM: 42,
  tabConeRad: 1.25,
  autoAttackSec: 1.6,
  autoAttackMult: 0.45,
  critChance: 0.08,
  critPityStep: 0.012,
  critMult: 1.75,
  essenceMax: 100,
  essenceDecayPerSec: 4,
  combatLingerSec: 5,
  regenOutPerSec: 0.07,
  regenDelaySec: 4,
  lastStandAboveRatio: 0.35, // a single blow from above this leaves 1 health
  lastStandCdSec: 60,
  flaskHealRatio: 0.45,
  flaskCdSec: 20,
  flaskCharges: 3,
  pactCostRatio: 0.15,
  pactDmgRatio: 1.25,
  pactLeechRatio: 0.15,
  assistTakenRatio: 0.6,
  adaptiveMaxRatio: 0.15,
  respawnDelaySec: 2.5,
  approachTimeoutSec: 4,
  lungeM: 1.8,

  // interaction
  interactM: 5,
  gatherSec: 0.9,
  lootMagnetM: 5,
  lootDelaySec: 0.9,
  recallSec: 3,

  // impact
  hitStopLightMs: 35,
  hitStopHeavyMs: 75,
  hitStopKillMs: 110,
  flashMs: 90,
  knockbackM: 0.35,
  recoilSec: 0.45, // how long a beast reels from a blow
  recoilRatio: 1,
  bossFallSec: 1.6,
  traumaDecayPerSec: 1.6,
  shakeMaxM: 0.45,
  shakeMaxRad: 0.025,
  hitParticles: 12,
  killParticles: 34,
  maxParticles: 1400,
  maxDecals: 48,
  slowMoRatio: 0.3,
  slowMoSec: 0.9,
  vibrateHitMs: 18,
  vibrateHeavyMs: 60,

  // camera
  camDistM: 9.5,
  camMinM: 4,
  camMaxM: 22,
  camPitchRad: 0.27,
  camMinPitchRad: -0.05,
  camMaxPitchRad: 1.25,
  camHeightM: 1.9,
  camFollowPerSec: 14,
  camVertPerSec: 6,
  camAutoPerSec: 1.6,
  camAutoDelaySec: 1.2,
  camFovDeg: 55,
  fovKickDeg: 7,
  bossZoomM: 5,
  lookAheadSec: 0.06,

  // interface
  barLagSec: 0.4,
  barDrainPerSec: 0.9,
  floatTextSec: 1.1,
  toastSec: 3.2,
  bannerSec: 3.4,
  hintAfterSec: 50,

  // audio
  voiceCap: 28,
  pitchJitterRatio: 0.07,
  duckRatio: 0.55,
  duckSec: 0.4,
  musicFadeSec: 1.5,

  // network
  sendSec: 0.1,
  interpSec: 0.12,
  retryMs: 1500,
  retryMaxMs: 30000,
  saveEverySec: 45,
};

export const QUALITY = {
  high: { label: 'High', pixelRatio: 1.75, shadows: 2048, bloom: true, grass: 1, msaa: 4, maxPixels: 3.7e6 },
  medium: { label: 'Medium', pixelRatio: 1.25, shadows: 1024, bloom: true, grass: 0.6, msaa: 0, maxPixels: 1.6e6 },
  low: { label: 'Low', pixelRatio: 0.85, shadows: 0, bloom: false, grass: 0.3, msaa: 0, maxPixels: 0.7e6 },
};
