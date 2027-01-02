// Link to other travellers. Solo play never waits on the network.
import { T } from '../core/tuning.js';
import { DRIFT, PAGE, NET, packPose, unpackPose, ci } from '../core/net.js';
import { wrap } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.scene = 0;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, l: 0 }; this.mode = DRIFT; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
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
  attach(game, mode = DRIFT) { if (this.want && mode !== this.mode) this.leave(); this.mode = mode; this.game = game; if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; } this.join(); this.sendT = 0; }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.want = false; this.joining = false; this.drop('off'); this.game = null;
  }
  drop(status) { const was = this.live; this.live = false; this.peers.clear(); this.world = null; if (was) this.on.drop?.(); this.set(status); }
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
      const h = await this.client.joinLive(this.mode, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) { const pr = this.peers.get(seat); if (pr) this.on.emote?.(e.k, pr); } },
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
    if (first) { this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.n = { d: me.state?.d || 0, l: me.state?.l || 0 }; this.world = v.shared; }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      const s = m.state, q = { ...unpackPose(s.p), at: this.mode === PAGE ? s.r : s.m, f: s.f || 0 };
      let pr = this.peers.get(m.seatId);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Traveller ').slice(0, 18), buf: [], seq: -1, speed: 0, wave: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.at !== pr.at) { pr.buf = []; Object.assign(pr, q); pr.speed = 0; this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift(); pr.f = q.f;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    if (this.mode === PAGE) { this.game?.adopt?.(b, this.seat, v.members.some(m => m !== me && m.online)); return; }
    if (first || !a) return;
    if (b.lights > a.lights && b.by !== this.seat) this.on.light?.(this.peers.get(b.by));
    if (b.windows > a.windows) this.on.window?.();
  }
  now() { return this.client ? this.client.now() : 0; }
  get here() { const g = this.game; if (!g) return []; const at = this.mode === PAGE ? g.round : g.idx; return [...this.peers.values()].filter(p => p.at === at); }
  deed(n = 1) { if (this.live) this.n.d = Math.min(NET.maxCount, this.n.d + n); }
  light() { if (!this.live) return false; this.n.l++; this.flush(); return true; }
  emote(k) { if (this.live && this.room && this.evT <= 0) { this.evT = 1.5; this.room.emit({ n: ++this.ev, k }); return true; } return false; }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g?.me) return;
    if (this.mode === PAGE) { if (!g.stale()) this.room.send(g.wire(true)); return; }
    this.room.send({ m: ci(g.idx, 0, NET.maxMoment), p: packPose(g.me.x, g.me.z, g.me.ry), f: (g.sight ? 1 : 0) | (g.line ? 2 : 0) | (g.locked ? 4 : 0), d: this.n.d, l: this.n.l });
  }
  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt;
    const g = this.game, key = this.mode === PAGE ? g.claim + ':' + g.holdI : '';
    if (this.sendT <= 0 || (key !== this.key && this.sendT < 0.05)) { this.key = key; this.sendT = 1 / (this.peers.size || this.mode === PAGE ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpDelayMs;
    for (const pr of this.peers.values()) {
      pr.wave -= dt;
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 30;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) pr.speed += (Math.min(12, Math.hypot(x - pr.x, z - pr.z) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.z = z; pr.ry = A.ry + wrap(B.ry - A.ry) * u;
    }
  }
}
