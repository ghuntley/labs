// Wire contract and hub-side rules for the live Conclave. Self-contained: the hub imports only this file.
export const MODE = 'conclave-v1';
export const BOARD = 'chronicle-v1';
export const PURGE_BOARD = 'purge-v1';
export const N = {
  seats: 6, maxScene: 4095, purge: 0, lim: 4000, // positions in decimetres
  resolveGoal: 40, sanctionMs: 15000, maxDeed: 6,
  maxFoes: 10, maxHit: 400, maxCmds: 4, waveGapMs: 4000, budgetPerSec: 900,
};
export const ACTS = ['move', 'strike', 'shoot', 'dodge', 'cast', 'forbid', 'hurt', 'dead', 'use', 'channel'];
export const EV = { HIT: 0, CLUE: 1, FX: 2, PING: 3 };

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const obj = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const KEYS = ['s', 'p', 'a', 'h', 'r', 'd', 'w', 'n', 'q'];

// s scene, p [x, z, yaw], a action, h health %, r conviction, d deed counter,
// w purge wave the hits refer to, n command counter, q [[slot, dmg], ...]
export function validState(s, prev) {
  if (!obj(s, KEYS)) return false;
  const { p, q } = s;
  if (!Array.isArray(p) || p.length !== 3 || !Array.isArray(q) || q.length > N.maxCmds) return false;
  const last = prev ? prev.n : 0;
  return int(s.s, 0, N.maxScene) && int(p[0], -N.lim, N.lim) && int(p[1], -N.lim, N.lim) && int(p[2], -315, 315) &&
    int(s.a, 0, ACTS.length - 1) && int(s.h, 0, 100) && int(s.r, 0, 100) && int(s.d, prev ? prev.d : 0, 1e7) && int(s.w, 0, 1e6) &&
    int(s.n, Math.max(last, q.length), last + q.length) && q.every(c => Array.isArray(c) && c.length === 2 && int(c[0], 0, N.maxFoes - 1) && int(c[1], 1, N.maxHit));
}
// k kind, s scene, i index, v value
export const validEvent = (e, prev) => obj(e, ['n', 'k', 's', 'i', 'v']) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 3) && int(e.s, 0, N.maxScene) && int(e.i, 0, 255) && int(e.v, 0, 2000);

// ------------------------------------------------------------------ the Purge
export const PURGE_KINDS = ['cultist', 'thug', 'gunman', 'soldier', 'mutant', 'zombie', 'assassin', 'psyker', 'servitor', 'beast', 'heavy', 'spawn', 'brute'];
export const PURGE_BOSSES = [['Heretic demagogue', 'psyker'], ['Pit champion', 'brute'], ['Rogue psyker', 'psyker'], ['Death-cult matriarch', 'assassin'], ['Traitor Marine', 'marine'], ['Daemonhost', 'daemon'], ['Warp horror', 'horror']];
export const PURGE_FIELDS = [['cathedral', 'fire'], ['tomb', 'green'], ['ruins', 'dusk'], ['ice', 'storm'], ['industry', 'red'], ['xeno', 'warp'], ['slum', 'night'], ['arena', 'dawn']];
const BASE_HP = { cultist: 60, thug: 70, gunman: 60, soldier: 75, mutant: 95, zombie: 55, assassin: 75, psyker: 95, servitor: 135, beast: 85, heavy: 150, spawn: 100, brute: 200 };

function mix(a, b) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; }

// Deterministic roster for a wave: [{ kind, hp, boss? }]
export function purgeWave(seed, wave, players = 1) {
  const out = [], scale = (1 + (wave - 1) * 0.08) * (1 + (players - 1) * 0.6);
  const pool = Math.min(PURGE_KINDS.length, 4 + wave);
  const bossWave = wave % 5 === 0;
  const n = Math.min(N.maxFoes - (bossWave ? 1 : 0), (bossWave ? 2 : 3 + Math.floor(wave / 2)) + (players - 1));
  const theme = [mix(seed, wave * 7) % pool, mix(seed, wave * 7 + 1) % pool, mix(seed, wave * 7 + 2) % pool];
  if (bossWave) { const [name, arch] = PURGE_BOSSES[(wave / 5 - 1 + (seed % 3)) % PURGE_BOSSES.length]; out.push({ kind: arch, boss: name, tier: Math.min(5, 1 + wave / 5), hp: Math.round(700 * scale) }); }
  for (let i = 0; i < n; i++) { const kind = PURGE_KINDS[theme[i % 3]]; out.push({ kind, hp: Math.round(BASE_HP[kind] * scale) }); }
  return out;
}
export const purgeField = seed => PURGE_FIELDS[seed % PURGE_FIELDS.length];

