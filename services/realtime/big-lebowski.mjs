// The Big Lebowski: two live worlds.
// abiding-v1: each player follows their own story. The hub keeps the room's shared good vibes,
// rate-limits rounds bought for the others, and now and then calls a toast everyone can join.
// league-v1: league night on neighbouring lanes (big-lebowski-league.mjs).
// Keep these numbers in step with games/big-lebowski/js/core/net.js.
import { league } from './big-lebowski-league.mjs';

export const SEATS = 6, LIM = 99999, GOAL = 24, AID_MS = 10000, GLOW_MS = 20000, TOAST_EVERY_MS = 100000, TOAST_MS = 12000;
const MAX = 1000000;

export function bigLebowski(exact, integer) {
  const count = (s, prev, k) => integer(s[k], prev ? prev[k] : 0, MAX);
  const bump = (v, n = 1) => Math.min(MAX, v + n);
  const guard = (fn, fb) => (w, ...r) => { try { return fn(w, ...r); } catch { return fb(w); } };
  // s scene, i checkpoint, m things done, x y z r a pose, d good moments, c chapters, k rounds bought, o toast joined
  const validate = (s, prev) => exact(s, 's', 'i', 'm', 'x', 'y', 'z', 'r', 'a', 'd', 'c', 'k', 'o') &&
    integer(s.s, 0, 4095) && integer(s.i, 0, 255) && integer(s.m, 0, 65535) &&
    integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) && integer(s.r, 0, 628) && integer(s.a, 0, 7) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX);
  const credit = (w, n, now) => {
    if (w.until > now) return;
    w.vibes = Math.min(GOAL, w.vibes + n);
    if (w.vibes >= GOAL) { w.glows = bump(w.glows); w.until = now + GLOW_MS; }
  };
  const settle = (w, now, ok) => { w.toast = { n: w.toast.n, live: false, end: 0, need: 0, by: [], ok }; if (ok) { w.cheers = bump(w.cheers); credit(w, 6, now); } w.next = now + TOAST_EVERY_MS; };
  const shared = {
    initial: () => ({ seats: [], vibes: 0, glows: 0, until: 0, rounds: 0, by: 0, cleared: 0, cheers: 0, next: 0, toast: { n: 0, live: false, end: 0, need: 0, by: [], ok: false } }),
    presence: guard((w, seats, now) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) { const p = w.seats.find(q => q.seatId === seatId); if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, aid: 0, deed: 0 }); }
      if (!w.next) w.next = now + TOAST_EVERY_MS / 2;
    }, () => undefined),
    tick: guard((w, now) => {
      let ch = false;
      if (w.until && now >= w.until) { w.until = 0; w.vibes = 0; ch = true; }
      if (w.toast.live && now >= w.toast.end) { settle(w, now, w.toast.by.length >= w.toast.need); ch = true; }
      else if (!w.toast.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.toast = { n: bump(w.toast.n), live: true, end: now + TOAST_MS, need: Math.max(2, Math.ceil(n / 2)), by: [], ok: false }; ch = true; }
        else w.next = now + TOAST_EVERY_MS / 3;
      }
      return ch;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId); if (!me) return w;
      if (prev) {
        if (s.d > prev.d && now >= me.deed) { me.deed = now + 400; credit(w, 1, now); }
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 6, now); }
        if (s.k > prev.k && now >= me.aid) { me.aid = now + AID_MS; w.rounds = bump(w.rounds); w.by = seatId; credit(w, 2, now); }
      }
      if (w.toast.live && s.o === w.toast.n && !w.toast.by.includes(seatId) && w.toast.by.length < SEATS) {
        w.toast.by.push(seatId); if (w.toast.by.length >= w.toast.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };
  const fields = { ch: 63, sc: 63, mark: 255, best: 20000, total: 10000000, found: 100000, league: 300 };
  const L = league(exact, integer);
  return {
    liveModes: {
      'abiding-v1': { max: SEATS, validate, shared,
        validateEvent: (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 3) },
      ...L.liveModes,
    },
    boards: { 'abiding-v1': ({ score, stats }) => integer(score, 0, 20000) && exact(stats), ...L.boards },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') && Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) && integer(d.done, 0, 2 ** 30 - 1) } },
  };
}
