// Persistent crawler state: stats, inventory, boxes, achievements and the save format.
import { ITEMS, TIERS, STATS, FEATS, ABILITIES } from './data.js';
import { CHAPTERS } from '../story/chapters.js';
import { clamp } from './util.js';

export const xpNeed = lvl => 60 + lvl * 45;
export const BASE = { str: 6, int: 3, con: 5, dex: 5, cha: 4 };

export function newState() {
  return {
    ch: 1, lvl: 1, xp: 0, gold: 0, pts: { str: 0, int: 0, con: 0, dex: 0, cha: 0 },
    inv: {}, gear: {}, skills: { unarmed: 3, electric: 6, swim: 4 }, dskills: { missile: 1, claws: 4 },
    learned: [], flags: [], boxes: [], ach: [], codex: [], feats: [], stars: { bronze: 0, silver: 0 },
    views: [0, 0, 0], hype: 0, kills: 0, deaths: 0, opened: 0, score: 0, tally: {}, owned: [],
  };
}
export const clone = s => JSON.parse(JSON.stringify(s));
export const has = (s, f) => s.flags.includes(f);
export const knows = (s, a) => s.learned.includes(a);
export const count = (s, id) => s.inv[id] || 0;
export const flag = (s, f) => { if (!has(s, f)) s.flags.push(f); };
export const learn = (s, a) => { if (!knows(s, a)) s.learned.push(a); };

export function give(s, id, n = 1) {
  if (id === 'gold') { s.gold += n; return; }
  const it = ITEMS[id]; if (!it) return;
  if (it.kind === 'gear' || it.kind === 'pass' || it.kind === 'tome') n = count(s, id) ? 0 : 1;
  s.inv[id] = Math.min(9999, count(s, id) + n * (it.charges || 1));
  if (it.auto) equip(s, id);
}
export function take(s, id, n = 1) {
  if (!s.inv[id]) return;
  s.inv[id] -= n;
  if (s.inv[id] <= 0) { delete s.inv[id]; const it = ITEMS[id]; if (it?.slot && s.gear[it.slot] === id) delete s.gear[it.slot]; }
}
export function equip(s, id) {
  const it = ITEMS[id]; if (!it?.slot) return false;
  if (!count(s, id)) s.inv[id] = 1;
  s.gear[it.slot] = id; return true;
}
export function unequip(s, id) { const it = ITEMS[id]; if (it?.slot && s.gear[it.slot] === id && it.who !== 'donut') { delete s.gear[it.slot]; return true; } return false; }
export const worn = (s, id) => Object.values(s.gear).includes(id);

export function gearFx(s, who = 'carl') {
  const fx = {};
  for (const id of Object.values(s.gear)) { const it = ITEMS[id]; if ((it.who || 'carl') === who && it.fx) for (const k in it.fx) fx[k] = (fx[k] || 0) + it.fx[k]; }
  return fx;
}
export function stats(s, who = 'carl') {
  const o = who === 'donut' ? donutBase(s.lvl) : { ...BASE };
  if (who === 'carl') for (const k of STATS) o[k] += s.pts[k];
  for (const id of Object.values(s.gear)) { const it = ITEMS[id]; if ((it.who || 'carl') === who && it.st) for (const k in it.st) o[k] += it.st[k]; }
  return o;
}
export const donutBase = lvl => { const g = Math.max(0, lvl - 2); return { str: 11 + g, int: 11 + g, con: 2, dex: 8, cha: 25 + g * 2 }; };
export const spent = s => STATS.reduce((a, k) => a + s.pts[k], 0);
export const freePts = s => Math.max(0, s.lvl - 1 - spent(s));
export const banked = s => (s.lvl - 1) * 3;
export function assign(s, k) { if (!STATS.includes(k) || freePts(s) <= 0) return false; s.pts[k]++; return true; }

