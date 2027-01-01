// Farty Bird flock: the hub runs back-to-back one-minute heats on a shared
// seed and clock, arbitrates golden beans and keeps the heat's standings.
// Flight itself is simulated by each client.
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));

export const FLOCK = {
  heatMs: 60_000, countMs: 3_000, podiumMs: 7_000, graceMs: 1_500,
  golds: 16, maxScore: 200_000, scorePerSec: 1_500, scoreSlack: 600, maxRows: 12,
};
// h heat, y height, v vertical speed, l lead, f flags, n toots, s score,
// k look, g golden bean claim (1-based), d times gassed, b gassed by seat,
// p course seed, e elapsed ms + 10000 when proposing a heat (else 0).
const KEYS = ['h', 'y', 'v', 'l', 'f', 'n', 's', 'k', 'g', 'd', 'b', 'p', 'e'];

function nextSeed(s) {
  let x = (s ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function open(w, seed, start) {
  w.heat += 1;
  w.seed = seed >>> 0;
  w.start = start;
  w.end = start + FLOCK.heatMs;
  w.gold = Array(FLOCK.golds).fill(0);
  w.rows = [];
  w.done = false;
  w.next = start + FLOCK.heatMs + FLOCK.podiumMs;
}

function close(w) {
  w.done = true;
  w.rows.sort((a, b) => b.s - a.s || a.id - b.id);
  const top = w.rows[0];
  if (top && top.s > 0 && w.rows.length > 1) {
    const c = w.crowns.find(c => c.id === top.id);
    if (c) c.n = Math.min(999, c.n + 1); else if (w.crowns.length < 8) w.crowns.push({ id: top.id, n: 1 });
  }
}

export function validFlock(s, prev) {
  if (!exact(s, ...KEYS)) return false;
  if (!integer(s.h, 0, 1e9) || !integer(s.y, -200, 900) || !integer(s.v, -2000, 2000) || !integer(s.l, -200, 200) ||
      !integer(s.f, 0, 63) || !integer(s.n, 0, 1e7) || !integer(s.s, 0, FLOCK.maxScore) || !integer(s.k, 0, 255) ||
      !integer(s.g, 0, FLOCK.golds) || !integer(s.d, 0, 1e6) || !integer(s.b, 0, 1e9) ||
      !integer(s.p, 0, 2 ** 32 - 1) || !(s.e === 0 || integer(s.e, 10_000 - FLOCK.countMs - 2000, 10_000 + FLOCK.heatMs))) return false;
  if (!prev) return true;
  if (s.n < prev.n || s.d < prev.d || s.h < prev.h) return false;
  return s.h !== prev.h || s.s >= prev.s;
}

export function flockRoom() {
  return {
    max: 8,
    validate: validFlock,
    shared: {
      initial: seed => ({ heat: 0, seed: seed >>> 0, start: 0, end: 0, next: 0, gold: [], rows: [], crowns: [], done: false, fresh: true }),
      presence(w, seats, now) {
        w.crowns = w.crowns.filter(c => seats.some(s => s.seatId === c.id));
        if (!w.heat) open(w, w.seed, now + FLOCK.countMs);
        if (seats.length > 1) w.fresh = false;
        // Nobody left from this heat: open a new one for the newcomer.
        const seated = id => seats.some(s => s.seatId === id);
        if (w.rows.length ? !w.rows.some(r => seated(r.id)) && now > w.start : now > w.start + 5000) {
          open(w, nextSeed(w.seed + w.heat), now + FLOCK.countMs);
        } else if (now > w.end - 8000 && seats.some(s => s.online && !w.rows.some(r => r.id === s.seatId))) {
          w.next = Math.min(w.next, Math.max(now, w.end + 4000)); // cut the podium short for latecomers
        }
      },
      tick(w, now) {
        if (!w.heat) return false;
        if (!w.done && now >= w.end + FLOCK.graceMs) { close(w); w.fresh = false; return true; }
        if (w.done && now >= w.next) { open(w, nextSeed(w.seed + w.heat), now + FLOCK.countMs); return true; }
        return false;
      },
      reduce(w, s, prev, { seatId, now }) {
        // A lone founder may carry the heat they already started into the room.
        if (w.fresh && s.e && !w.rows.length) {
          w.fresh = false;
          w.heat -= 1;
          open(w, s.p, now - Math.min(s.e - 10_000, FLOCK.heatMs - 15_000));
        }
        if (s.h !== w.heat || s.p !== w.seed || w.done) return w;
        w.fresh = false;
        const elapsed = now - w.start;
        if (elapsed < -500) return w;
        const cap = Math.min(FLOCK.maxScore, FLOCK.scoreSlack + Math.max(0, Math.min(elapsed, FLOCK.heatMs)) / 1000 * FLOCK.scorePerSec);
        const score = Math.min(s.s, Math.floor(cap));
        let row = w.rows.find(r => r.id === seatId);
        if (!row) {
          if (w.rows.length >= FLOCK.maxRows) return w;
          w.rows.push(row = { id: seatId, s: 0, k: s.k });
        }
        row.s = Math.max(row.s, score);
        row.k = s.k;
        // Golden beans sit every fourth gate; nobody reaches one early.
        if (s.g && !w.gold[s.g - 1] && elapsed < FLOCK.heatMs + FLOCK.graceMs && elapsed > 3000 + (s.g - 1) * 4000) w.gold[s.g - 1] = seatId;
        return w;
      },
    },
  };
}
