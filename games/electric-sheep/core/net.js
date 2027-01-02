// Wire contract and the shared Flying Wedge checkpoint. The hub runs this for
// live rooms; a lone browser runs the very same code for itself.
import { suspect, bounty } from './suspects.js';
import { respond, weight } from './vk.js';
import { rng } from './rng.js';

export const MODE = 'wedge-v1';
export const W = { seats: 8, budget: 6, minQ: 3, gapMs: 5200, roundMs: 130000, voteMs: 20000, revealMs: 9000, maxQ: 12, earlyMs: 4000 };
export const ACT = { STORY: 0, WEDGE: 1, CLIMB: 2, FLY: 3, TALK: 4 };
export const MARK_IDS = ['', 'reflex', 'late', 'flat'];

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const KEYS = ['c', 'a', 'h', 'l', 'r', 'q', 'm', 'v'];

// c chapter (0 none), a activity, h climb height in dm, l lane,
// r round, q wanted question + 1, m one mark digit per asked question, v vote.
export function validState(s) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  return int(s.c, 0, 22) && int(s.a, 0, 4) && int(s.h, 0, 9999) && int(s.l, 0, 2) && int(s.r, 0, 1e9) && int(s.q, 0, W.maxQ) &&
    typeof s.m === 'string' && /^[0-3]{0,6}$/.test(s.m) && int(s.v, 0, 2);
}
export const validEvent = (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 &&
  int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 7);
export const blankState = () => ({ c: 0, a: 0, h: 0, l: 1, r: 0, q: 0, m: '', v: 0 });

export const levelFor = r => Math.min(3, Math.floor((r - 1) / 2));
export const caseFor = w => suspect(w.s, w.lv);

// Time a question and its answer need aloud, so every hunter's trace starts together.
export const leadMs = q => Math.min(6000, 400 + q.text.length * 62);
export const gapFor = q => leadMs(q) + Math.max(W.gapMs - 600, 1200 + q.answer.length * 62);

const hidden = new WeakMap();

// Public world. r round, s seed, lv level, ph 0 idle 1 asking 2 reveal,
// end deadline, nx next question time, qs [[question, seat]], p [[seat, score, streak, voted, marks, gained]],
// t truth revealed (1 human 2 android), f metres climbed together.
export function initial(seed) {
  const w = { r: 0, s: 0, lv: 0, ph: 0, end: 0, nx: 0, qs: [], p: [], t: 0, f: 0 };
  hidden.set(w, { seed: seed >>> 0, seats: new Map(), subj: null });
  return w;
}

const humans = h => [...h.seats.values()].filter(s => s.on && s.a === ACT.WEDGE);
// Seat 0 is a department partner who covers the desk while one hunter works alone.
const everyone = h => (h.bot ? [...h.seats, [0, h.bot]] : [...h.seats]);
const active = h => everyone(h).map(e => e[1]).filter(s => s.on && s.a === ACT.WEDGE);
function publish(w, h) {
  w.p = everyone(h).filter(([, s]) => s.on && s.a === ACT.WEDGE).map(([id, s]) => [id, s.score, s.streak, w.ph === 2 ? s.v : s.v ? 3 : 0, s.m, s.gain]);
}
const fresh = a => ({ on: true, a, score: 0, streak: 0, v: 0, m: '', gain: 0, h: 0, want: 0 });

function askQ(w, h, qi, seat, now) {
  if (qi < 0 || qi >= h.subj.questions.length || now < w.nx || w.qs.length >= W.budget || w.qs.some(q => q[0] === qi)) return false;
  const gap = gapFor(h.subj.questions[qi]);
  w.qs.push([qi, seat]); w.nx = now + gap;
  if (w.qs.length === W.budget) w.end = Math.min(w.end, now + gap + W.voteMs);
  return true;
}
function botStep(w, h, now) {
  const b = h.bot; if (!b || w.ph !== 1 || b.v) return false;
  const R = rng(w.s + w.qs.length * 31);
  let changed = false;
  if (b.m.length < w.qs.length && now >= w.nx - 1500) {
    while (b.m.length < w.qs.length) { const k = MARK_IDS.indexOf(respond(h.subj, h.subj.questions[w.qs[b.m.length][0]]).kind); b.m += R() < 0.8 ? k : R.int(1, 3); }
    changed = true;
  }
  const someoneVoted = humans(h).some(s => s.v);
  if (w.qs.length >= W.minQ && b.m.length === w.qs.length && (someoneVoted || w.qs.length >= 5 || now > w.end - 8000)) {
    const lean = w.qs.reduce((a, [qi], i) => a + weight(h.subj.questions[qi].cat, MARK_IDS[+b.m[i]], h.subj.questions[qi]), 0);
    b.v = lean < 0 ? 2 : lean > 0 ? 1 : R.int(1, 2); return true;
  }
  // offer a question when the desk has gone quiet
  if (now > w.nx + 7000 && w.qs.length < 5) {
    const order = ['animal', 'bait', 'trap', 'probe', 'animal', 'self'];
    const free = h.subj.questions.map((q, i) => [q, i]).filter(([, i]) => !w.qs.some(q => q[0] === i));
    const pick = free.find(([q]) => q.cat === order[w.qs.length % order.length]) || free[0];
    if (pick && askQ(w, h, pick[1], 0, now)) changed = true;
  }
  return changed;
}

