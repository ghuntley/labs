// Client side of a live battle. Local play never waits on any of this.
import { T } from '../core/tuning.js';
import { World } from '../core/world.js';
import { WEAPONS, FLEET, botName } from '../core/data.js';
import { ground } from '../core/map.js';
import { makeSoldier, mantletBox, OP, DEAD, ALIVE, DOWN, GK } from '../core/sim.js';
import { MODE, MAX_OPS, PF, encodeOp, encodePose, encodeShot, decodeMan, decodeDead, decodeBoard, unpackEvent, N_MEN } from '../core/wire.js';
import { clamp, wrap, damp, TAU } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid', 'not_found'];
const ang = (q, n = 256) => q / n * TAU;

// Stands in for a Sim while the hub is in charge.
export class Mirror {
  constructor(seat, send, seed = 0) {
    this.mirror = true; this.seat = seat; this.send = send; this.seed = seed;
    this.world = new World(); this.events = []; this.t = 0; this.round = 0; this.over = false; this.winner = -1; this.overT = 0;
    this.tickets = [T.tickets, T.tickets]; this.startTickets = T.tickets; this.alpha = 1;
    const per = Math.ceil(T.teamSize / T.squadSize);
    this.men = Array.from({ length: N_MEN }, (_, i) => { const team = i < T.teamSize ? 0 : 1; const s = makeSoldier(i, team, team * per + Math.floor((i % T.teamSize) / T.squadSize)); s.name = botName(i, seed % 31); s.buf = []; return s; });
    this.squads = Array.from({ length: per * 2 }, (_, q) => ({ i: q, team: q < per ? 0 : 1, goal: 2, order: 6, renown: 0, leader: -1, men: this.men.filter(s => s.squad === q) }));
    this.vehs = [0, 1].flatMap(team => FLEET.map((type, k) => ({ i: team * FLEET.length + k, type, team, x: 0, y: 0, z: 0, yaw: 0, tyaw: 0, pitch: 0, speed: 0, hp: 0, alive: false, driver: -1, respawnT: 0, actN: 0, act2N: 0, buf: [] })));
    this.points = [0, 1, 2, 3, 4].map(i => ({ i, owner: -1, cap: 0, n: [0, 0], fight: false }));
    this.gads = []; this.me = null; this.lastEv = -1; this.clock = 0; this.off = null; this.names = new Map(); this.tmp = {}; this.board = ''; this.deadStr = '';
    this.bySeat = new Map();
  }
  get ready() { return !!this.me; }

