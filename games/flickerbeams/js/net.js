// Client side of a shared expedition. Local play never waits on any of this.
import { T } from './tuning.js';
import { decode } from './realm.js';
import { computeOpen, W, H, world } from './world.js';
import { MODE, OP, PST, MAX_OPS, MAX_HIT, packLedger, unpackLedger } from './wire.js';
import { clamp, wrap, damp, TAU } from './util.js';

const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
const ang = a => ((Math.round((a / TAU) * 256) % 256) + 256) % 256;
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid'];

// Stands in for a Realm while the hub is in charge.
export class Mirror {
  constructor(send) {
    this.send = send; this.t = 0; this.foes = []; this.atks = []; this.events = []; this.active = new Map();
    this.prog = { keys: 0, clr: 0, bosses: 0, sw: 0, pads: 0 }; this.chorus = 0;
    this.open = computeOpen(this.prog, this.active); this.byId = new Map(); this.pending = []; this.asked = new Map(); this.clock = 0; this.err = 0; this.first = true;
  }
  apply(s, acked) {
    const d = decode(s);
    if (this.first) { this.t = d.t; this.first = false; }
    else { this.err = d.t + 0.05 - this.t; if (Math.abs(this.err) > 1) { this.t = d.t; this.err = 0; } }
    this.prog = d.prog; this.chorus = d.chorus; this.active = d.active; this.atks = d.atks;
    computeOpen(this.prog, this.active, this.open);
    this.pending = this.pending.filter(h => h.seq > acked);
    const next = new Map();
    this.foes = d.foes.map(f => {
      const o = this.byId.get(f.id);
      const m = o || { ...f, ox: 0, oz: 0 };
      const px = m.x, pz = m.z, pa = m.a;
      Object.assign(m, f, { tx: f.x, tz: f.z, ta: f.a, shp: f.hp });
      if (o && Math.hypot(px - f.x, pz - f.z) < 8) {
        m.vx = (f.x - (o.lx ?? f.x)) / 0.1; m.vz = (f.z - (o.lz ?? f.z)) / 0.1;
        m.x = px; m.z = pz; m.a = pa;
      } else { m.vx = m.vz = 0; }
      m.lx = f.x; m.lz = f.z; m.age = 0; m.awake = f.st !== 'idle' || f.enc >= 0 || f.hp < f.max;
      next.set(f.id, m);
      return m;
    });
    this.byId = next;
    for (const h of this.pending) { const m = next.get(h.id); if (m) m.hp = Math.max(0.5, m.hp - h.amt); }
    const last = this.events.length ? this.events[this.events.length - 1].n : 0;
    for (const e of d.events) if (e.n > last) this.events.push(e);
    if (this.events.length > 64) this.events.splice(0, this.events.length - 64);
  }
  advance(dt) {
    const c = clamp(this.err, -0.5, 0.5) * Math.min(1, dt * 4);
    this.err -= c; this.t += dt + c; this.clock += dt;
    const k = damp(14, dt);
    for (const f of this.foes) {
      f.age += dt; f.stT += dt;
      const lead = Math.min(f.age, 0.12);
      f.x += (f.tx + f.vx * lead * 0.5 - f.x) * k; f.z += (f.tz + f.vz * lead * 0.5 - f.z) * k;
      f.a += wrap(f.ta - f.a) * k;
    }
  }
  foe(id) { return this.byId.get(id); }
  damage(pid, fid, amt, a = 0, knock = 0, flags = 0) {
    const f = this.byId.get(fid);
    if (!f || f.st === 'spawn' || f.st === 'under') return 0;
    const v = ci(amt * 10, 1, MAX_HIT);
    const seq = this.send([OP.HIT, fid, v, ang(a), ci(knock, 0, 40), flags & 7]);
    const blocked = f.guard && !(flags & 2) && !(flags & 4) && f.st !== 'recover' && f.st !== 'stun' && Math.abs(wrap(a + Math.PI - f.a)) < 1.25;
    if (blocked) return 0;
    this.pending.push({ seq, id: fid, amt: v / 10 });
    if (this.pending.length > 60) this.pending.shift();
    f.hp = Math.max(0.5, f.hp - v / 10);
    return v / 10;
  }
  once(key, op) { if ((this.asked.get(key) ?? -9) > this.clock - 1) return false; this.asked.set(key, this.clock); this.send(op); return true; }
  takeKey(pid, id) { return this.once('k' + id, [OP.KEY, id]); }
  flip(pid, id) { return this.once('s' + id, [OP.FLIP, id]); }
  touchPad(pid, id) { return this.once('p' + id, [OP.PAD, id]); }
  burst() { if (this.chorus < T.chorusMax) return false; this.chorus = 0; this.send([OP.BURST]); return true; }
  perfect() { this.send([OP.PERFECT]); }
  revived(pid, by) { this.send([OP.REVIVED, by]); }
}

