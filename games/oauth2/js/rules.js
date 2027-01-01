// Referee for the shared plaza. The same module runs in the browser (offline,
// or alone with bots) and on the realtime hub. It owns seats, the contested
// VIP errand, the plaza meter and festival, raids on the vaults, and relays
// assists. Each browser simulates its own valet. No imports, no I/O.

export const R = {
  seats: 4,
  shiftMs: 180000,
  maxScore: 200000,
  scorePerSec: 900,      // ceiling on how fast a reported score may climb
  scoreSlack: 6000,
  vipFirstMs: 12000, vipEveryMs: 26000, vipStayMs: 22000, vipHoldMs: 75000,
  raidFirstMs: 40000, raidEveryMs: 55000, raidWalkMs: 9000, raidHoldMs: 9000, raidGapMs: 900,
  festMs: 15000,
  goalBase: 3, goalPer: 2,
  doneGapMs: 2500,
  helpGapMs: 300,
  maxOps: 4,
  logLen: 10,
  errands: [17, 32],     // two-scope errands reserved for VIPs (checked by tests)
  owners: 26, moods: 3, vipSpots: 3,
};

export const OP = { DONE: 1, CLAIM: 2, DROP: 3, BONK: 4, HELP: 5, START: 6 };
export const EV = { CLAIMED: 1, FEST: 2, RAID: 3, REPELLED: 4, BREACHED: 5, HELP: 6, BONK: 7, VIPDONE: 8 };

