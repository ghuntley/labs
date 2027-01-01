// Feel and combat numbers. Units live in the names. Simulation uses seconds.
export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 5,
  walkSpeedMps: 6.4,
  sprintSpeedMps: 8.6,
  accelSec: 0.08,
  stopSec: 0.06,
  turnRate: 14,
  cameraDistM: 8.4,
  cameraHeightM: 2.8,
  cameraLag: 8,
  cameraLookM: 1.6,
  mouseSens: 0.0052,
  stickDead: 0.18,
  stickCurve: 1.55,
  gcdSec: 1.05,
  abilityBufferMs: 220,
  coyoteInteractMs: 140,
  autoAttackSec: 1.55,
  meleeRangeM: 3.4,
  rangedRangeM: 22,
  tabRangeM: 28,
  aggroRangeM: 11,
  leashRangeM: 26,
  npcRangeM: 3.6,
  lootRangeM: 2.8,
  hitStopLightSec: 0.045,
  hitStopHeavySec: 0.09,
  hitFlashSec: 0.08,
  shakeDrain: 1.6,
  shakeMax: 0.55,
  mercyInvulnSec: 0.7,
  deathHoldSec: 3.2,
  respawnHpFrac: 0.55,
  essenceMax: 12,
  harvestEssence: 2,
  bloodPriceHpFrac: 0.12,
  pactShare: 0.25,
  pactDurationSec: 14,
  infuseCost: 3,
  infusePower: 0.12,
  mobRespawnMs: 14000,
  bossRespawnMs: 42000,
  bossSlamWarnMs: 780,
  bossWellWarnMs: 920,
  bossPactWarnMs: 1100,
  levelCap: 10,
  startHp: 92,
  hpPerLevel: 14,
  zoneHalfM: 72,
  peerLagMs: 100,
  sendHz: 10,
  botCount: 4,
};

export const CLASSES = [
  {
    id: 0,
    key: 'hemomancer',
    name: 'Hemomancer',
    role: 'Spends health for crimson nukes',
    color: 0xc41e3a,
    abilities: [
      { id: 0, name: 'Crimson Bolt', key: '1', cd: 0, range: 22, dmg: 16, essence: 0, hp: 0, kind: 'bolt' },
      { id: 1, name: 'Blood Price', key: '2', cd: 6, range: 22, dmg: 34, essence: 0, hp: 1, kind: 'bolt' },
      { id: 2, name: 'Harvest', key: '3', cd: 8, range: 8, dmg: 0, essence: 0, hp: 0, kind: 'harvest' },
      { id: 3, name: 'Vein Nova', key: '4', cd: 12, range: 7, dmg: 22, essence: 1, hp: 0, kind: 'nova' },
    ],
  },
  {
    id: 1,
    key: 'blade',
    name: 'Crimson Blade',
    role: 'Holds threat and drinks from wounds',
    color: 0x8b1e2d,
    abilities: [
      { id: 0, name: 'Strike', key: '1', cd: 0, range: 3.6, dmg: 14, essence: 0, hp: 0, kind: 'melee' },
      { id: 1, name: 'Cleave', key: '2', cd: 5, range: 4.2, dmg: 18, essence: 0, hp: 0, kind: 'cleave' },
      { id: 2, name: 'Blood Guard', key: '3', cd: 10, range: 12, dmg: 6, essence: 0, hp: 0, kind: 'taunt' },
      { id: 3, name: 'Rend', key: '4', cd: 8, range: 3.6, dmg: 26, essence: 1, hp: 0, kind: 'melee' },
    ],
  },
  {
    id: 2,
    key: 'pactweaver',
    name: 'Pactweaver',
    role: 'Binds a party with shared blood',
    color: 0x9b4dca,
    abilities: [
      { id: 0, name: 'Hex Bolt', key: '1', cd: 0, range: 20, dmg: 13, essence: 0, hp: 0, kind: 'bolt' },
      { id: 1, name: 'Mend', key: '2', cd: 6, range: 18, dmg: -28, essence: 0, hp: 0, kind: 'heal' },
      { id: 2, name: 'Blood Pact', key: '3', cd: 16, range: 20, dmg: 0, essence: 1, hp: 0, kind: 'pact' },
      { id: 3, name: 'Well', key: '4', cd: 14, range: 8, dmg: -18, essence: 0, hp: 0, kind: 'well' },
    ],
  },
  {
    id: 3,
    key: 'veinshot',
    name: 'Veinshot',
    role: 'Spends harvested essence at range',
    color: 0xd4a017,
    abilities: [
      { id: 0, name: 'Shot', key: '1', cd: 0, range: 24, dmg: 15, essence: 0, hp: 0, kind: 'bolt' },
      { id: 1, name: 'Essence Arrow', key: '2', cd: 4, range: 24, dmg: 28, essence: 1, hp: 0, kind: 'bolt' },
      { id: 2, name: 'Snare', key: '3', cd: 10, range: 20, dmg: 8, essence: 0, hp: 0, kind: 'snare' },
      { id: 3, name: 'Volley', key: '4', cd: 12, range: 18, dmg: 12, essence: 2, hp: 0, kind: 'nova' },
    ],
  },
];

