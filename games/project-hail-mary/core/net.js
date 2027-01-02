// Joint missions: the run shared by offline and live play, and the hub-side crew.
import { create, act, ai, turn } from './play/index.js';
import { mission } from './missions.js';

export const MODE = 'crew-v1';
export const LIVE = { seats: 2, restMs: 6000, idleMs: 40000, aiMs: 1400, limitMs: 240000, gatherMs: 1500, swapEvery: 3 };
export const SKIP = 99;
/** Problems in one scored shift. */
export const SHIFT = 5;

/** Points for clearing one problem. */
export const award = (s, ms) => Math.max(100, Math.round(500 + Math.min(1500, s.pts) - s.miss * 50 + Math.max(0, 300 - Math.floor(ms / 1000) * 3)));

/** A run of problems. `solo` is the seat held by a lone player, whose computer partner then waits to be told. */
export class Run {
  constructor(seed, n = 0, solo = -1) { this.solo = solo; this.seed = seed >>> 0; this.n = n; this.score = 0; this.solved = 0; this.last = 0; this.load(); }
  load() {
    this.d = mission(this.seed, this.n); const seed = (this.seed + this.n) >>> 0;
    this.s = create(this.d, { seed, duo: 1, ...(this.solo >= 0 ? { human: this.solo } : {}) });
    this.t0 = null; this.over = 0;
  }
  act(role, a, now = 0) {
    if (this.over) return false;
    if (this.t0 === null) this.t0 = now;
    if (a[0] === SKIP) { this.over = 2; this.last = 0; this.s.ev = [{ e: 'skip' }]; this.s.over = 2; return true; }
    if (!act(this.s, this.d, role, a)) return false;
    for (const e of this.s.ev) e.by = role;
    if (this.s.over) { this.over = this.s.over; this.last = this.over === 1 ? award(this.s, now - this.t0) : 0; if (this.over === 1) { this.solved++; this.score = Math.min(9999999, this.score + this.last); } }
    return true;
  }
  ai(role) { return this.over ? null : ai(this.s, this.d, role); }
  turn() { return this.over ? [] : turn(this.s, this.d); }
  next() { this.n++; this.load(); }
}

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const obj = (v, n) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === n;

/** { g: problem serial, n: command counter, r: preferred role, q: [op, a, b] } */
export function validState(s, prev) {
  if (!obj(s, 4) || !Array.isArray(s.q) || s.q.length !== 3) return false;
  const last = prev ? prev.n : 0;
  return int(s.g, 0, 1e9) && int(s.n, last, last + 1) && int(s.r, 0, 1) && int(s.q[0], 0, 99) && int(s.q[1], 0, 1000) && int(s.q[2], 0, 1000);
}
/** Six fixed call-outs. */
export const CALLS = 6;
export const validEvent = (e, prev) => obj(e, 2) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.s, 0, CALLS - 1);

const hidden = new WeakMap();
export function initial(seed) {
  const w = { on: 0, g: 0, seed: 0, i: 0, seats: [], s: null, ev: [], ack: [], score: 0, solved: 0, last: 0, over: 0, rest: 0 };
  hidden.set(w, { seed: seed >>> 0, members: [], run: null, seats: [0, 0], gen: 0, wakeAt: 0, restAt: 0, aiAt: 0, seen: [0, 0], began: 0, evs: [], evn: 0, want: new Map(), lastSec: -1 });
  return w;
}
const online = h => h.members.filter(m => m.online);
const here = (h, r) => !!h.seats[r] && h.members.some(m => m.seatId === h.seats[r] && m.online);

