// Tomb of Annihilation: up to six expeditions share one Chult. Each plays its own
// campaign and reports where its hero stands. The hub owns the great hunt that every
// expedition wears down together, and the rate limit on aid sent between them.
// Keep these numbers in step with games/tomb-of-annihilation/js/net.js.

export const SEATS = 6;
export const MAX_SITE = 127;
export const LIM = 20_000; // decimetres
export const HUNT_HP = 400;
export const HUNT_REST_MS = 20_000;
export const AID_MS = 12_000;
export const MAX_HIT = 60;
const MAX_COUNT = 10_000_000;
const KEYS = ['s', 'x', 'z', 'r', 'a', 'l', 'h', 'd', 'k', 'w'];

export function tombOfAnnihilation(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);
  // s site, x z decimetres, r heading, a activity, l level, h packed hero look, d hunt damage dealt, k aid sent, w battles won
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SITE) && integer(s.x, -LIM, LIM) && integer(s.z, -LIM, LIM) &&
    integer(s.r, 0, 628) && integer(s.a, 0, 4) && integer(s.l, 1, 11) && integer(s.h, 0, 2 ** 30 - 1) &&
    count(s, prev, 'd') && count(s, prev, 'k') && count(s, prev, 'w');
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const quarry = (n, seats) => ({ n, kind: n % 6, max: HUNT_HP + 150 * Math.max(0, seats - 1), hp: HUNT_HP + 150 * Math.max(0, seats - 1), by: [], rest: 0 });

  const shared = {
    initial: seed => ({ seats: [], hunt: quarry((Number(seed) >>> 0) % 6, 1), slain: 0, aids: 0, aidBy: 0, wins: 0 }),
    presence: guard((w, seats) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, aid: 0 });
      }
      if (w.hunt.hp === w.hunt.max && !w.hunt.rest) w.hunt = quarry(w.hunt.n, w.seats.length);
    }, () => undefined),
    tick: guard((w, now) => {
      if (w.hunt.rest && now >= w.hunt.rest) { w.hunt = quarry(bump(w.hunt.n), w.seats.filter(p => p.on).length); return true; }
      return false;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      // The first sample from a seat is only a baseline.
      if (!prev || !me) return w;
      const H = w.hunt;
      if (s.d > prev.d && !H.rest) {
        H.hp = Math.max(0, H.hp - Math.min(MAX_HIT, s.d - prev.d));
        if (!H.by.includes(seatId) && H.by.length < SEATS) H.by.push(seatId);
        if (H.hp === 0) { H.rest = now + HUNT_REST_MS; w.slain = bump(w.slain); }
      }
      if (s.k > prev.k && now >= me.aid) { me.aid = now + AID_MS; w.aids = bump(w.aids); w.aidBy = seatId; }
      if (s.w > prev.w) w.wins = bump(w.wins);
      return w;
    }, w => w),
  };

  // A compact checkpoint: where the company stands and how far it has come.
  const fields = { site: MAX_SITE, lvl: 11, day: 999, hero: 2 ** 30 - 1, cubes: 9, love: 5, best: 100_000, wins: 100_000, seen: 2 ** 30 - 1 };
  return {
    liveModes: { 'chult-v1': {
      max: SEATS, validate, shared,
      // Emotes and blows shown to expeditions in the same place.
      validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 5),
    } },
    boards: { 'chult-v1': ({ score, stats }) => integer(score, 0, 100_000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) } },
  };
}
