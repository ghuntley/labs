// The hub and offline referee share all of the rules, including the clocks.
export const rules = Object.freeze({
  gaps: 40, hearts: 7, capacity: 7, shot: 2, splash: 5, splashDamage: 2,
  streakMs: 12000, comboEvery: 3, wrongMs: 1500, placementMs: 240, reloadMs: 850,
  shieldMs: 4000, searchMs: 8000, gatherMs: 2200, roundLimitMs: 30 * 60 * 1000,
});

export const feel = Object.freeze({
  aiMoveS: [10, 6.5, 3.8], aiJitterS: 1.4, aiAimS: 1.2, aiRestS: 15,
  maxStepS: 0.1, bufferMs: 250, feedbackMs: 2100, poseMs: 1150,
  popMs: 230, shakeMs: 220, shakePx: 4, flashMs: 75, flashGapMs: 350,
  burstMs: 480, sparks: 10, confettiMs: 2300, tempoBpm: [0, 84, 124],
});
