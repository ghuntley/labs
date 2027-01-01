import { T } from './tuning.js';
import { MODE } from './link.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

// Keeps one seat in the public valley while a summer is being played.
export class Net {
  constructor(client, onChange) {
    this.client = client;
    this.onChange = onChange;
    this.link = null;
    this.room = null;
    this.want = false;
    this.joining = false;
    this.stopped = false;
    this.ticket = 0;
    this.tries = 0;
    this.status = 'off';
    this.acc = 0;
    client.onStatus(s => {
      if ((s === 'retrying' || s === 'offline' || s === 'closed') && this.room) { this.link?.detach(); this.set('lost'); }
    });
    window.addEventListener('online', () => this.join());
  }
  set(s) { if (this.status !== s) { this.status = s; this.onChange?.(s); } }
  get live() { return this.status === 'live'; }

  attach(link) {
    if (this.link && this.link !== link) { this.drop(); }
    this.link = link;
    this.want = true;
    this.join();
  }
  pause() { this.want = false; this.drop(); }
  resume() { if (this.link) { this.want = true; this.join(); } }
  stop() { this.pause(); this.link = null; }
  drop() {
    this.ticket++;
    clearTimeout(this.timer);
    const r = this.room;
    this.room = null;
    r?.leave();
    this.link?.detach();
    this.set('off');
  }
  async join() {
    if (!this.want || this.stopped || this.joining || this.room || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const id = ++this.ticket;
    this.set('joining');
    const again = (reason, delay = 0) => {
      if (id !== this.ticket) return;
      this.room = null;
      this.link?.detach();
      if (FATAL.includes(reason)) { this.stopped = true; this.set('off'); return; }
      this.set('lost');
      if (this.want) this.timer = setTimeout(() => this.join(), Math.max(delay || 0, Math.min(T.maxRetryMs, T.retryMs * 2 ** this.tries++)));
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => {
          if (id !== this.ticket || !this.link) return;
          this.link.apply(v, this.client.playerId);
          this.set('live');
          this.onChange?.('view');
        },
        onClose: reason => again(reason),
      });
      if (id !== this.ticket || !this.want) { room.leave(); return; }
      this.room = room;
      this.tries = 0;
      this.push();
    } catch (err) {
      again(err?.code, err?.retryAfterMs);
    } finally {
      this.joining = false;
      if (id !== this.ticket && this.want && !this.room) this.timer = setTimeout(() => this.join(), 300);
    }
  }
  push() {
    if (!this.room || !this.link) return;
    this.acc = 0;
    this.room.send(this.link.packet());
  }
  update(dt) {
    if (!this.link) return;
    this.link.update(dt);
    this.acc += dt;
    if (this.acc >= T.sendEverySec || (this.link.outbox.length && !this.link.inflight && this.acc > 0.15)) this.push();
  }
}
