// Roommates referee. The hub runs this for live rooms and the browser runs the
// same code offline with bots. Times are milliseconds, x is 0..1000 across the room.
// Plain JSON state only; every list is bounded.

export const R = {
  seats: 6, roundMs: 90_000, podiumMs: 9_000, countMs: 2_500, graceMs: 1_200,
  maxScore: 150_000, scorePerSec: 900, scoreSlack: 1500, maxRows: 10,
  arriveMs: 800, fuseMs: 3_600, watchMs: 2_200, awayMinMs: 3_500, awayMaxMs: 6_000,
  bonkCdMs: 650, shaveMs: 700, hackCdMs: 6_000, beepCdMs: 250, shoveCdMs: 2_500, immuneMs: 3_000,
  fallMs: 1_500, dropLifeMs: 11_000, maxDrops: 18, maxLog: 10, goldEveryMs: 16_000,
  partyMs: 8_000, hypeBase: 30, hypePerPet: 16, hazardEveryMs: 7_000, venues: 5, maxOps: 4,
};
export const OP = { beep: 1, bonk: 2, claim: 3, shove: 4, hack: 5 };
export const KIND = ['meal', 'cake', 'gold', 'crumb', 'coin'];
// log kinds
export const EV = { fire: 1, steer: 2, arrive: 3, leave: 4, party: 5, shove: 6, poke: 7, gold: 8, shave: 9 };
const K = { meal: 0, cake: 1, gold: 2, crumb: 3, coin: 4 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['r', 'x', 'y', 'f', 's', 'k', 'c', 'o'];

export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.r, 0, 1e9) || !int(s.x, 0, 1000) || !int(s.y, 0, 400) || !int(s.f, 0, 255) || !int(s.s, 0, R.maxScore) || !int(s.k, 0, 4095) || !int(s.c, 0, 1e6)) return false;
  if (!Array.isArray(s.o) || s.o.length > R.maxOps) return false;
  let last = 0;
  for (const op of s.o) {
    if (!Array.isArray(op) || op.length !== 3 || !int(op[0], last + 1, 1e9) || !int(op[1], 1, 5) || !int(op[2], 0, 1e9)) return false;
    if ((op[1] === OP.bonk || op[1] === OP.hack) && op[2] > 4) return false;
    last = op[0];
  }
  return !prev || (s.r >= prev.r && s.c >= prev.c);
}