/** Derived combat numbers. */
export function derive(s) {
  const st = stats(s), fx = gearFx(s), sk = k => s.skills[k] || 0, L = s.lvl;
  const bare = !fx.shod, pedi = bare && has(s, 'pedicure');
  const base = 8 + st.str * 1.6 + L * 2.2;
  return {
    st, fx,
    hp: Math.round(60 + st.con * 12 + L * 14),
    mana: Math.max(3, st.int + 2 + Math.floor(L / 2)),
    regen: 0.004 + (fx.regen || 0) * 0.0016 + st.con * 0.0003,
    punch: base * (1 + sk('pugilism') * 0.04 + sk('ironpunch') * 0.03 + (fx.punch || 0)),
    heavy: base * 2.1 * (1 + sk('pugilism') * 0.04 + (fx.heavy || 0)),
    kick: base * 1.7 * (1 + sk('foot') * 0.04 + (fx.kick || 0) + (pedi ? 0.15 : 0)),
    smush: bare ? 1 + (sk('smush') + (pedi ? 3 : 0)) * 0.06 : 1,
    bomb: (base * 2.8 + st.int * 2) * (1 + sk('explosives') * 0.05),
    bombR: 4.2 * (1 + sk('ied') * 0.03),
    fire: base * 0.8 * (1 + sk('incendiary') * 0.06),
    crit: Math.min(0.5, 0.05 + st.dex * 0.015),
    armor: Math.min(0.4, sk('ironpunch') * 0.015 + (fx.armor || 0)),
    hypeK: 1 + st.cha * 0.04,
    dodgeK: 1 - Math.min(0.5, (fx.dodge || 0) + st.dex * 0.01),
  };
}
export function deriveDonut(s) {
  const st = stats(s, 'donut'), fx = gearFx(s, 'donut'), L = s.lvl;
  return { st, fx, hp: Math.round(50 + st.con * 14 + L * 10), mana: st.int + 6, bolt: (6 + st.int * 0.9 + L * 1.6) * (1 + (s.dskills.missile || 1) * 0.06), claw: (6 + st.str * 0.8 + L * 1.5) * (1 + (s.dskills.claws || 1) * 0.05) };
}
/** Reference power of a typical crawler at this level; mobs scale against it. */
export const curve = L => ({ hit: (8 + (6 + L * 0.9) * 1.6 + L * 2.2) * (1 + L * 0.035), hp: 60 + (5 + L * 0.7) * 12 + L * 14 });

export function addXp(s, n, cap = 99) {
  s.xp += n; let up = 0;
  while (s.xp >= xpNeed(s.lvl)) { if (s.lvl >= cap) { s.xp = xpNeed(s.lvl) - 1; break; } s.xp -= xpNeed(s.lvl); s.lvl++; up++; }
  return up;
}
export function setLevel(s, n) { if (n > s.lvl) { s.lvl = n; s.xp = 0; return true; } return false; }

// ---- loot
const POOL = [
  [['potion', 2], ['bandage', 2], ['biscuit', 10], ['gold', 10], ['mana', 1], ['dynamite', 2]],
  [['potion', 3], ['ironskin', 1], ['healscroll', 2], ['gold', 40], ['dynamite', 4], ['smoke', 2]],
  [['potion', 4], ['ironskin', 2], ['fogscroll', 2], ['gold', 120], ['healscroll', 4]],
];
const TRINKETS = ['amulet', 'anklet', 'belt', 'charmstone'];
export function rollLoot(s, tier, r) {
  const rank = TIERS[tier]?.rank ?? 0, pool = POOL[Math.min(2, rank)], out = [];
  const a = r.int(pool.length), b = (a + 1 + r.int(pool.length - 1)) % pool.length;
  out.push([...pool[a]]); if (rank > 0 || r() < 0.5) out.push([...pool[b]]);
  if (rank >= 1) { const t = TRINKETS.find(id => !count(s, id)); if (t && (rank >= 2 || r() < 0.5)) out.push([t, 1]); }
  return out;
}
export function addBox(s, b, who = 'carl', x = false) { if (s.boxes.length < 40 || !x) s.boxes.push(x ? { tier: b.tier, kind: b.kind, items: [], who, x: 1 } : { tier: b.tier, kind: b.kind, items: b.items || [], who }); }
export function fillBox(s, b) {
  const x = s.boxes.find(x => x.tier === b.tier && x.kind === b.kind && !x.items.length && !x.x && x.who === 'carl');
  if (x) x.items = b.items; else addBox(s, b);
}
export function openBox(s, b, r) {
  const i = s.boxes.indexOf(b); if (i >= 0) s.boxes.splice(i, 1);
  const items = b.items.length ? b.items : rollLoot(s, b.tier, r);
  for (const [id, n] of items) give(s, id, n);
  s.opened++;
  return items;
}
export function ammo(s, a) { const A = ABILITIES[a]; if (!A?.item) return Infinity; return count(s, A.item) + (A.alt ? count(s, A.alt) : 0); }
export function spend(s, a) { const A = ABILITIES[a]; if (!A?.item) return true; const id = count(s, A.item) ? A.item : A.alt; if (!id || !count(s, id)) return false; take(s, id, 1); return id; }
export function available(s, a) {
  if (a === 'taunt') return has(s, 'style');
  if (a === 'potion' || a === 'fog' || a === 'scratch') return has(s, 'inventory') && ammo(s, a) > 0;
  if (a === 'shell') return knows(s, a) && worn(s, 'bigboi');
  return knows(s, a);
}

