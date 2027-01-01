// Gambitfall referee. The hub runs the same simulation and bots as offline
// play. Browsers report where their own piece walked (speed-checked here) and
// send numbered, rate-limited orders. Combat, gold and checkmate live here.
import { randomInt } from 'node:crypto';
import { Referee } from '../../games/chess-dota/core/referee.js';
import { LIVE_MODE, ROOM_MODE, validPacket } from '../../games/chess-dota/core/wire.js';
import { R } from '../../games/chess-dota/core/rules.js';

const SEATS = R.teamSize * 2;
const MAX_LIVE = 6; // concurrent simulations across the hub
const live = new Set();
function room(now) {
  for (const r of live) { if (r.over || r.dead) live.delete(r); else if (now - r.touched > 45_000) { live.delete(r); r.parked = true; } }
  // The hub closes an emptied room silently. A running court is touched every
  // few hundred milliseconds, so a quiet one has been abandoned.
  if (live.size >= MAX_LIVE) {
    let old = null;
    for (const r of live) if (now - r.touched > 6000 && (!old || r.touched < old.touched)) old = r;
    if (old) { live.delete(old); old.parked = true; }
  }
  return live.size < MAX_LIVE;
}
function open(now, o) {
  if (!room(now)) return null;
  const r = new Referee({ seed: randomInt(2 ** 31), now, ...o });
  r.touched = now; live.add(r);
  return r;
}

function reclaim(r, now) { if (r.parked) { if (!room(now)) throw new Error('busy'); r.parked = false; live.add(r); } }

// ---------- public drop-in court ----------
const hidden = new WeakMap();
function guard(w, fn) {
  const h = hidden.get(w);
  if (!h || !h.ref) return false;
  let out = false;
  try { out = fn(h.ref, h); } catch { h.ref.dead = true; h.ref = null; w.m = null; w.down = 1; return true; }
  w.m = h.ref.view;
  return out;
}
export const liveCourt = {
  max: SEATS,
  validate: (s, prev) => validPacket(s) && s.n >= (prev?.n ?? 0),
  shared: {
    initial() { const w = { m: null, down: 0 }; hidden.set(w, { ref: null, fresh: true }); return w; },
    presence(w, seats, now) {
      const h = hidden.get(w);
      if (h.fresh) { h.fresh = false; h.ref = open(now, { loop: true }); if (!h.ref) w.down = 1; }
      guard(w, ref => {
        ref.touched = now; reclaim(ref, now);
        for (const id of [...ref.seats.keys()]) if (!seats.some(s => s.seatId === id)) ref.drop(id);
        for (const s of seats) { ref.join(s.seatId, now); ref.setOnline(s.seatId, s.online); }
      });
    },
    tick(w, now) {
      return guard(w, ref => {
        if (![...ref.seats.values()].some(s => s.online)) { ref.last = now; return false; } // nobody watching: hold
        ref.touched = now; reclaim(ref, now);
        return ref.advance(now);
      });
    },
    reduce(w, s, prev, { seatId, now }) {
      guard(w, ref => { ref.advance(now); ref.input(seatId, s, now); });
      return w;
    },
  },
};

// ---------- private courts ----------
// Refereed rooms have no clock of their own; each guest's heartbeat advances play.
function priv(fn) {
  return (m, ...a) => { if (m.done && !m.ref) return; try { fn(m, ...a); } catch { m.down = true; m.done = true; if (m.ref) m.ref.dead = true; } };
}
const act = priv((m, id, s, now) => {
  const seat = m.ids.indexOf(id) + 1;
  if (!seat || m.done) return;
  if (!m.ref) {
    m.ref = open(now, { loop: false, seats: m.ids.map((_, i) => i + 1).filter(i => !m.gone.has(i)) });
    if (!m.ref) { m.down = true; m.done = true; return; }
  }
  m.ref.touched = now; reclaim(m.ref, now);
  m.heard.set(seat, now);
  for (const [i, t] of m.heard) m.ref.setOnline(i, now - t < 4000);
  m.ref.input(seat, s, now);
  m.ref.advance(now);
  if (m.ref.over) m.done = true;
});
export const privateCourt = {
  min: 2, max: SEATS, durationMs: (R.matchLimitSec + 90) * 1000,
  validate: s => validPacket(s),
  match: {
    initial: ids => ({ ids, ref: null, done: false, down: false, gone: new Set(), heard: new Map() }),
    act,
    view: (m, id) => ({ me: m.ids.indexOf(id) + 1, ids: m.ids, m: m.down ? null : m.ref?.view ?? null, down: m.down ? 1 : 0 }),
    forfeit: priv((m, id) => { const seat = m.ids.indexOf(id) + 1; m.gone.add(seat); m.heard.delete(seat); m.ref?.drop(seat); }),
    finished: m => m.done,
  },
};

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['best', 'wins', 'games', 'live', 'kills', 'mates'];
const MAX_SCORE = 100000;
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k)) &&
  int(d.best, 0, MAX_SCORE) && int(d.games, 0, 1e6) && int(d.wins, 0, d.games) && int(d.live, 0, d.wins) && int(d.kills, 0, 1e8) && int(d.mates, 0, 31);

export function chessDota() {
  return {
    liveModes: { [LIVE_MODE]: liveCourt },
    modes: { [ROOM_MODE]: privateCourt },
    boards: { 'mate-v1': ({ score, stats }) => int(score, 0, MAX_SCORE) && stats !== null && typeof stats === 'object' && !Array.isArray(stats) && Object.keys(stats).length === 0 },
    slots: { auto: { 1: validRecord } },
  };
}
