// Live play over /sdk/labs.js. The run never waits for the network.
import { T } from './tuning.js';
import { DIR_NAMES, arc, leapDuration, leapHeight } from './sim.js';
import { clamp } from './course.js';

export const MODE = 'rally-v2';
export const BOARD = 'rally-v2';
// Wire actions.
const ACTS = ['idle', 'hop', 'leap2', 'leap3', 'leap4', 'charge', 'zip', 'leapfrog', 'flail', 'car', 'water', 'train', 'heron', 'out', 'frenzy', 'zipfrog'];
const DEAD = new Set(['car', 'water', 'train', 'heron', 'out']);
const MAX_ROW = 99_999;
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);

export function encode(f, { run, seed, t, gold = -1 }) {
  let a = 'idle', x = f.x, y = f.row;
  if (f.state === 'air' && f.move) {
    const m = f.move;
    x = m.x1; y = m.r1;
    a = m.kind === 'leap' ? `leap${clamp(m.tiles, 2, 4)}` : m.kind === 'zip' ? (m.grab === 'rival' ? 'zipfrog' : 'zip') : m.kind === 'leapfrog' ? 'leapfrog' : 'hop';
  } else if (f.state === 'dead') { a = f.cause === 'swept' ? 'water' : f.cause; y = f.y; }
  else if (f.state === 'out') { a = 'out'; y = f.y; }
  else if (f.state === 'charge' || f.state === 'flail') a = f.state;
  else if (f.frenzy > 0) a = 'frenzy';
  const m = ci(f.maxRow, 0, MAX_ROW);
  return {
    r: ci(run, 1, 1_000_000), x: ci(x * 100, -700, 700), y: Math.min(ci(y * 100, -500, MAX_ROW * 100), m * 100 + 600),
    m, p: ci(f.progress, 0, MAX_ROW), f: Math.max(0, DIR_NAMES.indexOf(f.face)), a: Math.max(0, ACTS.indexOf(a)),
    k: ci(f.skin, 0, 15), h: f.state === 'out' ? 0 : ci(Math.max(f.hearts, f.state === 'dead' ? 1 : 0), 0, 9),
    s: ci(f.score, 0, T.maxScore), g: gold, c: seed >>> 0, e: ci(t * 1000, 0, 2 ** 31),
  };
}

// Friendly, stable callsigns for anonymous guests.
const FIRST = ['Zippy', 'Mossy', 'Dapper', 'Soggy', 'Turbo', 'Lucky', 'Bouncy', 'Plucky', 'Wobbly', 'Sunny', 'Cheeky', 'Dizzy', 'Jumpy', 'Mighty', 'Slick', 'Jolly'];
const LAST = ['Toad', 'Newt', 'Ribbit', 'Croak', 'Hopper', 'Puddle', 'Skipper', 'Bullfrog', 'Sprout', 'Boots', 'Pickle', 'Wiggle', 'Dash', 'Splash', 'Bean', 'Comet'];
export function callsign(name = '') {
  const m = /^Guest-([0-9A-F]{4})/i.exec(name);
  if (!m) return String(name).slice(0, 16);
  const n = parseInt(m[1], 16);
  return `${FIRST[n & 15]} ${LAST[(n >> 4) & 15]}`;
}

