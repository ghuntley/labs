// Rules of the shared crawl. The hub runs them for live rooms and the browser runs
// the same code offline with AI crawlers. No imports: the hub ships this file alone.

export const MODE = 'crawl-v1';
export const R = {
  seats: 8,
  hypeGoal: 240,        // shared hype that fills the ratings meter
  favorMs: 12000,
  raidFirstMs: 25000,
  raidEveryMs: 75000,
  raidLifeMs: 150000,
  raidHp: 500,          // per crawler in the room
  maxDmg: 150,          // most damage credited from one sample
  maxHype: 60,
  dmgPerS: 120,         // sustained ceiling per seat
  giftGapMs: 15000,
  lim: 3000,            // decimetres
};
export const RAIDS = ['The Hoarder Prime', 'The Juicer Unchained', 'The Swine Sovereign', 'Krakaren Matriarch', 'Ralph the Unkillable'];
export const EV = { GIFT: 0, CHEER: 1, SWING: 2, BLAST: 3, BOSS: 4, DIED: 5 };
export const FLAG = { FIGHT: 1, DOWN: 2, TALK: 4, RIDE: 8 };
const MAX = 1e9;
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const KEYS = ['c', 'm', 'l', 'p', 'f', 'h', 'd', 'y', 'k'];

// c chapter, m set index, l level, p [x, z, yaw], f flags, h health %, d damage, y hype, k kills (the last three only grow)
export function validState(s, prev) {
  return exact(s, KEYS) && int(s.c, 0, 48) && int(s.m, 0, 99) && int(s.l, 1, 99) &&
    Array.isArray(s.p) && s.p.length === 3 && int(s.p[0], -R.lim, R.lim) && int(s.p[1], -R.lim, R.lim) && int(s.p[2], -400, 400) &&
    int(s.f, 0, 15) && int(s.h, 0, 100) &&
    int(s.d, prev ? prev.d : 0, MAX) && int(s.y, prev ? prev.y : 0, MAX) && int(s.k, prev ? prev.k : 0, MAX);
}
export const validEvent = (e, prev) => exact(e, ['n', 'e', 'v']) && int(e.n, (prev?.n ?? 0) + 1, MAX) && int(e.e, 0, 5) && int(e.v, 0, 99);

export function initial(seed) {
  return { seed: seed >>> 0, seats: [], hype: 0, rounds: 0, until: 0, kills: 0, next: 0, raid: { n: 0, kind: 0, hp: 0, max: 0, live: false, won: false, by: [] } };
}
function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(q => q.seatId === s.id));
  for (const q of seats) {
    let s = w.seats.find(s => s.id === q.seatId);
    if (!s) w.seats.push(s = { id: q.seatId, on: true, b: R.maxDmg, t: now });
    s.on = q.online !== false;
  }
  if (!w.next) w.next = now + R.raidFirstMs;
}

export function tick(w, now) {
  let changed = false;
  if (w.until && now >= w.until) { w.until = 0; w.hype = 0; changed = true; }
  if (w.next && now >= w.next) {
    if (w.raid.live) { w.raid = { ...w.raid, live: false, won: false }; w.next = now + R.raidEveryMs / 2; }
    else {
      const n = Math.max(1, w.seats.filter(s => s.on).length), hp = Math.round(R.raidHp * (0.6 + 0.4 * n));
      w.raid = { n: Math.min(MAX, w.raid.n + 1), kind: Math.floor(rand(w) * RAIDS.length), hp, max: hp, live: true, won: false, by: [] };
      w.next = now + R.raidLifeMs;
    }
    changed = true;
  }
  return changed;
}

function credit(w, n, now) {
  if (w.until > now || n <= 0) return;
  w.hype = Math.min(R.hypeGoal, w.hype + n);
  if (w.hype >= R.hypeGoal) { w.rounds = Math.min(MAX, w.rounds + 1); w.until = now + R.favorMs; }
}

export function reduce(w, s, prev, { seatId, now }) {
  if (!prev) return w; // the first sample is only a baseline
  let seat = w.seats.find(q => q.id === seatId);
  if (!seat) { if (w.seats.length >= R.seats) return w; w.seats.push(seat = { id: seatId, on: true, b: R.maxDmg, t: now }); }
  // a token bucket bounds what one seat can claim
  seat.b = Math.min(R.maxDmg * 2, Math.round(seat.b + Math.max(0, now - seat.t) / 1000 * R.dmgPerS)); seat.t = now;
  const d = Math.floor(Math.min(R.maxDmg, s.d - prev.d, seat.b)); seat.b -= d;
  credit(w, Math.min(R.maxHype, s.y - prev.y), now);
  w.kills = Math.min(MAX, w.kills + Math.min(20, s.k - prev.k));
  const r = w.raid;
  if (r.live && d > 0) {
    r.hp = Math.max(0, r.hp - d);
    if (!r.by.includes(seatId) && r.by.length < R.seats * 2) r.by.push(seatId);
    if (r.hp === 0) { r.live = false; r.won = true; w.next = now + R.raidEveryMs; credit(w, 60, now); }
  }
  return w;
}
