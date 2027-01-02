// Shared rules for live play. They run on the hub and, offline, in the browser.
// No imports: the hub loads this file alone.
//
// Two things share one room:
//  - Fusion. Every objective anyone finishes fills a meter; when it is full, everyone
//    in the room is fused for a while and hits harder.
//  - Night Sweep. Hunters in the sweep clear waves of one shared roster of enemies,
//    site after site. The hub owns the roster, its health, the team's revives and credit.
//    One hunter (the lead) moves the enemies and tells the others where they are.

export const MODE = 'sweep-v1';
export const N = {
  seats: 6, goal: 10, fuseMs: 20000, fuseCap: 3,
  sites: 5, waves: 5, maxFoes: 8, lives: 4, livesPer: 2,
  dps: 500, burst: 700, restMs: 9000, gapMs: 6000, leadMs: 5000, waveMs: 150000,
  maxScore: 9999990, maxCount: 1e9, sweepZone: 1000,
};
// kind, health, points
export const ROSTER = [['gunner', 120, 100], ['rusher', 100, 80], ['drone', 60, 60], ['thief', 100, 80], ['cop', 130, 120], ['fighter', 420, 300], ['proto', 3600, 3000]];
const MIXES = [[0, 1, 2], [3, 2, 1], [4, 0, 2], [0, 4, 1], [2, 0, 3]];

const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.prototype.hasOwnProperty.call(o, x));
const KEYS = ['z', 'p', 'f', 'l', 'r', 's', 'h'];
export const F_DOWN = 1, F_ARMED = 2, F_STASIS = 4; // bits 3..5: weapon slot
// z: place, or sweepZone. p: [x,y,z,yaw] in cm and centiradians. f: flags. l: objectives finished.
// r: sweep round. s: shots fired. h: up to three [enemy id, total damage dealt to it] pairs.
export function validState(s, prev) {
  if (!keys(s, KEYS)) return false;
  const up = k => int(s[k], prev ? prev[k] : 0, N.maxCount);
  return int(s.z, 0, N.sweepZone) && Array.isArray(s.p) && s.p.length === 4 && s.p.every(v => int(v, -100000, 100000)) &&
    int(s.f, 0, 63) && up('l') && up('s') && int(s.r, 0, N.maxCount) &&
    Array.isArray(s.h) && s.h.length <= 6 && s.h.length % 2 === 0 && s.h.every(v => int(v, 0, 100000));
}
export const SIGNALS = ['Over here', 'Nice shot', 'Cover me', 'Moving up'];
export const EV_FOES = 8;
export const validEvent = (e, prev) => {
  if (e === null || typeof e !== 'object' || !int(e.n, (prev ? prev.n : 0) + 1, N.maxCount)) return false;
  if (e.e === EV_FOES) return keys(e, ['n', 'e', 'd']) && typeof e.d === 'string' && e.d.length <= N.maxFoes * REC && e.d.length % REC === 0 && /^[A-Za-z0-9_-]*$/.test(e.d);
  return keys(e, ['n', 'e']) && int(e.e, 0, SIGNALS.length - 1);
};

// Enemy positions, packed ten characters each.
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const IX = Object.fromEntries([...AB].map((c, i) => [c, i]));
export const REC = 10;
export const STATES = ['move', 'wind', 'fire', 'act', 'charge', 'hurt', 'stun', 'frozen'];
export const MODES = ['', 'melee', 'bolt', 'stone', 'charge', 'slam'];
const c6 = v => AB[Math.max(0, Math.min(63, Math.round(v) || 0))], c12 = v => { v = Math.max(0, Math.min(4095, Math.round(v) || 0)); return AB[v >> 6] + AB[v & 63]; };
const u12 = (s, i) => IX[s[i]] * 64 + IX[s[i + 1]];
// list of {id, x, z, yaw, st, mode, tgt, n}; x and z in metres within ±102
export function packFoes(list) {
  let s = '';
  for (const f of list.slice(0, N.maxFoes)) {
    const yaw = ((f.yaw / (Math.PI * 2)) % 1 + 1) % 1;
    s += c12(f.id % 4096) + c12((f.x + 102.4) * 20) + c12((f.z + 102.4) * 20) + c6(Math.floor(yaw * 64)) + c6(Math.max(0, STATES.indexOf(f.st)) * 8 + Math.max(0, MODES.indexOf(f.mode || ''))) + c6(f.tgt || 0) + c6((f.n || 0) % 64);
  }
  return s;
}
export function unpackFoes(s) {
  const out = [];
  for (let i = 0; i + REC <= s.length; i += REC) { const m = IX[s[i + 7]]; out.push({ id: u12(s, i), x: u12(s, i + 2) / 20 - 102.4, z: u12(s, i + 4) / 20 - 102.4, yaw: IX[s[i + 6]] / 64 * Math.PI * 2, st: STATES[m >> 3], mode: MODES[m & 7] || '', tgt: IX[s[i + 8]], n: IX[s[i + 9]] }); }
  return out;
}

