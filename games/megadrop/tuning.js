// A/B switches for the local controller. Times are simulation seconds, including
// during aerial slow motion. Disabling a buffer still allows on-time taps.
export const tuning = {
  newestDirection: { enabled: true },
  stick: {
    enabled: true, deadZoneRatio: .15, exponentRatio: 1.5, legacyThresholdRatio: .11,
    lipTravelPx: 85, knobInsetPx: 3,
  },
  pump: {
    enabled: true, bufferSec: .12, centerM: 5, halfWindowM: 15,
    maxBoostMps: 5.6, peakRatio: 1.24, falloffRatio: 1.2, earlyHintSec: .43,
  },
  stunts: {
    // The old 13 m shoulder took ~0.3–0.44 s depending on speed.
    enabled: true, takeoffBufferSec: .4, chainBufferSec: .15, spinThresholdRatio: .3,
    flipSec: .66, spinSec: .52, grabSec: .38,
  },
  carve: {
    enabled: true, leanInSec: .1, centerSec: .06, reverseToCenterSec: .05,
    legacyLeanPerSec: 8, groundBitePerSec: 5.8, airBitePerSec: 2.6,
  },
  motion: {
    enabled: true, impactShakeM: .18, scrapeSec: .47, scrapeShakeMPerSec: .13, shakeDecayPerSec: 7,
    shakeXRadPerSec: 134, shakeYRadPerSec: 96,
    speedLinesStartMps: 16, speedLinesRangeMps: 45, speedLinesOpacityRatio: .75,
  },
};
