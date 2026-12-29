// Windows are +/- song seconds. Slower tempo stretches the whole score, windows included.
export const levels = [
  { name: 'Easy', tempoRatio: 1, heat: 0, leadSec: 1.85, perfectSec: .075, greatSec: .15, goodSec: .21, bufferSec: .11 },
  { name: 'Medium', tempoRatio: 1.09, heat: .11, leadSec: 1.5, perfectSec: .061, greatSec: .115, goodSec: .17, bufferSec: .055 },
  { name: 'Hard', tempoRatio: 1.19, heat: .23, leadSec: 1.2, perfectSec: .047, greatSec: .09, goodSec: .135, bufferSec: .03 },
  { name: 'Expert', tempoRatio: 1.31, heat: .36, leadSec: .95, perfectSec: .034, greatSec: .067, goodSec: .105, bufferSec: .015 },
];

export const T = {
  maxFrameSec: .1, slowRatio: .7, firstBonusSec: .09, regripSec: .2, minHugSec: .65,
  feedbackSec: .62, approachSec: .65, comboStepHits: 5, maxMultiplier: 4,
  points: { perfect: 100, great: 80, good: 60, miss: 0 }, clearPercent: 60,
  lookaheadSec: .15, schedulerMs: 25, startLeadSec: .045, maxLatencySec: .25,
  blinkLengthSec: .13, rubPeriodSec: 4.25, rubLengthSec: .8, rubHeightPx: 15,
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
