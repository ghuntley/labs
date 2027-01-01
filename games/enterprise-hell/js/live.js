// Keeps a career connected to coworkers: computer ones at once, live ones as soon as somebody else is in.
import { Crew, LocalOffice, callsign } from './crew.js';
import { OP } from './office.js';

export const MODE = 'office-v1';
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];

export class Session {
  constructor() { this.client = null; this.room = null; this.epoch = 0; this.fails = 0; this.active = false; this.live = null; this.local = null; this.w = null; this.others = 0; this.sendT = 0; this.names = new Map(); }
  setClient(c) {
    if (this.client) return; this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.fails = 0; this.join(); });
    this.join();
  }
  get crew() { return this.live ?? this.local?.crew ?? null; }
  get status() { if (!this.w) return 'off'; if (this.live) return 'live'; if (this.room && this.connected) return 'open'; return this.active && this.client && !this.dead && navigator.onLine ? 'joining' : 'offline'; }
  start(w, online = true) {
    this.halt(); this.w = w; this.dead = false; this.fails = 0;
    this.local = new LocalOffice(w, (w.s.seed % 997) + 1);
    this.active = online; if (online) this.join();
  }
  stop() { this.pause(); this.crew?.detach(); this.local = this.live = this.w = null; }
  pause() { this.want = this.active || this.want; this.active = false; this.drop(); this.toLocal(); }
  resume() { if (this.w && this.want) { this.want = false; this.active = true; this.fails = 0; clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), Math.max(0, 4000 - (Date.now() - (this.leftAt ?? 0)))); } }
  halt() { this.want = false; this.stop(); }
  drop() { this.epoch++; clearTimeout(this.timer); const r = this.room; if (r) this.leftAt = Date.now(); this.room = null; this.connected = false; this.others = 0; try { r?.leave(); } catch { /* gone */ } }
  toLocal() {
    if (!this.live) return;
    const ask = this.live.asking; this.live.detach(); this.live = null;
    if (this.w && this.local) { this.w.ext = this.local.crew; this.w.peers = []; if (ask >= 0) { this.local.crew.pendingAsk = ask; this.local.crew.op(OP.ask, ask); } }
  }
  lost() { this.connected = false; this.others = 0; this.toLocal(); }
  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.dead || document.hidden) return;
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let over = false; const ok = () => !over && ep === this.epoch;
    const retry = (why, after = 0) => {
      if (!ok()) return; over = true; this.room = null; this.lost();
      if (FATAL.includes(why)) { this.dead = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(20000, 1000 * 2 ** this.fails++)) + Math.random() * 400);
    };
    try {
      let first = null, ready = false;
      const room = await this.client.joinLive(MODE, { onView: v => { if (!ok()) return; if (ready) this.view(v); else first = v; }, onClose: r => retry(r) });
      if (ok()) { this.room = room; this.fails = 0; this.carry = 0; ready = true; this.view(first ?? room.view); } else if (!over) room.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { this.joining = false; if (ep !== this.epoch && this.active && !this.room) this.timer = setTimeout(() => this.join(), 500); }
  }
  view(v) {
    if (!v?.shared || !this.active || !this.w) return;
    const on = v.members.filter(m => m.online), me = on.find(m => m.playerId === this.client.playerId);
    if (!me) return this.lost();
    const others = on.filter(m => m !== me);
    this.connected = true; this.others = others.length;
    if (me.state) for (const o of me.state.o) this.carry = Math.max(this.carry, o[0]);
    if (!others.length) { if (this.live) { this.carry = Math.max(this.carry, this.live.seq); this.toLocal(); } return; }
    if (!this.live) {
      const ask = this.local.crew.asking; this.local.crew.detach();
      if (ask >= 0) { this.local.crew.op(OP.unask, 0); this.local.crew.pendingAsk = undefined; this.local.sync(); }
      this.live = new Crew(this.w, { now: () => this.client.now() }); this.live.me = me.seatId;
      this.live.seq = Math.max(this.carry, v.shared.rows.find(r => r.id === me.seatId)?.ack ?? 0);
      if (ask >= 0) { this.live.pendingAsk = ask; this.live.op(OP.ask, ask); }
      this.live.urgent = true; this.w.ev('liveOn', { n: others.length });
    }
    const c = this.live;
    for (const id of [...c.peers.keys()]) if (!others.some(m => m.seatId === id)) c.peers.delete(id);
    for (const m of others) if (m.state) { const p = c.peer(m.seatId, callsign(m.playerId), m.state); p.guest = m.name; }
    c.apply(v.shared);
  }
  step(dt) {
    if (!this.w) return;
    if (this.live) {
      this.live.step(dt); this.sendT -= dt;
      if (this.room && (this.sendT <= 0 || (this.live.urgent && this.sendT < 0.05))) { this.room.send(this.live.encode()); this.sendT = 0.12; this.live.urgent = false; this.carry = this.live.seq; }
    } else this.local?.step(dt);
  }
}
