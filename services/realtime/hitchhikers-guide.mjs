// The Hitchhiker's Guide to the Galaxy: up to six hitchhikers share one improbability
// field. Each plays their own scene and reports where they stand. The hub owns the shared
// charge of the drive, the rate limit on shared towels and the Vogon poetry readings
// every hitchhiker endures together.
// Keep these numbers in step with games/hitchhikers-guide/js/net.js.

export const SEATS = 6;
export const MAX_SCENE = 89;
export const LIM = 99_999; // decimetres
export const GOAL = 42;
export const GLOW_MS = 12_000;
export const GIFT_MS = 10_000;
export const SHADOW_EVERY_MS = 90_000;
export const SHADOW_MS = 15_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'o'];

export function hitchhikersGuide(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s scene, x y z decimetres, r heading, a activity, g progress %, d deeds, c scenes finished, k towels shared, o poetry reading endured
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 3) && integer(s.g, 0, 100) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.light = Math.min(GOAL, w.light + n);
    if (w.light >= GOAL) { w.skies = bump(w.skies); w.until = now + GLOW_MS; }
  }
  function settle(w, now, held) {
    w.shadow = { n: w.shadow.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 8, now); }
    w.next = now + SHADOW_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], light: 0, skies: 0, until: 0, gifts: 0, giftBy: 0, cleared: 0, held: 0, next: 0, shadow: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, gift: 0 });
      }
      if (!w.next) w.next = now + SHADOW_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.light = 0; changed = true; }
      if (w.shadow.live && now >= w.shadow.end) { settle(w, now, w.shadow.by.length >= w.shadow.need); changed = true; }
      else if (!w.shadow.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.shadow = { n: bump(w.shadow.n), live: true, end: now + SHADOW_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + SHADOW_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 6, now); }
        if (s.k > prev.k && now >= me.gift) { me.gift = now + GIFT_MS; w.gifts = bump(w.gifts); w.giftBy = seatId; credit(w, 2, now); }
      }
      if (me && w.shadow.live && s.o === w.shadow.n && !w.shadow.by.includes(seatId) && w.shadow.by.length < SEATS) {
        w.shadow.by.push(seatId);
        if (w.shadow.by.length >= w.shadow.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  // at, step, spots and line: the place in the story to resume from.
  const fields = { at: 89, step: 31, spots: 1023, line: 255, best: 20_000, total: 10_000_000, secrets: 1_000_000, stars: 10_000_000 };
  return {
    liveModes: { 'hitch-v1': {
      max: SEATS, validate, shared,
      // Small successes shared with hitchhikers in the same scene.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 1),
    } },
    boards: { 'hitch-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
