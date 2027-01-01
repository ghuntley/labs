// Atomic Bomberman referee. The hub runs the same rules and bots as the
// offline game. Clients send only where they walked and which buttons they
// pressed; bombs, flames, pickups, walls and scores are decided here.
import { randomInt } from 'node:crypto';
import { T } from '../../games/atomic-bomberman/core/tuning.js';
import { createMatch, stepMatch, attachNet, detachNet, grounded, ALIVE } from '../../games/atomic-bomberman/core/sim.js';
import { think } from '../../games/atomic-bomberman/core/bots.js';
import { validInput, validConfig, unpackConfig, applyInput, encode, record } from '../../games/atomic-bomberman/core/wire.js';

const STEP = 1 / T.stepHz;
const MAX_CATCHUP_MS = 500;
const PUBLISH_MS = 100;
const FINAL_SEC = 9;
const CONFIG_WAIT_MS = 700;
const IDLE_TAKEOVER_MS = 25000;
const QUICK = { arena: -1, scheme: 0, wins: 3, roundSec: 120, walls: 3, ghosts: true, revive: true, teams: false, level: 1, seats: 10 };

// Each referee is bounded: ten bombers, eighty bombs, a short event log and
// at most half a second of catch-up per call.
export function referee(rules, seats, now, { loop }) {
  const ref = { rules, loop, m: null, log: { seq: 0, list: [] }, serial: 0, last: now, acc: 0, pub: 0, view: null,
    seats: new Map(), broken: false, over: false };
  for (const s of seats) ref.seats.set(s, { slot: -1, heard: now, online: true, ack: 0 });
  begin(ref);
  return ref;
}

function begin(ref) {
  const humans = [...ref.seats.keys()];
  const count = Math.min(T.maxPlayers, Math.max(2, humans.length, ref.rules.seats));
  const players = [];
  for (let i = 0; i < count; i++) {
    const seat = humans[i];
    if (seat !== undefined) {
      ref.seats.get(seat).slot = i;
      players.push({ seat, remote: true, color: i, team: i % 2, level: ref.rules.level });
    } else players.push({ bot: true, color: i, team: i % 2, level: ref.rules.level });
  }
  ref.m = createMatch({ seed: randomInt(2 ** 31), rules: ref.rules, players, online: true });
  ref.m.serial = ++ref.serial;
  ref.round = ref.m.round;
  syncAcks(ref);
  publish(ref);
}
function syncAcks(ref) {
  for (const s of ref.seats.values()) {
    const p = ref.m.g.players[s.slot];
    if (p?.net) p.net.ack = s.ack;
  }
}
function publish(ref) {
  record(ref.log, ref.m.g);
  ref.m.events.length = 0;
  ref.view = encode(ref.m, ref.log);
}

function handToBot(ref, s) {
  const p = ref.m.g.players[s.slot];
  if (!p) return;
  s.ack = p.net?.ack ?? s.ack;
  detachNet(p);
  p.r.remote = false; p.r.bot = true; p.r.seat = 0;
  s.slot = -1;
}
function takeOver(ref, seat, s) {
  const g = ref.m.g;
  const bots = g.players.filter(p => p.r.bot);
  if (!bots.length) return;
  // Prefer a bomber still in the fight.
  const p = bots.find(grounded) ?? bots.find(b => b.state === ALIVE) ?? bots[0];
  s.slot = p.id;
  Object.assign(p.r, { bot: false, remote: true, seat, wins: 0, kills: 0, deaths: 0 });
  delete p.brain;
  attachNet(p);
  p.net.ack = s.ack;
  if (p.state === ALIVE) p.shield = Math.max(p.shield, 1.5);
}

export function join(ref, seat, now) {
  if (ref.seats.has(seat)) return;
  const s = { slot: -1, heard: now, online: true, ack: 0 };
  ref.seats.set(seat, s);
  takeOver(ref, seat, s);
}
export function drop(ref, seat) {
  const s = ref.seats.get(seat);
  if (!s) return;
  handToBot(ref, s);
  ref.seats.delete(seat);
}

export function input(ref, seat, msg, now) {
  const s = ref.seats.get(seat);
  if (!s) return;
  const key = `${msg.x},${msg.y},${msg.n}`;
  const active = key !== s.key && msg.r === ref.m.serial;
  s.key = key;
  if (active) s.heard = now;
  const p = ref.m.g.players[s.slot];
  if (!p) { s.ack = Math.max(s.ack, msg.n); return; }
  if (p.auto && !active && s.online) { s.ack = Math.max(s.ack, msg.n); return; }
  if (p.auto) { p.auto = false; delete p.brain; attachNet(p); p.net.ack = s.ack; }
  applyInput(ref.m, p, msg);
  s.ack = p.net.ack;
}

