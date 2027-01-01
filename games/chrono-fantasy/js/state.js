// The chronicle: everything a save file holds, and the rules that change it.
import { HEROES, HERO, ITEMS, ITEM, AEONS, RELICS, SPELLS, SK, MAX_LEVEL, PARTY_SIZE, GEAR_MAX, LEARN_WINS, levelFor, xpFor, heroStats, gearCost } from './data.js';

// Append only: bit positions are saved.
export const FLAGS = ['purse', 'purseKept', 'cat', 'catFound', 'seed', 'clean', 'cacheLeft', 'cacheNow', 'cacheGot', 'spared', 'slew',
  'aria1', 'aria2', 'aria3', 'gotTam', 'gotBram', 'gotHob', 'gotLyra', 'forest', 'tut1', 'tut2', 'tut3', 'tut4', 'odo', 'kidGift',
  'well', 'suplex', 'raidWon', 'lore1', 'lore2', 'lore3', 'met', 'wickGift', 'perfectAria', 'sorry', 'feast'];
export const MAPLIST = ['pass', 'hearth', 'vale', 'ash', 'still', 'opera', 'sky', 'spire', 'ruin'];
export const MAX_STAGE = 40;
export const MAX_XP = xpFor(MAX_LEVEL);

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const arr = (a, len, lo, hi) => Array.isArray(a) && a.length === len && a.every(n => int(n, lo, hi));
const KEYS = ['stage', 'map', 'x', 'y', 'xp', 'gold', 'gear', 'roster', 'party', 'items', 'aeons', 'eq', 'relics', 'rel', 'spells', 'train', 'flags', 'chests', 'won', 'secs', 'ends', 'plus', 'score', 'kos'];

export function newGame() {
  return {
    stage: 0, map: 0, x: 0, y: 0, xp: 0, gold: 120, gear: 0, roster: 1, party: [0],
    items: [4, 1, 1, 0, 0, 0], aeons: 0, eq: [0, 0, 0, 0, 0], relics: 0, rel: [0, 0, 0, 0, 0],
    spells: [0, 0, 0, 0, 0], train: [0, 0, 0, 0, 0], flags: [0, 0], chests: [0, 0], won: [0, 0, 0],
    secs: 0, ends: 0, plus: 0, score: 0, kos: 0,
  };
}
export function validSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const ks = Object.keys(d);
  if (ks.length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return false;
  const B = 0x7fffffff;
  return int(d.stage, 0, MAX_STAGE) && int(d.map, 0, 15) && int(d.x, 0, 4095) && int(d.y, 0, 4095) && int(d.xp, 0, 1e6) && int(d.gold, 0, 999999) &&
    int(d.gear, 0, GEAR_MAX) && int(d.roster, 1, 31) && Array.isArray(d.party) && d.party.length >= 1 && d.party.length <= PARTY_SIZE &&
    d.party.every(h => int(h, 0, 4) && (d.roster >> h) & 1) && new Set(d.party).size === d.party.length &&
    arr(d.items, 6, 0, 99) && int(d.aeons, 0, 63) && arr(d.eq, 5, 0, 6) && int(d.relics, 0, 0xffff) && arr(d.rel, 5, 0, 15) &&
    arr(d.spells, 5, 0, 0xffff) && arr(d.train, 5, 0, 9) && arr(d.flags, 2, 0, B) && arr(d.chests, 2, 0, B) && arr(d.won, 3, 0, B) &&
    int(d.secs, 0, 359999) && int(d.ends, 0, 255) && int(d.plus, 0, 99) && int(d.score, 0, 9999999) && int(d.kos, 0, 99999);
}
export const clone = s => JSON.parse(JSON.stringify(s));

const bit = (a, i) => !!((a[(i / 31) | 0] >>> (i % 31)) & 1);
const setBit = (a, i, on = true) => { const k = (i / 31) | 0, m = 1 << (i % 31); a[k] = on ? a[k] | m : a[k] & ~m; };
const fi = f => { const i = FLAGS.indexOf(f); if (i < 0) throw new Error('flag ' + f); return i; };
export const has = (s, f) => bit(s.flags, fi(f));
export const flag = (s, f, on = true) => setBit(s.flags, fi(f), on);
export const opened = (s, i) => bit(s.chests, i);
export const open = (s, i) => setBit(s.chests, i);
export const won = (s, i) => bit(s.won, i);
export const win = (s, i) => setBit(s.won, i);

export const level = s => levelFor(s.xp);
export const inRoster = (s, h) => !!((s.roster >> (typeof h === 'string' ? HERO[h].i : h)) & 1);
export const rosterOf = s => HEROES.filter(h => inRoster(s, h.i)).map(h => h.i);
export const aeonOf = (s, h) => s.eq[h] - 1;
export const statsOf = (s, h) => heroStats(h, level(s), s.gear, aeonOf(s, h));

