// Drop-in multiplayer over the shared Labs relay. The game never waits for it.
import { T } from './tuning.js';
import { clamp, wrap, lerp } from './util.js';
import { MAX_OPS, LIMIT_CM, MODE } from './rules.js';
import { CREW_COLORS, nickname } from './street.js';

let shared = null; // one SDK client per page
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];
const ci = (v, a, b) => clamp(Math.round(Number.isFinite(v) ? v : 0), a, b);

export function encode(g, n = 0, ops = []) {
  const p = g.player, c = p.car;
  const sp = c ? c.v : Math.hypot(p.vx, p.vz);
  let f = 0;
  if (c) f = (c.braking ? 1 : 0) | (c.boost ? 2 : 0) | (c.drift > 0.4 ? 4 : 0) | (c.air ? 16 : 0);
  else f = (p.swing >= 0 || p.throwT < 0.3 ? 8 : 0) | (!p.ground ? 16 : 0) | (p.rollT > 0 ? 32 : 0);
  if (g.missions.cur) f |= 64;
  return {
    p: [ci(p.x * 100, -LIMIT_CM, LIMIT_CM), ci(p.z * 100, -LIMIT_CM, LIMIT_CM), ci(p.y * 100, 0, 5000), ci(wrap(p.a) * 1000, -3142, 3142), ci(sp * 100, -2000, 7000)],
    v: c ? c.type : 0, c: c ? ci(c.variant, 0, 1e6) % 64 : 0, h: g.police.stars, f, r: p.ride || 0, n, o: ops,
  };
}

/** Push a snapshot for a peer and sample a smoothed pose ~130 ms in the past. */
export function pushSnap(q, s, t) {
  const snap = { t, x: s.p[0] / 100, z: s.p[1] / 100, y: s.p[2] / 100, a: s.p[3] / 1000, v: s.p[4] / 100 };
  q.type = s.v; q.variant = s.c; q.heat = s.h; q.f = s.f; q.ride = s.r;
  const L = q.snaps;
  const last = L[L.length - 1];
  if (last && Math.hypot(last.x - snap.x, last.z - snap.z) > 40) { L.length = 0; q.solid = false; } // teleported
  L.push(snap); if (L.length > 12) L.shift();
  if (!q.ready) { Object.assign(q, { x: snap.x, y: snap.y, z: snap.z, a: snap.a, v: snap.v }); q.ready = true; }
}
export function samplePeer(q, t) {
  const L = q.snaps; if (!L.length) return;
  let i = L.length - 1;
  while (i > 0 && L[i - 1].t > t) i--;
  const b = L[i], a = L[i - 1];
  if (t >= b.t || !a) {
    // brief dead reckoning, then hold
    const e = clamp((t - b.t) / 1000, 0, 0.25), k = q.type ? b.v * e : 0;
    q.x = b.x + Math.sin(b.a) * k; q.z = b.z + Math.cos(b.a) * k; q.y = b.y; q.a = b.a; q.v = t - b.t > 600 ? 0 : b.v;
    return;
  }
  const u = clamp((t - a.t) / Math.max(1, b.t - a.t), 0, 1);
  q.x = lerp(a.x, b.x, u); q.y = lerp(a.y, b.y, u); q.z = lerp(a.z, b.z, u); q.a = wrap(a.a + wrap(b.a - a.a) * u); q.v = lerp(a.v, b.v, u);
}

