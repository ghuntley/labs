// Rules shared by the browser and the realtime hub. No imports, so the hub loads it alone.

export const DRIFT = 'unstuck-v1', PAGE = 'allatonce-v1';
export const BOARD_STORY = 'chapter-v1', BOARD_PAGE = 'allatonce-v1';
export const NET = {
  seats: 8, maxMoment: 255, lim: 99999, maxCount: 1_000_000, maxScore: 99_999,
  goal: 30, windowMs: 30_000, lightMs: 12_000, rate: 3, burst: 12,
  // All at Once
  pages: 5, frags: 12, twins: 2, pageMs: 45_000, gapMs: 5_000, endMs: 12_000, twinMs: 6_000,
  fragPts: 100, twinPts: 250, pagePts: 300, secPts: 10, places: 10,
};
export const EMOTES = ['So it goes.', 'Hello. Farewell.', 'Everything was beautiful.', 'This way!'];

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
export const ci = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v) || 0));
const bump = (v, n = 1) => Math.min(NET.maxCount, v + n);
const mix = s => { s = Math.imul((s ^ (s >>> 16)) >>> 0, 0x85ebca6b); s = Math.imul((s ^ (s >>> 13)) >>> 0, 0xc2b2ae35); return (s ^ (s >>> 16)) >>> 0; };

export const packPose = (x, z, ry) => [ci(x * 10, -NET.lim, NET.lim), ci(z * 10, -NET.lim, NET.lim), ci((((ry % 6.2832) + 6.2832) % 6.2832) * 100, 0, 628)];
export const unpackPose = p => ({ x: p[0] / 10, z: p[1] / 10, ry: p[2] / 100 });
const pose = p => Array.isArray(p) && p.length === 3 && int(p[0], -NET.lim, NET.lim) && int(p[1], -NET.lim, NET.lim) && int(p[2], 0, 628);
export const validEvent = (e, prev) => exact(e, 'n', 'k') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, EMOTES.length - 1);

// ---------------------------------------------------------------- story: travellers unstuck together
// m moment, p pose, f flags, d deeds, l lights sent
export const validDrift = (s, prev) => exact(s, 'm', 'p', 'f', 'd', 'l') && int(s.m, 0, NET.maxMoment) && pose(s.p) && int(s.f, 0, 7) &&
  int(s.d, prev?.d ?? 0, NET.maxCount) && int(s.l, prev?.l ?? 0, NET.maxCount);

function credit(w, n, now) {
  if (w.until > now || n <= 0) return;
  w.glow = Math.min(NET.goal, w.glow + n);
  if (w.glow >= NET.goal) { w.windows = bump(w.windows); w.until = now + NET.windowMs; }
}
export const drift = {
  initial: () => ({ glow: 0, windows: 0, until: 0, lights: 0, by: 0, seen: 0, seats: {} }),
  presence(w, seats) {
    for (const id of Object.keys(w.seats)) if (!seats.some(s => String(s.seatId) === id)) delete w.seats[id];
    for (const s of seats) { const p = w.seats[s.seatId] ||= { m: -1, on: 1, l: 0, b: NET.burst, t: 0 }; p.on = s.online ? 1 : 0; }
  },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; w.glow = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { m: -1, on: 1, l: 0, b: NET.burst, t: now };
    me.m = s.m;
    if (!prev) { me.t = now; return w; } // the first sample is only a baseline
    me.b = Math.min(NET.burst, me.b + Math.max(0, now - me.t) / 1000 * NET.rate); me.t = now;
    let n = Math.min(Math.floor(me.b), s.d - prev.d);
    if (n > 0) {
      me.b -= n; w.seen = bump(w.seen, n);
      if (Object.values(w.seats).some(o => o !== me && o.on && o.m === s.m)) n *= 2; // shared moments count double
      credit(w, n, now);
    }
    if (s.l > prev.l && now >= me.l) { me.l = now + NET.lightMs; w.lights = bump(w.lights); w.by = seatId; credit(w, 2, now); }
    return w;
  },
};

// ---------------------------------------------------------------- All at Once: five pages read together
// r round, p pose, k claimed fragments, h twin fragment held (index + 1)
const MASK = (1 << NET.frags) - 1;
export const isTwin = i => i >= NET.frags - NET.twins;
export const validPage = s => exact(s, 'r', 'p', 'k', 'h') && int(s.r, 0, 1e9) && pose(s.p) && int(s.k, 0, MASK) && int(s.h, 0, NET.frags);

