// Static rules shared by the browser and the realtime hub.
import { T } from './tuning.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(a, b = 0) {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x7f4a7c15) >>> 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  h ^= h >>> 16;
  return h >>> 0;
}

// Dodge families. The counter with the same index beats it.
export const WAFFLE = 0, TANGENT = 1, DENIAL = 2, REFUSAL = 3;
export const KINDS = ['waffle', 'tangent', 'denial', 'refusal'];

// How many scripted lines exist per family. The hub and the duel only pass
// indices around; the words stay in lines.js.
export const LINE_COUNT = 16;
export const SHORT_COUNT = 8;
export const BAIT_COUNT = 8;

// Five patches of the same evasive chatbot.
// specials: chance that an exchange is that kind once `after` exchanges passed.
export const ROUNDS = [
  { id: 'sunny', hp: 125, air: 75, fuse: 5.2, gold: 1.35, kinds: [0, 1, 2],
    specials: {}, debut: [], slips: 1, popups: 0 },
  { id: 'nuance', hp: 155, air: 80, fuse: 4.8, gold: 1.2, kinds: [0, 1, 2, 3],
    specials: { swerve: 0.26 }, debut: ['swerve'], slips: 1, popups: 0 },
  { id: 'guard', hp: 175, air: 80, fuse: 4.6, gold: 1.1, kinds: [0, 1, 2, 3],
    specials: { bait: 0.17, swerve: 0.14 }, debut: ['bait'], slips: 0.8, popups: 1 },
  { id: 'viral', hp: 225, air: 80, fuse: 4.4, gold: 1.0, kinds: [0, 1, 2, 3],
    specials: { chain: 0.17, decoy: 0.14, swerve: 0.08, poker: 0.16 }, debut: ['chain', 'decoy', 'poker'], slips: 0.8, popups: 0.8 },
  { id: 'ultra', hp: 290, air: 90, fuse: 4.2, gold: 0.95, kinds: [0, 1, 2, 3], finale: true,
    specials: { swerve: 0.13, bait: 0.09, chain: 0.13, decoy: 0.1, poker: 0.13 }, debut: [], slips: 1, popups: 1 },
];

// Live press conferences draw on every trick.
export const LIVE_ROUND = { hp: 100, air: 90, fuse: 4.6, gold: 1.15, kinds: [0, 1, 2, 3],
  specials: { swerve: 0.14, bait: 0.08, chain: 0.1, decoy: 0.08 }, slips: 0.9, popups: 0.6 };

export const DIFFS = {
  chill: { fuse: 1.4, gold: 1.4, cost: 0.5, hp: 0.75 },
  normal: { fuse: 1, gold: 1, cost: 1, hp: 1 },
  hard: { fuse: 0.78, gold: 0.8, cost: 1.25, hp: 1.15 },
};

// Producer perks: pick one of three between interviews.
export const PERKS = [
  { id: 'lens', apply: m => { m.gold *= 1.4; } },
  { id: 'overtime', apply: m => { m.air += 12; } },
  { id: 'cushion', apply: m => { m.shields += 2; } },
  { id: 'scoop', apply: m => { m.scoop += 1; } },
  { id: 'kindling', apply: m => { m.heatMul *= 1.4; m.startHeat += 40; } },
  { id: 'slowburn', apply: m => { m.grill += 4; } },
  { id: 'gossip', apply: m => { m.slipRate *= 1.8; m.slipMul *= 1.75; } },
  { id: 'adblock', apply: m => { m.swatDmg += 5; m.swatAir += 1.5; } },
  { id: 'patience', apply: m => { m.special *= 1.5; } },
  { id: 'comeback', apply: m => { m.comeback += 1; } },
  { id: 'rhythm', apply: m => { m.rhythm = m.rhythm ? Math.max(2, m.rhythm - 1) : 4; } },
  { id: 'deadpan', apply: m => { m.fuse *= 1.2; } },
  { id: 'quick', apply: m => { m.quick += 1; } },
];

export function baseMods(perks = []) {
  const m = { gold: 1, air: 0, shields: 0, scoop: 0, heatMul: 1, startHeat: 0, grill: 0, slipRate: 1, slipMul: 1,
    swatDmg: 0, swatAir: 0, special: 1, comeback: 0, rhythm: 0, fuse: 1, quick: 0 };
  for (const id of perks) PERKS.find(p => p.id === id)?.apply(m);
  return m;
}

export function offerPerks(seed, round, owned) {
  const r = rng(hash(seed, round * 31 + 7));
  const pool = PERKS.map(p => p.id).filter(id => owned.filter(o => o === id).length < (id === 'rhythm' || id === 'quick' ? 1 : 2));
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

export const streakMul = s => 1 + Math.min(s, T.streakMulCap) * T.streakMulStep;
