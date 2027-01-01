// Hands On: a three-seat table. Each guest reports what their hands are doing;
// the hub owns the shared glow meter and the golden star every drone races for.
// Keep these numbers in step with games/hands-on/js/tuning.js and wire.js.

export const SEATS = 3;
export const GLOW_GOAL = 24;
export const GLOW_MS = 12_000;
export const STAR_EVERY_MS = 14_000;
export const STAR_LIFE_MS = 30_000;
const MAX_COUNT = 1_000_000;
const KEYS = ['a', 'n', 'k', 'v', 'b', 'f', 'c', 'i', 'd', 's', 'g', 'p', 'w', 't'];

export function handsOnRoom(exact, integer) {
  const ints = (v, n, lo, hi) => Array.isArray(v) && v.length === n && v.every(x => integer(x, lo, hi));
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);

  function validate(s, prev) {
    return exact(s, ...KEYS) &&
      integer(s.a, 0, 7) && count(s, prev, 'n') && count(s, prev, 'k') && count(s, prev, 'v') &&
      integer(s.b, 0, 15) && integer(s.f, 0, 15) && integer(s.c, 0, 4) &&
      ints(s.i, 6, -9, 9) && s.i[4] >= 0 && s.i[5] >= 0 && ints(s.d, 3, -100, 100) &&
      integer(s.s, 0, 99_999) && integer(s.g, 0, 9) && count(s, prev, 'p') &&
      integer(s.w, 0, MAX_COUNT) && integer(s.t, 0, 3);
  }

  // Deterministic placement from the room seed; centimetres around the table centre.
  function place(w) {
    w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0;
    const ang = ((w.seed >>> 8) % 360) * (Math.PI / 180), r = 8 + ((w.seed >>> 4) % 16);
    w.star = { n: Math.min(MAX_COUNT, w.star.n + 1), live: true, x: Math.round(Math.sin(ang) * r), y: 18 + ((w.seed >>> 16) % 22), z: Math.round(Math.cos(ang) * r), by: 0 };
  }
  function credit(w, amount, now) {
    if (w.until > now) return; // no banking during a celebration
    w.glow = Math.min(GLOW_GOAL, w.glow + amount);
    if (w.glow >= GLOW_GOAL) { w.rounds = Math.min(MAX_COUNT, w.rounds + 1); w.until = now + GLOW_MS; }
  }

  return {
    max: SEATS,
    validate,
    shared: {
      initial: seed => ({ seed: seed >>> 0, chairs: [], glow: 0, rounds: 0, until: 0, next: 0, star: { n: 0, live: false, x: 0, y: 30, z: 0, by: 0 } }),
      presence(w, seats, now) {
        w.chairs = w.chairs.filter(c => seats.some(s => s.seatId === c.seatId));
        for (const { seatId } of seats) {
          if (w.chairs.some(c => c.seatId === seatId)) continue;
          const chair = [0, 1, 2].find(i => !w.chairs.some(c => c.chair === i));
          if (chair !== undefined) w.chairs.push({ seatId, chair });
        }
        if (!w.next) w.next = now + STAR_EVERY_MS / 2;
      },
      tick(w, now) {
        let changed = false;
        if (w.until && now >= w.until) { w.until = 0; w.glow = 0; changed = true; }
        if (w.next && now >= w.next) {
          if (w.star.live) { w.star = { ...w.star, live: false, by: 0 }; w.next = now + STAR_EVERY_MS / 2; }
          else { place(w); w.next = now + STAR_LIFE_MS; }
          changed = true;
        }
        return changed;
      },
      reduce(w, s, prev, { seatId, now }) {
        // The first sample is a baseline; later ones credit a capped delta.
        if (prev && s.p > prev.p) credit(w, Math.min(6, s.p - prev.p), now);
        if (w.star.live && s.w === w.star.n && s.a === 1) {
          w.star = { ...w.star, live: false, by: seatId };
          w.next = now + STAR_EVERY_MS;
          credit(w, 4, now);
        }
        return w;
      },
    },
  };
}
