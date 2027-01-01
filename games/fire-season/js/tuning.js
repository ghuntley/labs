// Grid in cells. Distances in cells unless a name says otherwise. Times in seconds.
// Zero shake or flash disables that layer. Season clocks use seconds, never frames.
export const T = Object.freeze({
  cols: 36,
  rows: 26,
  cellPx: 28,
  startBudget: 2800,
  breakCost: 35,
  trailCost: 22,
  burnCost: 18,
  leaseCost: 650,
  caterCost: 80,
  restCost: 0,
  bomberMax: 2,
  tankerCount: 3,
  tankerWater: 100,
  sprayCost: 18,
  sprayRadius: 1.35,
  refillSec: 2.4,
  minTrail: 38,
  trailDecayPerSec: 0.18,
  breakDecayPerSec: 0.12,
  spreadTickSec: 0.48,
  fireEatPerTick: 14,
  townEatPerTick: 6,
  baseIgnite: 0.16,
  windIgnite: 0.22,
  fdrIgnite: [0.55, 0.75, 1, 1.28, 1.55, 1.9],
  fdrNames: ['Low–Moderate', 'High', 'Very High', 'Severe', 'Extreme', 'Catastrophic'],
  windNames: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  windDx: [0, 1, 1, 1, 0, -1, -1, -1],
  windDy: [-1, -1, 0, 1, 1, 1, 0, -1],
  windChangeSec: 11,
  fdrRiseSec: 14,
  daySec: 12,
  seasonDays: 4,
  firstSparkSec: 2.4,
  sparkEverySec: 9.5,
  arsonDay: 2,
  arsonAtSec: 4,
  hrEverySec: 16,
  fatigueWorkPerSec: 1.6,
  fatigueRestPerSec: 4.2,
  moraleFatigue: 62,
  moraleDropPerSec: 0.7,
  moraleCater: 14,
  lookoutBonus: 0.12,
  tankerSpeed: 3.4,
  tankerSlow: 1.7,
  bomberReloadSec: 7.5,
  bomberRadius: 2.1,
  hazardRadius: 2.2,
  hazardSafeWind: 2,
  stepSec: 1 / 60,
  maxDtSec: 0.05,
  inputBufferSec: 0.12,
  shakePx: 4.2,
  flashAlpha: 0.38,
  traumaDecay: 1.6,
  chaseAccel: 18,
  chaseBrake: 22,
  chaseTurn: 3.4,
  chaseMax: 9.2,
  chaseDrag: 1.8,
  arsonMax: 7.6,
  arsonTurn: 2.6,
  bustRange: 1.15,
  bustHoldSec: 0.55,
  chaseLimitSec: 16,
  wantedMax: 5,
  wantedRisePerSec: 0.18,
  retryMs: 800,
  maxRetryMs: 20000,
  maxSeats: 4,
  packetHz: 8,
});

export const KIND = Object.freeze({
  GRASS: 0,
  BUSH: 1,
  TRAIL: 2,
  WATER: 3,
  ROCK: 4,
  TOWN: 5,
  DEPOT: 6,
});

export const JOB = Object.freeze(['idle', 'breaks', 'trails', 'tanker', 'lookout', 'burns', 'rest']);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const idx = (x, y) => y * T.cols + x;
export const inb = (x, y) => x >= 0 && y >= 0 && x < T.cols && y < T.rows;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
