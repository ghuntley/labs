// Every rule and feel number for Atomic Bomberman. Shared by the browser and
// the realtime hub, so keep it pure data. Distances are in cells, times in
// seconds unless the name says otherwise.

export const T = {
  // Arena
  cols: 15,
  rows: 11,
  maxPlayers: 10,
  stepHz: 60,
  maxCatchUpSteps: 8,

  // Movement. The 1997 original ran 923/100 px per 50 ms frame on 40 px
  // cells (about 4.6 cells/s) and added 150 per skate.
  walkCellsPerSec: 4.3,
  skateCellsPerSec: 0.7,
  maxSkates: 5,
  slowDiseaseFactor: 0.4,
  fastDiseaseFactor: 1.55,
  cornerSlideFactor: 1.15, // sideways catch-up speed while cutting a corner
  cornerAssistCells: 1.0, // turn grace: how far from a lane centre a turn still slides in
  bombBufferSec: 0.18, // an early bomb press is honoured when a bomb frees up
  iceSlideSec: 0.22, // glide after releasing a direction on ice
  iceTurnDelaySec: 0.08,

  // Bombs and flames
  startBombs: 1,
  maxBombs: 10,
  startFlame: 2,
  maxFlame: 10,
  goldFlame: 15,
  fuseSec: 2.2,
  shortFuseSec: 0.9,
  flameSec: 0.5,
  burnSec: 0.5,
  chainDelaySec: 0.06,
  lineStaggerSec: 0.05,
  maxLiveBombs: 80,
  triggerTimeoutSec: 20, // safety net so an abandoned remote bomb can't stall
  leakIntervalSec: 0.25,

  // Moving bombs
  kickCellsPerSec: 7.5,
  throwCells: 3,
  throwSec: 0.46,
  hopSec: 0.2,
  maxHops: 40,
  jellyTurnChance: 0.34,
  bonkStunSec: 0.7,
  bonkDropsMin: 1,
  bonkDropsMax: 2,

  // Diseases
  diseaseSec: 12,
  diseaseTouchCells: 0.7,
  diseasePassDelaySec: 0.8,
  diseaseCureChance: 0.2,
  superDiseaseCount: 3,
  lateItemsSec: 12, // punch, glove and super disease wait a little

  // Arena extras
  beltCellsPerSec: 1.7,
  warpSec: 0.7,
  trampolineSec: 1.1,
  trampolineRadiusCells: 3,
  regrowSec: 5,
  regrowClearanceCells: 4,

  // Round flow
  introSec: 1.6,
  roundSec: 120,
  hurrySec: 55, // warning when this much time is left
  hurryLeadSec: 4, // walls start this long after the warning
  wallStepSec: 0.18,
  wallDepth: 3, // 0 none, 1 two rings, 2 four rings, 3 all the way
  drawGraceSec: 0.7,
  deathSec: 1.8,
  outroSec: 2.6,
  scoreSec: 5,
  winsToTake: 3,
  deathStyles: 8,

  // Ghosts
  ghostCellsPerSec: 6,
  ghostCooldownSec: 3.5,
  ghostThrowCells: 3,
  ghostFlame: 2,
  ghostRevive: true,
  reviveShieldSec: 1.5,
  botGhostCooldownSec: 7,

  // Online
  netLagGraceSec: 0.4,
  netSlackCells: 1.6,
  netSpeedFactor: 1.35,
  netInterpMs: 130,
  netSendMs: 100,
};

// Switches for feel patterns, so each can be compared on and off.
export const FEEL = {
  cornerAssist: true,
  bombBuffer: true,
  newestDirectionWins: true,
  diagonalAssist: true,
  shake: true,
  particles: true,
  scorch: true,
  hitStop: true,
  slowMo: true,
  squash: true,
};

// Presentation-only numbers.
export const V = {
  traumaPerBlast: 0.16,
  traumaPerKill: 0.4,
  traumaPerWall: 0.06,
  traumaDecayPerSec: 1.6,
  shakeMaxPx: 9,
  hitStopSec: 0.06,
  slowMoScale: 0.35,
  slowMoSec: 0.7,
  squashAmount: 0.22,
  springStiffness: 260,
  springDamping: 16,
  bombPulseHz: 3,
  maxParticles: 420,
  popupSec: 1.1,
  bannerSec: 1.8,
  announcerGapSec: 2.2,
  duckDb: 6,
  stickDeadZone: 0.22,
  stickHysteresis: 0.18,
  vibrateBombMs: 12,
  vibrateDeathMs: 180,
  hintAfterSec: 6,
  maxPixelRatio: 2,
};

export const BOT_LEVELS = [
  {
    name: 'Rookie', thinkSec: 0.32, reactSec: 0.45, marginSec: 0.25, aggression: 0.25,
    bombChance: 0.45, blunder: 0.06, sight: 6, tricks: 0.1, speedFactor: 0.85, trap: false, chainAware: false,
  },
  {
    name: 'Pro', thinkSec: 0.16, reactSec: 0.22, marginSec: 0.3, aggression: 0.6,
    bombChance: 0.8, blunder: 0.012, sight: 10, tricks: 0.5, speedFactor: 1, trap: false, chainAware: true,
  },
  {
    name: 'Maniac', thinkSec: 0.08, reactSec: 0.08, marginSec: 0.22, aggression: 1,
    bombChance: 1, blunder: 0, sight: 16, tricks: 1, speedFactor: 1, trap: true, chainAware: true,
  },
];
