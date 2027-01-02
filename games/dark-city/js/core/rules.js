// Rules shared by the browser and the live hub. No imports.
//
// echo-v1: players in the story. Deeds fill a shared Will; a full Will steadies
// everyone. Now and then the machines stir and the group resists together.
// shift-v1: Midnight Shift. The machines seize buildings in one district and
// the strays hold them back until the clocks start again.

export const ECHO = 'echo-v1', SHIFT = 'shift-v1';
export const R = {
  seats: 6, lim: 20000, maxCount: 1e6, maxScore: 50000,
  willGoal: 24, aidMs: 12000, surgeMs: 20000, tremorEvery: 100000, tremorMs: 12000,
  roundMs: 150000, restMs: 12000, blocks: 12, stepMs: 250, reach: 75,
  takeSec: 22, holdSec: 4.5, allow: 4, allyPush: 0.55,
};
export const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const up = (s, p, k) => int(s[k], p ? p[k] : 0, R.maxCount);
const bump = (v, n = 1) => Math.min(R.maxCount, v + n);
const pose = s => int(s.x, -R.lim, R.lim) && int(s.y, -R.lim, R.lim) && int(s.z, -R.lim, R.lim) && int(s.r, 0, 628) && int(s.a, 0, 7);
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export const enc = (p, yaw, a) => ({ x: ci(p[0] * 10, -R.lim, R.lim), y: ci(p[1] * 10, -R.lim, R.lim), z: ci(p[2] * 10, -R.lim, R.lim), r: ci((((yaw % 6.2832) + 6.2832) % 6.2832) * 100, 0, 628), a });
export const dec = s => ({ x: s.x / 10, y: s.y / 10, z: s.z / 10, ry: s.r / 100, act: s.a });
export const ACT = { idle: 0, walk: 1, run: 2, tune: 3, hidden: 4, strike: 5, down: 6, air: 7 };

function seatAll(w, seats, make) {
  w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.id));
  for (const { seatId, online } of seats) { const p = w.seats.find(q => q.id === seatId); if (p) p.on = online; else if (w.seats.length < R.seats) w.seats.push({ id: seatId, on: online, ...make() }); }
}
const online = w => w.seats.filter(p => p.on).length;

