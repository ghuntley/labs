// The live Conclave. Solo play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, N, ACTS, EV } from '../core/net.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const IDLE = N.maxScene; // in a menu between scenes

export function encodeState(me, d, w, n, q) {
  const yaw = Math.atan2(Math.sin(me.yaw || 0), Math.cos(me.yaw || 0));
  return { s: ci(me.scene, 0, N.maxScene), p: [ci(me.x * 10, -N.lim, N.lim), ci(me.z * 10, -N.lim, N.lim), ci(yaw * 100, -315, 315)],
    a: Math.max(0, ACTS.indexOf(me.act)), h: ci(me.hp * 100, 0, 100), r: ci(me.rad, 0, 100), d, w: ci(w, 0, 1e6), n, q };
}
export const readState = s => ({ scene: s.s, x: s.p[0] / 10, z: s.p[1] / 10, yaw: s.p[2] / 100, act: ACTS[s.a] || 'move', hp: s.h / 100, rad: s.r });

export class Link {
  // host: { me() -> {scene,x,z,yaw,act,hp,rad}, world(w), event(e, peer), sanction(), lost() }
  constructor(host) {
    this.host = host; this.client = null; this.room = null; this.on = false;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.reset();
    addEventListener('online', () => { if (this.on && !this.room) this.join(); });
  }
  reset() { this.queue = []; this.ack = 0; this.sent = 0; this.wave = 0; this.ev = 0; this.deeds = 0; this.sendT = 0; this.evQ = []; this.hits = new Map(); this.evT = 0; this.sanc = -1; this.shared = null; }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.on || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.on) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.host.status?.(s); } }
  attach() { if (this.on) return; this.on = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.on = false; this.joining = false; this.drop('off');
  }
  drop(status) {
    const was = this.live; this.live = false; this.peers.clear(); this.reset();
    if (was) this.host.lost?.();
    this.set(status);
  }
  async join() {
    if (!this.on || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) { const p = this.peers.get(seat); if (p) this.host.event?.(e, p); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    if (!v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      const ev = this.ev; this.reset(); this.ev = ev; this.peers.clear();
      this.ack = confirmed; this.deeds = me.state?.d ?? 0; this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.sanc = v.shared.sanc;
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Acolyte ').slice(0, 16), seq: -1 });
      if (m.seq !== pr.seq) { pr.seq = m.seq; Object.assign(pr, readState(m.state), { fresh: true }); }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.shared = v.shared;
    if (v.shared.sanc > this.sanc) { this.sanc = v.shared.sanc; if (v.shared.until) this.host.sanction?.(); }
    this.host.world?.(v.shared);
  }

  // ---- outgoing
  deed(n = 1) { if (this.live) this.deeds = Math.min(1e7, this.deeds + n); }
  hit(wave, slot, dmg) {
    if (!this.live) return;
    if (wave !== this.wave) { if (this.sent) return; this.queue = []; this.wave = wave; }
    for (let i = this.queue.length - 1; i >= this.sent; i--) { const c = this.queue[i]; if (c[0] === slot && c[1] + dmg <= N.maxHit) { c[1] += dmg; return; } }
    if (this.queue.length < 24) this.queue.push([slot, ci(dmg, 1, N.maxHit)]);
  }
  emit(k, scene, i = 0, v = 0) { if (this.live && this.peers.size && this.evQ.length < 12) this.evQ.push({ k, s: scene, i: ci(i, 0, 255), v: ci(v, 0, 2000) }); }
  // campaign hits are batched per foe; v is permille of health
  share(scene, id, frac) { if (this.live && this.peers.size && id < 256) this.hits.set(id, { s: scene, v: (this.hits.get(id)?.v || 0) + frac * 1000 }); }
  here(scene) { let n = 0; for (const p of this.peers.values()) if (p.scene === scene) n++; return n; }

  flush() {
    if (!this.room || !this.live) return;
    const n = this.sent || Math.min(N.maxCmds, this.queue.length);
    if (this.room.send(encodeState(this.host.me(), this.deeds, this.wave, this.ack + n, this.queue.slice(0, n)))) this.sent = n;
  }
  update(dt) {
    if (!this.live || !this.room) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size || this.queue.length ? T.sendHz : 3); this.flush(); }
    this.evT -= dt;
    if (this.evT <= 0) {
      this.evT = 0.15;
      let e = this.evQ.shift();
      if (!e && this.hits.size) { const [id, h] = this.hits.entries().next().value; this.hits.delete(id); e = { k: EV.HIT, s: h.s, i: id, v: ci(h.v, 1, 2000) }; }
      if (e) this.room.emit({ n: ++this.ev, ...e });
    }
  }
}
