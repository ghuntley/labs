// The live link. Play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, N, SIGNALS, blankState } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const PEER_COLORS = ['#40e0ff', '#ff60c0', '#ffc040', '#60ff90', '#a080ff', '#ff8040', '#80a0ff', '#f0f0f0'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export function pack(s) {
  return { z: ci(s.z, 0, N.coopZone), p: s.p.map(v => ci(v, -100000, 100000)), f: ci(s.f, 0, 15), l: ci(s.l, 0, N.maxCount), r: ci(s.r, 0, N.maxCount), n: ci(s.n, -1, N.nodes - 1), w: ci(s.w, 0, 100000), k: ci(s.k, 0, 99) };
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
  drop(status) { const was = !!this.world; this.peers.clear(); this.world = null; this.count = 0; this.surges = undefined; this.set(status); if (was) this.on.lost?.(); }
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
        onEvent: (e, seat) => { if (current()) { const p = this.peers.get(seat); if (p && SIGNALS[e.e]) this.on.signal?.(p, SIGNALS[e.e]); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = Math.max(this.ev, Math.floor(Date.now() / 100) % 9e8); this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    if (me.state) this.state.l = Math.max(this.state.l, me.state.l);
    if (this.roomId !== v.roomId || this.seat !== me.seatId) { this.peers.clear(); this.surges = undefined; }
    this.roomId = v.roomId; this.seat = me.seatId; this.world = v.shared; this.serverMs = v.serverMs; this.gotAt = performance.now();
    if (this.surges !== undefined && v.shared.surges > this.surges) this.on.surge?.();
    this.surges = v.shared.surges;
    const seen = new Set(); let n = 0;
    for (const m of v.members) {
      if (!m.online) continue; n++;
      if (m === me || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Node ').slice(0, 14), color: PEER_COLORS[m.seatId % 8] });
      p.s = m.state;
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.count = n; this.set('live'); this.on.world?.(v.shared, me.seatId);
  }
  now() { try { const t = this.client?.now?.(); if (Number.isFinite(t) && Math.abs(t - this.serverMs) < 60000) return t; } catch { /* fall back */ } return (this.serverMs || 0) + performance.now() - (this.gotAt || 0); }
  flush() { if (this.room && this.world) this.room.send(pack(this.state)); }
  charge(n = 1) { this.state.l += n; this.sendT = Math.min(this.sendT, 0.05); }
  signal(i) { if (this.room && this.live) return this.room.emit({ n: ++this.ev, e: i }); return false; }
  update(dt) { if (!this.live) return; this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); } }
  here() { const out = []; for (const p of this.peers.values()) if (p.s.z === this.state.z && p.s.z) out.push(p); return out; }
}
