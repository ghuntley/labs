// Connects a session to the realtime hub. Local play never waits for it.
import { EMOTES } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'unknown_mode', 'not_found'];
const label = n => String(n || 'Friend').replace(/^Guest-/, 'Friend ').slice(0, 16);

export class Link {
  constructor(onStatus = () => {}) {
    Object.assign(this, { onStatus, client: null, room: null, s: null, epoch: 0, fails: 0, joining: false, stopped: false, status: 'off', ev: 0, unavailable: false });
    addEventListener('online', () => this.join());
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(st => {
      if (!this.s || this.stopped) return;
      if (st === 'retrying' || st === 'offline') this.drop('retrying');
      if (st === 'closed') { this.stopped = true; this.drop('off'); }
    });
    this.join();
  }
  offline() { if (!this.client) { this.unavailable = true; this.set('off'); } }
  set(st) { if (st !== this.status) { this.status = st; this.onStatus(st); } }
  attach(s) { if (this.s === s) return; this.leave(); this.s = s; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    if (r) try { r.leave({ flush: true }); } catch { /* gone */ }
    this.drop('off'); this.s = null; this.joining = false;
  }
  drop(st) { this.roomId = null; if (this.s?.live) this.s.goOffline(); this.set(st); }
  async join() {
    if (!this.s || this.room || this.joining || this.stopped) return;
    if (!this.client) return this.set(this.unavailable ? 'off' : 'connecting');
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; return this.drop('off'); }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(30000, 1500 * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.s.mode, { onView: v => { if (cur()) this.sync(v); }, onClose: retry, onEvent: (e, seat) => { if (cur()) this.heard(e, seat); } });
      if (cur()) { this.room = h; this.fails = 0; this.ev = Date.now() % 1e8; this.sync(h.view); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const s = this.s; if (!s || !v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    if (!s.live || this.roomId !== v.roomId || s.seat !== me.seatId) { this.roomId = v.roomId; s.now = this.client.now(); s.goLive(me.seatId, v.shared, me.state); }
    this.set('live');
    s.sync(v.shared, v.members.filter(m => m !== me && m.online).map(m => ({ seatId: m.seatId, name: label(m.name), seq: m.seq, state: m.state })), v.serverMs || this.client.now(), me.state);
  }
  update(dt) { this.s?.update(dt, this.client?.now?.() || 0, st => (this.room ? this.room.send(st) : false)); }
  emote(k) { if (!this.room || !this.s?.live) return false; this.room.emit({ n: ++this.ev, k }); return true; }
  heard(e, seat) { const p = this.s?.peers.get(seat); if (p && EMOTES[e.k]) this.s.on.emote?.(p, EMOTES[e.k], e.k); }
}