// Returns true when a new snapshot is ready.
export function advance(ref, now) {
  if (ref.broken || ref.over) return false;
  try {
    ref.acc += Math.min(MAX_CATCHUP_MS, Math.max(0, now - ref.last)) / 1000;
    ref.last = now;
    for (const s of ref.seats.values()) {
      const p = ref.m.g.players[s.slot];
      // A silent or disconnected seat is minded by a bot until it returns.
      if (p && p.net && (!s.online || now - s.heard > IDLE_TAKEOVER_MS) && ref.m.phase === 'play') {
        s.ack = p.net.ack; detachNet(p); p.auto = true;
      }
    }
    while (ref.acc >= STEP) {
      ref.acc -= STEP;
      stepMatch(ref.m, STEP, think);
      if (ref.m.round !== ref.round) {
        ref.round = ref.m.round;
        ref.m.serial = ++ref.serial;
        ref.log.list.length = 0;
        for (const s of ref.seats.values()) { const p = ref.m.g.players[s.slot]; if (p) s.heard = now; }
        syncAcks(ref);
      }
      if (ref.m.g.events.length) record(ref.log, ref.m.g);
    }
    if (ref.m.phase === 'final' && ref.m.phaseT >= (ref.loop ? FINAL_SEC : 1)) {
      if (ref.loop) { ref.log.list.length = 0; begin(ref); ref.pub = now; return true; }
      ref.over = true; publish(ref); return true;
    }
    if (now - ref.pub >= PUBLISH_MS - 5) { ref.pub = now; publish(ref); return true; }
    return false;
  } catch {
    ref.broken = true; ref.over = true;
    return true;
  }
}

// ---------- public drop-in arena ----------
// The published object carries only the snapshot; the simulation hides in a
// side table so it is never serialised.
const hidden = new WeakMap();
const guard = (w, fn) => {
  const h = hidden.get(w);
  try { fn(h); } catch { if (h.ref) { h.ref.broken = true; } }
  if (h.ref?.broken) { h.ref = null; w.m = null; w.down = 1; }
  else w.m = h.ref ? h.ref.view : null;
};

export const liveArena = {
  max: 8,
  validate: (s, prev) => validInput(s) && s.n >= (prev?.n ?? 0),
  shared: {
    initial() {
      const w = { n: 0, m: null };
      hidden.set(w, { ref: null, seats: [] });
      return w;
    },
    presence(w, seats, now) {
      guard(w, h => {
        h.seats = seats;
        const online = seats.filter(s => s.online);
        w.n = online.length;
        if (!h.ref) {
          // One guest keeps playing locally; the referee starts for company.
          if (online.length >= 2 && !w.down) h.ref = referee(QUICK, online.map(s => s.seatId), now, { loop: true });
          return;
        }
        for (const id of [...h.ref.seats.keys()]) if (!seats.some(s => s.seatId === id)) drop(h.ref, id);
        for (const s of seats) {
          if (s.online) join(h.ref, s.seatId, now);
          const mine = h.ref.seats.get(s.seatId);
          if (mine) mine.online = s.online;
        }
        if (!h.ref.seats.size) h.ref = null; else publish(h.ref);
      });
    },
    tick(w, now) {
      const h = hidden.get(w);
      if (!h.ref) return false;
      let changed = false;
      guard(w, () => { changed = advance(h.ref, now); });
      return changed || !!w.down;
    },
    reduce(w, s, prev, { seatId, now }) {
      const h = hidden.get(w);
      if (h.ref) guard(w, () => { advance(h.ref, now); if (!h.ref.broken) input(h.ref, seatId, s, now); });
      return w;
    },
  },
};

// ---------- private rooms ----------
// Refereed rooms have no clock of their own, so every guest's 10 Hz input
// doubles as the heartbeat that advances the simulation.
function roomAdvance(room, now) {
  if (room.start === null) room.start = now;
  if (!room.ref && !room.done && (room.cfg || now - room.start >= CONFIG_WAIT_MS)) {
    room.ref = referee(room.cfg ?? { ...QUICK, seats: 6 }, room.ids.map((id, i) => i + 1).filter(i => !room.gone.has(i)), now, { loop: false });
  }
  if (room.ref) {
    advance(room.ref, now);
    if (room.ref.over) room.done = true;
  }
}
export const partyRoom = {
  min: 2, max: 10, durationMs: 30 * 60_000,
  validate: s => validInput(s) || validConfig(s),
  match: {
    initial: ids => ({ ids, ref: null, cfg: null, start: null, done: false, gone: new Set() }),
    act(room, id, s, now) {
      const seat = room.ids.indexOf(id) + 1;
      if (!seat || room.done) return;
      try {
        if (s.c) { if (seat === 1 && !room.ref && !room.cfg) room.cfg = unpackConfig(s); }
        roomAdvance(room, now);
        if (!s.c && room.ref && !room.done) input(room.ref, seat, s, now);
      } catch { room.done = true; }
    },
    view(room, id) {
      return { me: room.ids.indexOf(id) + 1, ids: room.ids, m: room.ref?.view ?? null, down: room.ref?.broken ? 1 : 0 };
    },
    forfeit(room, id) {
      const seat = room.ids.indexOf(id) + 1;
      room.gone.add(seat);
      if (room.ref) { drop(room.ref, seat); publish(room.ref); }
      if (!room.ref && room.ids.length - room.gone.size < 2) room.done = true;
    },
    finished: room => room.done,
  },
};
