// Every feel and balance number for Eureka Rush. Units are in the names.
export const T = {
  // simulation
  stepSec: 1 / 60,

  // arena
  arenaHalfW: 17,
  arenaHalfD: 12,

  // movement
  moveSpeed: 9.2,
  accelSec: 0.07,
  brakeSec: 0.06,
  turnBoost: 2,
  iceAccelMul: 0.28,
  iceBrakeMul: 0.16,
  waterSpeedMul: 0.72,
  playerRadius: 0.6,
  hurtRadius: 0.42,
  carryDecaySec: 0.5,

  // dash
  dashSec: 0.17,
  dashSpeed: 30,
  dashCooldownSec: 0.75,
  dashBufferSec: 0.18,
  dashGraceSec: 0.1,
  dashExitKeep: 0.45,
  perfectDodgeSec: 0.22,

  // health
  maxHp: 100,
  mercySec: 1.0,
  lastStandHp: 30,
  regenDelaySec: 7,
  regenPerSec: 1.5,
  healDrop: 20,
  reviveSec: 2.2,
  reviveRadius: 2.6,
  selfReviveSec: 9,
  respawnShieldSec: 2,

  // zapper (automatic)
  zapRange: 10.5,
  zapEverySec: 0.2,
  zapDamage: 5,
  zapSpeed: 38,

  // number rounds
  roundCooldownSec: 0.32,
  roundBufferSec: 0.22,
  missLockSec: 1.1,
  roundSpeed: 34,
  lockStickM: 4,
  solveStaggerSec: 0.45,
  hintAfterFails: 2,

  // science surge
  surgeCooldownSec: 1.5,
  surgeBufferSec: 0.2,
  surgeRadius: 7.5,
  magnetPush: 24,
  magnetPull: 20,
  knockDecay: 4.2,
  crashSpeed: 7,
  crashDamage: 30,
  catchStunSec: 1.3,
  shockDamage: 34,
  shockStunSec: 1.4,
  zapReachM: 3.4,
  thermalDamage: 26,
  beamLength: 46,
  beamBounces: 3,
  beamWidth: 0.9,
  beamDamage: 34,
  beamSnapDeg: 14,

  // enemies
  spawnTellSec: 1.0,
  maxFoes: 22,
  attackTokens: 3,
  offscreenHoldM: 19,
  firstShotDelaySec: 1.6,
  foeShotSpeed: 8.5,

  // waves
  fodderScale: 1.8,
  extraCores: 1,
  introSec: 2.6,
  breatherSec: 3.5,
  stageEndSec: 5,

  // score
  scoreFoe: 20,
  scoreStep: 30,
  scoreSolve: 150,
  scorePerfect: 100,
  scoreScience: 40,
  scoreTag: 75,
  scoreRevive: 150,
  scoreRelay: 200,
  scoreBoss: 2500,
  streakPerMult: 4,
  maxMult: 5,
  maxScore: 9_999_999,

  // eureka meter
  eurekaMax: 100,
  eurekaSec: 10,
  eurekaPerSolve: 9,
  eurekaPerScience: 4,
  eurekaCooldownMul: 0.5,

  // drone
  droneEnergyMax: 100,
  droneRegen: 16,
  droneRunGapSec: 1.0,
  droneSpeed: 13,
  droneTurnDegPerSec: 720,
  droneZapDamage: 9,
  droneLaserDamage: 20,
  droneLaserLen: 16,
  droneNovaDamage: 22,
  droneNovaRadius: 4.2,
  droneShield: 20,
  droneShieldCdSec: 6,
  droneLeash: 13,
  hackPerCall: 34,
  manualHackPerSec: 14,
  manualHackRadius: 2.4,

  // code limits
  codeMaxChars: 1600,
  codeMaxLines: 40,
  codeMaxDepth: 6,
  codeMaxRepeat: 100,
  codeMaxVars: 24,
  codeMaxCallDepth: 8,
  codeMaxOpsPerRun: 20000,

  // pickups
  pickupRadius: 1.3,
  magnetRadius: 3.6,
  pickupLifeSec: 14,

  // feel
  hitStopLightSec: 0.03,
  hitStopHeavySec: 0.075,
  hitStopBossSec: 0.16,
  slowMoScale: 0.3,
  slowMoSec: 0.7,
  traumaDecay: 1.6,
  shakeMaxM: 0.55,
  shakeMaxDeg: 1.4,
  fovKickDeg: 4,

  // camera
  camPitchDeg: 52,
  camFitW: 31,
  camFov: 40,
  camFollow: 6,
  camLookAhead: 1.8,
  camThreatWeight: 0.18,

  // input
  stickDeadZone: 0.18,
  stickCurve: 1.4,
  touchStickPx: 56,

  // net
  sendHz: 10,
  retryMs: 1000,
  retryMaxMs: 15000,
};

// Switches for individual feel patterns.
export const F = {
  hitStop: true,
  slowMo: true,
  shake: true,
  buffering: true,
  perfectDodge: true,
  lastStand: true,
  attackTokens: true,
  lookAhead: true,
  fovKick: true,
  hitFlash: true,
};
