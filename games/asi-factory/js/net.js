import { F } from './tuning.js';
import { MODE } from './concord.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

// Holds one seat in the public Concord while the player is in a run.
export class Net {
  constructor(onChange = () => {}) { Object.assign(this, { onChange, client: null, link: null, room: null, want: false, joining: false, stopped: false, ticket: 0, tries: 0, status: 'off', acc: 0 }); }
  use(client) {
    this.client = client;
    client.onStatus(s => {
      if ((s === 'retrying' || s === 'offline' || s === 'closed') && this.room) { this.link?.detach(); this.set('lost'); }
    });
    globalThis.addEventListener?.('online', () => this.join());
    this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onChange(s); } }
  attach(link) { if (this.link !== link) this.drop(); this.link = link; this.want = true; this.join(); }
  pause() { this.want = false; this.drop(); }
  resume() { if (this.link) { this.want = true; this.join(); } }
  stop() { this.pause(); this.link = null; }
  drop() {
    this.ticket++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    try { r?.leave(); } catch { /* already gone */ }
    this.link?.detach(); this.set('off');
  }
  retry(reason, delay, id) {
    if (id !== this.ticket) return;
    this.room = null; this.link?.detach();
    if (FATAL.includes(reason)) { this.stopped = true; this.set('off'); return; }
    this.set('lost');
    if (this.want) this.timer = setTimeout(() => this.join(), Math.max(delay || 0, Math.min(F.maxRetryMs, F.retryMs * 2 ** this.tries++)));
  }
  async join() {
    if (!this.client || !this.want || this.stopped || this.joining || this.room || globalThis.document?.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const id = ++this.ticket;
    this.set('joining');
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (id !== this.ticket || !this.link) return; this.link.apply(v, this.client.playerId); this.set('live'); },
        onClose: reason => this.retry(reason, 0, id),
      });
      if (id !== this.ticket || !this.want) { room.leave(); return; }
      this.room = room; this.tries = 0; this.push();
    } catch (err) { this.retry(err?.code, err?.retryAfterMs, id); }
    finally {
      this.joining = false;
      if (id !== this.ticket && this.want && !this.room) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 400); }
    }
  }
  push() { if (!this.room || !this.link?.live) return; this.acc = 0; if (this.room.send(this.link.packet())) this.link.urgent = false; }
  update(dt) {
    if (!this.room) return;
    this.acc += dt;
    if (this.acc >= F.sendEverySec || (this.link.urgent && this.acc > 0.12)) this.push();
  }
}
