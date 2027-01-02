// Link to the shared Convocation. Local play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, MAX_CMDS } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const speaker = name => String(name || 'Guest').replace(/^Guest-/, 'Speaker ').slice(0, 16);

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.host = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.queue = []; this.owed = []; this.ack = 0; this.sent = 0; this.round = 0; this.ev = 0; this.sendT = 0; this.last = ''; this.live = false;
    addEventListener('online', () => { if (this.host && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.host || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.host) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  // host: { where() -> {m,c,s}, adopt(g, seat, fresh), detach(), ping(seat, i) }
  attach(host) { this.leave(); this.host = host; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.host = null; this.joining = false;
  }
  drop(status) {
    if (this.live) this.host?.detach();
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.last = ''; this.set(status);
  }
  async join() {
    const h = this.host;
    if (!h || this.room || this.joining || this.stopped) return;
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
      const r = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) h.ping?.(seat, e.i); },
      });
      if (current()) { this.room = r; this.failures = 0; this.ev = 0; this.sync(r.view); this.flush(); }
      else if (!ended) r.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const h = this.host, g = v?.shared?.g; if (!h || !g) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    const fresh = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (fresh) {
      if (this.live) h.detach();
      this.queue = this.owed.splice(0); this.sent = 0; this.ack = confirmed; this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.last = ''; this.round = g.rd;
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    if (g.rd !== this.round) { this.queue = this.queue.filter((c, i) => i < this.sent || c[0] === 5); if (!this.sent) this.round = g.rd; }
    this.name = speaker(me.name);
    const seen = new Set(); let moved = false;
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId); if (!this.peers.has(m.seatId)) moved = true;
      this.peers.set(m.seatId, { id: m.seatId, name: speaker(m.name), m: m.state.m, c: m.state.c, s: m.state.s - 1 });
    }
    for (const id of this.peers.keys()) if (!seen.has(id)) { this.peers.delete(id); moved = true; }
    this.set('live');
    h.adopt(g, me.seatId, fresh);
    if (moved) this.onStatus(this.status);
  }
  push(cmd) { if (this.live && this.queue.length < 16) { this.queue.push(cmd.slice()); if (!this.sent) this.sendT = Math.min(this.sendT, 0.05); } }
  // An echo outlives a slow connection and does not wait for the next frame.
  echo(cmd) {
    if (!this.live) { if (this.host && this.owed.length < 4) this.owed.push(cmd.slice()); return; }
    this.push(cmd); this.flush();
  }
  flush() {
    const h = this.host; if (!this.room || !this.live || !h) return;
    const n = this.sent || Math.min(MAX_CMDS, this.queue.length);
    const w = h.where();
    const st = { m: w.m ? 1 : 0, c: w.c | 0, s: w.s | 0, r: this.round, n: this.ack + n, q: this.queue.slice(0, n) };
    const key = JSON.stringify(st);
    if (key === this.last) return;
    if (this.room.send(st)) { this.sent = n; this.last = key; }
  }
  ping(i) { if (this.live && this.room && i >= 0) this.room.emit({ n: ++this.ev, i }); }
  update(dt) {
    if (!this.live) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
  }
}
