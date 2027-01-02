// Progression, gear and the compact save format shared with the server validator.
import { HEROES, HERO, TALENTS, VIRTUES, GEAR, ABILITIES, arcOf } from './data.js';
import { T } from './tuning.js';
import { clamp } from './util.js';

export const MAX_CH = 640, MAX_LEVEL = 40;
const BITS = Math.ceil(MAX_CH / 6);
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// hero row: [xp, might, grace, insight, resolve, talents, weapon, armor, charm, temper]
const ROW = [9e6, 99, 99, 99, 99, 511, MAX_CH, MAX_CH, MAX_CH, 20];
const TOP = { arc: 15, ch: MAX_CH, spheres: 9e6, tonics: 9, kills: 9e7, lore: 9e5, best: 9e6, waves: 9999, perfects: 9e6 };

export const newSave = () => ({ arc: 0, ch: 0, spheres: 50, tonics: 3, kills: 0, lore: 0, best: 0, waves: 0, perfects: 0, done: '', v: [0, 0, 0, 0, 0], h: HEROES.map(() => ROW.map(() => 0)) });
const int = (n, hi) => Number.isSafeInteger(n) && n >= 0 && n <= hi;
const arr = (a, n, f) => Array.isArray(a) && a.length === n && a.every(f);
export function validSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = [...Object.keys(TOP), 'done', 'v', 'h'];
  return Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k)) && Object.entries(TOP).every(([k, hi]) => int(d[k], hi)) &&
    typeof d.done === 'string' && d.done.length <= BITS && /^[A-Za-z0-9_-]*$/.test(d.done) && arr(d.v, 5, n => int(n, 99999)) && arr(d.h, HEROES.length, r => arr(r, ROW.length, (n, i) => int(n, ROW[i])));
}
export const clone = d => JSON.parse(JSON.stringify(d));
export const add = (d, k, n) => { d[k] = clamp(Math.floor(d[k] + n), 0, TOP[k]); };

export const isDone = (d, i) => { const c = d.done[Math.floor(i / 6)]; return !!c && !!(B64.indexOf(c) & (1 << (i % 6))); };
export function setDone(d, i) {
  const k = Math.floor(i / 6), s = d.done.padEnd(k + 1, 'A').split('');
  s[k] = B64[B64.indexOf(s[k]) | (1 << (i % 6))]; d.done = s.join('');
}
export const countDone = d => { let n = 0; for (const c of d.done) for (let b = B64.indexOf(c); b; b &= b - 1) n++; return n; };

export const xpFor = lvl => Math.floor(120 * (lvl - 1) ** 1.45);
export function levelOf(xp) { let l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }

/** Index of chapters: [{id, book, arcs, sup, rw:[name, kind]}] in reading order. */
export function chronicle(index) {
  const at = Object.fromEntries(index.map((c, i) => [c.id, i]));
  const arcs = {};
  for (const h of HEROES) {
    // Supporting appearances fill out the arcs of characters who rarely hold the viewpoint early on.
    // In books where a hero holds few viewpoints, chapters they take part in fill out the arc.
    const own = {}; for (const c of index) if (c.arcs.includes(h.id)) own[c.book] = (own[c.book] || 0) + 1;
    let gap = 9;
    arcs[h.id] = index.map((c, i) => i).filter(i => {
      const c = index[i]; gap++;
      if (c.id === 'ed-prologue') return false; // the same interlude is played in Words of Radiance
      if (c.arcs.includes(h.id)) { gap = 0; return true; }
      if (!h.support || !c.sup.includes(h.id) || (own[c.book] || 0) >= 8 || gap < 3) return false;
      gap = 0; return true;
    });
  }
  arcs.all = index.map((c, i) => i).filter(i => index[i].id !== 'ed-prologue');
  const idealAt = (hero, i, inclusive = false) => { let n = 0; for (const [id, lv] of HERO[hero].ideals) if (at[id] < i || (inclusive && at[id] === i)) n = Math.max(n, lv); return n; };
  // Jumping ahead grants the experience a traveller would have earned on the way.
  const floor = {};
  for (const h of HEROES) { let xp = 0; floor[h.id] = []; let k = 0; for (let i = 0; i <= index.length; i++) { floor[h.id][i] = xp; if (arcs[h.id][k] === i) { xp += 110; k++; } else xp += 6; } }
  return { index, at, arcs, idealAt, floor: (hero, i) => Math.floor(floor[hero][clamp(i, 0, index.length)] * 0.8) };
}

export function gearOf(C, i) {
  const c = C.index[i]; if (!c || !c.rw) return null;
  const [name, kind] = c.rw, slot = GEAR[kind] ?? 2, tier = 1 + Math.floor((i / C.index.length) * 10);
  const p = tier * 2 + (i % 3);
  const g = { i, name, kind, slot, tier, might: 0, health: 0, light: 0, power: 0 };
  if (slot === 0) g.might = p * 1.5; else if (slot === 1) g.health = p * 1.5;
  else if (kind === 'gem') g.light = p * 2; else if (kind === 'fabrial') g.power = p * 1.5; else if (kind === 'relic') { g.power = p; g.health = p * 0.7; } else { g.might = p * 0.7; g.health = p * 0.7; }
  return g;
}
export const owned = (d, C, slot) => C.index.map((c, i) => (c.rw && isDone(d, i) ? gearOf(C, i) : null)).filter(g => g && g.slot === slot);

