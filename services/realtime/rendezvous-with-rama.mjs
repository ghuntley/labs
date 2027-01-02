// Rendezvous with Rama: a shared expedition for up to six. Each explorer plays
// their own part of the story. The hub owns the expedition's chart of Rama, the
// rate limit on signal flares, the all-hands calls and the shared sky-bike survey.
// Keep these numbers in step with games/rendezvous-with-rama/js/net.js.

export const SEATS = 6;
export const MAX_BEAT = 255;
export const SURVEY_BEAT = 200;
export const LIM = 999_999; // decimetres
export const MASK = 0xffff;
export const GOAL = 36; // three deeds for each of twelve sectors
export const CHART_MS = 15_000;
export const FLARE_MS = 10_000;
export const CALL_EVERY_MS = 80_000;
export const CALL_MS = 12_000;
export const STATIONS = 0xfff;
export const ROUND_GAP_MS = 20_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'm', 'n', 'd', 'c', 'k', 'o'];

export function rendezvousWithRama(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s beat, x y z decimetres, r heading, a action, g progress %, m tasks done, n survey round,
  // d deeds, c beats cleared, k flares, o call answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_BEAT) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.g, 0, 100) && integer(s.m, 0, MASK) && integer(s.n, 0, MAX_COUNT) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.chart = Math.min(GOAL, w.chart + n);
    if (w.chart >= GOAL) { w.charts = bump(w.charts); w.until = now + CHART_MS; }
  }
  function settle(w, now, held) {
    w.call = { n: w.call.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 9, now); }
    w.next = now + CALL_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], chart: 0, charts: 0, until: 0, flares: 0, flareBy: 0, cleared: 0, held: 0, next: 0,
      call: { n: 0, live: false, end: 0, need: 0, by: [], held: false }, survey: { n: 1, mask: 0, by: 0, until: 0 } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, flare: 0 });
      }
      if (!w.next) w.next = now + CALL_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.chart = 0; changed = true; }
      if (w.survey.until && now >= w.survey.until) { w.survey = { n: bump(w.survey.n), mask: 0, by: 0, until: 0 }; changed = true; }
      if (w.call.live && now >= w.call.end) { settle(w, now, w.call.by.length >= w.call.need); changed = true; }
      else if (!w.call.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.call = { n: bump(w.call.n), live: true, end: now + CALL_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + CALL_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!me) return w;
      // The first sample from a seat is only a baseline.
      if (prev) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 3, now); }
        if (s.k > prev.k && now >= me.flare) { me.flare = now + FLARE_MS; w.flares = bump(w.flares); w.flareBy = seatId; credit(w, 1, now); }
      }
      if (w.call.live && s.o === w.call.n && !w.call.by.includes(seatId) && w.call.by.length < SEATS) {
        w.call.by.push(seatId);
        if (w.call.by.length >= w.call.need) settle(w, now, true);
      }
      const v = w.survey;
      if (s.s === SURVEY_BEAT && s.n === v.n && !v.until) {
        const add = s.m & STATIONS & ~v.mask;
        if (add) { v.mask |= add; v.by = seatId; if (v.mask === STATIONS) v.until = now + ROUND_GAP_MS; }
      }
      return w;
    }, w => w),
  };

  const fields = { at: 255, best: 20_000, total: 10_000_000, finds: 1_000_000, survey: 20_000 };
  const score = ({ score, stats }) => integer(score, 0, 20_000) && exact(stats);
  return {
    liveModes: { 'expedition-v1': { max: SEATS, validate, shared } },
    boards: { 'expedition-v1': score, 'survey-v1': score },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 2 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
