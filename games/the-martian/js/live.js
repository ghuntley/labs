// The rescue network. Offline it is a local meter; online the hub owns it.
import { T } from '../core/tuning.js';
import { MODE, NET, EV, initial, contribute } from '../core/net.js';
import { wrapAngle, lerp } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export class Link {
  constructor(h = {}) {
    this.h = h; this.client = null; this.room = null; this.on = false; this.epoch = 0; this.failures = 0; this.status = 'off';
    this.peers = new Map(); this.world = initial(); this.local = initial(); this.c = 0; this.aidN = 0; this.ev = 0; this.sendT = 0; this.cool = 0; this.sample = null;
    addEventListener('online', () => { if (this.on && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus((s) => {
      if (!this.on || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.on) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.h.status?.(s); } }
  attach() { this.leave(); this.on = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.on = false; this.joining = false; this.drop('off');
  }
  drop(s) { for (const id of this.peers.keys()) this.h.gone?.(id); this.peers.clear(); this.live = false; this.world = this.local; this.set(s); }
  async join() {
    if (!this.on || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const r = await this.client.joinLive(MODE, { onView: (v) => cur() && this.sync(v), onClose: retry, onEvent: (e, seat) => cur() && this.event(e, seat) });
      if (cur()) { this.room = r; this.failures = 0; this.ev = 0; this.sync(r.view); this.flush(); } else if (!ended) r.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const me = v.members.find((m) => m.playerId === this.client.playerId && m.online !== false); if (!me || !v.shared) return;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.c = me.state?.c ?? 0; this.aidN = me.state?.h ?? 0; this.drops = v.shared.d;
    }
    this.set('live'); this.world = v.shared;
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) { p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Crew ').slice(0, 14), buf: [], seq: -1 }; this.peers.set(m.seatId, p); this.h.joined?.(p); }
      if (m.seq !== p.seq) {
        p.seq = m.seq; const s = m.state;
        if (s.b !== p.b) p.buf = [];
        Object.assign(p, { b: s.b, g: s.g, a: s.a });
        p.buf.push({ t: performance.now(), x: s.p[0] / 10, z: s.p[1] / 10, yaw: s.p[2] / 100, y: s.p[3] / 10 }); if (p.buf.length > 8) p.buf.shift();
      }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); this.h.gone?.(id); }
    if (v.shared.d > this.drops) { this.drops = v.shared.d; this.h.drop?.(v.shared.l === this.seat ? null : this.peers.get(v.shared.l)?.name); }
  }
  event(e, seat) {
    const p = this.peers.get(seat); if (!p) return;
    if (e.k === EV.AID) { if (e.to && e.to !== this.seat) return; const now = performance.now(); if (now - (p.aidAt || -1e9) < NET.aidGapMs) return; p.aidAt = now; this.h.aid?.(p); }
    else this.h.emote?.(p, e.k);
  }
  credit(pts) { const d = this.local.d; contribute(this.local, pts); if (this.local.d > d) this.h.drop?.(null); }
  completed() { if (this.live) { this.c++; this.flush(); } else this.credit(NET.perBeat); }
  get canAid() { return this.cool <= 0; }
  sendAid(to = 0) {
    if (!this.canAid) return false;
    this.cool = T.aidCooldownS;
    if (this.live && this.room) { this.aidN++; this.flush(); this.room.emit({ n: ++this.ev, k: EV.AID, to }); } else this.credit(NET.perAid);
    return true;
  }
  emote(k) { if (this.live && this.room) this.room.emit({ n: ++this.ev, k, to: 0 }); }
  flush() {
    const s = this.sample; if (!this.room || !this.live || !s) return;
    this.room.send({ b: ci(s.b, 0, NET.maxBeat), g: ci(s.g * 100, 0, 100), p: [ci(s.x * 10, -NET.lim, NET.lim), ci(s.z * 10, -NET.lim, NET.lim), ci(wrapAngle(s.yaw || 0) * 100, -400, 400), ci((s.y || 0) * 10, 0, 100)], a: ci(s.a, 0, 3), c: this.c, h: this.aidN });
  }
  update(dt, sample) {
    this.cool = Math.max(0, this.cool - dt); this.sample = sample;
    if (!this.live) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (sample.moving && this.peers.size ? T.sendHz : 2); this.flush(); }
    const at = performance.now() - T.interpDelayMs;
    for (const p of this.peers.values()) {
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], u = B.t > A.t && Math.hypot(B.x - A.x, B.z - A.z) < 30 ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      p.pose = { x: lerp(A.x, B.x, u), z: lerp(A.z, B.z, u), y: lerp(A.y, B.y, u), yaw: A.yaw + wrapAngle(B.yaw - A.yaw) * u, act: p.a };
    }
  }
}
