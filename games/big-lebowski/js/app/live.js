// Link to a live world. Play never waits on the network.
// A session supplies: mode, state() -> wire state, on: { view(v, first), world(w, prev), event(e, seat), status(s), reset(myState) }.
import { T } from '../core/tuning.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor() {
    this.client = null; this.room = null; this.s = null; this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false;
    this.status = 'off'; this.live = false; this.world = null; this.view = null; this.sendT = 0; this.ev = 0; this.seat = 0;
    globalThis.addEventListener?.('online', () => { if (this.s && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.s || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.s) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.s?.on?.status?.(s); } }
  attach(session) {
    if (this.s && this.s !== session) this.leave();
    if (!this.s) { this.s = session; this.stopped = false; this.failures = 0; }
    this.join(); this.sendT = 0;
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.joining = false; this.drop('off'); this.s = null;
  }
  drop(status) { this.live = false; this.world = null; this.view = null; this.set(status); }
  async join() {
    if (!this.s || this.room || this.joining || this.stopped) return;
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
      const h = await this.client.joinLive(this.s.mode, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) this.s.on?.event?.(e, seat); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.s) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId, on = this.s.on || {};
    if (first) { this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.world = v.shared; on.reset?.(me.state); }
    const prev = this.world; this.world = v.shared; this.view = v;
    this.set('live');
    on.view?.(v, first, v.members.filter(m => m !== me && m.online && m.state));
    if (v.shared) on.world?.(v.shared, first ? null : prev);
  }
  now() { return this.client ? this.client.now() : Date.now(); }
  flush() { if (this.room && this.live && this.s) { const st = this.s.state(); if (st) this.room.send(st); } }
  emit(e) { if (this.room && this.live) this.room.emit({ n: ++this.ev, ...e }); }
  update(dt) {
    if (!this.live || !this.s) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.s.hz?.() || T.sendHz); this.flush(); }
  }
}
