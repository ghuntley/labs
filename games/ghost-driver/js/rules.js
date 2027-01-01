// Shared pursuit rules. The hub and offline play run this same file.
// No imports: packages/realtime.nix ships it alone.

export const R = {
  seats: 6,
  fill: 4,
  heatMs: 120_000,
  countMs: 3_000,
  podiumMs: 9_000,
  graceMs: 1_200,
  packMps: 72,
  backM: 30,
  aheadM: 60,
  relics: 20,
  relicFirstMs: 6_000,
  relicGapMs: 5_500,
  relicScore: 800,
  relicSlackMs: 2_500,
  enforcers: 4,
  enforcerFirstMs: 16_000,
  enforcerGapMs: 26_000,
  enforcerLifeMs: 20_000,
  enforcerHpPer: 2,
  enforcerHit: 400,
  enforcerKill: 2500,
  enforcerAssist: 1000,
  hitGapMs: 700,
  dreadMax: 100,
  dreadPerSec: 9,
  dreadSlack: 30,
  possessMs: 10_000,
  possessCoolMs: 8_000,
  coverScore: 600,
  coverGapMs: 10_000,
  maxScore: 400_000,
  scorePerSec: 4_000,
  scoreSlack: 3_000,
  maxRows: 12,
  maxCmds: 4,
  maxDread: 30,
};

export const OP = { CLAIM: 1, RELIC: 2, HIT: 3, DREAD: 4, COVER: 5 };
export const FLAG = { SURGE: 1, VANISH: 2, DOWN: 4, THREAT: 8, BRAKE: 16, DRIFT: 32, HURT: 64, DRAFT: 128 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(a, b = 0, c = 0) {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export const hashf = (a, b, c) => hash(a, b, c) / 4294967296;

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;

// Where along the road the pack is at a given heat time.
export const anchorAt = ms => Math.max(0, ms) / 1000 * R.packMps;
// Each heat starts in a different stretch of coast.
export const heatChapter = seed => hash(seed, 77) % 4;

export function relic(seed, i) {
  const ms = R.relicFirstMs + i * R.relicGapMs + Math.floor(hashf(seed, i, 1) * 1500);
  const lane = hash(seed, i, 2) % 4;
  return { i, ms, s: anchorAt(ms), x: (lane - 1.5) * 4 };
}
export function enforcer(seed, i) {
  const ms = R.enforcerFirstMs + i * R.enforcerGapMs;
  return { i, ms, end: ms + R.enforcerLifeMs, phase: hashf(seed, i, 3) * 6.283 };
}
// The Enforcer weaves ahead of the pack on a path every client can compute.
export function enforcerPose(seed, i, ms) {
  const e = enforcer(seed, i), t = (ms - e.ms) / 1000;
  const enter = Math.max(0, 1 - t / 2.5), leave = Math.max(0, (ms - (e.end - 2000)) / 2000);
  return { off: 18 + enter * enter * 160 + leave * leave * 200, x: Math.sin(t * 0.55 + e.phase) * 5 };
}

// Wire state: h heat, o offset dm, x lateral cm, v speed dm/s, f flags,
// s score, k look, c cops chasing this driver [dx, ds, kind]*, n command
// counter, q commands.
const KEYS = ['h', 'o', 'x', 'v', 'f', 's', 'k', 'c', 'n', 'q'];
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.h, 0, 1e9) || !int(s.o, -1000, 2000) || !int(s.x, -1500, 1500) || !int(s.v, 0, 3000) ||
      !int(s.f, 0, 255) || !int(s.s, 0, R.maxScore) || !int(s.k, 0, 15) || !int(s.n, 0, 1e9)) return false;
  if (!Array.isArray(s.c) || s.c.length > 6 || s.c.length % 3) return false;
  for (let i = 0; i < s.c.length; i += 3) if (!int(s.c[i], -150, 150) || !int(s.c[i + 1], -200, 400) || !int(s.c[i + 2], 0, 7)) return false;
  if (!Array.isArray(s.q) || s.q.length > R.maxCmds) return false;
  for (const c of s.q) {
    if (!Array.isArray(c) || c.length !== 3 || !int(c[0], 1, 5) || !int(c[1], -100, 2 ** 32) || !int(c[2], -10_000, 1e9)) return false;
  }
  if (prev && s.n < prev.n) return false;
  return s.n >= s.q.length;
}

