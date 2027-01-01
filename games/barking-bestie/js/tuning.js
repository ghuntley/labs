// Every feel and pacing number for My Barking Bestie. Units are in the names.

// Simulation and combat timing.
export const T = {
  simStepSec: 0.05,
  maxCatchUpSec: 2,
  autosaveSec: 20,
  eventSaveGapSec: 10,
  offlineCapSec: 3 * 86400,
  offlineMinSec: 60,
  offlineSteps: 600,

  // Combat rhythm
  autoAttackSec: 1.0,
  enemyAttackSec: 1.7,
  enemyFirstAttackSec: 1.3,
  spawnDelaySec: 1.6,
  spawnDelayMinSec: 0.5,
  bossGapSec: 0.9,
  knockOutSec: 2.5,
  regenPctPerSec: 0.01,
  restRegenPctPerSec: 0.3,
  globalCooldownSec: 0.25,
  skillBufferMs: 250,

  // Manual bark
  barkCooldownMs: 160,
  barkHoldRepeatMs: 220,
  barkMult: 0.45,
  comboWindowMs: 1200,
  comboStepPct: 0.02,
  comboCap: 25,

  // Telegraphs and dodging
  telegraphMs: 1000,
  perfectDodgeMs: 280,
  dodgeGraceMs: 120, // a dodge this long after impact still counts
  dodgeCooldownMs: 700,
  heavyEveryHits: 4,
  heavyMult: 3,
  perfectCounterMult: 3,
  mercyInvulnMs: 400,
  lastSliverPct: 0.2, // a hit from above this share of health leaves 1 HP once per fight

  // Frenzy
  hypeMax: 100,
  hypePerBark: 2.2,
  hypePerSkill: 4,
  hypePerDodge: 10,
  hypePerPerfect: 18,
  hypePerKill: 1.5,
  frenzySec: 10,
  frenzyWarnSec: 2,
  frenzyDamageMult: 3,
  frenzySpeedMult: 2,
  frenzyLootMult: 2,

  // Loot
  eliteChance: 0.18,
  dropChance: 0.55,
  mobDropChance: 0.04,
  pityKills: 4,
  surpriseChance: 0.08,
};

// Presentation.
export const F = {
  hitStopLightMs: 0, // ordinary hits never pause the fight
  hitStopHeavyMs: 70,
  hitStopKillMs: 90,
  hitStopBossMs: 160,
  slowMoScale: 0.3,
  slowMoSec: 0.7,
  traumaPerHit: 0.12,
  traumaPerHeavy: 0.35,
  traumaPerBoss: 0.7,
  traumaDecayPerSec: 1.6,
  shakeMaxPct: 0.018,
  shakeMaxDeg: 1.4,
  flashMs: 80,
  maxFlashesPerSec: 3,
  lungeSec: 0.32,
  knockbackDist: 26,
  knockbackDecay: 10,
  squash: 0.18,
  springK: 260,
  springDamp: 16,
  particlesHit: 8,
  particlesKill: 26,
  particleLifeSec: 0.6,
  maxParticles: 420,
  maxNumbers: 18,
  numberLifeSec: 0.9,
  barLagDelaySec: 0.4,
  barLagDrainSec: 0.35,
  cameraK: 6,
  cameraPunch: 0.05,
  bannerSmallSec: 1.6,
  bannerMedSec: 2.6,
  bannerBigSec: 4,
  toastSec: 3.2,
  countUpSec: 0.6,
  uiRefreshSec: 0.1,
  holdDelayMs: 300,
  holdRepeatMs: 80,
  hintAfterSec: 45,
  duckDb: 5,
  duckSec: 0.4,
  musicFadeSec: 1.2,
  maxVoices: 3,
  streakResetSec: 1.0,
};

// Switches for comparing feel with and without a pattern.
export const SW = { hitStop: true, slowMo: true, buffer: true, mercy: true, lastSliver: true, pity: true, punch: true, shake: true };

// Economy. Boss n is `bossGrowth` times stronger than boss n-1.
export const E = {
  maxNum: 1e300,
  maxBoss: 200,
  bossBase: 130,
  bossGrowth: 2.4,
  bossAtk: 1.25, bossDef: 1, bossHp: 9, bossSoak: 1.6, mobSoak: 0.12,
  dogHpMult: 6,

  zCap: 1000, zRegen: 60, zPower: 1,
  mCap: 600, mRegen: 30, mPower: 1,

  trainMaxPerSec: 10,
  trainExp: 0.75,
  trainCapCut: 0.88,

  woofShare: 0.47, // share of each boss step repaid through WOOF
  woofPrevShare: 0.08,
  woofFree: 3,
  steep: 0.22, steepFrom: 28, steep2: 0.12, steep2From: 60,
  rebirthMinSec: 60,
  firstPupFloor: 2, // the very first re-pup always pays at least this

  zoneGrowth: 3,
  zoneBase: 20,
  huntHpMult: 6,
  gearW: 0.4,
  fiendEdge: 0.75, mobCreep: 0.13,
  itemMax: 100,
  kibbleGrowth: 8,
  treatGrowth: 1.12,
  forgeWork: 20000, forgeWorkGrow: 8, forgeVal: 0.25, forgeGrow: 3,
  stashWork: 30000,
  ritWork: 15000,
  tapeWork: 40000, tapeVal: 0.05,
  bguWork: 1.5e6,
  wishWork: 5e11,
};
