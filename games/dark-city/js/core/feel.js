// Every feel value in one place. Units are in the names.
export const F = {
  stepHz: 60,

  // on foot
  walkMps: 1.7, walkOutMps: 2.1, runMps: 5.2, sneakMps: 1.25,
  accelSec: 0.12, decelSec: 0.09, turnAccelMul: 1.8, turnRadPerSec: 11,
  bodyRadiusM: 0.3, bodyHeightM: 1.7, stepUpM: 0.45,
  stickDeadZone: 0.16, stickCurve: 1.6,
  strideM: 0.75, runStrideM: 1.35,

  // jumping, only where a scene allows it
  jumpHeightM: 1.25, jumpApexSec: 0.36, fallGravityMul: 1.6, jumpCutMul: 0.5, airControl: 0.7, maxFallMps: 30,
  coyoteMs: 120, jumpBufferMs: 130, ledgeCatchM: 0.7, fallResetM: 14,

  // dodging
  dodgeMps: 9, dodgeSec: 0.28, dodgeCooldownSec: 0.5,

  // interaction
  reachM: 1.9, reachOutM: 2.8,
  // stepping up to what is handled: how near the body comes, how far a hand gets, the longest walk, its pace
  handNearM: 0.65, handReachM: 1.25, approachMaxM: 3.5, approachMps: 2.4, approachMaxSec: 1.4,
  inputBufferMs: 220, hintAfterSec: 40,
  lineGapSec: 0.35, lineMinSec: 0.3, readCharsPerSec: 15,

  // tuning
  willMax: 100, willRegenPerSec: 14, willRegenDelaySec: 0.8,
  chargeSec: 1.6, chargeDecayPerSec: 0.35, tuneRangeM: 9, tuneRangeOutM: 70, tuneConeRad: 0.6,
  shapeMps: 7, shapeAccelSec: 0.35, shapeTolM: 1.2, shapeWillPerSec: 0,
  // a building shaped toward a goal takes about this long to travel, snags on the way and can be heaved free
  shapeMinSec: 3.4, shapeMaxSec: 6, shapeManySec: 2, snagAt: 0.45, snagSec: 1.3, snagMul: 0.12, heaveBoost: 1.7, heaveBoostSec: 1.2, dragPerSec: 0.08,
  opposeWillPerSec: 9, opposeHoldMul: 1.5, opposeLurch: 0.16, opposeLurchSec: 1.4, surgeAt: 0.55, surgeSec: 1.4, surgeMul: 0.2,
  shoveCost: 18, shoveRangeM: 9, shoveConeRad: 0.9, shoveMps: 11, shoveCooldownSec: 0.45, shoveDamage: 34,
  hurlCost: 7, hurlCooldownSec: 0.55, hurlMps: 28, hurlDamage: 14, hurlRadiusM: 1.4, seizeCost: 15, returnDamage: 45,
  duelRockMps: 14, duelRockDamage: 12, duelWindupSec: 0.9, duelGapSec: 3.4, duelWaveDamage: 16, duelFlyMul: 1.9,
  shieldWillPerSec: 10, parryWindowMs: 280,
  clashPushPerSec: 0.32, clashPerPress: 0.012, clashPressGapSec: 0.25, clashPace: 0.7,
  clashSurgeGapSec: 3.2, clashGatherSec: 0.7, clashSurgeSec: 1.1, clashSurgeMul: 2, clashCounter: 0.13,
  duelGuardSec: 9, duelGuardMul: 0.25, duelBreakSec: 2.2, duelOpenSec: 2.5, duelOpenMul: 1.5,
  foeBraceSec: 1.1, foeBraceMul: 0.5, foeCounterMul: 1.5,

  // fighting
  healthMax: 100, mercySec: 1.0, lastSliver: 0.2, lastSliverMul: 0.5, regenPerSec: 6, regenDelaySec: 4,
  foeWindupSec: 0.75, foeRecoverSec: 1.1, foeSpeedMps: 2.6, foeReachM: 1.7, foeDamage: 14, foeTokens: 1,
  foeCastWindupSec: 1.1, foeBoltMps: 13, foeBoltDamage: 12, firstGraceSec: 1.5, foeStaggerSec: 0.7,
  hitStopMs: 80, killStopMs: 150, slowMoScale: 0.35, slowMoSec: 0.7,

  // stealth and pursuit
  sightM: 11, sightFovDeg: 85, sneakSightMul: 0.85, loudSightMul: 1.2, detectPerSec: 1.1, calmPerSec: 0.4, caughtM: 1.3,
  chaseMps: 4.3, chaseCatchM: 1.2, chaseRubber: 0.08, followNearM: 4, followFarM: 22, followLoseSec: 5,

  // timing
  beatWindowMs: 210, beatPerfectMs: 80, beatPeriodSec: 0.9, mashPerPress: 0.1, mashDecayPerSec: 0.2, mashHoldGapSec: 0.28, mashGraceSec: 1.2,
  balanceDrift: 0.8, balancePush: 2.6, balanceZone: 0.35,

  // vehicles
  carAccel: 8, carBrake: 14, carMaxMps: 20, carSteerRadPerSec: 1.6, carRadiusM: 1.2, carAssist: 0.7,
  boatMps: 3.2, boatTurnRadPerSec: 0.9, flyMps: 16,

  // camera
  camDistM: 3.8, camDistInM: 2.9, camHeightM: 1.5, camShoulderM: 0.4, camFollow: 11, camIn: 30, camOut: 4,
  camAuto: 0.7, lookRadPerPx: 0.004, touchLookRadPerPx: 0.0065, pitchMin: -0.45, pitchMax: 1.0,
  fovDeg: 55, fovInDeg: 62, fovRunAdd: 6, fovTuneAdd: -6, camBlendSec: 0.7, camHoldSec: 2,
  // composed follow camera (js/view/follow.js)
  camCompose: true, camStanceK: 2.5, camLeanK: 2.2, camTiltRad: 0.12, camTiltUpRad: 0.16, camPanRad: 0.1, camRunBackM: 0.4, camAheadM: 0.35, camAheadK: 2.5,
  // closer coverage of staged conversations (js/view/lens.js)
  closeOn: true, closeFromM: 0.45, closeToM: 1.7, closeNearM: 0.4, closeMidM: 0.5, closeNearK: 0.52, closeMidK: 0.62, closeOutSec: 1.2,
  closeHeldM: 0.95, closeGestureM: 0.8,
  lensBars: 0.15, lensFollow: 2.5, lensDriftM: 0.006,
  shakeDecay: 1.5, shakeMaxM: 0.12, shakeMaxRad: 0.025,

  // kindness
  easePerFail: 0.15, easeMax: 0.45, retrySec: 1.2,

  // reward
  scoreStep: 100, scorePerfect: 40, scoreMemory: 75, scoreChapter: 300,

  // sound and network
  pitchJitter: 0.07, sendHz: 8, interpSec: 0.15, retryMs: 1000, retryMaxMs: 15000,
};

export const gravity = () => (2 * F.jumpHeightM) / (F.jumpApexSec * F.jumpApexSec);
export const jumpSpeed = () => (2 * F.jumpHeightM) / F.jumpApexSec;
