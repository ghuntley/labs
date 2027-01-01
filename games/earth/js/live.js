// Live presence and the shared expedition over /sdk/labs.js.
import { T } from './tuning.js';
import { clamp, geodetic, headingDir, headingOf, dot, norm, mix3, len, dist, slerp, scale, tangent, latLonDeg } from './geo.js';
import { validState } from './rules.js';

export const MODE = 'survey-v1';
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);

export function encode(pos, fwd, rep) {
  const n = geodetic(pos).n;
  const tf = tangent(fwd, n);
  const h = len(tf) > 0.5 ? headingOf(n, tf) : 0, pitch = Math.asin(clamp(dot(fwd, n), -1, 1));
  const L = 800000000;
  return { x: ci(pos[0] * 10, -L, L), y: ci(pos[1] * 10, -L, L), z: ci(pos[2] * 10, -L, L), h: ci(h * 1e4, -31416, 31416), t: ci(pitch * 1e4, -16000, 16000),
    r: rep ? rep.r : -1, g: rep ? rep.g : 0, p: rep ? rep.p & rep.g : 0, q: rep ? ci(rep.q, 0, 100) : 0, ms: rep ? ci(rep.ms, 0, 600000) : 0, a: rep ? rep.a : 0, s: rep && rep.s >= 0 ? rep.s : -1 };
}
export function decode(s) {
  const pos = [s.x / 10, s.y / 10, s.z / 10], n = geodetic(pos).n, f = headingDir(n, s.h / 1e4), p = s.t / 1e4;
  return { pos, n, fwd: norm([f[0] * Math.cos(p) + n[0] * Math.sin(p), f[1] * Math.cos(p) + n[1] * Math.sin(p), f[2] * Math.cos(p) + n[2] * Math.sin(p)]) };
}
// Interpolate along the globe so long hops do not cut through it.
export function blendPos(a, b, k) {
  const la = len(a), lb = len(b);
  if (dist(a, b) < 20000) return mix3(a, b, k);
  const R = 6300000, l = R + Math.exp(Math.log(la - R) * (1 - k) + Math.log(lb - R) * k);
  return scale(slerp(scale(a, 1 / la), scale(b, 1 / lb), k), l);
}

export class Peer {
  constructor(seat, name) { this.seat = seat; this.name = name; this.buf = []; this.trail = []; this.state = null; }
  push(s, now) {
    if (this.state && s.x === this.state.x && s.y === this.state.y && s.z === this.state.z && s.h === this.state.h && s.t === this.state.t) { this.state = s; return; }
    this.state = s;
    const d = decode(s);
    const last = this.buf[this.buf.length - 1];
    if (last && now - last.t > 600) this.buf.push({ ...last, t: now - T.sendSec * 1000 });
    this.buf.push({ t: now, pos: d.pos, fwd: d.fwd });
    if (this.buf.length > 12) this.buf.shift();
    if (!this.pos) { this.pos = d.pos; this.fwd = d.fwd; }
  }
  sample(now) {
    const B = this.buf; if (!B.length) return;
    const t = now - T.peerLagMs;
    let i = B.length - 1;
    while (i > 0 && B[i - 1].t > t) i--;
    if (i === 0 || t >= B[B.length - 1].t) { const s = t >= B[B.length - 1].t ? B[B.length - 1] : B[0]; this.pos = s.pos; this.fwd = s.fwd; return; }
    const a = B[i - 1], b = B[i], k = clamp((t - a.t) / Math.max(1, b.t - a.t), 0, 1);
    this.pos = blendPos(a.pos, b.pos, k); this.fwd = norm(mix3(a.fwd, b.fwd, k));
  }
}