// Raider lanes: from the hedges to a vault door. [x0, y0, x1, y1, vault]
export const LANES = [
  [560, 880, 610, 712, 0], [470, 520, 560, 610, 0], [760, 880, 850, 800, 1], [1000, 880, 930, 790, 1],
  [1060, 510, 1130, 600, 2], [1250, 880, 1180, 712, 2], [1560, 600, 1440, 700, 3], [1540, 880, 1450, 790, 3],
];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
function rnd(w) {
  w.rs = (w.rs + 0x6d2b79f5) >>> 0;
  let t = w.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Wire state. Everything is a bounded integer.
//  m: [x, y, phase, flags, facing, look, carry, who, ttl]
//  s: score   r: shift number   n: number of the last op in q   q: ops
//  f: up to two owned foes, 5 ints each [id, kind, mode, x, y]
export const M_MAX = [1600, 900, 6, 255, 15, 7, 2047, 31, 100];
const F_MAX = [65535, 3, 15, 1600, 900];
const KEYS = ['m', 's', 'r', 'n', 'q', 'f'];

export function validOp(o) {
  if (!Array.isArray(o) || o.length !== 3 || !o.every(n => int(n, 0, 1e9))) return false;
  return int(o[0], 1, 6);
}
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  const keys = Object.keys(s);
  if (keys.length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  const { m, q, f } = s;
  if (!Array.isArray(m) || m.length !== M_MAX.length || !m.every((n, i) => int(n, 0, M_MAX[i]))) return false;
  if (!int(s.s, 0, R.maxScore) || !int(s.r, 0, 1e6) || !int(s.n, 0, 1e9)) return false;
  if (!Array.isArray(q) || q.length > R.maxOps || q.length > s.n || !q.every(validOp)) return false;
  if (!Array.isArray(f) || f.length > 10 || f.length % 5 || !f.every((n, i) => int(n, 0, F_MAX[i % 5]))) return false;
  return !prev || (s.n >= prev.n && s.r >= prev.r);
}

export function initial(seed = 1) {
  return { rs: seed >>> 0, t0: 0, p: [], vip: null, vn: 0, vAt: 0, raid: null, rn: 0, rAt: 0, meter: 0, goal: R.goalBase + R.goalPer, fest: 0, fests: 0, log: [], en: 0, quiet: 0 };
}

const live = w => w.p.filter(p => p.on);
const goalFor = w => R.goalBase + R.goalPer * Math.max(1, live(w).length);
function log(w, k, a = 0, b = 0, c = 0) {
  w.log.push([++w.en, k, a, b, c]);
  if (w.log.length > R.logLen) w.log.shift();
}
export const seatOf = (w, id) => w.p.find(p => p.id === id);

function begin(w, now) {
  if (w.t0) return;
  w.t0 = now; w.vAt = now + R.vipFirstMs; w.rAt = now + R.raidFirstMs;
}

export function join(w, id, now) {
  begin(w, now);
  let p = seatOf(w, id);
  if (p) { p.on = 1; return p; }
  if (w.p.length >= R.seats) return null;
  let c = 0; while (w.p.some(o => o.c === c)) c++;
  p = { id, c, on: 1, s: 0, j: 0, r: 0, n: 0, at: now, dAt: 0, hAt: 0, k: 0, a: 0 };
  w.p.push(p);
  w.goal = Math.max(goalFor(w), w.meter + 1);
  return p;
}
export function part(w, id, now) {
  w.p = w.p.filter(p => p.id !== id);
  if (w.vip && w.vip.by === id) { w.vip = null; w.vAt = now + 5000; }
  w.goal = Math.max(goalFor(w), Math.min(w.goal, w.meter + 1));
}
export function presence(w, seats, now) {
  begin(w, now);
  const before = live(w).length;
  for (const p of [...w.p]) if (!seats.some(s => s.seatId === p.id)) part(w, p.id, now);
  for (const s of seats) { const p = seatOf(w, s.seatId) ?? join(w, s.seatId, now); if (p) p.on = s.online ? 1 : 0; }
  // A lone visitor plays against local bots; the shared clock starts with company.
  const after = live(w).length;
  if (before >= 2 && after < 2) w.quiet = now;
  if (before < 2 && after >= 2 && (!w.quiet || now - w.quiet > 4000))
    Object.assign(w, { vip: null, raid: null, meter: 0, fest: 0, goal: goalFor(w), vAt: now + R.vipFirstMs, rAt: now + R.raidFirstMs });
}

function charge(w, n, now) {
  if (w.fest > now) return;
  w.meter = Math.max(0, w.meter + n);
  if (w.meter >= w.goal) {
    w.meter = 0; w.fest = now + R.festMs; w.fests++; w.goal = goalFor(w);
    w.rAt = Math.max(w.rAt, w.fest + 8000);
    log(w, EV.FEST, w.fests);
  }
}

// Where raider i is at `now`. Raiders march in, then squat at the vault.
export function raiderAt(raid, i, now) {
  const L = LANES[raid.l[i]], t = now - raid.t - i * R.raidGapMs;
  const u = Math.max(0, Math.min(1, t / R.raidWalkMs));
  const wob = u < 1 ? Math.sin(t / 300 + i) * 14 : Math.sin(t / 200 + i) * 4;
  return { x: L[0] + (L[2] - L[0]) * u + wob, y: L[1] + (L[3] - L[1]) * u, u, t, vault: L[4], out: t >= 0 };
}
export const raidEnd = raid => raid.t + (raid.l.length - 1) * R.raidGapMs + R.raidWalkMs + R.raidHoldMs;

export function startRaid(w, now) {
  const n = Math.min(8, 2 + 2 * Math.max(1, live(w).length));
  const order = LANES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd(w) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  w.raid = { id: ++w.rn, t: now + 1500, l: order.slice(0, n), by: Array(n).fill(0) };
  log(w, EV.RAID, w.raid.id, n);
}
export function spawnVip(w, now) {
  const [a, b] = R.errands;
  w.vip = { id: ++w.vn, e: a + Math.floor(rnd(w) * (b - a + 1)), who: Math.floor(rnd(w) * R.owners), mood: Math.floor(rnd(w) * R.moods), spot: Math.floor(rnd(w) * R.vipSpots), by: 0, until: now + R.vipStayMs };
}

export function tick(w, now) {
  if (!w.t0) return false;
  let ch = false;
  if (w.fest && now >= w.fest) { w.fest = 0; ch = true; }
  if (w.vip && now >= w.vip.until) { w.vip = null; w.vAt = now + (R.vipEveryMs >> 1); ch = true; }
  if (!w.vip && now >= w.vAt && live(w).length) { spawnVip(w, now); ch = true; }
  if (w.raid && now >= raidEnd(w.raid)) {
    const got = w.raid.by.filter(b => !b).length;
    log(w, EV.BREACHED, w.raid.id, got);
    w.raid = null; w.rAt = now + R.raidEveryMs;
    if (w.fest <= now) w.meter = Math.max(0, w.meter - got);
    ch = true;
  }
  if (!w.raid && now >= w.rAt && live(w).length) {
    if (w.fest > now) w.rAt = w.fest + 8000; else { startRaid(w, now); ch = true; }
  }
  return ch;
}

export function act(w, p, [op, a, b], now) {
  switch (op) {
    case OP.START:
      p.s = 0; p.j = 0; p.k = 0; p.a = 0; p.at = now - Math.min(a, R.shiftMs); p.dAt = 0;
      if (w.vip?.by === p.id) { w.vip = null; w.vAt = now + 5000; }
      return;
    case OP.DONE:
      if (p.dAt && now - p.dAt < R.doneGapMs) return;
      p.dAt = now; p.j = Math.min(999, p.j + 1);
      if (a && w.vip && w.vip.id === a && w.vip.by === p.id) { w.vip = null; w.vAt = now + R.vipEveryMs; log(w, EV.VIPDONE, p.id, a); charge(w, 2, now); }
      else charge(w, 1, now);
      return;
    case OP.CLAIM:
      if (w.vip && w.vip.id === a && !w.vip.by) { w.vip.by = p.id; w.vip.until = now + R.vipHoldMs; log(w, EV.CLAIMED, p.id, a); }
      return;
    case OP.DROP:
      if (w.vip && w.vip.id === a && w.vip.by === p.id) { w.vip.by = 0; w.vip.until = now + 10000; }
      return;
    case OP.BONK: {
      const r = w.raid;
      if (!r || r.id !== a || b >= r.l.length || r.by[b]) return;
      if (now - r.t - b * R.raidGapMs < -500) return;
      r.by[b] = p.id; p.k = Math.min(999, p.k + 1);
      log(w, EV.BONK, p.id, r.id, b);
      if (r.by.every(Boolean)) { log(w, EV.REPELLED, r.id, r.l.length); w.raid = null; w.rAt = now + R.raidEveryMs; charge(w, 2, now); }
      return;
    }
    case OP.HELP: {
      const o = seatOf(w, a);
      if (!o || o === p || now - p.hAt < R.helpGapMs) return;
      p.hAt = now; p.a = Math.min(999, p.a + 1);
      log(w, EV.HELP, p.id, a, b);
      return;
    }
  }
}

export function apply(w, p, n, q, now) {
  const first = n - q.length + 1;
  for (let i = 0; i < q.length; i++) if (first + i > p.n) { p.n = first + i; act(w, p, q[i], now); }
  if (n > p.n) p.n = n;
}
export function report(w, p, score, now) {
  const cap = Math.min(R.maxScore, R.scoreSlack + (Math.max(0, now - p.at) / 1000) * R.scorePerSec);
  p.s = Math.min(score, Math.floor(cap));
}

export function reduce(w, s, prev, { seatId, now }) {
  const p = seatOf(w, seatId);
  if (!p) return w;
  tick(w, now);
  apply(w, p, s.n, s.q, now);
  p.r = s.r;
  report(w, p, s.s, now);
  return w;
}