// A remote frog. Each new target cell replays as a proper hop locally, so
// ten updates a second still look like hopping rather than sliding.
export class Peer {
  constructor(member) {
    this.id = `p${member.seatId}`;
    this.seat = member.seatId;
    this.name = callsign(member.name);
    this.remote = true;
    this.seq = -1;
    this.state = 'idle'; this.x = 0; this.y = 0; this.row = 0; this.h = 0; this.face = 'up';
    this.move = null; this.tongue = null; this.charge = 0; this.frenzy = 0; this.shield = 0; this.idleT = 0;
    this.maxRow = 0; this.alive = false; this.ready = false; this.queue = [];
  }
  push(m, emit) {
    if (!m.state || m.seq <= this.seq) return;
    this.seq = m.seq;
    const s = m.state, act = ACTS[s.a] ?? 'idle';
    const x = s.x / 100, y = s.y / 100;
    const fresh = !this.ready || s.r !== this.run;
    this.run = s.r; this.look = s.k; this.skin ??= s.k; this.score = s.s; this.hearts = s.h; this.maxRow = s.m; this.face = DIR_NAMES[s.f];
    this.seed = s.c;
    const wasDead = !this.alive;
    if (fresh || Math.abs(y - (this.ty ?? y)) > 8) {
      Object.assign(this, { x, y, row: Math.round(y), tx: x, ty: y, h: 0, move: null, ready: true });
      this.queue.length = 0;
      this.setGround(act);
      return;
    }
    if (DEAD.has(act)) {
      this.tx = x; this.ty = y; this.x = x; this.y = y; this.row = Math.round(y); this.move = null; this.h = 0; this.queue.length = 0;
      if (!wasDead) {
        this.alive = false; this.state = 'dead'; this.cause = act === 'out' ? this.cause ?? 'car' : act;
        emit?.({ type: 'die', frog: this, cause: this.cause, dir: 1 });
      }
      if (act === 'out') this.state = 'out';
      return;
    }
    if (wasDead) {
      Object.assign(this, { x, y, row: Math.round(y), tx: x, ty: y, move: null, h: 0 });
      this.queue.length = 0;
      this.setGround(act);
      this.shield = 1;
      emit?.({ type: 'respawn', frog: this });
      return;
    }
    const moved = Math.abs(y - this.ty) > 0.5 || (Math.abs(x - this.tx) > 0.6);
    this.ground = act;
    if (moved) {
      this.queue.push({ x, y, act });
      if (this.queue.length > 3) { const q = this.queue.splice(0, this.queue.length - 1).pop(); this.x = q.x; this.y = q.y; this.move = null; }
    } else if (this.queue.length) this.queue[this.queue.length - 1].x = x;
    else if (this.move) this.move.x1 = x;
    this.tx = x; this.ty = y;
    if (!moved && !this.move && !this.queue.length) this.setGround(act);
  }
  setGround(act) {
    this.ground = act;
    if (DEAD.has(act)) { this.alive = false; this.state = act === 'out' ? 'out' : 'dead'; this.cause = act === 'out' ? 'car' : act; return; }
    this.alive = true;
    const st = act === 'charge' || act === 'flail' ? act : 'idle';
    if (st !== this.state) { this.charge = 0; this.idleT = 0; }
    this.state = st;
    this.frenzy = act === 'frenzy' ? 5 : 0;
  }
  update(dt, emit) {
    if (!this.ready) return;
    this.shield -= dt;
    if (this.tongue) { this.tongue.t += dt; if (this.tongue.t > this.tongue.dur) this.tongue = null; }
    if (!this.alive) return;
    if (!this.move && this.queue.length) {
      const q = this.queue.shift();
      const dist = Math.max(Math.abs(q.y - this.y), Math.abs(q.x - this.x));
      let kind = 'hop', dur = T.hopSec, height = T.hopHeightTiles, tiles = Math.round(dist), grab;
      if (q.act.startsWith('leap') && q.act !== 'leapfrog') { kind = 'leap'; tiles = +q.act[4]; dur = leapDuration(tiles); height = leapHeight(tiles); }
      else if (q.act === 'zip' || q.act === 'zipfrog') { kind = 'zip'; dur = T.grabSec; height = 0.8; grab = q.act === 'zipfrog' ? 'rival' : 'float'; this.tongue = { kind: 'grab', t: 0, dur, x: q.x, row: q.y }; }
      else if (q.act === 'leapfrog') { kind = 'leapfrog'; dur = T.leapfrogSec; height = T.leapfrogHeightTiles; }
      else if (dist > 1.6) { kind = 'leap'; dur = leapDuration(tiles); height = leapHeight(Math.min(4, tiles)); }
      if (this.queue.length) dur *= 0.7;
      this.move = { kind, x0: this.x, r0: this.y, x1: q.x, r1: q.y, dur, height, u: 0, tiles, grab };
      this.state = 'air'; this.idleT = 0;
      emit?.({ type: 'jump', frog: this, kind, tiles });
    }
    if (this.move) {
      const m = this.move;
      m.u = Math.min(1, m.u + dt / m.dur);
      this.x = m.x0 + (m.x1 - m.x0) * m.u;
      this.y = m.r0 + (m.r1 - m.r0) * m.u;
      this.row = Math.round(this.y);
      this.h = arc(m.u) * m.height;
      if (m.u >= 1) {
        this.move = null; this.h = 0; this.row = Math.round(this.y);
        this.setGround(this.ground);
        emit?.({ type: 'land', frog: this, kind: m.kind, tiles: m.tiles });
      }
    } else {
      this.x += (this.tx - this.x) * (1 - Math.exp(-12 * dt));
      this.idleT += dt;
      if (this.state === 'charge') this.charge += dt;
    }
  }
}

const FATAL = ['policy', 'player_changed', 'replaced', 'unauthorized', 'forbidden', 'closed', 'not_found'];