function open(w, now) {
  if (!w.page || w.page >= NET.pages || w.ph === 2) { w.page = 0; w.read = 0; w.team = 0; for (const id in w.crew) Object.assign(w.crew[id], { s: 0, n: 0 }); w.run++; }
  w.r++; w.page++; w.seed = mix(w.seed + w.r) % 1_000_000; w.at = w.order[(w.page - 1 + (w.run - 1) * NET.pages) % w.order.length];
  w.ph = 0; w.t0 = now; w.end = now + NET.pageMs; w.got = 0; w.hold = {}; w.who = [];
}
function close(w, now, done) {
  if (done) { const bonus = NET.pagePts + Math.floor(Math.max(0, w.end - now) / 1000) * NET.secPts; w.read++; w.team += bonus; for (const id in w.crew) if (w.crew[id].on) w.crew[id].s = Math.min(NET.maxScore, w.crew[id].s + bonus); }
  w.done = done ? 1 : 0; w.ph = w.page >= NET.pages ? 2 : 1; w.end = now + (w.ph === 2 ? NET.endMs : NET.gapMs);
}
function take(w, i, ids, now) {
  w.got |= 1 << i; const pts = isTwin(i) ? NET.twinPts : NET.fragPts; w.team += pts; w.who[i] = +ids[0];
  for (const id of ids) { const c = w.crew[id]; if (c) { c.s = Math.min(NET.maxScore, c.s + pts); c.n++; } }
  delete w.hold[i];
  if (w.got === MASK) close(w, now, true);
}
export const pages = {
  initial(seed) {
    const order = Array.from({ length: NET.places }, (_, i) => i); let s = seed >>> 0;
    for (let i = order.length - 1; i > 0; i--) { s = mix(s + i); const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    return { r: 0, run: 0, page: 0, seed: s, order, at: 0, ph: 0, t0: 0, end: 0, got: 0, hold: {}, who: [], crew: {}, read: 0, team: 0, done: 0 };
  },
  presence(w, seats, now) {
    for (const id of Object.keys(w.crew)) if (!seats.some(s => String(s.seatId) === id)) delete w.crew[id];
    for (const s of seats) { const c = w.crew[s.seatId] ||= { s: 0, n: 0, on: 1, h: 0 }; c.on = s.online ? 1 : 0; if (!c.on) c.h = 0; }
    // The shared book opens when a second traveller arrives. Alone, each reads locally.
    if (!w.r && seats.filter(s => s.online).length >= 2) open(w, now);
  },
  tick(w, now) {
    if (!w.r) return false;
    if (now >= w.end) { if (w.ph === 0) close(w, now, false); else open(w, now); return true; }
    if (w.ph === 0) for (const i in w.hold) if (now - w.hold[i] >= NET.twinMs) { // patience opens a twin alone
      const ids = Object.keys(w.crew).filter(id => w.crew[id].h === +i + 1); if (ids.length) { take(w, +i, ids, now); return true; } delete w.hold[i];
    }
    return false;
  },
  reduce(w, s, prev, { seatId, now }) {
    if (!w.r) return w;
    const id = String(seatId), me = w.crew[id] ||= { s: 0, n: 0, on: 1, h: 0 };
    if (s.r !== w.r || w.ph !== 0) { me.h = 0; return w; }
    for (let i = 0; i < NET.frags - NET.twins && w.ph === 0; i++) if (s.k & (1 << i) && !(w.got & (1 << i))) take(w, i, [id], now);
    const h = s.h - 1; me.h = h >= 0 && isTwin(h) && !(w.got & (1 << h)) ? s.h : 0;
    for (const i in w.hold) if (!Object.values(w.crew).some(c => c.h === +i + 1)) delete w.hold[i];
    if (me.h && w.ph === 0) {
      const ids = Object.keys(w.crew).filter(k => w.crew[k].h === me.h);
      if (ids.length >= 2) take(w, h, ids, now); else w.hold[h] ??= now;
    }
    return w;
  },
};

// ---------------------------------------------------------------- saved progress
// at: moment to resume. step, picks, pts: the place inside it, choices made and points earned there.
// done: one bit per moment. seen: four bits of details per moment.
export const LIMITS = { at: 255, step: 255, picks: 65535, pts: NET.maxScore, best: NET.maxScore, total: 100_000_000, coop: NET.maxScore, perfect: 10_000_000 };
const bits = (a, n) => Array.isArray(a) && a.length === n && a.every(v => int(v, 0, 2 ** 30 - 1));
export const blank = () => ({ at: 0, step: 0, picks: 0, pts: 0, best: 0, total: 0, coop: 0, perfect: 0, done: Array(6).fill(0), seen: Array(24).fill(0) });
export const validSave = d => exact(d, ...Object.keys(LIMITS), 'done', 'seen') && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m)) && bits(d.done, 6) && bits(d.seen, 24);
