// Live squadron link. Solo play never waits on the network.
import { T } from '../core/tuning.js';
import { R, OP } from '../core/battle.js';
import { MODE, FLAG, LIM, forward } from '../core/net.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export function pose(g, n, q, serial) {
  const p = g.p, yaw = Math.atan2(-p.f.x, -p.f.z), pitch = Math.asin(Math.max(-1, Math.min(1, p.f.y)));
  // roll of the ship's right vector against the horizon
  const roll = Math.atan2(p.r.y, p.u.y) + p.bank + p.roll;
  const wr = Math.atan2(Math.sin(roll), Math.cos(roll));
  const f = (p.firing ? FLAG.FIRE : 0) | (p.boosting ? FLAG.BOOST : 0) | (p.evadeT >= 0 ? FLAG.EVADE : 0) |
    (!p.alive || p.protect > 0 ? FLAG.DOWN : 0) | (p.hull < 40 ? FLAG.HURT : 0) | (p.braking ? FLAG.BRAKE : 0);
  return { p: [ci(p.pos.x, -LIM, LIM), ci(p.pos.y, -LIM, LIM), ci(p.pos.z, -LIM, LIM), ci(yaw * 100, -700, 700), ci(pitch * 100, -700, 700), ci(wr * 100, -700, 700), ci(p.speed, 0, 600)],
    f, t: ci(p.target, 0, R.maxId), c: g.claim(), g: ci(serial, 0, 1e9), n, q };
}
export function readPose(s) {
  const [dx, dy, dz] = forward(s.p[3] / 100, s.p[4] / 100);
  return { x: s.p[0], y: s.p[1], z: s.p[2], dx, dy, dz, bank: s.p[5] / 100, sp: s.p[6], fire: !!(s.f & FLAG.FIRE), boost: !!(s.f & FLAG.BOOST), down: !!(s.f & FLAG.DOWN) && s.p[6] === 0, tgt: s.t };
}

export function enqueue(queue, cmd, locked) {
  if (cmd[0] === OP.HIT) for (let i = queue.length - 1; i >= locked; i--) {
    const c = queue[i];
    if (c[0] === OP.HIT && c[1] === cmd[1] && c[2] + cmd[2] <= R.maxHit) { c[2] += cmd[2]; return; }
  }
  if (queue.length < 40) queue.push(cmd.slice());
}

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.serial = 0; this.ev = 0; this.sendT = 0;
    addEventListener('online', () => { if (this.game && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.game?.net) this.game.detach();
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.set(status);
  }
  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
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
        onEvent: (e, seat) => { if (current() && g.net) g.peerTorpedo(seat, e.m); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const g = this.game; if (!g || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      if (g.net) g.detach();
      this.queue = []; this.sent = 0; this.ack = confirmed; this.peers.clear(); this.claimed = ''; this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    this.set('live');
    const w = v.shared.on ? v.shared.b : null;
    if (!w) { if (g.net) g.detach(); this.peers.clear(); this.queue.length = this.sent; return; }
    if (w.g !== this.serial) { this.queue.length = this.sent; if (!this.sent) this.serial = w.g; }
    if (!g.net) { this.serial = this.sent ? this.serial : w.g; g.attach({ send: c => this.push(c) }, me.seatId, w); }
    else g.adopt(w);
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) this.peers.set(m.seatId, pr = { name: String(m.name).replace(/^Guest-/, 'Pilot ').slice(0, 12), buf: [], seq: -1 });
      if (m.seq !== pr.seq) { pr.seq = m.seq; pr.buf.push({ t: v.serverMs, ...readPose(m.state) }); if (pr.buf.length > 8) pr.buf.shift(); }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); g.dropPeer(id); }
  }
  push(c) {
    const g = this.game;
    if (this.serial !== g.view.g) { if (this.sent) return; this.queue = []; this.serial = g.view.g; }
    enqueue(this.queue, c, this.sent);
  }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g) return;
    const n = this.sent || Math.min(R.maxCmds, this.queue.length);
    const st = pose(g, this.ack + n, this.queue.slice(0, n), this.serial);
    if (!g.p.alive) st.p[6] = 0;
    if (this.room.send(st)) { this.sent = n; this.claimed = st.c.join(); }
  }
  torpedo(id) { if (this.live && this.room && this.game?.net) this.room.emit({ n: ++this.ev, m: ci(id, 0, R.maxId) }); }

  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt;
    if (!this.game.net && this.sendT < 0.4 && this.game.claim().join() !== this.claimed) this.sendT = 0;
    if (this.sendT <= 0) { this.sendT = 1 / (this.game.net ? T.sendHz : 2); this.flush(); }
    if (!this.game.net) return;
    const at = this.client.now() - T.interpDelayMs;
    for (const [id, pr] of this.peers) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) > 500;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const L = k => A[k] + (B[k] - A[k]) * u;
      const ahead = at > B.t ? Math.min(0.4, (at - B.t) / 1000) * B.sp : 0;
      let dx = L('dx'), dy = L('dy'), dz = L('dz'); const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      let db = B.bank - A.bank; if (db > Math.PI) db -= 2 * Math.PI; if (db < -Math.PI) db += 2 * Math.PI;
      this.game.setPeer(id, pr.name, { ...B, x: L('x') + dx * ahead, y: L('y') + dy * ahead, z: L('z') + dz * ahead, dx, dy, dz, bank: A.bank + db * u });
    }
  }
}