function nextRound(w, h, now) {
  w.r++; w.s = (Math.imul(h.seed ^ w.r, 0x9E3779B1) ^ (w.r * 7919)) >>> 0; w.lv = levelFor(w.r);
  h.subj = caseFor(w); w.ph = 1; w.end = now + W.roundMs; w.nx = now + 1500; w.qs = []; w.t = 0;
  for (const [, s] of everyone(h)) { s.v = 0; s.m = ''; s.gain = 0; s.want = 0; }
}

function reveal(w, h, now) {
  w.ph = 2; w.end = now + W.revealMs; w.t = h.subj.truth === 'human' ? 1 : 2;
  const kinds = w.qs.map(([qi]) => MARK_IDS.indexOf(respond(h.subj, h.subj.questions[qi]).kind));
  for (const [, s] of everyone(h)) {
    if (!s.v) { s.gain = 0; if (s.a === ACT.WEDGE) s.streak = 0; continue; }
    const good = kinds.filter((k, i) => +s.m[i] === k).length, right = s.v === w.t;
    s.gain = bounty(right, good, kinds.length, s.streak);
    s.score = Math.min(9_999_999, s.score + s.gain); s.streak = right ? s.streak + 1 : 0;
  }
}

export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  for (const id of [...h.seats.keys()]) if (!seats.some(s => s.seatId === id)) h.seats.delete(id);
  for (const { seatId, online } of seats) {
    let s = h.seats.get(seatId);
    if (!s) h.seats.set(seatId, s = fresh(0));
    s.on = online;
  }
  settle(w, h, now); publish(w, h);
}

function settle(w, h, now) {
  const n = humans(h).length; let moved = false;
  if (n === 1 && !h.bot) { h.bot = fresh(ACT.WEDGE); moved = true; } else if (n !== 1 && h.bot) { h.bot = null; moved = true; }
  const act = n ? active(h) : [];
  if (!act.length) { if (w.ph) { w.ph = 0; w.qs = []; w.t = 0; return true; } return false; }
  if (w.ph === 0) { nextRound(w, h, now); return true; }
  if (w.ph === 1 && (now >= w.end || act.every(s => s.v))) { reveal(w, h, now); return true; }
  if (w.ph === 2 && now >= w.end) { nextRound(w, h, now); return true; }
  return moved;
}

export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  let b = false;
  if (w.ph === 1 && now >= w.nx) for (const [id, s] of h.seats) if (s.want) { if (s.on && s.a === ACT.WEDGE && !s.v && askQ(w, h, s.want - 1, id, now)) b = true; s.want = 0; }
  if (botStep(w, h, now)) b = true;
  if (!settle(w, h, now) && !b) return false;
  publish(w, h); return true;
}

export function reduce(w, s, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  let me = h.seats.get(seatId);
  if (!me) h.seats.set(seatId, me = fresh(0));
  if (s.a === ACT.CLIMB && me.a === ACT.CLIMB && s.h > me.h) w.f = Math.min(1e9, w.f + Math.min(50, s.h - me.h));
  me.h = s.h; me.a = s.a;
  if (s.a === ACT.WEDGE && w.ph === 1 && s.r === w.r) {
    if (!me.v) {
      // a question from a clock running a little fast waits for its turn
      me.want = 0;
      if (s.q && !askQ(w, h, s.q - 1, seatId, now) && now < w.nx && w.nx - now <= W.earlyMs) me.want = s.q;
      me.m = s.m.slice(0, w.qs.length);
      if (s.v && w.qs.length >= W.minQ) { me.v = s.v; w.end = Math.min(w.end, now + W.voteMs + W.gapMs); }
    }
  }
  settle(w, h, now); publish(w, h);
  return w;
}