function rand(w) { let t = w.seed = (w.seed + 0x6d2b79f5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export function initial(seed) { return { seed: seed >>> 0, fuse: 0, fused: 0, fusions: 0, seats: [], sweep: null, round: 0, nid: 1 }; }
const team = w => w.seats.filter(s => s.on && s.sweep);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) w.seats.push(s = { id: o.seatId, on: true, sweep: false, down: false, out: false, score: 0, kills: 0, budget: N.burst, at: now, hits: [] });
    s.on = !!o.online;
  }
  settle(w, now);
}
function settle(w, now) {
  const T = team(w);
  if (!w.seats.some(s => s.sweep)) { w.sweep = null; return; }
  if (T.length && !w.sweep) start(w, now, 0, Math.floor(rand(w) * N.sites));
  const S = w.sweep; if (!S) return;
  if (!T.some(s => s.id === S.lead)) S.lead = T[0]?.id ?? 0;
  check(w, now);
}
function start(w, now, depth, site) {
  w.round = Math.min(N.maxCount, w.round + 1);
  const n = Math.max(1, team(w).length);
  w.sweep = { r: w.round, site, depth, wave: 0, st: 0, end: now + N.leadMs, foes: [], queue: [], lead: team(w)[0]?.id ?? 0, lives: N.lives + N.livesPer * (n - 1), next: 0, total: 0, by: 0, last: 0 };
  for (const s of w.seats) { s.score = 0; s.kills = 0; s.hits = []; s.out = s.down = false; s.joined = s.on && s.sweep; }
}
// st: 0 gathering or between waves, 1 fighting, 2 won, 3 lost
function wave(w, now) {
  const S = w.sweep, n = Math.max(1, team(w).length), mix = MIXES[S.site % MIXES.length], q = [];
  const count = Math.min(28, 6 + S.wave * 2 + (n - 1) * 4 + S.depth * 2);
  if (S.wave === N.waves - 1) q.push(6);
  const heavy = S.wave >= 2 ? Math.min(3, S.wave - 1 + (n > 2 ? 1 : 0)) : 0;
  for (let i = 0; i < count; i++) { q.push(mix[Math.floor(rand(w) * mix.length)]); if (i === 2) for (let j = 0; j < heavy; j++) q.push(5); }
  S.queue = q; S.total = q.length; S.st = 1; S.end = now + N.waveMs + (S.wave === N.waves - 1 ? 90000 : 0); S.next = now; S.foes = [];
  for (const s of w.seats) s.hits = [];
}
function spawn(w) {
  const S = w.sweep, k = S.queue.shift(), n = Math.max(1, team(w).length);
  const scale = (1 + S.depth * 0.25 + S.wave * 0.08) * (k >= 5 ? 1 + (n - 1) * 0.6 : 1.25 + (n - 1) * 0.15);
  const hp = Math.min(99999, Math.round(ROSTER[k][1] * scale));
  w.nid = w.nid % 4000 + 1;
  S.foes.push([w.nid, k, hp, hp, Math.floor(rand(w) * 1000)]);
}
const gain = (s, n) => { s.score = Math.min(N.maxScore, s.score + Math.round(n)); };
function fuse(w, n, now) {
  if (w.fused > now || n <= 0) return;
  w.fuse = Math.min(N.goal, w.fuse + n);
  if (w.fuse >= N.goal) { w.fused = now + N.fuseMs; w.fusions = Math.min(N.maxCount, w.fusions + 1); }
}
function over(w, now, won) {
  const S = w.sweep; S.st = won ? 2 : 3; S.end = now + N.restMs; S.foes = []; S.queue = [];
  if (won) for (const s of team(w)) gain(s, 2000);
}
function check(w, now) {
  const S = w.sweep; if (!S || S.st > 1) return false;
  const T = team(w);
  if (T.length && T.every(s => s.out)) { over(w, now, false); return true; }
  if (S.st === 1 && !S.foes.length && !S.queue.length) {
    for (const s of T) gain(s, 250 + S.wave * 50);
    fuse(w, 2, now); S.wave++;
    if (S.wave >= N.waves) over(w, now, true);
    else { S.st = 0; S.end = now + N.gapMs; S.lives = Math.min(20, S.lives + 1); for (const s of w.seats) s.out = false; } // a cleared wave brings everyone back
    return true;
  }
  return false;
}