function rand(w) {
  w.q = (w.q + 0x6d2b79f5) >>> 0;
  let t = w.q;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (w, a, b) => Math.round(a + (b - a) * rand(w));
export const buttonX = i => 140 + i * 180; // matches the wide room closely enough for spawn origins

export function initial(seed) {
  return { q: seed >>> 0, round: 0, venue: (seed >>> 0) % R.venues, start: 0, end: 0, next: 0, done: false,
    rows: [], own: { st: 0, at: 0, cur: -1, by: 0, left: 0, att: 0, need: 2 }, drops: [], log: [], nid: 1, seq: 0,
    hype: 0, goal: R.hypeBase, party: 0, goldAt: 0, hazAt: 0, crumbAt: 0, live: [] };
}
const here = w => w.rows.filter(r => w.live.includes(r.id));
function log(w, kind, a, b, by, now) { w.log.push([++w.seq, kind, a, b, by, now]); if (w.log.length > R.maxLog) w.log.shift(); }

function open(w, now, delay) {
  w.round++; w.venue = (w.venue + (w.round > 1 ? 1 + Math.floor(rand(w) * (R.venues - 1)) : 0)) % R.venues;
  w.start = now + delay; w.end = w.start + R.roundMs; w.next = w.end + R.podiumMs; w.done = false;
  w.rows = w.rows.filter(r => w.live.includes(r.id)).map(r => ({ ...r, s: 0, bonk: 0, hack: 0, imm: 0, sh: 0 }));
  w.own = { st: 0, at: w.start + 2500, cur: -1, by: 0, left: 0, att: 0, need: 2 };
  w.drops = []; w.log = []; w.hype = 0; w.party = 0;
  w.goldAt = w.start + 10_000; w.hazAt = w.start + 12_000; w.crumbAt = w.start + 1500;
  setGoal(w);
}
function setGoal(w) { const n = Math.max(1, w.live.length); w.goal = R.hypeBase + R.hypePerPet * n; w.own.need = Math.min(5, 1 + n); }

export function presence(w, seats, now) {
  w.live = seats.filter(s => s.online).map(s => s.seatId).slice(0, R.seats);
  const held = id => seats.some(s => s.seatId === id);
  if (!w.round) open(w, now, 0);
  else if (!w.rows.some(r => held(r.id)) && now > w.start + 3000) { w.rows = []; open(w, now, 0); }
  else if ((w.done || now > w.end - 10_000) && !w.rows.some(r => w.live.includes(r.id))) open(w, now, R.countMs);
  if (!w.live.includes(w.own.by)) w.own.by = 0;
  setGoal(w);
}

function row(w, id) {
  let r = w.rows.find(r => r.id === id);
  if (!r) {
    if (w.rows.length >= R.maxRows) { const i = w.rows.findIndex(r => !w.live.includes(r.id)); if (i < 0) return null; w.rows.splice(i, 1); }
    r = { id, s: 0, k: 0, x: 500, ack: 0, bonk: 0, hack: 0, beep: 0, imm: 0, sh: 0, c: -1 };
    w.rows.push(r);
  }
  return r;
}

// drop: [id, kind, x0, x1, born, by]
function drop(w, kind, x0, now, delay = 0, spread = 260) {
  if (w.drops.length >= R.maxDrops) { const i = w.drops.findIndex(d => d[5] || d[1] !== K.gold); w.drops.splice(Math.max(0, i), 1); }
  const x1 = Math.max(60, Math.min(940, Math.round(x0 + (rand(w) * 2 - 1) * spread)));
  w.drops.push([w.nid++, kind, Math.round(x0), x1, now + delay, 0]);
}
// Where a drop is: [x 0..1000, height as a share of button height, landed].
export function dropPos(d, now) {
  const t = (now - d[4]) / R.fallMs;
  if (t >= 1) return [d[3], 0, true];
  const k = Math.max(0, t), e = 1 - (1 - k) * (1 - k);
  return [d[2] + (d[3] - d[2]) * e, (1 - k * k) * 0.95 + Math.sin(k * Math.PI) * 0.45 * (1 - k), false];
}

function fire(w, i, by, now, hacked) {
  const n = Math.max(1, w.live.length), x0 = buttonX(i);
  let arg = 0;
  if (i === 0) { const c = hacked ? 2 : 2 + Math.ceil(n / 2); for (let j = 0; j < c; j++) drop(w, K.meal, x0, now, j * 220, 320); }
  else if (i === 1) { const c = hacked ? 1 : 1 + Math.ceil(n / 3); for (let j = 0; j < c; j++) drop(w, K.cake, x0, now, j * 260, 360); }
  else if (i === 2) { arg = rand(w) < 0.5 ? 0 : 1; w.drops = w.drops.filter(d => d[5] || d[1] === K.gold); for (let j = 0; j < (hacked ? 1 : 3); j++) drop(w, K.coin, 200 + j * 300, now, 1800 + j * 150, 80); }
  else if (i === 3) { const c = hacked ? 3 : 3 + n; for (let j = 0; j < c; j++) drop(w, K.coin, x0, now, j * 160, 450); }
  else if (i === 4) {
    // The jab goes looking for the show-off in the lead.
    const others = here(w).filter(r => r.id !== by).sort((a, b) => b.s - a.s || a.id - b.id);
    const tgt = others[0] ?? here(w)[0];
    arg = tgt ? tgt.x : 500;
    drop(w, K.cake, arg, now, 1300, 60);
  }
  log(w, EV.fire, hacked ? i + 10 : i, arg, by, now);
}
function addHype(w, n, now) {
  if (w.party > now) return;
  w.hype = Math.min(w.goal, w.hype + n);
  if (w.hype >= w.goal) {
    w.hype = 0; w.party = now + R.partyMs; log(w, EV.party, 0, 0, 0, now);
    const c = 5 + w.live.length * 2;
    for (let j = 0; j < c && j < 14; j++) drop(w, j % 4 === 0 ? K.cake : j % 2 ? K.coin : K.meal, between(w, 100, 900), now, 300 + j * 380, 120);
  }
}
function arrive(w, now, by) {
  Object.assign(w.own, { st: 1, at: now + R.arriveMs, cur: -1, by: 0, att: 0, left: 1 + (rand(w) < 0.6 ? 1 : 0) });
  log(w, EV.arrive, 0, 0, by, now);
}
function choose(w, now) {
  const weights = [3, 3, 1.6, 2.4, 1.6];
  if (w.own.cur >= 0) weights[w.own.cur] = 0.2;
  let r = rand(w) * weights.reduce((a, b) => a + b), i = 0;
  while (i < 4 && (r -= weights[i]) > 0) i++;
  Object.assign(w.own, { st: 2, at: now + R.fuseMs, cur: i, by: 0, t0: now });
}

export function tick(w, now) {
  if (!w.round) return false;
  let ch = false;
  if (w.done) { if (now >= w.next) { open(w, now, R.countMs); return true; } return false; }
  if (now >= w.end + R.graceMs) { w.done = true; w.rows.sort((a, b) => b.s - a.s || a.id - b.id); w.drops = []; w.own.st = 0; w.own.cur = -1; return true; }
  if (now < w.start || now >= w.end) return false;
  const o = w.own;
  if (now >= o.at) {
    ch = true;
    if (o.st === 0) arrive(w, now, 0);
    else if (o.st === 1) choose(w, now);
    else if (o.st === 2) { fire(w, o.cur, o.by, now, false); if (o.by) addHype(w, 3, now); o.left--; o.st = 3; o.at = now + R.watchMs; }
    else if (o.left > 0) choose(w, now);
    else { Object.assign(o, { st: 0, at: now + between(w, R.awayMinMs, R.awayMaxMs), cur: -1, by: 0, att: 0, rest: now + 1200 }); log(w, EV.leave, 0, 0, 0, now); }
  }
  if (w.party && now >= w.party) { w.party = 0; ch = true; }
  const before = w.drops.length;
  w.drops = w.drops.filter(d => (d[5] ? now - d[6] < 1500 : now - d[4] < R.dropLifeMs + (d[1] === K.gold ? 5000 : 0)));
  if (w.drops.length !== before) ch = true;
  if (now >= w.goldAt) { w.goldAt = now + R.goldEveryMs; const x = between(w, 150, 850); drop(w, K.gold, x, now, 600, 200); log(w, EV.gold, x, 0, 0, now); ch = true; }
  if (now >= w.crumbAt) {
    w.crumbAt = now + Math.round(2600 / Math.sqrt(Math.max(1, w.live.length)));
    if (w.drops.length < 4 + w.live.length) { drop(w, rand(w) < 0.3 ? K.coin : K.crumb, between(w, 80, 920), now, 0, 60); ch = true; }
  }
  if (now >= w.hazAt) {
    w.hazAt = now + R.hazardEveryMs + between(w, -1500, 2000);
    const pets = here(w);
    if (pets.length && w.party < now) {
      const lead = [...pets].sort((a, b) => b.s - a.s)[rand(w) < 0.6 ? 0 : Math.floor(rand(w) * pets.length)];
      log(w, EV.poke, lead.x, pets.length > 2 ? pets[Math.floor(rand(w) * pets.length)].x : -1, 0, now); ch = true;
    }
  }
  return ch;
}

function act(w, r, op, arg, now) {
  const o = w.own;
  switch (op) {
    case OP.beep:
      if (now - r.beep < R.beepCdMs) return; r.beep = now;
      if (o.st === 0) { o.att = Math.min(o.need, o.att + 1); if (o.att >= o.need && now >= (o.rest ?? 0)) arrive(w, now, r.id); }
      return;
    case OP.bonk:
      if (o.st !== 2 || now - r.bonk < R.bonkCdMs) return; r.bonk = now;
      if (o.cur === arg) { o.at = Math.max(now + 150, o.at - R.shaveMs); if (!o.by) o.by = r.id; log(w, EV.shave, arg, 0, r.id, now); }
      else { o.cur = arg; o.by = r.id; o.at = Math.min(Math.max(o.at, now + 900), (o.t0 ?? now) + R.fuseMs + 2500); log(w, EV.steer, arg, 0, r.id, now); addHype(w, 1, now); }
      return;
    case OP.hack:
      if (now - r.hack < R.hackCdMs) return; r.hack = now;
      fire(w, arg, r.id, now, true); return;
    case OP.claim: {
      const d = w.drops.find(d => d[0] === arg);
      if (!d || d[5] || now < d[4] - 200) return;
      const [x] = dropPos(d, now);
      if (Math.abs(x - r.x) > 260) return; // generous: positions arrive at 10 Hz
      d[5] = r.id; d[6] = now;
      if (d[1] === K.gold) addHype(w, 5, now);
      return;
    }
    case OP.shove: {
      const v = w.rows.find(q => q.id === arg);
      if (!v || v === r || !w.live.includes(v.id) || now - r.sh < R.shoveCdMs || now < v.imm || Math.abs(v.x - r.x) > 280) return;
      r.sh = now; v.imm = now + R.immuneMs;
      log(w, EV.shove, v.id, v.x >= r.x ? 1 : 0, r.id, now);
      drop(w, K.coin, v.x, now, 0, 160); drop(w, K.coin, v.x, now, 100, 160);
      addHype(w, 1, now);
      return;
    }
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  tick(w, now);
  if (!w.live.includes(seatId)) return w;
  const r = row(w, seatId);
  if (!r) return w;
  r.x = s.x; r.k = s.k;
  const current = s.r === w.round;
  if (r.c < 0) r.c = s.c; // first sample is a baseline
  if (current && !w.done && now >= w.start - 500) {
    const el = Math.max(0, Math.min(R.roundMs, now - w.start)) / 1000;
    r.s = Math.max(r.s, Math.min(s.s, Math.floor(R.scoreSlack + el * R.scorePerSec)));
    if (s.c > r.c) { if (now < w.end) addHype(w, Math.min(6, s.c - r.c), now); }
  }
  r.c = Math.max(r.c, s.c);
  for (const [seq, op, arg] of s.o) {
    if (seq <= r.ack) continue;
    r.ack = seq;
    if (current && !w.done && now >= w.start && now < w.end) act(w, r, op, arg, now);
  }
  return w;
}
