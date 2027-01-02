// Shared rules for live play. Runs on the hub and, offline, in the browser.
// No imports: the hub loads this file alone.
//
// One room carries two things:
//  - Presence. Objectives finished by anyone charge the shared allocation; when it fills, everyone gets a surge.
//  - The System. Players who join the co-op map grow one network together against purges.

export const MODE = 'system-v1';
export const N = {
  seats: 8, chargeGoal: 10, surgeMs: 20000, chargeCap: 3,
  nodes: 24, claimNeed: 160, purgeNeed: 80, perSec: 70, burst: 90, heatPer: 8, heatCool: 2.5, heatMax: 100,
  roundMs: 180000, restMs: 9000, purgeMs: 6500, warnMs: 6000, goal: 16,
  maxScore: 9999990, maxCount: 1e9, coopZone: 1000,
};
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const KEYS = ['z', 'p', 'f', 'l', 'r', 'n', 'w', 'k'];
// z: zone. p: [x, z, yaw] in cm and centiradians. f: flags. l: objectives finished.
// r: co-op round. n: node being worked (-1 none). w: total work done on it. k: chapter.
export function validState(s, prev) {
  if (!keys(s, KEYS)) return false;
  return int(s.z, 0, N.coopZone) && Array.isArray(s.p) && s.p.length === 3 && s.p.every(v => int(v, -100000, 100000)) && int(s.f, 0, 15) &&
    int(s.l, prev ? prev.l : 0, N.maxCount) && int(s.r, 0, N.maxCount) && int(s.n, -1, N.nodes - 1) && int(s.w, 0, 100000) && int(s.k, 0, 99);
}
export const validEvent = (e, prev) => keys(e, ['n', 'e']) && int(e.n, (prev ? prev.n : 0) + 1, N.maxCount) && int(e.e, 0, 3);
export const SIGNALS = ['Over here', 'Well played', 'Help me hold this', 'Going in'];
export const blankState = () => ({ z: 0, p: [0, 0, 0], f: 0, l: 0, r: 0, n: -1, w: 0, k: 0 });

// Cities of the shared map: [name, lon, lat].
export const CITIES = [
  ['Chicago', -87.6, 41.9], ['Detroit', -83.0, 42.3], ['Toronto', -79.4, 43.7], ['St. Louis', -90.2, 38.6], ['Minneapolis', -93.3, 45.0], ['Cleveland', -81.7, 41.5],
  ['Pittsburgh', -80.0, 40.4], ['Washington', -77.0, 38.9], ['New York', -74.0, 40.7], ['Boston', -71.1, 42.4], ['Montreal', -73.6, 45.5], ['Atlanta', -84.4, 33.7],
  ['Nashville', -86.8, 36.2], ['Miami', -80.2, 25.8], ['Houston', -95.4, 29.8], ['Dallas', -96.8, 32.8], ['Kansas City', -94.6, 39.1], ['Denver', -105.0, 39.7],
  ['Ogden', -112.0, 41.2], ['Phoenix', -112.1, 33.4], ['San Diego', -117.2, 32.7], ['Los Angeles', -118.2, 34.1], ['San Francisco', -122.4, 37.8], ['Seattle', -122.3, 47.6],
];
export const LINKS = [[0, 1], [0, 3], [0, 4], [0, 16], [0, 12], [1, 2], [1, 5], [2, 10], [2, 8], [5, 6], [6, 7], [6, 8], [7, 8], [8, 9], [9, 10], [7, 11], [3, 12], [12, 11], [11, 13], [12, 15],
  [3, 16], [4, 16], [14, 15], [14, 11], [15, 16], [15, 17], [16, 17], [4, 17], [17, 18], [17, 19], [18, 19], [18, 22], [18, 23], [19, 20], [20, 21], [21, 22], [22, 23], [19, 21]];
export const NEAR = CITIES.map((_, i) => LINKS.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }
export function initial(seed) { return { seed: seed >>> 0, charge: 0, surge: 0, surges: 0, seats: [], sys: null, round: 0 }; }
const players = w => w.seats.filter(s => s.on && s.coop);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) w.seats.push(s = { id: o.seatId, on: true, coop: false, score: 0, budget: N.burst, at: now, n: -1, w: 0 });
    s.on = !!o.online;
  }
  settle(w, now);
}
function settle(w, now) {
  if (w.sys && !w.seats.some(s => s.coop)) w.sys = null;
  if (!w.sys && players(w).length) start(w, now, 1);
}
// own[i]: 0 free, 1 held. work[i]: progress. purge: [[node, deadline, work left]]
function start(w, now, depth) {
  w.round = Math.min(N.maxCount, w.round + 1);
  const n = Math.max(1, players(w).length);
  w.sys = { r: w.round, depth, st: 0, end: now + N.roundMs, own: Array(N.nodes).fill(0), work: Array(N.nodes).fill(0), heat: 0, purge: [], next: now + N.purgeMs + 3000, at: now,
    goal: goalFor(n, depth), need: needFor(n, depth), lock: 0 };
  w.sys.own[0] = 1;
  for (const s of w.seats) { s.score = 0; s.n = -1; s.w = 0; }
}
// More hands make each city dearer and ask for more of them, so a crowd still has work to do.
// The price grows slower than the crowd, so that one player alone still takes a city in good time.
const crowd = n => 1 + Math.min(1, Math.max(0, n - 1)) * 0.6 + Math.max(0, n - 2) * 0.35;
const needFor = (n, depth) => Math.round(N.claimNeed * crowd(n) * (1 + (depth - 1) * 0.1));
const goalFor = (n, depth) => Math.min(N.nodes, N.goal + (Math.max(1, n) - 1) * 2 + (depth - 1));
export const held = S => S.own.reduce((a, b) => a + b, 0);
export const reachable = (S, i) => !S.own[i] && NEAR[i].some(j => S.own[j]);
function charge(w, n, now) {
  if (w.surge > now || n <= 0) return;
  w.charge = Math.min(N.chargeGoal, w.charge + n);
  if (w.charge >= N.chargeGoal) { w.surge = now + N.surgeMs; w.surges = Math.min(N.maxCount, w.surges + 1); }
}
function finish(w, now, won) {
  const S = w.sys; S.st = won ? 1 : 2; S.end = now + N.restMs; S.purge = [];
  if (won) { for (const s of players(w)) s.score = Math.min(N.maxScore, s.score + 1000 + Math.round((S.left || 0) / 1000) * 10); charge(w, 3, now); }
}

