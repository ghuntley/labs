// The Three-Body Problem: a shared observatory for up to eight observers. Each
// plays their own scene and reports where they stand and what they last decided.
// The hub owns the shared data meter, the rate limit on signals, the record of
// recent decisions and the chaotic eras everyone must weather together.
// Keep these numbers in step with games/three-body-problem/js/net.js and campaign.js.

export const SEATS = 8;
export const MAX_SCENE = 127;
export const MAX_CHOICE = 96;
export const LIM = 99_999; // decimetres
export const GOAL = 30;
export const BREAKTHROUGH_MS = 15_000;
export const SIGNAL_MS = 10_000;
export const CHAOS_EVERY_MS = 90_000;
export const CHAOS_MS = 14_000;
export const MAX_VOTES = 48;
const MAX_COUNT = 100_000;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'o', 'v'];

export function threeBodyProblem(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s scene, x y z decimetres, r heading, a action, g progress %, d observations, c scenes cleared,
  // k signals, o chaotic era weathered, v latest decision as 1 + choice * 8 + option (0 = none)
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.g, 0, 100) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT) && integer(s.v, 0, MAX_CHOICE * 8);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.data = Math.min(GOAL, w.data + n);
    if (w.data >= GOAL) { w.breakthroughs = bump(w.breakthroughs); w.until = now + BREAKTHROUGH_MS; }
  }
  function settle(w, now, held) {
    w.chaos = { n: w.chaos.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 8, now); }
    w.next = now + CHAOS_EVERY_MS;
  }
  // A fault here must never disturb the hub.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], data: 0, breakthroughs: 0, until: 0, signals: 0, signalBy: 0, cleared: 0, held: 0, next: 0, chaos: { n: 0, live: false, end: 0, need: 0, by: [], held: false }, votes: [], last: [0, 0, 0] }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, signal: 0 });
      }
      if (!w.next) w.next = now + CHAOS_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.data = 0; changed = true; }
      if (w.chaos.live && now >= w.chaos.end) { settle(w, now, w.chaos.by.length >= w.chaos.need); changed = true; }
      else if (!w.chaos.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.chaos = { n: bump(w.chaos.n), live: true, end: now + CHAOS_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + CHAOS_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 5, now); }
        if (s.k > prev.k && now >= me.signal) { me.signal = now + SIGNAL_MS; w.signals = bump(w.signals); w.signalBy = seatId; credit(w, 2, now); }
        if (s.v && s.v !== prev.v) {
          const i = w.votes.findIndex(q => q[0] === seatId && (q[1] - 1) >> 3 === (s.v - 1) >> 3);
          if (i >= 0) w.votes.splice(i, 1);
          w.votes.push([seatId, s.v]); if (w.votes.length > MAX_VOTES) w.votes.shift();
          w.last = [bump(w.last[0]), seatId, s.v];
          credit(w, 1, now);
        }
      }
      if (me && w.chaos.live && s.o === w.chaos.n && !w.chaos.by.includes(seatId) && w.chaos.by.length < SEATS) {
        w.chaos.by.push(seatId);
        if (w.chaos.by.length >= w.chaos.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  const fields = { at: 127, beat: 255, best: 50_000, total: 10_000_000, kept: 1_000_000, started: 1 };
  return {
    liveModes: { 'observatory-v1': {
      max: SEATS, validate, shared,
      // A clue found (k 0..31) or an instrument solved (k 32), shared with observers in the same scene.
      validateEvent: (e, prev) => exact(e, 'n', 's', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.s, 0, MAX_SCENE) && integer(e.k, 0, 32),
    } },
    boards: { 'observatory-v1': ({ score, stats }) => integer(score, 0, 50_000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done', 'picks') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) &&
      typeof d.picks === 'string' && d.picks.length <= MAX_CHOICE && /^[0-8]*$/.test(d.picks) } },
  };
}
