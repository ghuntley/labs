// Spaceballs: a live studio audience of up to eight. Each viewer plays their own
// screening. The hub owns the shared laugh meter, standing ovations, the box
// office and the applause calls the audience answers together.
// Keep these numbers in step with games/spaceballs/js/core/net.js.

export const SEATS = 8;
export const LIM = 99_999; // decimetres
export const GOAL = 30;
export const OVATION_MS = 20_000;
export const CHEER_MS = 6_000;
export const CALL_EVERY_MS = 70_000;
export const CALL_MS = 12_000;
const MAX = 1_000_000;
const KEYS = ['c', 'm', 'x', 'y', 'z', 'r', 'a', 'j', 'w', 'h', 'b', 'o'];

export function spaceballs(exact, integer) {
  const up = (s, prev, k) => integer(s[k], prev ? prev[k] : 0, MAX);
  const bump = (v, n = 1) => Math.min(MAX, v + n);
  // c chapter, m set hash, x y z, r heading, a action, j laughs, w chapters wrapped, h cheers, b bloopers, o call answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.c, 0, 63) && integer(s.m, 0, 65535) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) && integer(s.r, 0, 628) && integer(s.a, 0, 7) &&
    up(s, prev, 'j') && up(s, prev, 'w') && up(s, prev, 'h') && up(s, prev, 'b') && integer(s.o, 0, MAX);

  function laugh(w, n, now) {
    w.box = bump(w.box, n);
    if (w.until > now) return;
    w.laughs = Math.min(GOAL, w.laughs + n);
    if (w.laughs >= GOAL) { w.ovations = bump(w.ovations); w.until = now + OVATION_MS; }
  }
  function settle(w, now, won) {
    w.call = { n: w.call.n, live: false, end: 0, need: 0, by: w.call.by, won };
    if (won) { w.won = bump(w.won); laugh(w, 8, now); }
    w.next = now + CALL_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const shared = {
    initial: () => ({ seats: [], laughs: 0, box: 0, ovations: 0, until: 0, cheers: 0, cheerBy: 0, bloopers: 0, blooperBy: 0, wrapped: 0, won: 0, next: 0, call: { n: 0, live: false, end: 0, need: 0, by: [], won: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) { const p = w.seats.find(q => q.seatId === seatId); if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, cheer: 0, flop: 0 }); }
      if (!w.next) w.next = now + CALL_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.laughs = 0; changed = true; }
      if (w.call.live && now >= w.call.end) { settle(w, now, w.call.by.length >= w.call.need); changed = true; }
      else if (!w.call.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.call = { n: bump(w.call.n), live: true, end: now + CALL_MS, need: Math.ceil(n / 2), by: [], won: false }; changed = true; }
        else w.next = now + CALL_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (prev && me) { // the first sample only sets a baseline
        if (s.j > prev.j) laugh(w, Math.min(4, s.j - prev.j), now);
        if (s.w > prev.w) { w.wrapped = bump(w.wrapped); laugh(w, 6, now); }
        if (s.h > prev.h && now >= me.cheer) { me.cheer = now + CHEER_MS; w.cheers = bump(w.cheers); w.cheerBy = seatId; laugh(w, 1, now); }
        if (s.b > prev.b && now >= me.flop) { me.flop = now + CHEER_MS; w.bloopers = bump(w.bloopers); w.blooperBy = seatId; }
      }
      if (me && w.call.live && s.o === w.call.n && !w.call.by.includes(seatId) && w.call.by.length < SEATS) {
        w.call.by.push(seatId);
        if (w.call.by.length >= w.call.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };
  const fields = { ch: 63, scene: 63, done: 2 ** 30 - 1, merch: 2 ** 30 - 1, bank: 100_000_000, run: 1_000_000, perfect: 10_000_000, best: 1_000_000 };
  return {
    liveModes: { 'audience-v1': { max: SEATS, validate, shared, validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 3) } },
    boards: { 'boxoffice-v1': ({ score, stats }) => integer(score, 0, 1_000_000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) } },
  };
}
