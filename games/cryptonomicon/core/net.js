// The Societas: live presence across the book, shared intel, and the
// Golgotha Dig, a co-op excavation. This module runs unchanged in the
// browser (offline, with AI partners) and on the realtime hub. No imports.

export const MODE = 'society-v1';
export const R = {
  seats: 8, chapters: 104, steps: 64, maxCmds: 4, coord: 2000,
  caches: 8, posts: 3, radius: 34, roundMs: 300000, restMs: 12000, goal: 6,
  digNeed: 12, crew: 3, rivalEveryMs: 30000, rivalFuseMs: 22000, actGapMs: 150, intelGapMs: 4000,
  ptsDecode: 150, ptsDig: 15, ptsOpen: 100, ptsBank: 300, ptsRepel: 120, ptsWin: 500,
};
export const OP = { INTEL: 1, DECODE: 2, DIG: 3, TAKE: 4, BANK: 5, REPEL: 6, DROP: 7 };
export const WHERE = { MENU: 0, STORY: 1, MISSION: 2, DIG: 3 };
export const CS = { HIDDEN: 0, FOUND: 1, OPEN: 2, CARRIED: 3, BANKED: 4, LOST: 5 };
export const PH = { IDLE: 0, PLAY: 1, WON: 2, LOST: 3 };

function mix(a, b, c = 0) { let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 13) ^ Math.imul(c + 1, 0x27d4eb2f), 0x165667b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 16)) >>> 0; }
const unit = (a, b, c) => mix(a, b, c) / 4294967296;

// Fixed geography of the dig site, in metres. The drop is at the south edge.
export const DROP = { x: 0, z: 26 };
export const POSTS = [{ x: -24, z: 14 }, { x: 24, z: 12 }, { x: 0, z: -6 }];
export function cachePos(seed, round, i) {
  const a = (i / R.caches) * Math.PI * 2 + unit(seed, round, i) * 0.7, d = 13 + unit(seed, round, i + 50) * 15;
  return { x: Math.round(Math.cos(a) * d * 10) / 10, z: Math.round((Math.sin(a) * d * 0.8 - 6) * 10) / 10 };
}

// world: { seed, intel, by, g (round), ph, end, c: [[state, dug, holder]], rv: [cache, deadline] or [], nr, p: [[seat, score, banked, where, botTask?]], won }
export function initial(seed) { return { seed: seed >>> 0, intel: 0, by: 0, g: 0, ph: PH.IDLE, end: 0, c: [], rv: [], nr: 0, p: [], won: 0 }; }
const hidden = w => { if (!w.mem) Object.defineProperty(w, 'mem', { value: { at: {}, intel: {}, bot: {}, t: 0 }, enumerable: false }); return w.mem; };
const row = (w, s) => w.p.find(p => p[0] === s);

function startRound(w, now) {
  w.g++; w.ph = PH.PLAY; w.end = now + R.roundMs; w.c = Array.from({ length: R.caches }, () => [CS.HIDDEN, 0, 0]); w.rv = []; w.nr = now + R.rivalEveryMs;
  for (const p of w.p) { p[1] = 0; p[2] = 0; }
  hidden(w).bot = {};
}
const crew = w => w.p.filter(p => p[3] === WHERE.DIG);
function fill(w) {
  // AI partners make the crew up to three while anyone is digging
  const humans = w.p.filter(p => p[0] > 0), n = humans.filter(p => p[3] === WHERE.DIG).length;
  const want = n ? Math.max(0, R.crew - n) : 0; let bots = w.p.filter(p => p[0] < 0);
  for (const b of bots.slice(want)) release(w, b[0]);
  bots = bots.slice(0, want);
  for (let i = 1; bots.length < want; i++) if (!bots.some(b => b[0] === -i)) bots.push([-i, 0, 0, WHERE.DIG]);
  w.p = [...humans, ...bots];
}
function release(w, s) { for (const c of w.c) if (c[0] === CS.CARRIED && c[2] === s) { c[0] = CS.OPEN; c[2] = 0; } }

export function presence(w, seats, now) {
  const mem = hidden(w);
  for (const p of w.p) if (p[0] > 0 && !seats.some(s => s.seatId === p[0])) { release(w, p[0]); delete mem.at[p[0]]; delete mem.intel[p[0]]; }
  w.p = w.p.filter(p => p[0] < 0 || seats.some(s => s.seatId === p[0]));
  for (const s of seats) if (!row(w, s.seatId)) w.p.push([s.seatId, 0, 0, WHERE.MENU]);
  for (const s of seats) if (!s.online) { const p = row(w, s.seatId); if (p[3] === WHERE.DIG) { release(w, p[0]); p[3] = WHERE.MENU; } }
  fill(w); settle(w, now);
}
function settle(w, now) {
  const any = w.p.some(p => p[0] > 0 && p[3] === WHERE.DIG);
  if (!any && w.ph !== PH.IDLE) { w.ph = PH.IDLE; w.c = []; w.rv = []; w.end = 0; }
  else if (any && w.ph === PH.IDLE) startRound(w, now);
}
export const count = (w, st) => w.c.filter(c => c[0] === st).length;

