// The Concord: shared rules for the live alliance of minds.
// The realtime hub runs this for a room; the browser runs the same code offline.
// All times are milliseconds supplied by the caller.

export const MODE = 'concord-v1';
export const C = {
  seats: 6,
  fill: 3,
  firstCalmMs: 20000,
  noviceCalmMs: 90000, // a brand-new mind gets time to lay its first belts
  calmMs: 75000,
  siegeMs: 100000,
  hpPerMind: 800,
  lanceDmg: 70,
  lanceCdMs: 8000,
  syncMs: 3500,
  syncMul: 1.75,
  wardMs: 12000,
  wardMul: 0.25,
  uplinkBase: 2, // dps
  uplinkPerPip: 0.6,
  aidCdMs: 45000,
  newsCdMs: 4000,
  maxLevel: 5,
  levelBuff: 0.05,
  logMax: 14,
  tickMs: 500,
  botBase: 100000,
};
export const HARBINGERS = ['Hush Engine', 'Pale Lantern', 'The Long Silence', 'Mourning Star', 'Null Cathedral', 'Eventide Maw'];
export const BOTS = ['Orrery', 'Sable', 'Quillon', 'Merrow', 'Tacit Blue', 'Halden', 'Larkspur', 'Vesperine'];
// news kinds
export const NEWS = { tech: 1, awake: 2, capture: 3, won: 4, hello: 5 };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const FIELDS = { e: 4, t: 31, s: 15, p: 10, l: 1e7, a: 1e7, to: 1e9, n: 1e7, k: 999 };
const KEYS = Object.keys(FIELDS);

export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length) return false;
  for (const k of KEYS) if (!Object.hasOwn(s, k) || !int(s[k], 0, FIELDS[k])) return false;
  if (prev) for (const k of ['l', 'a', 'n']) if (s[k] < prev[k]) return false;
  return true;
}

function rand(w) { w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0; return w.rng / 4294967296; }

export function initial(seed = 1) {
  return { rng: (seed >>> 0) || 1, now: 0, at: 0, phase: 'calm', end: 0, round: 0, kind: 0, hp: 0, max: 0,
    ward: 0, wards: 0, lastBy: 0, lastAt: 0, level: 0, seq: 0, log: [], m: [], bots: 0 };
}
const find = (w, id) => w.m.find(q => q.id === id);
function log(w, type, a = 0, b = 0, c = 0) {
  w.log.push([++w.seq, type, a, b, c]);
  if (w.log.length > C.logMax) w.log.shift();
}
function member(id, bot = -1) {
  return { id, bot, on: 1, e: 0, t: 0, s: 0, p: 0, dmg: 0, cd: 0, aid: 0, news: 0, wins: 0, got: 0, syncs: 0, next: 0, gift: 0 };
}
function clock(w, now) {
  if (!w.now) { w.now = now; w.at = now; w.end = now + C.firstCalmMs; }
  w.now = Math.max(w.now, now);
}

function fill(w) {
  const humans = w.m.filter(q => q.bot < 0 && q.on).length;
  let bots = w.m.filter(q => q.bot >= 0);
  const want = humans ? Math.max(0, C.fill - humans) : 0;
  while (bots.length > want) { const b = bots.pop(); w.m.splice(w.m.indexOf(b), 1); }
  const ref = w.m.find(q => q.bot < 0 && q.on);
  while (bots.length < want) {
    const used = new Set(bots.map(b => b.bot));
    let n = Math.floor(rand(w) * BOTS.length);
    while (used.has(n)) n = (n + 1) % BOTS.length;
    const b = member(C.botBase + ++w.bots, n);
    b.e = Math.max(0, Math.min(3, (ref?.e || 0) + (bots.length ? 1 : 0)));
    b.t = [1, 5, 10, 15][b.e] + Math.floor(rand(w) * 3);
    b.s = b.e >= 3 ? 2 + Math.floor(rand(w) * 5) : 0;
    b.p = 2 + b.e * 2;
    b.next = w.now + 3000 + rand(w) * 6000;
    b.gift = w.now + 50000 + rand(w) * 60000;
    w.m.push(b); bots.push(b);
  }
}

export function presence(w, seats, now) {
  clock(w, now);
  const ids = new Set(seats.map(s => s.seatId));
  w.m = w.m.filter(q => q.bot >= 0 || ids.has(q.id));
  for (const s of seats) {
    let q = find(w, s.seatId);
    if (!q) { q = member(s.seatId); w.m.push(q); }
    q.on = s.online ? 1 : 0;
  }
  fill(w);
}

const active = w => w.m.filter(q => q.on);

function damage(w, q, amount, pierce) {
  if (w.phase !== 'siege' || amount <= 0) return 0;
  if (w.ward && !pierce) amount *= C.wardMul;
  amount = Math.min(w.hp, amount);
  w.hp -= amount; q.dmg += amount;
  // wards rise at two thirds and one third
  const mark = w.wards === 0 ? 2 / 3 : w.wards === 1 ? 1 / 3 : -1;
  if (mark > 0 && w.hp <= w.max * mark && w.hp > 0) {
    w.wards++; w.ward = w.now + C.wardMs; log(w, 'ward');
  }
  if (w.hp <= 0.5) finish(w, true);
  return amount;
}
function finish(w, won) {
  w.hp = won ? 0 : Math.round(w.hp);
  if (won) {
    w.level = Math.min(C.maxLevel, w.level + 1);
    for (const q of w.m) if (q.on && q.dmg > 0) q.wins++;
    log(w, 'win', w.kind, w.level);
  } else log(w, 'escape', w.kind);
  w.phase = 'calm'; w.end = w.now + C.calmMs; w.ward = 0; w.lastBy = 0;
}
function startSiege(w) {
  const n = Math.max(1, active(w).length);
  w.round++; w.kind = (w.round - 1 + (w.rng % 3)) % HARBINGERS.length;
  w.phase = 'siege'; w.end = w.now + C.siegeMs;
  w.max = w.hp = Math.round(C.hpPerMind * n * (1 + 0.08 * w.level));
  w.ward = 0; w.wards = 0; w.lastBy = 0;
  for (const q of w.m) { q.dmg = 0; q.cd = 0; if (q.bot >= 0) q.next = w.now + 2500 + rand(w) * 7000; }
  log(w, 'siege', w.kind, w.round);
}

