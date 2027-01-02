// Rules shared by the browser and the realtime hub. No imports, no I/O.
// tests/gravitys-rainbow/stamp.mjs copies this file into services/realtime/gravitys-rainbow.mjs.

export const R = {
  seats: 6, lim: 9999, maxScene: 63, maxCount: 1_000_000, maxScore: 50_000,
  goal: 30, surgeMs: 15_000, aidMs: 12_000,
  roundMs: 150_000, breakMs: 10_000, nodes: 8, wave: 4, waveMs: 40_000, reach: 3, slack: 4, find: 18, minWireMs: 1200,
  integrity: 12, hitMs: 1500, crew: 3, botWalkMs: 11000, botWireMs: 5000, botRestMs: 9000,
  sweepEveryMs: 6500, sweepWarnMs: 2400, sweepR: 4,
};

// Candidate relay spots on the London street, and where agents start.
export const HOME = [0, -6];
export const SPOTS = [[-4, 18], [4, 19], [-3, 8], [4.5, 6], [-4.5, -1], [1, 13], [-4, -12], [3.5, -16], [-1, -24], [4, -31], [-4, -32], [-8, -16], [-13.5, -22], [-8, -28]];

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const bump = (v, n = 1) => Math.min(R.maxCount, v + n);
const near = (s, [x, z], r) => Math.hypot(s.x / 10 - x, s.z / 10 - z) <= r;
const counts = (s, prev, keys) => keys.every(k => int(s[k], prev ? prev[k] : 0, R.maxCount));
const hash = (a, b, c = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35) ^ Math.imul(c + 7, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };

// ------------------------------------------------------------------ the story, side by side
// s scene, x z decimetres, a heading, f activity, g progress %, d deeds, c scenes finished, k aid sent
const STORY = ['s', 'x', 'z', 'a', 'f', 'g', 'd', 'c', 'k'];
export const validStory = (s, prev) => exact(s, STORY) && int(s.s, 0, R.maxScene) && int(s.x, -R.lim, R.lim) && int(s.z, -R.lim, R.lim) &&
  int(s.a, 0, 628) && int(s.f, 0, 7) && int(s.g, 0, 100) && counts(s, prev, ['d', 'c', 'k']);

export const story = {
  initial: () => ({ seats: [], charge: 0, surges: 0, until: 0, aids: 0, aidBy: 0, cleared: 0 }),
  presence(w, seats) {
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
    for (const { seatId } of seats) if (!w.seats.some(p => p.seatId === seatId) && w.seats.length < R.seats) w.seats.push({ seatId, aid: 0 });
  },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; w.charge = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats.find(p => p.seatId === seatId);
    if (!prev || !me) return w; // the first sample is only a baseline
    const credit = n => { if (w.until > now) return; w.charge = Math.min(R.goal, w.charge + n); if (w.charge >= R.goal) { w.surges = bump(w.surges); w.until = now + R.surgeMs; } };
    if (s.d > prev.d) credit(Math.min(4, s.d - prev.d));
    if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(5); }
    if (s.k > prev.k && now >= me.aid) { me.aid = now + R.aidMs; w.aids = bump(w.aids); w.aidBy = seatId; credit(3); }
    return w;
  },
};

// ------------------------------------------------------------------ the We-System
// r round, x z decimetres, a heading, f activity, o node found + 1, n node being wired + 1, v wirings finished, h sweeps suffered
const COOP = ['r', 'x', 'z', 'a', 'f', 'o', 'n', 'v', 'h'];
export const validCoop = (s, prev) => exact(s, COOP) && int(s.r, 0, R.maxCount) && int(s.x, -R.lim, R.lim) && int(s.z, -R.lim, R.lim) && int(s.a, 0, 628) && int(s.f, 0, 7) &&
  int(s.o, 0, R.nodes) && int(s.n, 0, R.nodes) && counts(s, prev, ['v', 'h']);

// st[i]: -1 not yet in play, 0 hidden, 1 found, 2 wired
export const LATER = -1, HIDDEN = 0, FOUND = 1, WIRED = 2;
export const spotOf = (w, i) => SPOTS[w.at[i]];
export const wiredIn = w => w.st.filter(v => v === WIRED).length;

function round(w, now) {
  w.r = bump(w.r); w.t0 = now; w.end = now + R.roundMs; w.over = 0; w.won = 0; w.wave = 0; w.hp = R.integrity; w.by = 0; w.bots = [];
  w.at = SPOTS.map((_, i) => i).sort((a, b) => hash(w.seed, w.r, a) - hash(w.seed, w.r, b)).slice(0, R.nodes);
  w.st = w.at.map((_, i) => (i < R.wave ? HIDDEN : LATER));
  for (const p of w.seats) { p.n = 0; p.w = 0; p.t = 0; }
}
function wire(w, i, id, now) {
  w.st[i] = WIRED; w.by = id; w.total = bump(w.total);
  for (const p of w.seats) if (p.w === i + 1) p.w = 0;
  if (wiredIn(w) === R.nodes) { w.over = now; w.won = 1; w.bots = []; }
}

