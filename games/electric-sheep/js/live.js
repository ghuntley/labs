// Connection to the shared room. Play never waits for it.
import { MODE, blankState } from '../core/net.js';
import { T } from '../core/tuning.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const CALLSIGNS = ['Marlowe', 'Vance', 'Archer', 'Spade', 'Wolfe', 'Hammer', 'Quill', 'Sable', 'Rook', 'Flint', 'Wren', 'Ash'];
// Guests get a callsign; chosen names are kept.
export const peerName = (n, seat = 0) => { n = String(n || ''); return !n || /^Guest/.test(n) ? `Hunter ${CALLSIGNS[seat % CALLSIGNS.length]}` : n.slice(0, 16); };

export class Link {
  constructor(on = {}) {
    Object.assign(this, { on, client: null, room: null, want: false, epoch: 0, failures: 0, joining: false, stopped: false, status: 'off', peers: new Map(), world: null, seat: 0, ev: 0, sendT: 0, last: '' });
    this.state = blankState();
    globalThis.addEventListener?.('online', () => { if (this.want && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.want || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach() { if (this.want) return; this.want = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer); this.want = false; this.joining = false;
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* gone */ } }
    this.drop('off');
  }
  drop(s) { const was = this.live; this.live = false; this.peers.clear(); this.world = null; this.last = ''; this.set(s); if (was) { this.on.peers?.(this.peers); this.on.drop?.(); } }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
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
      const hd = await this.client.joinLive(MODE, { onView: v => cur() && this.sync(v), onClose: r => retry(r), onEvent: (e, seat) => cur() && this.on.event?.(e.k, seat) });
      if (cur()) { this.room = hd; this.failures = 0; this.ev = 0; this.sync(hd.view); this.flush(true); } else if (!ended) hd.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me) return;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) { this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.last = ''; this.sendT = 0; }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) { if (m === me || !m.online) continue; seen.add(m.seatId); this.peers.set(m.seatId, { id: m.seatId, name: peerName(m.name, m.seatId), ...(m.state || blankState()) }); }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.world = v.shared || null;
    this.on.peers?.(this.peers); if (this.world) this.on.world?.(this.world);
  }
  now() { return this.client?.now?.() ?? Date.now(); }
  flush(force) {
    if (!this.room || !this.live) return;
    const s = JSON.stringify(this.state); if (!force && s === this.last) return;
    if (this.room.send({ ...this.state })) this.last = s;
  }
  emit(k) { if (this.room && this.live) this.room.emit({ n: ++this.ev, k }); }
  update(dt) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); } }
}
