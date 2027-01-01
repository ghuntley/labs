// Live squad link. Play starts on a local copy of the arena and moves to the
// hub when it answers; if the hub goes away, play carries on locally.
import { T } from './tuning.js';
import * as W from './world.js';
import { LocalHost } from './game.js';
import { MODE, MAX_CMDS, encodeCmd, encodePose, decodePose, blankMirror, decodeWorld } from './wire.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class SquadHost {
  constructor({ seed, stage, quick }) {
    this.opts = { seed, stage, quick }; this.inner = new LocalHost({ seed, stage, squad: true, quick });
    this.bank = 0; this.events = []; this.paint = 0; this.game = null;
  }
  get w() { return this.inner.w; }
  get me() { return this.inner.me; }
  get now() { return this.inner.now; }
  get local() { return this.inner.local; }
  get score() { return Math.min(T.maxScore, this.bank + (this.w.players.get(this.me)?.score || 0)); }
  send(c) { return this.inner.send(c); }
  pose(p) { this.inner.pose(p); }
  down() { this.inner.down(); }
  step(dt) { this.inner.step(dt); }
  drain() { const e = this.events.length ? this.events.splice(0) : []; return e.concat(this.inner.drain()); }
  swap(next) {
    const before = this.w.stage;
    this.bank = this.score; this.inner = next;
    const g = this.game; if (!g) return;
    // Keep our rover where it is when the arena is the same one.
    const keep = next.w.stage === before ? { x: g.p.x, z: g.p.z, hp: Math.max(g.p.hp, 50) } : null;
    g.stageSeen = -1; g.syncStage();
    if (keep) { Object.assign(g.p, keep); g.drone.place(keep.x - 1, keep.z - 1); }
    g.p.iframes = 2; g.bolts = []; g.inFlight.clear();
    this.events.push({ type: 'swap', local: next.local, n: 0 });
  }
  goLocal() {
    if (this.inner.local) return;
    const { stage, wave, phase } = this.w;
    const h = new LocalHost({ ...this.opts, squad: true, seed: (this.opts.seed = (this.opts.seed * 31 + 7) >>> 0), stage });
    if (phase === W.PH.FIGHT && wave > 0) W.skipToWave(h.w, wave);
    if (phase === W.PH.CLEAR) W.skipToWave(h.w, wave + 1);
    h.seen = h.w.evn;
    this.swap(h);
  }
}

