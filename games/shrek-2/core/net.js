// Wire format, hub rules and checkpoint format for live play.
// Self-contained: the hub (services/realtime/shrek-2.mjs) imports only this file.
export const MODE = 'party-v1';
export const BOARD = 'chapter-v1';
export const RUMBLE_BOARD = 'rumble-v1';

export const N = {
  seats: 6, lim: 99999, max: 1e6,
  chapters: 32, rumble: 40, away: 41, scenes: 64, looks: 1023, moves: 1023,
  // Shared cheer meter and the Fairy Dust it grants.
  goal: 30, dustMs: 15000, maxDeed: 6, cheerGapMs: 6000, cheerDeed: 2,
  // Royal Rumble.
  foes: 10, waves: 8, maxHit: 9999, hitPerSec: 160, hitBurst: 400, gapMs: 5000, gatherMs: 4000, restMs: 15000, idleMs: 20000,
  score: 200000,
};
export const ACT = { FREE: 0, FIGHT: 1, DOWN: 2, BUSY: 3, RIDE: 4, AIR: 5, SNEAK: 6, HIDDEN: 7 };
export const EV = { HIT: 0, EMOTE: 1, WAVE: 2 };

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const obj = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const row = (a, n) => Array.isArray(a) && a.length === n;
const bump = (v, n = 1) => Math.min(N.max, v + n);
const KEYS = ['l', 'p', 'a', 'd', 'k', 'w', 'h'];

// l [chapter, scene, stage hash, look]
// p [x, y, z in decimetres, yaw in centiradians, speed in dm/s, pose]
// a [act, move, move counter, health %]
// d deeds, k cheers, w rumble round, h damage this seat has dealt to each foe this round
export function validState(s, prev) {
  if (!obj(s, KEYS) || !row(s.l, 4) || !row(s.p, 6) || !row(s.a, 4) || !Array.isArray(s.h) || s.h.length > N.foes) return false;
  const { l, p, a } = s, was = prev && prev.w === s.w ? prev.h : [];
  return int(l[0], 0, N.away) && int(l[1], 0, N.scenes - 1) && int(l[2], 0, 65535) && int(l[3], 0, N.looks) &&
    int(p[0], -N.lim, N.lim) && int(p[1], -N.lim, N.lim) && int(p[2], -N.lim, N.lim) && int(p[3], -315, 315) && int(p[4], 0, 999) && int(p[5], 0, N.moves) &&
    int(a[0], 0, 7) && int(a[1], 0, N.moves) && int(a[2], 0, 255) && int(a[3], 0, 100) &&
    int(s.d, prev ? prev.d : 0, N.max) && int(s.k, prev ? prev.k : 0, N.max) && int(s.w, prev ? prev.w : 0, N.max) &&
    s.h.length >= was.length && s.h.every((v, i) => int(v, was[i] || 0, N.maxHit));
}
// k kind, s place, i index, v value
export const validEvent = (e, prev) => obj(e, ['n', 'k', 's', 'i', 'v']) && int(e.n, (prev?.n ?? 0) + 1, 1e9) &&
  int(e.k, 0, 2) && int(e.s, 0, 4095) && int(e.i, 0, 255) && int(e.v, 0, 1000);

// ------------------------------------------------------------------ Royal Rumble roster
export const RUMBLE_FOES = [['villager', 45], ['villager_torch', 45], ['elf', 35], ['guard', 65], ['guard_spear', 65], ['crossbow', 45],
  ['pirate', 65], ['witch', 55], ['guard_heavy', 150], ['henchman', 130], ['captain', 320], ['charming_boss', 520]];
const THEMES = [
  ['The Angry Mob', [0, 1, 0]], ['Elves on Strike', [2, 2, 5]], ['The Palace Guard', [3, 4, 3, 5]], ['Captain of the Guard', [3, 4], 10],
  ['Last Orders at the Poison Apple', [6, 7, 6]], ['Hired Muscle', [9, 3, 7, 6]], ['The Heavy Brigade', [8, 4, 5, 9]], ['The Handsomest Prince', [3, 8], 11],
];
export const waveTitle = w => THEMES[w % THEMES.length][0];
function mix(a, b) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; }

