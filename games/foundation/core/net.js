// Wire contract and hub-side room for the live Convocation.
import { createConv, addSeat, removeSeat, command, advance, packConv, validCmd, nextAge, SEATS, AI_NAMES } from './convocation.js';
import { N_SECTORS } from './galaxy.js';
import { T } from './tuning.js';

export const MODE = 'convocation-v1';
export const MAX_CMDS = 6;
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const KEYS = ['m', 'c', 's', 'r', 'n', 'q'];

// m: 0 in the Galaxy, 1 in the Chronicle. c: chapter index. s: selected sector + 1.
// r: round the commands belong to. n/q: running count and new commands.
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!Array.isArray(s.q) || s.q.length > MAX_CMDS) return false;
  const last = prev ? prev.n : 0;
  return int(s.m, 0, 1) && int(s.c, 0, 63) && int(s.s, 0, N_SECTORS) && int(s.r, 0, 1e6) &&
    int(s.n, Math.max(last, s.q.length), last + s.q.length) && s.q.every(validCmd);
}
// A ping on the map: n counter, i sector.
export const validEvent = (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 &&
  int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.i, 0, N_SECTORS - 1);

const hidden = new WeakMap();
const AI0 = 100000;

export function initial(seed) {
  const w = { g: null };
  const c = createConv((seed % 1000000) + 1, { live: true });
  hidden.set(w, { c, last: 0, pub: 0, overAt: 0, budget: new Map() });
  fill(c); publish(w);
  return w;
}
function fill(c) {
  const humans = c.seats.filter(p => !p.ai && p.here).length;
  const want = Math.max(0, 3 - Math.max(1, humans));
  let ai = c.seats.filter(p => p.ai);
  while (ai.length > want) removeSeat(c, ai.pop().id);
  for (let k = 0; ai.length < want; k++) if (!c.seats.some(p => p.id === AI0 + k)) ai.push(addSeat(c, AI0 + k, true, AI_NAMES[k]));
}
function publish(w, hist = false) { w.g = packConv(hidden.get(w).c, hist); }

export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  const c = h.c;
  for (const p of [...c.seats]) if (!p.ai && !seats.some(s => s.seatId === p.id)) { removeSeat(c, p.id); h.budget.delete(p.id); }
  for (const s of seats) {
    let p = c.seats.find(p => p.id === s.seatId);
    if (!p) { p = addSeat(c, s.seatId); p.here = false; }
    p.on = s.online;
  }
  if (!c.speed && !c.seats.some(p => !p.ai && p.on && p.here)) c.speed = 2;
  fill(c); h.last = now; publish(w, true);
}

export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  const c = h.c, dt = Math.min(1, Math.max(0, (now - h.last) / 1000));
  h.last = now;
  let moved = advance(c, dt) > 0;
  if (c.over) {
    h.overAt ||= now;
    if (now - h.overAt > (c.skip ? 5000 : T.liveRestartSec * 1000)) { nextAge(c); fill(c); moved = true; h.dirty = true; }
  } else h.overAt = 0;
  if (moved) h.moved = true;
  if (h.dirty || (h.moved && now - h.pub >= T.hubPublishMs)) { h.dirty = h.moved = false; h.pub = now; publish(w); return true; }
  return false;
}

export function reduce(w, s, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  const c = h.c, p = c.seats.find(p => p.id === seatId);
  if (!p) return w;
  const here = s.m === 0;
  if (p.here !== here) { p.here = here; if (!here) { p.vote = -1; if (!c.speed) c.speed = 2; } fill(c); h.dirty = true; }
  // Token bucket: at most a short burst of commands per seat.
  let b = h.budget.get(seatId); if (!b) h.budget.set(seatId, b = { t: now, k: 12 });
  b.k = Math.min(12, b.k + Math.max(0, now - b.t) / 250); b.t = now;
  const last = prev ? prev.n : 0;
  for (const cmd of s.q.slice(Math.max(0, last - s.n + s.q.length))) {
    if (b.k < 1) break; b.k--;
    if (cmd[0] !== 5 && (s.r !== c.round || !here)) continue;
    const round = c.round;
    command(c, seatId, cmd);
    if (c.round !== round) fill(c);
    h.dirty = true;
  }
  if (h.dirty) { h.dirty = false; h.pub = now; publish(w); }
  return w;
}
export { SEATS };
