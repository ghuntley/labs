// Live Free or Die: up to six crews share one system. Each plays its own mission and
// reports where it is. The hub owns the common great work, the rate limit on supply
// drops and the raids every crew faces together.
// Keep these numbers in step with games/live-free-or-die/js/net.js.

export const SEATS = 6;
export const MAX_PLACE = 255;
export const LIM = 99_999;
export const GOAL = 40;
export const GLOW_MS = 12_000;
export const AID_MS = 15_000;
export const RAID_EVERY_MS = 100_000;
export const RAID_MS = 20_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'x', 'y', 'z', 'r', 'g', 'b', 'd', 'c', 'k', 'o'];

export function liveFreeOrDie(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);

  // s place, x y z position, r heading, g progress %, b beams (plus 64 while firing), d deeds, c missions won, k supply drops, o raid answered
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_PLACE) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.g, 0, 100) && integer(s.b, 0, 127) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);

  function credit(w, n, now) {
    if (w.until > now) return;
    w.work = Math.min(GOAL, w.work + n);
    if (w.work >= GOAL) { w.built = bump(w.built); w.until = now + GLOW_MS; }
  }
  function settle(w, now, held) {
    w.raid = { n: w.raid.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 8, now); }
    w.next = now + RAID_EVERY_MS;
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], work: 0, built: 0, until: 0, aids: 0, aidBy: 0, won: 0, held: 0, next: 0, raid: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, aid: 0 });
      }
      if (!w.next) w.next = now + RAID_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.work = 0; changed = true; }
      if (w.raid.live && now >= w.raid.end) { settle(w, now, w.raid.by.length >= w.raid.need); changed = true; }
      else if (!w.raid.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.raid = { n: bump(w.raid.n), live: true, end: now + RAID_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + RAID_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (prev && me) {
        if (s.d > prev.d) credit(w, Math.min(4, s.d - prev.d), now);
        if (s.c > prev.c) { w.won = bump(w.won); credit(w, 6, now); }
        if (s.k > prev.k && now >= me.aid) { me.aid = now + AID_MS; w.aids = bump(w.aids); w.aidBy = seatId; credit(w, 2, now); }
      }
      if (me && w.raid.live && s.o === w.raid.n && !w.raid.by.includes(seatId) && w.raid.by.length < SEATS) {
        w.raid.by.push(seatId);
        if (w.raid.by.length >= w.raid.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  // at, step and line: the place in the story to resume from. stars: one digit per mission.
  const fields = { at: 127, step: 15, line: 127, best: 10_000, total: 10_000_000, free: 1_000_000 };
  return {
    liveModes: { 'troy-v1': {
      max: SEATS, validate, shared,
      // Small successes shared with crews in the same mission.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 1),
    } },
    boards: {
      'troy-v1': ({ score, stats }) => integer(score, 0, 10_000) && exact(stats),
      'frontier-v1': ({ score, stats }) => integer(score, 0, 1_000_000) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done', 'stars') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) &&
      typeof d.stars === 'string' && /^[0-3]{0,96}$/.test(d.stars) } },
  };
}