// ---- story index: every achievement and codex entry in order, so saves store indices
export const ACH = [], CODEX = [];
const achIx = new Map(), codexIx = new Map();
export function* allCmds(b) {
  for (const k of ['start', 'pre']) yield* b[k] || [];
  for (const t of b.tg || []) yield t[1];
  if (b.ch) yield b.ch[0][2];
  for (const k of ['mid', 'post']) yield* b[k] || [];
}
for (const c of CHAPTERS) for (const b of c.beats) for (const x of allCmds(b)) {
  if (x[0] === 'ach' && !achIx.has(x[1])) { achIx.set(x[1], ACH.length); ACH.push({ title: x[1], text: x[2], box: x[3], ch: c.n }); }
  if (x[0] === 'codex' && !codexIx.has(x[1])) { codexIx.set(x[1], CODEX.length); CODEX.push({ title: x[1], text: x[2], ch: c.n }); }
}

/** Apply a persistent story command. Returns true when it was one. */
export function apply(s, x, r) {
  const [c, a, b, d] = x;
  switch (c) {
    case 'codex': { const i = codexIx.get(a); if (i !== undefined && !s.codex.includes(i)) s.codex.push(i); return true; }
    case 'ach': { const i = achIx.get(a); if (s.ach.includes(i)) return true; s.ach.push(i); if (d) addBox(s, d); return true; }
    case 'box': addBox(s, a); return true;
    case 'dbox': addBox(s, a, 'donut'); return true;
    case 'fill': fillBox(s, a); return true;
    case 'give': give(s, a, b ?? 1); return true;
    case 'take': take(s, a, b ?? 1); return true;
    case 'equip': equip(s, a); return true;
    case 'xp': addXp(s, a, s.lvl + 1); return true;
    case 'lvl': setLevel(s, a); return true;
    case 'gold': s.gold += a; return true;
    case 'views': s.views = [a, b, d]; return true;
    case 'skill': s.skills[a] = Math.max(s.skills[a] || 0, b); return true;
    case 'dskill': s.dskills[a] = Math.max(s.dskills[a] || 0, b); return true;
    case 'learn': learn(s, a); if (a === 'raise') s.dskills.raise ||= 1; return true;
    case 'star': s.stars[a] = (s.stars[a] || 0) + 1; return true;
    case 'flag': flag(s, a); return true;
    case 'hud': if (a === 'on') flag(s, 'hud'); return false;
  }
  return false;
}
/** Resolve a beat's lasting effects without playing it. */
export function skipBeat(s, b, r) {
  for (const x of allCmds(b)) apply(s, x, r);
  if (b.t === 'boxes') for (const bx of [...s.boxes]) openBox(s, bx, r);
  if (b.t === 'menu' && b.o?.need) for (const id of b.o.need.split(',')) equip(s, id);
}
/** Resolve a beat's lasting effects up to the moment its objective is done. */
export function skipToEnd(s, b, r) {
  for (const k of ['start', 'pre']) for (const x of b[k] || []) apply(s, x, r);
  for (const t of b.tg || []) apply(s, t[1], r);
  for (const x of b.mid || []) apply(s, x, r);
  if (b.t === 'boxes') for (const bx of [...s.boxes]) openBox(s, bx, r);
  if (b.t === 'menu' && b.o?.need) for (const id of b.o.need.split(',')) equip(s, id);
}
/** The state a crawler would have on reaching chapter n. */
export function stateAt(n, r, keep) {
  const s = newState();
  for (const c of CHAPTERS) { if (c.n >= n) break; setLevel(s, c.lvl); for (const b of c.beats) skipBeat(s, b, r); }
  const c = CHAPTERS[n - 1]; if (c) setLevel(s, c.lvl);
  s.ch = n;
  if (keep) {
    for (const k of ['kills', 'deaths', 'score', 'opened']) s[k] = keep[k] || 0;
    s.feats = [...(keep.feats || [])]; s.tally = { ...(keep.tally || {}) };
    for (const k of STATS) for (let i = 0; i < (keep.pts?.[k] || 0); i++) assign(s, k);
    for (const id of keep.owned || []) if (TRINKETS.includes(id)) { give(s, id); if (!s.gear[ITEMS[id].slot]) equip(s, id); }
  }
  return s;
}