export const XP_TO_LEVEL = [0, 36, 80, 140, 220, 320, 450, 610, 800, 1030, 1300];

export const RARITY = [
  { id: 0, name: 'Common', color: '#c8c8c8', mark: '·' },
  { id: 1, name: 'Uncommon', color: '#3dcc5a', mark: '+' },
  { id: 2, name: 'Rare', color: '#3d8cff', mark: '◆' },
  { id: 3, name: 'Epic', color: '#c45cff', mark: '★' },
  { id: 4, name: 'Legendary', color: '#ff9a2e', mark: '✦' },
];

export const ITEMS = [
  { id: 0, name: 'Initiate Wrap', slot: 0, rarity: 0, power: 0 },
  { id: 1, name: 'Wolfhide Vest', slot: 0, rarity: 1, power: 2 },
  { id: 2, name: 'Fenwalker Mail', slot: 0, rarity: 2, power: 4 },
  { id: 3, name: 'Ridgeplate', slot: 0, rarity: 3, power: 7 },
  { id: 4, name: 'Derive Cloak', slot: 1, rarity: 3, power: 6 },
  { id: 5, name: 'Needs-Bound Charm', slot: 1, rarity: 2, power: 3 },
  { id: 6, name: 'Ownership Signet', slot: 1, rarity: 4, power: 9 },
  { id: 7, name: 'Typed Failure Band', slot: 1, rarity: 1, power: 2 },
];

export const MOBS = [
  ...Array.from({ length: 6 }, (_, i) => ({
    id: i, kind: 'wolf', name: 'Vein Wolf', area: 'copse', hp: 42, dmg: 8, xp: 12, gold: 3,
    x: -8 + (i % 3) * 7, z: 28 + Math.floor(i / 3) * 8, r: 0.7,
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    id: 6 + i, kind: 'bog', name: 'Failure Wisp', area: 'fen', hp: 54, dmg: 10, xp: 16, gold: 4,
    x: 30 + (i % 2) * 8, z: -6 + Math.floor(i / 2) * 9, r: 0.65,
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    id: 10 + i, kind: 'golem', name: 'Ridge Golem', area: 'ridge', hp: 78, dmg: 13, xp: 22, gold: 6,
    x: -34 - (i % 2) * 7, z: -8 + Math.floor(i / 2) * 10, r: 1.05,
  })),
  ...Array.from({ length: 2 }, (_, i) => ({
    id: 14 + i, kind: 'guard', name: 'Borrow Guard', area: 'crypt', hp: 70, dmg: 12, xp: 20, gold: 5,
    x: -4 + i * 8, z: -36, r: 0.85,
  })),
  {
    id: 16, kind: 'boss', name: 'The Unchecked Borrow', area: 'keep', hp: 460, dmg: 18, xp: 220, gold: 40,
    x: 0, z: -58, r: 2.2,
  },
];

export const NPCS = [
  { id: 0, name: 'Marshal Needs', title: 'Quest', x: 3.2, z: 4.4, kind: 'quest' },
  { id: 1, name: 'Innkeep Derive', title: 'Inn', x: -5.5, z: 2.1, kind: 'inn' },
  { id: 2, name: 'Vendor Ownership', title: 'Vendor', x: 6.8, z: -1.4, kind: 'vendor' },
  { id: 3, name: 'Archivist Effect', title: 'Lore', x: -2.2, z: -5.8, kind: 'lore' },
];

export const BOTS = [
  { id: 0, name: 'Latch', cls: 1, x: 1, z: 8 },
  { id: 1, name: 'Borrow', cls: 0, x: -3, z: 7 },
  { id: 2, name: 'Needs', cls: 2, x: 4, z: 6 },
  { id: 3, name: 'Quine', cls: 3, x: -1, z: 10 },
];

export const QUESTS = [
  { id: 0, name: 'The Ownership Check', text: 'Speak with Marshal Needs in Hearthmere.', need: 1, kind: 'talk' },
  { id: 1, name: 'Cull the Vein Wolves', text: 'Defeat 6 Vein Wolves in the Crimson Copse.', need: 6, kind: 'wolf' },
  { id: 2, name: 'Harvest Essence', text: 'Harvest blood essence from 6 fallen foes.', need: 6, kind: 'harvest' },
  { id: 3, name: 'Ridgebreak', text: 'Shatter 4 Ridge Golems on Veinridge.', need: 4, kind: 'golem' },
  { id: 4, name: 'The Unchecked Borrow', text: 'Defeat the Unchecked Borrow in the southern keep. Group up.', need: 1, kind: 'boss' },
];

export function xpFor(level) {
  return XP_TO_LEVEL[Math.min(level, T.levelCap)] ?? XP_TO_LEVEL[T.levelCap];
}

export function maxHp(level) {
  return T.startHp + (level - 1) * T.hpPerLevel;
}

export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
