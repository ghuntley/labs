// Shared rules for live play. Runs on the hub and, offline, in the browser.
// No imports: the hub loads this file alone.
//
// One room holds two kinds of company.
//  - The trail. Everyone playing the story fills a shared trail of light with what they
//    achieve. When it is full, every traveller gains momentum.
//  - The Long Pursuit. Travellers who join the expedition climb from universe to universe
//    together. In each one the doorway slips: gather enough waymarks before it closes,
//    then fly through the gate to the next.

export const MODE = 'trail-v1';
export const BOARD = 'scene-v1', RUN_BOARD = 'pursuit-v1';
export const N = {
  seats: 6, lim: 99999, maxScene: 127, run: 127, maxCount: 1_000_000, maxScore: 20000, maxRun: 200000,
  goal: 30, glowMs: 12000, giftMs: 10000,
  levels: 6, marks: 12, need: 5, needPer: 3, slipMs: 45000, gateMs: 12000, restMs: 3500, endMs: 12000, claimMs: 350,
  arena: 60,
};
export const ACT = { idle: 0, move: 1, talk: 2, play: 3 };
export const EV = { aid: 0, wave: 1 };
// Phases of one universe in the pursuit.
export const PH = { gather: 0, gate: 1, rest: 2, end: 3 };

const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
const keys = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const bump = (v, n = 1, max = N.maxCount) => Math.min(max, v + n);

// s scene, x y z decimetres, r heading, a activity, g progress %, d deeds, c scenes finished, k gifts,
// l universe of the pursuit, m waymark claimed, o gate reached
const KEYS = ['s', 'x', 'y', 'z', 'r', 'a', 'g', 'd', 'c', 'k', 'l', 'm', 'o'];
export function validState(s, prev) {
  if (!keys(s, KEYS)) return false;
  const up = k => int(s[k], prev ? prev[k] : 0, N.maxCount);
  return int(s.s, 0, N.maxScene) && int(s.x, -N.lim, N.lim) && int(s.y, -N.lim, N.lim) && int(s.z, -N.lim, N.lim) &&
    int(s.r, 0, 628) && int(s.a, 0, 3) && int(s.g, 0, 100) && up('d') && up('c') && up('k') &&
    int(s.l, 0, N.maxCount) && int(s.m, 0, N.maxCount) && int(s.o, 0, N.maxCount);
}
export const validEvent = (e, prev) => keys(e, ['n', 'k']) && int(e.n, (prev ? prev.n : 0) + 1, 1e9) && int(e.k, 0, 1);

function rand(w) { w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0; return w.seed / 4294967296; }

export function initial(seed) {
  return { seed: (seed >>> 0) || 1, seats: [], light: 0, glows: 0, until: 0, gifts: 0, giftBy: 0, cleared: 0, nid: 1, lid: 0, run: null };
}
const crew = w => w.seats.filter(s => s.on && s.run);

export function presence(w, seats, now) {
  w.seats = w.seats.filter(s => seats.some(o => o.seatId === s.id));
  for (const o of seats) {
    let s = w.seats.find(q => q.id === o.seatId);
    if (!s) { if (w.seats.length >= N.seats) continue; w.seats.push(s = { id: o.seatId, on: true, run: false, gift: 0, claim: 0, score: 0 }); }
    s.on = !!o.online;
  }
  settle(w, now);
}
function settle(w, now) {
  if (w.run && !w.seats.some(s => s.run)) w.run = null;
  if (!w.run && crew(w).length) start(w, now);
  else if (w.run?.ph === PH.gather) { // company arriving or leaving resizes the task
    const R = w.run, n = Math.max(1, crew(w).length);
    R.need = Math.max(R.got + 1, needFor(R, n));
    while (R.marks.length < Math.min(N.marks, 6 + n * 2)) R.marks.push(mark(w));
  }
}
const needFor = (R, n) => N.need + N.needPer * (n - 1) + Math.floor(R.lv / 2);
function start(w, now) {
  w.run = { id: 0, lv: 0, ph: PH.gather, end: 0, need: 0, got: 0, held: 0, ok: false, marks: [], by: [], seed: 0 };
  for (const s of w.seats) s.score = 0;
  level(w, now);
}
function mark(w) {
  const a = rand(w) * Math.PI * 2, d = 14 + Math.sqrt(rand(w)) * (N.arena - 18);
  return [w.nid = bump(w.nid), Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), Math.floor(rand(w) * 2)];
}
function level(w, now) {
  const R = w.run, n = Math.max(1, crew(w).length);
  R.id = w.lid = bump(w.lid); R.lv++; R.ph = PH.gather; R.end = now + N.slipMs - (R.lv - 1) * 2000;
  R.need = needFor(R, n); R.got = 0; R.ok = false; R.by = []; R.seed = Math.floor(rand(w) * 100000);
  R.marks = Array.from({ length: Math.min(N.marks, 6 + n * 2) }, () => mark(w));
}
function close(w, now, ok) {
  const R = w.run; R.ok = ok; R.marks = [];
  if (ok) { R.held++; R.ph = PH.gate; R.end = now + N.gateMs; for (const s of crew(w)) s.score = bump(s.score, 300, N.maxRun); charge(w, 4, now); }
  else { R.ph = PH.rest; R.end = now + N.restMs; }
}
function charge(w, n, now) {
  if (w.until > now || n <= 0) return;
  w.light = Math.min(N.goal, w.light + n);
  if (w.light >= N.goal) { w.glows = bump(w.glows); w.until = now + N.glowMs; }
}

