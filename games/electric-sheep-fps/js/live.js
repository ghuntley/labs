// The live link. Play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, N, SIGNALS, EV_FOES } from '../core/net.js';
import { blankState } from '../core/sweep.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const PEER_COLORS = ['#ffc870', '#80c8ff', '#90e0a0', '#ff9080', '#c8a8ff', '#f0e8d8', '#80e0d8', '#ffb0d0'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function pack(s) {
  return { z: ci(s.z, 0, N.sweepZone), p: s.p.map(v => ci(v, -100000, 100000)), f: ci(s.f, 0, 63), l: ci(s.l, 0, N.maxCount), r: ci(s.r, 0, N.maxCount), s: ci(s.s, 0, N.maxCount), h: s.h.slice(0, 6).map(v => ci(v, 0, 100000)) };
}

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.active = false; this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false;
    this.status = 'off'; this.peers = new Map(); this.state = blankState(); this.world = null; this.sendT = 0; this.ev = 0; this.count = 0;
    addEventListener('online', () => { if (this.active && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => { if (!this.active || this.stopped) return; if (s === 'retrying' || s === 'offline') this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('off'); } });
    if (this.active) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  get live() { return this.status === 'live' && !!this.world; }
  attach() { if (this.active) return; this.active = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* gone */ } }
    this.active = false; this.joining = false; this.drop('off');
  }
  drop(status) { const was = !!this.world; this.peers.clear(); this.world = null; this.count = 0; this.fusions = undefined; this.set(status); if (was) this.on.lost?.(); }
  async join() {
    if (!this.active || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return; ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (!current()) return; if (e.e === EV_FOES) { this.on.foes?.(e.d, seat); return; } const p = this.peers.get(seat); if (p && SIGNALS[e.e]) this.on.signal?.(p, SIGNALS[e.e]); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = Math.max(this.ev, Math.floor(Date.now() / 100) % 9e8); this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    if (me.state) { this.state.l = Math.max(this.state.l, me.state.l); this.state.s = Math.max(this.state.s, me.state.s); }
    if (this.roomId !== v.roomId || this.seat !== me.seatId) { this.peers.clear(); this.fusions = undefined; }
    this.roomId = v.roomId; this.seat = me.seatId; this.world = v.shared; this.skew = v.serverMs ? v.serverMs - Date.now() : 0;
    if (this.fusions !== undefined && v.shared.fusions > this.fusions) this.on.fuse?.();
    this.fusions = v.shared.fusions;
    const seen = new Set(); let n = 0;
    for (const m of v.members) {
      if (!m.online) continue; n++;
      if (m === me || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Hunter ').slice(0, 14), color: PEER_COLORS[m.seatId % 8] });
      p.s = m.state;
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.count = n; this.set('live');
  }
  now() { return Date.now() + (this.skew || 0); }
  flush() { if (this.room && this.world) this.room.send(pack(this.state)); }
  charge(n = 1) { this.state.l += n; this.sendT = Math.min(this.sendT, 0.05); }
  signal(i) { if (this.room && this.live) return this.room.emit({ n: ++this.ev, e: i }); return false; }
  foes(d) { if (this.room && this.live) return this.room.emit({ n: ++this.ev, e: EV_FOES, d }); return false; }
  update(dt) { if (!this.live) return; this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); } }
  here() { const out = []; for (const p of this.peers.values()) if (p.s.z === this.state.z && p.s.z) out.push(p); return out; }
}
