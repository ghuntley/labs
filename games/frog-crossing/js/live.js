import { T } from './tuning.js';

export function packet(game) {
  return game.snapshot();
}

export function blendPeer(prev, next, dt) {
  if (!prev || !next) return next || prev;
  const k = 1 - Math.exp(-dt / T.peerBlendSec);
  return {
    ...next,
    x: prev.x + (next.x - prev.x) * k,
    y: prev.y + (next.y - prev.y) * k,
  };
}

export class Rally {
  constructor(client, render) {
    this.client = client;
    this.render = render;
    this.peers = new Map();
    this.epoch = this.attempts = 0;
    this.stop = client.onStatus(s => {
      if (['retrying', 'offline', 'closed'].includes(s)) this.clear();
    });
    window.addEventListener('online', this.join);
    window.addEventListener('offline', this.clear);
  }
  clear = () => {
    this.peers.clear();
    this.render(false, this.peers, null);
  };
  get wanted() { return this.active && !document.hidden && navigator.onLine && !this.blocked; }
  retry({ code, retryAfterMs = 0 }) {
    if (['closed', 'forbidden', 'unauthorized', 'policy', 'player_changed', 'replaced'].includes(code)) this.blocked = true;
    if (!this.wanted) return;
    const delay = Math.min(T.retryLimitMs, T.retryMs * 2 ** this.attempts++);
    clearTimeout(this.timer);
    this.timer = setTimeout(this.join, Math.max(retryAfterMs, delay));
  }
  join = async () => {
    if (!this.wanted || this.joining || this.room) return;
    this.joining = true;
    clearTimeout(this.timer);
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    try {
      const room = await this.client.joinLive('rally-v1', {
        onView: view => {
          if (!current() || !this.wanted) return;
          const me = view.members.find(m => m.online && m.playerId === this.client.playerId);
          if (!me) return this.clear();
          const next = new Map();
          for (const m of view.members) {
            if (!m.online || m.playerId === this.client.playerId || !m.state) continue;
            const prev = this.peers.get(m.seatId);
            next.set(m.seatId, { name: m.name, seatId: m.seatId, state: blendPeer(prev?.state, m.state, 0.1) });
          }
          this.peers = next;
          this.render(true, this.peers, view);
        },
        onClose: reason => {
          if (!current()) return;
          closed = true;
          this.room = null;
          this.clear();
          if (reason !== 'left') this.retry({ code: reason });
        },
      });
      if (current() && this.wanted) {
        this.room = room;
        this.attempts = 0;
      } else if (!closed) room.leave();
    } catch (error) {
      if (current()) { closed = true; this.clear(); this.retry(error); }
    } finally {
      this.joining = false;
      if (epoch !== this.epoch) this.join();
    }
  };
  play() { this.active = true; this.join(); }
  send(game) { this.room?.send(packet(game)); }
  leave() {
    this.active = false;
    this.epoch++;
    clearTimeout(this.timer);
    this.clear();
    this.room?.leave();
    this.room = null;
  }
  close() {
    this.leave();
    this.stop();
    this.client.close();
    window.removeEventListener('online', this.join);
    window.removeEventListener('offline', this.clear);
  }
}
