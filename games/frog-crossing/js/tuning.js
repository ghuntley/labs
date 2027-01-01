// Feel numbers for Leapfrog Rally. Times in seconds, distances in cells
// unless the name says otherwise. Change one value at a time.
export const T = {
  cols: 13, rows: 15, startX: 6, startY: 0, medianY: 6, goalY: 13, winY: 14,
  hopDurationSec: 0.13, hopBufferSec: 0.12, hopHeightCells: 0.42,
  leapChargeMinSec: 0.22, leapChargeMaxSec: 0.68, leapTwoSec: 0.22, leapThreeSec: 0.48,
  leapDurationSec: 0.26, leapHeightCells: 0.78, airClearanceCells: 0.18,
  landSquash: 0.28, takeoffStretch: 0.22, squashRecoverSec: 0.14,
  tongueDurationSec: 0.16, tongueRangeCells: 1.72, tongueCooldownSec: 0.2, tongueGrabCells: 1.35,
  hurtboxScale: 0.62, pickupScale: 1.55, nearMissCells: 0.38,
  invulnAfterHitSec: 0.85, respawnDelaySec: 0.55, deathHoldSec: 0.42,
  timerSec: 48, timerWarnSec: 10, idleNudgeSec: 7,
  comboWindowSec: 1.1, flyScore: 50, nearMissScore: 80, rowScore: 10, crossScore: 250, timeBonus: 4,
  lives: 3, aiCount: 3, maxLive: 8,
  cameraLeadCells: 1.4, cameraBlendPerSec: 7.5, lookAheadSec: 0.18,
  shakePx: 5.5, shakeDecayPerSec: 2.4, flashAlpha: 0.32, flashSec: 0.09,
  particleLimit: 160, dustCount: 7, splashCount: 12,
  trainWarnSec: 1.25, trainPassSec: 2.4, trainGapSec: 5.6,
  turtleDiveSec: 1.1, turtlePeriodSec: 4.4,
  peerBlendSec: 0.1, sendHz: 10, retryMs: 800, retryLimitMs: 16000,
  hopHz: 420, landHz: 180, flyHz: 760, missHz: 980, deathHz: 140, leapHz: 310, tongueHz: 540,
  musicBpm: 112, pixelBudget: 2_400_000, maxDpr: 2,
};

export const biomes = [
  { id: 'suburb', name: 'Dusk Suburb', sky: '#f3b27a', road: '#3d4450', water: '#2f7d86', bank: '#4e8a45', accent: '#ffd27a' },
  { id: 'highway', name: 'Night Highway', sky: '#1c2744', road: '#2a2e38', water: '#1d4f6a', bank: '#2f5a38', accent: '#ffe08a' },
  { id: 'marsh', name: 'Reed Marsh', sky: '#7ec8b0', road: '#4a5344', water: '#1f6d62', bank: '#3d7a4a', accent: '#d8ff9a' },
  { id: 'railyard', name: 'Rail Yard', sky: '#c9846a', road: '#3a3330', water: '#3a5a62', bank: '#5a6a3a', accent: '#ffb36a' },
  { id: 'city', name: 'Neon City', sky: '#24143a', road: '#1c1a28', water: '#16324a', bank: '#24384a', accent: '#7af0ff' },
];

export const pads = [1, 4, 6, 8, 11];
export const dirs = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }];
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const wrap = (n, span) => ((n % span) + span) % span;
export function random(seed) {
  let n = seed | 0;
  return () => ((n = Math.imul(n, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}
