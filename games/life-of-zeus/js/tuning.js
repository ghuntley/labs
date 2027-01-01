// Every feel number for Long Live Zeus. Distances in world units (u),
// time in seconds (Sec) or milliseconds (Ms). y points up from the floor.
export const T = {
  // simulation
  stepSec: 1 / 60,
  maxCatchUpSteps: 6,
  viewW: 1280, viewH: 720,
  ceilingU: 640,

  // movement
  runSpeedU: 470,
  accelSec: 0.07,
  stopSec: 0.05,
  turnMult: 2,
  airControl: 0.85,
  overspeedDecaySec: 0.7,
  jumpHeightU: 200,
  jumpApexSec: 0.36,
  doubleJumpHeightU: 165,
  fallGravityMult: 1.7,
  jumpCutMult: 0.45,
  minHopSec: 0.08,
  apexHangBand: 0.15,
  apexGravityMult: 0.55,
  maxFallU: 1250,
  coyoteMs: 100,
  jumpBufferMs: 120,
  actionBufferMs: 180,
  dropThroughSec: 0.25,

  // dash
  dashSec: 0.16,
  dashSpeedMult: 2.9,
  dashCooldownSec: 0.42,
  dashExitMult: 1.25,
  dashGraceSec: 0.08,
  dashShockDmg: 6,
  perfectDodgeMs: 260,
  perfectDodgeStorm: 25,
  perfectSlowSec: 0.35,

  // body
  hurtboxScale: 0.62,
  pickupScale: 1.8,
  magnetU: 190,
  mercySec: 1.3,
  knockbackU: 420,
  hurtLockSec: 0.16,
  maxHp: 6,
  assistHp: 4,

  // strike
  strikeCooldownSec: 0.22,
  volleyEvery: 4,
  boltSpeedU: 1500,
  boltLifeSec: 0.62,
  boltDmg: 10,
  heavyDmg: 22,
  boltRadiusU: 16,
  aimRangeU: 820,
  aimBehindPenalty: 420,
  homingRadPerSec: 5,
  wailRadiusU: 210,
  wailCooldownSec: 0.42,
  wailDmg: 14,

  // storm and smite
  stormMax: 99,
  smiteCost: 33,
  stormPerHit: 1.7,
  stormPerKill: 5,
  stormRegenPerSec: 1.2,
  smiteDmg: 80,
  smiteRadiusU: 150,
  smiteCooldownSec: 0.45,
  smiteRangeU: 760,

  // combo
  comboWindowSec: 3.2,
  comboPerMult: 10,
  maxMult: 4,

  // foes
  foeWakeSec: 0.7,
  meleeTokens: 2,
  rangedTokens: 2,
  foeKnockDecay: 9,
  healDropChance: 0.1,
  healPityPerMiss: 0.05,

  // impact
  hitStopLightSec: 0.035,
  hitStopMedSec: 0.07,
  hitStopHeavySec: 0.13,
  hitFlashSec: 0.08,
  traumaDecayPerSec: 1.6,
  shakeMaxU: 16,
  shakeMaxDeg: 1.2,
  slowMoScale: 0.3,
  slowMoSec: 0.7,
  maxFlashesPerSec: 3,
  hpGhostDelaySec: 0.4,

  // camera
  camFollowK: 7,
  camLookAheadU: 110,
  camLookK: 2.2,
  camBossWeight: 0.35,

  // audio
  duckDb: 5,
  streakResetSec: 0.9,

  // flow
  retryDelaySec: 1.1,
  clearDelaySec: 2.6,
  hintAfterSec: 9,
  maxScore: 9_999_999,

  // switches for comparing feel
  on: {
    coyote: true, buffer: true, apexHang: true, hitStop: true, slowMo: true,
    homing: true, perfectDodge: true, tokens: true, squash: true, magnet: true,
  },
};

export const gravity = () => (2 * T.jumpHeightU) / (T.jumpApexSec * T.jumpApexSec);
export const launch = h => Math.sqrt(2 * gravity() * h);
