// Howling Dark: a shared company for up to eight. Each member plays their own
// chapter and reports where they stand. The hub owns the resolve meter, the
// rate limit on rallies and the visions every member must face together.
// Keep these numbers in step with games/howling-dark/js/net.js.

export const SEATS = 8;
export const MAX_CHAPTER = 127;
export const MAX_PLACE = 127;
export const LIM = 9_999; // decimetres
export const GOAL = 40;
export const GRACE_MS = 15_000;
export const RALLY_MS = 10_000;
export const OMEN_EVERY_MS = 75_000;
export const OMEN_MS = 12_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'l', 'x', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'o'];

export function howlingDark(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s chapter, l place, x z decimetres, r heading, a action, g progress %, d deeds, c chapters cleared, k rallies, o vision answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_CHAPTER) && integer(s.l, 0, MAX_PLACE) &&
    integer(s.x, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 6) && integer(s.g, 0, 100) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.faith = Math.min(GOAL, w.faith + n);
    if (w.faith >= GOAL) { w.graces = bump(w.graces); w.until = now + GRACE_MS; }
  }
  function settle(w, now, held) {
    w.omen = { n: w.omen.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 10, now); }
    w.next = now + OMEN_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], faith: 0, graces: 0, until: 0, rallies: 0, rallyBy: 0, cleared: 0, held: 0, next: 0, omen: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, rally: 0 });
      }
      if (!w.next) w.next = now + OMEN_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.faith = 0; changed = true; }
      if (w.omen.live && now >= w.omen.end) { settle(w, now, w.omen.by.length >= w.omen.need); changed = true; }
      else if (!w.omen.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.omen = { n: bump(w.omen.n), live: true, end: now + OMEN_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + OMEN_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 8, now); }
        if (s.k > prev.k && now >= me.rally) { me.rally = now + RALLY_MS; w.rallies = bump(w.rallies); w.rallyBy = seatId; credit(w, 2, now); }
      }
      if (me && w.omen.live && s.o === w.omen.n && !w.omen.by.includes(seatId) && w.omen.by.length < SEATS) {
        w.omen.by.push(seatId);
        if (w.omen.by.length >= w.omen.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  // tal learned talents, art chosen art, pit best in the arena, on whether a life has begun,
  // mark a bookmark inside the current step (score, tallies, position, then the actions taken).
  const fields = { at: 127, step: 63, best: 20_000, total: 10_000_000, lore: 1_000_000, mercy: 9999, guile: 9999, valor: 9999, tal: 32767, art: 2, pit: 20_000, on: 1 };
  return {
    liveModes: { 'company-v1': {
      max: SEATS, validate, shared,
      // Blows shared with members in the same place.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 1),
    } },
    boards: { 'company-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done', 'mark') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) &&
      Array.isArray(d.mark) && (d.mark.length === 0 || (d.mark.length >= 20 && d.mark.length <= 60)) && d.mark.every(v => integer(v, -100_000, 2 ** 30 - 1)) } },
  };
}
