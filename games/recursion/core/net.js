// Shared rules for live play. Runs on the hub and, offline, in the browser.
// No imports: the hub loads this file alone.
//
// One room carries two things:
//  - Echoes in the story. Players in the same place see each other as faint figures
//    from another timeline, and every objective anyone finishes fills a shared meter.
//  - The Case. Investigators split across two timelines, compare the same evidence
//    in both, and name the person who used the memory chair before the anniversary.

export const MODE = 'echo-v1';
export const N = {
  seats: 8, caseZone: 1000, maxScore: 9999990, maxCount: 1e9,
  linkGoal: 10, surgeMs: 30000, linkCap: 3,
  sites: 8, diffs: 3, suspects: 4, rooms: 4, names: 12,
  caseMs: 150000, penaltyMs: 20000, restMs: 12000, lookGapMs: 400, crossMs: 6000,
};
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const KEYS = ['z', 'p', 'f', 'l', 'r', 'o', 'a'];
// z: place index or caseZone. p: [x, z, yaw] in cm and centiradians. f: timeline (0 live, 1 gray).
// l: objectives finished. r: case round. o: bitmask of evidence examined (bit site*2+timeline). a: 1 + suspect accused.
export function validState(s, prev) {
  if (!keys(s, KEYS)) return false;
  return int(s.z, 0, N.caseZone) && Array.isArray(s.p) && s.p.length === 3 && s.p.every(v => int(v, -100000, 100000)) &&
    int(s.f, 0, 1) && int(s.l, prev ? prev.l : 0, N.maxCount) && int(s.r, 0, N.maxCount) && int(s.o, 0, (1 << (N.sites * 2)) - 1) && int(s.a, 0, N.suspects);
}
export const validEvent = (e, prev) => keys(e, ['n', 'e']) && int(e.n, (prev ? prev.n : 0) + 1, N.maxCount) && int(e.e, 0, 3);
export const SIGNALS = ['Check this one', 'I have this side', 'Ready to name them', 'Good work'];
export const blankState = () => ({ z: 0, p: [0, 0, 0], f: 0, l: 0, r: 0, o: 0, a: 0 });

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }
const pick = (w, n) => Math.floor(rand(w) * n);
function shuffle(w, a) { for (let i = a.length - 1; i > 0; i--) { const j = pick(w, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export const initial = seed => ({ seed: seed >>> 0, link: 0, surge: 0, surges: 0, seats: [], kase: null, round: 0 });
const team = w => w.seats.filter(s => s.on && s.inv);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) w.seats.push(s = { id: o.seatId, on: true, inv: false, side: 0, score: 0, at: 0, found: 0 });
    s.on = !!o.online;
  }
  settle(w, now);
}
function settle(w, now) {
  if (!w.seats.some(s => s.inv)) w.kase = null;
  else if (!w.kase && team(w).length) open(w, now, 1);
}

// Each suspect has three traits in 0..2. Every decoy shares exactly two with the culprit,
// so all three differences are needed to be sure.
function open(w, now, level) {
  w.round = Math.min(N.maxCount, w.round + 1);
  const truth = [pick(w, 3), pick(w, 3), pick(w, 3)];
  const sus = shuffle(w, [truth, ...[0, 1, 2].map(k => truth.map((v, i) => (i === k ? (v + 1 + pick(w, 2)) % 3 : v)))]);
  const names = shuffle(w, [...Array(N.names).keys()]).slice(0, N.suspects);
  const sites = shuffle(w, [...Array(N.sites).keys()]);
  // ev[site] = [live value, gray value, trait or -1]
  const ev = sites.map(() => { const v = pick(w, 6); return [v, v, -1]; });
  for (let k = 0; k < N.diffs; k++) { const e = ev[sites[k]]; e[1] = (e[0] + 1 + pick(w, 5)) % 6; e[2] = k; }
  const prevRoom = w.kase ? w.kase.room : -1;
  const room = prevRoom < 0 ? pick(w, N.rooms) : (prevRoom + 1 + pick(w, N.rooms - 1)) % N.rooms;
  w.kase = { r: w.round, room, level, st: 0, t0: now, end: now + N.caseMs - Math.min(5, level - 1) * 10000, sus, names, ev, seen: 0, out: 0, who: sus.indexOf(truth), by: 0 };
  for (const s of w.seats) { s.score = 0; s.found = 0; }
}
export const compared = (K, i) => ((K.seen >> (i * 2)) & 3) === 3;
export function known(K) { const out = [-1, -1, -1]; K.ev.forEach((e, i) => { if (e[2] >= 0 && compared(K, i)) out[e[2]] = K.sus[K.who][e[2]]; }); return out; }

