// Link to the shared expedition. Solo play never waits on the network.
import { T } from './tuning.js';
import { MODE, NET, encode, decode } from './net.js';
import { wrap } from './util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0, o: 0, n: 0 }; this.sendT = 0; this.world = null; this.live = false;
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
  get beat() { return this.game ? this.game.beat.i : -1; }
  attach(game) {
    if (game !== this.game) this.n.n = 0;
    this.game = game; for (const p of this.peers.values()) p.base = p.beat === this.beat ? p.m : 0;
    if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; }
    this.join(); this.sendT = 0; this.adopt();
  }
  // Join the survey round in progress.
  adopt() {
    const v = this.world?.survey;
    if (this.live && v && this.beat === NET.survey && !this.n.n && !v.until) this.n.n = v.n;
  }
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
      const h = await this.client.joinLive(MODE, { onView: v => { if (current()) this.sync(v); }, onClose: reason => retry(reason) });
      if (current()) { this.room = h; this.failures = 0; this.sync(h.view); this.flush(); }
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
      if (this.roomId !== v.roomId) this.n.n = 0;
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      const s = me.state; this.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0, o: 0, n: this.n.n };
      this.world = v.shared; this.adopt();
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const q = decode(m.state);
      // Work finished before we met is not handed over.
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Explorer ').slice(0, 16), buf: [], seq: -1, speed: 0, base: q.m, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.beat !== pr.beat) { pr.buf = []; Object.assign(pr, q); pr.base = 0; this.on.move?.(pr); }
        if ((q.m & pr.m) !== pr.m) pr.base = 0; // they started over
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.g = q.g; pr.a = q.a; pr.m = q.m;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    this.adopt();
    if (first || !a) return;
    if (b.flares > a.flares && b.flareBy !== this.seat) this.on.flare?.(this.peers.get(b.flareBy));
    if (b.charts > a.charts) this.on.chart?.();
    if (b.call.live && (!a.call.live || a.call.n !== b.call.n)) this.on.call?.(b.call);
    if (!b.call.live && b.call.n && (a.call.live || a.call.n !== b.call.n)) this.on.callEnd?.(b.call.held, b.call.by.includes(this.seat));
  }
  get here() { return [...this.peers.values()].filter(p => p.beat === this.beat); }
  deed(n = 1) { if (this.live) { this.n.d += n; this.sendT = 0; } }
  cleared() { if (this.live) { this.n.c++; this.flush(); } }
  flare() { if (!this.live) return false; this.n.k++; this.flush(); return true; }
  answer() { if (!this.live || !this.world?.call.live) return false; this.n.o = this.world.call.n; this.flush(); return true; }
  flush() { if (this.room && this.live && this.game) this.room.send(encode(this.game, this.n)); }

  // Take over work crewmates finished in this beat.
  share() {
    const g = this.game;
    if (!g.m.shareable || g.phase !== 'play') return;
    const take = (mask, who) => { for (let i = 0; i < g.tasks.length && i < 16; i++) if (mask & (1 << i) && !g.tasks[i].done) g.share(i, who); };
    if (this.beat === NET.survey) {
      const v = this.world.survey;
      if (v.n === this.n.n) take(v.mask, this.peers.get(v.by)?.name || 'A crewmate');
      return;
    }
    for (const p of this.peers.values()) if (p.beat === this.beat) take(p.m & ~p.base, p.name);
  }

  update(dt) {
    if (!this.live || !this.game) return;
    this.share();
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpDelayMs, far = this.game.mode === 'fly' ? 3000 : this.game.mode === 'walk' || this.game.mode === 'eva' ? 60 : 600;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) > far;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) pr.speed += (Math.min(far, Math.hypot(x - pr.x, y - pr.y, z - pr.z) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.y = y; pr.z = z; pr.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
    }
  }
}
