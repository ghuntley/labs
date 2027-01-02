// Red Rising: a pack of up to six players. Each reports where they stand, in the
// story or in the shared siege. The hub owns the pack's morale, the tally of
// defenders felled in the siege, the rate limit on rallying howls and the
// counterattacks the pack must repel together.
// Keep these numbers in step with games/red-rising/js/net.js.

export const SEATS = 6;
export const MAX_SCENE = 255;
export const SIEGE = 200;
export const LIM = 99_999; // decimetres
export const GOAL = 40;
export const RISE_MS = 15_000;
export const HOWL_MS = 10_000;
export const SALLY_EVERY_MS = 60_000;
export const SALLY_MS = 12_000;
const MAX_COUNT = 1_000_000;
const COUNTERS = ['d', 'c', 'k', 'f'];
const KEYS = ['s', 'h', 'x', 'y', 'z', 'r', 'a', 'g', ...COUNTERS, 'o'];

export function redRising(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s scene, h phase within it, x y z decimetres, r heading, a action, g progress %,
  // d deeds, c scenes finished, k howls, f defenders felled in the siege, o sally answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) && integer(s.h, 0, 15) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.g, 0, 100) &&
    COUNTERS.every(k => count(s, prev, k)) && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.morale = Math.min(GOAL, w.morale + n);
    if (w.morale >= GOAL) { w.rises = bump(w.rises); w.until = now + RISE_MS; }
  }
  function settle(w, now, held) {
    w.sally = { n: w.sally.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 10, now); }
    w.next = now + SALLY_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], morale: 0, rises: 0, until: 0, howls: 0, howlBy: 0, felled: 0, fellBy: 0, won: 0, held: 0, next: 0, sally: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, howl: 0, felled: 0 });
      }
      if (!w.next) w.next = now + SALLY_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.morale = 0; changed = true; }
      if (w.sally.live && now >= w.sally.end) { settle(w, now, w.sally.by.length >= w.sally.need); changed = true; }
      else if (!w.sally.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.sally = { n: bump(w.sally.n), live: true, end: now + SALLY_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + SALLY_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { if (s.s === SIEGE) w.won = bump(w.won); credit(w, 8, now); }
        if (s.k > prev.k && now >= me.howl) { me.howl = now + HOWL_MS; w.howls = bump(w.howls); w.howlBy = seatId; credit(w, 2, now); }
        if (s.f > prev.f && s.s === SIEGE) { const n = Math.min(3, s.f - prev.f); me.felled = bump(me.felled, n); w.felled = bump(w.felled, n); w.fellBy = seatId; credit(w, n, now); }
      }
      if (me && w.sally.live && s.o === w.sally.n && !w.sally.by.includes(seatId) && w.sally.by.length < SEATS) {
        w.sally.by.push(seatId);
        if (w.sally.by.length >= w.sally.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  const fields = { at: 255, best: 20_000, total: 10_000_000, deeds: 100_000_000, cross: 100_000 };
  return {
    liveModes: { 'pack-v1': {
      max: SEATS, validate, shared,
      // A signal to packmates in the same place.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 2),
    } },
    boards: {
      'scene-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
      'siege-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
