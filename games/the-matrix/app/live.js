// Connects a session to the realtime hub. Play never waits on it.
import { EMOTES } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const callsign = n => 'Op-' + String(n || 'Guest').replace(/^Guest-/, '').slice(0, 4);

export class Live {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.s = null; this.epoch = 0; this.fails = 0; this.status = 'off'; this.ev = 0;
    addEventListener('online', () => { if (this.s && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(st => {
      if (!this.s || this.stopped) return;
      if (st === 'retrying' || st === 'offline') this.drop('retrying');
      if (st === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.s) this.join();
  }
  set(st) { if (st !== this.status) { this.status = st; this.on.status?.(st); } }
  attach(s) { if (this.s === s && (this.room || this.joining)) return; this.leave(); this.s = s; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; if (r) try { r.leave(); } catch { /* gone */ }
    this.drop('off'); this.s = null; this.joining = false;
  }
  drop(st) { if (this.s?.live) this.s.goOffline(); this.set(st); }
  async join() {
    if (!this.s || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(20000, 1500 * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.s.mode, {
        onView: v => { if (cur()) this.view(v); },
        onClose: why => retry(why),
        onEvent: (e, seat) => { if (cur() && EMOTES[e.k] !== undefined) this.on.emote?.(this.s.name(seat), EMOTES[e.k], seat); },
      });
      if (cur()) { this.room = h; this.fails = 0; this.ev = 0; this.view(h.view); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  view(v) {
    const me = v?.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me || !v.shared || !this.s) return;
    if (!this.s.live || this.s.seat !== me.seatId) { this.s.goLive(me.seatId, v.shared, me.state); this.s.now = v.serverMs; }
    this.set('live');
    if (me.state) this.s.out.ack = me.state.n;
    this.s.sync(v.shared, v.members.filter(m => m !== me && m.online).map(m => ({ seatId: m.seatId, name: callsign(m.name), seq: m.seq, state: m.state })), v.serverMs);
  }
  update(dt, s) { if (s) s.update(dt, s.live && this.client ? this.client.now() : 0, st => this.room?.send(st)); }
  emote(k) { if (this.s?.live && this.room) { this.room.emit({ n: ++this.ev, k }); return true; } return false; }
}
