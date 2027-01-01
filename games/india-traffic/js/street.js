// The shared layer: rotating street events, other drivers (live or local), ride-alongs.
import * as Rules from './rules.js';
import { KIND, PHASE, OP, EV, MSG } from './rules.js';
import { clamp, dist, damp } from './util.js';
import { makeVehicle, overlap, resolve, pointBoxDist } from './physics.js';
import { makePilot, pilot } from './pilot.js';
import { VEHICLES, VID } from './vehicles.js';
import { nearestEdge, pushCircle } from './city.js';

export const EVENT_INFO = [
  { name: 'Mango Rush', color: '#ffb300', blurb: 'A mango lorry tipped over! Grab the golden mangoes.' },
  { name: 'Stop the Tow Truck', color: '#c77dff', blurb: 'Bhatia’s crew is hauling off a neighbour’s scooter. Ram that truck!' },
  { name: 'Chowk Sprint', color: '#40e0d0', blurb: 'Street race! Hit the start gate to join.' },
];
export const SHOUTS = ['Chalo, let’s go!', 'Side please!', 'Oye, nice driving!', 'Follow me!', 'Help! Cops on me!', 'Chai break?'];
export const CREW_COLORS = [0x00e5ff, 0xff4081, 0x76ff03, 0xff9100, 0xe040fb, 0xffff00, 0x448aff, 0xff6e40];
const BOTS = [['Chintu', 'bike'], ['Bunty', 'hatch'], ['Gudiya', 'auto'], ['Rinku', 'sports'], ['Sweety', 'scooter']];
const NICK_A = ['Turbo', 'Masala', 'Rocket', 'Jalebi', 'Samosa', 'Mirchi', 'Lassi', 'Dhol', 'Toofan', 'Bijli', 'Chai', 'Mango', 'Filmi', 'Kaju', 'Papad', 'Tabla'];
const NICK_B = ['Tiger', 'Pilot', 'Ustad', 'Raja', 'Rani', 'Captain', 'Comet', 'Peacock', 'Falcon', 'Monsoon', 'Sultan', 'Star', 'Cheetah', 'Rider', 'Express', 'Kite'];
/** A friendlier handle for an anonymous guest, stable for that profile. */
export function nickname(id, fallback = 'Driver') {
  const m = /([0-9a-f]{6})/i.exec(String(id || ''));
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `${NICK_A[n & 15]} ${NICK_B[(n >> 4) & 15]}`;
}

export class Street {
  constructor(g, crew = true) {
    this.g = g; this.crew = crew;
    this.local = true; this.me = 1; this.now = 1000;
    this.w = Rules.initial(g.seed * 7919 + 13);
    this.bots = []; this.bodies = []; this.target = null;
    this.net = null; // {op(op), msg(k, a, to), now()} while connected to the hub
    this.seat = 0; this.shared = null; this.track = false;
    this.seen = { ev: 0, phase: -1 }; this.paid = -1; this.hitCd = 0; this.pending = new Set();
    this.suspended = false; this.joined = false; this.decoyCd = 0;
    this.names = new Map([[1, 'You']]);
    if (crew) for (let i = 0; i < 3; i++) this.addBot(i);
    this.syncLocalSeats(g.save.done ? EV.firstWaitMs : 40000);
  }
  addBot(i) {
    const [name, key] = BOTS[i % BOTS.length];
    const id = 101 + i;
    const q = Rules.along((i * 2 + 1) % Rules.LOOPS.length, i * 150);
    const b = { id, name, key, bot: true, x: q.x, z: q.z, a: Math.atan2(q.dx, q.dz), v: 0, car: null, color: CREW_COLORS[i + 1], type: VID[key], goal: null, wp: i * 3, cd: 0 };
    this.bots.push(b); this.names.set(id, name);
    return b;
  }
  syncLocalSeats(wait = EV.firstWaitMs) {
    Rules.presence(this.w, [{ seatId: 1, online: true }, ...this.bots.map((b) => ({ seatId: b.id, online: true }))], this.now);
    const me = this.w.seats[0]; me.x = this.g.player.x; me.z = this.g.player.z; me.seen = true;
    Rules.reschedule(this.w, this.now, wait);
  }