// ---- save format. What the story grants is rebuilt from the chapter and beat;
// what the player earned, spent and chose is stored alongside as small integers.
// Append to these lists, never reorder them: saved positions refer to them.
const FEAT_IDS = Object.keys(FEATS);
const BAG = Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'use' || ITEMS[id].kind === 'ammo');
const WEAR = Object.keys(ITEMS).filter(id => ITEMS[id].slot && ITEMS[id].who !== 'donut');
const TIER_IDS = Object.keys(TIERS);
const KINDS = [...new Set(['Benefactor', 'Looter', 'World Event', ...Object.values(FEATS).map(f => f[3]).filter(Boolean)])];
const DRILLS = ['pugilism', 'foot', 'explosives'];
const TALLIES = ['dodge', 'stomp', 'taunt', ...DRILLS.map(k => 'p_' + k)];
// run: lvl, xp, opened, then each drill, then each tally
// at: phase, x, z, yaw, pathI, chapter score, deaths, kills, seconds, flags, hype, health %, choices, lines left over
export const AT = ['phase', 'x', 'z', 'yaw', 'path', 'score', 'deaths', 'kills', 'time', 'flags', 'hype', 'hp', 'chose', 'left'];
export const SAVE0 = { ch: 0, top: 0, beat: 0, pts: [0, 0, 0, 0, 0], gold: 0, kills: 0, deaths: 0, score: 0, feats: 0, gear: 0, done: 0, run: [], bag: [], worn: 0, loot: [], views: [], at: [] };
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const ints = (v, len, a, b) => Array.isArray(v) && v.length <= len && v.every(x => int(x, a, b));
export function validSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = Object.keys(SAVE0);
  return Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k)) &&
    int(d.ch, 0, 48) && int(d.top, 0, 48) && int(d.beat, 0, 63) && Array.isArray(d.pts) && d.pts.length === 5 && d.pts.every(p => int(p, 0, 20)) &&
    int(d.gold, 0, 1e7) && int(d.kills, 0, 1e7) && int(d.deaths, 0, 1e6) && int(d.score, 0, 9999999) && int(d.feats, 0, 2 ** 30) && int(d.gear, 0, 15) && int(d.done, 0, 1) &&
    ints(d.run, 16, 0, 1e6) && ints(d.bag, 48, 0, 9999) && int(d.worn, 0, 2 ** 30) && ints(d.loot, 40, 0, 255) && ints(d.views, 3, 0, 9e15) && ints(d.at, 16, -1e4, 1e7);
}
const ci = (v, m, lo = 0) => clamp(Math.floor(v) || 0, lo, m);
const bits = (list, on) => list.reduce((m, k, i) => on(k) ? m | (1 << i) : m, 0);

