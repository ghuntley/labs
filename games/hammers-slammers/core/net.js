// Rules shared by the live hub and offline play. No imports: the hub loads this file alone.
//
// Regiment net: kills and objectives from everyone in the room charge a meter. A full meter
// links every battery for a short combined fire mission.
// Joint operation: up to six commanders hold one firebase against waves the hub moves and owns.

export const MODE = 'regiment-v1';
export const N = {
  seats: 6, opZone: 100, goal: 24, surgeMs: 15000, cap: 4,
  waves: 6, baseHp: 3600, basePer: 1500, dps: 320, burst: 900, gapMs: 7000, restMs: 12000, opMs: 480000, stepMs: 200,
  maxFoes: 14, maxScore: 9999999, maxCount: 1e9, arena: 420,
};
// [unit, hp, speed m/s, stand-off m, damage per second to the firebase, score]
export const FOES = [
  ['t11', 220, 13, 110, 14, 150], ['apc', 160, 17, 90, 10, 120], ['gladius', 300, 15, 120, 18, 220], ['skorpion', 260, 14, 150, 20, 300],
  ['ecar', 200, 24, 90, 12, 180], ['m1', 480, 17, 120, 26, 400], ['sabre', 1100, 9, 120, 40, 600], ['laser', 360, 15, 120, 20, 260],
  ['jeep', 80, 24, 60, 6, 60], ['rapier', 190, 20, 100, 12, 160],
];
const WAVES = [[0, 1, 8, 0], [0, 9, 1, 4, 0], [2, 0, 3, 9, 1, 4], [2, 7, 5, 3, 4, 0], [6, 2, 9, 7, 4, 3], [5, 6, 5, 7, 3, 2, 4]];

const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const arr = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, lo, hi));
const KEYS = ['z', 'p', 'f', 'k', 'r', 'h'];
// z zone (0 none, 1.. chapter, opZone). p [x, z] in decimetres, [yaw, turret yaw] in centiradians.
// f flags: 1 alive, 2 combat car. k kills and objectives. r operation round. h three [foe id, total damage dealt to it] pairs.
export function validState(s, prev) {
  return keys(s, KEYS) && int(s.z, 0, N.opZone) && arr(s.p, 4, -20000, 20000) && int(s.f, 0, 3) &&
    int(s.k, prev ? prev.k : 0, N.maxCount) && int(s.r, 0, N.maxCount) && arr(s.h, 6, 0, N.maxCount);
}
export const blankState = () => ({ z: 0, p: [0, 0, 0, 0], f: 0, k: 0, r: 0, h: [0, 0, 0, 0, 0, 0] });
// e: 0-3 signals, 4 main gun shot, 5 light burst, 6 fire mission. t: [x, y, z] in metres.
export const SIGNALS = ['Contact here', 'Good shooting', 'Need support', 'Moving up'];
export const validEvent = (e, prev) => keys(e, ['n', 'e', 't']) && int(e.n, (prev ? prev.n : 0) + 1, N.maxCount) && int(e.e, 0, 6) && arr(e.t, 3, -3000, 3000);

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }
export function initial(seed) { return { seed: seed >>> 0, net: 0, surge: 0, surges: 0, seats: [], op: null, round: 0, nid: 1 }; }
const crew = w => w.seats.filter(s => s.on && s.op);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) w.seats.push(s = { id: o.seatId, on: true, op: false, score: 0, budget: N.burst, at: now, x: 0, z: 0, up: false, hit: [] });
    s.on = !!o.online;
  }
  settle(w, now);
}
const baseFor = n => N.baseHp + N.basePer * (Math.max(1, n) - 1);
function settle(w, now) {
  if (w.op && !w.seats.some(s => s.op)) w.op = null;
  if (!w.op && crew(w).length) start(w, now, 1);
  // reinforcements arriving mid-battle shore up the firebase
  const O = w.op, want = baseFor(crew(w).length);
  if (O && O.st === 0 && want > O.max) { O.hp = Math.round(O.hp / O.max * want); O.max = want; }
}
function start(w, now, depth) {
  w.round = Math.min(N.maxCount, w.round + 1);
  const hp = baseFor(crew(w).length);
  w.op = { r: w.round, depth, wave: 0, st: 0, hp, max: hp, foes: [], queue: [], next: now + 4000, end: now + N.opMs, at: now, dir: rand(w) * 6.283 };
  for (const s of w.seats) { s.score = 0; s.hit = []; }
}
function charge(w, n, now) {
  if (w.surge > now || n <= 0) return;
  w.net = Math.min(N.goal, w.net + n);
  if (w.net >= N.goal) { w.surge = now + N.surgeMs; w.surges = Math.min(N.maxCount, w.surges + 1); }
}
const gain = (s, n) => { s.score = Math.min(N.maxScore, s.score + Math.round(n)); };

function wave(w, now) {
  const O = w.op, n = Math.max(1, crew(w).length), list = WAVES[O.wave];
  O.queue = [];
  const count = Math.min(24, Math.round(list.length * (1 + (n - 1) * 0.6)));
  for (let i = 0; i < count; i++) { let t = list[i % list.length]; if (t === 6 && i >= list.length) t = 5; O.queue.push(t); }
  O.dir += 1.5 + rand(w) * 2; O.wave++; O.next = now;
}
function spawn(w) {
  const O = w.op, t = O.queue.shift(), F = FOES[t], n = Math.max(1, crew(w).length);
  const a = O.dir + (rand(w) - 0.5) * 1.6, hp = Math.round(F[1] * (1 + (O.depth - 1) * 0.25) * (t === 6 ? 1 + (n - 1) * 0.5 : 1));
  // [id, type, hp, max, x, z, yaw, target seat]
  O.foes.push([w.nid++, t, hp, hp, Math.round(Math.cos(a) * 330), Math.round(Math.sin(a) * 330), 0, 0]);
  const f = O.foes[O.foes.length - 1]; f[6] = Math.round(Math.atan2(f[4], f[5]) * 100) / 100;
}

