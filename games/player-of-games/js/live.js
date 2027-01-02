// The live Azad table. A local game runs at once; the hub's table takes over when another player arrives.
import { T } from '../core/tuning.js';
import { MODE } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const guestName = n => String(n || 'Guest').replace(/^Guest-/, 'Guest ').slice(0, 16);

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.host = null; this.epoch = 0; this.failures = 0; this.status = 'off'; this.doc = 0; this.left = 0;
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
  /** host: { adopt(world, seat, names, fresh), release(), salute(seat, i) } */
  attach(host, doc = 0) { this.leave(); this.host = host; this.doc = doc; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* gone */ } }
    this.settle(false); this.live = false; this.seated = false; this.host = null; this.joining = false; this.set('off');
  }
  drop(status) { const was = this.seated; this.settle(false); this.live = false; this.seated = false; this.set(status); if (was) this.host?.release(); }
  async join() {
    const host = this.host;
    if (!host || this.room || this.joining || this.stopped) return;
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
      const r = await this.client.joinLive(MODE, { onView: v => { if (cur()) this.sync(v); }, onClose: why => retry(why), onEvent: (e, seat) => { if (cur()) host.salute?.(seat, e.s); } });
      if (cur()) { this.room = r; this.failures = 0; this.live = false; this.sync(r.view); this.hello(); } else if (!ended) r.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  hello() { if (this.room && this.live && !this.inflight) this.room.send({ g: 0, n: this.n, d: this.doc, q: [0, 0, 0, 0] }); }
  sync(v) {
    if (!this.host || !v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    let fresh = false;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      this.settle(false); this.live = true; fresh = true; this.seat = me.seatId; this.roomId = v.roomId; this.n = me.state?.n ?? 0; this.ev = Math.floor(Date.now() / 1000) % 1e8; this.g = -1;
      if (!me.state) this.hello();
    }
    this.people = v.members.filter(m => m.online).length;
    this.names = new Map(v.members.map(m => [m.seatId, guestName(m.name)]));
    const w = v.shared; this.set(w.on === 1 ? 'live' : 'waiting');
    if (w.on !== 1 || !w.b) { if (this.seated) { this.seated = false; this.settle(false); this.host.release(); } return; }
    this.left = w.left; this.rest = w.rest;
    const ack = w.ack.find(a => a[0] === this.seat);
    if (this.inflight && ((ack && ack[1] >= this.n) || (me.state?.n ?? 0) >= this.n)) this.settle(!!ack && ack[1] === this.n && ack[2] === 1);
    if (w.g !== this.g) { this.g = w.g; fresh = true; }
    this.seated = true; this.world = w;
    this.host.adopt(w, this.seat, this.names, fresh);
  }
  settle(ok) { const f = this.inflight; this.inflight = null; clearTimeout(this.resend); f?.done(ok); }
  send(cmd) {
    if (!this.room || !this.seated || this.inflight) return Promise.resolve(false);
    const st = { g: this.g, n: this.n + 1, d: this.doc, q: [0, 1, 2, 3].map(i => Math.max(0, Math.round(cmd[i] || 0))) };
    return new Promise(done => {
      this.n = st.n; this.inflight = { st, done, tries: 0 };
      const go = () => { if (!this.inflight || this.inflight.st !== st) return; if (++this.inflight.tries > 5) { this.leaveAndRejoin(); return; } this.room?.send(st); this.resend = setTimeout(go, T.resendS * 1000); };
      go();
    });
  }
  leaveAndRejoin() { const h = this.host, d = this.doc; this.leave(); h?.release(); if (h) this.attach(h, d); }
  salute(i) { if (this.room && this.live) this.room.emit({ n: ++this.ev, s: i }); }
}
