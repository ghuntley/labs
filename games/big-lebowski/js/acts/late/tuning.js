// Feel values for the late chapters. Units are in the names.
export const K = {
  bufferMs: 180,            // an early press is remembered this long
  reactSec: 1.6,            // window for a single quick reaction

  // marmot: stirring coffee and shushing Walter
  stirTurns: 5, stirTurnPerSecKeys: 1.6, stirTurnPerPress: 0.3,
  shushSec: 0.9, shushHeatPerSec: 0.16, shushCoolPerPress: 0.22, shushSipCoolPerSec: 0.1, shushJabHeat: 0.18,
  // fending off the ferret
  ferretLunges: 7, ferretWarnSec: 0.95, ferretWarnMinSec: 0.6, ferretGapSec: 0.7, ferretPerfectMs: 220, ferretSplashCoolSec: 0.25,

  // autobahn: flipping records
  flipSec: 0.16, flipRepeatSec: 0.22, flipCount: 14,
  // the doctor's reflex test
  reflexSec: 1.3, breathSec: 2.2,
  // the drive
  driveCruiseMps: 17, driveMaxMps: 23, driveSteerMps: 6.5, driveSteerRespPerSec: 7, driveLaneM: 3.4, driveHalfRoadM: 5.2,
  glanceNeedSec: 0.9, glanceWindowSec: 5, glanceDriftMps: 1.6, tailGapM: 26, hazardGapM: 55, hazardHitM: 1.5, bumpSlowMul: 0.6,
  swerveSec: 7, swervePullPerSec: 1.5, swervePushPerSec: 3.4, swerveZone: 0.4, mercySec: 1.2,

  // larry: following the dance
  danceBeats: 16, danceWindowMs: 300, dancePerfectMs: 120, hushWindowSec: 1.6,
  // interrogation
  stareSec: 1.6, stareMaxSec: 5,
  // smashing the Corvette
  smashWindSec: 0.75, smashSweetLo: 0.7, smashSweetHi: 0.95, smashRecoverSec: 0.45, smashBlows: 8, smashHitStopMs: 80, smashShake: 0.55,
  shieldBlows: 6, shieldWarnSec: 1.25, shieldMoveSec: 0.22,

  // treehorn
  nails: 5, blowsPerNail: 3, hammerCoolSec: 0.22, hammerSweetSec: 0.55, hammerWindowMs: 200,
  tossCount: 3, tossApexM: 3.2, tossSec: 2.6,
  sneakNoisePerSec: 0.9, sneakQuietPerSec: 0.5, sneakStrokes: 16,
  woozySec: 8, woozyDriftPerSec: 1.1, woozyPushPerSec: 2.6,

  // gutterballs
  climbSteps: 10, danceWindowMsG: 260, dancePerfectMsG: 100, danceLeadSec: 1.6, comboForPraise: 8,
  glideMps: 11, glideLenM: 330, glideHalfM: 1.5, glideSteerMps: 4.2, glideRespPerSec: 8, glidePickM: 0.75, glideHurtM: 0.35, glideRollSec: 0.9, glideBoostMps: 4,
  chaseMps: 7, chaseLenM: 230, chaseHalfM: 4, chaseSteerMps: 7, chaseGapM: 9, chaseCatchM: 1.2, chaseGainMps: 0.5, chaseBoostM: 1.6, chaseTripM: 3, chaseJumpSec: 0.7, chaseJumpM: 1.3, chaseCoyoteMs: 120, chaseStrikes: 4,

  // malibu
  humNotes: 8, duckSec: 1.1,

  // showdown
  deduceTries: 2, holdBackSec: 5, holdBackPushPerSec: 0.5, holdBackPerPress: 0.09,

  // abides
  composureSec: 0, scatterSec: 1.6, gustPeriodSec: 3.2, ashCloudSec: 3.5,
};