  apply(w, now) {
    if (!w || !w.on || !w.m) return;
    const fresh = w.r !== this.round;
    if (fresh) { this.round = w.r; for (const s of this.men) s.buf.length = 0; for (const v of this.vehs) v.buf.length = 0; }
    // map hub time onto the local clock
    const stamp = w.t, off = now - stamp;
    if (fresh || this.off === null || Math.abs(off - this.off) > 1) this.off = off; else this.off += (off - this.off) * (off < this.off ? 0.5 : 0.02);
    if (fresh || w.o || Math.abs(this.t - stamp) > 1) this.t = stamp;
    this.hubT = stamp;
    this.tickets[0] = w.k[0]; this.tickets[1] = w.k[1]; this.startTickets = w.k[2];
    const wasOver = this.over; this.over = !!w.o; this.winner = w.o ? w.o[0] : -1; this.overT = w.o ? w.o[1] : 0;
    w.c.forEach((c, i) => { const p = this.points[i]; p.owner = c[0]; p.cap = c[1] / 100; p.n[0] = c[2]; p.n[1] = c[3]; p.fight = c[2] > 0 && c[3] > 0; });
    if (w.d !== this.deadStr) { this.deadStr = w.d; if (decodeDead(w.d, this.world.dead)) this.world.version++; }

    const hum = new Map(); this.bySeat.clear();
    for (const h of w.h) { hum.set(h[1], h); this.bySeat.set(h[0], h[1]); }
    const o = this.tmp;
    for (let i = 0; i < N_MEN; i++) {
      const s = this.men[i]; decodeMan(w.m, i, o);
      const h = hum.get(i), y = h ? h[3] : ground(o.x, o.z);
      const snap = fresh || o.life !== s.life || s.st === DEAD || !s.buf.length || Math.hypot(o.x - s.x, o.z - s.z) > 15;
      const seat = h ? h[0] : 0;
      if (seat !== s.seat || (seat && s.name !== this.names.get(seat))) { s.seat = seat; s.name = seat ? (seat === this.seat ? 'You' : this.names.get(seat) || 'Ally') : botName(i, this.seed % 31); }
      const px = s.x, py = s.y, pz = s.z, pyaw = s.yaw;
      Object.assign(s, o); s.y = y; s.hx = o.x; s.hy = y; s.hz = o.z;
      if (h) {
        s.hp = h[2]; s.bleed = !!(h[4] & 1); s.revBy = h[4] & 2 ? 0 : -1;
        if (s.st === DOWN) s.downT = h[5] / 10; else s.respawnT = h[5] / 10;
        [, , , , , , s.score, s.k, s.d, s.a, s.rev, s.caps, s.best, s.killer] = h; s.pitch = h[14] / 100; s.exitN = h[15];
      }
      if (snap) { s.buf.length = 0; s.vx = s.vz = 0; }
      else { s.x = px; s.y = py; s.z = pz; s.yaw = pyaw; }
      push(s.buf, { t: stamp, x: o.x, y, z: o.z, yaw: o.yaw });
    }
    if (w.b !== this.board) { this.board = w.b; for (let i = 0; i < N_MEN; i++) if (!this.men[i].seat) decodeBoard(w.b, i, this.men[i]); }
    const mine = this.bySeat.get(this.seat); this.me = mine === undefined ? null : this.men[mine];

    for (let i = 0; i < w.v.length; i++) {
      const a = w.v[i], v = this.vehs[i];
      if (a.length === 1) { v.alive = false; v.hp = 0; v.driver = -1; v.respawnT = a[0]; v.buf.length = 0; continue; }
      const smp = { t: stamp, x: a[0], y: a[1], z: a[2], yaw: ang(a[3]), tyaw: ang(a[4]) };
      const own = this.me && a[6] === this.me.i && v.driver === a[6] && v.alive && !fresh;
      if (own) { v.hp = a[5]; continue; }
      const snap = !v.alive || !v.buf.length || fresh || (this.me && a[6] === this.me.i && v.driver !== a[6]);
      v.alive = true; v.hp = a[5]; v.driver = a[6]; v.speed = a[7]; v.actN = a[8] & 3; v.act2N = a[8] >> 2; v.pitch = a[9] / 100;
      if (snap) { v.buf.length = 0; Object.assign(v, { x: smp.x, y: smp.y, z: smp.z, yaw: smp.yaw, tyaw: smp.tyaw }); }
      push(v.buf, smp);
    }
    for (const s of this.men) if (s.veh >= 0 && s.buf.length <= 1) { const v = this.vehs[s.veh]; if (v) { s.x = v.x; s.y = v.y; s.z = v.z; } }
    this.gads = w.g.map(g => ({ id: g[0], k: g[1], x: g[2], y: g[3], z: g[4], yaw: ang(g[5], 64), team: g[6], t: g[7] }));
    this.world.extra = this.gads.filter(g => g.k === GK.supply).map(g => { const b = mantletBox(g); b.gad = g; return b; });
    for (const q of w.q) Object.assign(this.squads[q[0]], { goal: q[1], order: q[2], renown: q[3], leader: q[4] });

    // events: the first snapshot is only a baseline
    if (this.lastEv < 0) this.lastEv = w.n;
    else {
      let ended = false;
      for (const a of w.e) if (a[0] > this.lastEv) { this.lastEv = a[0]; const e = unpackEvent(a); if (e) { if (e.type === 'end') ended = true; if (e.type === 'round') this.sawRound = this.round; this.events.push(e); } }
      if (this.over && !wasOver && !ended) this.events.push({ type: 'end', w: this.winner, n: 0 });
      if (fresh && this.sawRound !== this.round) this.events.push({ type: 'round', r: this.round, n: 0 });
    }
    this.sawRound = this.round;
  }
  advance(dt) {
    this.clock += dt;
    if (!this.over) { this.t += dt; if (this.hubT !== undefined && Math.abs(this.t - this.hubT) < 1) this.t += (this.hubT - this.t) * damp(2, dt) * 0.5; }
    const at = this.clock - (this.off ?? 0) - T.interpDelayMs / 1000;
    for (const v of this.vehs) if (v.alive && v.buf.length) sample(v, at, dt, true);
    for (const s of this.men) {
      if (s.st === DEAD) { if (s.respawnT > 0) s.respawnT -= dt; continue; }
      if (s.st === DOWN) s.downT = Math.max(0, s.downT - dt);
      if (s === this.me) continue;
      if (s.veh >= 0) { const v = this.vehs[s.veh]; s.x = v.x; s.y = v.y; s.z = v.z; continue; }
      sample(s, at, dt, false);
    }
  }
  cmd(s, op, a, b, c, d, e) {
    if (!s || s !== this.me) return false;
    // optimistic touches so the controls answer at once
    if (op === OP.ORDER) { const q = this.squads[s.squad]; q.order = a; if (a < 5) q.goal = a; }
    if (op === OP.SPOT && this.men[a]) this.men[a].markT = 1;
    this.send(encodeOp(op, a, b, c, d, e));
    return true;
  }
}
function push(buf, smp) { const l = buf[buf.length - 1]; if (l && l.t >= smp.t) { buf[buf.length - 1] = smp; return; } buf.push(smp); if (buf.length > 8) buf.shift(); }
function sample(o, at, dt, veh) {
  const b = o.buf; if (!b.length) return;
  let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
  const B = b[i], A = b[Math.max(0, i - 1)], span = B.t - A.t;
  let u = span > 0 ? (at - A.t) / span : 1; u = clamp(u, 0, 1.6); // brief extrapolation over a late packet
  if (Math.hypot(B.x - A.x, B.z - A.z) > 12) u = 1;
  const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u, k = Math.min(1, u);
  if (dt > 0) { o.vx = (o.vx || 0) + ((x - o.x) / dt - (o.vx || 0)) * damp(10, dt); o.vz = (o.vz || 0) + ((z - o.z) / dt - (o.vz || 0)) * damp(10, dt); }
  o.x = x; o.z = z; o.y = veh || o.seat ? A.y + (B.y - A.y) * k : ground(x, z);
  o.yaw = A.yaw + wrap(B.yaw - A.yaw) * k;
  if (veh) o.tyaw = A.tyaw + wrap(B.tyaw - A.tyaw) * k;
}

