// Every number that shapes pacing, balance and feel. Shared with the realtime hub,
// so keep this file free of imports and browser APIs.

export const T = {
  // ---- calendar
  startYear: 1966,
  careerYears: 60,
  ticksPerYear: 6,        // one tick is two months
  tickSec: 3.6,            // real seconds per tick at 1x
  pulsesPerTick: 8,       // simulation steps per tick; each can emit an orb
  speeds: [1, 2, 4],
  maxCatchUpPulses: 40,
  quickRate: 12,          // ?quick test clock multiplier

  // ---- economy
  startCash: 12000,
  startFans: 40,
  startMuse: 6,
  cashCap: 999_000_000,
  fansCap: 900_000_000,
  museCap: 9999,
  inflationPerYear: 0.012,
  debtLimit: [-8000, -30000, -150000, -600000],
  bailoutCash: [10000, 40000, 200000, 800000],
  comebackFanLoss: 0.35,

  // ---- production
  stageTicks: [2, 2.5, 3.25],         // per stage for Single, EP, Album
  cleanupTicks: [1.25, 1.5, 2],
  sizeCost: [1, 1.8, 3],
  sizeSales: [1, 1.75, 2.9],
  sizeExpect: [1, 1.3, 1.75],
  sizeLife: [10, 14, 20],         // ticks on the chart
  baseCost: [2500, 8000, 30000, 110000],
  baseSales: [4600, 13500, 46000, 150000],   // units for a 7/10 single over its life
  unitPrice: 1.25,
  pointsPerPulse: 0.42,
  musePerPulse: 0.05,
  flubPerPulse: 0.09,
  cleanupPerPulse: 0.6,
  sliderMax: 10,
  sliderDefault: 5,

  // ---- scoring
  parScale: 1.15,                 // reference output relative to raw generation
  parStart: 30,                   // points critics expect from a debut single
  parCrew: [1, 1.7, 2.9, 3.9],    // expected output per studio, relative to one player
  parYearSlack: 0.004,            // extra expectation per year beyond typical growth
  parSelfWeight: 0.6,             // how much your own recent output moves the bar
  parSelfRange: [0.6, 1.6],
  scoreWeights: { points: 0.42, focus: 0.28, fit: 0.24, ratio: 0.06 },
  fitScore: [0.1, 0.38, 0.64, 0.85, 1],
  scoreFloor: 0.2, scoreSpan: 0.92, scoreTop: 9.5, scoreExp: 1.12,
  flubPenalty: 0.02,
  flubPenaltyCap: 0.16,
  repeatPenalty: 0.12,
  staleWindow: 4,                 // reusing a combo within this many releases costs a little
  stalePenalty: 0.05,
  genreRepeatPenalty: 0.04,
  gearBonus: 0.022,
  gearCap: 0.14,
  criticSpread: 0.9,
  debutFloor: 5.5,
  mercyAfterFlops: 2,
  mercyBonus: 0.6,
  assistBonus: 0.8,

  // ---- market
  salesCurve: 2.4,                // sales ∝ (score/7)^curve
  fanPull: 0.18,
  decay: [0.8, 0.85, 0.89],
  launchShare: 0.22,
  hypeSales: 0.006,               // per hype point
  hypeCap: 100,
  hypeDecayPerTick: 4,
  trendSales: 1.25,
  eraTasteSales: 0.2,
  fansPerUnit: 0.08,
  fanLossBelow: 4.5,
  catalogRate: 0.004,             // share of lifetime revenue paid per year as back catalogue
  chartSize: 20,
  marketRef: 2600,                // units per tick around the middle of the chart in 1966
  marketGrowth: 0.072,
  marketTierWeight: 0.6,          // how far the chart follows your studio rather than the calendar
  marketTier: 0.62,
  chartTop: 2.6,
  chartSlope: 0.87,
  certs: [1, 1.7, 2.8],            // multiples of a tier's reference units: gold, platinum, diamond
  certRef: 2.3,

  // ---- people
  energyDrainPerTick: 1.7,
  energyAfterJob: 6,
  energyRestPerTick: 25,
  energyIdlePerTick: 6,
  tiredBelow: 30,
  tiredOutput: 0.8,
  tiredFlubs: 1.6,
  xpPerLevel: 100,
  xpPerTick: 7,
  levelGain: 5,
  statCap: 250,
  trainTicks: 3,
  trainGain: 12,
  trainCost: [1500, 5000, 16000, 50000],
  hireSearchCost: [0, 2000, 8000, 30000],
  salaryBase: [0, 500, 1500, 4500],   // per tick
  restTicks: 3,
  candidates: 3,

  // ---- activities
  researchTicks: 4,
  gigTicks: 3,
  gigPay: [4000, 12000, 42000, 150000],
  tourTicks: 6,
  tourCost: [0, 12000, 60000, 260000],
  tourPayPerFan: 1.6,
  promoCost: [1500, 6000, 26000, 110000],
  promoHype: [25, 45, 70],
  promoScale: [1, 2.4, 5],
  eventEveryTicks: [16, 28],
  firstEventTick: 14,
  awardsEveryYears: 5,
  trendEveryTicks: 18,
  dealEveryTicks: 30,
  insightsPerReport: 3,

  // ---- sparks and flow (the hands-on layer)
  sparkEverySec: [3.5, 6.5],
  sparkLifeSec: 3.2,
  sparkGraceMs: 180,              // late taps still count
  sparkHitScale: 1.7,             // pickup radius over drawn radius
  sparkPoints: 2.2,
  sparkStreakCap: 8,
  flowPerSpark: 26,
  flowPerPulse: 0.5,
  flowSec: 9,
  flowMult: 1.8,
  flowWarnSec: 2,
  autoSparkShare: 0.6,

  // ---- feel
  orbRiseSec: 0.55,
  orbFlySec: 0.6,
  orbMax: 70,
  countUpSec: 0.7,
  reviewStaggerMs: 420,
  reviewHoldMs: 500,
  camEase: 6,
  shakeDecayPerSec: 1.6,
  shakeMaxPx: 10,
  shakeOnBig: 0.45,
  confetti: [0, 30, 90, 180],
  toastSec: 3.6,
  hintIdleSec: 25,
  refuseGapMs: 250,
  celebrateSec: [0.3, 1.2, 2.5, 4],   // how long the band cheers, by size of the moment
  gearDefaultMax: 8,              // newest gear switched on by default in the composer
  duckDb: 5,
  duckSec: 0.4,
  sfxGapMs: 45,
  autosaveSec: 45,
  feel: { sparks: true, flow: true, orbs: true, shake: true, confetti: true, mercy: true, countUp: true, beatBob: true },

  // ---- network
  sendEverySec: 1,
  retryMs: 1500,
  maxRetryMs: 30000,
};

// The shared live scene. Same rules on the hub and offline.
export const S = {
  maxSeats: 6,
  fill: 5,                 // bots top the scene up to this many artists
  chartMax: 10,
  entryLifeMs: 240000,
  decayEveryMs: 5000,
  decayPerStep: 1.6,
  releaseGapMs: 6000,
  hypeGapMs: 2500,
  hypeHeat: 6,
  hypeMaxPerEntry: 6,
  featureGapMs: 20000,
  featureHeat: 8,
  trendMs: 150000,
  trendHeat: 8,
  festMs: 160000,
  festBreakMs: 45000,
  festGoal: 200,
  festGoalPerHuman: 90,
  festPerRelease: 36,
  festThemeBonus: 20,
  festPerHype: 6,
  botFestShare: 0.3,
  botReleaseMs: [38000, 70000],
  botHypeMs: [9000, 20000],
  ledger: 24,
  feed: 10,
  crownHoldMs: 20000,
};
