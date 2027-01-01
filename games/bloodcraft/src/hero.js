// Persistent hero state: stats, loot, infusion, quests and the save codec.
import { T } from './tuning.js';
import { MAX_LEVEL, baseHp, baseDps, scale, clamp } from './realm.js';
import { CLASSES, QUESTS, RARITY, SLOTS, INFUSIONS, heroName } from './data.js';

export const BAG_MAX = 12;
export const ICHOR_MAX = 99999;
export const xpNeed = (lvl) => (lvl >= MAX_LEVEL ? 0 : Math.round(300 + 220 * (lvl - 1) + 22 * (lvl - 1) ** 2));

// ---------------------------------------------------------------- items
// Packed into one safe integer: slot 3 | rarity 3 | ilvl 4 | inf 2 | rank 2 | seed 6 = 20 bits.
export const ITEM_MAX = (1 << 20) - 1;
export const packItem = (it) => (it ? it.slot | (it.rarity << 3) | (it.ilvl << 6) | (it.inf << 10) | (it.rank << 12) | (it.seed << 14) : 0);
export function unpackItem(n) {
  if (!n) return null;
  return { slot: n & 7, rarity: (n >> 3) & 7, ilvl: (n >> 6) & 15, inf: (n >> 10) & 3, rank: (n >> 12) & 3, seed: (n >> 14) & 63 };
}
export function validItem(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n > ITEM_MAX) return false;
  if (!n) return true;
  const it = unpackItem(n);
  return it.slot < 5 && it.rarity < 5 && it.ilvl >= 1 && it.ilvl <= 12 && (it.inf === 0) === (it.rank === 0);
}
export const makeItem = (slot, rarity, ilvl, seed = 0) => ({ slot, rarity, ilvl: clamp(Math.round(ilvl), 1, 12), inf: 0, rank: 0, seed: seed & 63 });

export function itemStats(it) {
  if (!it) return { pow: 0, hp: 0 };
  const s = SLOTS[it.slot], k = RARITY[it.rarity].mult * (1 + it.rank * 0.08) * scale(it.ilvl);
  return { pow: Math.round(s.pow * 2.6 * k), hp: Math.round(s.hp * 20 * k) };
}
export const itemScore = (it) => { const s = itemStats(it); return it ? s.pow * 5 + s.hp + it.rank * 6 : 0; };
export const salvageValue = (it) => Math.round((1 + it.ilvl * 0.6) * (1 + it.rarity) + it.rank * 8);
export const infuseCost = (it) => 15 + it.rank * 25 + it.ilvl * 3;

export function infuse(hero, it, kind) {
  if (!it || !INFUSIONS[kind]) return 'invalid';
  if (it.rank >= 3 && it.inf === kind) return 'maxed';
  const cost = infuseCost(it);
  if (hero.ichor < cost) return 'poor';
  hero.ichor -= cost;
  it.rank = Math.min(3, it.rank + 1);
  it.inf = kind;
  return 'ok';
}

export function rollItem(rand, lvl, minR = 0, boost = 0, slot = -1) {
  const x = rand() + boost;
  let r = x > 0.985 ? 3 : x > 0.86 ? 2 : x > 0.5 ? 1 : 0;
  r = clamp(Math.max(r, minR), 0, 4);
  return makeItem(slot >= 0 ? slot : Math.floor(rand() * 5), r, lvl, Math.floor(rand() * 64));
}

// ---------------------------------------------------------------- hero
export function newHero(cls, name = 0) {
  return {
    cls, name: name & 63, lvl: 1, xp: 0, ichor: 0, kills: 0, bosses: 0, best: 0, camp: 0, seen: 1,
    gear: [makeItem(0, 0, 1, cls), null, makeItem(2, 0, 1, cls + 4), null, null], bag: [],
    quests: QUESTS.map(() => 0), // 0 none, 1..n+1 active (progress+1), 99 done
  };
}
export const DONE = 99;
export const qState = (h, i) => {
  const v = h.quests[i], q = QUESTS[i];
  if (v === DONE) return 'done';
  if (v > 0) return v - 1 >= q.goal.n ? 'ready' : 'active';
  return (q.req || []).every((id) => h.quests[QUESTS.findIndex((o) => o.id === id)] === DONE) ? 'open' : 'locked';
};
export const qCount = (h, i) => (h.quests[i] === DONE ? QUESTS[i].goal.n : Math.max(0, h.quests[i] - 1));

