// The Hangover: a pack of up to four plays the weekend together. Each player
// runs their own copy of the story. The hub pools what they find in each scene,
// keeps the shared luck pot, limits how often friends back each other up and
// opens side bets the pack wins together.
// Keep these numbers in step with games/the-hangover/js/core/wire.js.

export const SEATS = 4;
export const CHAPTERS = 23;
export const MAX_SCENE = 511;      // chapter * 16 + scene; 400 and up are side modes
export const LIM = 99_999;         // decimetres
export const MAX_SCORE = 20_000;
export const POT = 24;
export const STREAK_MS = 20_000;
export const BACK_MS = 12_000;
export const BET_EVERY_MS = 90_000;
export const BET_MS = 45_000;
export const FINDS = 48;
const MAX_COUNT = 1_000_000;
const KEYS = ['s', 'p', 'w', 'x', 'y', 'z', 'r', 'a', 'f', 'h', 'd', 'c', 'k'];

export const betNeed = n => 4 + 3 * Math.max(1, n);

export function theHangover(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);
  const online = w => w.seats.filter(p => p.on).length;

  // s scene, p place hash, w character, x y z decimetres, r heading, a activity,
  // h recent finds made in scene f, d good moves, c scenes cleared, k times backing a friend
  const validate = (s, prev) => exact(s, ...KEYS) && integer(s.s, 0, MAX_SCENE) && integer(s.p, 0, 65535) && integer(s.w, 0, 63) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) && integer(s.r, 0, 628) && integer(s.a, 0, 7) && integer(s.f, 0, MAX_SCENE) &&
    Array.isArray(s.h) && s.h.length <= 3 && s.h.every(v => integer(v, 0, 2 ** 31 - 1)) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k');

  function pay(w, n, now) {
    if (w.until > now) return;
    w.pot = Math.min(POT, w.pot + n);
    if (w.pot >= POT) { w.streaks = bump(w.streaks); w.until = now + STREAK_MS; }
  }
  function deed(w, me, n, now) {
    pay(w, n, now);
    const b = w.bet;
    if (!b.live) return;
    b.got = Math.min(b.need, b.got + n); me.bet = Math.min(99, me.bet + n);
    if (b.got >= b.need) settle(w, now, true);
  }
  function settle(w, now, won) {
    w.bet = { n: w.bet.n, live: false, end: 0, need: w.bet.need, got: w.bet.got, won };
    w.next = now + BET_EVERY_MS;
    if (won) { w.wins = bump(w.wins); pay(w, 8, now); }
  }
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

  const shared = {
    initial: () => ({ seats: [], finds: [], pot: 0, streaks: 0, until: 0, backs: 0, backBy: 0, cleared: 0, wins: 0, next: 0, bet: { n: 0, live: false, end: 0, need: 0, got: 0, won: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online: on } of seats) {
        const p = w.seats.find(q => q.seatId === seatId);
        if (p) p.on = on; else if (w.seats.length < SEATS) w.seats.push({ seatId, on, back: 0, bet: 0, budget: 8, at: now });
      }
      if (!w.next) w.next = now + BET_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.pot = 0; changed = true; }
      if (w.bet.live && now >= w.bet.end) { settle(w, now, false); changed = true; }
      else if (!w.bet.live && w.next && now >= w.next) {
        const n = online(w);
        if (n >= 2) {
          w.bet = { n: bump(w.bet.n), live: true, end: now + BET_MS, need: betNeed(n), got: 0, won: false };
          for (const p of w.seats) p.bet = 0;
          changed = true;
        } else w.next = now + BET_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!me) return w;
      // One good move a second on average, in bursts of eight.
      me.budget = Math.min(8, me.budget + Math.max(0, now - me.at) / 1000); me.at = now;
      const spend = n => { const k = Math.min(n, Math.floor(me.budget)); me.budget -= k; return k; };
      for (const h of s.h) {
        if (w.finds.some(f => f[0] === s.f && f[1] === h)) continue;
        if (!spend(1)) break;
        w.finds.push([s.f, h, seatId]);
        if (w.finds.length > FINDS) w.finds.shift();
        if (prev) deed(w, me, 1, now);
      }
      // The first sample from a seat only sets the baseline.
      if (prev) {
        if (s.d > prev.d) { const k = spend(Math.min(3, s.d - prev.d)); if (k) deed(w, me, k, now); }
        if (s.c > prev.c && spend(2)) { w.cleared = bump(w.cleared); deed(w, me, 3, now); }
        if (s.k > prev.k && now >= me.back && online(w) > 1) { me.back = now + BACK_MS; w.backs = bump(w.backs); w.backBy = seatId; deed(w, me, 1, now); }
      }
      return w;
    }, w => w),
  };

  const fields = { at: CHAPTERS - 1, scene: 15, begun: 1, done: 2 ** CHAPTERS - 1, total: 100_000_000, helped: 1_000_000, side: MAX_SCORE };
  const row = (v, max) => Array.isArray(v) && v.length === CHAPTERS && v.every(n => integer(n, 0, max));
  return {
    liveModes: { 'pack-v1': {
      max: SEATS, validate, shared,
      // Gestures between friends in the same place: wave, cheer, laugh, point at a spot.
      validateEvent: (e, prev) => exact(e, 'n', 'k', 'x', 'z') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 3) && integer(e.x, -LIM, LIM) && integer(e.z, -LIM, LIM),
    } },
    boards: {
      'chapter-v1': ({ score, stats }) => integer(score, 0, MAX_SCORE) && exact(stats),
      'side-v1': ({ score, stats }) => integer(score, 0, MAX_SCORE) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'best', 'photos') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) && row(d.best, MAX_SCORE) && row(d.photos, 15) } },
  };
}
