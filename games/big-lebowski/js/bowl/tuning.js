// Feel of the bowling. Units in the names.
export const BT = {
  // aiming
  aimMps: 0.32, aimRampSec: 0.35, aimFineMul: 0.35, aimRangeM: 0.56,
  slideMps: 0.4, slideRangeM: 0.38,
  guideDots: 46,

  // timing meters
  powerSweepSec: 0.85, powerSweet: 0.62, powerZone: 0.13,
  hookSweepSec: 0.95, hookZone: 0.16,
  meterTimeoutSweeps: 5, pressGuardSec: 0.12,
  // how far a mistimed release strays at the pins, per unit of meter error
  powerErrM: 0.32, hookErrM: 0.42, hookErrGain: 0.9, perfectErr: 0.035,
  easySweepSec: 1.25, easyZone: 0.3, easyErrM: 0.22,

  // swiping (lengths in screen heights)
  swipeMinLen: 0.09, swipeSlowPerSec: 0.7, swipeFastPerSec: 3.2, swipeAimMPerRad: 0.75, swipeDeadRad: 0.025,
  swipeCurveGain: 7, swipeMagnetM: 0.07, swipeMagnet: 0.55, slideMPerScreen: 1.6, swipeMaxSec: 1.6,

  // delivery
  approachRate: 1.35, approachRateQuick: 1.9, approachRateSlow: 0.42, approachRateBg: 1.1,
  cpuSetSec: 0.7, cpuSetQuickSec: 0.25, flourishSec: 1.5,
  foulOverM: 0.45, releaseAheadM: -0.35,

  // playback
  travelRate: 1.2, travelRateQuick: 1.7, travelRateSlow: 0.55,
  impactSlowRate: 0.3, impactSlowSec: 0.55, settleHoldSec: 0.7, settleHoldQuickSec: 0.25, settleCutSec: 2.6, settleCutQuickSec: 1.5,
  replayRate: 0.4, replayFromSec: 0.45, replayToSec: 0.9,
  sweepSec: 1.5, sweepQuickSec: 0.8,
  reactSec: 1.1,

  // feedback
  shakeStrike: 0.35, shakePerPin: 0.02, hitStopMs: 45, rumbleMs: 120,

  // background lanes
  bgVolume: 0.22, simStepsPerTick: 260,
};

// League Night.
export const LT = {
  connectWaitSec: 1.5,          // how long the menu waits for the room before offering a choice
  aiGapMinSec: 1.5, aiGapMaxSec: 4, aiAheadSec: 9, aiBehindFrames: 1,
  aiVolume: 0.35, peerVolume: 0.5,
  heckleGapSec: 9, heckleChance: 0.6,
  holdSec: 0.8, sweepSec: 1.2, replayEvery: 3,
  waitMaxSec: 150,              // longest wait for others after finishing
  resultSec: 2.5,
  idleNudgeSec: 25,
};