export function stats(h) {
  const c = CLASSES[h.cls];
  let pow = 0, hp = 0, leech = 0, crit = T.critChance, vigor = 0;
  for (const it of h.gear) {
    if (!it) continue;
    const s = itemStats(it);
    pow += s.pow; hp += s.hp;
    const inf = INFUSIONS[it.inf];
    if (inf) { leech += (inf.leech || 0) * it.rank; crit += (inf.crit || 0) * it.rank; vigor += (inf.vigor || 0) * it.rank; }
  }
  return {
    maxHp: Math.round((baseHp(h.lvl) * c.hp + hp) * (1 + vigor)),
    power: baseDps(h.lvl) * 0.72 + pow,
    armor: c.armor, leech, crit: Math.min(0.6, crit),
  };
}
// Visible growth, shared with other players in 6 bits.
export function lookBits(h) {
  const top = Math.max(0, ...h.gear.map((g) => (g ? g.rarity : 0)));
  return Math.min(3, top) | ((h.gear[1] ? 1 : 0) << 2) | ((h.gear.some((g) => g?.inf) ? 1 : 0) << 3) | ((h.bosses > 0 ? 1 : 0) << 4);
}

export function addXp(h, n) {
  if (h.lvl >= MAX_LEVEL) return 0;
  h.xp += Math.round(n);
  let ups = 0;
  while (h.lvl < MAX_LEVEL && h.xp >= xpNeed(h.lvl)) { h.xp -= xpNeed(h.lvl); h.lvl++; ups++; }
  if (h.lvl >= MAX_LEVEL) h.xp = 0;
  return ups;
}

// Returns 'equip' | 'bag' | 'salvage'. Upgrades into empty slots equip at once.
export function giveItem(h, it) {
  if (!h.gear[it.slot]) { h.gear[it.slot] = it; return 'equip'; }
  if (h.bag.length >= BAG_MAX) {
    let worst = 0;
    h.bag.forEach((b, i) => { if (itemScore(b) < itemScore(h.bag[worst])) worst = i; });
    if (itemScore(h.bag[worst]) >= itemScore(it)) { h.ichor = Math.min(ICHOR_MAX, h.ichor + salvageValue(it)); return 'salvage'; }
    h.ichor = Math.min(ICHOR_MAX, h.ichor + salvageValue(h.bag[worst]));
    h.bag.splice(worst, 1);
  }
  h.bag.push(it);
  return 'bag';
}
export function equip(h, i) {
  const it = h.bag[i];
  if (!it) return false;
  const old = h.gear[it.slot];
  h.gear[it.slot] = it;
  if (old) h.bag[i] = old; else h.bag.splice(i, 1);
  return true;
}
export function salvage(h, i) {
  const it = h.bag[i];
  if (!it) return 0;
  const v = salvageValue(it);
  h.bag.splice(i, 1);
  h.ichor = Math.min(ICHOR_MAX, h.ichor + v);
  return v;
}

// ---------------------------------------------------------------- save codec
// One roster, at most one hero per class. Mirrored in services/realtime/bloodcraft.mjs.
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
const HERO_KEYS = ['c', 'n', 'l', 'x', 'i', 'k', 'b', 't', 'w', 's', 'g', 'p', 'q'];

