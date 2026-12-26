// Disable one pattern at a time to compare with the original controls.
// Times in seconds. These settings are local, never part of a room pose.
export const tuning = {
  newestDirection: { enabled: true },
  flare: {
    enabled: true, heightM: 2.4, bufferSec: .10, tapSec: .15,
    sinkMps: -.54, elevatorMps: 1.6, pitchRad: .09,
  },
  boost: {
    enabled: true, bufferSec: .16, spoolSec: .55,
    minRollM: 20, settleSec: .75, rotationMps: 10, manualPitchRatio: .32,
  },
  // Time constants for the pilot's rudder, independent of wind and trim.
  steering: {
    enabled: true, airStartSec: .11, airStopSec: .065,
    deckStartSec: .075, deckStopSec: .05, reverseRateRatio: 2,
    airDriftPerSec: 4.8, deckDriftPerSec: 8, deckWindRatio: .28,
    deckMaxMps: 1.55, lowMaxMps: 1.8, airMaxMps: 4, fullAuthorityM: 5,
  },
  motion: {
    enabled: true, strikeShakeM: .23, touchdownShakeM: .106, windShakeSec: .009,
    strikeDecaySec: .66, touchdownDecayPerSec: 9, crashRatio: .85,
    shakeXRadPerSec: 81, shakeYRadPerSec: 64, shakeRollRadPerSec: 49, rollRadPerM: .24,
    bankRatio: .095, pullbackM: 5, pullbackSec: 2, climbFovDeg: 9, liftKickDeg: 6, liftKickSec: .95,
    signalRadPerSec: 12, bonusPopSec: .23, cuePopSec: .215,
    ringGrowthPerSec: 1.65, ringSpinRadPerSec: .19, ringBurstRadPerSec: .87,
  },
  // Time over budget before stepping down the existing render resolution.
  rendering: {
    enabled: true, slowStepSec: .031, stallStepSec: .09, resizeDelaySec: .5,
  },
};
