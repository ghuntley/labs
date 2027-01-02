// Feel tuning for the rescue act's bespoke mechanics. Units are in the names.
export const TUNE = {
  // shared
  inputBufferMs: 180,
  hitStopLightMs: 45, hitStopHeavyMs: 120,
  shakeLight: 0.2, shakeHeavy: 0.5, shakeBlast: 0.9,
  camBlendSec: 0.6, camFollowK: 6,
  assistAfterMisses: 2,          // widen windows after this many misses
  assistScale: 1.35,
  difficultyScale: [1.5, 1, 0.8], // forgiveness multiplier per difficulty
  cutFadeSec: 0.25,

  // reframing scripted shots for narrow screens
  frameMargin: 0.82, frameOpenMax: 1.3, frameOpenKeep: 1.6, frameFollowK: 3,

  // touch
  swipePx: 28, dragStickPx: 60, touchDragGain: 1.3, touchEase: 1.25,
  gunTouchSnapPx: 64, gunTouchSeekK: 5, gunTouchDragGain: 1.2, gunTouchTapSec: 0.7, gunTouchHitMul: 1.35, gunTouchEdge: 0.16,
  gunTouchManualRad: 0.004, gunTouchManualSec: 1.2,

  // Morpheus resisting the serum
  resistDriftPerSec: 0.55, resistPushPerSec: 1.5, resistDampK: 5,
  resistBand: 0.22, resistDrainPerSec: 0.16, resistFillPerSec: 0.1,
  resistSurgeEverySec: 4.5, resistSurgeWarnSec: 0.8, resistSurgeKick: 0.9,

  // Construct racks
  rackRushSec: 2.6, rackRushM: 90,

  // lobby
  stuntCooldownSec: 10, stuntKillRefundSec: 0.4, stuntRangeM: 16, stuntSlow: 0.3, stuntSlowSec: 1.1,
  stuntDamage: 120, stuntKills: 2,
  // lobby opposition: per difficulty [story, normal, hard]
  foeHpMul: 1.8, foeDamageMul: [2.6, 1.6, 0.85], foeAccuracy: { soldier: 0.46, swat: 0.44, heavy: 0.4 }, heavyDamageMul: 0.6, foeBurstGapSec: 1.2, foeCover: 0.6,
  foeShooters: [2, 3, 3], foeFirstShotSec: 0.4, healPerWave: 0.3, maxDrops: 5,
  chipEverySec: 0.35, chipDamage: 14, brassPerKill: 0.03,

  // cable ride
  rideSec: 9, rideTopSpeed: 26, rideSteerPerSec: 2.6, rideHitPenalty: 0.25, rideObstacleGapM: 26, rideDodgeRadiusM: 0.55,

  // blast
  blastHoldSec: 3.5, pryPresses: 10, pryLimitSec: 12,

  // rooftop
  volleySec: 3.2, dodgeLeanPerSec: 3.2, dodgeTelegraphSec: 0.9, dodgeWindowSec: 1.1, dodgeRounds: 4,
  orbitSec: 5, orbitScale: 0.06,

  // flight program search
  searchCols: 6, searchRepeatDelayMs: 220, searchRepeatMs: 110,

  // piloting
  flySpeed: 34, flyStrafe: 16, flyClimb: 12, flyAccelK: 2.2, flyBankRad: 0.4, flyPitchRad: 0.18,
  flyCorridorM: 16, gateRadiusM: 11, hoverHoldSec: 1.2,

  // minigun
  gunSpinUpSec: 0.35, gunSpinDownSec: 1.2, gunRoundsPerSec: 30, gunDamage: 9,
  gunFov: 27, gunTallFov: 50, gunAimPerSec: 1.5, gunYawRad: 0.36, gunPitchRad: 0.16, gunAssistRad: 0.07, gunAssistK: 3.5, gunSettleRad: 0.035, gunHitRadiusM: 0.75,
  gunHeatPerSec: 0.16, gunCoolPerSec: 0.3, gunOverheatSec: 1.6,
  agentHp: 520, soldierHp: 160, agentDodgeEverySec: 2.6, agentDodgeSec: 0.7, agentFireEverySec: 2.4, agentTelegraphSec: 0.7, agentDamage: 0.05,
  hullRegenPerSec: 0.02,

  // breakout
  breakoutMash: 10, runSec: 6, runDodgeWindowSec: 1.0,

  // mid-air catch
  catchSec: 4.5, catchSteerPerSec: 1.6, catchRadius: 0.2, catchHoldSec: 0.5,

  // descent
  descentSec: 16, descentDriftPerSec: 0.5, descentSteerPerSec: 1.4, descentGustEverySec: 2.2,

  // rope
  dragSec: 4, dragBrake: 0.45, holdSec: 5, holdDrainPerSec: 0.22, holdPullPerPress: 0.07, haulPresses: 12,
};