function lance(w, q) {
  if (w.phase !== 'siege' || w.now < q.cd - 400) return false;
  q.cd = w.now + C.lanceCdMs;
  const sync = w.lastBy && w.lastBy !== q.id && w.now - w.lastAt <= C.syncMs;
  const by = w.lastBy;
  let dmg = C.lanceDmg * (1 + q.p * 0.03);
  if (sync) {
    dmg *= C.syncMul; q.syncs++;
    w.lastBy = 0;
    if (w.ward) { w.ward = 0; log(w, 'break', q.id, by); }
  } else {
    w.lastBy = q.id; w.lastAt = w.now;
    // an allied bot often answers a human opening
    if (q.bot < 0) {
      const b = w.m.find(o => o.bot >= 0 && o.cd <= w.now + 1500);
      if (b && rand(w) < 0.75) b.next = Math.min(b.next, w.now + 900 + rand(w) * 1400);
    }
  }
  const dealt = Math.round(w.ward && !sync ? dmg * C.wardMul : dmg);
  log(w, sync ? 'sync' : 'lance', q.id, dealt, sync ? by : 0);
  damage(w, q, dmg, sync);
  return true;
}
function aid(w, q, to) {
  const o = find(w, to);
  if (!o || o === q || !o.on || w.now < q.aid - 400) return false;
  q.aid = w.now + C.aidCdMs; o.got++;
  log(w, 'aid', q.id, to);
  return true;
}

export function reduce(w, s, prev, ctx) {
  clock(w, ctx.now);
  const q = find(w, ctx.seatId);
  if (!q) return w;
  const first = !prev;
  q.e = s.e; q.t = s.t; q.s = s.s; q.p = s.p;
  if (first) {
    if (!w.round && w.phase === 'calm' && s.t === 0 && w.m.every(o => o.bot >= 0 || o.t === 0)) w.end = Math.max(w.end, w.now + C.noviceCalmMs);
    // let fresh bots mirror the company they keep
    w.m.forEach(b => { if (b.bot >= 0 && !b.tuned) { b.tuned = 1; b.e = Math.max(0, Math.min(3, s.e + (b.id % 2))); b.t = Math.min(20, s.t + (b.id % 3)); b.s = b.e >= 3 ? Math.max(1, Math.min(14, s.s + 1)) : 0; b.p = Math.max(1, Math.min(10, s.p + (b.id % 3) - 1)); } });
    return w;
  }
  if (s.l > prev.l) lance(w, q);
  if (s.a > prev.a) aid(w, q, s.to);
  if (s.n > prev.n && w.now >= q.news) { q.news = w.now + C.newsCdMs; log(w, 'news', q.id, s.k); }
  return w;
}

export function tick(w, now) {
  clock(w, now);
  if (now - w.at < C.tickMs) return false;
  const dt = Math.min(2000, now - w.at) / 1000;
  w.at = now;
  for (const b of w.m) if (b.bot >= 0) botStep(w, b);
  if (w.phase === 'calm') {
    if (now >= w.end && active(w).length) startSiege(w);
    return true;
  }
  if (w.ward && now >= w.ward) { w.ward = 0; log(w, 'fade'); }
  for (const q of active(w)) { if (w.phase === 'siege') damage(w, q, (C.uplinkBase + C.uplinkPerPip * q.p) * dt, false); }
  if (w.phase === 'siege' && now >= w.end) finish(w, false);
  return true;
}

function botStep(w, b) {
  if (w.phase === 'siege' && w.now >= b.next && w.now >= b.cd) {
    lance(w, b);
    // Bots carry their share but leave the human room to matter.
    b.next = w.now + C.lanceCdMs + 2500 + rand(w) * 6000;
    if (w.ward) {
      const o = w.m.find(x => x !== b && x.bot >= 0);
      if (o && rand(w) < 0.5) o.next = Math.min(o.next, w.now + 1500);
    }
  }
  if (w.now >= b.gift) {
    b.gift = w.now + 90000 + rand(w) * 90000;
    const hs = w.m.filter(q => q.bot < 0 && q.on);
    if (hs.length && rand(w) < 0.6) aid(w, b, hs[Math.floor(rand(w) * hs.length)].id);
    else if (b.e >= 3 && b.s < 14) { b.s++; log(w, 'news', b.id, NEWS.capture * 100 + b.s); }
    else if (b.t < 19) { b.t++; if (b.t === 4 || b.t === 9) b.e = Math.max(b.e, b.t === 4 ? 1 : 2); if (b.t === 14 && b.e < 3) { b.e = 3; log(w, 'news', b.id, NEWS.awake * 100); } else log(w, 'news', b.id, NEWS.tech * 100 + b.t); }
  }
}