export function initial(seed) {
  return { h: 0, seed: seed >>> 0, t0: 0, end: 0, next: 0, done: 0, fresh: 1, seats: [], rows: [], rel: [], enf: [],
    dread: 0, poss: 0, cool: 0, crowns: [], log: [], ln: 0 };
}

function open(w, seed, t0) {
  w.h += 1; w.seed = seed >>> 0; w.t0 = t0; w.end = t0 + R.heatMs; w.next = w.end + R.podiumMs; w.done = 0;
  w.rows = []; w.rel = Array(R.relics).fill(0);
  w.enf = Array.from({ length: R.enforcers }, () => ({ hp: 0, max: 0, by: [], dead: 0 }));
  w.dread = 0; w.poss = 0; w.cool = 0; w.log = [];
}

function note(w, kind, a, b = 0, c = 0) {
  w.log.push([++w.ln, kind, a, b, c]);
  if (w.log.length > 8) w.log.shift();
}
export const NOTE = { RELIC: 1, KILL: 2, POSSESS: 3, COVER: 4, HIT: 5 };

function row(w, id, now) {
  let r = w.rows.find(r => r.id === id);
  if (!r && w.rows.length >= R.maxRows) {
    // make room by dropping the weakest driver who has left
    const gone = w.rows.filter(q => !w.seats.includes(q.id)).sort((a, b) => total(a) - total(b))[0];
    if (gone) w.rows.splice(w.rows.indexOf(gone), 1);
  }
  if (!r && w.rows.length < R.maxRows) {
    r = { id, s: 0, b: 0, k: 0, j: Math.max(0, now - w.t0), d: R.dreadSlack, dt: now, ht: 0, ct: 0, kills: 0, cov: 0, rel: 0 };
    w.rows.push(r);
  }
  return r;
}
export const total = r => Math.min(R.maxScore, r.s + r.b);
export const enforcerHp = w => 2 + R.enforcerHpPer * Math.max(1, Math.min(4, w.seats.filter(s => s > 0).length)) + (w.seats.some(s => s < 0) ? 2 : 0);

export function presence(w, seats, now) {
  w.seats = seats.filter(s => s.online).map(s => s.seatId);
  w.crowns = w.crowns.filter(c => seats.some(s => s.seatId === c.id));
  if (!w.h) { open(w, w.seed, now + R.countMs); return; }
  if (seats.length > 1) w.fresh = 0;
  const seated = id => seats.some(s => s.seatId === id);
  if (w.rows.length && !w.rows.some(r => seated(r.id)) && now > w.t0) { open(w, hash(w.seed, w.h), now + R.countMs); w.fresh = seats.length === 1 ? 1 : 0; }
  else if (now > w.end - 10_000) w.next = Math.min(w.next, Math.max(now, w.end + 4_000));
}

function close(w) {
  w.done = 1; w.fresh = 0;
  w.rows.sort((a, b) => total(b) - total(a) || a.id - b.id);
  const top = w.rows[0];
  if (top && total(top) > 0 && w.rows.length > 1) {
    const c = w.crowns.find(c => c.id === top.id);
    if (c) c.n = Math.min(999, c.n + 1); else if (w.crowns.length < 8) w.crowns.push({ id: top.id, n: 1 });
  }
}

export function tick(w, now) {
  if (!w.h) return false;
  if (!w.done && now >= w.end + R.graceMs) { close(w); return true; }
  if (w.done && now >= w.next) { open(w, hash(w.seed, w.h, 9), now + R.countMs); return true; }
  return false;
}