function judge(w, now) {
  if (w.ph !== PH.PLAY) return;
  const banked = count(w, CS.BANKED), lost = count(w, CS.LOST);
  if (banked >= R.goal) { w.ph = PH.WON; w.won++; w.end = now + R.restMs; w.rv = []; for (const p of crew(w)) if (p[1] > 0) p[1] += R.ptsWin; }
  else if (R.caches - lost < R.goal || now >= w.end) { w.ph = PH.LOST; w.end = now + R.restMs; w.rv = []; }
}

// One action by seat s. Returns true when it changed the world.
export function act(w, s, op, a, now) {
  const p = row(w, s); if (!p) return false; const mem = hidden(w);
  if (op === OP.INTEL) {
    if (now - (mem.intel[s] ?? -1e9) < R.intelGapMs) return false;
    mem.intel[s] = now; w.intel = Math.min(1e6, w.intel + 1); w.by = s; return true;
  }
  if (w.ph !== PH.PLAY || p[3] !== WHERE.DIG) return false;
  const c = w.c[a], carrying = w.c.findIndex(c => c[0] === CS.CARRIED && c[2] === s);
  switch (op) {
    case OP.DECODE: { // each post covers its own share of the caches first
      if (a >= R.posts) return false;
      let i = w.c.findIndex((c, i) => c[0] === CS.HIDDEN && i % R.posts === a); if (i < 0) i = w.c.findIndex(c => c[0] === CS.HIDDEN);
      if (i < 0) return false; w.c[i][0] = CS.FOUND; p[1] += R.ptsDecode; return true;
    }
    case OP.DIG:
      if (!c || c[0] !== CS.FOUND) return false;
      c[1]++; p[1] += R.ptsDig; if (c[1] >= R.digNeed) { c[0] = CS.OPEN; p[1] += R.ptsOpen; if (w.rv[0] === a) w.rv = []; } return true;
    case OP.TAKE: if (!c || c[0] !== CS.OPEN || carrying >= 0) return false; c[0] = CS.CARRIED; c[2] = s; return true;
    case OP.DROP: if (carrying < 0) return false; release(w, s); return true;
    case OP.BANK: if (carrying < 0) return false; w.c[carrying] = [CS.BANKED, R.digNeed, s]; p[1] += R.ptsBank; p[2]++; judge(w, now); return true;
    case OP.REPEL: if (w.rv[0] !== a) return false; w.rv = []; w.nr = now + R.rivalEveryMs; p[1] += R.ptsRepel; return true;
  }
  return false;
}

// AI partners work on timers; clients draw them walking to their target.
function bots(w, now) {
  const mem = hidden(w); let changed = false;
  const taken = new Set(Object.values(mem.bot).map(b => b.k));
  for (const p of w.p) {
    if (p[0] > 0) continue;
    let b = mem.bot[p[0]];
    const mine = w.c.findIndex(c => c[0] === CS.CARRIED && c[2] === p[0]);
    const valid = b && (b.op === OP.BANK ? mine >= 0 : b.op === OP.DECODE ? count(w, CS.HIDDEN) > 0 : b.op === OP.REPEL ? w.rv[0] === b.a : b.op === OP.DIG ? w.c[b.a][0] === CS.FOUND : w.c[b.a][0] === CS.OPEN);
    if (!valid) {
      if (b) taken.delete(b.k); delete mem.bot[p[0]]; b = null;
      const opts = [];
      if (mine >= 0) opts.push([OP.BANK, mine, 12000]);
      else {
        if (w.rv.length && w.g % 2) opts.push([OP.REPEL, w.rv[0], 16000]);
        w.c.forEach((c, i) => { if (c[0] === CS.OPEN) opts.push([OP.TAKE, i, 12000]); });
        w.c.forEach((c, i) => { if (c[0] === CS.FOUND) opts.push([OP.DIG, i, 10000]); });
        if (count(w, CS.HIDDEN)) for (let k = 0; k < R.posts; k++) opts.push([OP.DECODE, k, 16000]);
      }
      const o = opts.find(([op, a]) => !taken.has(op * 16 + a));
      if (o) { b = mem.bot[p[0]] = { op: o[0], a: o[1], k: o[0] * 16 + o[1], at: now + o[2] + unit(w.seed, now & 0xffff, -p[0]) * 3000 }; taken.add(b.k); p[4] = b.k; changed = true; }
      else if (p[4] !== undefined) { p.length = 4; changed = true; }
      continue;
    }
    if (now >= b.at) {
      if (b.op === OP.DIG) { act(w, p[0], OP.DIG, b.a, now); b.at = now + 1200; }
      else { act(w, p[0], b.op, b.a, now); delete mem.bot[p[0]]; taken.delete(b.k); }
      changed = true; if (w.ph !== PH.PLAY) break;
    }
  }
  return changed;
}

