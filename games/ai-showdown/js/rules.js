// Static rules shared by the browser and the realtime hub: pickups, venues,
// perks and the seeded random source.
import { T } from './tuning.js';

export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return next;
}
export function hash(a, b = 0) {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x7f4a7c15) >>> 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  h ^= h >>> 16;
  return h >>> 0;
}

// Item kinds. Index is the wire id.
export const GPU = 0, TOKEN = 1, GOLD = 2, CELL = 3, RACK = 4;
export const ITEMS = [
  { id: 'gpu', value: 10, load: 1, hype: T.hypePerGpu },
  { id: 'token', value: 2, load: 0, hype: T.hypePerToken },
  { id: 'gold', value: 50, load: 3, hype: T.hypePerGold },
  { id: 'cell', value: 0, load: 0, hype: T.hypePerCell },
  { id: 'rack', value: 30, load: 3, hype: 4 },
];

// Rival moves. Index is the wire id.
export const REVIEW = 0, RAIL = 1, ESSAY = 2, LIMIT = 3, THINK = 4, REFUSE = 5;
export const MOVES = ['review', 'rail', 'essay', 'limit', 'think', 'refuse'];

// Venues. `moves` unlocks rival tricks; `skill` scales Dario.
// Features are in arena units and mirrored so both sides get the same deal.
const W = T.arenaW, H = T.arenaH;
export const VENUES = [
  {
    id: 'keynote', target: 1200, skill: 0.62, edge: 1.05, moves: [REVIEW, RAIL], moveGap: 5.0, maxMoves: 1,
    spawnGap: 0.95, goldGap: 16, firstMove: 7, helpers: 0, features: [],
  },
  {
    id: 'desert', target: 1500, skill: 0.74, edge: 1.0, moves: [REVIEW, RAIL, ESSAY], moveGap: 4.4, maxMoves: 1,
    spawnGap: 0.9, goldGap: 15, firstMove: 5, helpers: 0, racks: 0.1,
    features: [
      { k: 'belt', x: 330, y: 70, w: 540, h: 90, vx: 120, vy: 0, flip: 9 },
      { k: 'belt', x: 330, y: H - 160, w: 540, h: 90, vx: -120, vy: 0, flip: 9 },
    ],
  },
  {
    id: 'fog', target: 1700, skill: 0.84, edge: 1.35, moves: [REVIEW, ESSAY, LIMIT, THINK], moveGap: 4.2, maxMoves: 2,
    spawnGap: 0.88, goldGap: 14, firstMove: 5, helpers: 0, racks: 0.12,
    features: [
      { k: 'pad', x: 300, y: 120, r: 44 }, { k: 'pad', x: W - 300, y: H - 120, r: 44 },
      { k: 'pad', x: 300, y: H - 120, r: 44 }, { k: 'pad', x: W - 300, y: 120, r: 44 },
    ],
  },
  {
    id: 'arctic', target: 1600, skill: 0.92, edge: 1.0, moves: [REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE], moveGap: 4.0, maxMoves: 2,
    spawnGap: 0.85, goldGap: 14, firstMove: 4, helpers: 1, racks: 0.12,
    features: [
      { k: 'ice', x: W / 2, y: H / 2, rx: 230, ry: 250 },
      { k: 'ice', x: 300, y: 130, rx: 110, ry: 80 }, { k: 'ice', x: W - 300, y: H - 130, rx: 110, ry: 80 },
    ],
  },
  {
    id: 'orbit', target: 1800, skill: 1.0, edge: 1.05, moves: [REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE], moveGap: 3.7, maxMoves: 2,
    spawnGap: 0.8, goldGap: 12, firstMove: 4, helpers: 1, racks: 0.14, finale: true,
    features: [
      { k: 'drift', x: W / 2, y: H / 2, r: 170 },
      { k: 'pad', x: 330, y: 110, r: 44 }, { k: 'pad', x: W - 330, y: H - 110, r: 44 },
    ],
  },
];

// Funding perks, chosen one of three between rounds.
export const PERKS = [
  { id: 'tank', apply: m => { m.charges += 1; } },
  { id: 'magnet', apply: m => { m.magnet *= 1.9; } },
  { id: 'thread', apply: m => { m.posts += 2; } },
  { id: 'compound', apply: m => { m.tierShift += 1; } },
  { id: 'courier', apply: m => { m.courier = 1; } },
  { id: 'shield', apply: m => { m.shields += 1; } },
  { id: 'viral', apply: m => { m.viral += 3; m.hypeMul *= 1.2; } },
  { id: 'poach', apply: m => { m.snag += 2; m.snagR *= 1.4; } },
  { id: 'dodge', apply: m => { m.dodgeGift += 1; } },
  { id: 'rapid', apply: m => { m.postCd *= 0.6; } },
  { id: 'hauler', apply: m => { m.slow *= 0.4; m.maxLoad += 4; } },
  { id: 'slipstream', apply: m => { m.reach += 0.45; } },
];

export function baseMods(perks = []) {
  const m = { charges: T.boostCharges, magnet: 1, posts: 1, tierShift: 0, courier: 0, shields: 0, viral: T.viralSec,
    hypeMul: 1, snag: T.snagCount, snagR: 1, dodgeGift: 0, postCd: 1, slow: 1, maxLoad: T.maxLoad, reach: 1 };
  for (const id of perks) PERKS.find(p => p.id === id)?.apply(m);
  return m;
}

export function offerPerks(seed, round, owned) {
  const r = rng(hash(seed, round * 31 + 7));
  const once = ['courier'];
  const pool = PERKS.map(p => p.id).filter(id => !(once.includes(id) && owned.includes(id)) && owned.filter(o => o === id).length < 2);
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

export function tierOf(load, shift = 0) {
  let i = 0;
  for (let j = 1; j < T.tiers.length; j++) if (load >= T.tiers[j][0] - shift) i = j;
  return i;
}
export const mulOf = (load, shift = 0) => T.tiers[tierOf(load, shift)][1];

export const BASES = [{ x: T.baseInset, y: H / 2 }, { x: W - T.baseInset, y: H / 2 }];
