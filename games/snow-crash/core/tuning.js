// Every number that shapes how Snow Crash feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 6,
  // input
  stickDeadZone: 0.18, stickCurve: 1.6, touchStickPx: 56, actionBufferMs: 220,
  // impact
  hitStopLightMs: 55, hitStopHeavyMs: 110, hitStopKillMs: 180, hitStopParryMs: 130,
  traumaDecayPerS: 1.6, shakeMaxM: 0.25, shakeMaxDeg: 1.6, slowMoScale: 0.3, slowMoS: 0.7,
  mercyMs: 900, lastSliverFrac: 0.2, lastSliverScale: 0.6, retryEasePerFail: 0.12, retryEaseMax: 0.4,
  endDelayS: 1.6, failDelayS: 1.4,

  // ---- driving
  carAccelMps2: 13, carBrakeMps2: 26, carCoastMps2: 3, carTopMps: 46, carBoostMps: 14, carBoostAccelMps2: 16,
  carSteerMps: 13, carSteerRespS: 0.12, carSteerReleaseS: 0.1, carCurvePush: 0.55,
  boostDrainPerS: 0.28, boostRegenPerS: 0.05, boostPerNearMiss: 0.22, boostPerPickup: 0.12,
  nearMissGapM: 1.3, hurtboxScale: 0.78, pickupScale: 1.8, crashKeepFrac: 0.45, crashDamage: 16, scrapeDamage: 5,
  flashCooldownS: 4, flashRangeM: 90, regenDelayS: 4, regenPerS: 4,
  chaserGapM: 14, chaserRamS: 3.2, chaserWarnS: 0.9, chaserDamage: 10,
  hazardWarnS: 1.3, hazardDamage: 14, hazardRadiusM: 3.2,
  rivalBandFrac: 0.08, joustDamage: 20, joustReachM: 3.2, joustCooldownS: 0.7,

  // ---- skating
  skatePushMps: 11, skatePushAccelMps2: 7, skateCoastMps: 16, skateDragMps2: 1.2, skateOverspeedDecayS: 1.4,
  skateSteerMps: 10, skateSteerRespS: 0.1, skateAirControl: 0.7,
  jumpHeightM: 1.7, jumpApexS: 0.36, jumpCut: 0.5, fallGravityMul: 1.7, hangGravityMul: 0.6, coyoteMs: 110, jumpBufferMs: 130,
  poonRangeM: 42, poonConeM: 7, poonPullMps2: 22, poonReelM: 5, poonMaxM: 30, poonBoostMps: 9, poonCooldownS: 0.25,
  draftRangeM: 16, trickPoints: 100,

  // ---- boats and flight
  boatAccelMps2: 7, boatTopMps: 26, boatSteerMps: 11, boatSteerRespS: 0.3, boatBoostMps: 9,
  flyTopMps: 55, flySteerMps: 26, flyClimbMps: 16, flyMinM: 12, flyMaxM: 90, ringRadiusM: 13,

  // ---- on foot
  runMps: 6.2, accelS: 0.09, decelS: 0.07, turnMul: 2, bodyRadiusM: 0.35,
  dashMps: 17, dashS: 0.18, dashCooldownS: 0.55, dashIFramesS: 0.28,
  reachM: 2.6, followGapM: 5, tailNearM: 5, tailFarM: 26,
  foeSightM: 15, foeSightDeg: 110, foeHearM: 3.5, foeNoticeS: 0.7, foeChaseMps: 5.5, foeWindupS: 0.55, foeReachM: 1.7, foeDamage: 15, foeRecoverS: 1.1,
  strikeReachM: 2.4, strikeMagnetM: 3.2, strikeWindupS: 0.07, strikeRecoverS: 0.36, strikeDamage: 34,
  stunRadiusM: 5, stunCooldownS: 5, stunS: 3.5, cloakS: 6, cloakRechargeS: 5,
  houndMps: 16, houndDashMps: 48, houndDashS: 0.22, houndHeatPerDash: 0.24, houndCoolPerS: 0.16,

  // ---- duelling
  duelMps: 4.6, comboWindowS: 0.45, chainCancelFrac: 0.35, lightDamage: 10, heavyDamage: 26, heavyWindupS: 0.32, heavyRecoverS: 0.45,
  parryWindowMs: 220, blockChip: 0.2, staggerS: 1.1, riposteMul: 1.8, perfectDodgeMs: 220, focusPerHit: 0.08, focusPerParry: 0.3, focusS: 6, focusMul: 1.6,
  foeTelegraphS: 0.62, attackTokens: 1, knockbackM: 0.7, spearMps: 20,
  // sword trails: how long a streak lasts, the stretch of the swing clip (in clip time) either side of contact that draws it,
  // the share of the blade it starts from, and the tip speed in blade lengths a second at which it appears and is full
  trailLifeMs: 110, trailLeadMs: 80, trailFollowMs: 200, trailFromFrac: 0.45, trailMinPerS: 18, trailFullPerS: 50, trailGain: 1.3,

  // ---- Reason
  aimRateRadS: 1.5, aimAssistDeg: 4, fireRateHz: 18, shotDamage: 9, heatPerShot: 0.018, coolPerS: 0.35, overheatS: 1.4, foeShotWarnS: 1.1, foeShotDamage: 8,

  // ---- puzzles
  timingWindow: 0.2, perfectWindow: 0.05, 

  // ---- camera
  fovDeg: 58, fovSpeedDeg: 12, chaseDistM: 6.5, chaseHeightM: 2.3, walkCamDistM: 4.2, walkCamHeightM: 1.9,
  // depth of field: blur gained per unit of defocus, the sharp band either side of a subject, and how far past the player stays sharp in play
  lensTalkGain: 1.1, lensTalkDepthM: 0.45, lensWideGain: 0.6, lensWideDepthM: 2.5, lensCineGain: 0.9, lensCineDepthM: 0.8,
  lensPlayGain: 0.7, lensWalkReachM: 28, lensDuelReachM: 16, lensRideReachM: 140, lensPullPerS: 8,
  // frame-rate governor: resolution scale gives way below adaptMinFps; staying under adaptSlowFps (clear of 30 fps caps) lowers automatic quality
  adaptWindowS: 2, adaptMinFps: 40, adaptFastFps: 57, adaptFloor: 0.6, adaptSlowFps: 26, adaptSlowWindows: 4,

  // ---- story
  lineBaseS: 1.6, linePerCharS: 0.045, lineMaxS: 6.5, skipHoldS: 0.5, skipAfterFails: 2,

  // ---- voices
  voiceLeadS: 0.8, voiceGapS: 0.35, voiceGapSameS: 0.25, voiceGapCardS: 0.45, voiceTalkPadS: 0.2,
  voiceFillFrac: 0.7, voiceSpread: 0.8, voiceMaxWaitS: 5, voiceTailS: 3, voiceStallS: 1.5, voiceLoadWaitS: 4, codaGraceS: 0.9,
  voiceRideMaxS: 95, voiceRideStretch: 1.8, voiceGuideMin: 0.55, voiceCalmMaxS: 50,
  voiceHoundWaves: 4, voiceMemoMinRate: 0.45,
  roamMinS: 8, roamMps: 3.6, roamDriftRadS: 0.12, roamDriftAfterS: 2.5,
  voiceDuckMusic: 0.45, voiceDuckSfx: 0.55, voiceDuckInS: 0.08, voiceDuckOutS: 0.5,

  // ---- network
  sendHz: 10, interpDelayMs: 130, retryMs: 1000, retryMaxMs: 15000,
};

// Switches for comparing each feel pattern on and off.
export const FEEL = {
  hitStop: true, slowMo: true, shake: true, coyote: true, buffer: true, magnetism: true, mercy: true,
  lastSliver: true, firstMiss: true, tokens: true, adaptive: true, rubberBand: true, speedFov: true, aimAssist: true, depthOfField: true, swordTrails: true,
};

export const DIFF = {
  story: { dmg: 0.5, tele: 1.35, clock: 0.7, win: 1.5, hp: 0.75 },
  normal: { dmg: 1, tele: 1, clock: 1, win: 1, hp: 1 },
  hard: { dmg: 1.4, tele: 0.85, clock: 1.15, win: 0.8, hp: 1.25 },
};
