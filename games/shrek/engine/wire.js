// Live play rules, shared by the browser and the realtime hub. No imports.

export const ROAD = 'road-v1', ARENA = 'arena-v1', SEATS = 4;
export const BOARDS = { story: 'story-v1', arena: 'arena-v1' };
export const MAX = { pos: 30000, score: 9999999, clip: 1023, who: 63, place: 2 ** 31, hit: 80, cmds: 6, count: 1e7 };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (o, ...k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.prototype.hasOwnProperty.call(o, x));
const tuple = (a, n) => Array.isArray(a) && a.length === n;
export const q = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v) || 0));

// Bodies anyone may appear as. Order is part of the protocol.
export const BODIES = ['shrek', 'donkey', 'fiona', 'fiona:ogre', 'shrek:helmet', 'fiona:bride', 'fiona:ogrebride', 'shrek:groom', 'gingy', 'farquaad', 'hood', 'pinocchio', 'pig', 'wolf', 'merryman', 'knight', 'villager', 'villager:farmer', 'donkey:party', 'farquaad:nightshirt', 'gingy:mended', 'gingy:legless', 'shrek:bath', 'guard', 'captain', 'dwarf', 'villagerf'];
export const HEROES = [0, 1, 2, 3];
export const EMOTES = ['wave', 'cheer', 'laugh', 'dance', 'bow', 'flex'];
export const EV = { EMOTE: 0, HIT: 1, ROAR: 2, CHEER: 3 };

// b = [x, y, z (dm), yaw (crad), speed (dm/s), body, stance, act, actN, flags, hp%]
export const F = { AIR: 1, DOWN: 2, HIDE: 4, HOLD: 8, SNEAK: 16 };
const body = b => tuple(b, 11) && int(b[0], -MAX.pos, MAX.pos) && int(b[1], -MAX.pos, MAX.pos) && int(b[2], -MAX.pos, MAX.pos) && int(b[3], -315, 315) &&
  int(b[4], 0, 600) && int(b[5], 0, BODIES.length - 1) && int(b[6], 0, MAX.clip) && int(b[7], 0, MAX.clip) && int(b[8], 0, 255) && int(b[9], 0, 31) && int(b[10], 0, 100);

export function packBody(o) {
  const yaw = Math.atan2(Math.sin(o.yaw || 0), Math.cos(o.yaw || 0)), P = v => q(v * 10, -MAX.pos, MAX.pos);
  return [P(o.x), P(o.y), P(o.z), q(yaw * 100, -315, 315), q(o.speed * 10, 0, 600), q(o.who, 0, BODIES.length - 1), q(o.stance, 0, MAX.clip), q(o.act, 0, MAX.clip), (o.n || 0) & 255, q(o.flags, 0, 31), q(o.hp * 100, 0, 100)];
}
export const readBody = b => ({ x: b[0] / 10, y: b[1] / 10, z: b[2] / 10, yaw: b[3] / 100, speed: b[4] / 10, who: b[5], stance: b[6], act: b[7], n: b[8], flags: b[9], hp: b[10] / 100 });

// { n, k, w (place), i, v }
export function validEvent(e, prev) {
  if (!exact(e, 'n', 'k', 'w', 'i', 'v') || !int(e.n, (prev?.n ?? 0) + 1, 1e9) || !int(e.w, 0, MAX.place) || !int(e.i, 0, 1023) || !int(e.v, 0, 1000)) return false;
  if (e.k === EV.EMOTE) return e.i < EMOTES.length;
  return e.k === EV.HIT || e.k === EV.ROAR || e.k === EV.CHEER;
}

// ------------------------------------------------------------------ the road: companions in the story
// Good deeds by anyone in the company fill a shared pot. A full pot is a boon for all.
export const POT = 60;
export const validRoad = (s, prev) => exact(s, 'c', 's', 'w', 'b', 'd') && int(s.c, 0, 63) && int(s.s, 0, 63) && int(s.w, 0, MAX.place) && body(s.b) && int(s.d, prev?.d ?? 0, MAX.count);
export const roadInit = () => ({ pot: 0, boons: 0 });
export function roadReduce(w, s, prev) {
  if (!prev) return w;
  const add = Math.min(5, s.d - prev.d); if (add <= 0) return w;
  let pot = w.pot + add, boons = w.boons;
  if (pot >= POT) { pot -= POT; boons = Math.min(1e6, boons + 1); }
  return { pot, boons };
}