function addDread(w, r, amount, now) {
  r.d = Math.min(R.dreadSlack * 2, r.d + (now - r.dt) / 1000 * R.dreadPerSec); r.dt = now;
  const a = Math.max(0, Math.min(amount, R.maxDread, Math.floor(r.d)));
  r.d -= a;
  if (now < w.poss || now < w.cool) return;
  // Bigger packs need a little more from each other, not proportionally more.
  const scale = 1 / (1 + 0.35 * Math.max(0, w.seats.length - 1));
  w.dread = Math.min(R.dreadMax, Math.round((w.dread + a * scale) * 10) / 10);
  if (w.dread >= R.dreadMax) {
    w.dread = 0; w.poss = now + R.possessMs; w.cool = w.poss + R.possessCoolMs;
    note(w, NOTE.POSSESS, r.id);
  }
}

export function act(w, id, cmd, now) {
  const [op, a, b] = cmd;
  if (op === OP.CLAIM) {
    if (w.fresh && !w.rows.length && int(a, 0, 2 ** 32 - 1)) {
      w.fresh = 0; w.h -= 1;
      open(w, a, now - Math.max(-R.countMs, Math.min(b, R.heatMs - 30_000)));
    }
    return;
  }
  const ms = now - w.t0;
  if (w.done || ms < -500 || ms > R.heatMs + R.graceMs) return;
  const r = row(w, id, now);
  if (!r) return;
  w.fresh = 0;
  if (op === OP.RELIC) {
    if (!int(a, 0, R.relics - 1) || w.rel[a]) return;
    if (Math.abs(ms - relic(w.seed, a).ms) > R.relicSlackMs) return;
    w.rel[a] = id; r.b += R.relicScore; r.rel++;
    note(w, NOTE.RELIC, id, a);
  } else if (op === OP.HIT) {
    if (!int(a, 0, R.enforcers - 1)) return;
    const e = enforcer(w.seed, a), E = w.enf[a];
    if (E.dead || ms < e.ms - 500 || ms > e.end + 1500 || now - r.ht < R.hitGapMs) return;
    r.ht = now;
    if (!E.max) E.max = E.hp = enforcerHp(w);
    E.hp -= 1; r.b += R.enforcerHit;
    if (!E.by.includes(id) && E.by.length < 8) E.by.push(id);
    note(w, NOTE.HIT, id, a);
    if (E.hp <= 0) {
      E.dead = id; r.b += R.enforcerKill; r.kills++;
      for (const o of E.by) if (o !== id) { const q = w.rows.find(q => q.id === o); if (q) q.b += R.enforcerAssist; }
      note(w, NOTE.KILL, id, a);
      addDread(w, r, 20, now);
    }
  } else if (op === OP.DREAD) {
    if (int(a, 1, R.maxDread)) addDread(w, r, a, now);
  } else if (op === OP.COVER) {
    if (a === id || now - r.ct < R.coverGapMs) return;
    const q = w.rows.find(q => q.id === a);
    if (!q) return;
    r.ct = now; r.b += R.coverScore; r.cov++;
    note(w, NOTE.COVER, id, a);
    addDread(w, r, 8, now);
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  const done = prev ? prev.n : 0;
  const first = s.n - s.q.length;
  for (let i = 0; i < s.q.length; i++) {
    if (first + i < done) continue;
    const c = s.q[i];
    if (c[0] === OP.CLAIM || s.h === w.h) act(w, seatId, c, now);
  }
  if (s.h !== w.h || w.done) return w;
  const ms = now - w.t0;
  if (ms < -500) return w;
  const r = row(w, seatId, now);
  if (!r) return w;
  w.fresh = 0;
  const cap = R.scoreSlack + Math.max(0, Math.min(ms, R.heatMs) - r.j) / 1000 * R.scorePerSec;
  r.s = Math.max(r.s, Math.min(s.s, Math.floor(cap)));
  r.k = s.k;
  return w;
}
