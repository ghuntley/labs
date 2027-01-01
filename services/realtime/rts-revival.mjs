// Crownswell referee. The hub runs the same simulation as offline play and
// sends each commander only what their side can see. Clients send bounded,
// numbered orders; nothing about the world is taken from them.
import { randomInt } from 'node:crypto';
import { Sim } from '../../games/rts-revival/core/sim.js';
import { R } from '../../games/rts-revival/core/rules.js';
import { MAPS } from '../../games/rts-revival/core/map.js';
import { validPacket, decodeCmd, project, packEvent } from '../../games/rts-revival/core/wire.js';

const STEP_MS = 1000 / R.tickHz;
const MAX_CATCHUP = 5;
const PICK_WAIT_MS = 2500;
const MAX_LIVE = 6; // concurrent simulations across the hub
const ORDERS_PER_SEC = 15, ORDER_BURST = 40;
const MAX_EVENTS = 120;
const EVENT_TICKS = 12; // events ride along for this long; clients skip repeats

const live = new Set();
function activeCount(now) {
  for (const m of live) if (m.done || now - m.touched > 60_000) live.delete(m);
  return live.size;
}

export function createDuel(ids, { seed = randomInt(2 ** 31), map = randomInt(MAPS.length) } = {}) {
  // Random seating.
  const order = randomInt(2) ? [ids[1], ids[0]] : [ids[0], ids[1]];
  return {
    ids: order, seed, map, sim: null, start: null, last: 0, acc: 0, touched: 0, done: false, down: false, gone: -1,
    seats: order.map(() => ({ f: -1, s: 1, ack: 0, ev: [], err: null, budget: ORDER_BURST, at: 0, view: null, heard: 0 })),
  };
}

function begin(m, now) {
  if (activeCount(now) >= MAX_LIVE) { m.down = true; m.done = true; return; }
  const factions = m.seats.map(s => (s.f >= 0 && s.f < 3 ? s.f : randomInt(3)));
  m.sim = new Sim({ seed: m.seed, map: m.map, factions, steward: m.seats.map(s => s.s) });
  m.last = now; m.touched = now;
  live.add(m);
  publish(m);
}

function publish(m) {
  for (let i = 0; i < 2; i++) m.seats[i].view = null;
}
function collect(m) {
  const evs = m.sim.events;
  for (const e of evs) for (let i = 0; i < 2; i++) {
    const p = packEvent(m.sim, i, e), list = m.seats[i].ev;
    if (!p) continue;
    list.push([++m.evSeq, m.sim.tick, p]);
    if (list.length > MAX_EVENTS) list.splice(0, list.length - MAX_EVENTS);
  }
  evs.length = 0;
  for (const seat of m.seats) {
    let drop = 0;
    while (drop < seat.ev.length && m.sim.tick - seat.ev[drop][1] > EVENT_TICKS) drop++;
    if (drop) seat.ev.splice(0, drop);
  }
}

function advance(m, now) {
  if (m.start === null) { m.start = now; m.evSeq = 0; }
  m.touched = now;
  if (!m.sim) {
    if (m.done) return;
    if (m.seats.every(s => s.f >= 0) || now - m.start >= PICK_WAIT_MS) begin(m, now);
    if (!m.sim) return;
  }
  m.acc = Math.min(m.acc + Math.max(0, now - m.last), STEP_MS * MAX_CATCHUP);
  m.last = now;
  let moved = false;
  while (m.acc >= STEP_MS && m.sim.winner < 0) { m.acc -= STEP_MS; m.sim.step(); collect(m); moved = true; }
  if (moved) publish(m);
  if (m.sim.winner >= 0) { m.done = true; live.delete(m); }
}

export function act(m, id, pkt, now) {
  const side = m.ids.indexOf(id);
  if (side < 0 || m.done) return;
  try {
    const seat = m.seats[side];
    if (seat.f < 0) { seat.f = pkt.f; seat.s = pkt.s; }
    seat.heard = now;
    advance(m, now);
    if (!m.sim || m.done) { if (!m.sim) seat.ack = Math.max(seat.ack, pkt.n); return; }
    if (!pkt.c || pkt.n <= seat.ack) return;
    const list = pkt.c.split(',');
    const first = pkt.n - list.length + 1;
    seat.budget = Math.min(ORDER_BURST, seat.budget + Math.max(0, now - seat.at) / 1000 * ORDERS_PER_SEC);
    seat.at = now;
    for (let i = 0; i < list.length; i++) {
      const n = first + i;
      if (n <= seat.ack) continue;
      seat.ack = n;
      if (seat.budget < 1) { seat.err = [n, 'Too many orders']; continue; }
      seat.budget--;
      const c = decodeCmd(list[i]);
      const err = c ? m.sim.cmd(side, c) : 'Bad order';
      if (err) seat.err = [n, err];
    }
    collect(m);
    publish(m);
    if (m.sim.winner >= 0) { m.done = true; live.delete(m); }
  } catch {
    m.down = true; m.done = true; live.delete(m);
  }
}

export function view(m, id) {
  const side = m.ids.indexOf(id);
  if (side < 0) return null;
  const seat = m.seats[side];
  const out = { me: side, ids: m.ids, ack: seat.ack, err: seat.err, down: m.down ? 1 : 0, g: null };
  if (m.sim && !m.down) {
    try {
      seat.view ||= project(m.sim, side, seat.ev.map(([n, , p]) => [n, ...p]));
      out.g = seat.view;
    } catch { m.down = true; m.done = true; live.delete(m); out.down = 1; }
  } else if (m.gone >= 0) out.left = 1;
  return out;
}

export function forfeit(m, id) {
  const side = m.ids.indexOf(id);
  if (side < 0 || m.done) return;
  m.gone = side;
  if (m.sim) { m.sim.finish(1 - side, 'surrender'); collect(m); publish(m); }
  m.done = true; live.delete(m);
}

const duel = {
  min: 2, max: 2, durationMs: (R.matchLimitSec + 60) * 1000,
  validate: s => validPacket(s),
  match: { initial: ids => createDuel(ids), act, view, forfeit, finished: m => m.done },
};

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['best', 'wins', 'games', 'pvp', 'ladder', 'kills'];
export const MAX_SCORE = 100000;
export function validRecord(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length &&
    KEYS.every(k => Object.hasOwn(d, k)) && int(d.best, 0, MAX_SCORE) && int(d.games, 0, 1e6) && int(d.wins, 0, d.games) &&
    int(d.pvp, 0, 1e6) && int(d.ladder, 0, 6) && int(d.kills, 0, 1e8);
}

export function rtsRevival() {
  return {
    modes: {
      'duel-v1': duel,
      'quick-v1': { ...duel, matchmaking: { waitMs: 20000, gatherMs: 500 } },
    },
    boards: { 'conquest-v1': ({ score, stats }) => int(score, 0, MAX_SCORE) && stats !== null && typeof stats === 'object' && !Array.isArray(stats) && Object.keys(stats).length === 0 },
    slots: { auto: { 1: validRecord } },
  };
}