function publish(w, h, now) {
  const R = h.run;
  for (const e of R.s.ev) h.evs.push({ ...e, n: ++h.evn });
  R.s.ev = [];
  if (h.evs.length > 16) h.evs.splice(0, h.evs.length - 16);
  const s = { ...R.s }; delete s.ev;
  Object.assign(w, { g: h.gen, seed: R.seed, i: R.n, seats: h.seats.slice(), s: JSON.parse(JSON.stringify(s)), ev: h.evs.slice(), score: R.score, solved: R.solved, last: R.last, over: R.over, rest: R.over ? Math.max(0, Math.ceil((h.restAt - now) / 1000)) : 0 });
}
function begin(h, now) { h.gen++; h.evs = []; h.restAt = 0; h.began = now; h.seen = [now, now]; h.aiAt = now + LIVE.aiMs * 2; h.run.t0 = now; }
function after(h, now) { if (h.run.over && !h.restAt) h.restAt = now + LIVE.restMs; h.aiAt = now + LIVE.aiMs; }

function start(w, h, now) {
  const [a, b] = online(h);
  const ra = h.want.get(a.seatId) ?? 0;
  h.seats = ra ? [b.seatId, a.seatId] : [a.seatId, b.seatId];
  h.run = new Run((h.seed + h.gen * 7919) >>> 0);
  w.on = 1; w.ack = [];
  begin(h, now); publish(w, h, now);
}

export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  h.members = seats;
  for (const k of [...h.want.keys()]) if (!seats.some(s => s.seatId === k)) h.want.delete(k);
  const n = online(h).length;
  if (!h.run) { h.wakeAt = n >= 2 ? h.wakeAt || now + LIVE.gatherMs : 0; w.on = n >= 2 ? 2 : 0; return; }
  if (n < 2) { h.run = null; h.seats = [0, 0]; Object.assign(w, { on: 0, s: null, seats: [], ev: [], ack: [], over: 0 }); return; }
  h.seats = h.seats.map(x => (seats.some(s => s.seatId === x) ? x : 0));
  for (const m of online(h)) if (!h.seats.includes(m.seatId)) { const i = h.seats.indexOf(0); if (i >= 0) { h.seats[i] = m.seatId; h.seen[i] = now; } }
  publish(w, h, now);
}

export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  if (!h.run) {
    if (h.wakeAt && online(h).length >= 2 && (now >= h.wakeAt || online(h).every(m => h.want.has(m.seatId)))) { h.wakeAt = 0; start(w, h, now); return true; }
    return false;
  }
  const R = h.run;
  if (R.over) {
    if (now >= h.restAt) {
      R.next(); if (R.n % LIVE.swapEvery === 0) h.seats.reverse();
      begin(h, now); publish(w, h, now); return true;
    }
    const sec = Math.ceil((h.restAt - now) / 1000);
    if (sec !== h.lastSec) { h.lastSec = sec; publish(w, h, now); return true; }
    return false;
  }
  if (now - h.began > LIVE.limitMs) { R.act(0, [SKIP, 0, 0], now); after(h, now); publish(w, h, now); return true; }
  if (now >= h.aiAt) {
    h.aiAt = now + LIVE.aiMs;
    for (const r of [0, 1]) {
      // cover an empty seat, or nudge along a partner who has gone quiet
      if (here(h, r) && now - h.seen[r] < LIVE.idleMs) continue;
      const a = R.ai(r);
      if (a && R.act(r, a, now)) { after(h, now); publish(w, h, now); return true; }
    }
  }
  return false;
}

export function reduce(w, st, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  h.want.set(seatId, st.r);
  if (!h.run || st.n === (prev ? prev.n : 0)) return w;
  const r = h.seats.indexOf(seatId);
  let ok = false;
  if (r >= 0 && st.g === h.gen && !h.run.over) {
    // the seat that was waiting should not be judged idle for having waited
    const waiting = !h.run.turn().includes(1 - r);
    ok = h.run.act(r, st.q, now);
    if (ok) { h.seen[r] = now; if (waiting) h.seen[1 - r] = Math.max(h.seen[1 - r], now - LIVE.idleMs / 2); after(h, now); }
  }
  w.ack = w.ack.filter(a => a[0] !== seatId).concat([[seatId, st.n, ok ? 1 : 0]]).slice(-4);
  publish(w, h, now);
  return w;
}