// ------------------------------------------------------------------ the arena: a refereed co-op tournament
// kind: [foe type, hp, m/s, reach m, windup ms]
export const KINDS = [['brawler', 50, 4, 1.7, 650], ['knight', 60, 3.6, 1.9, 650], ['guard', 45, 3.8, 2.2, 650], ['lancer', 50, 4, 2.6, 700], ['merryman', 40, 4.4, 1.7, 600], ['archer', 30, 3.6, 11, 800], ['acrobat', 40, 5.2, 1.9, 600], ['brute', 160, 2.8, 2.3, 850]];
export const ST = { WALK: 0, WIND: 1, SWING: 2, REEL: 3, DOWN: 4, STUN: 5, DEAD: 6 };
export const PH = { WAIT: 0, FIGHT: 1, OVER: 2, WON: 3 };
export const OP = { HIT: 0, HEAVY: 1, STUN: 2 };
export const A = { radius: 150, maxFoes: 10, waitMs: 4000, overMs: 6000, stepMs: 100, budget: 260, perSec: 160, rounds: 10 };

// a = [op, foeId, dmg]
const validOp = o => tuple(o, 3) && int(o[0], 0, 2) && int(o[1], 0, 65535) && int(o[2], 0, MAX.hit);
// { g (match), b, n, q }
export const validArena = (s, prev) => exact(s, 'g', 'b', 'n', 'q') && int(s.g, 0, 1e6) && body(s.b) && int(s.n, prev?.n ?? 0, MAX.count) &&
  Array.isArray(s.q) && s.q.length <= MAX.cmds && s.q.length <= s.n && s.q.every(validOp);

function rnd(w) { w.r = (Math.imul(w.r, 1664525) + 1013904223) >>> 0; return w.r / 4294967296; }

export function arenaInit(seed = 1) {
  return { r: seed >>> 0, g: 1, ph: PH.WAIT, until: 0, t: 0, wave: 0, left: 0, id: 0, kos: 0, foes: [], seats: {} };
}
function fresh(w, now) { Object.assign(w, { g: w.g + 1, ph: PH.WAIT, until: now + A.waitMs, wave: 0, left: 0, kos: 0, foes: [] }); for (const k in w.seats) Object.assign(w.seats[k], { k: 0, d: 0, up: 1, ok: 0 }); }

export function arenaPresence(w, seats, now) {
  const here = new Set();
  for (const s of seats) { here.add(String(s.seatId)); (w.seats[s.seatId] ||= seat()).on = s.online ? 1 : 0; }
  for (const k in w.seats) if (!here.has(k)) delete w.seats[k];
  if (!w.until) { w.until = now + A.waitMs; w.t = now; }
}
const seat = () => ({ x: 0, z: 0, up: 1, ok: 0, on: 1, k: 0, d: 0, bud: A.budget, seen: 0 });
const players = w => Object.entries(w.seats).filter(([, m]) => m.on && m.seen);

function spawn(w, n) {
  const pool = Math.min(KINDS.length, 3 + w.wave), boss = w.wave % 5 === 0 && w.left === 1;
  const kind = boss ? 7 : Math.floor(rnd(w) * pool), K = KINDS[kind];
  const hp = Math.round(K[1] * (1 + 0.5 * (n - 1)) * (1 + 0.1 * w.wave) * (boss ? 2.5 : 1));
  const a = rnd(w) * Math.PI * 2, r = A.radius - 10;
  w.id = (w.id + 1) % 65536; w.left--;
  // [id, kind, x, z, hp, max, state, target, ms left, cooldown, swing count]
  w.foes.push([w.id, kind, Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r), hp, hp, ST.WALK, 0, 0, 800 + Math.round(rnd(w) * 1500), 0]);
}

