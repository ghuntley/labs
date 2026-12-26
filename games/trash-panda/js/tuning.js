// Live A/B switches. Times are simulation seconds; ratios use full stick travel/speed.
export const tuning = {
  stepSec: 1 / 60,
  maxCatchUpSec: .08,

  newestDirectionEnabled: true,
  sneakSpeedRatio: .4,

  stickCurveEnabled: true,
  stickTravelRatio: .35, // fraction of pad diameter at full tilt
  stickDeadZoneRatio: .16,
  stickPowerRatio: 1.5,
  linearDeadZoneRatio: .09,
  scurryThresholdRatio: .53,
  scurrySpeedPxPerSec: 184,
  loadPenaltyRatioPerSlot: .035,

  rummageBufferEnabled: true,
  rummageBufferSec: .15,
  rummageReachPx: 48,
  pryReleasePx: 51,
  missLabelHeightPx: 47,
  missLabelSec: .72,

  actionBufferEnabled: true,
  actionBufferSec: .14,
  dashSpeedPxPerSec: 514,
  dashDurationSec: .21,
  dashCooldownSec: 1.28,
  tossCooldownSec: .56,

  coverLatchEnabled: true,
  coverReachPx: 43,
  coverExitRatio: .16,
  coverTurnRad: Math.PI / 3,
  legacyHideLockSec: .3,

  invulnerablePulseHz: 2.5,
  floodPulseHz: 2.5,
  floodWarmupEndSec: 3.55, // time remaining on the light
  floodWarmupAlphaRatio: .7,
};