export function tick(w, now) {
  let ch = false;
  if (w.surge && now >= w.surge) { w.surge = 0; w.charge = 0; ch = true; }
  const S = w.sys; if (!S) return ch;
  if (S.st !== 0) { if (now >= S.end) { start(w, now, S.st === 1 ? Math.min(6, S.depth + 1) : S.depth); return true; } return ch; }
  const dt = Math.max(0, now - S.at) / 1000;
  if (dt >= 0.5) { S.at = now; if (S.heat > 0) { S.heat = Math.max(0, Math.round((S.heat - dt * N.heatCool) * 10) / 10); ch = true; } }
  for (const p of S.purge.filter(p => now >= p[1])) { S.own[p[0]] = 0; S.work[p[0]] = 0; ch = true; }
  S.purge = S.purge.filter(p => now < p[1]);
  if (now >= S.next) {
    const n = Math.max(1, players(w).length);
    S.next = now + Math.max(1500, Math.round(N.purgeMs / (1 + (n - 1) * 0.6) * (1 - (S.depth - 1) * 0.08) * (S.heat > 60 ? 0.7 : 1)));
    const open = S.own.map((o, i) => (o && i && !S.purge.some(p => p[0] === i) ? i : -1)).filter(i => i >= 0);
    if (open.length > 1 && S.purge.length < 2 + n) { S.purge.push([open[Math.floor(rand(w) * open.length)], now + N.warnMs, N.purgeNeed]); ch = true; }
  }
  if (now >= S.end) { finish(w, now, false); ch = true; }
  return ch;
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const coop = s.z === N.coopZone;
  if (coop !== me.coop) { me.coop = coop; settle(w, now); if (w.sys) { const S = w.sys, need = needFor(players(w).length, S.depth); S.work = S.work.map(v => Math.min(need - 1, Math.round(v * need / S.need))); S.need = need; if (S.st === 0) S.goal = Math.min(N.nodes, Math.max(goalFor(players(w).length, S.depth), held(S) + 1)); } }
  me.budget = Math.min(N.burst, me.budget + Math.max(0, now - me.at) / 1000 * N.perSec * (w.surge > now ? 1.4 : 1)); me.at = now;
  if (!prev) return w; // the first sample is a baseline
  charge(w, Math.min(N.chargeCap, s.l - prev.l), now);
  const S = w.sys;
  if (!coop || !S || S.st !== 0 || s.r !== S.r || s.n < 0) return w;
  const done = me.n === s.n ? me.w : 0; me.n = s.n; me.w = s.w;
  let n = Math.max(0, Math.min(s.w - done, Math.floor(me.budget))); if (!n) return w;
  const gain = v => { me.score = Math.min(N.maxScore, me.score + v); };
  const p = S.purge.find(q => q[0] === s.n);
  if (p) {
    n = Math.min(n, p[2]); me.budget -= n; p[2] -= n;
    if (p[2] <= 0) { S.purge = S.purge.filter(q => q !== p); gain(150); }
  } else if (reachable(S, s.n) && now >= S.lock) {
    n = Math.min(n, S.need - S.work[s.n]); me.budget -= n; S.work[s.n] += n;
    if (S.work[s.n] >= S.need) {
      S.own[s.n] = 1; S.work[s.n] = 0; gain(200); S.heat = Math.min(N.heatMax, Math.round(S.heat + N.heatPer * N.claimNeed / S.need));
      if (held(S) >= S.goal) { S.left = S.end - now; finish(w, now, true); }
      else if (S.heat >= N.heatMax) { S.lock = now + 4000; S.heat = 60; S.next = now; }
    }
  }
  return w;
}

// Saved progress. ch/sc/step/sub place the player in the story; pick holds the choices taken in that scene.
// done and done2 are bitmasks of finished chapters; seen counts optional details found.
export const LIMITS = { ch: 37, sc: 15, step: 255, sub: 255, pick: 255, items: 255, pts: N.maxScore, done: 0xfffff, done2: 0xfffff, best: N.maxScore, coop: N.maxScore, seen: 999, total: 1e9 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => keys(d, Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m));
