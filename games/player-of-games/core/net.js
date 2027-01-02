// Live Azad: wire contract and the hub-side table.
import { OP, create, act, pack } from './azad.js';
import { choose } from './ai.js';

export const MODE = 'azad-v1';
export const LIVE = { seats: 4, rounds: 8, turnMs: 45000, extendMs: 15000, idleMs: 12000, aiMs: 800, restMs: 14000, gatherMs: 2500 };

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const obj = (v, n) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === n;

/** { g: match serial, n: command counter, d: preferred doctrine, q: [op, a, b, c] } */
export function validState(s, prev) {
  if (!obj(s, 4) || !Array.isArray(s.q) || s.q.length !== 4) return false;
  const last = prev ? prev.n : 0;
  return int(s.g, 0, 1e9) && int(s.n, last, last + 1) && int(s.d, 0, 4) && int(s.q[0], 0, 3) && int(s.q[1], 0, 100000) && int(s.q[2], 0, 400) && int(s.q[3], 0, 400);
}
/** Salutes: a fixed list of courtesies. */
export const SALUTES = ['Well played.', 'A bold move.', 'I concede nothing.', 'Shall we call a truce?', 'Good game.'];
export const validEvent = (e, prev) => obj(e, 2) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.s, 0, SALUTES.length - 1);

const hidden = new WeakMap();
export function initial(seed) {
  const w = { on: 0, g: 0, seats: [], b: null, ev: [], left: 0, rest: 0, ack: [], tally: [] };
  hidden.set(w, { seed, members: [], s: null, seats: [], gen: 0, wakeAt: 0, deadline: 0, aiAt: 0, restAt: 0, evs: [], evn: 0, docs: new Map(), idle: new Map(), lastSec: -1, turnKey: '', tally: new Map() });
  return w;
}

function publish(w, h, now) {
  const s = h.s;
  for (const e of s.ev) h.evs.push({ ...e, n: ++h.evn });
  s.ev = [];
  if (h.evs.length > 14) h.evs.splice(0, h.evs.length - 14);
  w.b = pack(s); w.seats = h.seats.slice(); w.tally = h.seats.map(x => h.tally.get(x) || 0); w.ev = h.evs.slice(); w.g = h.gen;
  w.left = s.over ? 0 : Math.max(0, Math.ceil((h.deadline - now) / 1000));
  w.rest = s.over ? Math.max(0, Math.ceil((h.restAt - now) / 1000)) : 0;
}
const online = h => h.members.filter(m => m.online);

function start(w, h, now) {
  const people = online(h).slice(0, LIVE.seats);
  const n = Math.min(LIVE.seats, Math.max(2, people.length + 1));
  h.gen++;
  const players = [];
  h.seats = [];
  for (let i = 0; i < n; i++) {
    const m = people[i];
    h.seats.push(m ? m.seatId : 0);
    players.push({ doc: m ? (h.docs.get(m.seatId) ?? i % 2) : (i + h.gen) % 5, ai: m ? 0 : 1, style: (i + h.gen) % 7, skill: 0.75 });
  }
  h.s = create({ seed: (h.seed + h.gen * 7919) >>> 0, board: (h.gen - 1) % 3, rounds: LIVE.rounds, players });
  h.evs = []; h.idle.clear(); h.restAt = 0; h.turnKey = ''; w.on = 1; w.ack = [];
  clock(h, now);
  publish(w, h, now);
}
function clock(h, now) {
  const s = h.s, key = `${s.round}:${s.turn}`;
  if (s.over) {
    if (!h.restAt) { h.restAt = now + LIVE.restMs; const seat = h.seats[s.win]; if (seat) h.tally.set(seat, Math.min(999, (h.tally.get(seat) || 0) + 1)); }
    return;
  }
  if (key !== h.turnKey) {
    h.turnKey = key;
    const seat = h.seats[s.turn];
    h.deadline = now + ((h.idle.get(seat) || 0) >= 2 ? LIVE.idleMs : LIVE.turnMs);
    h.aiAt = now + LIVE.aiMs;
  }
}
const bot = (h, i) => !h.seats[i] || !h.members.some(m => m.seatId === h.seats[i] && m.online);

function seatNewcomers(h) {
  for (const m of online(h)) {
    if (h.seats.includes(m.seatId)) continue;
    const i = h.seats.findIndex((x, k) => !x && !h.s.pl[k].out);
    if (i < 0) continue;
    h.seats[i] = m.seatId; h.s.pl[i].ai = 0;
    if (i === h.s.turn) h.turnKey = '';
  }
}

export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  h.members = seats;
  for (const m of [h.docs, h.tally]) for (const k of [...m.keys()]) if (!seats.some(s => s.seatId === k)) m.delete(k);
  const n = online(h).length;
  if (!h.s) { h.wakeAt = n >= 2 ? (h.wakeAt || now + LIVE.gatherMs) : 0; w.on = n >= 2 ? 2 : 0; return; }
  if (n < 2) { h.s = null; h.seats = []; w.on = 0; w.b = null; w.seats = []; w.ev = []; w.ack = []; return; }
  h.seats = h.seats.map((x, i) => { if (x && !seats.some(s => s.seatId === x)) { h.s.pl[i].ai = 1; return 0; } return x; });
  if (!h.s.over) seatNewcomers(h);
  clock(h, now); h.aiAt = Math.max(h.aiAt, now + LIVE.aiMs);
  publish(w, h, now);
}

export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  if (!h.s) {
    if (h.wakeAt && (now >= h.wakeAt || online(h).every(m => h.docs.has(m.seatId)))) { h.wakeAt = 0; start(w, h, now); return true; }
    return false;
  }
  const s = h.s;
  if (s.over) {
    if (now >= h.restAt) { start(w, h, now); return true; }
  } else if (bot(h, s.turn) || now >= h.deadline) {
    if (now >= h.aiAt) {
      const i = s.turn;
      if (!bot(h, i) && now >= h.deadline && !h.timed) { h.timed = true; h.idle.set(h.seats[i], (h.idle.get(h.seats[i]) || 0) + 1); }
      const key = h.turnKey;
      if (!act(s, i, choose(s, i))) act(s, i, [OP.END, 0, 0, 0]);
      clock(h, now); if (key !== h.turnKey) h.timed = false;
      h.aiAt = now + LIVE.aiMs;
      publish(w, h, now); return true;
    }
  }
  const sec = Math.ceil(((s.over ? h.restAt : h.deadline) - now) / 1000);
  if (sec !== h.lastSec && (s.over || !bot(h, s.turn))) { h.lastSec = sec; publish(w, h, now); return true; }
  return false;
}

export function reduce(w, st, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  h.docs.set(seatId, st.d);
  if (!h.s || st.n === (prev ? prev.n : 0)) return w;
  const i = h.seats.indexOf(seatId);
  let ok = false;
  if (i >= 0 && st.g === h.gen && !h.s.over) {
    ok = act(h.s, i, st.q);
    if (ok) { h.idle.set(seatId, 0); const key = h.turnKey; clock(h, now); if (key !== h.turnKey) h.timed = false; else h.deadline = Math.max(h.deadline, now + LIVE.extendMs); }
  }
  w.ack = w.ack.filter(a => a[0] !== seatId).concat([[seatId, st.n, ok ? 1 : 0]]).slice(-8);
  publish(w, h, now);
  return w;
}
