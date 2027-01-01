// Every feel and balance number lives here. Shared with the live referee,
// so keep this file free of imports and browser APIs.

export const T = {
  // Simulation
  stepHz: 120,
  maxCatchUpSteps: 30,

  // Client trust
  startHearts: 5,
  maxHearts: 8,
  healEveryStreak: 6,
  healPerShift: 1,

  // Fuses: how long a card waits before the client acts on it.
  fuseBaseSec: 9,
  fusePerCharSec: 0.06,
  clipFuseScale: 0.72,
  threadFuseScale: 0.85,
  goldFuseScale: 0.9,
  passedFuseScale: 1.25,
  lateGraceSec: 0.25, // coyote time after the fuse burns out
  warnFuseSec: 3,
  mercyFuseScale: 1.15, // a breather on the last heart

  // Pacing
  firstCardSec: 0.9,
  nextCardSec: 0.45,
  secondCardSec: 3.2,
  arriveSec: 0.35,
  readGuardSec: 0.22, // ignore verdicts on a card this fresh (double taps)
  bufferSec: 0.2, // an early dismiss this close to the unlock is kept
  introSec: 2.2,
  outroSec: 2.4,

  // Scoring
  basePoints: 100,
  quickBonus: 50,
  sharpFrac: 0.7, // fuse left for a "Sharp!" call
  clutchFrac: 0.2, // fuse left for a "Close call!"
  clutchBonus: 60,
  streakPerStep: 3,
  multStep: 0.5,
  maxMult: 4,
  clipMult: 1.5,
  goldMult: 3,
  goldChance: 0.07,
  lookupMult: 0.5,
  threadBonus: 250,
  reviewBonus: 300,
  assistBonus: 150,
  heartBonus: 200,
  perfectBonus: 1000,
  surgeBonus: 300,
  waveBonus: 750,
  maxScore: 2_000_000,

  // Tools
  lookupsPerShift: 2,
  maxLookups: 4,
  lookupEveryStreak: 8,
  lookupFreezeSec: 4,
  passCooldownSec: 18,

  // In the zone
  zoneCharge: 10,
  zoneSec: 10,
  zoneWarnSec: 2.5,
  zoneMult: 2,
  zoneFuseRate: 0.7,

  // Corrections
  fixLockSec: 0.7,
  fixAutoSec: 6,
  hintAfterMisses: 2,
  hintIdleSec: 5,

  // Fact-check panels (three-bullet chatbot answers)
  reviewFuseSec: 20,
  reviewLines: 3,

  // Boss
  bossHp: 16,
  bossTelegraphSec: 1.1,
  bossRestSec: 1.6,
  overloadSec: 16,
  overloadNeed: 3,
  overloadBreakDmg: 2,
  reviewDmg: 3,
  bossPhase2Rate: 1.15,

  // Deck
  memosPerShift: 3,
  badShare: 0.56,
  maxSameRun: 3,
};

// The shared firm. Times in ms because the hub clock is in ms.
export const F = {
  maxSeats: 4,
  waveHp: 14,
  waveHpPerSeat: 10,
  waveGrowth: 3,
  maxWaveHp: 120,
  surgeEveryMs: 32_000,
  firstSurgeMs: 20_000,
  surgeMs: 16_000,
  surgeNeedBase: 1,
  surgeNeedPerSeat: 2,
  surgeBreakDmg: 4,
  surgeHeal: 3,
  restMs: 7_000,
  coverEvery: 5,
  passTtlMs: 40_000,
  passGapMs: 6_000,
  maxPasses: 6,
  verdictBurst: 6,
  verdictRefillMs: 700,
  logSize: 8,
  queueSize: 6,
};

export const FX = {
  hitStopSec: 0.06,
  heavyStopSec: 0.12,
  slowMoScale: 0.3,
  slowMoSec: 0.9,
  traumaHit: 0.22,
  traumaMiss: 0.5,
  traumaBig: 0.7,
  traumaDecayPerSec: 1.6,
  shakeMaxFrac: 0.012,
  shakeMaxDeg: 1.2,
  flashSec: 0.08,
  flyOutSec: 0.42,
  shredSec: 0.55,
  particles: 16,
  particleLifeSec: 0.7,
  maxParticles: 420,
  swipeFrac: 0.22, // of card width to commit
  flickPxPerSec: 700,
  flickMinPx: 28,
  tapSlopPx: 10,
  tiltDeg: 12,
  springK: 260,
  springDamp: 20,
  countUpPerSec: 10,
  ghostHoldSec: 0.4,
  camK: 6,
  duckDb: 5,
  duckSec: 0.35,
  retryMs: 1000,
  maxRetryMs: 16000,
  ackMs: 600,
};

// Switches for comparing feel with and without each layer.
export const ON = {
  hitStop: true,
  slowMo: true,
  grace: true,
  buffer: true,
  particles: true,
  mercy: true,
};
