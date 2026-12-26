// World pixels (the scene is 540 px high) and seconds. Switches are live so
// individual patterns can be compared from the console without restarting.
export const tuning = {
  newestDirection: { enabled: true },
  flapBuffer: { enabled: true, bufferSec: 0.1 },
  actionBuffer: { enabled: true, bufferSec: 0.15 },
  steering: {
    // reverseSec brakes from full speed to zero; startSec accelerates out.
    enabled: true,
    ground: { speedPxPerSec: 190, startSec: 0.1, stopSec: 0.06, reverseSec: 0.05, legacyRatePerSec: 10 },
    air: { speedPxPerSec: 230, startSec: 0.15, stopSec: 0.16, reverseSec: 0.09, legacyRatePerSec: 4 },
  },
  peckReach: {
    enabled: true, activeSec: 0.125, forwardPx: 48, upPx: 52,
    foodWidthPx: 80, foodHeightPx: 100, gullRadiusPx: 45, binWidthPx: 80, binHeightPx: 120,
  },

  flapCooldownSec: 0.22,
  flapSpeedPxPerSec: 360,
  flapRearmRisePxPerSec: 120,
  gravityPxPerSec2: 1100,
  glideGravityPxPerSec2: 320,
  glideLimitPxPerSec: 70,
  diveGravityPxPerSec2: 900,
  walkThresholdPxPerSec: 10,
  walkRadPerPx: 0.07,
  landingSoundPxPerSec: 200,
  peckSec: 0.25,
  honkCooldownSec: 2.5,
  respawnShieldSec: 2.5,
  shieldPulseHz: 2,
  shieldOpacityRatio: 0.7,
  shieldPulseDepthRatio: 0.25,
  cameraRatePerSec: 5,
  stepSec: 1 / 120,
  maxCatchUpSec: 0.05,
  doubleTapSec: 0.35,
};
