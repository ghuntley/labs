// Ghost Driver feel tuning. Every number that shapes how the car, the chase
// and the camera feel lives here, with its unit in the name.

// On/off switches for individual feel patterns.
export const F = {
  vanishBuffer: true,
  vanishGrace: true,
  cornerSlip: true,
  mercy: true,
  lastStand: true,
  hitStop: true,
  slowMo: true,
  shake: true,
  speedLens: true,
  speedBlur: true,
  magnet: true,
  firstAttackMisses: true,
  adaptive: true,
  drift: true,
  curvePush: true,
  feint: true,
  rifts: true,
  possession: true,
  telegraph: true,
};

export const T = {
  // simulation
  stepHz: 120,
  maxFrameSec: 0.1,

  // road
  laneWidthM: 4,
  lanes: 4,
  shoulderM: 2.2,
  carHalfWidthM: 1.0,
  carHalfLengthM: 2.25,
  hurtWidthScale: 0.72,
  hurtLengthScale: 0.8,

  // speed (simulation metres per second; the gauge exaggerates)
  cruiseMps: 64,
  cruiseGainPerChapterMps: 4,
  surgeMps: 118,
  possessMps: 132,
  brakeMps: 30,
  accelMps2: 16,
  surgeAccelMps2: 120,
  surgeKickMps: 10,
  overspeedDecayMps2: 26,
  brakeDecelMps2: 55,
  crashKeepFrac: 0.55,
  gaugeScale: 2.6,
  gaugeSurgeBonusMph: 140,

  // steering
  steerMps: 17,
  steerSurgeBonus: 0.25,
  steerAccelSec: 0.11,
  steerStopSec: 0.09,
  steerTurnBoost: 1.9,
  curvePushMps2: 1600,
  curvePushMaxMps: 3.2,
  edgeSoftM: 0.8,
  railScrapeKeep: 0.985,
  stickDeadzone: 0.16,
  stickCurve: 1.5,
  touchSteerPx: 70,

  // drift
  driftSteerMin: 0.55,
  driftBuildSec: 0.35,
  driftSpiritPerSec: 5,
  driftScorePerSec: 30,

  // spirit and surge
  spiritMax: 100,
  spiritStart: 35,
  spiritRegenPerSec: 1.0,
  surgeDrainPerSec: 34,
  surgeMinStart: 20,
  surgeMinSec: 0.45,
  surgeTailSec: 0.25,
  surgeScoreMult: 2,

  // vanish
  vanishCharges: 2,
  vanishSec: 1.1,
  vanishRechargeSec: 6.5,
  vanishBufferSec: 0.2,
  vanishGraceSec: 0.11,
  vanishExitGraceSec: 0.35,
  perfectVanishSec: 0.22,
  perfectRefundFrac: 0.3,
  decoySec: 2.2,

  // feint
  feintArmSec: 0.75,
  feintMaxSec: 2.6,
  feintCooldownSec: 7,
  feintBurstMps: 34,
  feintRangeM: 45,

  // presence (health)
  presenceMax: 100,
  mercySec: 1.3,
  lastStandAbove: 30,
  chapterHeal: 35,
  takedownHeal: 2,
  perfectHeal: 5,
  dmgTraffic: 16,
  dmgTruck: 22,
  dmgRam: 13,
  dmgBlock: 22,
  dmgSpikes: 14,
  dmgHeavy: 22,
  dmgSnare: 16,
  dmgBoxed: 12,
  dmgFence: 30,
  guardScale: 0.5,
  dmgByChapter: [0.7, 0.9, 1.05, 1.15, 1.25],

  // forgiveness
  cornerSlipM: 0.75,
  knockbackMps: 9,

  // scoring
  nearMissM: 1.5,
  closeCallM: 0.6,
  nearMissMinRelMps: 18,
  scorePerM: 0.5,
  scoreNear: 100,
  scoreClose: 250,
  scoreWisp: 10,
  scoreTakedown: 500,
  scoreHeavy: 1500,
  scorePhase: 150,
  scorePerfect: 400,
  scoreFeint: 600,
  scoreDodge: 200,
  scoreRift: 500,
  scoreChapter: 5000,
  scoreClean: 3000,
  scoreEscape: 20000,
  chainSec: 4.5,
  chainPerStep: 5,
  chainMax: 5,

  // pickups
  wispSpirit: 1.2,
  wispRadiusM: 2.6,
  wispMagnetM: 5,
  wispMagnetMps: 30,

  // possession
  dreadMax: 100,
  dreadNear: 2,
  dreadTakedown: 8,
  dreadPerfect: 6,
  dreadFeint: 14,
  dreadPhase: 3,
  possessSec: 8,
  possessWarnSec: 2.5,

  // rifts
  riftSec: 6,
  riftHalfWidthM: 2.6,

  // traffic
  trafficMps: 24,
  trafficAheadM: 420,
  trafficBehindM: 80,
  rowGapM: 95,
  rowGapMinM: 62,

  // police
  copApproachMps: 34,
  copStalkSec: 0.9,
  copWindupSec: 0.8,
  copStrikeSec: 0.4,
  ramOvershootM: 1.2,
  copRecoverSec: 1.3,
  copSteerMps: 9,
  copFlankM: 4.2,
  copLoseM: 220,
  copAttackGapSec: 2.0,
  copMaxAttackers: 1,
  copSpawnGapSec: 3.6,
  ramWindupSec: 0.9,
  ramSpeedMps: 55,
  checkWindupSec: 0.8,
  heavyHp: 2,
  wreckSec: 2.6,
  blockWarnM: 330,
  snareWarnSec: 1.1,
  snareRadiusM: 3.4,
  snareGapSec: 3.2,
  adaptiveRange: 0.2,
  fenceReachSec: 0.9,

  // impact
  hitStopLightSec: 0.045,
  hitStopHeavySec: 0.09,
  slowMoScale: 0.3,
  slowMoSec: 0.55,
  slowMoGapSec: 6,
  traumaDecayPerSec: 1.5,
  shakeMaxM: 0.35,
  shakeMaxDeg: 1.6,
  hitFlashSec: 0.08,

  // camera
  camDistM: 6.6,
  camHeightM: 2.15,
  camLookM: 14,
  camFollowK: 9,
  camLateralFollow: 0.72,
  fovDeg: 62,
  fovSpeedDeg: 8,
  fovSurgeDeg: 14,
  camSurgePullM: 1.3,
  camRollDeg: 3,
  bodyRollDeg: 4,
  bodyYawDeg: 9,
  driftYawDeg: 20,

  // flow
  introSec: 3.2,
  bustedSec: 2.8,
  escapeSec: 7,
  respawnSec: 2.5,
  hintAfterSec: 14,
  narrationGapSec: 7,

  // pack tether
  packDriftK: 0.55,
  packReturnK: 0.4,
  packHuntAheadM: -1,

  // net
  sendHz: 10,
  interpDelayMs: 120,
  retryMs: 1500,
  retryMaxMs: 20000,
};
