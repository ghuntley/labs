// Connection to the regiment net. Play never waits for it.
import { T } from '../core/tuning.js';
import { MODE, N, blankState } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const PEER_COLORS = ['#5ad1ff', '#ff8ad8', '#c3a6ff', '#7dffd0', '#ffe066', '#ffa36b', '#a8c0ff', '#ffffff'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
export const pack = s => ({ z: ci(s.z, 0, N.opZone), p: s.p.map(v => ci(v, -20000, 20000)), f: ci(s.f, 0, 3), k: ci(s.k, 0, N.maxCount), r: ci(s.r, 0, N.maxCount), h: s.h.map(v => ci(v, 0, N.maxCount)) });

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = this.room = this.world = null; this.active = this.joining = this.stopped = false;
    this.epoch = this.failures = this.sendT = this.ev = this.count = 0; this.status = 'off'; this.peers = new Map(); this.state = blankState();
    addEventListener('online', () => { if (this.active && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => { if (!this.active || this.stopped) return; if (s === 'retrying' || s === 'offline') this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('off'); } });
    if (this.active) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  get live() { return this.status === 'live' && !!this.world; }
  now() { return this.client?.now?.() ?? Date.now(); }
  attach() { if (this.active) return; this.active = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; try { r?.leave(); } catch { /* already gone */ }
    this.active = this.joining = false; this.drop('off');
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
        onEvent: (e, seat) => { if (current()) { const p = this.peers.get(seat); if (p) this.on.event?.(p, e); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = Math.max(this.ev, Math.floor(Date.now() / 100) % 9e8); this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    if (me.state) this.state.k = Math.max(this.state.k, me.state.k);
    if (this.roomId !== v.roomId || this.seat !== me.seatId) { this.peers.clear(); this.surges = undefined; }
    this.roomId = v.roomId; this.seat = me.seatId;
    const first = !this.world; this.world = v.shared;
    if (this.surges !== undefined && v.shared.surges > this.surges) this.on.surge?.();
    this.surges = v.shared.surges;
    const seen = new Set(); let n = 0;
    for (const m of v.members) {
      if (!m.online) continue; n++;
      if (m === me || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Cmdr ').slice(0, 14), color: PEER_COLORS[m.seatId % 8] });
      p.s = m.state;
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.count = n; this.set('live');
    if (first) this.on.joined?.();
    this.on.world?.(v.shared, me.seatId);
  }
  flush() { if (this.room && this.world) this.room.send(pack(this.state)); }
  charge(n = 1) { if (this.live) { this.state.k += n; this.sendT = Math.min(this.sendT, 0.05); } }
  emit(e, t = { x: 0, y: 0, z: 0 }) { return this.room && this.live ? this.room.emit({ n: ++this.ev, e, t: [t.x, t.y, t.z].map(v => ci(v, -3000, 3000)) }) : false; }
  update(dt) { if (this.live && (this.sendT -= dt) <= 0) { this.sendT = 1 / T.sendHz; this.flush(); } }
  here() { const out = []; if (this.state.z) for (const p of this.peers.values()) if (p.s.z === this.state.z) out.push(p); return out; }
}