export function tick(w, now) {
  if (w.ph === PH.IDLE) return false;
  const mem = hidden(w); if (now - mem.t < 250) return false; mem.t = now;
  let changed = false;
  if (w.ph === PH.PLAY) {
    if (w.rv.length && now >= w.rv[1]) { const c = w.c[w.rv[0]]; if (c[0] === CS.FOUND) c[0] = CS.LOST; w.rv = []; w.nr = now + R.rivalEveryMs; changed = true; }
    if (!w.rv.length && now >= w.nr) {
      const open = w.c.map((c, i) => (c[0] === CS.FOUND ? i : -1)).filter(i => i >= 0);
      if (open.length) { w.rv = [open[mix(w.seed, w.g, now & 0xff) % open.length], now + R.rivalFuseMs]; changed = true; } else w.nr = now + 5000;
    }
    if (bots(w, now)) changed = true;
    const ph = w.ph; judge(w, now); if (w.ph !== ph) changed = true;
  } else if (now >= w.end) { startRound(w, now); changed = true; }
  return changed;
}

// state: { w: where, c: chapter, s: step, p: [x, z, yaw], f: flags, g: round, n: serial, q: [[op, arg]] }
const KEYS = ['w', 'c', 's', 'p', 'f', 'g', 'n', 'q'];
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!Array.isArray(s.p) || s.p.length !== 3 || !Array.isArray(s.q) || s.q.length > R.maxCmds) return false;
  const last = prev ? prev.n : 0;
  return int(s.w, 0, 3) && int(s.c, 0, R.chapters - 1) && int(s.s, 0, R.steps - 1) && int(s.p[0], -R.coord, R.coord) && int(s.p[1], -R.coord, R.coord) && int(s.p[2], -315, 315) &&
    int(s.f, 0, 15) && int(s.g, 0, 1e9) && int(s.n, Math.max(last, s.q.length), last + s.q.length) &&
    s.q.every(c => Array.isArray(c) && c.length === 2 && int(c[0], 1, 7) && int(c[1], 0, R.caches - 1));
}
// events: k 0 = ping a spot, 1 = finished mission m, 2 = emote
export function validEvent(e, prev) {
  return e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 4 && ['n', 'k', 'a', 'b'].every(k => Object.hasOwn(e, k)) &&
    int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 2) && int(e.a, -R.coord, R.coord) && int(e.b, -R.coord, R.coord);
}
export function reduce(w, s, prev, { seatId, now }) {
  const p = row(w, seatId); if (!p) return w; const mem = hidden(w);
  if (p[3] !== s.w) { if (p[3] === WHERE.DIG) release(w, seatId); p[3] = s.w; fill(w); settle(w, now); }
  const last = prev ? prev.n : 0;
  for (const [op, a] of s.q.slice(Math.max(0, last - s.n + s.q.length))) {
    if (op !== OP.INTEL) {
      if (s.g !== w.g) continue;
      if (op === OP.DIG) { if (now - (mem.at[seatId] ?? -1e9) < R.actGapMs) continue; mem.at[seatId] = now; }
    }
    act(w, seatId, op, a, now);
  }
  return w;
}

// ---------------------------------------------------------------- saves
// done: one char per chapter, '0' unseen .. '4' (cleared + stars). notes: hex bitset.
export const SAVE = { chapters: R.chapters, noteHex: 256, maxScore: 99_999_999 };
export const blankSave = () => ({ ch: 0, st: 0, done: '0'.repeat(SAVE.chapters), notes: '', score: 0, dig: 0, digs: 0 });
const SKEYS = ['ch', 'st', 'done', 'notes', 'score', 'dig', 'digs'];
export function validSave(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === SKEYS.length && SKEYS.every(k => Object.hasOwn(d, k)) &&
    int(d.ch, 0, SAVE.chapters - 1) && int(d.st, 0, R.steps - 1) && typeof d.done === 'string' && d.done.length === SAVE.chapters && /^[0-4]+$/.test(d.done) &&
    typeof d.notes === 'string' && d.notes.length <= SAVE.noteHex && /^[0-9a-f]*$/.test(d.notes) && int(d.score, 0, SAVE.maxScore) && int(d.dig, 0, 9_999_999) && int(d.digs, 0, 1e7);
}
