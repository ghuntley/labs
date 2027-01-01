// Every feel and balance number for Great Question! lives here.
// Times are seconds, distances are stage units, gains are 0..1.

export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 8,

  // Round flow
  introSec: 2.6,
  retryIntroSec: 1.3,
  firstGapSec: 0.5,
  gapSec: 0.25,
  reactHitSec: 1.4,
  reactMissSec: 1.35,
  reactTimeoutSec: 1.2,
  reactChainSec: 1.3,
  skipReactAfterSec: 0.55, // pressing on after this hurries the next dodge

  // Airtime
  airtimeMaxSec: 99,
  missCostSec: 3,
  baitCostSec: 3,
  chainMissCostSec: 1.5,
  gotchaGainSec: 1,
  slipGainSec: 1.5,
  popupCostSec: 3,
  timeoutHealFrac: 0.03,
  lastGaspSec: 3, // solo only: one reprieve when a penalty would end the show
  lowAirSec: 10,

  // Damage to composure
  hitDmg: 8,
  gotchaDmg: 12,
  earlyDmg: 5,
  slipDmg: 4,
  baitDmg: 9,
  chainLinkDmg: 4,
  chainDoneDmg: 8,
  decoyDmg: 11,
  streakDmgStep: 0.02,
  streakDmgCap: 10,

  // Score
  hitPts: 100,
  gotchaPts: 250,
  earlyPts: 50,
  slipPts: 150,
  swatPts: 75,
  baitPts: 200,
  linkPts: 60,
  chainPts: 300,
  decoyPts: 300,
  pinPts: 500,
  pinPerfectPts: 1000,
  airPtsPerSec: 40,
  streakMulStep: 0.1,
  streakMulCap: 20,
  rescueWindowSec: 7, // win back half a dropped streak with a gotcha
  maxScore: 9999999,

  // Timing inside an exchange
  minReadSec: 0.12, // presses sooner than this after a line lands are held
  inputBufferSec: 0.22,
  goldWidthSec: 0.62,
  goldGraceSec: 0.06, // coyote time on both edges of the gold window
  goldAtMin: 0.3,
  goldAtMax: 0.5,
  swerveAtSec: 0.85,
  swerveGoldDelaySec: 0.4,
  pokerRevealSec: 1.5,
  baitSec: 2.3,
  chainPerLinkSec: 1.7,
  chainBaseSec: 1.0,
  decoySec: 4.2,
  decoyTellSec: 0.5,
  repeatGuardSec: 0.14,

  // Stage clutter
  slipLifeSec: 2.6,
  slipEverySec: 9,
  popupLifeSec: 4.5,
  popupEverySec: 8,
  maxClutter: 2,
  clutterGraceSec: 0.15,

  // Heat and the Grill
  heatMax: 100,
  heatHit: 8,
  heatGotcha: 14,
  heatSlip: 10,
  heatSwat: 8,
  heatSpecial: 15,
  heatMissLoss: 10,
  grillSec: 8,
  grillWarnSec: 2,
  grillFuseSec: 1.9,
  grillGapSec: 0.12,
  grillReactSec: 0.38,
  grillDmgMul: 0.75,
  grillPtsMul: 2,

  // Finisher
  pinSweepSec: 1.25,
  pinZone: 0.2, // half width, in -1..1 sweep space
  pinPerfect: 0.08,
  pinTries: 3,
  pinDelaySec: 0.7,
  outroSec: 2.6,
  loseOutroSec: 2.2,

  // Teaching
  hintAfterMisses: 2,
  idleHintSec: 2.2,
  lessonMaxSec: 14,
};

// Presentation only. Nothing here changes the rules.
export const FX = {
  hitStopSec: 0.05,
  gotchaStopSec: 0.1,
  bigStopSec: 0.16,
  slowMoSec: 0.7,
  slowMoScale: 0.3,
  shakeDecayPerSec: 1.8,
  shakeMaxPx: 16,
  shakeMaxDeg: 1.2,
  traumaHit: 0.28,
  traumaGotcha: 0.45,
  traumaMiss: 0.35,
  traumaBig: 0.7,
  flashSec: 0.09,
  camPunch: 0.045,
  barHoldSec: 0.4,
  barDrainPerSec: 0.9,
  typeCharsPerSec: 150,
  bubblePopSec: 0.18,
  countUpSec: 0.9,
  duckDb: 5,
  duckSec: 0.35,
  vibrateTapMs: 18,
  vibrateHitMs: 60,
  maxParticles: 260,
};

// Switch single patterns off to compare.
export const FEEL = {
  hitStop: true,
  shake: true,
  slowMo: true,
  goldGrace: true,
  inputBuffer: true,
  lastGasp: true,
  streakRescue: true,
  camPunch: true,
  particles: true,
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
