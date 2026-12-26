// Seconds of simulation, not display refreshes. Switch one pattern at a time.
export const timing = {
  fixedStepEnabled: true,
  physicsStepSec: 1 / 120,
  clockToleranceSec: 1e-9, // Roundoff when a timestamp falls exactly on a step.
  maxCatchUpSec: 0.08,
  slowDrawSec: 0.021,
  slowBudgetSec: 0.3,
  sceneryScaleRatio: 0.74,
  doubleTapSec: 0.32,
  contactDecayPerSec: 4.8,
  milestoneCueSec: 0.62,
  summaryDelaySec: 1.27,
};

// The release gauge and the boost test share the same boundaries.
export const launch = {
  manualStartRatio: 0.58,
  perfectStartRatio: 0.72,
  perfectEndRatio: 0.93,
  autoOllieRatio: 0.96,
  initialSpeedFtPerSec: 8,
  pushSpeedFtPerSec: 1.7,
  maxSpeedFtPerSec: 23,
  upgradedMaxSpeedFtPerSec: 27,
  accelerationFtPerSec2: 7,
  upgradedAccelerationFtPerSec2: 10,
  coastFtPerSec2: 0.92,
  kickDecayPerSec: 2.2,
  crouchResponsePerSec: 6,
  boostFtPerSec: 4,
  minFlightSec: 0.36,
  arcHeightFt: 1.5,
  ollieCueSec: 0.74,
};

export const lean = {
  newestDirectionEnabled: true,
  dragThresholdPx: 6,
  fullDragPx: 70,
  fullDragWidthRatio: 0.135,
  arrowThresholdRatio: 0.12,

  minTapEnabled: true,
  minTapSec: 0.067,
  landingBufferEnabled: true,
  landingBufferSec: 0.11,

  // A unit of tilt is the distance from balanced to bailed. Times are
  // for one full stick's worth of change; reverse first brakes to zero.
  quickSteeringEnabled: true,
  maxTiltPerSec: 1.85,
  startSec: 0.095,
  stopSec: 0.06,
  reverseSec: 0.045,
  railResponsePerSec: 7.6,
  landingTiltRatio: 0.17,
  perfectTiltRatio: 0.015,
  landingTiltPerSec: 0.32,
  perfectTiltPerSec: 0.06,
  segmentKickTiltPerSec: 0.21,
  jointKickTiltPerSec: 0.17,
  dangerTiltRatio: 0.72,
  turnPreviewSec: 0.22,
  turnThresholdPerFt: 0.009,
};

export const effects = {
  reduced: false,
  cameraBobFt: 0.027,
  cameraBobRadPerSec: 5.4,
  contactKickFt: 0.052,
  lateralSwayHeightRatio: 0.013,
  sparkPulseHz: 2,
};
