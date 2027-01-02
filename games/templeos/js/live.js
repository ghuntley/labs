// Shared temple. Local play never waits on the network.
import { T } from '../core/tuning.js';
import { PROGRAMS } from '../core/catalog.js';
import { clamp, wrap } from '../core/util.js';

export const MODE = 'temple-v1', FIRE_GOAL = 60;
const FINAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const ROBES = ['#c04040', '#40a060', '#d0a030', '#9050c0', '#30a0b0', '#e07030', '#d060a0', '#8090e0'];
const q = (v, k) => clamp(Math.round((v || 0) * k), -100000, 100000);

export class Live {
  constructor(hooks = {}) {
    this.h = hooks; this.status = 'offline'; this.peers = new Map(); this.world = null; this.me = 0; this.wanted = false;
    this.st = { g: 0, p: [0, 0, 0, 0], f: 0, n: 0, pr: 0, o: 0, q: 0, w: [0, 0, 0], m: [0, 0, 0], j: 0 };
    this.ticket = 0; this.attempts = 0; this.acc = 0; this.last = '';
    addEventListener('online', () => this.join());
  }
  setClient(c) {
    this.client = c;
    c.onStatus(s => { if (s === 'offline' || s === 'retrying' || s === 'closed') { this.last = ''; this.clear(); this.set('offline'); } });
    this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.h.status?.(s); } }
  get on() { return this.wanted && !this.stopped && !document.hidden && !!this.client; }
  play() { this.wanted = true; this.join(); }
  pause() { this.wanted = false; this.leave(); }
  leave() { this.ticket++; clearTimeout(this.timer); const r = this.room; this.room = null; this.last = ''; r?.leave({ flush: true }); this.clear(); this.set('offline'); }
  clear() { if (this.peers.size || this.world) { this.peers.clear(); this.world = null; this.seen = null; this.h.change?.(); this.h.table?.(null); } }
  retry(d = 0) { clearTimeout(this.timer); if (this.on) this.timer = setTimeout(() => this.join(), Math.max(d, Math.min(T.maxRetryMs, T.retryMs * 2 ** this.attempts++))); }
  async join() {
    if (!this.on || this.joining || this.room) return;
    clearTimeout(this.timer); this.joining = true; const id = ++this.ticket; this.set('joining');
    const closed = (why, d) => { if (id !== this.ticket) return; this.room = null; this.last = ''; this.clear(); this.set('offline'); if (FINAL.includes(why)) this.stopped = true; if (why !== 'left') this.retry(d); };
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (id !== this.ticket || !this.on) return; const me = v.members.find(m => m.online && m.playerId === this.client.playerId); if (!me) return this.clear(); this.me = me.seatId; this.set('live'); this.view(v); },
        onClose: closed,
      });
      if (id !== this.ticket || !this.on) h.leave(); else { this.room = h; this.attempts = 0; this.last = ''; this.placed = false; }
    } catch (e) { closed(e?.code, e?.retryAfterMs); }
    finally { this.joining = false; if (id !== this.ticket) this.join(); }
  }
  view(v) {
    const now = performance.now(), here = new Set(); let changed = false;
    for (const m of v.members) {
      if (!m.online || m.seatId === this.me || !m.state) continue;
      here.add(m.seatId); let p = this.peers.get(m.seatId); const s = m.state, pose = { t: now, x: s.p[0] / 10, y: s.p[1] / 10, z: s.p[2] / 10, ry: s.p[3] / 100 };
      if (!p) { p = { id: m.seatId, name: String(m.name || 'Pilgrim'), color: ROBES[m.seatId % 8], buf: [], e: null, g: -1 }; this.peers.set(m.seatId, p); changed = true; }
      if (p.g !== s.g) { p.buf = []; p.e = null; changed = true; }
      if (p.n !== undefined && s.n > p.n) this.h.sealed?.(p, PROGRAMS[s.g - 1]);
      if (p.n !== s.n) changed = true;
      if ((s.f & 1) && !(p.f & 1)) this.h.waved?.(p);
      Object.assign(p, { g: s.g, f: s.f, n: s.n, pr: s.pr });
      const l = p.buf[p.buf.length - 1];
      if (!l || l.x !== pose.x || l.y !== pose.y || l.z !== pose.z || l.ry !== pose.ry) { if (l && now - l.t > 300) p.buf.push({ ...l, t: now - 100 }); p.buf.push(pose); if (p.buf.length > 12) p.buf.shift(); }
    }
    for (const id of this.peers.keys()) if (!here.has(id)) { this.peers.delete(id); changed = true; }
    const w = v.shared; if (!w) return; const old = this.world; this.world = w;
    if (old && this.seen !== null) {
      for (const [n, by, ...ws] of w.words) if (n > this.seen && by !== this.me) this.h.words?.(this.peers.get(by)?.name || 'A pilgrim', ws);
      if (w.blazes > old.blazes) this.h.blaze?.();
    }
    this.seen = w.wn;
    if (!old || old.fire !== w.fire || old.until !== w.until) { this.h.fire?.(w.fire / FIRE_GOAL, w.until > 0); changed = true; }
    const key = JSON.stringify(w.ttt); if (key !== this.tkey || !old) { this.tkey = key; this.h.table?.(this.table()); changed = true; }
    if (changed) this.h.change?.();
  }
  table() { const t = this.world?.ttt; if (!t) return null; const side = t.s.indexOf(this.me) + 1; return { b: t.b, side, full: !!(side && t.s[0] && t.s[1]), taken: !side && !!(t.s[0] && t.s[1]), r: t.r, rival: side ? this.peers.get(t.s[2 - side])?.name : '' }; }
  get seed() { return this.world && this.peers.size ? this.world.seed : null; }
  offer(n = 1) { this.st.o = Math.min(1e6, this.st.o + n); this.send(); }
  ask(ws) { this.st.q = Math.min(1e6, this.st.q + 1); this.st.w = [0, 1, 2].map(i => clamp((ws[i] ?? ws[0] ?? 0) | 0, 0, 65535)); this.send(); }
  sit(on) { this.st.j = on ? 1 : 0; this.send(); }
  move(i) { const t = this.world?.ttt; if (!t) return; this.st.m = [this.st.m[0] + 1, i, t.r]; this.send(); }
  send() { if (!this.room || !this.placed) return; const k = JSON.stringify(this.st); if (k !== this.last && this.room.send(JSON.parse(k))) this.last = k; }
  /** Called every frame with where this player is. */
  update(dt, g, pose, f, n, pr) {
    const s = this.st; s.g = g; s.p = [q(pose.x, 10), q(pose.y, 10), q(pose.z, 10), q(wrap(pose.ry || 0), 100)]; s.f = f; s.n = n; s.pr = clamp(Math.round(pr * 100) || 0, 0, 100);
    if ((this.acc += dt) >= 1 / T.sendHz || !this.placed) { this.acc = 0; this.placed = true; this.send(); }
  }
  /** Interpolated figures for peers in the same place. */
  figures(g, look, dt) {
    const out = []; if (!look) return out; const t = performance.now() - T.interpMs;
    for (const p of this.peers.values()) {
      if (p.g !== g || !p.buf.length) continue;
      const e = p.e ||= { ...look, tint: p.color, label: p.name, labelK: 'peer', x: p.buf[0].x, y: p.buf[0].y, z: p.buf[0].z, ry: 0, speed: 0 };
      let a = p.buf[0], b = a; for (const s of p.buf) { if (s.t <= t) a = b = s; else { b = s; break; } }
      const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1, far = Math.hypot(b.x - a.x, b.z - a.z) > 60, u = far ? 1 : k;
      const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
      if (dt > 0) e.speed += (Math.min(80, Math.hypot(x - e.x, z - e.z) / dt) - e.speed) * Math.min(1, dt * 10);
      e.x = x; e.z = z; e.y = a.y + (b.y - a.y) * u; e.ry = a.ry + wrap(b.ry - a.ry) * u;
      if (e.p) { e.over = p.f & 1 ? 'wave' : look.over; e.clip = p.f & 2 ? 'jump' : undefined; e.ct = p.f & 2 ? .35 : undefined; }
      out.push(e);
    }
    return out;
  }
}
