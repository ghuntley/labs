// Client side of a shared heist. Local play never waits on any of this.
import { T } from './tuning.js';
import { PH } from './sim.js';
import { MODE, OP, MAX_OPS, Mirror, packBody, qx } from './wire.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid'];

export class Link {
  constructor(hooks = {}) {
    this.hooks = hooks; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.names = new Map(); this.n = 0; this.evN = 0;
    this.resetSeat();
    if (typeof addEventListener === 'function') addEventListener('online', () => { if (this.game && !this.room) { this.fails = 0; this.join(); } });
  }
  resetSeat() { this.live = false; this.q = []; this.ack = 0; this.sent = 0; this.gen = -1; this.mirror = null; this.led = ''; this.pendingJoin = false; this.sendT = 0; this.count = 0; this.seat = 0; this.own = false; }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if ((s === 'retrying' || s === 'offline') && this.live) this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  unavailable() { this.noClient = true; if (this.game) this.set('offline'); }
  set(s) { if (s === this.status && this.shown === this.count) return; this.status = s; this.shown = this.count; this.hooks.status?.(s, this.count); }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* already gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.mirror && this.game) { this.game.useLocal(); this.mirror = null; this.hooks.shared?.(false); }
    this.resetSeat();
    this.set(status);
  }
  async join() {
    if (!this.game || this.room || this.joining || this.stopped) return;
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
        onEvent: (e, seat) => { if (cur() && this.mirror) { const m = this.mirror.crew.find(c => c.owner === seat); if (m) this.hooks.ping?.(m, e.k); } },
      });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  push(op) {
    if (this.q.length > 40 && (op[0] === OP.HIT || op[0] === OP.PERFECT)) return;
    this.q.push({ seq: ++this.n, op });
  }
  ping(k) { if (this.room && this.mirror) this.room.emit({ n: ++this.evN, k }); }

  sync(v) {
    const g = this.game, w = v.shared;
    if (!g || !w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId);
    if (!me) return;
    const acked = me.state?.n ?? 0;
    if (!this.live) {
      this.live = true;
      if (this.lastSeat !== v.roomId + me.seatId) { this.n = 0; this.evN = 0; }
      this.lastSeat = v.roomId + me.seatId; this.seat = me.seatId;
      this.n = Math.max(this.n, acked); this.sent = acked; this.q = []; this.gen = -1;
    }
    this.ack = acked; this.q = this.q.filter(o => o.seq > acked);
    for (const m of v.members) this.names.set(m.seatId, String(m.name).replace(/^Guest-/, '').slice(0, 4));
    this.count = v.members.filter(m => m.online).length;
    this.own = w.own === me.seatId;

    if (w.gen !== this.gen) {
      const had = !!this.mirror;
      // anything queued for an older generation is void
      this.q = this.q.filter(o => o.seq <= this.sent); this.reseq();
      if (had) { g.useLocal(); this.mirror = null; }
      this.led = '';
      if (w.on) {
        const slot = w.crew.find(c => c[0] === me.seatId)?.[1];
        if (slot === undefined) { this.gen = w.gen; this.pendingJoin = true; }
        else { this.gen = w.gen; this.enter(w, slot); }
      } else { this.gen = w.gen; this.pendingJoin = false; if (had) this.hooks.shared?.(false); }
    } else if (w.on && this.mirror) this.mirror.apply(w.s, this.mirror.slot);
    else if (w.on && this.pendingJoin) { const slot = w.crew.find(c => c[0] === me.seatId)?.[1]; if (slot !== undefined) this.enter(w, slot); }
    if (this.mirror) for (const m of this.mirror.crew) m.tag = m.owner ? this.names.get(m.owner) : '';
    this.set('live');
  }
  enter(w, slot) {
    this.pendingJoin = false;
    const M = this.mirror = new Mirror(op => this.push(op));
    M.apply(w.s, slot);
    const founder = this.own;
    this.game.useMirror(M, slot, founder);
    this.hooks.shared?.(true, founder);
  }
  flush() {
    const g = this.game;
    if (!this.room || !this.live || !g) return;
    if (!this.mirror && this.own && g.W.phase === PH.HEIST) {
      const led = g.world.ledger();
      const coarse = [led[0], led[1], led[4], ...led.slice(5), g.me.lvl, Math.floor(g.me.x / 10), Math.floor(led[2] / 5)].join();
      if (coarse !== this.led) { this.led = coarse; this.q = this.q.filter(o => o.seq <= this.sent || o.op[0] !== OP.LEDGER); this.reseq(); this.push([OP.LEDGER, ...led, g.me.lvl, qx(g.inLimbo ? g.fellX : g.hero.x)]); }
    }
    const h = g.hero, b = this.mirror?.body;
    const body = b && b.warp === g.warp ? b : { x: g.inLimbo ? g.me.x : h.x, y: g.inLimbo ? g.me.y : h.y, g: h.b.g, face: h.face, st: h.st, act: g.act, actN: g.actN, hp: Math.ceil(h.hp), maxHp: h.maxHp, warp: g.warp };
    const pkt = { g: Math.max(0, this.gen), r: [g.o.role || 0, g.o.totem || 0, g.o.contract || 0], p: packBody(body), n: Math.max(this.ack, Math.min(this.n, this.sent)), q: [] };
    // unacknowledged ops ride along until the hub confirms them; the wire allows 256 bytes
    let bytes = JSON.stringify(pkt).length + 4, n = pkt.n;
    for (const o of this.q) { const l = JSON.stringify(o.op).length + 1; if (pkt.q.length >= MAX_OPS || bytes + l > 250) break; pkt.q.push(o.op); n = o.seq; bytes += l; }
    pkt.n = n;
    if (this.room.send(pkt)) this.sent = Math.max(this.sent, n);
  }
  reseq() { let n = Math.max(this.sent, this.ack); for (const o of this.q) if (o.seq > this.sent) o.seq = ++n; this.n = Math.max(n, ...this.q.map(o => o.seq)); }
  update(dt) {
    if (!this.live || !this.game) return;
    // a lone founder past the point of no return frees the seat for others
    if (!this.mirror && !this.pendingJoin && this.game.W.phase !== PH.HEIST) { this.leave(); return; }
    this.sendT -= dt;
    if (this.sendT <= 0 || (this.q.length && this.q[this.q.length - 1].seq > this.sent && this.sendT < 0.06)) { this.sendT = 1 / T.sendHz; this.flush(); }
  }
}
