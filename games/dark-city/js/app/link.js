// Connection to a live world. Play never waits for it.
import { F } from '../core/feel.js';
import { wrap } from '../core/util.js';
import { dec } from '../core/rules.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const NAMES = ['Ash', 'Wren', 'Vale', 'Marsh', 'Quill', 'Reed', 'Hale', 'Frost'];
export const strayName = (seat, name) => `${NAMES[(seat - 1) % 8]} ${String(name || '').replace(/^Guest-/, '').slice(0, 4)}`.trim();

export class Link {
  constructor(on = {}) {
    Object.assign(this, { on, client: null, room: null, src: null, mode: '', epoch: 0, fails: 0, joining: false, stopped: false, status: 'off', peers: new Map(), world: null, live: false, sendT: 0, ev: 0, evT: 0 });
    globalThis.addEventListener?.('online', () => { if (this.src && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => { if (!this.src || this.stopped) return; if (s === 'retrying' || s === 'offline') this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('off'); } });
    if (this.src) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  // src: { state(prev) -> wire state }
  attach(src, mode) { if (this.src && mode !== this.mode) this.leave(); this.src = src; this.mode = mode; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.src = null; this.joining = false; this.drop('off');
  }
  drop(s) { this.live = false; this.peers.clear(); this.world = null; this.set(s); }
  async join() {
    if (!this.src || this.room || this.joining || this.stopped) return;
    if (!this.client) return this.set(this.unavailable ? 'off' : 'connecting');
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; return this.drop('off'); }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(F.retryMaxMs, F.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.mode, { onView: v => cur() && this.sync(v), onClose: r => retry(r), onEvent: (e, seat) => { if (cur() && this.live) { const p = this.peers.get(seat); if (p) this.on.event?.(e.k, p, e.x / 10, e.z / 10); } } });
      if (cur()) { this.room = h; this.fails = 0; this.ev = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.src || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first) { this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.src.base?.(me.state); }
    const old = first ? null : this.world; this.world = v.shared;
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId); const q = dec(m.state);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: strayName(m.seatId, m.name), buf: [], seq: -1, speed: 0, s: m.state, ...q }); if (!first) this.on.join?.(p); }
      if (m.seq !== p.seq) {
        p.seq = m.seq;
        if (m.state.s !== p.s.s) { p.buf = []; Object.assign(p, q); p.s = m.state; this.on.move?.(p); }
        p.s = m.state; p.act = q.act; p.buf.push({ t: v.serverMs, ...q }); if (p.buf.length > 8) p.buf.shift();
      }
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(p); }
    this.on.world?.(v.shared, old);
  }
  now() { return this.client ? this.client.now() : Date.now(); }
  flush() { if (this.room && this.live && this.src) { const s = this.src.state(); if (s) this.room.send(s); } }
  emit(k, x = 0, z = 0) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.5; this.room.emit({ n: ++this.ev, k, x: Math.round(x * 10), z: Math.round(z * 10) }); } }
  update(dt) {
    if (!this.live || !this.src) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = this.peers.size || this.src.busy ? 1 / F.sendHz : 1; this.flush(); }
    const at = this.client.now() - F.interpSec * 1000;
    for (const p of this.peers.values()) {
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 25;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) p.speed += (Math.min(20, Math.hypot(x - p.x, z - p.z) / dt) - p.speed) * Math.min(1, dt * 8);
      p.x = x; p.y = A.y + (B.y - A.y) * u; p.z = z; p.ry = A.ry + wrap(B.ry - A.ry) * u;
    }
  }
}