  // ------------------------------------------------------------ connection surface
  // Peers show up as soon as the hub link is open. Events move to the hub only
  // while somebody else is in town; a lone driver keeps the local crew.
  link(net, seat, w) {
    this.net = net; this.seat = seat; this.shared = w; this.sharedNames = new Map();
    this.settle();
  }
  unlink() {
    if (!this.net) return;
    if (this.g.player.ride) this.hopOff();
    this.net = null; this.seat = 0; this.shared = null; this.g.peers.clear(); this.bodies.length = 0;
    this.goLocal();
  }
  feed(w) { this.shared = w; if (!this.local) this.adopt(w, false); else this.settle(); }
  get busy() { return this.w.phase === PHASE.LIVE && !this.suspended && (this.joined || !!this.myRow()); }
  settle() {
    if (!this.net) return;
    const company = this.g.peers.size > 0;
    if (this.local && company && !this.shared.idle && !this.busy) this.goLive();
    else if (!this.local && !company && !this.busy && !(this.w.phase === PHASE.DONE && this.myRow())) this.goLocal();
  }
  goLive() {
    for (const b of this.bots) this.unbody(b);
    this.local = false; this.me = this.seat; this.now = this.net.now(); this.track = false;
    this.names = this.sharedNames;
    this.adopt(this.shared, true);
    this.joined = !!this.myRow();
    this.g.emit('shared', { on: true });
  }
  goLocal() {
    if (this.local) return;
    this.local = true; this.me = 1; this.track = false; this.joined = false;
    this.clearTarget();
    this.now = 1000; this.w = Rules.initial((this.g.seed + Math.floor(this.g.time)) >>> 0);
    this.seen = { ev: 0, phase: -1 }; this.paid = -1; this.pending.clear(); this.names = new Map([[1, 'You']]);
    for (const b of this.bots) { this.names.set(b.id, b.name); b.goal = null; }
    this.syncLocalSeats();
    this.g.emit('shared', { on: false });
  }
  adopt(w, baseline) {
    const prev = this.w;
    this.w = w;
    if (baseline) {
      this.clearTarget(); this.pending.clear();
      this.seen = { ev: w.ev, phase: w.phase };
      this.paid = w.phase === PHASE.DONE ? w.ev : -1;
      this.joined = false;
      return;
    }
    if (prev.ev === w.ev && w.kind === KIND.MANGO && !this.local) w.taken.forEach((id, i) => { if (id && !prev.taken[i]) this.onGrab(i, id); });
    this.watch();
  }
  name(id) { return id === this.me ? 'You' : this.names.get(id) || this.g.peers.get(id)?.name || 'Driver'; }

  suspend(on) {
    this.suspended = on;
    if (on) { this.joined = false; this.track = false; for (const b of this.bots) this.unbody(b); }
    else if (this.local) Rules.reschedule(this.w, this.now, EV.firstWaitMs);
  }
  /** Ask the GPS to lead the way to the current event. */
  toggleTrack() {
    if (this.suspended || this.w.phase === PHASE.DONE || this.w.idle) return false;
    this.track = !this.track;
    if (this.track) this.g.waypoint = null;
    return this.track;
  }

  // ------------------------------------------------------------ ops
  op(code, arg) {
    const ev = this.w.ev % 1000, p = this.g.player;
    if (this.local) return this.apply(this.me, code, ev, arg, p.x, p.z);
    const key = code * 100 + (code === OP.HIT ? 0 : arg);
    if (this.pending.has(key) && code !== OP.HIT) return false;
    if (code !== OP.HIT) this.pending.add(key);
    this.net?.op([code, ev, arg]);
    return true;
  }
  apply(id, code, ev, arg, x, z) {
    const ok = Rules.act(this.w, id, [code, ev, arg], x, z, this.now);
    if (ok && code === OP.GRAB) this.onGrab(arg, id);
    if (ok) this.watch();
    return ok;
  }
  onGrab(i, id) {
    const m = Rules.mangoAt(this.w, i);
    this.g.emit('mango', { x: m.x, z: m.z, mine: id === this.me, n: this.myRow()?.pts || 0 });
  }
  msg(k, a = 0, to = 0) { if (this.net && this.g.peers.size) this.net.msg(k, a, to); }
  myRow() { return this.w.board.find((b) => b.id === this.me); }

