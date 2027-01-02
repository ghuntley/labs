// Live link for both modes. Local play never waits on the network.
import { T } from '../core/tuning.js';
import { ARENA_MODE, ROAD_MODE, MAXCMD, LIM } from '../core/net.js';
import { wrapAngle } from '../core/util.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const EMOTES = ['Greetings', 'Well reasoned', 'Over here', 'Upsight!', 'For the Rhetors', 'For the Incanters', 'Thank you', 'Farewell'];
const PHS = ['intro', 'study', 'brief', 'praxis', 'choose', 'dialog', 'outro', 'done'];

export const pose = b => [ci(b.x * 10, -LIM, LIM), ci(b.z * 10, -LIM, LIM), ci(wrapAngle(b.yaw) * 10, -32, 32), (b.speed > 0.5 ? 1 : 0) | (b.sprinting ? 2 : 0) | (b.dashT > 0 ? 4 : 0) | (b.cap ? 8 : 0)];
const label = n => String(n).replace(/^Guest-/, 'Avout ').slice(0, 14);

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off'; this.live = false;
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.round = 0; this.ev = 0; this.sendT = 0; this.k = 0; this.tally = [0, 0, 0];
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
  get arena() { return this.game?.mode === 'arena'; }
  attach(game) {
    // Moving between chapters keeps the same seat on the road.
    if (this.game && this.room && this.game.mode === 'chapter' && game.mode === 'chapter') { this.game = game; this.base = game.learned; this.flush(); return; }
    this.leave(); this.game = game; this.base = game.learned || 0; this.stopped = false; this.failures = 0; this.join();
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    const g = this.game;
    if (g?.mode === 'arena' && g.net) g.detach();
    if (g?.mode === 'chapter') for (const s of g.src) s.peer = null;
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.tally = [0, 0, 0]; this.set(status);
  }
  async join() {
    if (!this.game || this.room || this.joining || this.stopped) return;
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
      const h = await this.client.joinLive(this.arena ? ARENA_MODE : ROAD_MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current()) this.heard(e, seat); },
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
    const fresh = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (fresh) { this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.peers.clear(); this.queue = []; this.sent = 0; this.ack = me.state?.n ?? 0; this.k = me.state?.k ?? 0; this.base = g.learned || 0; }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online) continue;
      if (this.arena) g.names.set(m.seatId, label(m.name));
      if (!m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: label(m.name), buf: [], seq: -1, x: m.state.p[0] / 10, z: m.state.p[1] / 10, yaw: m.state.p[2] / 10, speed: 0, say: '', sayT: 0 }); if (!fresh) g.emit('peerJoin', { name: pr.name }); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq; const s = m.state;
        if (pr.c !== s.c) pr.buf = [];
        Object.assign(pr, { c: s.c, f: s.f, ph: PHS[s.s] || '', m: s.m || 0 });
        pr.buf.push({ t: v.serverMs, x: s.p[0] / 10, z: s.p[1] / 10, yaw: s.p[2] / 10, a: s.p[3] }); if (pr.buf.length > 8) pr.buf.shift();
      }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);

    if (this.arena) {
      const confirmed = me.state?.n ?? 0;
      if (!fresh) { const done = Math.max(0, confirmed - this.ack); this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed; }
      const w = v.shared.a; if (!w) return;
      if (w.r !== this.round) { this.queue.length = this.sent; if (!this.sent) this.round = w.r; }
      const seated = w.p.some(p => p[0] === me.seatId);
      if (g.net && (fresh || !seated)) g.detach();
      if (!g.net) {
        if (!seated) { this.round = w.r; return; } // play on locally until seated
        this.round = w.r; g.attach({ send: (c, r) => this.push(c, r) }, me.seatId, w); for (const m of v.members) g.names.set(m.seatId, label(m.name));
      } else g.adopt(w);
    } else {
      this.tally = v.shared.t;
      for (const s of g.src) s.peer = null;
      for (const [c, i, seat, f] of v.shared.o) if (c === g.id && seat !== this.seat && g.src[i] && this.peers.has(seat)) {
        const s = g.src[i]; if (!s.read) { s.peer = { name: this.peers.get(seat).name, f }; if (!s.told) { s.told = true; g.emit('peerClaim', { i, name: s.peer.name }); } }
      }
    }
  }
  push(c, r) {
    if (this.round !== r) { if (this.sent) return; this.queue = []; this.round = r; }
    if (this.queue.length < 12) this.queue.push(c.slice());
    this.sendT = Math.min(this.sendT, 0.02);
  }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g) return;
    if (this.arena) {
      const n = this.sent || Math.min(MAXCMD, this.queue.length);
      if (this.room.send({ p: pose(g.p), f: ci(g.pref, 0, 2), g: ci(this.round, 0, 1e9), n: this.ack + n, q: this.queue.slice(0, n) })) this.sent = n;
    } else {
      this.k = Math.min(100000, this.k + Math.max(0, g.learned - this.base)); this.base = g.learned;
      this.room.send({ p: pose(g.p), c: g.id, f: ci(g.f, 0, 2), m: g.mask & 1023, k: this.k, s: Math.max(0, PHS.indexOf(g.ph)) });
    }
  }
  emote(e) { if (this.live && this.room && !this.arena) { this.room.emit({ n: ++this.ev, e }); this.game.emit('emote', { name: 'You', text: EMOTES[e], mine: true }); } }
  heard(e, seat) { const pr = this.peers.get(seat); if (!pr || !this.game) return; pr.say = EMOTES[e.e] || ''; pr.sayT = 3.5; this.game.emit('emote', { name: pr.name, text: pr.say, id: seat }); }
  get here() { const g = this.game; return g?.mode === 'chapter' ? [...this.peers.values()].filter(p => p.c === g.id) : []; }

  update(dt) {
    if (!this.live || !this.game) return;
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / (this.arena || this.here.length ? T.sendHz : 2); this.flush(); }
    if (this.arena) return;
    const at = this.client.now() - T.interpDelayMs;
    for (const pr of this.peers.values()) {
      pr.sayT = Math.max(0, pr.sayT - dt);
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 6;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
      const sp = jump || dt <= 0 ? 0 : Math.hypot(x - pr.x, z - pr.z) / dt;
      pr.speed += (Math.min(sp, 14) - pr.speed) * Math.min(1, dt * 10);
      pr.x = x; pr.z = z; pr.yaw = A.yaw + wrapAngle(B.yaw - A.yaw) * u; pr.a = B.a;
    }
  }
}
