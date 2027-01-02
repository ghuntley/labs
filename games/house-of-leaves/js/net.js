// Client side of a live expedition. Solo play never waits on any of this.
import { T } from './tuning.js';
import { MODE, LIM, OP, EV, STATES } from '../core/net.js';
import { CAST } from './cast.js';
import { wrap, lerp } from './util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const WHO = Object.keys(CAST);
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const dm = v => ci(v * 10, -LIM.coord, LIM.coord);

export function packPose(p) {
  return [dm(p.x), dm(p.z), ci(wrap(p.yaw) * 100, -700, 700), Math.max(0, STATES.indexOf(p.st)), ci(p.act, 0, 9), ci(p.hp / p.maxHp * 100, 0, 100), Math.max(0, WHO.indexOf(p.who)), ci(p.speed * 10, 0, 300)];
}

export class Link {
  constructor(hooks = {}) {
    this.hooks = hooks; this.client = null; this.room = null; this.on = false; this.sim = null;
    this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.roster = new Map(); this.reset();
    if (typeof addEventListener === 'function') addEventListener('online', () => { if (this.on && !this.room) { this.fails = 0; this.join(); } });
    this.api = {
      obj: id => this.push([OP.OBJ, ci(id, 0, LIM.obj)]),
      step: i => { this.push([OP.STEP, ci(i, 0, LIM.step)]); this.push([OP.FEED, 4]); },
      hit: (id, d) => { const last = this.q.find((c, i) => i >= this.inflight && c[0] === OP.HIT && c[1] === id); const v = ci(d, 1, LIM.dmg); if (last && last[2] + v <= LIM.dmg) last[2] += v; else if (this.q.length < 30) this.push([OP.HIT, ci(id, 0, LIM.foe), v]); },
      revive: seat => this.push([OP.REVIVE, seat]),
      ev: (k, x, z) => this.event(k, x, z),
    };
  }
  reset() { this.live = false; this.q = []; this.ack = 0; this.inflight = 0; this.sendT = 0; this.roster.clear(); this.world = null; this.gen = null; this.rev = null; this.seat = 0; }
  setClient(c) {
    this.client = c; this.noClient = false;
    c.onStatus(s => { if (!this.on || this.stopped) return; if ((s === 'retrying' || s === 'offline') && this.live) this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('offline'); } });
    if (this.on) this.join();
  }
  unavailable() { this.noClient = true; if (this.on) this.set('offline'); }
  set(s) { if (s !== this.status) { this.status = s; this.hooks.status?.(s); } }
  get count() { return this.live ? this.roster.size + 1 : 0; }
  attach() { this.leave(); this.on = true; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.on = false; this.drop('off'); this.joining = false;
  }
  drop(status) { this.reset(); if (this.sim) { this.sim.net = null; this.sim.peers.clear(); } this.set(status); }
  // Bind the scene now being played.
  bind(sim) {
    if (this.sim) { this.flush(); this.sim.net = null; }
    this.sim = sim; this.q = this.q.slice(0, this.inflight); this.qScene = sim?.scene.id; this.stale = this.inflight;
    if (sim && this.live) { sim.net = this.api; this.sendT = 0; }
  }
  async join() {
    if (!this.on || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.noClient ? 'offline' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('offline'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (cur() && this.room) this.sync(v); }, onClose: retry, onEvent: (e, seat) => { if (cur()) this.onEvent(e, seat); } });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  push(c) { if (this.live && this.q.length < 60) this.q.push(c); }
  feed(n) { this.push([OP.FEED, ci(n, 1, 10)]); }
  event(k, x, z) { if (this.live && this.room && this.sim && this.roster.size) { try { this.room.emit({ n: ++this.evN, k, s: this.sim.scene.id, x: dm(x), z: dm(z) }); } catch { /* dropped */ } } }
  ping() { if (this.sim) this.event(EV.PING, this.sim.p.x, this.sim.p.z); }

  onEvent(e, seat) {
    const g = this.sim, r = this.roster.get(seat); if (!g || !r) return;
    const x = e.x / 10, z = e.z / 10;
    if (e.k === EV.PING) this.hooks.ping?.(r);
    if (e.s !== g.scene.id) return;
    if (e.k === EV.FLARE) g.addFlare(x, z, r.x ?? x, r.z ?? z, true);
    if (e.k === EV.CALL) { g.revealT = T.revealSec; for (const o of g.objs) if (o.hidden) o.seen = g.t + T.revealSec; for (const f of g.foes) if (f.D.veiled && Math.hypot(f.x - x, f.z - z) < T.callRadiusM) { f.seen = true; f.exposed = 5; } }
    if (e.k === EV.FLASH) for (const f of g.foes) if (!f.dead && Math.hypot(f.x - x, f.z - z) < 7) g.expose(f, 1);
    g.emit('peerfx', { k: e.k, x, z });
  }

  sync(v) {
    const w = v.shared; if (!w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId); if (!me) return;
    const acked = me.state?.n ?? 0;
    if (!this.live || this.key !== v.roomId + ':' + me.seatId) {
      if (this.key !== v.roomId + ':' + me.seatId) this.evN = 0;
      this.key = v.roomId + ':' + me.seatId; this.live = true; this.seat = me.seatId; this.q = []; this.inflight = 0; this.stale = 0; this.ack = acked; this.gen = w.g; this.rev = null;
      if (this.sim) this.sim.net = this.api;
    } else { const n = Math.max(0, acked - this.ack); this.q.splice(0, n); this.inflight = Math.max(0, this.inflight - n); this.stale = Math.max(0, (this.stale || 0) - n); this.ack = acked; }
    this.world = w; this.set('live');
    const now = performance.now(), seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let r = this.roster.get(m.seatId);
      if (!r) { this.roster.set(m.seatId, r = { seat: m.seatId, name: String(m.name).replace(/^Guest-/, 'Reader ').slice(0, 14), buf: [], seq: -1 }); this.hooks.joined?.(r); }
      const s = m.state;
      if (r.scene !== s.s) { r.scene = s.s; r.buf = []; }
      if (m.seq !== r.seq) { r.seq = m.seq; const p = s.p; r.buf.push({ t: now, x: p[0] / 10, z: p[1] / 10, yaw: p[2] / 100, st: STATES[p[3]], act: p[4], hp: p[5], who: WHO[p[6]] || 'navy', speed: p[7] / 10 }); if (r.buf.length > 6) r.buf.shift(); }
    }
    for (const id of [...this.roster.keys()]) if (!seen.has(id)) { this.hooks.left?.(this.roster.get(id)); this.roster.delete(id); }
    const g = this.sim; if (!g) return;
    if (w.g !== this.gen) { this.gen = w.g; g.p.boon = T.beaconBoonSec; g.p.hp = g.p.maxHp; g.p.charge = T.chargeMax; g.emit('beacon'); }
    const rv = w.r.find(r => r[0] === this.seat)?.[1] || 0;
    if (this.rev !== null && rv !== this.rev && g.p.st === 'down') g.respawn(true);
    this.rev = rv;
    const l = w.l.find(l => l.s === g.scene.id);
    const others = [...this.roster.values()].some(r => r.scene === g.scene.id);
    // arriving in a scene the others have already finished: play it through ourselves
    if (!g.joined) { g.joined = true; if (l && g.si === 0 && l.k >= g.steps.length - 1) g.apart = true; }
    if (g.apart) { g.net = null; return; }
    // keep following a ledger we were sharing, even once the others have moved on
    if (others) g.shared = true;
    if (l && g.shared && !g.ending) {
      for (const id of l.o) g.remoteObj(id);
      if (l.k >= g.si) g.remoteStep(l.k);
      for (const [id, seat, d] of l.d) if (seat !== this.seat) g.remoteHit(id, seat, d);
    }
  }
  flush() {
    const g = this.sim; if (!this.room || !this.live || !g) return;
    // ops still in flight belong to the scene they were made in
    const pkt = { s: this.stale && this.inflight ? this.sentScene : g.scene.id, p: packPose(g.p), n: this.ack, q: [] };
    let n = this.inflight;
    if (!n) { let bytes = JSON.stringify(pkt).length + 8; while (n < Math.min(LIM.ops, this.q.length)) { bytes += JSON.stringify(this.q[n]).length + 1; if (bytes > 250) break; n++; } }
    pkt.q = this.q.slice(0, n); pkt.n = this.ack + n;
    if (this.room.send(pkt)) { this.inflight = n; this.sentScene = pkt.s; }
  }
  update(dt) {
    if (!this.live || !this.sim) return;
    const g = this.sim;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.roster.size ? T.sendHz : 2); this.flush(); }
    const at = performance.now() - T.interpDelayMs;
    for (const [id, r] of this.roster) {
      if (r.scene !== g.scene.id || !r.buf.length) { g.peers.delete(id); continue; }
      const b = r.buf; let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 10;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      let pr = g.peers.get(id); if (!pr) g.peers.set(id, pr = { seat: id, name: r.name, st: 'move', stT: 0, act: 0 });
      pr.x = r.x = lerp(A.x, B.x, u); pr.z = r.z = lerp(A.z, B.z, u); pr.y = g.L.floor(pr.x, pr.z); pr.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
      const S = b[b.length - 1];
      if (S.st !== pr.st || S.act !== pr.act) { pr.st = S.st; pr.act = S.act; pr.stT = 0; } else pr.stT += dt;
      pr.speed = S.speed; pr.who = S.who; pr.hp = S.hp; pr.down = S.st === 'down';
    }
    for (const id of [...g.peers.keys()]) if (!this.roster.has(id)) g.peers.delete(id);
  }
}