// [{ type, hp, boss }] for wave 0..waves-1.
export function rumbleWave(seed, wave, crew = 1) {
  const [, pool, boss] = THEMES[wave % THEMES.length], extra = Math.max(0, crew - 1), out = [];
  const scale = 1 + wave * 0.05;
  if (boss !== undefined) out.push({ type: RUMBLE_FOES[boss][0], hp: Math.round(RUMBLE_FOES[boss][1] * (1 + 0.6 * extra)), boss: true });
  const n = Math.min(N.foes - out.length, (boss !== undefined ? 2 : 3 + Math.floor(wave / 2)) + extra);
  for (let i = 0; i < n; i++) { const [type, hp] = RUMBLE_FOES[pool[mix(seed, wave * 31 + i) % pool.length]]; out.push({ type, hp: Math.round(hp * scale * (1 + 0.15 * extra)), boss: false }); }
  return out;
}

// ------------------------------------------------------------------ hub world
// The same rules run offline for a lone player.
// r.phase: 0 idle, 1 gathering, 2 fighting, 3 breather, 4 victory
const hidden = new WeakMap();
export function initial(seed) {
  const w = { cheer: 0, dust: 0, until: 0, cheers: 0, by: 0, r: { seed: (seed >>> 0) % 100000, phase: 0, wave: 0, round: 0, crew: 0, hp: [], at: 0, runs: 0, kos: [] } };
  hidden.set(w, { seats: new Map(), online: [], empty: 0, gap: 1 });
  return w;
}
// Offline play may shorten the pauses and pick up where a dropped connection left off.
export function pace(w, k, from = 0) { const h = hidden.get(w); if (h) { h.gap = k; h.from = from; h.solo = true; } return w; }
const crewOf = h => [...h.seats.values()].filter(s => s.at === N.rumble && h.online.includes(s.id)).length;

function startWave(w, h, wave) {
  const r = w.r; r.wave = wave; r.round = bump(r.round); r.crew = Math.max(1, crewOf(h)); r.phase = 2; r.at = 0;
  r.hp = rumbleWave(r.seed + r.runs, wave, r.crew).map(f => f.hp);
  for (const s of h.seats.values()) s.paid = [];
}
function credit(w, n, now) {
  if (w.until || n <= 0) return;
  w.cheer = Math.min(N.goal, w.cheer + n);
  if (w.cheer >= N.goal) { w.dust = bump(w.dust); w.until = now + N.dustMs; }
}
export function presence(w, seats) {
  const h = hidden.get(w); if (!h) return;
  h.online = seats.filter(s => s.online).map(s => s.seatId);
  for (const id of [...h.seats.keys()]) if (!seats.some(s => s.seatId === id)) h.seats.delete(id);
  w.r.kos = w.r.kos.filter(([id]) => h.seats.has(id));
}
export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  const r = w.r; let changed = false;
  if (w.until && now >= w.until) { w.until = 0; w.cheer = 0; changed = true; }
  if (!r.phase) return changed;
  if (!crewOf(h)) {
    h.empty ||= now;
    if (now - h.empty > N.idleMs) { Object.assign(r, { phase: 0, wave: 0, crew: 0, hp: [], at: 0, kos: [], runs: bump(r.runs) }); h.empty = 0; return true; }
    return changed;
  }
  h.empty = 0;
  if (r.at && now >= r.at) {
    if (r.phase === 1) startWave(w, h, h.from || 0);
    else if (r.phase === 3) startWave(w, h, r.wave + 1);
    else if (r.phase === 4) { r.runs = bump(r.runs); r.kos = []; startWave(w, h, 0); }
    changed = true;
  }
  return changed;
}
export function reduce(w, s, prev, { seatId, now }) {
  const h = hidden.get(w); if (!h) return w;
  let me = h.seats.get(seatId);
  if (!me) { if (h.seats.size >= N.seats * 2) return w; h.seats.set(seatId, me = { id: seatId, at: s.l[0], next: 0, budget: N.hitBurst, t: now, paid: [] }); }
  me.at = s.l[0];
  // The first sample from a seat is only a baseline.
  if (prev) {
    if (s.d > prev.d) credit(w, Math.min(N.maxDeed, s.d - prev.d), now);
    if (s.k > prev.k && now >= me.next) { me.next = now + N.cheerGapMs; w.cheers = bump(w.cheers); w.by = seatId; credit(w, N.cheerDeed, now); }
  }
  if (me.at !== N.rumble) return w;
  const r = w.r;
  if (!r.phase) { Object.assign(r, { phase: 1, wave: 0, hp: [], kos: [], at: now + N.gatherMs * h.gap }); return w; }
  if (r.phase !== 2 || s.w !== r.round) return w;
  if (h.solo) me.budget = 1e9; else me.budget = Math.min(N.hitBurst, me.budget + (Math.max(0, now - me.t) / 1000) * N.hitPerSec); me.t = now;
  for (let i = 0; i < r.hp.length; i++) {
    // Totals are cumulative, so damage over budget is paid on a later sample.
    const paid = me.paid[i] || 0, want = (s.h[i] || 0) - paid;
    if (want <= 0 || r.hp[i] <= 0) continue;
    const d = Math.min(want, r.hp[i], Math.floor(me.budget)); if (d <= 0) continue;
    me.budget -= d; me.paid[i] = paid + d; r.hp[i] -= d;
    if (r.hp[i] === 0) {
      const k = r.kos.find(k => k[0] === seatId); if (k) k[1] = bump(k[1]); else if (r.kos.length < N.seats) r.kos.push([seatId, 1]);
      credit(w, 1, now);
    }
  }
  if (r.hp.every(v => v === 0)) { const last = r.wave + 1 >= N.waves; r.phase = last ? 4 : 3; r.at = now + (last ? N.restMs : N.gapMs) * h.gap; }
  return w;
}

