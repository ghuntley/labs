// Link to a live world. Play never waits on the network.
import { T } from './core/tuning.js';
import { wrap } from './core/world.js';
import { MODE, RUN, encode, encodeRun, decode, event, fishName } from './net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.mode = MODE;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0, o: 0, l: 0, u: 0, v: 0 }; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
    addEventListener('online', () => { if (this.want && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.want || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  // game: { pose() -> {scene, step, mask, round, b, act} }
  attach(game, mode = MODE) {
    if (this.want && mode !== this.mode) this.leave();
    this.game = game; this.mode = mode;
    if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; }
    this.join(); this.sendT = 0;
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.want = false; this.joining = false; this.drop('off'); this.game = null;
  }
  drop(status) { this.live = false; this.peers.clear(); this.world = null; this.set(status); }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.mode, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) { const pr = this.peers.get(seat); if (pr) this.on.event?.(e.k, pr, e.x / 10, e.z / 10); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    if (!this.want || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first) {
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      const s = me.state; this.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0, o: 0, l: s?.l || 0, u: 0, v: 0 };
      this.world = v.shared;
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const q = decode(m.state);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: fishName(m.seatId, m.name), buf: [], seq: -1, speed: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.scene !== pr.scene) { pr.buf = []; Object.assign(pr, q); this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.act = q.act; pr.step = q.step; pr.mask = q.mask; pr.round = q.round;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    if (this.mode === RUN) { this.on.world?.(b, first ? null : a); return; }
    if (first || !a) return;
    if (b.aids > a.aids && b.aidBy !== this.seat) this.on.aid?.(this.peers.get(b.aidBy));
    if (b.graces > a.graces) this.on.grace?.();
    if (b.sweep.live && (!a.sweep.live || a.sweep.n !== b.sweep.n)) this.on.sweep?.(b.sweep);
    if (!b.sweep.live && b.sweep.n && (a.sweep.live || a.sweep.n !== b.sweep.n)) this.on.sweepEnd?.(b.sweep.held, b.sweep.by.includes(this.seat));
  }
  here(scene) { return [...this.peers.values()].filter(p => p.scene === scene); }
  now() { return this.client ? this.client.now() : Date.now(); }
  deed(n = 1) { if (this.live) this.n.d += n; }
  cleared() { if (this.live) { this.n.c++; this.flush(); } }
  aid() { if (!this.live) return false; this.n.k++; this.flush(); return true; }
  answer() { if (!this.live || !this.world?.sweep?.live) return false; this.n.o = this.world.sweep.n; this.flush(); return true; }
  caught() { if (this.live) { this.n.k++; this.flush(); } }
  lure(x, z) { if (this.live) { this.n.l++; this.n.u = x; this.n.v = z; this.flush(); } }
  emit(k, x, z) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.5; this.room.emit(event(++this.ev, k, x, z)); } }
  flush() { if (this.room && this.live && this.game) { const g = this.game.pose(); if (g) this.room.send(this.mode === RUN ? encodeRun(g, this.n) : encode(g, this.n)); } }

  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size || this.mode === RUN ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpSec * 1000;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.hypot(B.x - A.x, B.z - A.z) > 30;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) pr.speed += (Math.min(30, Math.hypot(x - pr.x, z - pr.z) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.y = y; pr.z = z; pr.ry = A.ry + wrap(B.ry - A.ry) * u;
    }
  }
}