export class Live {
  constructor(g, onStatus = () => {}) {
    this.g = g; this.onStatus = onStatus; this.status = 'off'; this.count = 0;
    this.client = null; this.room = null; this.want = false; this.epoch = 0; this.tries = 0; this.dead = false;
    this.ops = []; this.acked = 0; this.sent = 0; this.evN = 0; this.sendT = 0; this.joined = false; this.msgBudget = 6;
    this.net = { op: (o) => this.op(o), msg: (k, a, to) => this.msg(k, a, to), now: () => this.client.now() };
    this.wake = () => { if (this.want && !this.room) { this.tries = 0; this.join(); } };
    addEventListener('online', this.wake);
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  get company() { return this.joined && this.g.peers.size > 0; }

  start() { this.want = true; this.tries = 0; if (this.dead) this.set('offline'); else this.join(); }
  stop() {
    this.want = false; this.epoch++; clearTimeout(this.timer); this.joining = false;
    if (this.room) { this.flush(); const r = this.room; this.room = null; r.leave({ flush: true }); }
    this.drop(); this.set('off');
  }
  dispose() { this.stop(); removeEventListener('online', this.wake); this.unsub?.(); }
  drop() { this.joined = false; this.ops = []; this.count = 0; this.g.street.unlink(); }

  async join() {
    if (!this.want || this.room || this.joining || this.dead || document.hidden) return;
    clearTimeout(this.timer);
    const ep = ++this.epoch; this.joining = true;
    if (this.status !== 'offline') this.set('connecting');
    const mine = () => ep === this.epoch;
    const fail = (code, wait = 0) => {
      if (!mine()) return;
      this.epoch++; this.room = null; this.joining = false; this.drop();
      if (FATAL.includes(code)) this.dead = true;
      this.set('offline');
      if (this.dead) return;
      const delay = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.tries++) * (0.8 + Math.random() * 0.4));
      this.timer = setTimeout(() => this.join(), delay);
    };
    try {
      if (!this.client) {
        shared ||= import('/sdk/labs.js').then(({ createLabs }) => createLabs({ game: 'india-traffic' }));
        try { this.client = await shared; } catch (err) { shared = null; throw err; }
        this.unsub ||= this.client.onStatus((s) => { if ((s === 'retrying' || s === 'offline') && this.room) { this.drop(); this.set('connecting'); } });
      }
      if (!mine()) return;
      const room = await this.client.joinLive(MODE, {
        onView: (v) => { if (mine()) this.view(v); },
        onEvent: (e, from) => { if (mine() && this.joined) this.g.street.onMsg(e.k, e.a, e.to, from); },
        onClose: (r) => { if (r !== 'left') fail(r); },
      });
      if (!mine()) { room.leave(); return; }
      this.room = room; this.joining = false; this.tries = 0;
      this.view(room.view); this.flush();
    } catch (err) { fail(err?.code, err?.retryAfterMs); }
  }

  view(v) {
    if (!v?.shared) return;
    const me = v.members.find((m) => m.playerId === this.client.playerId);
    if (!me || !me.online) return;
    const g = this.g, st = g.street, now = performance.now();
    const base = !this.joined || this.seat !== me.seatId || this.roomId !== v.roomId;
    this.acked = me.state ? me.state.n : 0;
    if (base) {
      if (this.joined) this.drop();
      if (g.time > 15) st.parked = true;
      if (this.seat !== me.seatId || this.roomId !== v.roomId) this.evN = 0;
      this.seat = me.seatId; this.roomId = v.roomId; this.ops = []; this.sent = this.acked;
      g.peers.clear(); this.joined = true;
    } else {
      this.ops = this.ops.filter((o) => o.n > this.acked);
      if (!this.ops.length) st.pending.clear();
    }
    const seen = new Set();
    for (const m of v.members) {
      if (m.seatId === me.seatId || !m.online) continue;
      seen.add(m.seatId);
      let q = g.peers.get(m.seatId);
      if (!q) {
        q = { id: m.seatId, name: nickname(m.playerId, m.name), color: CREW_COLORS[m.seatId % CREW_COLORS.length], snaps: [], seq: 0, ready: false, type: 0, heat: 0, f: 0, ride: 0, x: 0, y: 0, z: 0, a: 0, v: 0 };
        g.peers.set(m.seatId, q);
        this.sendT = 0;
        if (!base) g.emit('peerJoin', { name: q.name });
      }
      if (m.state && m.seq !== q.seq) { q.seq = m.seq; pushSnap(q, m.state, now); }
    }
    for (const [id, q] of g.peers) if (!seen.has(id)) { g.peers.delete(id); g.emit('peerLeave', { name: q.name }); }
    this.count = seen.size + 1;
    if (base) {
      st.link(this.net, me.seatId, v.shared);
      if (seen.size) g.emit('toast', { text: `${seen.size} other driver${seen.size > 1 ? 's are' : ' is'} in town. Find them on the map!` });
      this.set('live');
    }
    for (const m of v.members) st.sharedNames.set(m.seatId, nickname(m.playerId, m.name));
    if (!base) st.feed(v.shared);
  }

  op(o) {
    if (!this.joined || this.ops.length > 12) return;
    const n = (this.ops.length ? this.ops[this.ops.length - 1].n : Math.max(this.acked, this.sent || 0)) + 1;
    this.ops.push({ n, o }); this.sent = n;
    this.flush();
  }
  msg(k, a, to) {
    if (!this.joined || !this.room || this.msgBudget < 1) return;
    this.msgBudget--;
    this.room.emit({ k, n: ++this.evN, a: ci(a, 0, 63), to: to || 0 });
  }
  flush() {
    if (!this.joined || !this.room) return;
    // Unacknowledged ops ride along until the hub confirms them; seq numbers stay contiguous.
    const batch = this.ops.slice(0, MAX_OPS);
    const n = batch.length ? batch[batch.length - 1].n : this.acked;
    this.room.send(encode(this.g, n, batch.map((b) => b.o)));
  }
  update(dt) {
    this.msgBudget = Math.min(6, this.msgBudget + dt * 4);
    if (!this.joined) return;
    const t = performance.now() - T.peerDelayMs;
    for (const q of this.g.peers.values()) { if (q.ready) samplePeer(q, t); if (q.hornT > 0) q.hornT -= dt; if (q.shoutT > 0) q.shoutT -= dt; }
    this.sendT -= dt;
    // alone in town, a lazy heartbeat is enough to place the first shared event
    if (this.sendT <= 0) { this.sendT = this.g.peers.size || this.ops.length ? T.sendSec : 2; this.flush(); }
  }
}
