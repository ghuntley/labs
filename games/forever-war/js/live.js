// Live Strike Force link. Solo play never waits on the network.
import { T } from './tuning.js';

export const MODE = 'force-v1', BOARD = 'campaign-v1', GOAL = 120;
export const FLAG = { FIRE: 1, MOVE: 2, DOWN: 4, BUSY: 8 };
export const DISPATCH = ['arrived in', 'secured', 'is pinned down in', 'rallied the line in', 'made the jump from', 'holds the line in', 'salutes from', 'earned a resupply for all forces in'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -20000, 20000);
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export const encode = (s, c, d) => ({ p: [ci(s.ch, 0, 31), ci(s.map, 0, 127), dm(s.x), dm(s.y), dm(s.z), ci(Math.atan2(Math.sin(s.yaw || 0), Math.cos(s.yaw || 0)) * 100, -700, 700), ci(s.f, 0, 15)], c: ci(c, 0, 1e9), d });
export const decode = s => ({ ch: s.p[0], map: s.p[1], x: s.p[2] / 10, y: s.p[3] / 10, z: s.p[4] / 10, yaw: s.p[5] / 100, f: s.p[6] });

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.src = null; this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.c = 0; this.d = [0, 0, 0]; this.ev = 0; this.sendT = 0; this.fireT = 0; this.meter = 0; this.live = false;
    globalThis.addEventListener?.('online', () => { if (this.src && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.src || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.src) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach(src) { this.leave(); this.src = src; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.src = null; this.joining = false; this.held = null;
  }
  drop(status) { for (const id of this.peers.keys()) this.on.gone?.(id); this.peers.clear(); this.live = false; this.set(status); }
  async join() {
    if (!this.src || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (current()) this.sync(v); }, onClose: r => retry(r), onEvent: (e, seat) => { if (current() && this.live) this.event(e, seat); } });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.src || !v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    const w = v.shared;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      // first view is a baseline: nothing old is replayed
      this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.c = Math.max(this.c, me.state?.c ?? 0);
      if ((me.state?.d[0] ?? 0) > this.d[0]) this.d = me.state.d.slice();
      this.n = w.n; this.seq = w.seq || 0;
    }
    this.set('live'); this.meter = w.m / GOAL;
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Trooper ').slice(0, 14), ...decode(m.state), seq: -1 }); this.on.joined?.(p); }
      if (m.seq !== p.seq) { p.seq = m.seq; p.to = decode(m.state); if (p.to.map !== p.map || Math.hypot(p.to.x - p.x, p.to.z - p.z) > 30) Object.assign(p, p.to); p.ch = p.to.ch; p.f = p.to.f; }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); this.on.gone?.(id); }
    for (const [seq, seat, kind, ch] of w.log) if (seq > this.seq) { this.seq = seq; this.on.dispatch?.({ seat, kind, ch, mine: seat === this.seat, name: seat === this.seat ? 'You' : this.peers.get(seat)?.name || 'A trooper' }); }
    if (w.n !== this.n) { this.n = w.n; this.on.supply?.(); }
  }
  event(e, seat) { const p = this.peers.get(seat); if (p) this.on.event?.(p, e.e, { map: e.a[0], x: e.a[1] / 10, y: e.a[2] / 10, z: e.a[3] / 10 }); }
  contribute(n = 1) { if (this.live) this.c += n; }
  dispatch(kind, ch) { if (this.live) { this.d = [this.d[0] + 1, kind, ci(ch, 0, 31)]; this.sendT = 0; } else if (this.src) this.held = [kind, ci(ch, 0, 31)]; }
  emit(kind, map, at) {
    if (!this.live || !this.room || !this.peers.size) return;
    if (kind === 0) { if (this.fireT > 0) return; this.fireT = 0.3; }
    this.room.emit({ n: ++this.ev, e: kind, a: [ci(map, 0, 127), dm(at.x), dm(at.y), dm(at.z)] });
  }
  flush() {
    if (!this.room || !this.live || !this.src) return;
    this.room.send(encode(this.src(), this.c, this.d));
    // the hub takes a seat's first state as its baseline, so news held back goes in the next
    if (this.held) { const [k, ch] = this.held; this.held = null; this.dispatch(k, ch); }
  }
  update(dt) {
    if (!this.live) return;
    this.fireT -= dt; this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size ? T.sendHz : 2); this.flush(); }
    const k = 1 - Math.exp(-10 * dt);
    for (const p of this.peers.values()) {
      if (!p.to) continue; const ox = p.x, oz = p.z;
      p.x += (p.to.x - p.x) * k; p.y += (p.to.y - p.y) * k; p.z += (p.to.z - p.z) * k;
      let da = (p.to.yaw - p.yaw) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; p.yaw += da * k;
      if (dt > 0) p.speed = (p.speed || 0) + (Math.hypot(p.x - ox, p.z - oz) / dt - (p.speed || 0)) * 0.2;
    }
  }
}