// ---------------------------------------------------------------- echo
// s scene, i beat, m found mask, d deeds, c chapters, k aid, o tremor answered
const EK = ['s', 'i', 'm', 'x', 'y', 'z', 'r', 'a', 'd', 'c', 'k', 'o'];
export const validEcho = (s, p) => exact(s, EK) && pose(s) && int(s.s, 0, 511) && int(s.i, 0, 255) && int(s.m, 0, 65535) && up(s, p, 'd') && up(s, p, 'c') && up(s, p, 'k') && int(s.o, 0, R.maxCount);
export const validEvent = (e, p) => exact(e, ['n', 'k', 'x', 'z']) && int(e.n, (p?.n ?? 0) + 1, 1e9) && int(e.k, 0, 3) && int(e.x, -R.lim, R.lim) && int(e.z, -R.lim, R.lim);
function credit(w, n, now) { if (w.until > now) return; w.will = Math.min(R.willGoal, w.will + n); if (w.will >= R.willGoal) { w.surges = bump(w.surges); w.until = now + R.surgeMs; } }
function settle(w, now, held) { w.tremor = { n: w.tremor.n, live: false, end: 0, need: 0, by: [], held }; if (held) credit(w, 8, now); w.next = now + R.tremorEvery; }
export const echo = {
  initial: () => ({ seats: [], will: 0, surges: 0, until: 0, aids: 0, aidBy: 0, next: 0, tremor: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
  presence(w, seats, now) { seatAll(w, seats, () => ({ aid: 0, dT: 0, cT: 0 })); if (!w.next) w.next = now + R.tremorEvery / 2; },
  tick(w, now) {
    let ch = false;
    if (w.until && now >= w.until) { w.until = 0; w.will = 0; ch = true; }
    if (w.tremor.live && now >= w.tremor.end) { settle(w, now, w.tremor.by.length >= w.tremor.need); ch = true; }
    else if (!w.tremor.live && w.next && now >= w.next) {
      const n = online(w);
      if (n >= 2) { w.tremor = { n: bump(w.tremor.n), live: true, end: now + R.tremorMs, need: Math.ceil(n / 2), by: [], held: false }; ch = true; } else w.next = now + R.tremorEvery / 3;
    }
    return ch;
  },
  reduce(w, s, p, { seatId, now }) {
    const me = w.seats.find(q => q.id === seatId); if (!me) return w;
    if (p) {
      if (s.d > p.d && now >= me.dT) { me.dT = now + 1000; credit(w, Math.min(3, s.d - p.d), now); }
      if (s.c > p.c && now >= me.cT) { me.cT = now + 10000; credit(w, 8, now); }
      if (s.k > p.k && now >= me.aid) { me.aid = now + R.aidMs; w.aids = bump(w.aids); w.aidBy = seatId; credit(w, 2, now); }
    }
    const t = w.tremor;
    if (t.live && s.o === t.n && !t.by.includes(seatId) && t.by.length < R.seats) { t.by.push(seatId); if (t.by.length >= t.need) settle(w, now, true); }
    return w;
  },
};

// ---------------------------------------------------------------- shift
// Twelve buildings ring a square. Positions in metres.
export const block = i => { const a = i / R.blocks * Math.PI * 2, r = i % 2 ? 62 : 44; return [Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r)]; };
const rnd = w => { w.seed = (Math.imul(w.seed, 1103515245) + 12345) >>> 0; return (w.seed >>> 8) / 16777216; };
// n round, t building held + 1, f foes driven off, g memories gathered
const SK = ['n', 't', 'x', 'y', 'z', 'r', 'a', 'f', 'g'];
export const validShift = (s, p) => exact(s, SK) && pose(s) && int(s.n, 0, R.maxCount) && int(s.t, 0, R.blocks) && up(s, p, 'f') && up(s, p, 'g');
export const fronts = (players, level) => Math.min(6, 2 + Math.floor((players - 1) * 0.8) + Math.floor(level / 2));

function open(w, now) {
  Object.assign(w, { n: bump(w.n), live: true, start: now, end: now + R.roundMs, clock: now, spawn: now + 2500, saved: 0, lost: 0, won: false, foes: 0, b: Array(R.blocks).fill(0), st: Array(R.blocks).fill(0), grip: Array(R.blocks).fill(0), last: null });
  for (const p of w.seats) Object.assign(p, { t: 0, pts: 0, held: 0 });
}
function close(w, now, won) { w.live = false; w.won = won; w.end = now + R.restMs; w.level = won ? Math.min(6, w.level + 1) : Math.max(0, w.level - 1); if (won) w.wins = bump(w.wins); for (const p of w.seats) p.t = 0; }

export const shift = {
  initial: seed => ({ seats: [], seed: (seed >>> 0) || 1, n: 0, live: false, start: 0, end: 0, clock: 0, spawn: 0, saved: 0, lost: 0, won: false, level: 0, wins: 0, foes: 0, b: Array(R.blocks).fill(0), st: Array(R.blocks).fill(0), grip: Array(R.blocks).fill(0), ally: -1, last: null }),
  presence(w, seats, now) { seatAll(w, seats, () => ({ t: 0, pts: 0, held: 0, seen: 0, fT: 0, gT: 0 })); if (!w.n) open(w, now); },
  // st: 0 quiet, 1 seized, 2 lost. b: progress of the machines 0..100. grip: their hold 0..100.
  tick(w, now) {
    if (!w.n) return false;
    if (!w.live) { if (now >= w.end) { open(w, now); return true; } return false; }
    if (now - w.clock < R.stepMs) return false;
    const dt = Math.min(1, (now - w.clock) / 1000); w.clock = now;
    const players = Math.max(1, online(w)), heat = (now - w.start) / R.roundMs;
    let active = w.st.filter(s => s === 1).length;
    if (now >= w.spawn && active < fronts(players, w.level) + (heat > 0.6 ? 1 : 0)) {
      const free = w.st.map((s, i) => (s === 0 ? i : -1)).filter(i => i >= 0);
      if (free.length) { const i = free[Math.floor(rnd(w) * free.length)]; w.st[i] = 1; w.b[i] = 0; w.grip[i] = 100; active++; }
      w.spawn = now + Math.max(2500, 7000 - players * 700 - w.level * 400);
    }
    // a lone stray is helped by one unseen ally
    if (players === 1) { if (w.ally < 0 || w.st[w.ally] !== 1 || w.seats.some(p => p.t === w.ally + 1)) { let best = -1; w.st.forEach((s, i) => { if (s === 1 && !w.seats.some(p => p.t === i + 1) && (best < 0 || w.b[i] > w.b[best])) best = i; }); w.ally = best; } } else w.ally = -1;
    for (let i = 0; i < R.blocks; i++) {
      if (w.st[i] !== 1) continue;
      const hands = w.seats.filter(p => p.on && p.t === i + 1 && now - p.seen < 1500);
      // together is stronger than apart
      let push = hands.length ? 1 + (hands.length - 1) * 0.8 : 0;
      if (w.ally === i) push += R.allyPush;
      if (push > 0) {
        w.grip[i] = Math.max(0, w.grip[i] - push * dt * 100 / (R.holdSec * (1 + w.level * 0.08)));
        w.b[i] = Math.max(0, w.b[i] - push * dt * 6);
        for (const p of hands) p.pts = Math.min(R.maxScore, p.pts + Math.round(dt * 20));
        if (w.grip[i] <= 0) { w.st[i] = 0; w.b[i] = 0; w.saved++; w.last = { i, k: 1, n: w.saved + w.lost }; for (const p of hands) { p.held++; p.pts = Math.min(R.maxScore, p.pts + 150); p.t = 0; } }
      } else {
        w.b[i] = Math.min(100, w.b[i] + dt * 100 / (R.takeSec * (1 - w.level * 0.05) * (1 - heat * 0.2)));
        if (w.b[i] >= 100) { w.st[i] = 2; w.lost++; w.last = { i, k: 0, n: w.saved + w.lost }; }
      }
    }
    for (let i = 0; i < R.blocks; i++) { w.b[i] = Math.round(w.b[i] * 10) / 10; w.grip[i] = Math.round(w.grip[i] * 10) / 10; }
    if (w.lost >= R.allow) close(w, now, false); else if (now >= w.end) close(w, now, true);
    return true;
  },
  reduce(w, s, p, { seatId, now }) {
    const me = w.seats.find(q => q.id === seatId); if (!me || !w.live || s.n !== w.n) return w;
    me.seen = now;
    let t = s.t;
    if (t) { const [bx, bz] = block(t - 1); if (w.st[t - 1] !== 1 || Math.hypot(s.x / 10 - bx, s.z / 10 - bz) > R.reach) t = 0; }
    me.t = t;
    if (p && s.f > p.f && now >= me.fT) { me.fT = now + 1500; w.foes = bump(w.foes); me.pts = Math.min(R.maxScore, me.pts + 60); }
    if (p && s.g > p.g && now >= me.gT) { me.gT = now + 1500; me.pts = Math.min(R.maxScore, me.pts + 40); }
    return w;
  },
};
export const shiftScore = (w, id) => { const p = w.seats.find(q => q.id === id); return Math.min(R.maxScore, (p?.pts || 0) + w.saved * 50 + (w.won ? 500 + w.level * 100 : 0)); };

// ---------------------------------------------------------------- save
export const SAVE = { ch: 63, sc: 63, bt: 255, done: 2 ** 30 - 1, best: R.maxScore, total: 1e7, mem: 1e5, shift: R.maxScore, soul: 1000 };
export const validSave = d => exact(d, Object.keys(SAVE)) && Object.entries(SAVE).every(([k, m]) => int(d[k], 0, m));