export function tick(w, now) {
  let ch = false;
  if (w.surge && now >= w.surge) { w.surge = 0; w.net = 0; ch = true; }
  const O = w.op; if (!O) return ch;
  if (O.st !== 0) { if (now >= O.end) { start(w, now, O.st === 1 ? Math.min(9, O.depth + 1) : O.depth); return true; } return ch; }
  if (now - O.at < N.stepMs) return ch;
  const dt = Math.min(1, (now - O.at) / 1000); O.at = now;
  const C = crew(w); if (!C.length) return ch;
  if (O.queue.length && now >= O.next && O.foes.length < N.maxFoes) { spawn(w); O.next = now + 900; }
  else if (!O.queue.length && !O.foes.length) {
    if (O.wave > 0 && !O.paid) { O.paid = 1; O.next = now + N.gapMs; for (const s of C) gain(s, 300); O.hp = Math.min(O.max, O.hp + Math.round(O.max * 0.15)); }
    if (O.wave >= N.waves) { end(w, now, 1); return true; }
    if (now >= O.next) { O.paid = 0; wave(w, now); }
  }
  for (const f of O.foes) {
    const F = FOES[f[1]];
    // every third attacker goes for the nearest tank, the rest for the firebase
    let tx = 0, tz = 0, tgt = null;
    if (f[0] % 3 === 0) { let bd = 1e9; for (const s of C) { if (!s.up) continue; const d = Math.hypot(s.x - f[4], s.z - f[5]); if (d < bd) { bd = d; tgt = s; } } }
    if (tgt) { tx = tgt.x; tz = tgt.z; }
    f[7] = tgt ? tgt.id : 0;
    const dx = tx - f[4], dz = tz - f[5], d = Math.hypot(dx, dz) || 1;
    f[6] = Math.round(Math.atan2(-dx, -dz) * 100) / 100;
    if (d > F[3]) { const m = Math.min(d - F[3], F[2] * dt); f[4] += dx / d * m; f[5] += dz / d * m; }
    else { const m = F[2] * 0.15 * dt * (f[0] % 2 ? 1 : -1); f[4] += -dz / d * m; f[5] += dx / d * m; }
    if (!tgt && d < F[3] + 60) O.hp -= F[4] * 0.7 * dt * (1 + (O.depth - 1) * 0.2);
    for (const g of O.foes) if (g !== f) { const ex = f[4] - g[4], ez = f[5] - g[5], e = Math.hypot(ex, ez); if (e < 14 && e > 0.01) { f[4] += ex / e * 4 * dt; f[5] += ez / e * 4 * dt; } }
    f[4] = Math.round(f[4] * 10) / 10; f[5] = Math.round(f[5] * 10) / 10;
  }
  O.hp = Math.round(O.hp * 10) / 10;
  if (O.hp <= 0 || now >= O.end) end(w, now, 2);
  return true;
}
function end(w, now, st) {
  const O = w.op; O.st = st; O.end = now + N.restMs; O.foes = []; O.queue = []; O.hp = Math.max(0, O.hp);
  if (st === 1) { for (const s of crew(w)) gain(s, 1500 + O.hp / O.max * 1000); charge(w, 4, now); }
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const inOp = s.z === N.opZone;
  if (inOp !== me.op) { me.op = inOp; me.hit = []; settle(w, now); }
  me.x = Math.max(-N.arena, Math.min(N.arena, s.p[0] / 10)); me.z = Math.max(-N.arena, Math.min(N.arena, s.p[1] / 10)); me.up = !!(s.f & 1);
  me.budget = Math.min(N.burst, me.budget + Math.max(0, now - me.at) / 1000 * N.dps * (w.surge > now ? 1.5 : 1)); me.at = now;
  if (!prev) return w; // the first sample only sets a baseline
  charge(w, Math.min(N.cap, s.k - prev.k), now);
  const O = w.op;
  if (!inOp || !O || O.st !== 0 || s.r !== O.r) return w;
  for (let i = 0; i < 6; i += 2) {
    const id = s.h[i], tot = s.h[i + 1]; if (!id) continue;
    const f = O.foes.find(q => q[0] === id); if (!f) continue;
    let rec = me.hit.find(q => q[0] === id);
    if (!rec) { me.hit = me.hit.filter(q => O.foes.some(g => g[0] === q[0])); me.hit.push(rec = [id, 0]); }
    const want = tot - rec[1]; if (want <= 0) continue;
    rec[1] = tot;
    const n = Math.max(0, Math.min(want, f[2], Math.floor(me.budget))); me.budget -= n;
    f[2] -= n; gain(me, n / 4);
    if (f[2] <= 0) { O.foes = O.foes.filter(q => q !== f); gain(me, FOES[f[1]][5]); charge(w, 1, now); }
  }
  return w;
}

// Saved progress. ch/step/line: where the story stands. d0/d1: finished chapters. flags: choices.
// c*: the running contract (seed, month, strengths, log of results). up: refits bought with contract pay.
export const LIMITS = { ch: 63, step: 63, line: 63, pts: N.maxScore, d0: 0x3fffffff, d1: 0x3fffffff, flags: 0xffff, best: N.maxScore, op: N.maxScore, kills: 1e9, spared: 1e9,
  cseed: 0x7fffffff, cmon: 99, ca: 999, cb: 999, cpay: 1e9, cwon: 1e6, cup: 0xffff, cbank: 1e9, cscore: N.maxScore };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => keys(d, Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m));