export const coop = {
  initial: seed => ({ seed: (seed >>> 0) % 997, r: 0, t0: 0, end: 0, over: 0, won: 0, wave: 0, hp: R.integrity, at: [], st: [], seats: [], bots: [], by: 0, total: 0 }),
  presence(w, seats, now) {
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.id));
    for (const { seatId, online } of seats) {
      const p = w.seats.find(q => q.id === seatId);
      if (p) { p.on = online ? 1 : 0; if (!online) p.w = 0; } else if (w.seats.length < R.seats) w.seats.push({ id: seatId, on: online ? 1 : 0, n: 0, w: 0, t: 0, hit: 0 });
    }
    if (!w.r) round(w, now);
  },
  tick(w, now) {
    if (!w.r) return false;
    if (w.over) { if (now - w.over >= R.breakMs) { round(w, now); return true; } return false; }
    if (now >= w.end) { w.over = now; w.won = 0; w.bots = []; return true; }
    let changed = false;
    if (!w.wave && (now - w.t0 >= R.waveMs || wiredIn(w) >= R.wave - 1)) { w.wave = 1; w.st = w.st.map(v => (v === LATER ? HIDDEN : v)); changed = true; }
    // Fill-in agents make up a crew of three: walk out, uncover a node, wire it.
    const want = Math.max(0, R.crew - w.seats.filter(p => p.on).length);
    while (w.bots.length < want) { const k = w.bots.length; w.bots.push({ k, i: -1, from: -1, ph: 0, t0: now, t: now + 3000 + k * 6000, n: 0 }); changed = true; }
    while (w.bots.length > want) { w.bots.pop(); changed = true; }
    for (const b of w.bots) {
      if (b.ph && (w.st[b.i] === WIRED || (b.ph === 1 && w.seats.some(p => p.w === b.i + 1)))) { b.ph = 0; b.from = b.i; b.i = -1; b.t0 = now; b.t = now + 1500; changed = true; continue; }
      if (now < b.t) continue;
      changed = true;
      if (b.ph === 0) {
        const free = w.st.map((v, i) => i).filter(i => (w.st[i] === HIDDEN || w.st[i] === FOUND) && !w.bots.some(o => o.i === i) && !w.seats.some(p => p.w === i + 1));
        if (!free.length) { b.t = now + 2000; continue; }
        b.i = free[Math.floor(hash(w.seed + b.k, w.r, b.n + 50) * free.length)]; b.ph = 1; b.t0 = now; b.t = now + R.botWalkMs + b.k * 1500;
      } else if (b.ph === 1) { w.st[b.i] = FOUND; b.ph = 2; b.t0 = now; b.t = now + R.botWireMs; }
      else { b.n++; b.from = b.i; b.ph = 0; b.t0 = now; b.t = now + R.botRestMs; const i = b.i; b.i = -1; wire(w, i, -2 - b.k, now); if (w.over) break; }
    }
    return changed;
  },
  reduce(w, s, prev, { seatId, now }) {
    coop.tick(w, now);
    const me = w.seats.find(p => p.id === seatId);
    if (!me || w.over || s.r !== w.r) return w;
    if (s.o && w.st[s.o - 1] === HIDDEN && near(s, spotOf(w, s.o - 1), R.find + R.slack)) w.st[s.o - 1] = FOUND;
    if (me.w && prev && s.v > prev.v && w.st[me.w - 1] === FOUND && now - me.t >= R.minWireMs && near(s, spotOf(w, me.w - 1), R.reach + R.slack)) {
      const i = me.w - 1;
      for (const p of w.seats) if (p.w === i + 1) p.n++; // everyone on the wire shares the credit
      wire(w, i, seatId, now);
    }
    if (w.over) return w;
    if (s.n !== me.w) {
      me.w = s.n && w.st[s.n - 1] === FOUND && near(s, spotOf(w, s.n - 1), R.reach + R.slack) ? s.n : 0; me.t = now;
    }
    if (prev && s.h > prev.h && now >= me.hit) {
      me.hit = now + R.hitMs; w.hp = Math.max(0, w.hp - 1);
      if (!w.hp) { w.over = now; w.won = 0; w.bots = []; }
    }
    return w;
  },
};

// The Firm's sweeps fall in the same places for everyone, read off the round clock.
// -> [{ id, x, z, k (0..1 while warning), hit }]
export function sweepsAt(w, ms) {
  const out = [], first = 10000;
  if (ms < first) return out;
  const n = Math.floor((ms - first) / R.sweepEveryMs), t = ms - first - n * R.sweepEveryMs;
  if (t > R.sweepWarnMs + 700) return out;
  const many = Math.min(6, 3 + Math.floor(n / 3));
  for (let j = 0; j < many; j++) {
    const i = Math.floor(hash(w.seed * 31 + w.r, n, j) * R.nodes), [x, z] = spotOf(w, i), a = hash(w.r, n, j + 20) * 6.283, d = j % 2 ? 3 + hash(n, j, w.seed) * 6 : 0;
    out.push({ id: n * 8 + j, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, k: Math.min(1, t / R.sweepWarnMs), hit: t >= R.sweepWarnMs });
  }
  return out;
}