/** `where` is a Game.mark(): the beat inside the chapter and how the run there stands. */
export function toSave(s, prev = SAVE0, where = null) {
  return {
    ch: ci(s.ch, 48), top: Math.max(prev.top || 0, ci(s.ch, 48)), beat: ci(where?.beat, 63), pts: STATS.map(k => ci(s.pts[k], 20)), gold: ci(s.gold, 1e7), kills: ci(s.kills, 1e7), deaths: ci(s.deaths, 1e6),
    score: ci(Math.max(s.score, prev.score || 0), 9999999), feats: bits(FEAT_IDS, f => s.feats.includes(f)) | (prev.feats || 0),
    gear: bits(TRINKETS, t => count(s, t)), done: prev.done || (s.done ? 1 : 0),
    run: [s.lvl, s.xp, s.opened, ...DRILLS.map(k => s.skills[k] || 0), ...TALLIES.map(k => s.tally[k] || 0)].map(v => ci(v, 1e6)),
    bag: BAG.map(id => ci(count(s, id), 9999)), worn: bits(WEAR, id => worn(s, id)),
    loot: s.boxes.filter(b => b.x).slice(0, 40).map(b => Math.max(0, TIER_IDS.indexOf(b.tier)) + 8 * Math.max(0, KINDS.indexOf(b.kind))),
    views: s.views.map(v => ci(v, 9e15)), at: where ? AT.map(k => ci(Math.round(where[k] || 0), 1e7, -1e4)) : [],
  };
}
/** The saved place inside the current chapter, or null when it starts fresh. */
export function placeOf(d) {
  const c = CHAPTERS[d.ch - 1];
  if (!c || !d.at?.length || d.beat >= c.beats.length) return null;
  return { beat: d.beat, ...Object.fromEntries(AT.map((k, i) => [k, d.at[i] || 0])) };
}
/** Rebuilds a crawler from a save. With `resume`, it stands where the player left off. */
export function fromSave(d, r, ch = d.ch || 1, resume = false) {
  const run = d.run || [];
  const keep = { kills: d.kills, deaths: d.deaths, score: d.score, opened: run[2] || 0, pts: Object.fromEntries(STATS.map((k, i) => [k, d.pts[i]])), feats: FEAT_IDS.filter((f, i) => d.feats & (1 << i)), owned: TRINKETS.filter((t, i) => d.gear & (1 << i)),
    tally: Object.fromEntries(TALLIES.map((k, i) => [k, run[3 + DRILLS.length + i] || 0]).filter(e => e[1])) };
  const s = stateAt(clamp(ch, 1, 48), r, keep);
  const m = resume && ch === d.ch ? placeOf(d) : null;
  if (m) {
    const B = CHAPTERS[ch - 1].beats;
    for (let i = 0; i < m.beat; i++) skipBeat(s, B[i], r);
    if (m.phase === 2) skipToEnd(s, B[m.beat], r);
  }
  if (ch !== d.ch) return s;
  if (!run.length) { s.gold = Math.max(s.gold, d.gold); return s; }
  s.gold = d.gold;
  const cap = (CHAPTERS[ch] || { lvl: CHAPTERS[ch - 1].lvl + 1 }).lvl;
  if (run[0] >= s.lvl) { s.lvl = Math.max(s.lvl, Math.min(run[0], Math.max(cap, s.lvl))); s.xp = Math.min(run[1] || 0, xpNeed(s.lvl) - 1); }
  for (const k of STATS) s.pts[k] = 0;
  for (const k of STATS) for (let i = 0; i < keep.pts[k]; i++) assign(s, k);
  DRILLS.forEach((k, i) => { if (s.skills[k] && run[3 + i] > s.skills[k]) s.skills[k] = Math.min(12, run[3 + i]); });
  BAG.forEach((id, i) => { const n = d.bag[i]; if (n === undefined) return; if (n) s.inv[id] = n; else delete s.inv[id]; });
  for (const id of WEAR) if (worn(s, id)) delete s.gear[ITEMS[id].slot];
  WEAR.forEach((id, i) => { if (d.worn & (1 << i) && count(s, id)) equip(s, id); });
  s.boxes = s.boxes.filter(b => !b.x);
  for (const v of d.loot) if (TIER_IDS[v & 7] && KINDS[v >> 3]) addBox(s, { tier: TIER_IDS[v & 7], kind: KINDS[v >> 3], items: [] }, 'carl', true);
  if (d.views.length === 3 && d.views[0] >= s.views[0]) s.views = d.views.map((v, i) => Math.max(v, s.views[i]));
  return s;
}

export function fmt(n) {
  if (n < 1e4) return String(Math.floor(n));
  const u = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [v, s] of u) if (n >= v) { const x = n / v; return (x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : Math.floor(x)) + s; }
  return String(n);
}
