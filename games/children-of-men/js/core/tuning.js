// Every feel value in one place. Units are in the names.
export const T = {
  stepHz: 60,

  // walking
  walkMps: 1.9, indoorWalkMps: 1.6, runMps: 4.6, sneakMps: 1.3, wadeMps: 1.5,
  accelSec: 0.12, decelSec: 0.1, turnAccelMul: 2, turnRateRadPerSec: 12,
  bodyRadiusM: 0.3, stepUpM: 0.5, groundSnapPerSec: 18, leanPerRadPerSec: 0.03, maxLeanRad: 0.12,
  stickDeadZone: 0.18, stickCurve: 1.6, touchWalkGain: 1.8,

  // interaction
  reachM: 1.9, reachOutdoorM: 2.8, inputBufferMs: 200,
  dialogueMinMs: 220, hintAfterSec: 45, lineGapSec: 0.45, cardGapSec: 1.2,

  // camera
  camDistM: 3.6, camDistIndoorM: 2.5, camHeightM: 1.55, camShoulderM: 0.45, camFollowPerSec: 10, camCollideInPerSec: 30, camCollideOutPerSec: 4,
  camAutoFollowPerSec: 0.8, lookRadPerPx: 0.0042, touchLookRadPerPx: 0.006, pitchMinRad: -0.5, pitchMaxRad: 1.1,
  fovDeg: 55, fovIndoorDeg: 62, fovRunAddDeg: 6, fovBlendPerSec: 4, lookAheadM: 0.6,
  actCamDistM: 3.2, actCamPitchRad: 0.16, actLift: 0.16, lensClearM: 1.3,
  shakeDecayPerSec: 1.6, shakeMaxM: 0.12, shakeMaxRad: 0.025, hitStopMs: 70, slowMoScale: 0.3, slowMoSec: 0.8,

  // driving
  carAccelMps2: 7, carBrakeMps2: 11, carMaxMps: 24, carReverseMps: 6, carDragPerSec: 0.25, carSteerRadPerSec: 1.7, carSteerAtSpeed: 0.45,
  carOffroadMul: 0.45, carRadiusM: 1.1, carCamDistM: 6.5, carCamHeightM: 2.4, carFovAddDeg: 12, potholeSlowMul: 0.6, potholeDamage: 9,
  carAssistPerSec: 0.6, checkpointM: 12,

  // stealth
  guardSightM: 13, guardFovDeg: 80, guardHearM: 3.5, sneakSightMul: 0.55, detectPerSec: 1.3, calmPerSec: 0.35, guardSpeedMps: 1.5, guardChaseMps: 3.6,
  guardAlertSec: 0.6, caughtM: 1.4, distractSec: 5, distractCooldownSec: 8, firstMissGraceSec: 0.8,

  // following
  followMinM: 3.5, followMaxM: 16, followLoseSec: 5, followSpotPerSec: 0.8,

  // timing games
  beatWindowMs: 200, beatPerfectMs: 70, beatPeriodMs: 900, mashPerPress: 0.09, mashDecayPerSec: 0.18,
  balanceDriftPerSec: 0.9, balancePushPerSec: 2.8, balanceZone: 0.35, holdTargetSec: 1.2,

  // aiming
  aimSwayRad: 0.012, aimSteadyMul: 0.25, aimSteadySec: 3, aimAssistRad: 0.03, aimThumbMul: 1.4, aimTargetRadiusM: 0.35, recoilRad: 0.04, fireCooldownMs: 450,

  // wading
  waveEverySec: 3.2, waveWarnSec: 0.9, wavePushMps: 5, wavePushSec: 0.8, braceMul: 0.15, staminaDrainPerSec: 0.12, staminaRegenPerSec: 0.2,

  // hiding
  sweepWarnSec: 2.2, sweepSec: 3, hideRadiusM: 3,

  // debate
  composure: 100, debateGood: 0, debateMid: 15, debateBad: 30, debateLastSliverMul: 0.5,

  // assist
  assistEasePerFail: 0.15, assistMax: 0.45, retryDelayMs: 700,

  // scoring
  scoreStep: 100, scorePerfect: 50, scoreLore: 25, scoreChapter: 250,

  // light
  torchPower: 13, nightFill: 0.16, contactShadow: 0.55,
  // depth of field while walking: strength, the distance kept sharp beyond the player, and the share of depth kept sharp
  playDof: 0.6, playDofAheadM: 8, playDofDead: 0.5,

  // faces
  faceGain: 1, faceBlendPerSec: 6, faceLingerSec: 6, jawOpen: 0.85, lipRound: 0.8, lipWide: 0.7,
  lidRest: 0.12, blinkSec: 0.16, blinkEverySec: 3.6, glanceEverySec: 1.6, glanceRad: 0.06, gazeMaxRad: 0.22, nodRad: 0.06, browLift: 0.45,

  // audio
  pitchJitter: 0.07, musicFadeSec: 1.5, duckDb: 8, voiceWaitSec: 6,

  autosaveSec: 5,

  // network
  sendHz: 8, interpSec: 0.15, retryMs: 1000, retryMaxMs: 15000, aidCooldownSec: 12,
};