export class Link {
  constructor(hooks = {}) {
    this.hooks = hooks; this.client = null; this.room = null; this.game = null; this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false;
    this.status = 'off'; this.count = 0; this.side = 0; this.reset();
    if (typeof addEventListener === 'function') addEventListener('online', () => { if (this.game && !this.room && !this.stopped) { this.fails = 0; this.join(); } });
  }
  reset() { this.live = false; this.q = []; this.ack = 0; this.sent = 0; this.mirror = null; this.sendT = 0; this.evT = 0; this.count = 0; this.n ||= 0; this.evN ||= 0; }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') { if (this.room) this.drop('retrying'); }
      if (s === 'closed') { this.stopped = true; this.drop('offline'); }
    });
    if (this.game) this.join();
  }
  unavailable() { this.noClient = true; if (this.game) this.set('offline'); }
  set(s) { this.status = s; this.hooks.status?.(s, this.count); }
  // side: 0 alongside other players, 1 against them, 2 Valemere, 3 Emberhold
  attach(game, side = 0) { this.leave(); this.game = game; this.side = side; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* already gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.mirror && this.game && this.game.world === this.mirror) this.game.useLocal();
    this.reset(); this.set(status);
  }
  async join() {
    if (!this.game || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.noClient ? 'offline' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!cur()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop(reason === 'replaced' ? 'replaced' : 'offline'); return; }
      this.drop('retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (cur() && this.room) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (cur() && this.live) this.onEvent(e, seat); },
      });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  push(op) {
    if (this.q.length > 48) { if (op[0] === OP.SMASH || op[0] === OP.HIT || op[0] === OP.VHIT) return; }
    // fold a burst on one target into a single blow
    if (op[0] === OP.HIT || op[0] === OP.VHIT) {
      const di = op[0] === OP.HIT ? 4 : 3;
      for (let i = this.q.length - 1; i >= 0; i--) {
        const o = this.q[i]; if (o.seq <= this.sent) break;
        if (o.op[0] === op[0] && o.op[1] === op[1] && o.op[2] === op[2] && (di === 3 || (o.op[3] === op[3] && o.op[5] === op[5]))) {
          const W = WEAPONS[op[di - 1]], cap = di === 4 ? W.dmg * (op[5] & 1 ? W.head : 1) * 1.25 : W.veh * 1.25;
          if (o.op[di] + op[di] <= Math.min(400, cap)) { o.op[di] += op[di]; return; }
        }
      }
    }
    this.q.push({ seq: ++this.n, op });
  }
  sync(v) {
    const g = this.game, w = v.shared; if (!g || !w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId); if (!me) return;
    const acked = me.state?.n ?? 0;
    if (!this.live) {
      this.live = true;
      const key = v.roomId + ':' + me.seatId;
      if (key !== this.seatKey) { this.n = acked; this.evN = 0; this.seatKey = key; }
      this.n = Math.max(this.n, acked); this.sent = this.n; this.q = []; this.seat = me.seatId;
    }
    this.ack = acked; this.q = this.q.filter(o => o.seq > acked);
    const online = v.members.filter(m => m.online);
    const changed = online.length !== this.count; this.count = online.length;
    if (!w.on) { if (this.mirror) { g.useLocal(); this.mirror = null; } this.set(w.full ? 'full' : 'connecting'); return; }
    if (!this.mirror) { this.mirror = new Mirror(me.seatId, op => this.push(op), v.seed >>> 0); this.mirror.pendingJoin = true; this.mirror.key = this.seatKey; }
    const M = this.mirror;
    const before = new Set(M.names.keys());
    M.names = new Map(online.map(m => [m.seatId, String(m.name)]));
    if (M.round && w.r !== M.round) this.q = this.q.filter(o => o.seq <= this.sent);
    M.apply(w, M.clock);
    // hide soldiers of players who dropped
    for (const [seat, i] of M.bySeat) if (!M.names.has(seat) && seat !== me.seatId) M.men[i].st = DEAD;
    if (M.pendingJoin && M.ready) { M.pendingJoin = false; g.useMirror(M); this.hooks.joined?.(M); }
    else if (!M.pendingJoin) {
      for (const [seat, name] of M.names) if (!before.has(seat) && seat !== me.seatId) this.hooks.peer?.(name, true, seat);
      for (const seat of before) if (!M.names.has(seat)) this.hooks.peer?.(this.lastNames?.get(seat) || 'A player', false, seat);
    }
    this.lastNames = M.names;
    if (changed || this.status !== 'live') this.set('live');
  }
  onEvent(e, seat) {
    const M = this.mirror; if (!M || M.pendingJoin || !e?.e) return;
    const i = M.bySeat.get(seat); if (i === undefined) return;
    const [w, x, y, z, vx, vy, vz] = e.e;
    M.events.push({ type: 'shot', by: i, w, x: x / 10, y: y / 10, z: z / 10, vx: vx / 10, vy: vy / 10, vz: vz / 10, peer: true });
  }
  observe(events) {
    if (!this.live || !this.room || !this.mirror || this.count < 2) return;
    for (const e of events) if (e.type === 'launch' && this.evT <= 0) {
      this.evT = WEAPONS[e.p.w].auto ? 0.3 : 0.12;
      this.room.emit({ n: ++this.evN, e: encodeShot(e.p) });
    }
  }
  flush() {
    if (!this.room || !this.live || !this.game) return;
    const M = this.mirror, g = this.game, p = g.p;
    const batch = []; let bytes = 0;
    for (const o of this.q) { const l = JSON.stringify(o.op).length + 1; if (batch.length >= MAX_OPS || bytes + l > 150) break; batch.push(o); bytes += l; }
    const n = batch.length ? batch[batch.length - 1].seq : this.n;
    const me = M?.me; let pose;
    const inSync = me && g.world === M && p.src === M && p.life === me.life && p.idx === me.i;
    if (inSync) {
      const drv = p.veh >= 0, v = p.v;
      pose = encodePose({ life: me.life, x: p.x, y: p.y, z: p.z, yaw: drv ? v.yaw : p.yaw, pitch: drv ? v.pitch : p.pitch, tyaw: drv ? v.tyaw : p.yaw, speed: drv ? v.speed : 0,
        flags: (p.guard ? PF.guard : 0) | (p.crouch ? PF.crouch : 0) | (p.sprinting ? PF.sprint : 0) | (p.slot ? PF.alt : 0) | (drv ? PF.veh : 0), act: p.act, actN: p.actN, side: this.side });
    } else pose = encodePose({ life: me ? (me.life + 32) & 63 : 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, flags: 0, act: 0, actN: 0, side: this.side });
    if (this.room.send({ r: M ? M.round : 0, p: pose, n, q: batch.map(o => o.op) })) this.sent = Math.max(this.sent, n);
  }
  update(dt) {
    if (!this.live) return;
    this.evT -= dt; this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
  }
}