  watch() {
    const w = this.w, g = this.g;
    if (w.ev === this.seen.ev && w.phase === this.seen.phase) return;
    const was = this.seen; this.seen = { ev: w.ev, phase: w.phase }; this.pending.clear();
    if (w.ev !== was.ev) { this.joined = false; this.track = false; this.clearTarget(); for (const b of this.bots) { b.goal = null; b.cd = 0; } }
    if (w.phase === PHASE.LIVE && this.local && w.kind === KIND.CHASE) w.goal = EV.chaseHpBase + 8 * this.bots.length;
    if (w.phase === PHASE.LIVE && !this.suspended) g.emit('eventStart', { kind: w.kind, info: EVENT_INFO[w.kind], where: Rules.LOOPS[w.loop].name });
    if (w.phase === PHASE.DONE && this.paid !== w.ev) {
      this.paid = w.ev;
      let pay = Rules.payout(w, this.me);
      // riding shotgun earns a share of the driver's take
      if (g.player.ride) pay = Math.max(pay, Math.round(Rules.payout(w, g.player.ride) * 0.6));
      const row = this.myRow();
      if (pay > 0) { g.earn(pay, true); g.save.events++; }
      if (row || pay > 0 || (!this.suspended && this.joined)) g.emit('eventEnd', { kind: w.kind, info: EVENT_INFO[w.kind], won: w.won, pay, row, winner: this.standings()[0] });
      this.joined = false; this.track = false;
    }
  }
  standings() {
    const w = this.w;
    return w.board.slice().sort((a, b) => (w.kind === KIND.RACE ? (a.fin || 99) - (b.fin || 99) || b.pts - a.pts || a.at - b.at : b.pts - a.pts)).map((b) => ({ ...b, name: this.name(b.id), me: b.id === this.me }));
  }

  // ------------------------------------------------------------ per step
  step(dt) {
    const g = this.g, p = g.player;
    this.hitCd -= dt; this.decoyCd -= dt;
    this.bodies.length = 0;
    if (this.net) { this.settle(); this.stepPeers(dt); }
    const w = this.w;
    if (this.local) {
      if (!this.suspended || w.phase !== PHASE.WAIT) {
        this.now += dt * 1000;
        const me = w.seats[0]; if (me) { me.x = p.x; me.z = p.z; me.seen = true; }
        if (Rules.tick(w, this.now)) this.watch();
      }
      if (this.seen.phase === -1) this.watch();
      this.stepBots(dt);
    } else this.now = this.net.now();
    // chase target body
    const live = w.phase === PHASE.LIVE;
    if (w.kind === KIND.CHASE && w.phase !== PHASE.WAIT && !this.suspended) this.stepTarget(dt); else if (this.target) this.clearTarget();
    if (!live || this.suspended || p.down) return;

    if (w.kind === KIND.MANGO) {
      const r = p.car || p.ride ? 4.2 : 2.6;
      for (let i = 0; i < EV.mangoes; i++) {
        if (w.taken[i]) continue;
        const m = this.mango(i);
        if (Math.abs(m.x - p.x) < r && Math.abs(m.z - p.z) < r && Math.hypot(m.x - p.x, m.z - p.z) < r) { this.joined = true; this.op(OP.GRAB, i); }
      }
    } else if (w.kind === KIND.RACE) {
      const row = this.myRow(), next = row ? row.pts + 1 : 0;
      if (row?.fin || next > EV.gates) return;
      if (!p.car) return;
      const q = Rules.gateAt(w, next);
      if (dist(p, q) < 13 && (!row || this.now - row.at > EV.gateGapMs)) {
        if (this.op(OP.GATE, next)) { this.joined = true; if (this.local && !next) w.end = Math.max(w.end, this.now + EV.liveMs[KIND.RACE]); g.emit('checkpoint', { x: q.x, z: q.z, n: next }); if (next === EV.gates) g.emit('toast', { text: 'Finished! Wait for the others…' }); }
      }
    }
  }
  mango(i) {
    const w = this.w, key = w.seed + ':' + w.ev + ':' + w.loop;
    if (this.mkey !== key) { this.mkey = key; this.mcache = Array.from({ length: EV.mangoes }, (_, k) => Rules.mangoAt(w, k)); }
    return this.mcache[i];
  }

