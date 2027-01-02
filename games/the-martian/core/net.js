// Shared rules for the live rescue network. Runs on the hub and, offline, in the browser.
export const MODE = 'ares-v1';
export const NET = { seats: 6, goal: 12, perBeat: 2, perAid: 1, maxBeat: 999, lim: 20000, maxCount: 1e6, aidGapMs: 8000, beatGapMs: 1500 };
export const EV = { AID: 0, WAVE: 1, CHEER: 2 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (d, ...k) => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === k.length && k.every((x) => Object.hasOwn(d, x));

// b beat, g progress %, p [x, z, yaw*100, lift] in decimetres, a action, c beats completed, h aid sent
export function validState(s, prev) {
  if (!exact(s, 'b', 'g', 'p', 'a', 'c', 'h')) return false;
  if (!int(s.b, 0, NET.maxBeat) || !int(s.g, 0, 100) || !int(s.a, 0, 3) || !int(s.c, 0, NET.maxCount) || !int(s.h, 0, NET.maxCount)) return false;
  const p = s.p;
  if (!Array.isArray(p) || p.length !== 4 || !int(p[0], -NET.lim, NET.lim) || !int(p[1], -NET.lim, NET.lim) || !int(p[2], -400, 400) || !int(p[3], 0, 100)) return false;
  return !prev || (s.c >= prev.c && s.h >= prev.h && s.c - prev.c <= 5 && s.h - prev.h <= 5);
}
// n counter, k kind, to target seat (0 = everyone)
export const validEvent = (e, prev) => exact(e, 'n', 'k', 'to') && int(e.n, 1, 1e9) && int(e.k, 0, 2) && int(e.to, 0, 1e9) && (!prev || e.n > prev.n);

// m support meter, d drops delivered, t beats completed by the room, l last contributor, w per-seat rate limits
export const initial = () => ({ m: 0, d: 0, t: 0, l: 0, w: {} });

export function contribute(w, pts, seat = 0) {
  w.m += pts; w.l = seat;
  while (w.m >= NET.goal) { w.m -= NET.goal; w.d = Math.min(NET.maxCount, w.d + 1); }
  return w;
}

export function reduce(w, s, prev, ctx = {}) {
  if (!prev) return w; // first sample is a baseline
  const now = ctx.now ?? 0, id = ctx.seatId ?? 0;
  const dc = s.c - prev.c, dh = s.h - prev.h;
  if (dc <= 0 && dh <= 0) return w;
  const lim = w.w[id] || (w.w[id] = [-1e12, -1e12]);
  if (dc > 0 && now - lim[0] >= NET.beatGapMs) { lim[0] = now; w.t = Math.min(NET.maxCount, w.t + 1); contribute(w, NET.perBeat, id); }
  if (dh > 0 && now - lim[1] >= NET.aidGapMs) { lim[1] = now; contribute(w, NET.perAid, id); }
  return w;
}
export function presence(w, seats) {
  const live = new Set(seats.map((s) => String(s.seatId)));
  for (const k in w.w) if (!live.has(k)) delete w.w[k];
}

// at current scene, run score so far in its chapter, best per chapter, aid sent,
// cp checkpoint inside the scene [step, misses, bonus, reserve %] or [], f flags (1 begun, 2 unranked run, 4 solo)
export const validSave = (d) => (exact(d, 'at', 'run', 'best', 'aid') || (exact(d, 'at', 'run', 'best', 'aid', 'cp', 'f') && int(d.f, 0, 7) &&
  Array.isArray(d.cp) && (d.cp.length === 0 || (d.cp.length === 4 && int(d.cp[0], 1, 99) && int(d.cp[1], 0, 99) && int(d.cp[2], 0, 200) && int(d.cp[3], 0, 100))))) &&
  int(d.at, 0, 999) && int(d.run, 0, 9999) && int(d.aid, 0, 999999) &&
  Array.isArray(d.best) && d.best.length === 26 && d.best.every((v) => int(v, 0, 9999));
