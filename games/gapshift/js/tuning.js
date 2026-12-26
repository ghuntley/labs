// Local feel only. The course, truck clock, scoring and convoy packets don't
// read these switches. Times are seconds, including unscaled input windows.
export const tuning = {
  timedInputEnabled: true,
  stepSec: 1 / 120,
  // Keep events exactly on a step boundary on the same side of it at any Hz.
  clockToleranceSec: 1e-9,
  maxCatchUpSec: 0.75,
  qualitySampleSec: 0.65,
  slowRenderSec: 0.023,
  slowBudgetRatio: 0.25,
  qualityDropRatio: 0.13,
  qualityRiseRatio: 0.04,
  minQualityRatio: 0.57,

  aerialBufferEnabled: true,
  aerialBufferSec: 0.16,

  quickSteeringEnabled: true,
  steerStartSec: 0.10,
  steerStopSec: 0.075,
  steerReverseToZeroSec: 0.04,
  steerSpeedMps: 5.5,
  airSteerSpeedMps: 0.88,
  tunnelSteerSpeedMps: 0.55,
  recenterPerSec: 0.55,
  towRangeM: 133,
  legacySteerPerSec: 12,
  legacySteerMps: 4.8,
  legacyGroundPerSec: 7,
  legacyAirPerSec: 4,
  leanRad: 0.42,
  leanResponsePerSec: 8.5,

  releaseFeedbackEnabled: true,
  perfectReleaseHalfWidthSec: 0.025,

  motionEffectsEnabled: true,
  roadShakeM: 0.006,
  roadRattleM: 0.004,
  flashSec: 0.36,
  flashOpacityRatio: 0.32,
};
