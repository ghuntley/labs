// Share Skyspine's centimetre / milliphase wire format and wrap-aware pose
// interpolator. In Gapshift air is height above tarmac, including the ramps.
import { Peer, encode } from '../../skyspine/js/net.js';
export { encode, decode, interpolate } from '../../skyspine/js/net.js';

export class Field {
  constructor(client) {
    this.client = client;
    this.board = client.board('score-v1');
    this.peers = new Map();
    this.epoch = this.attempt = 0;
    client.onStatus(status => {
      if (['retrying', 'offline', 'closed'].includes(status)) this.clear();
    });
    window.addEventListener('offline', () => this.clear());
    window.addEventListener('online', () => this.join());
  }
  clear() { this.online = false; this.peers.clear(); }
  receive(view) {
    const members = view.members.filter(m => m.online);
    if (!members.some(m => m.playerId === this.client.playerId)) return this.clear();
    this.online = true;
    const now = performance.now();
    for (const [seat] of this.peers) if (!members.some(m => m.seatId === seat)) this.peers.delete(seat);
    for (const m of members) {
      if (m.playerId === this.client.playerId) continue;
      if (!this.peers.has(m.seatId)) this.peers.set(m.seatId, new Peer(m.name, (m.seatId - 1) % 7));
      this.peers.get(m.seatId).push(m, now);
    }
  }
  sample(now) { return [...this.peers.values()].map(p => p.sample(now)).filter(Boolean); }
  play() { this.active = true; this.join(); }
  leave() {
    this.active = false;
    this.epoch++;
    this.clear();
    clearTimeout(this.timer);
    this.room?.leave();
    this.room = null;
  }
  send(r, run) { if (this.online) this.room?.send(encode(r, run)); }
  async join() {
    if (!this.active || this.stopped || this.joining || this.room || document.hidden || !navigator.onLine) return;
    this.joining = true;
    clearTimeout(this.timer);
    const epoch = this.epoch;
    let closed = false;
    const valid = () => !closed && epoch === this.epoch;
    const retry = (code, after = 0) => {
      if (!valid()) return;
      closed = true;
      this.clear();
      this.room = null;
      if (['policy', 'player_changed', 'closed', 'unauthorized', 'forbidden', 'replaced'].includes(code)) {
        this.stopped = true;
        return;
      }
      const delay = Math.min(15000, 750 * 2 ** this.attempt++ + Math.random() * 350);
      this.timer = setTimeout(() => this.join(), Math.max(after, delay));
    };
    try {
      const room = await this.client.joinLive('convoy-v1', {
        onView: view => { if (valid()) this.receive(view); }, onClose: reason => retry(reason),
      });
      if (valid()) { this.room = room; this.attempt = 0; }
      else if (!closed) room.leave();
    } catch (err) { retry(err.code, err.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch) this.join();
    }
  }
}