  stepTarget(dt) {
    const g = this.g, w = this.w;
    const d = Rules.chaseDist(w, this.now);
    const q = Rules.along(w.loop, d), q2 = Rules.along(w.loop, d + 7), q0 = Rules.along(w.loop, d - 5);
    if (!this.target) {
      const t = (this.target = makeVehicle(VID.tow, q.x, q.z, Math.atan2(q.dx, q.dz), 0));
      Object.assign(t, { mode: 'ghost', ghost: true, keep: true, locked: true, driver: 'npc', wob: 0, color: 0x7b1fa2 });
      g.traffic.add(t);
    }
    const t = this.target;
    const hx = q2.x - q0.x, hz = q2.z - q0.z, hl = Math.hypot(hx, hz) || 1;
    t.wob = damp(t.wob, 0, 3, dt);
    const off = 2.2 + t.wob + Math.sin(this.now / 700) * 0.8 * (w.mps ? 1 : 0);
    const nx = hx / hl, nz = hz / hl;
    t.x = (q.x + q2.x + q0.x) / 3 + nz * off; t.z = (q.z + q2.z + q0.z) / 3 - nx * off;
    t.a = Math.atan2(nx, nz); t.v = w.mps; t.vx = nx * w.mps; t.vz = nz * w.mps;
    t.wheel += (w.mps * dt) / 0.4; t.roll = Math.sin(this.now / 90) * Math.abs(t.wob) * 0.05;
    // traffic ahead scatters
    this.scatter = (this.scatter || 0) - dt;
    if (this.scatter <= 0 && w.mps) { this.scatter = 0.5; if (dist(t, g.player) < 200) g.traffic.blast(t, 30); }
  }
  clearTarget() { if (this.target) { this.target.dead = true; this.g.traffic.cars = this.g.traffic.cars.filter((c) => c !== this.target); this.target = null; } }
  bumpTarget(a, b, o) {
    const ox = o.x, oz = o.z, side = Math.sign((a.x - b.x) * Math.cos(b.a) - (a.z - b.z) * Math.sin(b.a)) || 1;
    const bvx = b.vx, bvz = b.vz;
    const imp = resolve(a, b, { ...o }, a.spec.mass * 2, b.spec.mass, 0.5);
    b.vx = bvx; b.vz = bvz; b.spin = 0;
    if (this.w.phase !== PHASE.LIVE) return;
    if (this.hitCd <= 0 && (imp > 1.5 || Math.abs(a.v) > 6)) {
      b.wob = -side * 1.5;
      this.g.impact(a, Math.max(imp, 6), ox, oz);
      this.hitTarget(clamp(Math.round(imp / 3) + 1 + (a.boost ? 1 : 0), 1, EV.hitMax));
    }
  }
  hitTarget(n) {
    if (this.hitCd > 0 || !this.target || this.w.phase !== PHASE.LIVE) return;
    this.hitCd = 0.6; this.joined = true;
    this.target.flash = 0.15;
    this.g.emit('targetHit', { x: this.target.x, z: this.target.z, k: n * 4 });
    this.g.boost = Math.min(1, this.g.boost + 0.08);
    this.op(OP.HIT, n);
  }
  tossTarget(r) { return this.target && this.w.phase === PHASE.LIVE && dist(this.target, this.g.player) < r ? this.target : null; }

