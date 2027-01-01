// Every feel and balance number lives here. Units are in the names.
// Shared combat rules (enemy health, stage timing) are in rules.js.
export const T = {
  // --- simulation
  stepHz: 120,
  maxFrameSec: 0.1,

  // --- flight envelope (formation space, metres)
  boxHalfWidthM: 24,
  boxHalfHeightM: 12,
  strafeMps: 48,
  climbMps: 30,
  accelSec: 0.14,          // time to reach full strafe speed
  brakeSec: 0.11,          // time to stop
  reverseMul: 1.8,         // faster when reversing
  edgeSoftM: 6,            // ease off near the envelope edge
  pointerResp: 5,          // 1/s, how hard the jet chases a pointer target
  aimDepthM: 300,
  aimGainX: 6.5,           // reticle travels this many times further than the jet
  aimGainY: 6,
  aimBiasYM: 18,
  aimLeadSec: 0.25,
  bankMaxDeg: 70,
  bankDegPerMps: 1.5,
  pitchDegPerMps: 0.6,
  yawDegPerMps: 0.25,
  attitudeResp: 10,        // 1/s
  stickDeadzone: 0.14,
  stickCurve: 1.5,

  // --- afterburner
  boostSurgeM: 14,         // how far ahead of the formation boost carries you
  boostSurgeResp: 2.5,
  boostOverspeed: 0.5,     // extra scenery speed while burning
  boostDrainPerSec: 0.28,
  boostRegenPerSec: 0.06,
  boostMinStart: 0.12,
  boostPerKill: 0.05,
  boostPerDodge: 0.15,
  boostScoreMul: 1.5,
  boostLockMul: 1.7,
  boostShakeSec: 0.8,      // burning this long breaks missile locks

  // --- barrel roll
  rollSec: 0.6,
  rollShiftM: 12,
  rollInvulnSec: 0.55,
  rollCooldownSec: 0.45,
  rollBufferSec: 0.22,
  perfectDodgeSec: 0.5,    // a threat this close to impact makes it perfect
  dodgeWindowSec: 1.6,
  doubleTapSec: 0.26,

  // --- cannon
  cannonRps: 15,
  cannonDamage: 4,
  cannonRangeM: 650,
  cannonSpeedMps: 1600,
  cannonConeDeg: 2.5,
  cannonAssistDeg: 5,      // with aim assist on
  cannonTapSec: 0.25,      // a tap fires at least this long

  // --- lock-on and missiles
  lockMax: 6,
  lockMaxOverdrive: 8,
  lockRangeM: 650,
  lockMinM: 60,
  lockConeDeg: 8,
  lockAcquireSec: 0.18,
  lockRepeatSec: 0.35,     // extra locks on tough targets
  lockKeepSec: 3,          // locks persist after leaving the cone
  lockGraceSec: 0.15,      // acquisition progress survives brief slips
  snapConeDeg: 20,         // firing with no lock picks a target this close
  missileDamage: 40,
  missileMax: 50,
  missileStart: 36,
  missileSalvoGapSec: 0.07,
  missileCooldownSec: 0.3,
  missileBufferSec: 0.25,
  missileSpeedMps: 650,
  missileAccelMps2: 1400,
  missileTurn: 6,
  missileLifeSec: 4,
  missileTrickleSec: 1.5,  // slow recharge when nearly dry
  missileTrickleBelow: 12,
  resupplyMissiles: 8,
  stageResupply: 24,

  // --- damage
  armorMax: 100,
  lives: 3,
  maxLives: 6,
  hurtRadiusM: 4,
  nearMissM: 12,
  mercySec: 1.2,
  lastStandAbove: 40,      // one hit from above this armor leaves a sliver instead of killing
  respawnSec: 2.4,
  spawnShieldSec: 3,
  gunDamage: 12,
  missileHitDamage: 34,
  flakDamage: 24,
  collisionDamage: 25,
  extraLifeEvery: 250000,
  repairAmount: 30,
  stageRepair: 35,
  rescueRepair: 20,
  assistDamageMul: 0.5,

  // --- threats
  maxAttackers: 2,
  maxIncoming: 2,
  telegraphSec: 0.7,
  attackGapSec: 0.9,
  firstAttackMinSec: 0.8,
  firstAttackMaxSec: 2.4,
  firstShotGraceSec: 5,
  enemyMissileSpeedMps: 200,
  enemyMissileLatMps: 38,  // lateral chase speed near the player
  enemyMissileLifeSec: 7,
  enemyMissileCommitM: 50, // inside this range a missile stops steering
  enemyGunSpeedMps: 560,
  enemyGunBurst: 5,
  enemyGunGapSec: 0.09,
  enemyAimErrM: 3.5,
  flakWarnSec: 1.3,
  flakRadiusM: 10,
  coverEverySec: 14,

  // --- pickups
  pickupRadiusM: 9,
  pickupMagnetM: 22,
  pickupSpeedMps: 160,
  pickupChance: 0.045,

  // --- scoring
  chainWindowSec: 4,
  chainPerStep: 5,
  chainMaxMul: 4,
  multiKillWindowSec: 1.0,
  multiKillPoints: 50,
  assistFrac: 0.4,
  crossfirePoints: 150,
  savePoints: 1000,
  dodgePoints: 200,
  perfectPoints: 600,
  nearMissPoints: 100,
  skimPointsPerSec: 50,
  skimHeightM: 50,
  objectivePoints: 5000,
  clearPoints: 2000,
  noHitPoints: 3000,
  overdriveScoreMul: 2,
  linkRangeM: 22,

  // --- wingmen
  botDps: 20,
  botMissileEverySec: 7,
  botSpeedMps: 30,

  // --- feel
  traumaDecayPerSec: 1.5,
  traumaPerKill: 0.1,
  traumaPerBigKill: 0.45,
  traumaPerHurt: 0.6,
  traumaPerLaunch: 0.05,
  shakeMaxDeg: 1.5,
  shakeMaxM: 0.6,
  hitStopSec: 0.06,
  slowMoScale: 0.35,
  slowMoSec: 0.8,
  hitFlashSec: 0.08,

  // --- camera
  camDistM: 30,
  camHeightM: 6,
  camFollowX: 0.78,
  camFollowY: 0.75,
  camResp: 8,
  camRollFrac: 0.14,
  camPathRoll: 1.0,
  fovDeg: 58,
  fovBoostDeg: 12,
  fovResp: 4,
  camBoostPullM: 3,

  // --- feedback ui
  bannerSec: 2.8,
  popupSec: 1.1,
  lowArmor: 30,
  hintAfterSec: 6,

  // --- network
  sendHz: 10,
  interpDelayMs: 150,
  retryMs: 1000,
  retryMaxMs: 15000,
};

// Switches for individual feel patterns.
export const F = {
  aimAssist: true,
  hitStop: true,
  slowMo: true,
  mercy: true,
  attackTokens: true,
  firstShotMisses: true,
  inputBuffer: true,
  missileTrickle: true,
  lockGrace: true,
  edgeSoftening: true,
  overspeed: true,
  adaptive: true,
  lastStand: true,
};
