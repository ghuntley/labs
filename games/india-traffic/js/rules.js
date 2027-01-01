// Shared street-event rules. The realtime hub and offline play run this same file,
// so it imports nothing and trusts no client number beyond a bounded nudge.

export const MODE = 'city-v1';
export const MAX_SEATS = 8;
export const LIMIT_CM = 45000;
export const KIND = { MANGO: 0, CHASE: 1, RACE: 2 };
export const PHASE = { WAIT: 0, LIVE: 1, DONE: 2 };
export const OP = { GRAB: 1, HIT: 2, GATE: 3 };

export const EV = {
  firstWaitMs: 12000, waitMs: 25000, doneMs: 9000, meetWaitMs: 10000,
  liveMs: [100000, 110000, 100000],
  mangoes: 24, mangoGoal: 14, grabM: 16,
  chaseHpBase: 50, chaseHpPerSeat: 22, hitM: 40, hitGapMs: 350, hitMax: 4, chaseMps: 13,
  gates: 8, gateM: 22, gateGapMs: 1500, raceGraceMs: 20000, raceJoinMs: 45000,
};

// Closed loops along road centrelines, in metres [x, z].
export const LOOPS = [
  { name: 'Bazaar Loop', pts: [[-112, 0], [-112, 108], [-112, 214], [0, 214], [118, 214], [118, 108], [118, 0], [30, 0], [19, 6], [13, 14], [0, 19], [-13, 14], [-19, 6], [-30, 0]] },
  { name: 'Sea Face Dash', pts: [[-330, 108], [-330, 0], [-330, -104], [-330, -212], [-222, -212], [-112, -212], [-112, -104], [-112, 0], [-112, 108], [-222, 108]] },
  { name: 'Station Circuit', pts: [[118, -104], [226, -104], [334, -104], [334, 0], [334, 108], [226, 108], [118, 108], [118, 0]] },
  { name: 'Cyber Chowk Run', pts: [[0, -104], [0, -212], [0, -318], [118, -318], [334, -318], [334, -212], [334, -104], [226, -104], [118, -104]] },
  { name: 'Transport Nagar Haul', pts: [[0, 108], [0, 214], [0, 322], [118, 322], [226, 322], [334, 322], [334, 214], [334, 108], [226, 108], [118, 108]] },
  { name: 'Fort & Maidan', pts: [[-330, 108], [-222, 108], [-112, 108], [-112, 214], [-112, 322], [-222, 322], [-330, 322], [-330, 214]] },
];
for (const L of LOOPS) {
  L.cum = [0];
  for (let i = 0; i < L.pts.length; i++) {
    const a = L.pts[i], b = L.pts[(i + 1) % L.pts.length];
    L.cum.push(L.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  L.len = L.cum[L.pts.length];
  L.cx = L.pts.reduce((s, p) => s + p[0], 0) / L.pts.length;
  L.cz = L.pts.reduce((s, p) => s + p[1], 0) / L.pts.length;
}

export function along(loop, d) {
  const L = LOOPS[loop];
  d = ((d % L.len) + L.len) % L.len;
  let i = 0;
  while (i < L.pts.length - 1 && L.cum[i + 1] < d) i++;
  const a = L.pts[i], b = L.pts[(i + 1) % L.pts.length], seg = L.cum[i + 1] - L.cum[i], t = (d - L.cum[i]) / seg;
  const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx, dz };
}

function mix(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function mangoAt(w, i) {
  const L = LOOPS[w.loop];
  const p = along(w.loop, ((i + 0.15 + mix(w.seed, w.ev * 64 + i) * 0.7) / EV.mangoes) * L.len);
  const off = (mix(w.seed + 7, w.ev * 64 + i) - 0.5) * 7;
  return { x: p.x + p.dz * off, z: p.z - p.dx * off };
}
export function gateAt(w, i) {
  const L = LOOPS[w.loop];
  // gate 0 is the start line; the lap ends back where it began
  return along(w.loop, w.d0 + (i / EV.gates) * L.len);
}
export function chaseDist(w, now) {
  const t = Math.max(0, now - w.t0);
  return w.d0 + (t / 1000) * w.mps;
}
export function chaseAt(w, now) { return along(w.loop, chaseDist(w, now)); }

// ------------------------------------------------------------------ state
/** `min` is how many drivers must be present before the hub runs events. */
export function initial(seed = 1, min = 1) {
  return { seed: seed >>> 0, min, idle: min > 1, ev: 0, kind: 0, loop: 0, phase: PHASE.WAIT, start: 0, end: 0, stop: 0,
    goal: 0, prog: 0, won: false, taken: [], d0: 0, t0: 0, mps: 0, first: 0,
    seats: [], board: [], crew: 0 };
}

function seat(w, id) { return w.seats.find((s) => s.id === id); }
function row(w, id) {
  let r = w.board.find((b) => b.id === id);
  if (!r && w.board.length < 16) { r = { id, pts: 0, at: 0, fin: 0 }; w.board.push(r); }
  return r;
}
const present = (w) => w.seats.filter((s) => s.on);

export function presence(w, seats, now) {
  w.seats = seats.slice(0, MAX_SEATS).map(({ seatId, online }) => {
    const s = seat(w, seatId) || { id: seatId, x: 0, z: 0, seen: false };
    s.on = !!online; return s;
  });
  if (!w.start) schedule(w, now, EV.firstWaitMs);
  // a lone driver plays with a local crew; company wakes the shared calendar
  if (w.idle && present(w).length >= w.min) { w.idle = false; schedule(w, now, EV.meetWaitMs); w.fresh = true; }
}

/** Move the waiting event near the given point and set its countdown. */
export function reschedule(w, now, wait, kind) {
  if (w.phase !== PHASE.WAIT) return;
  w.ev--; schedule(w, now, wait, kind);
}

function schedule(w, now, wait, kind) {
  w.ev++;
  w.kind = kind ?? (w.ev - 1 + (w.seed % 3)) % 3;
  // Hold the event near the crowd, without repeating the last loop.
  const here = present(w).filter((s) => s.seen);
  let best = Math.floor(mix(w.seed, w.ev) * LOOPS.length);
  if (here.length) {
    const cx = here.reduce((a, s) => a + s.x, 0) / here.length, cz = here.reduce((a, s) => a + s.z, 0) / here.length;
    let bd = Infinity;
    LOOPS.forEach((L, i) => {
      if (i === w.loop && w.ev > 1) return;
      const d = Math.min(...L.pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) + Math.hypot(L.cx - cx, L.cz - cz) * 0.5 + mix(w.seed, w.ev * 8 + i) * 60;
      if (d < bd) { bd = d; best = i; }
    });
  }
  w.loop = best;
  w.fresh = false; w.phase = PHASE.WAIT; w.start = now + wait; w.end = w.start + EV.liveMs[w.kind]; w.stop = 0;
  w.prog = 0; w.won = false; w.board = []; w.first = 0; w.taken = [];
  const L = LOOPS[best];
  // begin at the loop vertex nearest the players
  let k = 0;
  if (here.length) {
    let bd = Infinity;
    L.pts.forEach((p, i) => { const d = Math.hypot(p[0] - here[0].x, p[1] - here[0].z); if (d < bd && Math.hypot(p[0], p[1]) > 40) { bd = d; k = i; } });
  }
  w.d0 = Math.round(L.cum[k] + 30); w.t0 = w.start; w.mps = 0;
  w.goal = w.kind === KIND.MANGO ? EV.mangoGoal : w.kind === KIND.RACE ? EV.gates : EV.chaseHpBase;
  if (w.kind === KIND.MANGO) w.taken = Array(EV.mangoes).fill(0);
}

function begin(w, now) {
  w.phase = PHASE.LIVE;
  const n = Math.max(1, present(w).length);
  if (w.kind === KIND.CHASE) { w.goal = EV.chaseHpBase + EV.chaseHpPerSeat * (n - 1); w.mps = EV.chaseMps; w.t0 = now; }
  if (w.kind === KIND.MANGO) w.goal = Math.min(EV.mangoes - 4, EV.mangoGoal + (n - 1) * 2);
}
function finish(w, now, won) {
  if (w.kind === KIND.CHASE) { w.d0 = chaseDist(w, now); w.t0 = now; w.mps = 0; }
  w.phase = PHASE.DONE; w.won = won; w.stop = now; w.end = now + EV.doneMs;
  if (won) w.crew = Math.min(9999, w.crew + 1);
}

export function tick(w, now) {
  if (!w.start || w.idle) return false;
  const alone = present(w).length < w.min;
  if (w.phase === PHASE.WAIT && now >= w.start) {
    if (alone) { w.idle = true; return true; }
    begin(w, now); return true;
  }
  // nobody came to the start line: move on
  if (w.phase === PHASE.LIVE && w.kind === KIND.RACE && !w.board.length && now - w.start > EV.raceJoinMs) { finish(w, now, false); return true; }
  if (w.phase === PHASE.LIVE && now >= w.end) { finish(w, now, w.kind === KIND.RACE ? w.first > 0 : w.prog >= w.goal); return true; }
  if (w.phase === PHASE.DONE && now >= w.end) { schedule(w, now, EV.waitMs); w.idle = alone; return true; }
  return false;
}

const near = (x, z, p, m) => (x - p.x) ** 2 + (z - p.z) ** 2 <= m * m;

/** Apply one operation for a seat standing at x, z (metres). */
export function act(w, id, op, x, z, now) {
  const [code, ev, arg] = op;
  if (ev !== w.ev % 1000 || w.phase !== PHASE.LIVE) return false;
  if (code === OP.GRAB && w.kind === KIND.MANGO) {
    if (arg >= EV.mangoes || w.taken[arg] || !near(x, z, mangoAt(w, arg), EV.grabM)) return false;
    const r = row(w, id); if (!r) return false;
    w.taken[arg] = id; r.pts++; w.prog++;
    if (w.prog >= w.goal) w.won = true;
    if (w.prog >= EV.mangoes) finish(w, now, true);
    return true;
  }
  if (code === OP.HIT && w.kind === KIND.CHASE) {
    if (arg < 1 || arg > EV.hitMax || !near(x, z, chaseAt(w, now), EV.hitM)) return false;
    const r = row(w, id); if (!r || now - r.at < EV.hitGapMs) return false;
    r.at = now;
    const dmg = Math.min(arg, w.goal - w.prog);
    r.pts += dmg; w.prog += dmg;
    // every solid hit costs the truck some pace
    w.d0 = Math.round(chaseDist(w, now) * 100) / 100; w.t0 = now;
    w.mps = Math.round(EV.chaseMps * (1 - 0.35 * (w.prog / w.goal)) * 100) / 100;
    if (w.prog >= w.goal) finish(w, now, true);
    return true;
  }
  if (code === OP.GATE && w.kind === KIND.RACE) {
    const r0 = w.board.find((b) => b.id === id);
    const next = r0 ? r0.pts + 1 : 0;
    if (arg !== next || arg > EV.gates || (r0 && (r0.fin || now - r0.at < EV.gateGapMs))) return false;
    if (!near(x, z, gateAt(w, arg), EV.gateM)) return false;
    const r = row(w, id); if (!r) return false;
    r.pts = arg; r.at = now; w.prog = Math.max(w.prog, arg);
    if (arg === EV.gates) {
      r.fin = w.board.filter((b) => b.fin).length + 1;
      if (!w.first) { w.first = id; w.end = Math.min(w.end, now + EV.raceGraceMs); }
      if (present(w).every((s) => w.board.some((b) => b.id === s.id && b.fin))) finish(w, now, true);
    }
    return true;
  }
  return false;
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = seat(w, seatId);
  const x = s.p[0] / 100, z = s.p[1] / 100;
  if (me) {
    const fresh = !me.seen;
    me.x = Math.round(x); me.z = Math.round(z); me.seen = true;
    // the opening event is placed once somebody has actually arrived
    if (fresh && w.phase === PHASE.WAIT && !w.idle && (w.fresh || (w.ev === 1 && present(w).filter((q) => q.seen).length === 1))) reschedule(w, w.start, 0);
  }
  const done = prev ? prev.n : 0, fresh = s.n - done;
  for (let i = Math.max(0, s.o.length - fresh); i < s.o.length; i++) act(w, seatId, s.o[i], x, z, now);
  return w;
}

/** Rupees owed to a seat when an event closes. */
export function payout(w, id) {
  const r = w.board.find((b) => b.id === id);
  if (!r) return 0;
  if (w.kind === KIND.MANGO) return r.pts * 40 + (w.won ? 500 : 0);
  if (w.kind === KIND.CHASE) return r.pts * 12 + (w.won ? 700 : 0);
  if (r.fin) return [1200, 800, 600][r.fin - 1] || 400;
  return r.pts * 40;
}

// ------------------------------------------------------------------ wire format
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['p', 'v', 'c', 'h', 'f', 'r', 'n', 'o'];
export const MAX_OPS = 4;
export function validState(s, prev) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every((k) => Object.hasOwn(s, k))) return false;
  const p = s.p;
  if (!Array.isArray(p) || p.length !== 5 || !int(p[0], -LIMIT_CM, LIMIT_CM) || !int(p[1], -LIMIT_CM, LIMIT_CM) || !int(p[2], 0, 5000) || !int(p[3], -3142, 3142) || !int(p[4], -2000, 7000)) return false;
  if (!int(s.v, 0, 15) || !int(s.c, 0, 63) || !int(s.h, 0, 5) || !int(s.f, 0, 255) || !int(s.r, 0, 1e9)) return false;
  if (!Array.isArray(s.o) || s.o.length > MAX_OPS) return false;
  const base = prev ? prev.n : 0;
  if (!int(s.n, base, base + s.o.length) || s.n > 1e9) return false;
  return s.o.every((o) => Array.isArray(o) && o.length === 3 && int(o[0], 1, 3) && int(o[1], 0, 999) && int(o[2], 0, 63));
}
// Transient: 1 horn, 2 shout, 3 decoy (take a friend's heat), 4 bump, 5 toss
export const MSG = { HORN: 1, SHOUT: 2, DECOY: 3, BUMP: 4, TOSS: 5 };
export function validEvent(e, prev) {
  return !!e && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 4 &&
    int(e.k, 1, 5) && int(e.n, (prev ? prev.n : 0) + 1, 1e9) && int(e.a, 0, 63) && int(e.to, 0, 1e9);
}
