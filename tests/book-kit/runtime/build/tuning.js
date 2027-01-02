// Tunables for props and dressing. Per-tier tables are indexed by engine.q.level (min, low, medium, high, ultra).
export const TUNING = {
  // LOD switches when distance / bounding radius exceeds these.
  lodRatio1: [0, 6, 10, 16, 24],
  lodRatio2: [0, 16, 26, 40, 60],
  lodCheckS: 0.2,
  // Small props vanish beyond radius * this.
  cullRatio: [40, 90, 140, 260, 400],
  texMaxPx: [256, 512, 1024, 2048, 2048],
  sceneTexMB: [24, 56, 110, 360, 640],   // texture memory one baked scene may take
  sceneLod: [2, 1, 0, 0, 0],
  shadowMinRadiusM: [1e9, 0.6, 0.3, 0.12, 0.05],
  maxLights: [0, 3, 6, 12, 16],
  maxShadowLights: [0, 0, 1, 2, 3],
  maxKitLights: [4, 16, 32, 64, 128],
  maxKitShadowLights: [0, 1, 2, 4, 6],
  maxFx: [0, 4, 8, 16, 24],
  flameReachM: 0.07,              // how far a candle's stand-in flame may stray from its effect
  instanceMin: 2,                 // copies of one prop before dressing instances them
  dressTris: [15e3, 60e3, 120e3, 400e3, 700e3],
  contactShadows: [0, 1, 1, 1, 1],
  contactOpacity: 0.45,
  contactSpreadM: 0.12,
  // dressing solver
  cellM: 0.1,
  maxCells: 160,
  wallGapM: 0.03,
  doorClearM: 1.0,
  pathWidthM: 1.0,
  markClearM: 0.7,
  passageM: 0.6,
  eyeHeightM: 1.55,
  clutterGapM: 0.03,
  headroomM: 2.1,
  glassOpacity: 0.16,
  wearOpacity: 0.22,
};
export const tier = (table, q) => table[Math.max(0, Math.min(table.length - 1, q?.level ?? 3))];
