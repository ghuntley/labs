// Feel tuning for act 3. Units are in the names. `on` switches optional patterns.
export const TUNE = {
  on: { hitStop: true, slowmo: true, adaptive: true, lateHints: true, idleLife: true, mercy: true },

  // direction
  interiorCamDistM: 2.3, interiorCamShoulderM: 0.4,
  revealSec: 2.4, cutFadeSec: 0.18, sceneBlendSec: 0.6, choiceLimitSec: 12,
  idleGlanceSec: 7, noticeRadiusM: 5, lateHintSec: 14,

  // impact
  hitStopLightSec: 0.05, hitStopHeavySec: 0.14, shakeLight: 0.25, shakeHeavy: 0.55,
  slowmoScale: 0.3, slowmoSec: 0.7, pitchJitter: 0.07, inputBufferSec: 0.18,

  // difficulty multipliers indexed by g.difficulty
  ease: [1.5, 1, 0.8],

  // touch: wider hit areas, never under a fingertip
  touchReachMul: 1.25, touchReachPx: 26, touchScanMul: 1.5, touchScanPx: 22, touchAutoFireSec: 0.3, touchDragSteerM: 3,

  // phone drop
  dropGazeSec: 2.6, dropSafeSec: 3.4, dropWarnSec: 0.8, dropHoldSec: 0.7,

  // drive
  driveSpeedMps: 11, driveLookRate: 1.9, driveSpotRadius: 0.2, driveSpotSec: 0.45, driveYawMax: 1.9,

  // spoon
  spoonFillPerSec: 0.16, spoonDrainPerSec: 0.22, spoonForceLimit: 0.55, spoonForceRise: 0.9, spoonForceFall: 0.6,
  spoonSwayHz: 0.35, spoonBand: 0.38, spoonFollowRate: 1.3, spoonAssistAfterSec: 25, spoonGraceSec: 0.3,

  // examination and fate
  examHoldSec: 0.6, handsSec: 7, handsDrift: 0.5,

  // deja vu
  catSpeedMps: 0.95, catAwayRad: 1.0, catBackRad: 0.45, catTimeoutSec: 9,

  // fights
  mouseSurviveSec: 28, mouseHp: 200,
  // Troopers storming room 1313. Pressure builds over the stand and eases when Mouse is badly hurt.
  // Lists are per difficulty and temper combat's own scaling.
  mouseFoeHp: 100, mouseFoeAcc: 0.4, mouseFoeDmgMul: [3.2, 0.95, 0.55], mouseFoeGapSec: 1.0, mouseSpawnSec: 1.5, mouseFoesMax: 4, mouseShooters: [2, 3, 3],
  mouseRampMul: 0.5, mouseEaseBelow: 0.4, mouseEaseMul: 0.6,
  duelSurviveSec: 42, duelHp: 320, smithHp: 900, duelSlamEverySec: 11,
  basementSurviveSec: 16, basementHp: 150,
  // Covering Trinity in the basement. Losing this one fails the beat, so mercy starts early.
  basementFoeHp: 130, basementFoeDmgMul: [6, 2, 1.2], basementSpawnSec: 1.1, basementFoesMax: 5, basementShooters: [2, 3, 3],
  basementEaseBelow: 0.4, basementEaseMul: 0.5,

  // operator puzzles
  scanRate: 1.1, scanRadius: 0.09, scanLockSec: 0.9, scanHintAfterSec: 10,

  // stealth
  guardRangeM: 11, guardHalfAngleRad: 0.42, guardFillPerSec: 1.5, guardDrainPerSec: 0.45, guardGraceSec: 0.35,
  guardSpeedMps: 1.5, guardPauseSec: 1.8, crouchMul: 0.55, runMul: 1.5, nearM: 1.6,

  // descent
  climbSpeedMps: 1.3, climbRushMps: 2.6, noisePerSec: 0.16, noiseRushPerSec: 0.55, noiseDrainPerSec: 0.5,
  patrolSec: 3.2, patrolWarnSec: 1.0, patrolGapSec: 4.5, descendM: 8,

  // cough
  breathSec: 9, breathRisePerSec: 0.2, breathSpike: 0.35, breathCalmPerSec: 0.42, breathLo: 0.25, breathHi: 0.7,

  // firing through plaster
  wallAimRate: 1.5, wallHitRadius: 0.16, wallFireGapSec: 0.22, wallMag: 12, wallReloadSec: 1.1,
  wallFoeHp: 3, wallFoes: 7, wallTelegraphSec: 0.9, wallFoeGapSec: 2.6, wallDamage: 0.14, wallMercySec: 0.8, wallMaxHoles: 90,

  // slide
  slideSpeedMps: 3.6, slideSteerMps: 3.2, slideHitCost: 0.2,

  // run
  packMaxMps: 9.5, packCatchUpPerSec: 1.6, packAccelMps2: 14, packRestM: 0.8, packWakeM: 2.2, packApartM: 0.9,
  runLimitSec: 80, runTouchSprintStick: 0.6, runParSec: 34, runChaseMps: 5.6, chaseCamRate: 1.8, chaseCamIdleSec: 1.2,

  // lightning rifle
  rifleChargeSec: 0.9, rifleAimRate: 1.4, rifleRadius: 0.14, rifleSway: 0.05,

  // unplugging
  plugPullSec: 1.4, plugResistPerSec: 0.5,

  // belief
  gazeSec: 3.0, gazeRadius: 0.16, gazeDrift: 0.35,

  // score
  scoreSecret: 100, scoreClean: 250, scoreStep: 50,
};
