// Match rules shared by offline play and the realtime referee.
// Distances are in map cells (1 cell = 1 world unit), times in seconds.
export const R = {
  tickHz: 10,
  mapSize: 96,
  fogCell: 2, // cells per fog texel side

  // Economy
  startGold: 350,
  startAether: 40,
  aetherCap: 300,
  baseAetherPerSec: 1.0,
  spireAetherPerSec: 1.2,
  wellAetherPerSec: 1.6,
  carryGold: 8,
  mineSec: 2.2,
  workersPerLode: 5,
  lodeGold: 4000,
  homeLodeGold: 9000,
  trickleGoldPerSec: 1.5, // the Citadel never leaves you broke
  baseSupply: 40,
  outpostSupply: 12,
  maxSupply: 76,
  maxUnits: 96, // hard slots per side, workers included
  maxBuildings: 28,
  maxQueue: 5,
  buildRadius: 15,
  outpostRadius: 11,
  outpostSnap: 7,

  // Tide
  tidePeriodSec: 120,
  tideLow: -0.55,
  tideHigh: 0.45,
  tideWarnSec: 10,
  wadeDepth: 0.12,
  wadeSpeed: 0.55,
  wadeDamageTaken: 1.25,
  roadSpeed: 1.3,

  // Combat
  acquireBonus: 3.5,
  leash: 11,
  repathSec: 1.2,
  counterStrong: 1.75,
  counterWeak: 0.65,
  vetKills: [2, 5, 9],
  vetBonus: 0.12,
  salvageShare: 0.15,
  salvageSec: 40,
  salvageRadius: 2.6,
  regenDelaySec: 5,

  // Objectives
  spireRadius: 4.5,
  spireCaptureSec: 7,
  spireVision: 13,
  dominionGoal: 1000,
  dominionPerSpire: 1.1, // per second for each spire held beyond the enemy's count
  dominionHold: 0.5, // per second per spire regardless
  dominionStartSec: 90,
  matchLimitSec: 900,
  doctrineAtSec: [75, 240],
  doctrineAutoSec: 45,

  // Second Wind
  windAtFrac: 0.4,
  windShieldSec: 10,
  windAether: 100,

  // Powers
  causewaySec: 45,
  causewayWidth: 2.2,
  causewayMaxLen: 26,
  maxCauseways: 6,
  maxZones: 16,
  maxShots: 400,
  maxSalvage: 60,
  pathBudgetPerTick: 24,
  maxOrderQueue: 8,
};

export const DT = 1 / R.tickHz;
