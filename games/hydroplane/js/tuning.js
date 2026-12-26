// Toggle one comparison at a time. Durations are in simulation seconds.
export const tuning = {
  stepSec: 1 / 120,
  // Floating-point tolerance for edges exactly on a fixed-step boundary.
  clockEpsilonSec: 1e-9,
  maxCatchUpSec: .18,
  titleIntervalSec: .032,
  doubleTapSec: .34,
  nitroCueM: 45,
  timedInput: { enabled: true },
  newestDirection: { enabled: true },
  launchTrim: { enabled: true, bufferSec: .12, tapDegPerSec: 7.5 },
  steering: {
    enabled: true,
    // Keep the original terminal speeds (accel / drag). Times are from rest
    // to full lock, full lock to rest, and full lock to zero on reversal.
    pier: { accelMps2: 28, dragPerSec: 4.1, startSec: .20, stopSec: .12, reverseSec: .09 },
    water: { accelMps2: 21, dragPerSec: 2.35, startSec: .34, stopSec: .22, reverseSec: .15 },
  },
  gasSlide: { enabled: true },
  camera: {
    shakeM: .4, shakeRadPerSec: 75, shakeDecayPerSec: 6,
    speedFovDegPerMps: .082, maxSpeedFovDeg: 8, boostFovDeg: 6,
    trailSec: .22, leadSec: .12, followPerSec: 9,
  },
  render: {
    slowRunSec: .052, slowTitleSec: .075, reduceBudgetAfterSec: .6,
    titleReflectionSec: .1, nitroPerSidePerSec: 720, smokePerSec: 180,
  },
};
