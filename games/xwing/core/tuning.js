// Every number that shapes how the game feels. Units are in the names.

export const T = {
  // simulation
  stepHz: 60,
  maxCatchUpSteps: 6,
  hubStepHz: 20,
  hubPublishHz: 10,

  // flight
  cruiseSpeedMps: 150,
  boostSpeedMps: 270,
  brakeSpeedMps: 85,
  accelPerS: 1.6,            // exponential approach rate toward target speed
  boostAccelPerS: 2.4,
  overspeedDecayPerS: 1.1,
  pitchRateRadS: 1.55,
  yawRateRadS: 1.25,
  brakeTurnMul: 1.35,
  boostTurnMul: 0.7,
  turnResponsePerS: 11,      // how quickly angular rate follows the stick
  turnReleasePerS: 9,
  gripPerS: 5,               // how quickly velocity follows the nose
  driftGripPerS: 1.6,
  levelPerS: 1.2,            // auto-levelling toward the horizon
  bankMaxRad: 1.05,
  bankResponsePerS: 5,
  boostDrainPerS: 0.24,
  boostRegenPerS: 0.11,
  boostRegenDelayS: 0.8,
  boostMinToStart: 0.15,
  foilTimeS: 0.7,

  // evade roll
  evadeTimeS: 0.55,
  evadeSpeedMps: 95,
  evadeCooldownS: 1.6,
  evadeInvulnS: 0.45,
  inputBufferS: 0.2,
  perfectDodgeWindowS: 0.35,

  // input
  stickDeadzone: 0.12,
  stickCurve: 1.6,
  mouseRangeFrac: 0.28,      // fraction of the short screen side for full deflection
  mouseDeadzone: 0.04,
  mouseCurve: 1.5,
  keyRampPerS: 6,
  touchStickPx: 70,

  // cannons
  fireIntervalS: 0.11,
  boltSpeedMps: 1100,
  boltLifeS: 1.1,
  boltDamage: 12,
  heatPerShot: 0.028,
  coolPerS: 0.32,
  coolDelayS: 0.25,
  overheatLockS: 1.6,
  overheatResume: 0.45,
  aimAssistDeg: 5,
  aimAssistTouchDeg: 9,
  aimFrictionMul: 0.65,
  aimFrictionDeg: 4,
  pursuitAssist: 0.55,       // touch: share of steering the assist may add
  enemyHitPadM: 4,

  // torpedoes
  torpedoMax: 3,
  torpedoRegenS: 14,
  torpedoLockS: 1.1,
  torpedoLockGraceS: 0.4,
  torpedoConeDeg: 16,
  torpedoRangeM: 1800,
  torpedoSpeedMps: 420,
  torpedoTurnRadS: 2.6,
  torpedoDamage: 120,
  torpedoHeavyMul: 1.5,
  torpedoCooldownS: 0.6,

  // hull and shields
  hullMax: 100,
  shieldMax: 100,
  shieldRegenPerS: 14,
  shieldDelayS: 4,
  hullRegenPerS: 2.5,
  hullRegenDelayS: 8,
  playerHurtRadiusM: 4.5,
  lastStandHull: 35,         // a hit from above this never kills outright
  respawnS: 3,
  spawnProtectS: 3,
  crashDamage: 30,
  crashMercyS: 1.2,
  livesPerBattle: 5,
  bomberDamagePerS: 0.5,      // cruiser health (of 100) each bomber in range removes
  bomberWaveGapS: 8,
  cruiserFlakPerS: 4,       // damage per second the cruiser's guns deal to each bomber in range

  // enemies
  enemyBoltSpeedMps: 620,
  enemyBoltDamage: 8,
  enemyRangeM: 900,
  enemyFireConeDeg: 9,
  enemyWindupS: 0.5,
  enemyBurstShots: 5,
  enemyBurstGapS: 0.14,
  enemyCooldownS: 1.8,
  enemyMissShots: 2,
  enemySpreadDeg: 1.3,
  attackTokens: 2,
  attackTokensHurt: 1,
  missileSpeedMps: 260,
  missileTurnRadS: 1.25,
  missileDamage: 28,
  missileLifeS: 7,
  missileWarnS: 1.2,
  missileGapS: 14,
  turretRangeM: 1500,
  turretDamage: 12,
  turretGapS: 2.6,
  turretBoltSpeedMps: 700,

  // scoring
  streakWindowS: 6,
  streakStep: 0.25,
  streakMax: 2,
  assistShare: 0.5,
  saveBonus: 300,
  perfectDodgeBonus: 150,
  linkMax: 100,
  linkPerKill: 9,
  linkPerCrossfire: 6,
  linkPerSave: 25,
  overchargeS: 10,
  overchargeMul: 1.5,
  crossfireWindowS: 2,
  crossfireMul: 1.3,

  // camera
  camDistM: 23,
  camHeightM: 6.2,
  camFollowPerS: 9,
  camRollShare: 0.35,
  fovDeg: 62,
  fovBoostDeg: 12,
  fovResponsePerS: 3,
  camBoostPullM: 5,
  shakeMaxDeg: 1.6,
  traumaDecayPerS: 1.4,
  traumaHit: 0.28,
  traumaKill: 0.18,
  traumaBig: 0.7,
  hitFlashS: 0.07,
  slowMoScale: 0.3,
  slowMoS: 1.4,
  introS: 3.2,

  // network
  sendHz: 10,
  interpDelayMs: 150,
  retryMs: 1500,
  retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const FEEL = {
  aimAssist: true,
  aimFriction: true,
  inputBuffer: true,
  firstShotsMiss: true,
  attackTokens: true,
  lastStand: true,
  autoLevel: true,
  slowMo: true,
  speedFov: true,
  groundAvoid: true,
};
