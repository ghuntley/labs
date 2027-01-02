// The Forever War: a drop-in Strike Force spread across the centuries.
// Each client runs its own chapter. The hub keeps a shared war-effort meter
// that every soldier in every era fills, grants a resupply to all when it is
// full, and relays a short log of dispatches.
export const MODE = 'force-v1';
export const GOAL = 120;

export function foreverWar(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const ints = (a, lims) => Array.isArray(a) && a.length === lims.length && lims.every(([lo, hi], i) => integer(a[i], lo, hi));
  const POS = [-20000, 20000];
  // p: [chapter, map (0 = none), x, y, z in decimetres, yaw*100, flags]
  const POSE = [[0, 31], [0, 127], POS, POS, POS, [-700, 700], [0, 15]];
  // d: [serial, kind, chapter] latest dispatch from this seat
  const DISP = [[0, 1e9], [0, 7], [0, 31]];
  const save = { ch: 31, beat: 63, doneA: 65535, doneB: 65535, drift: 10000, bond: 100, trust: 100, mercy: 100, best: 100000, score: 10000000, spent: 1000000, flags: 65535, runs: 1000000 };

  const initial = () => ({ m: 0, n: 0, log: [], seats: {} });
  const presence = (w, seats) => { const live = new Set(seats.map(s => String(s.seatId))); for (const k of Object.keys(w.seats)) if (!live.has(k)) delete w.seats[k]; };
  const reduce = (w, s, prev, { seatId, now }) => {
    const k = String(seatId), me = w.seats[k] ||= { c: s.c, budget: 30, t: now, d: s.d[0] };
    // contributions are rate limited per seat
    me.budget = Math.min(30, me.budget + Math.max(0, now - me.t) / 250); me.t = now;
    const add = Math.max(0, Math.min(s.c - me.c, Math.floor(me.budget)));
    me.c = s.c; me.budget -= add; w.m += add;
    if (w.m >= GOAL) { w.m = 0; w.n = (w.n + 1) % 1e9; push(w, seatId, 7, s.p[0]); }
    if (s.d[0] > me.d) { me.d = s.d[0]; if (s.d[1] < 7 && now - (me.dt || 0) > 1500) { me.dt = now; push(w, seatId, s.d[1], s.d[2]); } }
    return w;
  };
  const push = (w, seat, kind, ch) => { w.seq = ((w.seq || 0) + 1) % 1e9; w.log.push([w.seq, seat, kind, ch]); if (w.log.length > 6) w.log.shift(); };

  return {
    liveModes: { [MODE]: {
      max: 8,
      validate: (s, prev) => exact(s, 'p', 'c', 'd') && ints(s.p, POSE) && integer(s.c, prev?.c ?? 0, 1e9) && ints(s.d, DISP) && s.d[0] >= (prev?.d[0] ?? 0),
      // e: 0 fire at x,y,z · 1 rally · 2 ping
      validateEvent: (e, prev) => exact(e, 'n', 'e', 'a') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.e, 0, 2) && ints(e.a, [[0, 127], POS, POS, POS]),
      shared: { initial, presence: guard(presence, () => undefined), reduce: guard(reduce, w => w) },
    } },
    boards: { 'campaign-v1': ({ score, stats }) => integer(score, 0, 100000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(save)) && Object.entries(save).every(([k, max]) => integer(d[k], 0, max)) } },
  };
}
