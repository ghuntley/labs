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

  // Blitz clocks. Each side has its own clock; the first to reach zero flags and loses.
  clockSec: 180,          // standard control: 3+2
  incSec: 2,
  clockStartSec: 1.5,     // a breath before the clocks are pressed
  // Increment earned, in multiples of the control's increment.
  inc: { move: 1, pawns: 1, check: 1, rune: 1, kill: 1, tower: 3, boss: 5 },
  pawnsPerInc: 10,        // last hits by one champion that earn an increment
  moveIncGapSec: 15,      // one champion earns move increment at most this often
  // Tempo: a decisive blow presses your clock and stops it for a while.
  // Only one side holds tempo; holding the enemy King in check keeps it.
  tempo: { kill: 3, tower: 5, boss: 8 },
  tempoMaxSec: 8,
  pressDrain: 2,        // the side under pressure loses time faster
  troubleSec: 40,         // time trouble: both Kings exposed, structures crumble faster
  troubleFrac: 0.25,      // ...or this share of a short clock
  suddenAfterSec: 60,     // this long past the base control, increment stops (sudden death)
  crumbleFrom: 0.6,       // structures weaken once a clock falls below this share
  crumbleMax: 1.0,        // extra structure damage when that clock is empty
  maxClockSec: 300,

  // Pacing
  openingSec: 0.5,        // before the first wave marches
  waveEverySec: 14,
  firstWaveLead: 7,       // the first wave starts this far up the lane
  siegeEvery: 2,          // a siege engine joins every second wave
  maxCreepsPerSide: 40,
  pace: 1.5,              // gold and experience compared with a long match
  moveMult: 1.2,
  creepMoveMult: 1.3,
  cdMult: 0.8, ultCdMult: 0.6,
  regenMult: 1.6,
  marchHaste: 0.25,       // extra speed out of combat
  marchDelaySec: 4,
  restRegen: 0.03,        // share of health regained each second out of combat

  // Economy
  startGold: 600,
  goldPerSec: 3.4,
  xpPerSec: 2.0,
  xpShareRadius: 9,
  assistGoldShare: 0.5,
  killGold: 160,
  killGoldPerLevel: 18,
  killXp: 120,
  killXpPerLevel: 30,
  towerGold: 140,         // to every hero on the side
  streakGold: 40,
  comebackGold: 60,

  // Respawn
  respawnBaseSec: 3,
  respawnPerLevelSec: 0.7,
  respawnMaxSec: 11,
  fountainRadius: 3.2,
  fountainHealPerSec: 0.25,
  fountainBurnPerSec: 0.18,
  recallChannelSec: 1.6,
  recallCdSec: 20,

  // Gambit (the signature chess move)
  gambitCharges: 2,
  gambitRechargeSec: 5,
  gambitLockSec: 0.25,
  slideSpeed: 18,         // squares per second
  leapSec: 0.34,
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
  backdoorGuard: 0.35,    // damage reduction for structures with no enemy creeps near
  structureSpellMult: 0.5,
  siegeMult: 1.3,         // champions hit structures harder in blitz

  // The King
  kingHp: 3600,
  courtHalf: 2,           // 5x5 court
  checkDamageMult: 1.35,
  checkReach: 3.2,        // a hero giving check can strike the King from this far
  pressurePerSquare: 0.06,
  kingStepSec: 1.4,
  kingStepMoveSec: 0.45,
  mateHoldSec: 2.6,
  mateDecayPerSec: 0.25,
  mateMinCheckers: 1,
  netDrainPerSec: 0.06,   // share of max health lost each second inside a net
  kingRegenPerSec: 0.006,
  kingRegenDelaySec: 10,
  kingPulseEverySec: 7,
  kingPulseWarnSec: 1.1,
  kingPulseRadius: 3.2,
  siegeRange: 7,          // attackers this close to the court take part

  // Map objectives
  runeEverySec: 30,
  runeFirstSec: 20,
  runeBuffSec: 15,
  campFirstSec: 8,
  campRespawnSec: 35,
  bossFirstSec: 75,
  bossRespawnSec: 90,
  bossBuffSec: 45,
  aegisSec: 90,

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
// Longest any match can run: increment stops, then a full clock drains.
export const MAX_MATCH_SEC = R.clockStartSec + R.maxClockSec * 2 + R.suddenAfterSec + 5;
// "3+2" for 180 seconds and a 2 second increment.
export const control = (sec, inc) => `${+(sec / 60).toFixed(1)}+${inc}`;
