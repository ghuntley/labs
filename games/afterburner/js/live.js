// Live squadron link. Local play never waits on this.
import { T } from './tuning.js';
import { R, OP, FLAG, apply, claimFor } from './rules.js';

export const MODE = 'sortie-v1';
const clampI = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export function pose(g, n, q) {
  const p = g.p;
  let roll = p.roll % (Math.PI * 2);
  if (roll > Math.PI) roll -= Math.PI * 2; if (roll < -Math.PI) roll += Math.PI * 2;
  const f = (p.firing ? FLAG.FIRE : 0) | (p.boosting ? FLAG.BOOST : 0) | (p.rollT >= 0 ? FLAG.ROLL : 0) |
    (!p.alive || g.over ? FLAG.DOWN : 0) | (g.threatened ? FLAG.THREAT : 0) | (p.linked ? FLAG.LINK : 0);
  return {
    x: clampI(p.x * 10, -2000, 2000), y: clampI(p.y * 10, -2000, 2000), z: clampI(p.z, -100, 300), r: clampI(roll * 100, -400, 400),
    f, g: p.target && !p.target.isCover ? p.target.id + 1 : 0, s: clampI(g.score, 0, 99_999_999), k: clampI(g.n, 0, 60), n, q,
  };
}
export function readPose(s) {
  return {
    x: s.x / 10, y: s.y / 10, z: s.z, roll: s.r / 100, fire: !!(s.f & FLAG.FIRE), boost: !!(s.f & FLAG.BOOST),
    rolling: !!(s.f & FLAG.ROLL), down: !!(s.f & FLAG.DOWN), threat: !!(s.f & FLAG.THREAT), g: s.g, score: s.s,
  };
}

// Merge queued damage so a burst of cannon hits costs one command.
export function enqueue(queue, cmd, locked) {
  if (cmd[0] === OP.HIT || cmd[0] === OP.BOTHIT) {
    for (let i = queue.length - 1; i >= locked; i--) {
      const c = queue[i];
      if (c[0] !== cmd[0] || c[1] !== cmd[1]) continue;
      if (cmd[0] === OP.HIT && c[2] + cmd[2] <= R.maxHit) { c[2] += cmd[2]; return; }
      if (cmd[0] === OP.BOTHIT && c[2] >> 9 === cmd[2] >> 9 && (c[2] & 511) + (cmd[2] & 511) <= R.maxHit) { c[2] += cmd[2] & 511; return; }
    }
  }
  if (cmd[0] === OP.LINK && queue.some(c => c[0] === OP.LINK)) return;
  if (queue.length < 48) queue.push(cmd.slice());
}

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus;
    this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false;
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.ev = 0; this.evT = 0;
    this.status = 'off';
    addEventListener('online', () => { if (this.game && !this.room) this.join(); });
    addEventListener('offline', () => { if (this.live) this.drop('retrying'); });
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
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }

  attach(game) {
    this.leave();
    this.game = game; this.stopped = false; this.failures = 0;
    this.join();
  }
  leave() {
    this.epoch++;
    clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; r.leave({ flush: true }); }
    this.drop('off');
    this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.game?.net) this.game.detach();
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0;
    this.set(status);
  }

  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set('connecting'); return; }
    clearTimeout(this.timer);
    this.joining = true;
    const ep = this.epoch;
    let ended = false;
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
        onEvent: (e, seat) => { if (current() && this.live) { const m = g.mates.get(seat); if (m) g.peerSalvo(m, e.m); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const g = this.game;
    if (!g) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me || !v.shared) return;
    const now = this.client.now();
    const baseline = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    const confirmed = me.state?.n ?? 0;
    if (baseline) {
      this.queue = []; this.sent = 0; this.ack = confirmed; this.peers.clear();
      this.seat = me.seatId; this.roomId = v.roomId; this.qn = v.shared.n;
      // First into a fresh sortie: carry our own stage, clock and progress across.
      // `cv` marks a hub that understands carried progress.
      if (v.shared.fresh && g.n <= R.maxStage) {
        this.queue.push(...claimFor(g.w, g.now, !!v.shared.cv));
        this.qn = g.n;
      }
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
      if (v.shared.n !== this.qn && !this.queue.some(c => c[0] === OP.CLAIM)) {
        // Commands are stamped with one stage; abandon unsent ones from the last.
        if (this.sent === 0) { this.queue = []; this.qn = v.shared.n; }
      }
    }
    const w = JSON.parse(JSON.stringify(v.shared));
    apply(w, me.seatId, this.qn, this.queue, now);
    if (baseline) {
      this.live = true;
      g.net = { now: () => this.client.now(), send: c => this.push(c) };
      for (const m of [...g.mates.values()]) if (!m.bot) g.mates.delete(m.seat);
    }
    g.adopt(w, v.shared, me.seatId, now, baseline);
    this.set('live');

    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) this.peers.set(m.seatId, pr = { name: m.name.replace(/^Guest-/, 'Pilot ').slice(0, 10), buf: [], seq: -1 });
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        pr.buf.push({ t: v.serverMs, ...readPose(m.state) });
        if (pr.buf.length > 8) pr.buf.shift();
      }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); g.dropPeer(id); }
  }

  push(c) {
    const g = this.game;
    if (this.qn !== g.n) {
      if (this.sent) return; // wait for the old batch to clear
      this.queue = []; this.qn = g.n;
    }
    enqueue(this.queue, c, this.sent);
  }

  flush() {
    const g = this.game;
    if (!this.room || !this.live || !g) return;
    // While an older batch is unconfirmed, resend exactly that batch.
    const n = this.sent || Math.min(R.maxCmds, this.queue.length);
    const st = pose(g, this.ack + n, this.queue.slice(0, n));
    st.k = clampI(this.qn, 0, 60);
    if (this.room.send(st)) this.sent = n;
  }

  salvo(ids) {
    if (!this.live || !this.room || !ids.length || this.evT > 0) return;
    this.evT = 0.3;
    this.room.emit({ n: ++this.ev, m: ids.slice(0, 8) });
  }

  update(dt) {
    if (!this.live || !this.game) return;
    this.evT -= dt;
    this.sendT = (this.sendT || 0) - dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
    const at = this.client.now() - T.interpDelayMs;
    for (const [id, pr] of this.peers) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const u = B.t > A.t ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const L = k => A[k] + (B[k] - A[k]) * u;
      // Peers share our flight box; draw them a little ahead and apart so
      // four jets never occupy one spot on screen.
      const slot = this.game.w.p.find(p => p.s === id)?.c ?? 0, mine = this.game.me?.c ?? 0;
      const lane = ((slot - mine + 4) % 4);
      const ox = [0, 16, -16, 0][lane], oy = [0, 3, 3, 9][lane], oz = [0, 45, 45, 70][lane];
      this.game.setPeer(id, pr.name, { ...B, x: L('x') + ox, y: L('y') + oy, z: L('z') + oz, roll: Math.abs(B.roll - A.roll) > 3 ? B.roll : L('roll') });
    }
  }
}
