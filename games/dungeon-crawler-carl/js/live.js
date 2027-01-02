// Connection to the live crawl. Solo play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, validState } from '../core/net.js';
import { wrap } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.co = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.ev = 0; this.sendT = 0; this.live = false;
    addEventListener('online', () => { if (this.co && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.co || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.co) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  attach(co) { this.leave(); this.co = co; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.co = null; this.joining = false;
  }
  drop(status) { if (this.co?.live) this.co.goLocal(); this.live = false; this.peers.clear(); this.set(status); }
  async join() {
    if (!this.co || this.room || this.joining || this.stopped) return;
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
        onEvent: (e, seat) => { if (current() && this.co?.live) this.co.event(seat, e.e, e.v); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const co = this.co; if (!co || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.peers.clear();
      co.goLive(this, me.seatId, v.shared);
    } else co.shared(v.shared);
    // counters may only grow within a seat
    if (me.state) for (const k of ['d', 'y', 'k']) co.mine[k] = Math.max(co.mine[k], me.state[k]);
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state || !validState(m.state)) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) this.peers.set(m.seatId, pr = { name: String(m.name).replace(/^Guest-/, 'Crawler ').slice(0, 16), buf: [], seq: -1 });
      if (m.seq !== pr.seq) { pr.seq = m.seq; pr.s = m.state; pr.buf.push({ t: v.serverMs, x: m.state.p[0] / 10, z: m.state.p[1] / 10, yaw: m.state.p[2] / 100 }); if (pr.buf.length > 8) pr.buf.shift(); }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); co.drop(id); }
  }
  flush() { if (this.room && this.live && this.co) this.room.send(this.co.sample()); }
  emit(e, v = 0) { if (this.live && this.room) this.room.emit({ n: ++this.ev, e, v: Math.max(0, Math.min(99, v | 0)) }); }
  update(dt) {
    if (!this.live || !this.co) return;
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / (this.peers.size ? T.sendHz : 2); this.flush(); }
    const at = this.client.now() - T.interpMs;
    for (const [id, pr] of this.peers) {
      const b = pr.buf; let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const u = B.t > A.t && Math.hypot(B.x - A.x, B.z - A.z) < 10 ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      this.co.peer(id, pr.name, pr.s, A.x + (B.x - A.x) * u, A.z + (B.z - A.z) * u, A.yaw + wrap(B.yaw - A.yaw) * u);
    }
  }
}
