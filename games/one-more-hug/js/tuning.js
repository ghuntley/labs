// One fixed monitor shot. The score, the actors and the lane use the same clock.
export const T = {
  stepSec: 1 / 120, maxSteps: 12, durationSec: 31 + 1 / 3, slowRatio: .7,
  patsSec: [1.75, 2.75, 3.75, 5.25, 6.25, 7.25, 8.25, 9.75, 10.75, 11.75, 12.75],
  stirSec: 12.2, sitSec: 13.25, turnSec: 14.45, hugSec: 15.75, releaseSec: 19,
  tucksSec: [20.75, 21.75, 22.75, 24.25, 25.25, 26.25],
  hushSec: 27.25, stillSec: 29.9, peekSec: 30.55,
  // Key poses: ease in, hold, ease out. Absolute monitor seconds.
  sitEndSec: 14.5, lieSec: 19.36, lieEndSec: 20.5, turnEndSec: 15.15,
  nuzzleSec: [17.62, 18.38, 18.95, 19.34], leanSec: [20.2, 22.4, 25.9, 27.05],
  feetSec: [20, 21, 26.5, 27.5], sitBackSec: [26.77, 27.85], facepalmSec: [27.8, 28.65],
  blinkLengthSec: .13, rubPeriodSec: 4.25, rubLengthSec: .8, rubHeightPx: 15,
  windowSec: .21, perfectSec: .075, bufferSec: .11, lateGraceSec: .11, firstBonusSec: .09,
  regripSec: .2, minHugSec: .65, leadSec: 1.85, tellSec: .55, feedbackSec: .62,
  patSec: .34, pressSec: .15, squashRatio: .105, hugPerSec: 10, tuckPerSec: 6,
  breathSec: 3.7, swaySec: 5, blinkSec: 4.5, popSec: .28, sparkleSec: .6, heartSec: 1.2,
  shakePx: 2, glowSec: .45, minFlashSec: .4, maxDpr: 2, maxPixels: 3_000_000,
  pitchVarianceRatio: .06, maxPitchSteps: 5, sfxGapSec: .065,
  frameBudgetSec: 1 / 60, measureSec: .8, overBudgetRatio: 1.12, dprFloor: 1.25, dprCutRatio: .8,
  ambientIntervalSec: 1 / 34,
  sampleSec: .45, retryMs: 900, retryLimitMs: 20000,
};
export const clamp = n => Math.max(0, Math.min(n, 1));
export const mix = (a, b, f) => a + (b - a) * f;
export function ease(t, start, end) {
  const f = clamp((t - start) / (end - start));
  return f * f * (3 - 2 * f);
}
