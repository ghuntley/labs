// Connection to a live pack. The game never waits for it.
import { TUNE } from '../core/tuning.js';
import { wrapAngle, flat } from '../core/math.js';
import { MODE, encode, decode, gesture, nick } from '../core/wire.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  // on: { status, join, part, move, back, streak, bet, betEnd, gesture, finds }
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.source = null;
    this.epoch = 0; this.tries = 0; this.joining = false; this.dead = false; this.status = 'off'; this.missing = false;
    this.peers = new Map(); this.world = null; this.live = false; this.n = { h: [], d: 0, c: 0, k: 0 }; this.ev = 0; this.sendT = 0; this.evT = 0; this.backAt = 0;
    globalThis.addEventListener?.('online', () => { if (this.want && !this.room) this.join(); });
  }
  use(client) {
    this.client = client; this.missing = false;
    client.onStatus(s => {
      if (!this.want || this.dead) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      else if (s === 'closed') { this.dead = true; this.drop('off'); }
    });
    if (this.want) this.join();
  }
  unavailable() { if (!this.client) { this.missing = true; if (this.want) this.set('off'); } }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  // source() -> { scene, place, who, pos, heading, act }
  attach(source) { this.source = source; if (!this.want) { this.want = true; this.dead = false; this.tries = 0; } this.sendT = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch {} }
    this.want = this.joining = false; this.source = null; this.drop('off');
  }
  drop(s) { this.live = false; this.peers.clear(); this.world = null; this.set(s); }
  async join() {
    if (!this.want || this.room || this.joining || this.dead) return;
    if (!this.client) { this.set(this.missing ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let over = false;
    const ok = () => !over && ep === this.epoch;
    const again = (why, wait = 0) => {
      if (!ok()) return;
      over = true; this.room = null;
      if (FATAL.includes(why)) { this.dead = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(TUNE.netRetryMaxMs, TUNE.netRetryMs * 2 ** this.tries++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (ok()) this.sync(v); },
        onClose: why => again(why),
        onEvent: (e, seat) => { const p = ok() && this.live && this.peers.get(seat); if (p) this.on.gesture?.(e.k, p, [e.x / 10, p.pos[1], e.z / 10]); },
      });
      if (ok()) { this.room = h; this.tries = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!over) h.leave();
    } catch (e) { again(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.want || !v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first) {
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.world = v.shared;
      this.n = { h: [], d: me.state?.d || 0, c: me.state?.c || 0, k: me.state?.k || 0 };
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId); const q = decode(m.state);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: nick(m.seatId, m.name), buf: [], seq: -1, speed: 0, ...q, pos: [...q.pos] }); if (!first) this.on.join?.(p); }
      if (m.seq === p.seq) continue;
      p.seq = m.seq;
      if (q.scene !== p.scene || q.place !== p.place) { const moved = q.scene !== p.scene; p.buf = []; Object.assign(p, q, { pos: [...q.pos] }); if (moved) this.on.move?.(p); }
      p.buf.push({ t: v.serverMs, ...q }); if (p.buf.length > 8) p.buf.shift();
      p.act = q.act; p.who = q.who;
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(p); }
    const a = this.world, b = this.world = v.shared;
    this.on.finds?.(b.finds.filter(f => f[2] !== this.seat));
    if (first) return;
    if (b.backs > a.backs && b.backBy !== this.seat) this.on.back?.(this.peers.get(b.backBy));
    if (b.streaks > a.streaks) this.on.streak?.();
    if (b.bet.live && (!a.bet.live || a.bet.n !== b.bet.n)) this.on.bet?.(b.bet);
    if (!b.bet.live && b.bet.n && (a.bet.live || a.bet.n !== b.bet.n)) this.on.betEnd?.(b.bet.won, b.seats.find(s => s.seatId === this.seat)?.bet || 0);
  }
  now() { return this.client ? this.client.now() : Date.now(); }
  get streak() { return !!this.world && this.world.until > this.now(); }
  get canBack() { return this.live && this.peers.size > 0 && this.now() >= this.backAt; }
  // Finds remember their scene, so the last one still arrives after the finder has moved on.
  found(id, scene) { if (!this.live) return; if (this.n.f !== scene) this.n.h = []; this.n.f = scene; this.n.h = [...this.n.h.filter(h => h !== id), id].slice(-3); this.flush(); }
  deed(k = 1) { if (this.live) this.n.d += k; }
  cleared() { if (this.live) { this.n.c++; this.sendT = 0; } }
  moved() { this.sendT = 0; }
  back(ms) { if (!this.canBack) return false; this.backAt = this.now() + ms; this.n.k++; this.flush(); return true; }
  gesture(k, pos) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.6; this.room.emit(gesture(++this.ev, k, pos)); } }
  flush() { if (this.room && this.live && this.source) { const p = this.source(); if (p) this.room.send(encode(p, this.n)); } }

  update(dt) {
    if (!this.live || !this.source) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size ? TUNE.netSendHz : 1); this.flush(); }
    const at = this.now() - TUNE.netDelaySec * 1000;
    for (const p of this.peers.values()) {
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const u = B.t > A.t && flat(A.pos, B.pos) < 25 ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const pos = [0, 1, 2].map(k => A.pos[k] + (B.pos[k] - A.pos[k]) * u);
      if (dt > 0) p.speed += (Math.min(60, flat(pos, p.pos) / dt) - p.speed) * Math.min(1, dt * 8);
      p.pos = pos; p.heading = A.heading + wrapAngle(B.heading - A.heading) * u;
    }
  }
}
