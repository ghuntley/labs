// A stub of chalk should catch on warm brick and leave a powdery trail you
// want to extend just one paver farther. Geometry is in half-diagonals (u).
export const T = {
  streakSec: 1.25, milestoneBricks: 10, hintDelaySec: 3.5,
  sweepStepU: .18, grazeInsetU: .09, edgeReachU: .23, contactRadiusU: 1.4,
  cursorMinPx: 18, cursorMaxPx: 32, cursorAngleRad: .66,
  cameraPerSec: 9, settleRows: .002, historyRows: 20, maxFrameSec: .1,
  repeatDelaySec: .23, repeatSec: .095, revealSec: .19, pressSec: .13,
  shakePx: 2.4, shakeDecayPerSec: 2.8, shakeHz: 14, flashSec: .068, flashGapSec: .35, flashAlpha: .38,
  dustCount: 16, dustLifeSec: .4, dustSpeedPxSec: 185, dustDragPerSec: 6, dustSpreadRad: 3.6,
  dustRadiusPx: 3.1, dustLimit: 180, puffSec: .24, bumpSec: .21,
  peerSec: 1.65, peerFadeSec: .4, peerBlendSec: .1, peerHoldSec: .65,
  arenaRows: 5, pushRows: 3, pushGlowSec: 1.2, cutTrauma: .76, cutFlashAlpha: .82, blockedSec: .34,
  wideUnitRatio: .07, tallUnitRatio: .035, wideAnchorRatio: .685, tallAnchorRatio: .62,
  birdHopPx: 5, birdHopHz: 2, timerStepMs: 100, soloNoticeMs: 2700,
  cutHz: 1130, cutEndHz: 165, cutSec: .12, eventGain: .11, eventGapSec: .13,
  pickupHz: 740, alertHz: 310, pushHz: 940, lockedHz: 215,
  retryMs: 900, jitterMs: 350, maxRetryMs: 18000, resendMs: 600,
  audioGapSec: .035, scrapeSec: .14, filterHz: 2700, scrapeGain: .24, rubHoldSec: .063,
  popHz: 510, pickStepHz: 38, popSec: .085, popGain: .105, pickGain: .13,
  chimeSec: .23, chimeGain: .038, completeGain: .081, ringSec: .46, ringGain: .052,
  attackSec: .005, pitchSteps: [0, 2, 4, 7, 9, 12, 14, 16, 18],
  pixelBudget: 2_600_000, maxDpr: 2, fxDpr: 1.35, overscanRatio: .25, foreshorten: .9,
};

export const chalk = [
  ['Pink', '#ff8fb7'], ['Apricot', '#ffb07d'], ['Lemon', '#ffe782'],
  ['Mint', '#7fefbf'], ['Sky', '#88dafa'], ['Lilac', '#c3a0ff'],
];
// The six-stick solo palette stays unchanged. Two more shades and a distinct
// mark for every seat keep a crowded street legible without hue alone.
export const teams = [...chalk, ['Coral', '#ff7162'], ['Ice', '#fff9e6']];
export const signs = ['♥', '◆', '★', '▲', '✚', '●', '■', '✦'];
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const TAU = Math.PI * 2;
// Seed each texture independently: resizing and recycled rows do not reshuffle the street.
export function random(seed) {
  let n = seed | 0;
  return () => ((n = Math.imul(n, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}