export function validHero(d) {
  return exact(d, HERO_KEYS) && int(d.c, 0, 3) && int(d.n, 0, 63) && int(d.l, 1, 10) && int(d.x, 0, 9999) &&
    int(d.i, 0, ICHOR_MAX) && int(d.k, 0, 999999) && int(d.b, 0, 99999) && int(d.t, 0, 99999) && int(d.w, 0, 7) && int(d.s, 0, 255) &&
    Array.isArray(d.g) && d.g.length === 5 && d.g.every((g, i) => validItem(g) && (!g || (g & 7) === i)) &&
    Array.isArray(d.p) && d.p.length <= BAG_MAX && d.p.every((g) => g !== 0 && validItem(g)) &&
    Array.isArray(d.q) && d.q.length <= 32 && d.q.every((v) => int(v, 0, 99));
}
export const validSave = (d) => exact(d, ['last', 'h']) && int(d.last, 0, 3) && Array.isArray(d.h) && d.h.length <= 4 &&
  d.h.every(validHero) && new Set(d.h.map((h) => h.c)).size === d.h.length;

const OLD_KEYS = ['cls', 'lv', 'xp', 'gold', 'essence', 'hp', 'quest', 'qn', 'kills', 'harvests', 'boss', 'gear', 'infuse', 'x', 'z'];
export const validOld = (d) => exact(d, OLD_KEYS) && int(d.cls, 0, 3) && int(d.lv, 1, 10) &&
  int(d.xp, 0, 20000) && int(d.gold, 0, 50000) && int(d.essence, 0, 12) &&
  int(d.hp, 1, 218) && int(d.quest, 0, 5) && int(d.qn, 0, 12) &&
  int(d.kills, 0, 100000) && int(d.harvests, 0, 100000) && int(d.boss, 0, 999) &&
  int(d.infuse, 0, 1) && int(d.x, -8000, 8000) && int(d.z, -8000, 8000) &&
  Array.isArray(d.gear) && d.gear.length === 2 && d.gear.every((id) => int(id, 0, 7));

export function encodeHero(h) {
  return { c: h.cls, n: h.name, l: h.lvl, x: Math.min(9999, h.xp), i: Math.min(ICHOR_MAX, h.ichor), k: Math.min(999999, h.kills),
    b: Math.min(99999, h.bosses), t: Math.min(99999, h.best), w: h.camp, s: h.seen,
    g: h.gear.map(packItem), p: h.bag.map(packItem), q: h.quests.slice() };
}
export function decodeHero(d) {
  return { cls: d.c, name: d.n, lvl: d.l, xp: Math.min(d.x, Math.max(0, xpNeed(d.l) - 1)), ichor: d.i, kills: d.k, bosses: d.b, best: d.t,
    camp: Math.min(4, d.w), seen: d.s | 1, gear: d.g.map(unpackItem), bag: d.p.map(unpackItem),
    quests: QUESTS.map((q, i) => { const v = d.q[i] || 0; return v === DONE ? DONE : Math.min(v, q.goal.n + 1); }) };
}
// Veterans of the first Vale keep their level, kills and victories.
export function migrate(d) {
  if (!validOld(d)) return d;
  const h = newHero([1, 2, 3, 0][d.cls], 0);
  h.lvl = d.lv; h.kills = d.kills; h.bosses = d.boss; h.ichor = Math.min(500, 20 + d.gold);
  h.gear = [0, 1, 2, 3, 4].map((s) => makeItem(s, d.lv > 6 ? 2 : 1, d.lv, s * 9));
  QUESTS.forEach((q, i) => { if (!q.side && q.lvl < d.lv - 1 && q.id !== 'king') h.quests[i] = DONE; });
  return { last: h.cls, h: [encodeHero(h)] };
}

export const SAVE_FORMAT = {
  initial: { last: 0, h: [] },
  legacy: () => null,
  version: (d) => (validOld(d) ? 1 : 2),
  valid: (d) => validSave(d) || validOld(d),
  describe(d) {
    const r = migrate(d);
    if (!r.h.length) return 'No heroes yet';
    return r.h.map((h) => `${heroName(h.c, h.n)} (${CLASSES[h.c].name} ${h.l})`).join(', ');
  },
};