// ------------------------------------------------------------------ hub room
const hidden = new WeakMap();
export function initial(seed) {
  const w = { seed: (seed >>> 0) % 100000, res: 0, sanc: 0, until: 0, wave: 0, crew: 0, hp: [], next: 0, kills: 0 };
  hidden.set(w, { seats: new Map(), online: [] });
  return w;
}
const crewOf = h => [...h.seats.values()].filter(s => s.scene === N.purge && h.online.includes(s.id)).length;

function startWave(w, h, wave) {
  w.wave = wave; w.crew = Math.max(1, crewOf(h)); w.hp = purgeWave(w.seed, wave, w.crew).map(f => f.hp); w.next = 0;
}
export function presence(w, seats) {
  const h = hidden.get(w); if (!h) return;
  h.online = seats.filter(s => s.online).map(s => s.seatId);
  for (const id of [...h.seats.keys()]) if (!seats.some(s => s.seatId === id)) h.seats.delete(id);
}
export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  let ch = false;
  if (w.until && now >= w.until) { w.until = 0; w.res = 0; ch = true; }
  if (w.wave && !crewOf(h)) {
    h.empty ||= now;
    if (now - h.empty > 20000) { w.wave = 0; w.hp = []; w.next = 0; w.crew = 0; h.empty = 0; ch = true; }
  } else {
    h.empty = 0;
    if (w.next && now >= w.next) { startWave(w, h, Math.min(1e6, w.wave + 1)); ch = true; }
  }
  return ch;
}
function credit(w, n, now) {
  if (w.until || n <= 0) return;
  w.res = Math.min(N.resolveGoal, w.res + n);
  if (w.res >= N.resolveGoal) { w.sanc = Math.min(1e6, w.sanc + 1); w.until = now + N.sanctionMs; }
}
export function reduce(w, s, prev, { seatId, now }) {
  const h = hidden.get(w); if (!h) return w;
  let me = h.seats.get(seatId);
  if (!me) h.seats.set(seatId, me = { id: seatId, scene: s.s, budget: N.budgetPerSec, at: now });
  me.scene = s.s;
  if (prev && s.d > prev.d) credit(w, Math.min(N.maxDeed, s.d - prev.d), now);
  if (s.s === N.purge) {
    if (!w.wave) startWave(w, h, 1);
    me.budget = Math.min(N.budgetPerSec * 2, me.budget + Math.max(0, now - me.at) / 1000 * N.budgetPerSec); me.at = now;
    const fresh = Math.min(s.q.length, s.n - (prev ? prev.n : 0));
    if (s.w === w.wave && !w.next) for (const [slot, dmg] of s.q.slice(s.q.length - fresh)) {
      if (!(w.hp[slot] > 0)) continue;
      const d = Math.min(dmg, Math.floor(me.budget)); if (d <= 0) break;
      me.budget -= d; w.hp[slot] = Math.max(0, w.hp[slot] - d);
      if (w.hp[slot] === 0) { w.kills = Math.min(1e9, w.kills + 1); credit(w, 2, now); }
    }
    if (!w.next && w.hp.length && w.hp.every(v => v === 0)) w.next = now + N.waveGapMs;
  }
  return w;
}

// ------------------------------------------------------------------ checkpoint
// c chapter, b beat, m cleared bitmask (hex), r conviction x10, t trust x10, k perk ranks,
// x score, f kills, e clues, g best chapter score, u best purge wave,
// w where inside the beat, in the order of WITHIN (see save.js)
export const SAVE_KEYS = ['c', 'b', 'm', 'r', 't', 'k', 'x', 'f', 'e', 'g', 'u', 'w'];
export const WITHIN = [['step', 15], ['line', 63], ['found', 65535], ['score', 1e7], ['kills', 1e5], ['clues', 1e4], ['full', 1], ['rad0', 1000],
  ['owed', 256], ['r1', 1000], ['t1', 1000], ['s1', 1e7], ['k1', 1e5], ['c1', 1e4]];
export const validSave = d => obj(d, SAVE_KEYS) && int(d.c, 0, 255) && int(d.b, 0, 15) && typeof d.m === 'string' && /^[0-9a-f]{0,64}$/.test(d.m) &&
  int(d.r, 0, 1000) && int(d.t, 0, 1000) && typeof d.k === 'string' && /^[0-3]{0,32}$/.test(d.k) &&
  int(d.x, 0, 1e9) && int(d.f, 0, 1e8) && int(d.e, 0, 1e8) && int(d.g, 0, 1e7) && int(d.u, 0, 1e6) &&
  Array.isArray(d.w) && d.w.length === WITHIN.length && d.w.every((v, i) => int(v, 0, WITHIN[i][1]));
export const validScore = ({ score, stats }) => int(score, 0, 1e7) && obj(stats, []);