class NetHost {
  constructor(link, me) { this.link = link; this.me = me; this.local = false; this.w = blankMirror(); this.clock = 0; this.queue = []; this.ack = 0; this.sent = 0; this.seen = 0; this.evs = []; this.downs = 0; this.sendT = 0; this.p = null; }
  get now() { return this.clock; }
  send(c) {
    const e = encodeCmd(c); if (!e) return false;
    if (e[0] === W.OP.HIT || e[0] === W.OP.ZAP) {
      for (let i = this.queue.length - 1; i >= this.sent; i--) { const o = this.queue[i]; if (o[0] === e[0] && o[1] === e[1] && o[2] + e[2] <= 60) { o[2] += e[2]; return true; } }
      if (this.queue.length > 14) return false;
    } else if (this.queue.length > 30) return false;
    // important commands overtake queued chip damage
    if (e[0] === W.OP.FIRE || e[0] === W.OP.SURGE) { let i = this.sent; while (i < this.queue.length && this.queue[i][0] !== W.OP.HIT && this.queue[i][0] !== W.OP.ZAP) i++; this.queue.splice(i, 0, e); }
    else this.queue.push(e);
    return true;
  }
  pose(p) { this.p = p; const m = this.w.players.get(this.me); if (m) { m.x = p.x; m.z = p.z; } }
  down() { this.downs = Math.min(99999, this.downs + 1); }
  drain() { return this.evs.splice(0); }
  apply(s, ack, first) {
    decodeWorld(s, this.w);
    if (first) { this.clock = this.w.t; this.seen = s.e.length ? s.e[s.e.length - 1].n : 0; this.ack = ack; const m = this.w.players.get(this.me); this.downs = m ? m.up : 0; return; }
    const done = Math.max(0, ack - this.ack); this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = ack;
    if (Math.abs(this.w.t - this.clock) > 0.5) { this.clock = this.w.t; if (s.e.length && s.e[s.e.length - 1].n < this.seen) this.seen = 0; }
    for (const e of s.e) if (e.n > this.seen) { this.seen = e.n; if (e.type === 'revive' && e.id === this.me) this.revBy = e.by; else this.evs.push(e); }
  }
  step(dt) {
    const w = this.w;
    this.clock += dt; const err = w.t + 0.05 - this.clock; this.clock += err * Math.min(1, dt * 2);
    if (this.clock > w.t + 0.4) this.clock = w.t + 0.4;
    const k = 1 - Math.exp(-14 * dt);
    for (const f of w.foes) { f.x += (f.nx - f.x) * k; f.z += (f.nz - f.z) * k; if (f.st === W.ST.SPAWN) f.stT = Math.max(0, f.stT - dt); }
    for (const p of w.players.values()) if (p.id !== this.me) { const far = Math.hypot(p.nx - p.x, p.nz - p.z) > 10; p.x += (p.nx - p.x) * (far ? 1 : k); p.z += (p.nz - p.z) * (far ? 1 : k); }
    const m = w.players.get(this.me);
    if (m && this.p?.down && !m.down && m.up >= this.downs) { this.evs.push({ type: 'revive', id: this.me, by: this.revBy || 0 }); this.revBy = 0; }
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
  }
  flush() {
    const room = this.link.room, g = this.link.host?.game; if (!room || !this.p) return;
    let n = this.sent;
    const tgt = g?.zapTarget?.id || 0;
    const pose = encodePose(this.p, this.downs, tgt, this.link.host.paint, 0);
    if (!n) { // fill a batch without exceeding the 256-byte frame
      n = Math.min(MAX_CMDS, this.queue.length);
      while (n > 0 && JSON.stringify({ p: pose, n: this.ack + n, q: this.queue.slice(0, n) }).length > 250) n--;
    }
    if (room.send({ p: pose, n: this.ack + n, q: this.queue.slice(0, n) })) this.sent = n;
  }
}

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.host = null; this.net = null;
    this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false; this.status = 'off'; this.count = 0;
    addEventListener('online', () => { if (this.host && !this.room) this.join(); });
  }
  set(s) { this.status = s; this.onStatus(s, this.count); }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.host || this.stopped) return;
      if ((s === 'retrying' || s === 'offline') && this.room) this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.host) this.join();
  }
  unavailable() { this.dead = true; if (this.host) this.set('off'); }
  attach(host) { this.leave(); this.host = host; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; if (r) { this.net?.flush(); r.leave({ flush: true }); }
    this.net = null; this.pendingClaim = null; this.host?.goLocal(); this.host = null; this.joining = false; this.count = 0; this.set('off');
  }
  drop(s) { this.net = null; this.pendingClaim = null; this.count = 0; this.host?.goLocal(); this.set(s); }
  async join() {
    if (!this.host || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.dead ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer);
    const ep = this.epoch; let ended = false; this.joining = true;
    const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return;
      ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (cur()) this.sync(v); }, onClose: why => retry(why) });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.net?.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me || !v.shared || !this.host || !this.room) return;
    if (!v.shared.pl.some(p => p[0] === me.seatId)) return;
    const ack = me.state?.n ?? 0;
    if (!this.net || this.net.me !== me.seatId) {
      const lw = this.host.w, net = new NetHost(this, me.seatId);
      net.apply(v.shared, ack, true);
      const alone = v.members.filter(m => m.online).length === 1;
      if (v.shared.fr && alone) {
        const wave = lw.phase === W.PH.FIGHT ? lw.wave : lw.phase === W.PH.CLEAR ? lw.wave + 1 : 0;
        if (lw.stage !== v.shared.st || wave > 0) {
          net.send([W.OP.CLAIM, lw.stage, Math.min(3, wave)]);
          // hold the local arena until the hub has moved to our stage
          this.pendingClaim = lw.stage !== v.shared.st ? { net, stage: lw.stage, at: performance.now() } : null;
        }
      }
      this.net = net;
      if (!this.pendingClaim || this.pendingClaim.net !== net) { this.pendingClaim = null; this.names(v, net); this.host.swap(net); }
      else { net.p = this.host.game.p; }
    } else {
      this.net.apply(v.shared, ack, false);
      if (this.pendingClaim && (v.shared.st === this.pendingClaim.stage || !v.shared.fr || performance.now() - this.pendingClaim.at > 1500)) { this.pendingClaim = null; this.names(v, this.net); this.host.swap(this.net); }
    }
    this.names(v, this.net);
    if (this.pendingClaim) this.net.flush();
    const n = v.members.filter(m => m.online).length;
    if (n !== this.count || this.status !== 'live') { this.count = n; this.set('live'); }
  }
  names(v, net) {
    v.members.forEach(m => {
      const p = net.w.players.get(m.seatId); if (!p) return;
      p.name = String(m.name).replace(/^Guest-/, 'Cadet ').slice(0, 10); p.seat = m.seatId % 4;
      if (m.state && m.seatId !== net.me) { const q = decodePose(m.state.p); p.paint = q.paint; p.nx = q.x; p.nz = q.z; }
    });
  }
}
