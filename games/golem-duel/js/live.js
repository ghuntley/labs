// A light live layer: other knights fighting their own warden at the same time.
import { T } from './tuning.js';
import { MODE, encode, validState, news } from './wire.js';

const FINAL = ['closed', 'policy', 'replaced', 'player_changed', 'unauthorized', 'forbidden'];

export class Rivals {
  constructor(client, { change = () => {}, tell = () => {}, env = globalThis } = {}) {
    Object.assign(this, { client, change, tell, env, rivals: new Map(), epoch: 0, errors: 0, status: 'off', want: false, sentAt: -1e9, sent: '' });
    this.now = () => env.performance.now();
    client.onStatus((s) => { if (['retrying', 'offline', 'closed'].includes(s)) this.drop(s === 'closed' ? 'off' : 'away'); });
    env.addEventListener?.('offline', () => this.drop('away'));
    env.addEventListener?.('online', () => { this.sent = ''; if (!this.room) this.join(); });
  }
  set(status) { if (this.status !== status) { this.status = status; this.change(); } }
  drop(status) {
    this.connected = false; this.sent = '';
    this.rivals.clear();
    this.status = this.want ? status : 'off';
    this.change();
  }
  start() { this.want = true; this.sent = ''; this.join(); }
  stop() {
    this.want = false; this.epoch++;
    clearTimeout(this.timer);
    const room = this.room; this.room = null;
    try { room?.leave(); } catch { /* already gone */ }
    this.drop('off');
  }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (this.env.document?.hidden || this.env.navigator?.onLine === false) { this.set('away'); return; }
    clearTimeout(this.timer);
    this.joining = true;
    this.set('joining');
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null;
      if (FINAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('away');
      const wait = Math.min(T.retryMaxMs, T.retryBaseMs * 2 ** this.errors++) + Math.random() * 300;
      this.timer = setTimeout(() => this.join(), Math.max(wait, after || 0));
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: (v) => { if (current()) this.receive(v); },
        onClose: (reason) => retry(reason),
      });
      if (current()) { this.room = room; this.errors = 0; if (room.view && !this.connected) this.receive(room.view); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally { this.joining = false; if (epoch !== this.epoch) this.join(); }
  }
  receive({ members }) {
    if (this.env.navigator?.onLine === false) return;
    const online = members.filter((m) => m.online);
    const self = online.find((m) => m.playerId === this.client.playerId);
    if (!self) { this.drop('away'); return; }
    if (!this.connected) { this.connected = true; this.sent = ''; }
    this.status = 'live';
    const now = this.now();
    for (const id of this.rivals.keys()) if (!online.some((m) => m.seatId === id)) this.rivals.delete(id);
    for (const m of online) {
      if (m === self || !validState(m.state)) continue;
      const r = this.rivals.get(m.seatId);
      if (r && r.seq === m.seq) continue;
      // The first sample of a rival is only a baseline.
      const what = r ? news(r.state, m.state) : null;
      const next = { seat: m.seatId, name: String(m.name ?? 'Rival').slice(0, 40), seq: m.seq, state: m.state, at: now };
      this.rivals.set(m.seatId, next);
      if (what) this.tell(what, next);
    }
    this.change();
  }
  list() {
    const now = this.now();
    return [...this.rivals.values()].filter((r) => now - r.at < T.rivalStaleMs);
  }
  send(n, attempt, assisted, force = false) {
    if (!this.connected || !this.room || n.state === 'menu') return;
    const now = this.now();
    if (!force && now - this.sentAt < T.sendEveryMs) return;
    const s = encode(n, attempt, assisted);
    const key = `${s.r},${s.s},${s.h},${s.p},${s.k},${s.a},${s.s ? 0 : Math.floor(s.t / 1000)}`;
    if (key === this.sent && now - this.sentAt < T.keepAliveMs) return;
    if (this.room.send(s)) { this.sent = key; this.sentAt = now; }
  }
}