export class Link {
  constructor(hooks = {}) {
    this.hooks = hooks; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.resetSeat();
    if (typeof addEventListener === 'function') {
      addEventListener('online', () => { if (this.game && !this.room) { this.fails = 0; this.join(); } });
    }
  }
  resetSeat() { this.live = false; this.q = []; this.n = 0; this.ack = 0; this.gen = -1; this.mirror = null; this.led = ''; this.evN = 0; this.evT = 0; this.sendT = 0; this.seat = 0; this.actN = 0; this.act = 0; this.count = 0; }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  unavailable() { this.noClient = true; if (this.game) this.set('offline'); }
  set(s) { this.status = s; this.hooks.status?.(s, this.count); }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; if (this.live) this.flush(); this.room = null; try { r.leave({ flush: true }); } catch {} }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    const g = this.game;
    if (g) { for (const id of this.peers.keys()) g.allies.delete(id); if (this.mirror) { g.useLocal(); this.hooks.shared?.(false); } }
    this.peers.clear();
    const { evN, n } = this;
    this.resetSeat(); this.evN = evN; this.n = n;
    this.set(status);
  }
  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.noClient ? 'offline' : 'connecting'); return; }
    clearTimeout(this.timer);
    this.joining = true;
    const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!cur()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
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
    // fold repeated hits on one target that have not gone out yet
    if (op[0] === OP.HIT) for (let i = this.q.length - 1; i >= 0; i--) {
      const o = this.q[i];
      if (o.seq > this.sent && o.op[0] === OP.HIT && o.op[1] === op[1] && o.op[5] === op[5] && o.op[2] + op[2] <= MAX_HIT) { o.op[2] += op[2]; o.op[4] = Math.max(o.op[4], op[4]); return o.seq; }
    }
    if (this.q.length > 40 && op[0] === OP.HIT) return this.n;
    this.q.push({ seq: ++this.n, op });
    return this.n;
  }

  sync(v) {
    const g = this.game, w = v.shared;
    if (!g || !w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId);
    if (!me) return;
    const acked = me.state?.n ?? 0;
    if (!this.live) {
      this.live = true; if (this.lastSeat !== me.seatId) { this.n = 0; this.evN = 0; } this.lastSeat = me.seatId; this.seat = me.seatId; this.n = Math.max(acked, this.n); this.ack = acked; this.sent = acked; this.q = []; this.gen = -1; this.led = '';
      this.look = w.crew.find(c => c[0] === me.seatId)?.[1] ?? 0;
      this.hooks.look?.(this.look);
    }
    this.ack = acked; this.q = this.q.filter(o => o.seq > acked);
    const others = v.members.filter(m => m !== me && m.online);
    this.count = others.length + 1;

    if (w.gen !== this.gen) {
      const wasShared = !!this.mirror;
      this.gen = w.gen;
      // ops from an older generation are void, but keep numbering intact
      this.q = this.q.filter(o => o.seq <= this.sent);
      if (w.on) {
        if (wasShared) g.useLocal();
        const led = unpackLedger(w.led);
        const founder = w.own === me.seatId;
        // Does this expedition belong in my own record?
        const mine = g.save, K = ['keys', 'clr', 'bosses'];
        const covers = K.every(k => (mine[k] & ~led[k]) === 0), level = mine.clr === led.clr && mine.bosses === led.bosses;
        g.own = covers && (g.ownRoom === v.roomId ? true : g.own && (founder || level));
        if (g.own) g.ownRoom = v.roomId;
        this.mirror = new Mirror(op => this.push(op));
        this.mirror.apply(w, acked);
        this.hooks.beforeShare?.();
        g.useMirror(this.mirror, me.seatId);
        this.needJoin = !founder;
        this.hooks.shared?.(true, !g.own);
      } else {
        if (wasShared) { g.useLocal(); this.mirror = null; this.hooks.shared?.(false); }
        this.led = '';
      }
    } else if (this.mirror && w.on) this.mirror.apply(w, acked);
    this.isOwner = w.own === me.seatId;

    // peers
    const seen = new Set();
    for (const m of others) {
      if (!m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const look = w.crew.find(c => c[0] === m.seatId)?.[1] ?? 1;
      if (!pr) {
        pr = { buf: [], seq: -1, body: { id: m.seatId, name: 'FB-' + String(m.name).replace(/^Guest-/, '').slice(0, 4), look: look === this.look ? (look + 1) % 5 : look, x: 0, z: 0, a: 0, st: 'move', act: 0, actN: 0, hp: 5, maxHp: 5, down: false, rev: 0 } };
        this.peers.set(m.seatId, pr);
        this.hooks.peer?.(pr.body, true);
      }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        const [x, z, a, st, hp, maxHp, act, actN, rev] = m.state.p;
        pr.buf.push({ t: performance.now(), x: x / 20, z: z / 20, a: (a / 256) * TAU, st: PST[st], hp, maxHp, act, actN, rev: rev / 100 });
        if (pr.buf.length > 10) pr.buf.shift();
        if (pr.buf.length === 1) Object.assign(pr.body, pr.buf[0]);
      }
      if (this.mirror) g.allies.set(m.seatId, pr.body);
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); g.allies.delete(id); this.hooks.peer?.(pr.body, false); }
    if (this.needJoin && this.mirror) {
      const host = this.peers.get(w.own) || [...this.peers.values()][0];
      if (host) { this.needJoin = false; this.regroup(host.body, true); }
    }
    this.set('live');
  }
  regroup(body, arriving = false) {
    const g = this.game;
    body ||= [...g.allies.values()].find(a => !a.bot && !a.down) || [...g.allies.values()].find(a => !a.bot);
    if (!body || g.p.st === 'down' || g.p.st === 'dead') return false;
    if (arriving && Math.hypot(body.x - g.p.x, body.z - g.p.z) < 12) { g.checkpoint = { x: g.p.x, z: g.p.z }; return true; }
    g.warp(body.x + 1.2, body.z + 0.8);
    // respawn at the nearest lit waylamp to the company
    let best = null, bd = 1e9;
    for (const p of world.pads) if (g.R.prog.pads & (1 << p.id)) { const d = Math.hypot(p.x - body.x, p.z - body.z); if (d < bd) { bd = d; best = p; } }
    g.checkpoint = best && bd < 80 ? { x: best.x, z: best.z + 1 } : { x: g.p.x, z: g.p.z };
    return true;
  }

  onEvent(e, seat) {
    const pr = this.peers.get(seat), g = this.game;
    if (!pr || !this.mirror) return;
    const [k, x, z, a, n] = e.e, o = { x: x / 20, z: z / 20, a: (a / 256) * TAU, look: pr.body.look };
    if (k === 0) g.ev('allySlash', { ...o, n: Math.min(4, n) });
    else if (k === 1) g.ev('allyShoot', { ...o, d: n === 1 ? 9 : 16 });
    else if (k === 2) g.ev('allyDash', o);
  }
  // forward my own flourishes
  observe(events) {
    if (!this.live) return;
    for (const e of events) {
      let k = -1, n = 0;
      if (e.type === 'slash') { k = 0; n = e.n; } else if (e.type === 'shoot') { k = 1; n = Math.max(0, T.guns.findIndex(q => q.id === e.gun)); } else if (e.type === 'dash') { k = 2; }
      if (k < 0) continue;
      this.act = k === 0 ? n : 0; this.actN = (this.actN + 1) & 255; this.actSt = ['slash', 'shoot', 'dash'][k]; this.actT = 0.15;
      if (this.mirror && this.room && this.evT <= 0) {
        this.evT = 0.16;
        this.room.emit({ n: ++this.evN, e: [k, ci(e.x * 20, 0, W * 20), ci(e.z * 20, 0, H * 20), ang(e.a), n] });
      }
    }
  }
  flush() {
    const g = this.game;
    if (!this.room || !this.live || !g) return;
    if (!this.mirror && this.isOwner) {
      const led = packLedger(g.R.prog), key = led.join();
      if (key !== this.led) { this.led = key; this.push([OP.LEDGER, ...led]); }
    }
    const p = g.p;
    let st = p.st; if (this.actT > 0 && (st === 'move')) st = this.actSt;
    const batch = [];
    let bytes = 0;
    for (const o of this.q) { const l = JSON.stringify(o.op).length + 1; if (batch.length >= MAX_OPS || bytes + l > 150) break; batch.push(o); bytes += l; }
    // sequence numbers in a batch must be contiguous and end at n
    const n = batch.length ? batch[batch.length - 1].seq : Math.max(this.ack, Math.min(this.n, this.sent));
    const pkt = { g: Math.max(0, this.gen), n, q: batch.map(o => o.op),
      p: [ci(p.x * 20, 0, W * 20), ci(p.z * 20, 0, H * 20), ang(p.a), Math.max(0, PST.indexOf(st)), ci(p.hp, 0, 20), ci(g.maxHp, 1, 20), ci(this.act, 0, 7), this.actN, p.st === 'down' ? ci((p.reviveT / T.reviveS) * 100, 0, 100) : 0] };
    if (this.room.send(pkt)) this.sent = Math.max(this.sent, n);
  }
  update(dt) {
    if (!this.live || !this.game) return;
    this.evT -= dt; this.actT = (this.actT || 0) - dt; this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
    const at = performance.now() - T.interpDelayMs;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], L = b[b.length - 1];
      const u = B.t > A.t ? clamp((at - A.t) / (B.t - A.t), 0, 1) : 1, far = Math.hypot(B.x - A.x, B.z - A.z) > 10;
      const o = pr.body;
      o.x = far ? B.x : A.x + (B.x - A.x) * u; o.z = far ? B.z : A.z + (B.z - A.z) * u; o.a = A.a + wrap(B.a - A.a) * u;
      o.st = L.st; o.hp = L.hp; o.maxHp = L.maxHp; o.act = L.act; o.actN = L.actN; o.rev = L.rev; o.down = L.st === 'down' || L.st === 'dead';
      o.dead = L.st === 'dead';
    }
  }
}