export function arenaTick(w, now) {
  if (!w.t) { w.t = now; w.until = now + A.waitMs; return true; }
  const dt = Math.min(500, now - w.t); if (dt < A.stepMs) return false;
  w.t = now;
  const P = players(w); if (!P.length) return false;
  for (const [, m] of P) m.bud = Math.min(A.budget, m.bud + A.perSec * dt / 1000);
  const alive = P.filter(([, m]) => m.up);
  if (w.ph >= PH.OVER) { if (now >= w.until) { fresh(w, now); return true; } return false; }
  if (w.ph === PH.WAIT) {
    if (now < w.until) return false;
    w.wave++; w.left = Math.min(24, 3 + w.wave + 2 * (P.length - 1)); w.ph = PH.FIGHT; w.foes = [];
    for (const k in w.seats) { w.seats[k].up = 1; w.seats[k].ok = 0; }
    return true;
  }
  if (!alive.length) { w.ph = PH.OVER; w.until = now + A.overMs; return true; }
  const cap = Math.min(A.maxFoes, 3 + P.length + Math.floor(w.wave / 3));
  let live = w.foes.filter(f => f[6] !== ST.DEAD).length;
  w.foes = w.foes.filter(f => f[6] !== ST.DEAD || (f[8] -= dt) > 0);
  while (w.left > 0 && live < cap) { spawn(w, P.length); live++; }
  if (!live && !w.left) { if (w.wave >= A.rounds) { w.ph = PH.WON; w.until = now + A.overMs; w.foes = []; return true; } w.ph = PH.WAIT; w.until = now + A.waitMs; w.foes = []; return true; }
  let busy = w.foes.filter(f => f[6] === ST.WIND || f[6] === ST.SWING).length; const tokens = 1 + P.length + Math.floor(w.wave / 4);
  for (const f of w.foes) {
    const K = KINDS[f[1]]; if (f[6] === ST.DEAD) continue;
    if (f[6] !== ST.WALK) { f[8] -= dt; if (f[8] > 0) continue; if (f[6] === ST.WIND) { f[6] = ST.SWING; f[8] = 500; f[10] = (f[10] + 1) & 255; } else { f[6] = ST.WALK; f[8] = 0; f[9] = 700 + Math.round(rnd(w) * 1400); } continue; }
    let best = null, bd = 1e9;
    for (const [id, m] of alive) { const d = Math.hypot(m.x - f[2], m.z - f[3]) * (+id === f[7] ? 0.7 : 1); if (d < bd) { bd = d; best = [+id, m]; } }
    f[7] = best[0]; const m = best[1], dx = m.x - f[2], dz = m.z - f[3], d = Math.hypot(dx, dz) || 1, reach = K[3] * 10 + 4;
    f[9] -= dt;
    const eager = f[9] <= 0 && busy < tokens;
    if (eager && d <= reach + 4) { f[6] = ST.WIND; f[8] = K[4]; busy++; continue; }
    const want = eager ? reach * 0.6 : f[1] === 5 ? 90 : 38; let mx = 0, mz = 0;
    if (d > want + 3) { mx = dx / d; mz = dz / d; } else if (d < want - 10 && !eager) { mx = -dx / d * 0.6; mz = -dz / d * 0.6; }
    else if (!eager) { const o = f[0] & 1 ? 0.35 : -0.35; mx = -dz / d * o; mz = dx / d * o; }
    for (const o of w.foes) if (o !== f && o[6] !== ST.DEAD) { const ox = f[2] - o[2], oz = f[3] - o[3], od = Math.hypot(ox, oz); if (od < 12 && od > 0.01) { mx += ox / od * 0.8; mz += oz / od * 0.8; } }
    const sp = K[2] * 10 * dt / 1000; place(f, f[2] + mx * sp, f[3] + mz * sp);
  }
  return true;
}
function place(f, x, z) { const r = Math.hypot(x, z), k = r > A.radius ? A.radius / r : 1; f[2] = Math.round(x * k * 10) / 10; f[3] = Math.round(z * k * 10) / 10; }

export function arenaReduce(w, s, prev, { seatId }) {
  const m = (w.seats[seatId] ||= seat());
  m.x = Math.max(-A.radius - 20, Math.min(A.radius + 20, s.b[0])); m.z = Math.max(-A.radius - 20, Math.min(A.radius + 20, s.b[2])); m.seen = 1;
  if (s.g !== w.g) return w;
  // Falling counts only after the seat has stood up in this round.
  if (w.ph === PH.FIGHT) { if (!(s.b[9] & F.DOWN)) m.ok = 1; else if (m.ok) m.up = 0; }
  const news = Math.min(s.q.length, s.n - (prev?.n ?? 0));
  for (const [op, id, dmg] of s.q.slice(s.q.length - news)) {
    if (w.ph !== PH.FIGHT || !m.up) break;
    const f = w.foes.find(o => o[0] === id); if (!f || f[6] === ST.DEAD || Math.hypot(f[2] - m.x, f[3] - m.z) > 160) continue;
    const d = Math.min(f[4], dmg, Math.floor(m.bud)); if (d <= 0 && op !== OP.STUN) continue;
    m.bud -= d; m.d += d; f[4] -= d;
    if (f[4] <= 0) { f[6] = ST.DEAD; f[8] = 1500; m.k++; w.kos++; continue; }
    const dx = f[2] - m.x, dz = f[3] - m.z, l = Math.hypot(dx, dz) || 1;
    if (op === OP.STUN) { f[6] = ST.STUN; f[8] = 2000; }
    else if (op === OP.HEAVY) { f[6] = ST.DOWN; f[8] = 1300; place(f, f[2] + dx / l * 14, f[3] + dz / l * 14); }
    else if (f[6] !== ST.DOWN && f[6] !== ST.STUN && !(f[1] === 7 && f[6] === ST.WIND)) { f[6] = ST.REEL; f[8] = 350; place(f, f[2] + dx / l * 3, f[3] + dz / l * 3); }
  }
  return w;
}
export const arenaScore = (kos, dmg, waves) => Math.min(MAX.score, kos * 100 + Math.round(dmg) * 2 + waves * 250);