export function recruit(s, id, lead = false) {
  const h = HERO[id].i;
  s.roster |= 1 << h;
  if (!s.party.includes(h)) {
    if (s.party.length < PARTY_SIZE) s.party.push(h);
    else if (lead) s.party[PARTY_SIZE - 1] = h;
  }
  autoEquip(s);
}
export function setRoster(s, ids) {
  s.roster = ids.reduce((m, id) => m | (1 << HERO[id].i), 0);
  const keep = s.party.filter(h => inRoster(s, h));
  for (const h of rosterOf(s)) if (keep.length < PARTY_SIZE && !keep.includes(h)) keep.push(h);
  s.party = keep;
  // free the gear of absent heroes
  for (let h = 0; h < 5; h++) if (!inRoster(s, h)) { s.eq[h] = 0; s.rel[h] = 0; s.train[h] = 0; }
  autoEquip(s);
}
export function swapIn(s, slot, h) {
  if (!inRoster(s, h) || slot < 0 || slot >= PARTY_SIZE) return false;
  const at = s.party.indexOf(h);
  if (at >= 0) { if (slot >= s.party.length) return false; [s.party[at], s.party[slot]] = [s.party[slot], s.party[at]]; return true; }
  s.party[Math.min(slot, s.party.length)] = h;
  return true;
}
export function give(s, what, n = 1) {
  if (what === 'gold') { s.gold = Math.min(999999, s.gold + n); return `${n} gold`; }
  if (ITEM[what]) { const i = ITEM[what].i; s.items[i] = Math.min(99, s.items[i] + n); return n > 1 ? `${ITEM[what].name} ×${n}` : ITEM[what].name; }
  const a = AEONS.findIndex(a => a.id === what);
  if (a >= 0) { s.aeons |= 1 << a; autoEquip(s); return `Aeon Shard: ${AEONS[a].name}`; }
  const r = RELICS.findIndex(r => r.id === what);
  if (r > 0 && (s.relics >> r) & 1) { const n = RELICS[r].price || 300; s.gold = Math.min(999999, s.gold + n); return `${n} gold (for a spare ${RELICS[r].name})`; }
  if (r > 0) { s.relics |= 1 << r; autoEquip(s); return RELICS[r].name; }
  throw new Error('unknown reward ' + what);
}
export function equipAeon(s, h, a) {
  if (a >= 0 && !((s.aeons >> a) & 1)) return false;
  for (let i = 0; i < 5; i++) if (a >= 0 && s.eq[i] === a + 1) { s.eq[i] = s.eq[h]; s.train[i] = 0; }
  s.eq[h] = a + 1; s.train[h] = 0; return true;
}
export function equipRelic(s, h, r) {
  if (r > 0 && (!RELICS[r] || !((s.relics >> r) & 1))) return false;
  for (let i = 0; i < 5; i++) if (r > 0 && s.rel[i] === r) s.rel[i] = s.rel[h];
  s.rel[h] = r; return true;
}
function autoEquip(s) {
  for (const h of s.party) {
    if (!s.eq[h]) { const a = AEONS.findIndex((_, i) => (s.aeons >> i) & 1 && !s.eq.includes(i + 1)); if (a >= 0) s.eq[h] = a + 1; }
    if (!s.rel[h]) { const r = RELICS.findIndex((_, i) => i && i !== 9 && (s.relics >> i) & 1 && !s.rel.includes(i)); if (r > 0) s.rel[h] = r; }
  }
}
export function buy(s, what) {
  if (what === 'gear') { const c = gearCost(s.gear + 1); if (s.gear >= GEAR_MAX || s.gold < c) return false; s.gold -= c; s.gear++; return true; }
  const it = ITEM[what];
  if (it) { if (s.gold < it.price || s.items[it.i] >= 99) return false; s.gold -= it.price; s.items[it.i]++; return true; }
  const r = RELICS.findIndex(r => r.id === what);
  if (r > 0 && RELICS[r].price && !((s.relics >> r) & 1) && s.gold >= RELICS[r].price) { s.gold -= RELICS[r].price; give(s, what); return true; }
  return false;
}

// Apply a finished battle. Returns a summary for the victory panel.
export function settle(s, b, rew, fought) {
  const before = level(s), out = { xp: rew.xp, gold: rew.gold, levels: 0, learned: [], loot: [] };
  for (let i = 0; i < ITEMS.length; i++) s.items[i] = Math.max(0, Math.min(99, s.items[i] - b.used[i]));
  for (const i of b.loot) { s.items[i] = Math.min(99, s.items[i] + 1); out.loot.push(ITEMS[i].name); }
  s.kos = Math.min(99999, s.kos + b.stats.kos);
  if (b.over !== 1) return out;
  s.xp = Math.min(MAX_XP, s.xp + rew.xp);
  s.gold = Math.min(999999, s.gold + rew.gold);
  const after = level(s);
  out.levels = after - before; out.level = after;
  s.score = Math.min(9999999, s.score + battleScore(b, rew));
  for (const h of rosterOf(s)) for (const [id, lv] of HEROES[h].techs) if (lv > before && lv <= after) out.learned.push(`${HEROES[h].name} learned ${SK[id].name}!`);
  for (const h of fought) {
    const a = aeonOf(s, h);
    if (a < 0) continue;
    const bits = AEONS[a].teaches.map(id => 1 << SPELLS.indexOf(id)).filter(m => !(s.spells[h] & m));
    if (!bits.length) continue;
    if (++s.train[h] >= LEARN_WINS) {
      s.train[h] = 0;
      for (const m of bits) { s.spells[h] |= m; out.learned.push(`${HEROES[h].name} mastered ${SK[SPELLS[Math.log2(m)]].name}!`); }
    }
  }
  return out;
}
export const battleScore = (b, rew) => Math.round(rew.xp * 2 + b.stats.combos * 50 + b.stats.perfects * 25 + b.stats.breaks * 75 + b.stats.reso * 100 + Math.max(0, 300 - b.t * 3));

export function newGamePlus(s) {
  const n = newGame();
  Object.assign(n, { xp: s.xp, gold: s.gold, gear: s.gear, items: s.items.slice(), aeons: s.aeons, relics: s.relics, spells: s.spells.slice(), ends: s.ends, plus: Math.min(99, s.plus + 1) });
  return n;
}
