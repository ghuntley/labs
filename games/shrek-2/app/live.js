// Connection to the live party. Solo play never waits on it.
import { TUNE } from '../core/tuning.js';
import { MODE, N, EV } from '../core/net.js';

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export function encodeState(me, c) {
  const yaw = Math.atan2(Math.sin(me.yaw || 0), Math.cos(me.yaw || 0)), [x, y, z] = me.pos || [0, 0, 0];
  return { l: [ci(me.ch, 0, N.away), ci(me.scene, 0, N.scenes - 1), ci(me.stage, 0, 65535), ci(me.look, 0, N.looks)],
    p: [ci(x * 10, -N.lim, N.lim), ci(y * 10, -N.lim, N.lim), ci(z * 10, -N.lim, N.lim), ci(yaw * 100, -315, 315), ci((me.speed || 0) * 10, 0, 999), ci(me.pose, 0, N.moves)],
    a: [ci(me.act, 0, 7), ci(me.move, 0, N.moves), (me.seq || 0) & 255, ci((me.hp ?? 1) * 100, 0, 100)],
    d: c.d, k: c.k, w: c.w, h: c.h.map(v => ci(v, 0, N.maxHit)) };
}
export const readState = s => ({ ch: s.l[0], scene: s.l[1], stage: s.l[2], look: s.l[3], pos: [s.p[0] / 10, s.p[1] / 10, s.p[2] / 10], yaw: s.p[3] / 100, speed: s.p[4] / 10, pose: s.p[5],
  act: s.a[0], move: s.a[1], mseq: s.a[2], hp: s.a[3] / 100 });

export class Link {
  // host: { me(), world(w), event(e, peer), dust(), cheered(peer), lost(), status(s), joined(peer) }
  constructor(host) {
    Object.assign(this, { host, client: null, room: null, on: false, epoch: 0, failures: 0, joining: false, stopped: false, status: 'off', live: false, peers: new Map(), seen: new Set() });
    this.reset();
    globalThis.addEventListener?.('online', () => { if (this.on && !this.room) this.join(); });
  }
  reset() { Object.assign(this, { c: { d: 0, k: 0, w: 0, h: [] }, ev: 0, sendT: 0, evT: 0, evQ: [], hits: new Map(), world: null }); }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.on || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.on) this.join();
  }
  offline() { if (!this.client) { this.unavailable = true; if (this.status === 'connecting') this.set('off'); } }
  set(s) { if (s !== this.status) { this.status = s; this.host.status?.(s); } }
  attach() { if (this.on) return; this.on = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch {} }
    this.on = false; this.joining = false; this.seen.clear(); this.drop('off');
  }
  drop(status) {
    const was = this.live; this.live = false; this.peers.clear(); const ev = this.ev; this.reset(); this.ev = ev;
    if (was) this.host.lost?.();
    this.set(status);
  }
  now() { return this.client?.now ? this.client.now() : Date.now(); }
  async join() {
    if (!this.on || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(TUNE.retryMaxMs, TUNE.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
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
    const w = v.shared; if (!w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first) {
      const ev = this.ev; this.reset(); this.ev = ev; this.peers.clear();
      if (me.state) this.c = { d: me.state.d, k: me.state.k, w: me.state.w, h: [...me.state.h] };
      Object.assign(this, { seat: me.seatId, roomId: v.roomId, live: true, dust: w.dust, cheers: w.cheers });
    }
    this.set('live');
    const here = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      here.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Traveller ').slice(0, 18), seq: -1 });
      if (m.seq !== p.seq) { p.seq = m.seq; Object.assign(p, readState(m.state), { at: Date.now() }); }
      if (!this.seen.has(m.seatId)) { this.seen.add(m.seatId); if (!first) this.host.joined?.(p); }
    }
    for (const id of [...this.peers.keys()]) if (!here.has(id)) this.peers.delete(id);
    this.world = w;
    if (w.dust > this.dust) { this.dust = w.dust; if (w.until) this.host.dust?.(); }
    if (w.cheers > this.cheers) { this.cheers = w.cheers; if (w.by !== this.seat) this.host.cheered?.(this.peers.get(w.by) || { id: w.by, name: 'A traveller' }); }
    this.host.world?.(w);
  }

  deed(n = 1) { if (this.live) this.c.d = Math.min(N.max, this.c.d + n); }
  cheer() { if (!this.live) return false; this.c.k = Math.min(N.max, this.c.k + 1); this.flush(); return true; }
  // Rumble damage, cumulative per foe within a round.
  hit(round, i, dmg) {
    if (!this.live || round < this.c.w || i < 0 || i >= N.foes) return;
    if (round > this.c.w) { this.c.w = round; this.c.h = []; }
    while (this.c.h.length <= i) this.c.h.push(0);
    this.c.h[i] = Math.min(N.maxHit, this.c.h[i] + dmg); this.sendT = Math.min(this.sendT, 0.05);
  }
  emit(k, s, i = 0, v = 0) { if (this.live && this.peers.size && this.evQ.length < 8) this.evQ.push({ k, s: ci(s, 0, 4095), i: ci(i, 0, 255), v: ci(v, 0, 1000) }); }
  // Story hits are batched per foe, as a share of its health.
  share(s, i, frac) { if (this.live && this.peers.size && i >= 0 && i < 256 && frac > 0) { const h = this.hits.get(i); this.hits.set(i, { s, v: (h && h.s === s ? h.v : 0) + frac * 1000 }); } }
  flush() { if (this.room && this.live) this.room.send(encodeState(this.host.me(), this.c)); }
  update(dt) {
    if (!this.live || !this.room) return;
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / (this.peers.size || this.c.h.length ? TUNE.sendHz : TUNE.idleSendHz); this.flush(); }
    if ((this.evT -= dt) <= 0) {
      this.evT = TUNE.eventGapSec; let e = this.evQ.shift();
      if (!e && this.hits.size) { const [i, h] = this.hits.entries().next().value; this.hits.delete(i); e = { k: EV.HIT, s: h.s, i, v: ci(h.v, 1, 1000) }; }
      if (e) this.room.emit({ n: ++this.ev, ...e });
    }
  }
}
