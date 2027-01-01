// Rules of one shared race. The live hub runs this reducer for everyone in
// a room; offline races use the same limits and payouts in race.js.

export const CUP = {
  seats: 8,
  legs: 4,
  legM: 820,
  megaM: 110,
  finishM: 4 * 820 + 30,
  crowns: [0, 1, 2, 3].flatMap(l => [l * 820 + 360, l * 820 + 540]),
  countdownMs: 3000,
  raceMs: 170000,
  soloGraceMs: 30000,
  afterFirstMs: 15000,
  podiumMs: 10000,
  adoptMs: 140000, // a lone racer may carry a race in progress into an empty room
  cutoffMs: 30000, // too close to the end to drop anyone new in
  maxScore: 200000,
  scorePerSec: 2600,
  scoreSlack: 6000,
  maxMps: 48,
  bossMin: 10,
  bossExtra: 7,
};

export const MAX_S = CUP.finishM + 200;
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['r', 'd', 'x', 'y', 'v', 'a', 'n', 'p', 'k', 'g', 'b', 'f', 'o', 'e'];
// r round (0 proposes adopting seed o at e ms), d decimetres along, x/y cm,
// v decimetres/s, a pose, n sends so far, p points, k look, g crown claim
// (1-based), b boss hits so far, f 1 when finished.

export function validPose(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!(int(s.r, 0, 1e9) && int(s.d, 0, MAX_S * 10) && int(s.x, -1500, 1500) && int(s.y, -3000, 8000) &&
    int(s.v, 0, 800) && int(s.a, 0, 31) && int(s.n, 0, 5000) && int(s.p, 0, CUP.maxScore) && int(s.k, 0, 15) &&
    int(s.g, 0, CUP.crowns.length) && int(s.b, 0, 500) && int(s.f, 0, 1) && int(s.o, 0, 2 ** 32 - 1) &&
    int(s.e, -CUP.countdownMs - 1000, CUP.raceMs + 60000))) return false;
  if (!prev || s.r === 0 || s.r !== prev.r) return !prev || s.r >= prev.r || s.r === 0;
  return s.o === prev.o && s.n >= prev.n && s.p >= prev.p && s.b >= prev.b && s.f >= prev.f;
}

export const validEmote = (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) &&
  Object.keys(e).length === 2 && Object.hasOwn(e, 'n') && Object.hasOwn(e, 'k') &&
  int(e.n, (prev?.n ?? 0) + 1, 1e7) && int(e.k, 0, 3);