export function tick(w, now) {
  let ch = false;
  if (w.fused && now >= w.fused) { w.fused = 0; w.fuse = 0; ch = true; }
  const S = w.sweep; if (!S) return ch;
  if (S.st === 0) { if (now >= S.end) { wave(w, now); ch = true; } }
  else if (S.st === 1) {
    const cap = Math.min(N.maxFoes, 4 + team(w).length + (S.wave > 1 ? 1 : 0));
    if (S.queue.length && now >= S.next && S.foes.length < cap) { spawn(w); S.next = now + 900; ch = true; }
    if (now >= S.end) { over(w, now, false); ch = true; }
  } else if (now >= S.end) { start(w, now, S.st === 2 ? Math.min(9, S.depth + 1) : S.depth, (S.site + 1) % N.sites); ch = true; }
  return ch;
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const inSweep = s.z === N.sweepZone;
  if (inSweep !== me.sweep) { me.sweep = inSweep; me.down = me.out = false; me.hits = []; const S = w.sweep; if (S && S.st < 2 && inSweep && !me.joined) { me.joined = true; S.lives = Math.min(20, S.lives + N.livesPer); } settle(w, now); }
  me.budget = Math.min(N.burst, me.budget + Math.max(0, now - me.at) / 1000 * N.dps * (w.fused > now ? 1.5 : 1)); me.at = now;
  if (!prev) return w; // the first sample is a baseline
  fuse(w, Math.min(N.fuseCap, s.l - prev.l), now);
  const S = w.sweep;
  if (!inSweep || !S || s.r !== S.r) return w;
  const down = !!(s.f & F_DOWN);
  if (down !== me.down && !me.out) { me.down = down; if (down && S.st < 2) { if (S.lives > 0) S.lives--; else me.out = true; } }
  if (S.st === 1) for (let i = 0; i < s.h.length; i += 2) {
    const id = s.h[i], total = s.h[i + 1]; if (!id) continue;
    const f = S.foes.find(q => q[0] === id); if (!f) continue;
    let rec = me.hits.find(q => q[0] === id);
    if (!rec) { rec = [id, 0]; me.hits = me.hits.filter(q => S.foes.some(o => o[0] === q[0])); me.hits.push(rec); }
    if (total <= rec[1]) continue;
    const n = Math.max(0, Math.min(f[2], total - rec[1], Math.floor(me.budget)));
    rec[1] = total; if (!n) continue;
    me.budget -= n; f[2] -= n; gain(me, n / 4);
    if (f[2] <= 0) { S.foes = S.foes.filter(q => q !== f); S.by = seatId; S.last = id; me.kills++; gain(me, ROSTER[f[1]][2]); if (f[1] >= 5) fuse(w, 2, now); }
  }
  check(w, now);
  return w;
}

// Saved progress: the place in the story, points so far in the chapter, finished chapters,
// best scores and a few totals.
export const LIMITS = { ch: 22, sc: 15, step: 511, pts: N.maxScore, done: (1 << 22) - 1, best: N.maxScore, sweep: N.maxScore, kills: 1e9, reads: 1e9 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => keys(d, Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m));