export class Live {
  constructor(client, h) {
    this.client = client; this.h = h;
    this.peers = new Map(); this.epoch = 0; this.attempts = 0; this.seq = 0;
    this.online = false; this.count = 0; this.seat = 0; this.world = null;
    this.lastSend = 0; this.lastKey = '';
    client.onStatus((s) => { if (['retrying', 'offline', 'closed'].includes(s)) this.clear(); });
    addEventListener('online', this.join);
    addEventListener('offline', this.clear);
  }
  now() { return this.client.now ? this.client.now() : Date.now(); }
  clear = () => {
    const was = this.online;
    this.peers.clear(); this.online = false; this.count = 0; this.world = null; this.fresh = true;
    if (was) this.h.status?.(false);
  };
  get wanted() { return this.active && !document.hidden && navigator.onLine && !this.blocked; }
  retry({ code, retryAfterMs = 0 } = {}) {
    if (['closed', 'forbidden', 'unauthorized', 'policy', 'player_changed', 'replaced', 'not_found'].includes(code)) this.blocked = true;
    if (!this.wanted) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(this.join, Math.max(retryAfterMs, Math.min(T.retryLimitMs, T.retryMs * 2 ** this.attempts++)));
  }
  join = async () => {
    if (!this.wanted || this.joining || this.room) return;
    this.joining = true; clearTimeout(this.timer);
    const epoch = this.epoch; let closed = false;
    const cur = () => !closed && epoch === this.epoch;
    this.fresh = true; this.seq = 0;
    try {
      const room = await this.client.joinLive(MODE, {
        onView: (v) => { if (cur() && this.wanted) this.view(v); },
        onEvent: (e, seat) => { if (cur() && this.online) this.h.event?.(e, this.peers.get(seat), seat); },
        onClose: (reason) => {
          if (!cur()) return;
          closed = true; this.room = null; this.clear();
          if (reason !== 'left') this.retry({ code: reason });
        },
      });
      if (cur() && this.wanted) { this.room = room; this.attempts = 0; this.lastKey = ''; }
      else if (!closed) room.leave();
    } catch (err) { if (cur()) { closed = true; this.clear(); this.retry(err); } }
    finally { this.joining = false; if (epoch !== this.epoch) this.join(); }
  };
  view(v) {
    const me = v.members.find((m) => m.online && m.playerId === this.client.playerId);
    if (!me) return this.clear();
    const now = performance.now(), seen = new Set();
    const first = this.fresh || !this.online;
    this.seat = me.seatId; this.online = true; this.fresh = false;
    this.count = v.members.filter((m) => m.online).length;
    for (const m of v.members) {
      if (!m.online || m.playerId === this.client.playerId || !m.state || !validState(m.state) || Math.hypot(m.state.x, m.state.y, m.state.z) < 6.3e7) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      if (!p) { p = new Peer(m.seatId, m.name); this.peers.set(m.seatId, p); if (!first) this.h.joined?.(p); }
      p.push(m.state, now);
    }
    for (const k of [...this.peers.keys()]) if (!seen.has(k)) this.peers.delete(k);
    this.names = new Map(v.members.map((m) => [m.seatId, m.name]));
    this.world = v.shared;
    if (first) { this.lastKey = ''; this.h.status?.(true); }
    this.h.world?.(v.shared, first);
  }
  play() { this.active = true; this.join(); }
  leave() {
    this.active = false; this.epoch++; clearTimeout(this.timer);
    this.room?.leave({ flush: true }); this.room = null; this.clear();
  }
  send(state, now) {
    if (!this.room || !this.online || now - this.lastSend < T.sendSec * 1000) return;
    const key = JSON.stringify(state);
    if (key === this.lastKey && now - this.lastSend < T.idleSendSec * 1000) return;
    if (this.room.send(state) !== false) { this.lastKey = key; this.lastSend = now; }
  }
  emit(k, n, d = 0) {
    if (!this.room || !this.online) return false;
    const [la, lo] = latLonDeg(n);
    return this.room.emit({ n: ++this.seq, k, la: ci(la * 1e5, -9e6, 9e6), lo: ci(lo * 1e5, -18e6, 18e6), d: ci(d, 0, 2000) }) !== false;
  }
}