function nextSeed(s) {
  let x = (s ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export function initial(seed) {
  return { round: 0, seed: seed >>> 0, startAt: 0, endAt: 0, closed: false, crowns: [], rows: [], here: [], boss: { hp: 0, max: 0, by: 0 }, fin: 0, rolled: false };
}

function open(w, seed, startAt) {
  w.round += 1;
  w.seed = seed >>> 0;
  w.startAt = startAt;
  w.endAt = startAt + CUP.raceMs;
  w.closed = false;
  w.rolled = false;
  w.crowns = CUP.crowns.map(() => 0);
  w.rows = [];
  w.fin = 0;
  w.boss = { hp: CUP.bossMin, max: CUP.bossMin, by: 0 };
}

export const bossSize = n => CUP.bossMin + Math.max(0, n - 1) * CUP.bossExtra;
const racing = w => w.rows.filter(r => w.here.includes(r.id));

export function presence(w, seats, now) {
  w.here = seats.filter(s => s.online).map(s => s.seatId);
  const kept = seats.map(s => s.seatId);
  // Departed racers keep their row only once they have finished.
  w.rows = w.rows.filter(r => kept.includes(r.id) || r.f);
  if (w.round && !w.closed && w.fin && racing(w).every(r => r.f)) w.endAt = Math.min(w.endAt, now);
}

export function tick(w, now) {
  if (!w.round) return false;
  if (!w.closed && now >= w.endAt) { w.closed = true; return true; }
  if (w.closed && now >= w.endAt + CUP.podiumMs) { open(w, nextSeed(w.seed + w.round), now + CUP.countdownMs + 1000); w.rolled = true; return true; }
  return false;
}

const ceiling = (w, now) => Math.min(CUP.maxScore, Math.floor(CUP.scoreSlack + (Math.max(0, now - w.startAt) / 1000) * CUP.scorePerSec));
const reach = (w, now) => 150 + (Math.max(0, now - w.startAt) / 1000) * CUP.maxMps;

function enter(w, id, s, now, late) {
  let row = w.rows.find(r => r.id === id);
  if (row) return row;
  if (w.rows.length >= 16) w.rows.splice(w.rows.findIndex(r => !w.here.includes(r.id)) >>> 0, 1);
  row = { id, p: 0, d: 0, f: 0, k: s.k, b: 0, late: late ? 1 : 0, at: 0 };
  w.rows.push(row);
  // More racers make a sturdier cloud, until the fight has begun.
  const size = bossSize(w.rows.length);
  if (size > w.boss.max && w.boss.hp > 0) { w.boss.hp += size - w.boss.max; w.boss.max = size; }
  return row;
}

export function reduce(w, s, prev, { seatId, now }) {
  if (s.r === 0) {
    const others = racing(w).filter(r => r.id !== seatId && !r.f);
    const same = w.round && !w.closed && s.o === w.seed && !s.f && (others.length > 0 || Math.abs(now - s.e - w.startAt) < 4000);
    if (same) { // coming back to the race we left
      const row = enter(w, seatId, s, now, false);
      if (!row.f) {
        row.p = Math.max(row.p, Math.min(s.p, ceiling(w, now)));
        row.d = Math.max(row.d, Math.min(s.d, Math.floor(reach(w, now) * 10)));
        row.b = Math.max(row.b, s.b);
      }
      return w;
    }
    const mineRow = w.rows.find(r => r.id === seatId);
    if (mineRow && !mineRow.f && !w.closed) return w;
    if (mineRow && others.length && !w.closed) return w; // finished early; wait for the rest
    if (!others.length) {
      // Nobody else is racing: carry the newcomer's own race into the room.
      // Right after a round rolls over, prefer the round everyone was promised.
      const promised = w.round && !w.closed && !w.rows.length && w.rolled && now < w.startAt + 2000 && w.here.length > 1;
      if (!promised) {
        if (s.e <= CUP.adoptMs && !s.f) {
          open(w, s.o, now - Math.max(-CUP.countdownMs, s.e));
          const row = enter(w, seatId, s, now, false);
          row.p = Math.min(s.p, ceiling(w, now));
          row.d = Math.min(s.d, Math.floor(reach(w, now) * 10));
          row.b = s.b;
        } else { open(w, nextSeed(w.seed + w.round + 1), now + CUP.countdownMs); enter(w, seatId, s, now, false); }
        return w;
      }
    }
    if (!w.closed && now <= w.endAt - CUP.cutoffMs) enter(w, seatId, s, now, now - w.startAt > 8000);
    return w;
  }
  if (s.r !== w.round || s.o !== w.seed) return w;
  let row = w.rows.find(r => r.id === seatId);
  if (w.closed) return w;
  if (!row) {
    if (now > w.endAt - CUP.cutoffMs) return w;
    row = enter(w, seatId, s, now, now - w.startAt > 8000);
  }
  if (row.f) return w;
  const elapsed = now - w.startAt;
  if (elapsed < 0) return w;
  row.k = s.k;
  row.p = Math.max(row.p, Math.min(s.p, ceiling(w, now)));
  row.d = Math.max(row.d, Math.min(s.d, Math.floor(reach(w, now) * 10)));
  if (s.g && !w.crowns[s.g - 1]) {
    const at = CUP.crowns[s.g - 1];
    if (Math.abs(row.d / 10 - at) < 120) w.crowns[s.g - 1] = seatId;
  }
  if (s.b > row.b) {
    const allowed = Math.min(s.b - row.b, 3);
    const cap = Math.floor(10 + (elapsed / 1000) * 0.5);
    const add = Math.max(0, Math.min(allowed, cap - row.b));
    row.b += allowed;
    if (row.d / 10 > CUP.legM * (CUP.legs - 1) - 50 && w.boss.hp > 0 && add > 0) {
      w.boss.hp = Math.max(0, w.boss.hp - add);
      if (!w.boss.hp) w.boss.by = seatId;
    }
  }
  if (s.f && row.d / 10 >= CUP.finishM - 5) {
    row.f = ++w.fin;
    row.at = elapsed;
    w.endAt = Math.min(w.endAt, now + CUP.afterFirstMs);
    if (racing(w).every(r => r.f)) w.endAt = Math.min(w.endAt, now + 1500);
  }
  return w;
}