function charge(w, n, now) {
  if (w.surge > now || n <= 0) return;
  w.link = Math.min(N.linkGoal, w.link + n);
  if (w.link >= N.linkGoal) { w.surge = now + N.surgeMs; w.surges = Math.min(N.maxCount, w.surges + 1); }
}
export function tick(w, now) {
  let ch = false;
  if (w.surge && now >= w.surge) { w.surge = 0; w.link = 0; ch = true; }
  const K = w.kase; if (!K || now < K.end) return ch;
  if (K.st === 0) { K.st = 2; K.end = now + N.restMs; }
  else open(w, now, K.st === 1 ? Math.min(9, K.level + 1) : K.level);
  return true;
}
const gain = (s, n) => { s.score = Math.min(N.maxScore, s.score + n); };

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const inv = s.z === N.caseZone;
  if (inv !== me.inv) {
    me.inv = inv;
    if (inv) { const t = team(w).filter(q => q !== me), a = t.filter(q => q.side === 0).length; me.side = a > t.length - a ? 1 : 0; }
    settle(w, now);
  }
  if (!prev) return w; // the first sample is a baseline
  charge(w, Math.min(N.linkCap, s.l - prev.l), now);
  const K = w.kase;
  if (!inv || !K || K.st !== 0 || s.r !== K.r) return w;
  const fresh = s.o & ~K.seen;
  if (fresh && now - me.at >= N.lookGapMs) {
    const bit = 31 - Math.clz32(fresh & -fresh), i = bit >> 1;
    K.seen |= 1 << bit; me.at = now; me.found++; gain(me, 50);
    if (compared(K, i)) gain(me, K.ev[i][2] >= 0 ? 150 : 50);
  }
  if (s.a && s.a !== (prev.r === s.r ? prev.a : 0)) {
    const k = s.a - 1;
    if (k === K.who) {
      // proof pays better than a lucky guess
      const proof = known(K).filter(v => v >= 0).length;
      const bonus = 100 + proof * 150 + Math.floor(Math.max(0, K.end - now) / 1000) * (proof + 2);
      K.st = 1; K.end = now + N.restMs; K.by = seatId;
      for (const q of team(w)) gain(q, bonus);
      charge(w, 3, now);
    } else if (!(K.out & (1 << k))) { K.out |= 1 << k; K.end = Math.max(now, K.end - N.penaltyMs); }
  }
  return w;
}

// Saved progress: chapter, scene, step and the place within that step, the score so far in that chapter, a bitmask of
// finished chapters, the best chapter score, the best case score and cases solved.
export const LIMITS = { ch: 23, sc: 31, step: 63, sub: 255, pts: N.maxScore, done: (1 << 24) - 1, best: N.maxScore, kase: N.maxScore, solved: 1e6, at: 4e9 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => keys(d, Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m));
// Finished chapters and records only grow; the newer checkpoint wins.
export function merge(a, b) {
  const n = b.at > a.at ? b : a;
  return { ...n, done: a.done | b.done, best: Math.max(a.best, b.best), kase: Math.max(a.kase, b.kase), solved: Math.max(a.solved, b.solved) };
}
