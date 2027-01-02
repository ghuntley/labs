// The link to the live Societas. Solo play never waits for it.
import { MODE, R, WHERE } from '../core/net.js';
import { T } from '../core/tuning.js';
import { wrapAngle } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export class Link {
  constructor(on = {}) {
    Object.assign(this, { on, client: null, room: null, want: false, epoch: 0, fails: 0, joining: false, stopped: false, status: 'off', live: false, peers: new Map(), queue: [], ack: 0, sent: 0, ev: 0, t: 0, world: null });
    this.me = { w: WHERE.MENU, c: 0, s: 0, x: 0, z: 0, yaw: 0, f: 0 };
    addEventListener('online', () => { if (this.want && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => { if (!this.want || this.stopped) return; if ((s === 'retrying' || s === 'offline') && (this.room || this.live)) this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('off'); } });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  start() { if (this.want) return; this.want = true; this.stopped = false; this.fails = 0; this.join(); }
  stop() {
    this.want = false; this.epoch++; clearTimeout(this.timer); this.joining = false;
    if (this.room) { const r = this.room; this.flush(); this.room = null; try { r.leave({ flush: true }); } catch { /* already gone */ } }
    this.drop('off');
  }
  drop(s) { const was = this.live; this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.world = null; this.set(s); if (was) { this.on.peers?.(); this.on.lost?.(); } }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) return this.set(this.unavailable ? 'off' : 'connecting');
    clearTimeout(this.timer); this.joining = true; const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; return this.drop('off'); }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => cur() && this.sync(v), onClose: r => retry(r), onEvent: (e, seat) => { if (cur() && this.live) this.on.event?.(e, this.peers.get(seat), seat); } });
      if (cur()) { this.room = h; this.fails = 0; this.ev = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    const n = me.state?.n ?? 0; let fresh = false;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) { Object.assign(this, { queue: [], sent: 0, ack: n, seat: me.seatId, roomId: v.roomId, live: true, g: v.shared.g }); this.peers.clear(); this.lastKey = ''; fresh = true; }
    else { const d = Math.max(0, n - this.ack); this.queue.splice(0, d); this.sent = Math.max(0, this.sent - d); this.ack = n; }
    const old = this.world; this.world = v.shared;
    if (!fresh && old && v.shared.intel > old.intel && v.shared.by !== this.seat) this.on.intel?.(this.peers.get(v.shared.by));
    if (v.shared.g !== this.g) { this.queue = this.queue.filter((c, i) => i < this.sent || c[0] === 1); if (!this.sent) this.g = v.shared.g; }
    let changed = fresh; const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue; seen.add(m.seatId);
      let p = this.peers.get(m.seatId); const s = m.state;
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name || 'Guest').slice(0, 16), seq: -1, x: s.p[0] / 10, z: s.p[1] / 10, yaw: s.p[2] / 100 }); changed = true; }
      if (m.seq === p.seq) continue; p.seq = m.seq;
      if (p.w !== s.w || p.c !== s.c || p.s !== s.s) changed = true;
      if (p.c !== s.c || p.w !== s.w) { p.x = s.p[0] / 10; p.z = s.p[1] / 10; }
      Object.assign(p, { w: s.w, c: s.c, s: s.s, f: s.f, tx: s.p[0] / 10, tz: s.p[1] / 10, tyaw: s.p[2] / 100 });
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); changed = true; }
    this.set('live'); if (fresh) this.on.joined?.(); if (changed) this.on.peers?.();
  }
  send(cmds) { if (!this.live) return; for (const c of cmds) if (this.queue.length < 16) this.queue.push(c); if (!this.sent) { this.g = this.world.g; this.flush(); } }
  emit(k, a = 0, b = 0) { if (this.live && this.room) this.room.emit({ n: ++this.ev, k, a: ci(a, -R.coord, R.coord), b: ci(b, -R.coord, R.coord) }); }
  flush() {
    if (!this.room || !this.live) return; const n = this.sent || Math.min(R.maxCmds, this.queue.length), m = this.me;
    if (!this.sent && this.world) this.g = this.world.g;
    const st = { w: m.w, c: ci(m.c, 0, R.chapters - 1), s: ci(m.s, 0, R.steps - 1), p: [ci(m.x * 10, -R.coord, R.coord), ci(m.z * 10, -R.coord, R.coord), ci(wrapAngle(m.yaw) * 100, -315, 315)], f: m.f & 15, g: this.g, n: this.ack + n, q: this.queue.slice(0, n) };
    const key = JSON.stringify(st); if (key === this.lastKey && !n) return;
    if (this.room.send(st)) { this.sent = n; this.lastKey = key; }
  }
  update(dt) {
    if (!this.live) return;
    this.t -= dt; if (this.t <= 0) { this.t = 1 / T.sendHz; this.flush(); }
    const k = 1 - Math.exp(-dt / T.interpDelayS);
    for (const p of this.peers.values()) {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      if (d > 15) { p.x = p.tx; p.z = p.tz; } else { p.x += dx * k; p.z += dz * k; }
      p.speed = (p.speed || 0) + ((d > 15 ? 0 : Math.min(8, d / T.interpDelayS)) - (p.speed || 0)) * Math.min(1, dt * 8);
      p.yaw += wrapAngle(p.tyaw - p.yaw) * k;
    }
  }
  // the dig as seen through the link
  digSource() { const L = this; return { get w() { return L.world; }, get seat() { return L.seat; }, get now() { return L.client.now(); }, send: q => L.send(q), update() {} }; }
}
