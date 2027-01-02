// Feel values for gameplay. Units are in the names. Football rules live in fives-rules.js.
// Tempo of each score cue, so rhythm games keep time with the music.
export const BPM = { title: 124, chase: 156, swagger: 104, drift: 70, comic: 116, tense: 100, club: 120, sneaky: 96, wistful: 66, spree: 112, grief: 60, dread: 72, fever: 132, gameshow: 132, numb: 76, boom: 128, rave: 136, elegy: 58, heist: 100, escape: 138 };

export const P = {
  // short moments
  timingPeriodSec: 2.2, timingZone: 0.26, timingPerfect: 0.1, timingGraceSec: 0.3, timingMisses: 4, timingMissWiden: 0.04, timingZoneMax: 0.55, timingCoolSec: 0.25,
  holdSec: 1.6, holdDrainPerSec: 0.6,
  balanceDriftPerSec: 0.8, balancePushPerSec: 2.6, balanceZone: 0.35, balanceSec: 6,
  rhythmWindowMs: 180, rhythmPerfectMs: 70, rhythmLeadSec: 1.6,
  steadyRatePerSec: 0.45, steadyNoisePerSec: 1.6,
  tugPushPerSec: 0.5, tugPullPerSec: 0.25,

  // shared
  bufferMs: 220, mercySec: 1.0, lightStopMs: 50, heavyStopMs: 110, slowScale: 0.3, slowSec: 0.6,
  reachM: 1.7, reachOutM: 2.4, outroSec: 1.1, repeatDelayMs: 260, repeatMs: 110,

  // chase
  chaseMps: 7.4, chaseSprintMps: 9.2, chaseStrafeMps: 4.6, chaseHalfWidthM: 3.2, chaseLeadM: 11, chaseMaxLeadM: 18,
  chaseGainMps: 0.55, chaseLossMps: 0.25, chaseTripM: 4.2, chaseTripSec: 0.7, chaseTripSlow: 0.45,
  chaseJumpM: 0.95, chaseVaultLift: 0.5, chaseJumpSec: 0.3, chaseFallMul: 1.6, chaseVaultWindowM: 3.6, chaseLateMs: 110,
  chaseGapM: 17, chaseGapMinM: 11, chaseFirstM: 22, chaseHurtK: 0.7, chaseStaminaSec: 3.2, chaseStaminaRegen: 0.35, chaseWindedTo: 0.3, chaseRush: 0.3, chaseLandSec: 0.25,
  chaseLootM: 1.3, chaseNearM: 0.7, chaseNearGainM: 0.8, chaseCamBackM: 3.7, chaseCamUpM: 1.85,

  // dash
  dashMps: 6.4, dashInMps: 3.8, dashSlack: 1.75, dashPadSec: 6, dashBumpSec: 0.55, dashSlipSec: 0.3, dashSlipMps: 9, dashSlipCoolSec: 0.9, dashCrampSec: 1.4, dashCrampFirst: 0.4,

  // football presentation
  fivesChargeSec: 0.7, fivesCamBackM: 9.5, fivesCamUpM: 6.8, fivesSwitchSec: 1.2, fivesSec: 75, fivesMomentSec: 9,

  // sneak
  sneakMps: 1.7, sneakRunMps: 3.6, sneakSightM: 6.5, sneakSightOutM: 11, sneakFovDeg: 80, sneakSpotSec: 1.3, sneakCalmPerSec: 0.35,
  sneakTakeSec: 0.5, sneakGuardMps: 1.1, sneakPauseSec: 1.6, sneakTouchM: 0.9, sneakNoiseM: 3.5, sneakLureSec: 5, sneakGraceSec: 1.5,

  // carry
  carryMps: 1.6, carryOutMps: 2.6, carryWobblePerSec: 0.9, carryFixPerSec: 2.4, carryDrops: 3, carryDropSec: 1.2, carryZone: 0.8,

  // brawl
  brawlMps: 3.6, brawlHp: 6, brawlFoeHp: 4, brawlReachM: 1.5, brawlMagnetM: 2.8, brawlSwingSec: 0.3, brawlChainSec: 0.6,
  brawlWindSec: 0.65, brawlFoeReachM: 1.6, brawlRecoverSec: 0.8, brawlTokens: 1, brawlDodgeSec: 0.28, brawlDodgeMps: 8, brawlDodgeCoolSec: 0.35,
  brawlPoise: 3, brawlPoiseSec: 1.6, brawlFinRestSec: 0.6, brawlKnockMps: 5, brawlPerfectSec: 0.3, brawlThrowMps: 11, brawlFoeMps: 2.6, brawlSec: 25,

  // swim
  swimMps: 5.5, swimKickMps: 9, swimAccel: 3, swimTurnRadPerSec: 1.9, swimAirSec: 70, swimBubbleAir: 0.3, swimGrabM: 2.2, swimAssist: 0.5, swimCamM: 3.1, swimCamAheadM: 1.8,

  // aim
  aimFovDeg: 12, aimTurn: 0.9, aimSwayRad: 0.006, aimSteadySec: 3, aimR: 0.45, aimCoolSec: 0.7, aimMisses: 5, aimAssist: 0.55, aimMagnet: 1.6,

  // pool
  poolR: 0.03, poolPocketM: 0.085, poolMaxMps: 4.2, poolDrag: 0.9, poolTurnRadPerSec: 0.9, poolChargeSec: 1.1, poolAssistRad: 0.07, poolShots: 3,

  // dance
  danceBpm: 124, danceBeats: 24, danceWindowMs: 190, dancePerfectMs: 75, dancePass: 0.5, danceCamM: 4.2,

  // search
  searchSec: 0.7, searchLimitSec: 60,

  // juggle
  juggleSec: 35, juggleEverySec: 5, jugglePatienceSec: 9, juggleStrikes: 3, juggleServeSec: 0.35, juggleHeatUp: 0.12, juggleHeatDown: 0.35, juggleHeatGap: 0.55, juggleHeatPatience: 0.65, juggleIdleSec: 0.6,

  // endure
  endureSec: 30, endureWaves: 4, endureDrainPerSec: 0.22, endureRegenPerSec: 0.12, endureWarnSec: 1.0, endureWaveSec: 2.6, endureBreathSec: 5, endureBreathRegen: 0.3, endureOrbMps: 2.2,

  // cross
  crossMps: 4.2, crossLaneM: 3.6, crossCarMps: 11, crossGapSec: 2.6, crossHits: 3, crossSpanM: 45, crossHopSec: 0.25, crossWarnSec: 1.3,

  // keepy
  keepyN: 8, keepyAirSec: 1.05, keepyWindowMs: 230, keepyPerfectMs: 80, keepyDrops: 3, keepyDriftM: 0.7, keepyContactSec: 0.07, keepyWhiffSec: 0.3,

  // bingo
  bingoEverySec: 2.6, bingoNeed: 6,

  // climb
  climbN: 6, climbWindowSec: 2.2, climbSlips: 4, climbStepM: 0.38,

  // wreck
  wreckN: 6, wreckSec: 30, wreckReachM: 1.9, wreckSwingSec: 0.32,

  // trail
  trailMps: 3.6, trailFollowMps: 2.6, trailStopSec: 9, trailCallM: 9, trailLeashM: 14, trailSlack: 2.6,
};
