// Holds one seat in the public scene while a career is being played.
import { T } from './tuning.js';
import { MODE } from './link.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Net {
  constructor(client, onChange) {
    Object.assign(this, { client, onChange, link: null, room: null, want: false, joining: false, stopped: false, ticket: 0, tries: 0, status: 'off', acc: 0, lastSent: '' });
    client.onStatus(s => {
      if ((s === 'retrying' || s === 'offline' || s === 'closed') && this.room) { this.link?.detach(); this.set('lost'); }
    });
    addEventListener('online', () => this.join());
  }
  set(s) { if (s !== this.status) { this.status = s; this.onChange?.(s); } }
  attach(link) { if (this.link && this.link !== link) this.drop(); this.link = link; this.want = true; this.join(); }
  pause() { this.want = false; this.drop(); }
  stop() { this.pause(); this.link = null; }
  drop() {
    this.ticket++; clearTimeout(this.timer);
    const r = this.room; this.room = null; r?.leave();
    this.link?.detach(); this.set('off');
  }
  async join() {
    if (!this.want || this.stopped || this.joining || this.room || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const id = ++this.ticket;
    this.set('joining');
    const again = (reason, delay = 0) => {
      if (id !== this.ticket) return;
      this.room = null; this.link?.detach();
      if (FATAL.includes(reason)) { this.stopped = true; this.set('off'); return; }
      this.set('lost');
      if (this.want) this.timer = setTimeout(() => this.join(), Math.max(delay || 0, Math.min(T.maxRetryMs, T.retryMs * 2 ** this.tries++)));
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => {
          if (id !== this.ticket || !this.link) return;
          const fresh = !this.link.live;
          this.link.attach(v, this.client.playerId);
          if (fresh) { this.lastSent = ''; this.acc = T.sendEverySec; }
          this.set('live'); this.onChange?.('view');
        },
        onClose: reason => again(reason),
      });
      if (id !== this.ticket || !this.want) { room.leave(); return; }
      this.room = room; this.tries = 0;
      this.push();
    } catch (err) { again(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (id !== this.ticket && this.want && !this.room) this.timer = setTimeout(() => this.join(), 400);
    }
  }
  push() {
    const L = this.link;
    if (!this.room || !L?.live) return;
    this.acc = 0;
    const before = { n: L.n, cmd: L.cmd, inflight: L.inflight, based: L.based, queue: [...L.queue] };
    const pkt = L.packet(), key = JSON.stringify(pkt);
    if (key === this.lastSent) return;
    if (this.room.send(pkt)) { this.lastSent = key; this.waited = 0; }
    else Object.assign(L, before); // keep the command for the next try
  }
  update(dt) {
    if (!this.room || !this.link?.live) return;
    this.acc += dt;
    const L = this.link;
    if (L.inflight) { this.waited = (this.waited ?? 0) + dt; if (this.waited > 3) { this.waited = 0; this.lastSent = ''; this.push(); } }
    if (this.acc >= T.sendEverySec || ((L.queue.length && !L.inflight || !L.based) && this.acc > 0.2)) this.push();
  }
}
