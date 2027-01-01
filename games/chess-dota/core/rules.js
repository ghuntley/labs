// Match rules for Gambitfall. Distances are in board squares, times in seconds.
// The hub and offline play share this file. Feel values live in js/tuning.js.
export const R = {
  tickHz: 20,
  teamSize: 3,
  maxLevel: 12,
  ultLevel: 5,
  ultLevel2: 9,
  talentLevels: [4, 8],
  maxRank: 4,

  // Pacing
  openingSec: 4,          // before the first wave marches
  waveEverySec: 22,
  firstWaveLead: 0,
  siegeEvery: 3,          // a siege engine joins every third wave
  maxCreepsPerSide: 42,
  timeTroubleSec: 510,    // sudden death: kings exposed, structures crumble faster
  matchLimitSec: 720,     // the stronger side wins on material

  // Economy
  startGold: 450,
  goldPerSec: 3.4,
  xpPerSec: 2.2,
  xpShareRadius: 8,
  assistGoldShare: 0.5,
  killGold: 160,
  killGoldPerLevel: 18,
  killXp: 120,
  killXpPerLevel: 30,
  towerGold: 140,         // to every hero on the side
  streakGold: 40,
  comebackGold: 60,

  // Respawn
  respawnBaseSec: 5,
  respawnPerLevelSec: 1.5,
  respawnMaxSec: 26,
  fountainRadius: 3.2,
  fountainHealPerSec: 0.14,
  fountainBurnPerSec: 0.18,
  recallChannelSec: 2.5,
  recallCdSec: 40,

  // Gambit (the signature chess move)
  gambitCharges: 2,
  gambitRechargeSec: 6,
  gambitLockSec: 0.25,
  slideSpeed: 16,         // squares per second
  leapSec: 0.36,
  slideRange: 5,
  captureRadius: 1.25,
  captureBonus: 0.5,      // extra damage on the captured target
  gambitSnap: 1.6,        // how far from the aim point a capture is still chosen
  threatBonus: 0.15,      // extra damage to enemies on squares you control
  threatRange: 5,

  // Combat
  bufferSec: 0.3,         // an early ability press waits this long
  armorK: 0.06,
  acquirePad: 2.2,
  leash: 7,
  creepAggro: 4.2,
  heroAggroSec: 2,
  towerAggroMemory: 2.5,
  backdoorGuard: 0.5,     // damage reduction for structures with no enemy creeps near
  structureSpellMult: 0.35,

  // The King
  kingHp: 5200,
  courtHalf: 2,           // 5x5 court
  checkDamageMult: 1.35,
  checkReach: 3.2,        // a hero giving check can strike the King from this far
  pressurePerSquare: 0.06,
  kingStepSec: 1.6,
  kingStepMoveSec: 0.45,
  mateHoldSec: 3.2,
  mateDecayPerSec: 0.25,
  mateMinCheckers: 1,
  netDrainPerSec: 0.04,   // share of max health lost each second inside a net
  kingRegenPerSec: 0.012,
  kingRegenDelaySec: 8,
  kingPulseEverySec: 7,
  kingPulseWarnSec: 1.1,
  kingPulseRadius: 3.2,
  siegeRange: 7,          // attackers this close to the court take part

  // Map objectives
  runeEverySec: 50,
  runeFirstSec: 45,
  runeBuffSec: 20,
  campFirstSec: 30,
  campRespawnSec: 60,
  bossFirstSec: 210,
  bossRespawnSec: 180,
  bossBuffSec: 90,
  aegisSec: 150,

  maxItems: 6,
  sellRefund: 0.6,
  maxProjectiles: 160,
  maxZones: 48,
  maxEvents: 400,
};
export const DT = 1 / R.tickHz;

// Experience needed to go from level i+1 to i+2.
export const XP = [0, 160, 260, 360, 460, 560, 660, 760, 860, 960, 1060, 1160];
export const xpToNext = lvl => (lvl >= R.maxLevel ? 0 : XP[lvl]);