// ------------------------------------------------------------------ checkpoint
// on  started, c chapter, s scene
// b   best score per chapter, g stars per chapter (0 = not finished)
// t   tally carried into the checkpoint: see TALLY
// o   coins collected overall, x secrets found, u best rumble score, v best rumble wave
// m   story choices: [[key, value], ...] with key prefixed 'v.' (chapter) or 'm.' (campaign)
export const SAVE_KEYS = ['on', 'c', 's', 'b', 'g', 't', 'o', 'x', 'u', 'v', 'm'];
export const TALLY = [['score', N.score], ['coins', 99999], ['kos', 9999], ['fails', 999], ['time', 99999], ['perfect', 9999], ['secrets', 99], ['combo', 9999], ['tries', 9999], ['flair', 99999], ['skipped', 99], ['full', 1]];
export const MEMO = { count: 48, bytes: 1500, key: /^[vm]\.[A-Za-z0-9_.-]{1,40}$/, str: /^[\w .,:;'!?&()+-]{0,48}$/ };
export const memoOk = e => row(e, 2) && typeof e[0] === 'string' && MEMO.key.test(e[0]) &&
  (typeof e[1] === 'boolean' || (typeof e[1] === 'number' && Number.isFinite(e[1]) && Math.abs(e[1]) <= 1e9) || (typeof e[1] === 'string' && MEMO.str.test(e[1])));
export const validSave = d => obj(d, SAVE_KEYS) && int(d.on, 0, 1) && int(d.c, 0, N.chapters - 1) && int(d.s, 0, N.scenes - 1) &&
  row(d.b, N.chapters) && d.b.every(v => int(v, 0, N.score)) && row(d.g, N.chapters) && d.g.every(v => int(v, 0, 3)) &&
  row(d.t, TALLY.length) && d.t.every((v, i) => int(v, 0, TALLY[i][1])) &&
  int(d.o, 0, 1e8) && int(d.x, 0, 1e5) && int(d.u, 0, N.score) && int(d.v, 0, N.waves) &&
  Array.isArray(d.m) && d.m.length <= MEMO.count && d.m.every(memoOk) && JSON.stringify(d.m).length <= MEMO.bytes;
export const validScore = ({ score, stats }) => int(score, 0, N.score) && obj(stats, []);