export class Live {
  constructor(client, hooks) {
    this.client = client;
    this.hooks = hooks;
    this.peers = new Map();
    this.list = [];
    this.epoch = 0; this.errors = 0; this.n = 0;
    this.active = false; this.online = false;
    this.shared = null;
    client.onStatus(s => {
      this.status = s;
      if (s === 'offline' || s === 'retrying' || s === 'closed') this.drop();
      this.report();
    });
  }
  get now() { return this.client.now(); }
  report() { this.hooks.onStatus?.(this.online ? this.count : 0, this.online ? 'live' : this.stopped ? 'off' : this.active ? (this.status === 'online' || this.status === 'connecting' || this.status === 'idle' ? 'joining' : 'offline') : 'off'); }

  play() { this.active = true; this.errors = 0; this.join(); this.report(); }
  leave() {
    this.active = false; this.epoch++;
    clearTimeout(this.timer);
    const room = this.room;
    this.room = null;
    this.drop();
    room?.leave({ flush: true });
    this.report();
  }
  drop() {
    const had = this.online;
    this.online = false; this.count = 0;
    this.peers.clear(); this.list = [];
    this.shared = null;
    if (had) this.hooks.onLeave?.();
  }
  async join() {
    if (!this.active || this.room || this.joining || this.stopped) return;
    this.joining = true;
    const epoch = this.epoch;
    let closed = false;
    const current = () => epoch === this.epoch && !closed;
    const fail = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.drop();
      if (FATAL.includes(reason)) { this.stopped = true; this.report(); return; }
      const wait = Math.max(after, Math.min(15000, 700 * 2 ** this.errors++) + Math.random() * 400);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.join(), wait);
      this.report();
    };
    try {
      let handle = null;
      const early = [];
      handle = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (handle) this.receive(v); else early.push(v); },
        onClose: reason => { if (reason !== 'left') fail(reason); },
        onEvent: (e, seat) => { if (current()) this.event(e, seat); },
      });
      if (current()) {
        this.room = handle; this.errors = 0; this.n = 0; this.seat = handle.seatId;
        this.receive(early[early.length - 1] ?? handle.view);
      } else if (!closed) handle.leave();
    } catch (err) { fail(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active) this.join();
    }
  }

  receive(view) {
    const here = view.members.filter(m => m.online);
    if (!here.some(m => m.seatId === this.seat)) { this.drop(); this.report(); return; }
    const first = !this.online;
    this.online = true;
    this.count = here.length;
    this.shared = view.shared;
    for (const id of [...this.peers.keys()]) if (!here.some(m => m.seatId === id)) this.peers.delete(id);
    for (const m of here) {
      if (m.seatId === this.seat) continue;
      let p = this.peers.get(m.seatId);
      if (!p) { p = new Peer(m); this.peers.set(m.seatId, p); if (!first) this.hooks.onJoin?.(p); }
      const seat = view.shared?.seats.find(s => s.seatId === m.seatId);
      p.color = seat?.color ?? 0; p.wins = seat?.wins ?? 0;
      p.push(m, first ? null : e => this.hooks.onPeer?.(e));
    }
    this.list = [...this.peers.values()].filter(p => p.ready && p.seed === view.shared?.seed && p.state !== 'out');
    this.hooks.onShared?.(view.shared, first);
    this.report();
  }
  event(e, seat) {
    const p = this.peers.get(seat);
    if (!p || !p.ready) return;
    if (e.k === 1 && !p.tongue) p.tongue = { kind: 'fly', t: 0, dur: T.tongueOutSec + T.tongueBackSec, x: e.x / 100, row: e.y / 100 };
    this.hooks.onEvent?.(e, p);
  }
  emit(k, x = 0, y = 0, to = 0) {
    if (!this.online || !this.room || this.count < 2) return;
    const now = performance.now();
    if (now - (this.lastEmit ?? 0) < 120 && k !== 3) return;
    this.lastEmit = now;
    this.room.emit({ n: ++this.n, k, x: ci(x * 100, -1200, 1200), y: ci(y * 100, -500, MAX_ROW * 100), to });
  }
  send(state) { if (this.online && this.room) this.room.send(state); }
  update(dt) { for (const p of this.list) p.update(dt, e => this.hooks.onPeer?.(e)); }
  me() { return this.shared?.seats.find(s => s.seatId === this.seat); }
}

// Where to drop into a course others are already racing.
export function packRow(shared, seat) {
  const rows = (shared?.seats ?? []).filter(s => s.seatId !== seat && s.online && s.live).map(s => s.row).sort((a, b) => a - b);
  if (!rows.length) return null;
  return rows[Math.floor((rows.length - 1) / 2)];
}
