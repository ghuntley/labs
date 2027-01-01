// Live pack link. Local play starts first and never waits on this.
import { T } from './tuning.js';
import { R, OP, FLAG, act, anchorAt } from './rules.js';
import { COPS, COP_KINDS } from './sim.js';

export const MODE = 'pack-v1';
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export function pose(g, h, n, q) {
  const p = g.p;
  const f = (g.powered ? FLAG.SURGE : 0) | (p.vanishT > 0 ? FLAG.VANISH : 0) | (p.alive ? 0 : FLAG.DOWN) | (g.threatened ? FLAG.THREAT : 0) |
    (p.brake ? FLAG.BRAKE : 0) | (p.drift > 0.5 ? FLAG.DRIFT : 0) | (p.hurtT > 0 ? FLAG.HURT : 0) | (p.draft ? FLAG.DRAFT : 0);
  const c = [];
  const near = g.cops.filter(k => !k.dead && k.state !== 'leave' && Math.abs(k.s - p.s) < 150).sort((a, b) => Math.abs(a.s - p.s) - Math.abs(b.s - p.s)).slice(0, 2);
  for (const k of near) c.push(ci(k.x * 10, -150, 150), ci(k.s - p.s, -200, 400), COPS[k.kind].code);
  return { h, o: ci(p.off * 10, -1000, 2000), x: ci(p.x * 100, -1500, 1500), v: ci(p.v * 10, 0, 3000), f, s: h === g.heat ? ci(g.score, 0, R.maxScore) : 0, k: ci(g.look, 0, 15), c, n, q };
}
export function readPose(s) {
  const cops = [];
  for (let i = 0; i + 2 < s.c.length; i += 3) cops.push({ x: s.c[i] / 10, ds: s.c[i + 1], kind: COP_KINDS[s.c[i + 2]] || 'cruiser' });
  return { h: s.h, off: s.o / 10, x: s.x / 100, v: s.v / 10, f: s.f, score: s.s, k: s.k, cops };
}

export function enqueue(q, cmd, locked) {
  if (cmd[0] === OP.DREAD) for (let i = q.length - 1; i >= locked; i--) {
    if (q[i][0] === OP.DREAD && q[i][1] + cmd[1] <= R.maxDread) { q[i][1] += cmd[1]; return; }
  }
  if (q.length < 32) q.push([cmd[0], Math.round(cmd[1]), Math.round(cmd[2] || 0)]);
}

export class Link {
  constructor() {
    this.client = null; this.room = null; this.game = null; this.live = false;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false;
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.qh = 0;
    this.status = 'off';
    if (typeof addEventListener === 'function') {
      addEventListener('online', () => { if (this.game && !this.room) this.join(); });
      addEventListener('offline', () => { if (this.live) this.drop('retrying'); });
    }
  }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; r.leave({ flush: true }); }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.game?.net) this.game.detach();
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.status = status;
  }

  async join() {
    if (!this.game || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.status = 'connecting'; return; }
    clearTimeout(this.timer);
    this.joining = true;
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
    this.status = 'connecting';
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (current()) this.sync(v); }, onClose: retry });
      if (current()) { this.room = h; this.failures = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const g = this.game; if (!g) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me || !v.shared) return;
    const now = this.client.now(), confirmed = me.state?.n ?? 0;
    const baseline = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (baseline) {
      this.queue = []; this.sent = 0; this.ack = confirmed; this.peers.clear();
      this.seat = me.seatId; this.roomId = v.roomId; this.qh = v.shared.h;
      // Alone in a fresh room: carry our own heat across without a jump.
      const ms = g.localNow - g.w.t0;
      if (v.shared.fresh && !v.shared.rows.length && ms < R.heatMs - 30000) this.queue.push([OP.CLAIM, g.seed >>> 0, Math.round(ms)]);
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
      if (v.shared.h !== this.qh && this.sent === 0) { this.queue = []; this.qh = v.shared.h; }
    }
    const w = JSON.parse(JSON.stringify(v.shared));
    if (this.qh === w.h) for (const c of this.queue) act(w, me.seatId, c, now);
    if (baseline) { this.live = true; g.net = { now: () => this.client.now(), send: c => this.push(c) }; }
    g.adopt(w, me.seatId, baseline);
    this.status = 'live';

    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) this.peers.set(m.seatId, pr = { name: String(m.name).replace(/^Guest-/, 'Ghost ').slice(0, 12), buf: [], seq: -1 });
      if (m.state && m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (m.state.h === w.h) { pr.buf.push({ t: v.serverMs, ...readPose(m.state) }); if (pr.buf.length > 8) pr.buf.shift(); }
      }
      if (!g.mates.has(m.seatId)) g.mates.set(m.seatId, { id: m.seatId, bot: false, name: pr.name, k: m.seatId, off: 0, x: 0, vx: 0, v: R.packMps, f: FLAG.DOWN, score: 0, cops: [] });
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); g.mates.delete(id); }
  }

  push(c) {
    const g = this.game;
    if (this.qh !== g.heat) { if (this.sent) return; this.queue = []; this.qh = g.heat; }
    enqueue(this.queue, c, this.sent);
  }
  flush() {
    const g = this.game;
    if (!this.room || !this.live || !g) return;
    if (this.sent === 0 && !this.queue.length) this.qh = g.heat;
    // An unconfirmed batch is resent unchanged.
    const n = this.sent || Math.min(R.maxCmds, this.queue.length);
    if (this.room.send(pose(g, this.qh, this.ack + n, this.queue.slice(0, n)))) this.sent = n;
  }

  update(dt) {
    const g = this.game;
    if (!this.live || !g) return;
    this.sendT = (this.sendT || 0) - dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
    const now = this.client.now(), at = now - T.interpDelayMs, anchor = g.base + anchorAt(now - g.w.t0);
    for (const [id, pr] of this.peers) {
      const m = g.mates.get(id), b = pr.buf;
      if (!m) continue;
      while (b.length && b[0].h !== g.heat) b.shift();
      if (!b.length) { m.f = FLAG.DOWN; continue; }
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const u = B.t > A.t ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u;
      m.vx = B.t > A.t ? (B.x - A.x) / ((B.t - A.t) / 1000) : 0;
      m.x = x; m.off = A.off + (B.off - A.off) * u; m.v = B.v; m.f = B.f; m.score = B.score; m.k = id;
      m.cops = B.cops; m.s = anchor + m.off;
    }
  }
}
