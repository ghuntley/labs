// Feel values for Hold the File. Times are seconds unless the name ends in Ms.
export const T = {
  claimsPerDay: 12,
  startHealth: 3,
  checksPerDay: 3,
  teachClaims: 3,
  teachLimitSec: 14,
  earlyLimitSec: 10,
  lateLimitSec: 7.2,
  slowRatio: 1.45,
  enterSec: 0.22,
  feedbackSec: 1.05,
  inputBufferMs: 160,
  stampLockMs: 280,
  maxFrameSec: 0.1,
  comboStep: 1,
  maxMultiplier: 5,
  pointsCorrect: 100,
  pointsCheckBonus: 25,
  shakePx: 6,
  flashSec: 0.18,
  retryMs: 900,
  retryLimitMs: 20000,
  maxPeers: 5,
};

export const clamp = n => Math.max(0, Math.min(1, n));
