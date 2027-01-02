// Every feel and balance number in one place. Units are in the names.
export const T = {
  // text
  textCharsPerSec: 70,
  advanceGuardMs: 180,
  autoAdvanceBaseSec: 1.2,
  autoAdvancePerCharSec: 0.045,
  inputBufferMs: 200,

  // camera and transitions
  fadeOutSec: 0.35,
  fadeInSec: 0.5,
  camGlideRate: 2.2,
  camCutThreshold: 2.6,
  lookKeyStep: 0.25,       // plate units per arrow press
  traumaDecayPerSec: 1.6,
  traumaPerHit: 0.45,
  flashDecayPerSec: 6,
  maxFlash: 0.35,
  hitStopSec: 0.09,
  boltSec: 0.32,           // how long a laser discharge lingers
  slowMoScale: 0.3,
  slowMoSec: 0.6,
  titleCardSec: 2.6,

  // Voigt-Kampff
  vkWindowSec: 4,          // seconds of trace shown after a question
  vkLeadSec: 0.8,          // trace before the question lands
  vkSampleHz: 30,
  vkReflexMaxSec: 0.75,    // onset before this counts as a reflex
  vkFlatMax: 0.16,         // rise above baseline below this counts as flat
  vkReadLockSec: 2.1,      // shortest look before a mark is accepted
  vkNeedleSpring: 14,
  vkNeedleDamp: 0.55,
  vkAgitationNoise: 0.16,
  vkPressGain: 1.45,
  vkPressHeat: 0.22,
  vkReassureCool: 0.3,
  vkReassurePatience: 1,
  vkBreakHeat: 1,
  vkHeadFrameM: 0.46,      // metres of subject shown in the clear space above the apparatus
  vkEyeFrameM: 0.08,

  // standoff
  duelWindupSec: 1.1,
  duelWindupJitterSec: 0.5,
  duelWindowSec: 0.85,
  duelPerfectSec: 0.3,
  duelGraceSec: 0.12,
  duelFeintChance: 0.3,
  duelRecoverSec: 0.9,
  duelMercySec: 0.8,

  // flight
  flySpeedMps: 70,
  flyBoostMul: 1.6,
  flyAccelPerSec: 6,
  flyStrafeMps: 26,
  flyLaneHalfW: 22,
  flyLaneHalfH: 11,
  flyGateRadiusM: 7,
  flyHurtScale: 0.7,
  flyPickScale: 1.15,
  flyFovKickDeg: 8,
  flySpacingM: 110,

  // ascent
  climbStepM: 1.1,
  climbStepCooldownSec: 0.22,
  climbSlideMps: 0.5,
  climbStoneWarnSec: 1.0,
  climbStoneFallSec: 0.7,
  climbStoneGapSec: 1.5,
  climbKnockM: 2.5,
  climbMercySec: 1.2,
  climbFusionPerAlly: 0.15,

  // search
  searchWarmRadius: 0.35,
  searchFindRadius: 0.07,

  // rewards
  toastSec: 3.2,
  hintAfterSec: 45,
  bountyDollars: 1000,

  // audio
  voiceDuckDb: 9,
  voiceGapSec: 0.25,       // between queued lines
  voiceTailSec: 0.45,      // pause before auto-advancing past a voiced line
  voiceLoadWaitSec: 6,

  // network
  sendHz: 4,
  retryMs: 1500,
  retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const F = { shake: true, flash: true, hitStop: true, slowMo: true, fovKick: true, hints: true, buffer: true };
