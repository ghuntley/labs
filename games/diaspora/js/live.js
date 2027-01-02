// Link to the shared trail. Solo play never waits on the network.
import { T } from './tuning.js';
import { MODE, N, ACT } from './net.js';
import { wrap } from './util.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const actOf = g => (g.talk ? ACT.talk : g.game ? ACT.play : g.p.speed > 0.5 ? ACT.move : ACT.idle);
export function encode(g, scene, n) {
  const p = g.p, L = N.lim, yaw = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), c = v => ci(v, 0, N.maxCount);
  return { s: ci(scene, 0, N.maxScene), x: ci(p.x * 10, -L, L), y: ci(p.y * 10, -L, L), z: ci(p.z * 10, -L, L), r: ci(yaw * 100, 0, 628), a: actOf(g), g: ci(g.progress * 100, 0, 100),
    d: c(n.d), c: c(n.c), k: c(n.k), l: c(n.l), m: c(n.m), o: c(n.o) };
}
export const decode = s => ({ scene: s.s, x: s.x / 10, y: s.y / 10, z: s.z / 10, yaw: s.r / 100, a: s.a, g: s.g / 100, l: s.l });

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.scene = 0;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0, l: 0, m: 0, o: 0 }; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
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
      const s = me.state; this.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0, l: 0, m: 0, o: 0 };
      this.world = v.shared;
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const q = decode(m.state);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Traveller ').slice(0, 16), buf: [], seq: -1, speed: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.scene !== pr.scene) { pr.buf = []; Object.assign(pr, q); this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.g = q.g; pr.a = q.a; pr.l = q.l;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    if (first || !a) return;
    if (b.gifts > a.gifts && b.giftBy !== this.seat) this.on.gift?.(this.peers.get(b.giftBy));
    if (b.glows > a.glows) this.on.glow?.();
  }
  get here() { return [...this.peers.values()].filter(p => p.scene === this.scene); }
  deed(n = 1) { if (this.live) this.n.d += n; }
  cleared() { if (this.live) { this.n.c++; this.flush(); } }
  give() { if (!this.live) return false; this.n.k++; this.flush(); return true; }
  // The hub's copy of the Long Pursuit, for the pursuit engine to follow.
  remote() {
    const link = this;
    return { get world() { return link.live ? link.world : null; }, get seat() { return link.seat; }, now: () => link.client.now(),
      send: o => { if (!link.live) return; if (o.l !== link.n.l) { link.n.m = 0; link.n.o = 0; } Object.assign(link.n, o); link.flush(); } };
  }
  emit(k) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.8; this.room.emit({ n: ++this.ev, k }); } }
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
      if (dt > 0) pr.speed += (Math.min(12, Math.hypot(x - pr.x, z - pr.z) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.y = y; pr.z = z; pr.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
    }
  }
}
