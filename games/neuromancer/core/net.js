// Shared rules for live play. Runs on the hub and, offline, in the browser.
// No imports: the hub loads this file alone.
//
// Two things share one room:
//  - The Link. Every objective anyone finishes charges a meter; when full, all
//    linked cowboys get a surge.
//  - The Raid. Cowboys who jack into the raid break one shared ice core together,
//    through waves of sentries that shield it, and race for data caches.

export const MODE = 'link-v1';
export const N = {
  seats: 8, linkGoal: 12, surgeMs: 20000, linkCap: 3,
  layers: 5, coreHp: 900, corePer: 500, sentryHp: 80, sentries: 6, caches: 4,
  dps: 260, burst: 400, restMs: 8000, raidMs: 240000, maxScore: 9999990, maxCount: 1e9,
  raidZone: 1000,
};
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const KEYS = ['z', 'p', 'f', 'l', 'r', 'd', 'h', 'c'];
// z: zone (set or course index, or raidZone). p: [x,y,z,yaw] in cm / centiradians. f: flags.
// l: objectives finished. r: raid round. d: total core damage. h: [sentry id, total damage to it]. c: cache claimed.
export function validState(s, prev) {
  if (!keys(s, KEYS)) return false;
  const up = k => int(s[k], prev ? prev[k] : 0, N.maxCount);
  return int(s.z, 0, N.raidZone) && Array.isArray(s.p) && s.p.length === 4 && s.p.every(v => int(v, -100000, 100000)) &&
    int(s.f, 0, 15) && up('l') && up('d') && int(s.r, 0, N.maxCount) && int(s.c, 0, N.maxCount) &&
    Array.isArray(s.h) && s.h.length === 2 && int(s.h[0], 0, N.maxCount) && int(s.h[1], 0, 100000);
}
// e: 0-3 canned signals
export const validEvent = (e, prev) => keys(e, ['n', 'e']) && int(e.n, (prev ? prev.n : 0) + 1, N.maxCount) && int(e.e, 0, 3);
export const SIGNALS = ['Over here', 'Nice run', 'Need a hand', 'Jacking in'];

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }

export function initial(seed) {
  return { seed: seed >>> 0, link: 0, surge: 0, surges: 0, seats: [], raid: null, round: 0, nid: 1 };
}
const raiders = w => w.seats.filter(s => s.on && s.raid);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) w.seats.push(s = { id: o.seatId, on: true, raid: false, score: 0, budget: N.burst, at: now, hid: 0, hd: 0 });
    s.on = !!o.online;
  }
  settle(w, now);
}
function settle(w, now) {
  const n = raiders(w).length;
  if (!n && w.raid && !w.seats.some(s => s.raid)) w.raid = null;
  if (n && !w.raid) startRaid(w, now, 1);
}
function startRaid(w, now, depth) {
  w.round = Math.min(N.maxCount, w.round + 1);
  w.raid = { r: w.round, depth, layer: 0, hp: 0, max: 0, st: 0, end: now + N.raidMs, foes: [], caches: [], next: now + 1500 };
  for (const s of w.seats) s.score = 0;
  layer(w, now);
}
function layer(w, now) {
  const R = w.raid, n = Math.max(1, raiders(w).length);
  R.max = R.hp = Math.round((N.coreHp + N.corePer * (n - 1)) * (1 + R.layer * 0.25) * (1 + (R.depth - 1) * 0.3));
  const count = Math.min(N.sentries, 2 + R.layer + (n > 2 ? 1 : 0));
  R.foes = [];
  for (let i = 0; i < count; i++) R.foes.push([w.nid++, N.sentryHp + R.layer * 20, Math.floor(rand(w) * 1000)]);
}
function charge(w, n, now) {
  if (w.surge > now || n <= 0) return;
  w.link = Math.min(N.linkGoal, w.link + n);
  if (w.link >= N.linkGoal) { w.surge = now + N.surgeMs; w.surges = Math.min(N.maxCount, w.surges + 1); }
}

export function tick(w, now) {
  let ch = false;
  if (w.surge && now >= w.surge) { w.surge = 0; w.link = 0; ch = true; }
  const R = w.raid; if (!R) return ch;
  if (R.st === 0) {
    if (now >= R.next) {
      R.next = now + 2500; ch = true;
      if (R.caches.length < N.caches) R.caches.push([w.nid++, Math.floor(rand(w) * 1000), now]);
      R.caches = R.caches.filter(c => now - c[2] < 9000);
    }
    if (now >= R.end) { R.st = 2; R.end = now + N.restMs; R.foes = []; R.caches = []; ch = true; }
  } else if (now >= R.end) { startRaid(w, now, R.st === 1 ? Math.min(9, R.depth + 1) : R.depth); ch = true; }
  return ch;
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const inRaid = s.z === N.raidZone;
  if (inRaid !== me.raid) { me.raid = inRaid; settle(w, now); }
  me.budget = Math.min(N.burst, me.budget + Math.max(0, now - me.at) / 1000 * N.dps * (w.surge > now ? 1.5 : 1)); me.at = now;
  if (!prev) return w; // first sample is a baseline
  charge(w, Math.min(N.linkCap, s.l - prev.l), now);
  const R = w.raid;
  if (!inRaid || !R || R.st !== 0 || s.r !== R.r) return w;
  const spend = n => { n = Math.max(0, Math.min(n, Math.floor(me.budget))); me.budget -= n; return n; };
  const gain = n => { me.score = Math.min(N.maxScore, me.score + Math.round(n / 10) * 10); };
  // sentries shield the core
  const [hid, hd] = s.h;
  if (hid) {
    const done = me.hid === hid ? me.hd : 0;
    if (hd > done || me.hid !== hid) {
      const f = R.foes.find(q => q[0] === hid);
      if (f) { const n = spend(Math.min(f[1], hd - done)); f[1] -= n; gain(n); if (f[1] <= 0) { R.foes = R.foes.filter(q => q !== f); gain(200); charge(w, 1, now); } }
      me.hid = hid; me.hd = hd;
    }
  }
  if (s.d > prev.d && prev.r === s.r && !R.foes.length) {
    const n = spend(Math.min(R.hp, s.d - prev.d)); R.hp -= n; gain(n);
    if (R.hp <= 0) {
      R.layer++; for (const q of raiders(w)) q.score = Math.min(N.maxScore, q.score + 500); charge(w, 3, now);
      if (R.layer >= N.layers) { R.st = 1; R.end = now + N.restMs; R.caches = []; for (const q of raiders(w)) q.score = Math.min(N.maxScore, q.score + 2000); }
      else layer(w, now);
    }
  }
  if (s.c && s.c !== prev.c) { const i = R.caches.findIndex(c => c[0] === s.c); if (i >= 0) { R.caches.splice(i, 1); gain(300); R.by = seatId; } }
  return w;
}

// Saved progress: where the story stands (chapter, scene, step, the step inside a branch and the
// choice taken in that scene), the score so far in the chapter, bitmasks of finished chapters and
// examined details, choices made, and a few totals.
export const LIMITS = { ch: 23, sc: 63, step: 255, sub: 255, pick: 4, pts: N.maxScore, done: (1 << 24) - 1, best: N.maxScore, raid: N.maxScore, total: 1e9, looks: (1 << 30) - 1, flags: 0xffff };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => keys(d, Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m));
