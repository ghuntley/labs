// The Pack: shared rules for a room of up to eight dogs. The hub runs this for
// live rooms and the browser runs the same code offline with computer packmates.
// Raid damage is in normalised units so a puppy and a veteran pull equal weight.

export const MODE = 'pack-v1';
export const K = {
  seats: 8, maxOps: 4, maxLog: 16,
  raidFirstMs: 45000, raidEveryMs: 150000, raidMs: 75000, raidKinds: 5,
  hpBase: 260, hpPer: 300, // units; steady fighting is about 10 a second
  hitCap: 400, hitPerSec: 45, hitBurst: 160,
  howlNeed: 100, howlPer: 20, howlGain: 12, howlCdMs: 6000, howlMs: 45000, howlDecay: 0.5,
  giftCdMs: 20000, emoteCdMs: 1500, newsCdMs: 4000, callCdMs: 60000,
  emotes: 6, zones: 16, looks: 4095, maxRank: 2200,
};
export const OP = { hit: 1, howl: 2, gift: 3, emote: 4, news: 5, join: 6, call: 7 };
export const EV = { raid: 1, won: 2, lost: 3, howl: 4, chorus: 5, gift: 6, emote: 7, news: 8, arrive: 9 };
// news codes: kind * 1000 + value. 1 boss, 2 re-pup, 3 archfiend, 4 mastered set, 5 challenge
export const NEWS = { boss: 1, pup: 2, fiend: 3, set: 4, chal: 5 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['l', 'z', 'r', 'm', 'o'];
const ARG = { 1: K.hitCap, 2: 0, 3: 1e9, 4: K.emotes - 1, 5: 5999, 6: 1, 7: 0 };

// l look, z zone, r rank, m mode, o sequenced ops
export function validState(s) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.l, 0, K.looks) || !int(s.z, 0, K.zones) || !int(s.r, 0, K.maxRank) || !int(s.m, 0, 7)) return false;
  if (!Array.isArray(s.o) || s.o.length > K.maxOps) return false;
  let last = 0;
  for (const op of s.o) {
    if (!Array.isArray(op) || op.length !== 3 || !int(op[0], last + 1, 1e9) || !int(op[1], 1, 7) || !int(op[2], 0, ARG[op[1]])) return false;
    last = op[0];
  }
  return true;
}

function rand(w) { w.q = (w.q + 0x6d2b79f5) >>> 0; let t = w.q; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export function initial(seed) { return { q: seed >>> 0, t0: 0, at: 0, live: [], rows: [], log: [], seq: 0, raid: null, next: 0, n: 0, wins: 0, last: null, howl: 0, need: K.howlNeed, chorus: 0, called: 0 }; }
const log = (w, k, by, a = 0, b = 0) => { w.log.push([++w.seq, k, by, a, b]); if (w.log.length > K.maxLog) w.log.shift(); };
const rowOf = (w, id) => w.rows.find(r => r.id === id);

export function presence(w, seats, now) {
  w.live = seats.filter(s => s.online).map(s => s.seatId).slice(0, K.seats);
  if (!w.t0) { w.t0 = w.at = now; w.next = now + K.raidFirstMs; }
  const held = new Set(seats.map(s => s.seatId));
  w.rows = w.rows.filter(r => held.has(r.id));
  w.need = K.howlNeed + K.howlPer * Math.max(0, w.live.length - 2);
}

function startRaid(w, now) {
  const n = Math.max(1, w.live.length), max = K.hpBase + K.hpPer * n;
  w.raid = { n: ++w.n, k: Math.floor(rand(w) * K.raidKinds), hp: max, max, end: now + K.raidMs, size: n };
  for (const r of w.rows) { r.d = 0; r.j = 0; }
  log(w, EV.raid, 0, w.raid.k, w.raid.n);
}
function endRaid(w, now, won) {
  const R = w.raid;
  w.last = { n: R.n, k: R.k, won: won ? 1 : 0, by: w.rows.filter(r => r.d > 0).map(r => [r.id, Math.round((r.d / R.max) * 1000)]) };
  if (won) w.wins = Math.min(1e6, w.wins + 1);
  log(w, won ? EV.won : EV.lost, 0, R.k, R.n);
  w.raid = null; w.next = now + K.raidEveryMs;
  for (const r of w.rows) r.j = 0;
}

export function tick(w, now) {
  if (!w.t0) return false;
  let ch = false;
  if (w.chorus && now >= w.chorus) { w.chorus = 0; ch = true; }
  if (now - w.at >= 1000) {
    const dt = (now - w.at) / 1000; w.at = now;
    if (w.howl > 0 && !w.chorus) { const h = Math.max(0, w.howl - K.howlDecay * dt); if (Math.floor(h) !== Math.floor(w.howl) && Math.floor(h) % 5 === 0) ch = true; w.howl = h; }
  }
  if (w.raid) { if (now >= w.raid.end) { endRaid(w, now, false); ch = true; } }
  else if (now >= w.next && w.live.length) { startRaid(w, now); ch = true; }
  return ch;
}

function addHowl(w, v, now, by) {
  if (w.chorus) return;
  w.howl = Math.min(w.need, w.howl + v);
  if (w.howl >= w.need) { w.howl = 0; w.chorus = now + K.howlMs; log(w, EV.chorus, by); }
}

function act(w, r, op, arg, now) {
  switch (op) {
    case OP.join: r.j = w.raid ? arg : 0; return;
    case OP.hit: {
      if (!w.raid || !arg) return;
      r.b = Math.min(K.hitBurst, r.b + ((now - r.bt) / 1000) * K.hitPerSec); r.bt = now;
      const d = Math.min(arg, Math.floor(r.b), w.raid.hp); if (d <= 0) return;
      r.b -= d; r.d += d; r.j = 1; w.raid.hp -= d;
      addHowl(w, d * 0.04, now, r.id);
      if (w.raid.hp <= 0) endRaid(w, now, true);
      return;
    }
    case OP.howl: if (now - r.h < K.howlCdMs) return; r.h = now; log(w, EV.howl, r.id); addHowl(w, K.howlGain * (w.live.length < 2 ? 1.5 : 1), now, r.id); return;
    case OP.gift: {
      const o = rowOf(w, arg); if (!o || o === r || !w.live.includes(o.id) || now - r.g < K.giftCdMs) return;
      r.g = now; o.got = Math.min(1e6, o.got + 1); r.gave = Math.min(1e6, r.gave + 1); log(w, EV.gift, r.id, o.id); addHowl(w, 8, now, r.id); return;
    }
    case OP.emote: if (now - r.e < K.emoteCdMs) return; r.e = now; log(w, EV.emote, r.id, arg); return;
    case OP.news: if (now - r.nw < K.newsCdMs || arg < 1000) return; r.nw = now; log(w, EV.news, r.id, arg); addHowl(w, 4, now, r.id); return;
    case OP.call:
      // Rally: pull the next raid forward, at most once a minute per room.
      if (w.raid || (w.called && now - w.called < K.callCdMs)) return;
      w.called = now; startRaid(w, now); return;
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  tick(w, now);
  if (!w.live.includes(seatId)) return w;
  let r = rowOf(w, seatId);
  if (!r) {
    if (w.rows.length >= K.seats) return w;
    r = { id: seatId, ack: 0, d: 0, j: 0, b: K.hitBurst, bt: now, h: 0, g: 0, e: 0, nw: 0, got: 0, gave: 0 };
    w.rows.push(r); log(w, EV.arrive, seatId);
  }
  for (const [n, op, arg] of s.o) { if (n <= r.ack) continue; r.ack = n; act(w, r, op, arg, now); }
  return w;
}
