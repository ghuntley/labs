// Seconds on the play clock, CSS pixels on glass, tiles on the board.
// The five switches are independent so each change can be tried in isolation.
export const tuning = {
  actionBufferEnabled: true,
  turnRecoverySec: 0.09,
  actionBufferSec: 0.13,

  holdWalkEnabled: true,
  holdDelaySec: 0.2,
  // Leave time for a complete turn even on a 30 Hz display.
  repeatIntervalSec: 0.14,

  directMapEnabled: true,
  swipeThresholdPx: 20,
  tapTimeoutSec: 0.6,
  diagonalRatio: Math.tan(Math.PI / 8),
  doubleTapSec: 0.32,

  easedStepEnabled: true,
  stepDurationSec: 0.08,
  monsterStepDurationSec: 0.09,

  throwGuideEnabled: true,
  throwRangeTiles: 7,
  returnDurationSec: 0.24,
  spinRateHz: 20,

  bumpDurationSec: 0.16,
  bumpDistanceTiles: 0.3,
  popDurationSec: 1.1,
  popFadeSec: 0.5,
  popRiseTilesPerSec: 0.6,
  hitTintSec: 0.12,
  hurtTintSec: 0.2,
  shakeDurationSec: 0.25,
  dropShakeDurationSec: 0.3,
  shakeSpeedPxPerSec: 15,
  shakeXRadPerSec: 65,
  shakeYRadPerSec: 82,
  scrollFlashSec: 0.4,
  flashSpacingSec: 0.35,
  flashOpacityRatio: 0.25,
  spitDurationSec: 0.3,
  particleDurationSec: 0.5,
  particleVariationSec: 0.3,
  resultDelaySec: 1.1,
};