  // ------------------------------------------------------------ local crew
  unbody(b) { if (b.car) { b.x = b.car.x; b.z = b.car.z; b.car.dead = true; b.car = null; } }
  botGoal(b) {
    const w = this.w, live = w.phase === PHASE.LIVE;
    if (live && w.kind === KIND.MANGO) {
      if (b.cd > 1.5) return null;
      let best = null, bd = Infinity;
      for (let i = 0; i < EV.mangoes; i++) {
        if (w.taken[i] || this.bots.some((o) => o !== b && o.goal?.i === i)) continue;
        const m = this.mango(i), d = dist(m, b) + ((i * 31 + b.id) % 7) * 12;
        if (d < bd) { bd = d; best = { x: m.x, z: m.z, i }; }
      }
      return best;
    }
    if (live && w.kind === KIND.CHASE) { const q = Rules.chaseAt(w, this.now + 600); return { x: q.x, z: q.z, chase: true }; }
    if (w.kind === KIND.RACE && w.phase !== PHASE.DONE) {
      const row = w.board.find((r) => r.id === b.id);
      if (row?.fin) return null;
      const i = row ? row.pts + 1 : 0, q = Rules.gateAt(w, i);
      // hold the grid until the player turns up
      const hold = !live || (!this.myRow() && this.now - w.start < 35000 && !w.board.length);
      return { x: q.x, z: q.z, gate: i, wait: hold };
    }
    return null;
  }
  stepBots(dt) {
    const g = this.g, p = g.player, w = this.w;
    if (this.suspended) return;
    for (const b of this.bots) {
      b.cd -= dt; b.think = (b.think || 0) - dt;
      if (b.think <= 0 || !b.goal) {
        b.think = 0.5;
        let goal = this.botGoal(b);
        if (!goal) {
          if (!b.roam || dist(b.roam, b) < 15) { b.wp += 37; const q = Rules.along(b.id % Rules.LOOPS.length, b.wp * 9); b.roam = { x: q.x, z: q.z, roam: true }; }
          goal = b.roam;
        }
        b.goal = goal;
      } else if (b.goal.chase) Object.assign(b.goal, Rules.chaseAt(w, this.now + 500));
      const goal = b.goal;
      const seat = w.seats.find((s) => s.id === b.id);
      const dP = dist(b, p);
      // materialise near the player, stay abstract far away
      if (!b.car && dP < 150 && dP > 12) {
        const c = (b.car = makeVehicle(b.type, b.x, b.z, b.a, b.id));
        Object.assign(c, { mode: 'ai', driver: 'crew', keep: true, locked: true, crew: b, ai: makePilot({ aggr: 0.6, lane: 3 }), color: b.color });
        c.vx = Math.sin(b.a) * b.v; c.vz = Math.cos(b.a) * b.v;
        if (pushCircle(c.x, c.z, 1.5)) { const n = nearestEdge(c.x, c.z); c.x = n.x; c.z = n.z; }
        g.traffic.add(c);
      } else if (b.car && (dP > 190 || b.car.wrecked && dP > 60)) this.unbody(b);
      const racing = w.phase === PHASE.LIVE && !goal.roam;
      const pace = goal.roam ? 11 : goal.chase ? 19 : goal.gate !== undefined ? 16 + (b.id % 3) : 12.5;
      if (b.car) {
        const c = b.car;
        if (c.wrecked) { b.dead = (b.dead || 0) + dt; if (b.dead > 5) { b.dead = 0; this.unbody(b); const q = Rules.along(w.loop, b.id * 50); b.x = q.x; b.z = q.z; } continue; }
        c.ai.cruise = pace + 3; c.power = racing ? 0.85 : 0.7;
        // keep races honest-ish against the player
        if (goal.gate !== undefined) { const me = this.myRow(); c.power = clamp(0.72 + ((me ? me.pts : 0) - goal.gate + 1) * 0.1, 0.6, 1) * clamp(28 / c.spec.top, 0.75, 1.15); }
        let tx = goal.x, tz = goal.z;
        if (goal.chase && this.target) { tx = this.target.x; tz = this.target.z; }
        c.input = pilot(g, c, c.ai, tx, tz, dt, goal.wait ? { stop: 8 + (b.id % 3) * 5 } : { direct: 18, ignore: goal.chase ? this.target : null });
        b.x = c.x; b.z = c.z; b.a = c.a; b.v = c.v;
        b.slow = Math.abs(c.v) < 1 && !goal.wait ? (b.slow || 0) + dt : 0;
        if (b.slow > 6 && !g.inView(c.x, c.z)) { b.slow = 0; const n = nearestEdge(c.x, c.z); c.x = n.x; c.z = n.z; }
      } else {
        // glide along the dominant axis, which tracks the grid well enough off screen
        const dx = goal.x - b.x, dz = goal.z - b.z, d = Math.hypot(dx, dz);
        let sp = goal.wait && d < 15 ? 0 : pace * (goal.gate !== undefined ? 0.85 : 0.8);
        if (goal.gate !== undefined && !goal.wait) { const me = this.myRow(); if (me && goal.gate - 1 > me.pts) sp *= 0.7; }
        b.v = sp;
        const mv = Math.min(d, sp * dt);
        if (d > 0.01) {
          if (Math.abs(dx) > 2 && (Math.abs(dx) > Math.abs(dz) || Math.abs(dz) < 2)) { b.x += Math.sign(dx) * Math.min(mv, Math.abs(dx)); b.a = dx > 0 ? Math.PI / 2 : -Math.PI / 2; }
          else { b.z += Math.sign(dz) * Math.min(mv, Math.abs(dz)); b.a = dz > 0 ? 0 : Math.PI; }
        }
      }
      if (seat) { seat.x = b.x; seat.z = b.z; }
      if (w.phase !== PHASE.LIVE || goal.roam) continue;
      const d = dist(b, goal), ev = w.ev % 1000;
      // Bots hold back a little until the player shows up, so there's something left to win.
      const keen = this.joined || this.now - w.start > 35000;
      if (goal.i !== undefined && d < 6 && b.cd <= 0) { this.apply(b.id, OP.GRAB, ev, goal.i, b.x, b.z); b.cd = keen ? 5 : 11; b.goal = null; b.roam = null; }
      if (goal.gate !== undefined && !goal.wait && d < 12) { if (this.apply(b.id, OP.GATE, ev, goal.gate, b.x, b.z)) b.goal = null; }
      if (goal.chase && b.cd <= 0 && dist(b, Rules.chaseAt(w, this.now)) < (b.car ? 9 : 14)) {
        if (this.apply(b.id, OP.HIT, ev, 1, b.x, b.z) && this.target && dP < 80) { this.target.flash = 0.1; this.target.wob = 1; }
        b.cd = keen ? 3.2 : 7;
      }
    }
  }

