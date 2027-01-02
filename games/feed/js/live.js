// Link to the other users on the feednet. Solo play never waits on the network.
import { T } from './tuning.js';
import { MODE, COUNTERS, encode, decode } from './net.js';
import { wrap } from './util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.scene = 0;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0, b: 0, n: 0, t: 0, o: 0 }; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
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
  attach(game, scene) { this.game = game; this.scene = scene; if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; } this.join(); this.sendT = 0; }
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
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) { const pr = this.peers.get(seat); if (pr) this.on.event?.(e.k, pr); } },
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
      const s = me.state; this.n = { o: 0, t: s?.t || 0 }; for (const k of COUNTERS) this.n[k] = s?.[k] || 0;
      this.world = v.shared;
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const q = decode(m.state);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'User ').slice(0, 18), buf: [], seq: -1, speed: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.scene !== pr.scene) { pr.buf = []; Object.assign(pr, q); this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.g = q.g; pr.a = q.a;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    if (first) { this.on.ready?.(); return; }
    if (!a) return;
    if (b.boosts > a.boosts && b.boostBy !== this.seat) this.on.share?.(this.peers.get(b.boostBy));
    if (b.viral > a.viral) this.on.viral?.();
    if (b.trend !== a.trend && b.trend >= 0) this.on.trend?.(b.trend);
    if (b.event.live && (!a.event.live || a.event.n !== b.event.n)) this.on.group?.(b.event);
    if (!b.event.live && b.event.n && (a.event.live || a.event.n !== b.event.n)) this.on.groupEnd?.(b.event.held, b.event.by.includes(this.seat), b.event);
  }
  get here() { return [...this.peers.values()].filter(p => p.scene === this.scene); }
  deed(n = 1) { if (this.live) this.n.d += n; }
  bump(k) { if (!this.live) return false; this.n[k]++; this.flush(); return true; }
  buy(cat) { if (!this.live || cat < 0) return false; this.n.t = cat; return this.bump('b'); }
  answer() { if (!this.live || !this.world?.event.live) return false; this.n.o = this.world.event.n; this.flush(); return true; }
  emit(k) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.5; this.room.emit({ n: ++this.ev, k }); } }
  flush() { if (this.room && this.live && this.game) this.room.send(encode(this.game, this.scene, this.n)); }

  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpS * 1000;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.hypot(B.x - A.x, B.z - A.z) > 60;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) pr.speed += (Math.min(25, Math.hypot(x - pr.x, z - pr.z) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.y = y; pr.z = z; pr.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
    }
  }
}
