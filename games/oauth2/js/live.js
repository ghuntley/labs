// Connection to the live plaza. Play never waits for it.
import { PLAZA } from './plaza.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];
export const MODE = 'plaza-v1';

export class Live {
  constructor() {
    this.client = null; this.room = null; this.plaza = null;
    this.epoch = 0; this.errors = 0; this.humans = 0;
    this.want = this.joining = this.stopped = this.up = false;
  }
  setClient(c) {
    if (this.client || !c) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    this.join();
  }
  get status() {
    if (!this.want) return 'solo';
    if (this.up) return this.plaza?.mode === 'live' ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine ? 'joining' : 'offline';
  }
  attach(plaza) { this.plaza = plaza; this.want = true; this.stopped = false; this.errors = 0; this.join(); }
  detach() {
    this.want = false;
    this.drop();
    this.plaza = null;
  }
  // Leaving the seat for a pause keeps the wish to play online.
  suspend() { this.drop(); if (this.plaza?.mode === 'live') this.plaza.goLocal(); }
  resume() { if (this.want) this.join(); }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; this.up = false; this.humans = 0; this.view = null;
    try { r?.leave(); } catch {}
  }
  lost() {
    this.up = false; this.humans = 0;
    if (this.plaza?.mode === 'live') this.plaza.goLocal();
  }
  async join() {
    if (!this.want || !this.client || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false, early = null;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      // Admission is limited to ten a minute, so back off gently.
      const wait = Math.max(after || 0, Math.min(30000, 1500 * 2 ** this.errors++) + Math.random() * 500);
      this.timer = setTimeout(() => this.join(), wait);
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (this.room) this.onView(v); else early = v; },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.beat = 0; this.onView(early ?? room.view); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.want && !this.room) this.timer = setTimeout(() => this.join(), 400);
    }
  }
  onView(v) {
    const P = this.plaza;
    if (!v?.shared || !P || !this.room) return;
    const online = v.members.filter(m => m.online);
    const self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.lost();
    this.up = true; this.view = v; this.humans = online.length; this.seat = self.seatId;
    if (P.world.over) return;
    if (P.mode !== 'live' && this.humans > 1) {
      const room = this.room;
      P.goLive(v.shared, self.seatId, () => this.client.now(), st => room.send(st));
    }
    if (P.mode === 'live') P.receive(v, self.seatId);
  }
  update(dt) {
    const P = this.plaza;
    if (!P || !this.room || !this.up) return;
    if (P.mode === 'live') {
      P.aloneT = this.humans > 1 ? 0 : P.aloneT + dt;
      if (P.aloneT > PLAZA.aloneGraceSec) P.goLocal();
    }
  }
}