export function tick(w, now) {
  let ch = false;
  if (w.until && now >= w.until) { w.until = 0; w.light = 0; ch = true; }
  const R = w.run; if (!R || now < R.end) return ch;
  if (R.ph === PH.gather) close(w, now, false);
  else if (R.ph === PH.gate) { R.ph = PH.rest; R.end = now + N.restMs; }
  else if (R.ph === PH.rest) {
    if (R.lv >= N.levels) { R.ph = PH.end; R.end = now + N.endMs; for (const s of crew(w)) s.score = bump(s.score, R.held * 200, N.maxRun); }
    else level(w, now);
  } else start(w, now);
  return true;
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = w.seats.find(q => q.id === seatId); if (!me) return w;
  const inRun = s.s === N.run;
  if (inRun !== me.run) { me.run = inRun; if (inRun) me.score = 0; settle(w, now); }
  if (!prev) return w; // the first sample from a seat is only a baseline
  if (s.d > prev.d) charge(w, Math.min(4, s.d - prev.d), now);
  if (s.c > prev.c) { w.cleared = bump(w.cleared); charge(w, 6, now); }
  if (s.k > prev.k && now >= me.gift) { me.gift = now + N.giftMs; w.gifts = bump(w.gifts); w.giftBy = seatId; charge(w, 2, now); }
  const R = w.run;
  if (!inRun || !R || s.l !== R.id) return w;
  if (R.ph === PH.gather && s.m && s.m !== prev.m && now >= me.claim) {
    const i = R.marks.findIndex(m => m[0] === s.m);
    if (i >= 0) {
      me.claim = now + N.claimMs; R.marks[i] = mark(w); R.got++; me.score = bump(me.score, 100, N.maxRun); charge(w, 1, now);
      if (R.got >= R.need) close(w, now, true);
    }
  } else if (R.ph === PH.gate && s.o === R.id && !R.by.includes(seatId)) {
    R.by.push(seatId); me.score = bump(me.score, 150, N.maxRun);
    if (crew(w).every(q => R.by.includes(q.id))) { R.ph = PH.rest; R.end = now + N.restMs; }
  }
  return w;
}

// Where the gate of a universe stands.
export function gateOf(seed) { const a = (seed % 6283) / 1000; return { x: Math.cos(a) * 38, z: Math.sin(a) * 38 }; }

// Saved progress. at, step, spots and line mark the exact place to carry on from.
export const LIMITS = { at: 127, step: 31, spots: 1023, line: 255, best: N.maxScore, total: 10_000_000, secrets: 1_000_000, stars: 10_000_000, run: N.maxRun };
const SAVE = [...Object.keys(LIMITS), 'done'];
export const blank = () => ({ ...Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0])), done: [0, 0, 0, 0] });
export const validSave = d => keys(d, SAVE) && Object.entries(LIMITS).every(([k, m]) => int(d[k], 0, m)) &&
  Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => int(v, 0, 2 ** 30 - 1));

const PEER = [0x80c0ff, 0xffb070, 0x80ffb0, 0xff80c0, 0xc0a0ff, 0xfff080];
export const peerColor = id => PEER[Math.abs(id | 0) % PEER.length];
