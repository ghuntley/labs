// Switch patterns independently for A/B play. Chart timing is always in song seconds.
export const tuning = {
  timedStrikes: {
    enabled: true,
    maxDispatchSec: 0.035,
    perfectWindowSec: 0.05,
    goodWindowSec: 0.11,
  },
  holdGrace: {
    enabled: true,
    releaseGraceSec: 0.08,
    sustainPointsPerSec: 120,
    completionPoints: 50,
  },
  slideStrum: {
    enabled: true,
    edgeMarginLanes: 0.15,
  },
  steadyTravel: {
    enabled: true,
    straightZoneRatio: 0.16,
    hitSpeedRatio: 1.5,
    perspectiveRatio: 2.4,
    pastLineSpeedRatio: 0.9,
  },
  timingCalls: {
    enabled: true,
    hintWindowSec: 0.2,
    callSec: 0.42,
    refusalSec: 0.18,
    soundCooldownSec: 0.09,
    dampSec: 0.045,
    dampHz: 620,
    dampGainRatio: 0.18,
    labelHeightPx: 38,
    padGapPx: 6,
  },
  scoring: {
    perfectPoints: 100, goodPoints: 50,
    multiplierStepNotes: 10, maxMultiplierRatio: 4,
    initialCrowdRatio: 0.55, perfectGainRatio: 0.02, goodGainRatio: 0.01,
    missCostRatio: 0.05, strayCostRatio: 0.008,
  },
  stage: {
    leadInSec: 0.6, outroSec: 0.5,
    padRadiusRatio: 1 / 9.5, padStrokePx: 4, pressedStrokePx: 8,
    padFadeSec: 0.2, heldPadRatio: 0.5,
    maxEffectStepSec: 0.05, holdSparksPerSec: 30,
    perfectSparkCount: 14, goodSparkCount: 7,
    sparkSpeedXPxPerSec: 160, sparkRiseMinPxPerSec: 80, sparkRiseMaxPxPerSec: 320,
    sparkLifeMinSec: 0.3, sparkLifeMaxSec: 0.6,
  },
};
