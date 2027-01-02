// Feed: up to six users share one feednet. Each reports where they are in the
// story or in the shared Sky Rush. The hub owns the live trend that everyone's
// purchases drive, the shared hype meter, the rate limit on boosts and the
// flash sales and outages the group answers together.
// Keep these numbers in step with games/feed/js/net.js.

export const SEATS = 6;
export const MAX_SCENE = 255;
export const RUSH = 200;
export const LIM = 99_999; // decimetres
export const GOAL = 40;
export const CATS = 5;
export const VIRAL_MS = 15_000;
export const BOOST_MS = 10_000;
export const EVENT_EVERY_MS = 70_000;
export const EVENT_MS = 12_000;
const MAX_COUNT = 1_000_000;
const COUNTERS = ['d', 'c', 'k', 'b', 'n'];
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', ...COUNTERS, 't', 'o'];

export function feed(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s scene, x y z decimetres, r heading, a action, g progress %, d deeds, c scenes finished,
  // k boosts sent, b purchases, n bulletins read, t category last bought, o group event answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.g, 0, 100) &&
    COUNTERS.every(k => count(s, prev, k)) && integer(s.t, 0, CATS - 1) && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.hype = Math.min(GOAL, w.hype + n);
    if (w.hype >= GOAL) { w.viral = bump(w.viral); w.until = now + VIRAL_MS; }
  }
  function settle(w, now, held) {
    w.event = { n: w.event.n, kind: w.event.kind, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 10, now); }
    w.next = now + EVENT_EVERY_MS;
  }
  function buy(w, cat) {
    w.heat[cat] = Math.min(100, w.heat[cat] + 3);
    // older favourites cool off
    for (let i = 0; i < CATS; i++) if (i !== cat && w.heat[i] > 0) w.heat[i]--;
    let top = w.trend < 0 ? cat : w.trend;
    for (let i = 0; i < CATS; i++) if (w.heat[i] > w.heat[top]) top = i;
    w.trend = top; w.sold = bump(w.sold);
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], hype: 0, viral: 0, until: 0, boosts: 0, boostBy: 0, heat: [0, 0, 0, 0, 0], trend: -1, sold: 0, read: 0, rushed: 0, held: 0, next: 0,
      event: { n: 0, kind: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, boost: 0 });
      }
      if (!w.next) w.next = now + EVENT_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.hype = 0; changed = true; }
      if (w.event.live && now >= w.event.end) { settle(w, now, w.event.by.length >= w.event.need); changed = true; }
      else if (!w.event.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { const id = bump(w.event.n); w.event = { n: id, kind: id % 2, live: true, end: now + EVENT_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + EVENT_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { if (s.s === RUSH) w.rushed = bump(w.rushed); credit(w, 8, now); }
        if (s.k > prev.k && now >= me.boost) { me.boost = now + BOOST_MS; w.boosts = bump(w.boosts); w.boostBy = seatId; credit(w, 2, now); }
        if (s.b > prev.b) { buy(w, s.t); credit(w, 2, now); }
        if (s.n > prev.n) { w.read = bump(w.read); credit(w, 2, now); }
      }
      if (me && w.event.live && s.o === w.event.n && !w.event.by.includes(seatId) && w.event.by.length < SEATS) {
        w.event.by.push(seatId);
        if (w.event.by.length >= w.event.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  const fields = { at: 255, best: 20_000, total: 10_000_000, deeds: 100_000_000, rush: 100_000 };
  return {
    liveModes: { 'feednet-v1': {
      max: SEATS, validate, shared,
      // A wave, a purchase or a crash seen by users in the same place.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 2),
    } },
    boards: {
      'scene-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
      'rush-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
    },
    // profile: the consumer profile as a short list of bounded integers
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done', 'profile') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) &&
      Array.isArray(d.profile) && d.profile.length === 16 && d.profile.every(v => integer(v, 0, 10_000_000)) } },
  };
}
