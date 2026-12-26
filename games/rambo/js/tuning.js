// Blood Yard controller. Switch patterns independently for A/B playtests.
export const tuning = {
  newestDirectionEnabled: true,
  keyYawRadPerSec: 2,
  keyPitchRadPerSec: 0.92,

  steadyCadenceEnabled: true,
  m60IntervalSec: 0.12,
  pumpIntervalSec: 0.86,
  sawIntervalSec: 0.11,
  // Don't repay timing error after a hitch: never bunch up hits on the wire.
  maxCadenceStepSec: 0.05,

  fireBufferEnabled: true,
  fireBufferSec: 0.2,
  equipSec: 0.18,
  boostedReloadRatio: 1.8,

  precisionStickEnabled: true,
  stickTravelWidthRatio: 0.32,
  stickDeadZoneRatio: 0.16,
  stickCurveExponent: 1.6,

  liveAimEnabled: true,
  killStopSec: 0.066,
  yawRadPerPx: 0.00325,
  pitchRadPerPx: 0.00235,
  maxDragXPx: 140,
  maxDragYPx: 100,
  touchAimRatio: 1.66,
  minPitchRad: -0.69,
  maxPitchRad: 0.39,

  // Local presentation only; the Controls sheet also follows system motion.
  reducedEffects: false,
  strideRollRad: 0.012,
  impactRollRad: 0.025,
  impactRollRadPerSec: 47,

  // Keep expensive reflections and adaptive resolution on elapsed time too.
  maxStepSec: 0.085,
  renderBudgetSec: 1 / 60,
  reflectionPeriodSec: 1 / 20,
  touchReflectionPeriodSec: 1 / 12,
  costSmoothingSec: 0.25,
  resolutionCheckSec: 0.8,
  scaleDownAboveSec: 0.0217,
  scaleUpBelowSec: 0.0174,
};