  // ------------------------------------------------------------ live peers
  stepPeers(dt) {
    const g = this.g, p = g.player;
    for (const q of g.peers.values()) {
      if (!q.ready) continue;
      // everyone starts at the same kerb: latecomers pull up alongside
      if (!this.parked && q.id < this.seat && g.time < 20 && p.car && Math.abs(p.car.v) < 0.5 && dist(q, p) < 4) {
        this.parked = true;
        const k = 1 + (this.seat % 4), c = p.car, back = 5 * k, side = k % 2 ? 2.6 : 0;
        c.x += -Math.sin(c.a) * back + Math.cos(c.a) * side; c.z += -Math.cos(c.a) * back - Math.sin(c.a) * side;
        p.x = c.x; p.z = c.z;
      }
      if (q.type && !q.ride) {
        const S = VEHICLES[q.type];
        q.hw = S.wid / 2; q.hl = S.len / 2; q.spec = S; q.kind = 'peer';
        q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v;
        if (dist(q, p) < 200) this.bodies.push(q);
        // friendly shunting: each side resolves its own car
        const c = p.car;
        const o = c && Math.abs(q.x - c.x) < 12 && Math.abs(q.z - c.z) < 12 && Math.abs((q.y || 0) - c.y) < 1.5 ? overlap(c, q) : null;
        // newcomers stay see-through until they've pulled clear
        if (!q.solid && !o) q.solid = true;
        if (o && q.solid) {
          const body = { x: q.x, z: q.z, vx: q.vx, vz: q.vz, spin: 0 };
          const imp = resolve(c, body, { ...o }, c.spec.mass, S.mass, 0.4);
          if (imp > 4 && g.time - (q.bumpT || 0) > 1) { q.bumpT = g.time; g.impact(c, imp * 0.6, o.x, o.z); this.msg(MSG.BUMP, clamp(Math.round(imp), 0, 63), q.id); }
        }
      }
    }
    if (p.ride) {
      const q = g.peers.get(p.ride);
      if (!q || !q.type || q.ride) { this.hopOff(); g.emit('toast', { text: 'Your driver stopped. Back on your feet.' }); return; }
      p.x = q.x; p.z = q.z; p.y = q.y || 0; p.a = q.a; p.vx = q.vx || 0; p.vz = q.vz || 0;
    }
  }
  rideable() {
    if (!this.net) return null;
    let best = null, bd = 5;
    for (const q of this.g.peers.values()) {
      if (!q.ready || !q.type || q.ride || Math.abs(q.v) > 8) continue;
      const S = VEHICLES[q.type];
      let used = 1; for (const o of this.g.peers.values()) if (o.ride === q.id) used++;
      if (used >= Math.max(2, S.seats)) continue;
      const d = pointBoxDist(this.g.player.x, this.g.player.z, { x: q.x, z: q.z, a: q.a, hw: S.wid / 2, hl: S.len / 2 });
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  hopOn(q) { const p = this.g.player; p.ride = q.id; p.vx = p.vz = 0; this.g.clearInput(); this.g.emit('rideOn', { name: q.name, type: q.type }); }
  hopOff() {
    const p = this.g.player, q = this.g.peers.get(p.ride);
    p.ride = 0; p.y = 0; p.vx = p.vz = 0; p.vy = 0; p.ground = true;
    const S = q && VEHICLES[q.type], off = (S ? S.wid / 2 : 1) + 0.8;
    p.x += Math.cos(p.a) * off; p.z -= Math.sin(p.a) * off;
    const h = pushCircle(p.x, p.z, 0.4); if (h) { p.x = h.x; p.z = h.z; }
    this.g.emit('rideOff', {});
  }
  passengerToss() {
    const p = this.g.player;
    if (this.tossCd > this.g.time) return;
    const t = this.tossTarget(40);
    if (!t) { this.g.press('horn'); return; }
    this.tossCd = this.g.time + 0.8;
    this.g.toss(p, t, 'coconut', 10);
    this.msg(MSG.TOSS, 0);
  }
  onMsg(k, a, to, from) {
    const g = this.g, q = g.peers.get(from);
    if (!q) return;
    if (k === MSG.HORN) {
      q.hornT = 0.5;
      if (q.ready && dist(q, g.player) < 90) {
        if (!q.type && !q.ride) g.emit('whistle', { x: q.x, z: q.z });
        else g.emit('honk', { x: q.x, z: q.z, kind: VEHICLES[q.type]?.horn || 'auto', peer: true });
        if (q.type) g.traffic.blast({ x: q.x, z: q.z, a: q.a, hw: 1 });
      }
    }
    else if (k === MSG.SHOUT) { q.shout = SHOUTS[a % SHOUTS.length]; q.shoutT = 4; g.emit('shout', { name: q.name, text: q.shout, color: q.color }); }
    else if (k === MSG.DECOY && to === this.seat && g.police.stars && !g.police.floor && !g.missions.cur) {
      const n = Math.min(g.police.stars, 2); g.police.lower(n);
      g.emit('toast', { text: `${q.name} drew the police off you!` }); g.emit('decoy', {});
    } else if (k === MSG.BUMP && to === this.seat) { g.trauma = Math.min(1, g.trauma + a / 40); }
    else if (k === MSG.TOSS && this.target && q.ready) { g.shots.push({ kind: 'fx', x: q.x, y: 2, z: q.z, vx: (this.target.x - q.x) / 0.6, vz: (this.target.z - q.z) / 0.6, vy: 4, g: 14, t: 0, T: 0.6, fx: true }); }
  }
  shout(i) { this.msg(MSG.SHOUT, i); this.g.emit('shout', { name: 'You', text: SHOUTS[i], me: true }); if (this.local && !this.g.peers.size) { const b = this.bots[i % Math.max(1, this.bots.length)]; if (b) this.g.emit('shout', { name: b.name, text: SHOUTS[(i + 2) % SHOUTS.length], color: b.color, delay: 1.2 }); } }

  context() {
    const g = this.g, p = g.player;
    if (!this.net || this.decoyCd > 0 || this.suspended || p.ride) return null;
    for (const q of g.peers.values()) if (q.ready && q.heat > 0 && !(q.f & 64) && dist(q, p) < 30)
      return { label: `Draw the cops off ${q.name}`, short: 'Decoy', fn: () => {
        this.decoyCd = 20; this.msg(MSG.DECOY, 0, q.id);
        g.police.set(Math.max(g.police.stars, Math.min(2, q.heat)), 'Playing decoy'); g.earn(300);
        g.emit('toast', { text: `You took the heat for ${q.name}. +₹300` });
      } };
    return null;
  }

  // ------------------------------------------------------------ presentation helpers
  others() {
    const peers = this.net ? [...this.g.peers.values()].filter((q) => q.ready) : [];
    if (!this.local || this.suspended) return peers;
    return peers.length ? peers.concat(this.bots) : this.bots;
  }
  get live() { return this.w.phase === PHASE.LIVE && !this.suspended; }
  timeLeft() { const w = this.w; return Math.max(0, ((w.phase === PHASE.WAIT ? w.start : w.end) - this.now) / 1000); }
  markers() {
    const w = this.w, p = this.g.player, out = [];
    if (this.suspended || w.phase === PHASE.DONE || !w.start || w.idle) return out;
    const info = EVENT_INFO[w.kind], gps = this.joined || this.track;
    if (w.phase === PHASE.WAIT && w.kind !== KIND.RACE) {
      if (this.track) {
        let q = Rules.along(w.loop, w.d0);
        if (w.kind === KIND.MANGO) for (let i = 0, bd = Infinity; i < EV.mangoes; i++) { const m = this.mango(i), d = dist(m, p); if (d < bd) { bd = d; q = m; } }
        out.push({ x: q.x, z: q.z, kind: 'zone', r: 6, color: info.color, ev: true, gps: true });
      }
      return out;
    }
    if (w.kind === KIND.RACE) {
      const row = this.myRow(); if (row?.fin) return out;
      const i = row ? row.pts + 1 : 0; if (i > EV.gates) return out;
      const q = Rules.gateAt(w, i);
      out.push({ x: q.x, z: q.z, kind: 'gate', r: 9, color: i === EV.gates ? '#7CFC00' : info.color, ev: true, gps: !!row || this.track, tag: 'S' });
      if (row && i < EV.gates) { const n = Rules.gateAt(w, i + 1); out.push({ x: n.x, z: n.z, kind: 'gate', r: 6, color: info.color, faint: true, ev: true }); }
    } else if (w.phase === PHASE.LIVE && w.kind === KIND.MANGO) {
      let best = null, bd = Infinity;
      for (let i = 0; i < EV.mangoes; i++) if (!w.taken[i]) { const m = this.mango(i), o = { x: m.x, z: m.z, kind: 'mango', color: info.color, ev: true }; out.push(o); const d = dist(m, p); if (d < bd) { bd = d; best = o; } }
      if (best) { best.gps = gps; best.main = true; }
    } else if (w.phase === PHASE.LIVE && this.target) out.push({ x: this.target.x, z: this.target.z, kind: 'car', color: info.color, ev: true, gps, y: 4.6, chase: true, main: true });
    return out;
  }
}
