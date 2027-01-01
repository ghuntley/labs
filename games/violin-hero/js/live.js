// Connection to the live quartet. Local play never waits for it.
import { T } from './tuning.js';

export const MODE = 'quartet-v1';
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.ens = null;
    this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false; this.status = 'off'; this.sendT = 0; this.missing = false;
    addEventListener('online', () => { if (this.ens && !this.room) { this.fails = 0; this.join(); } });
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.ens || this.stopped) return;
      if ((s === 'retrying' || s === 'offline') && this.room) { this.ens.detach(); this.set('retrying'); }
      if (s === 'closed') { this.stopped = true; this.room = null; this.ens.detach(); this.set('offline'); }
    });
    if (this.ens) this.join();
  }
  unavailable() { this.missing = true; if (this.ens) this.set('offline'); }
  attach(ens) { this.leave(); this.ens = ens; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    if (r) { try { r.leave(); } catch { /* gone */ } }
    this.ens?.detach(); this.ens = null; this.joining = false; this.set('off');
  }
  async join() {
    const ens = this.ens;
    if (!ens || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.missing ? 'offline' : 'connecting'); if (!this.missing) { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.ens && !this.client) this.set('offline'); }, 4000); } return; }
    clearTimeout(this.timer);
    this.joining = true;
    const ep = this.epoch; let ended = false, early = null;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null; ens.detach();
      if (FATAL.includes(reason)) { this.stopped = true; this.set('offline'); return; }
      this.set('retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (this.room) this.sync(v); else early = v; },
        onClose: reason => retry(reason),
      });
      if (current()) { this.room = h; this.fails = 0; this.sync(early || h.view); this.sendT = 0; }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const ens = this.ens; if (!ens || !v) return;
    const skew = ens.now() - this.client.now();
    // Keep one mapping so that jitter in the estimate never nudges the music.
    if (this.skew === undefined || Math.abs(skew - this.skew) > 250) this.skew = skew;
    const k = this.skew;
    ens.adopt(v, this.client.playerId, ms => ms + k);
    this.set(ens.peers.size ? 'live' : 'open');
  }
  update(dt, engine) {
    if (!this.room || !this.ens?.live || !engine) return;
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = 1 / T.sendHz;
    if (this.ens.w.done) return;
    this.room.send(this.ens.outgoing(engine));
  }
}