export function heroState(d, C, hero, at) {
  const H = HERO[hero], r = d.h[H.index], xp = Math.max(r[0], C.floor(hero, at)), level = levelOf(xp);
  const spent = r[1] + r[2] + r[3] + r[4], points = Math.max(0, (level - 1) * 2 - spent);
  const tSpent = TALENTS.filter((t, i) => r[5] & (1 << i)).length, tPoints = Math.max(0, Math.min(9, Math.floor(level / 3)) - tSpent);
  return { xp, level, points, tPoints, row: r, next: xpFor(level + 1), prev: xpFor(level) };
}
export function gainXp(d, C, hero, at, n) { const r = d.h[HERO[hero].index], before = heroState(d, C, hero, at).level; r[0] = Math.min(ROW[0], Math.max(r[0], C.floor(hero, at)) + Math.floor(n)); return levelOf(r[0]) - before; }
export function spend(d, C, hero, at, stat) { const s = heroState(d, C, hero, at); if (s.points < 1 || s.row[1 + stat] >= 99) return false; s.row[0] = s.xp; s.row[1 + stat]++; return true; }
export function autoSpend(d, C, hero, at) {
  const H = HERO[hero]; let k = 0; const order = H.stats.flatMap((w, i) => Array(w).fill(i));
  while (spend(d, C, hero, at, order[k++ % order.length]));
  for (let i = 0; i < 9; i++) learn(d, C, hero, at, [0, 3, 6, 1, 4, 7, 2, 5, 8][i]);
}
export function learn(d, C, hero, at, t) {
  const s = heroState(d, C, hero, at), T_ = TALENTS[t];
  if (!T_ || s.tPoints < 1 || s.row[5] & (1 << t) || (T_.req >= 0 && !(s.row[5] & (1 << T_.req)))) return false;
  s.row[0] = s.xp; s.row[5] |= 1 << t; return true;
}
export function respec(d, hero) { const r = d.h[HERO[hero].index]; r[1] = r[2] = r[3] = r[4] = r[5] = 0; }
export function equip(d, C, hero, i) { const g = gearOf(C, i); if (!g || g.slot < 0 || !isDone(d, i)) return false; d.h[HERO[hero].index][6 + g.slot] = i + 1; return true; }
export const temperCost = n => 60 + n * n * 15;
export function temper(d, hero) { const r = d.h[HERO[hero].index], c = temperCost(r[9]); if (r[9] >= 20 || d.spheres < c) return false; d.spheres -= c; r[9]++; return true; }
export const TONIC_COST = 20;
export function buyTonic(d) { if (d.tonics >= T.maxTonics || d.spheres < TONIC_COST) return false; d.spheres -= TONIC_COST; d.tonics++; return true; }
export function virtue(d, tone) { const i = VIRTUES.findIndex(v => v.id === tone); if (i >= 0) d.v[i] = Math.min(99999, d.v[i] + 1); }

export function kitFor(hero, ideal, pov, C, at) {
  const H = HERO[hero]; let kit = H.kits[Math.min(ideal, H.kits.length - 1)];
  if (pov === 'Eshonai') kit = at >= (C.at['wor-i5'] ?? 1e9) && at < (C.at['ob-prologue'] ?? 0) ? ['leap', 'redlight', 'warpair'] : ['leap', 'song', 'warpair'];
  if (pov === 'Renarin') kit = ['regrowth', 'stance', 'feint'];
  if (pov === 'Lirin' || pov === 'Hesina') kit = ['triage', 'wit', 'rally'];
  return kit.map(id => ({ id, ...ABILITIES[id] }));
}

/** Final combat numbers for a hero at a point in the story. */
export function derive(d, C, hero, at, { ideal, pov } = {}) {
  const H = HERO[hero], s = heroState(d, C, hero, at), r = s.row, has = i => !!(r[5] & (1 << i));
  // Unspent points count as if spread by the hero's nature, so jumping ahead is never punishing.
  const tot = H.stats.reduce((a, b) => a + b, 0), st = H.stats.map((w, i) => w + r[1 + i] + (s.points * w) / tot);
  const g = { might: 0, health: 0, light: 0, power: 0 };
  for (let k = 0; k < 3; k++) { const it = r[6 + k] && gearOf(C, r[6 + k] - 1); if (it) for (const q in g) g[q] += it[q]; }
  const v = d.v.map(n => Math.min(n, 30) / 100), id = ideal ?? C.idealAt(hero, at), lv = 1 + (s.level - 1) * T.levelScale;
  return {
    hero, level: s.level, ideal: id, scale: lv,
    hp: Math.round(H.hp * lv * (1 + st[3] * 0.05 + g.health / 100 + v[3] + (has(8) ? 0.15 : 0) + r[9] * 0.03)),
    dmg: lv * (1 + st[0] * 0.04 + g.might / 100 + r[9] * 0.03 + id * 0.05),
    power: lv * (1 + st[2] * 0.05 + g.power / 100 + id * 0.08) * (has(5) ? 1.3 : 1),
    light: Math.round(T.lightMax + st[2] * 4 + g.light + (has(3) ? 30 : 0)),
    speed: 1 + Math.min(st[1] * 0.01, 0.25), cdr: has(4) ? 0.8 : 1, dodgeCd: Math.max(0.6, 1 - st[1] * 0.015),
    crit: 0.08 + v[1] + st[1] * 0.004, healMul: 1 + v[0], greed: 1 + v[2] * 2, lightMul: 1 + v[4],
    tal: { keen: has(0), brk: has(1), tempest: has(2), wind: has(6), riposte: has(7), unbroken: has(8) },
    kit: kitFor(hero, id, pov, C, at), stats: st.map(Math.round),
  };
}

/** Which beats of a chapter to play on a given arc. */
export function beatsFor(ch, arc) {
  const all = ch.beats.map((b, i) => ({ ...b, n: i, pov: b.pov || ch.pov }));
  if (!arc || arc === 'all') return all;
  const mine = all.filter(b => arcOf(b.pov) === arc);
  return mine.length ? mine : all;
}
