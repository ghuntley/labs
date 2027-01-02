// Time Enough for Love: up to six travellers. Each reports where they stand,
// in the story or with the shared wagon train across the prairie.
// The hub owns the common store of water (`cache`), the campfire the travellers
// keep alight together (`hearth`), the rate limit on shared water and the loper
// raids (`storm`) they circle the wagons against as one.
// Keep these numbers in step with games/time-enough-for-love/js/net.js.

export const SEATS = 6;
export const MAX_SCENE = 255;
export const CROSSING = 200;
export const LIM = 99_999; // decimetres
export const GOAL = 40;
export const CACHE_MAX = 12;
export const EMBER_MS = 15_000;
export const SHARE_MS = 10_000;
export const STORM_EVERY_MS = 70_000;
export const STORM_MS = 12_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'p', 'u', 'o'];

export function timeEnoughForLove(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s scene, x y z decimetres, r heading, a action, g progress %, d deeds, c scenes finished,
  // k water shared, p casks stored, u casks drawn, o loper raid answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.g, 0, 100) &&
    ['d', 'c', 'k', 'p', 'u'].every(k => count(s, prev, k)) && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.hearth = Math.min(GOAL, w.hearth + n);
    if (w.hearth >= GOAL) { w.embers = bump(w.embers); w.until = now + EMBER_MS; w.cache = Math.min(CACHE_MAX, w.cache + 3); }
  }
  function settle(w, now, held) {
    w.storm = { n: w.storm.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 10, now); }
    w.next = now + STORM_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], hearth: 0, embers: 0, until: 0, shares: 0, shareBy: 0, cache: 2, crossed: 0, held: 0, next: 0, storm: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, share: 0, got: 0 });
      }
      if (!w.next) w.next = now + STORM_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.hearth = 0; changed = true; }
      if (w.storm.live && now >= w.storm.end) { settle(w, now, w.storm.by.length >= w.storm.need); changed = true; }
      else if (!w.storm.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.storm = { n: bump(w.storm.n), live: true, end: now + STORM_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + STORM_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { if (s.s === CROSSING) w.crossed = bump(w.crossed); credit(w, 8, now); }
        if (s.k > prev.k && now >= me.share) { me.share = now + SHARE_MS; w.shares = bump(w.shares); w.shareBy = seatId; credit(w, 2, now); }
        if (s.p > prev.p && s.s === CROSSING) { w.cache = Math.min(CACHE_MAX, w.cache + 1); credit(w, 2, now); }
        if (s.u > prev.u && s.s === CROSSING && w.cache > 0) { w.cache--; me.got = bump(me.got); }
      }
      if (me && w.storm.live && s.o === w.storm.n && !w.storm.by.includes(seatId) && w.storm.by.length < SEATS) {
        w.storm.by.push(seatId);
        if (w.storm.by.length >= w.storm.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  const fields = { at: 255, best: 20_000, total: 10_000_000, deeds: 100_000_000, cross: 100_000 };
  return {
    liveModes: { 'trail-v1': {
      max: SEATS, validate, shared,
      // News for travellers in the same place.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 2),
    } },
    boards: {
      'scene-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
      'wagons-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
