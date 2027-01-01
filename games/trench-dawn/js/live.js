// Background attachment to the live line. The watch never waits for it.
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];

export class Live {
  constructor() { this.client = null; this.room = null; this.link = null; this.epoch = 0; this.errors = 0; this.want = false; this.sentAt = 0; this.lastN = -1; }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.want) this.join();
  }
  get status() {
    if (this.link?.live) return (this.link.map.left?.live || this.link.map.right?.live) ? 'live' : 'open';
    return this.client && this.want && !this.stopped && navigator.onLine !== false ? 'joining' : 'offline';
  }
  get humans() { return this.link?.live ? this.link.live.world.posts.filter(p => p.on).length : 1; }

  start(link) { this.stop(); this.link = link; this.want = true; this.stopped = false; this.errors = 0; this.join(); }
  stop() { this.want = false; this.drop(); this.link = null; }
  suspend() { this.drop(); }
  resume() { if (this.want) this.join(); }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    try { r?.leave({ flush: true }); } catch {}
    this.link?.detach();
  }
  lost() { this.link?.detach(); }

  async join() {
    if (!this.want || !this.client || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch; let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 800 * 2 ** this.errors++) + Math.random() * 400));
    };
    try {
      const room = await this.client.joinLive('line-v1', {
        onView: v => { if (current()) this.view(v); },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.send(true); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.want && !this.room) this.timer = setTimeout(() => this.join(), 400);
    }
  }

  view(v) {
    const link = this.link, world = v.shared;
    if (!link || !world) return;
    const self = v.members.find(m => m.playerId === this.client.playerId && m.online);
    if (!self) return this.lost();
    if (!link.live || link.live.seat !== self.seatId) {
      link.attach(world, self.seatId);
      link.live.now = () => this.client.now();
      // After a resume the hub still remembers this seat's counter.
      if (self.state) { link.liveOut.n = self.state.n; link.liveOut.q = []; }
      this.lastN = -1; this.sentAt = 0;
    } else link.update(world);
  }

  send(force = false) {
    const link = this.link;
    if (!this.room || !link?.live) return;
    const now = performance.now(), fresh = link.liveOut.n !== this.lastN;
    if (!force && now - this.sentAt < (fresh ? 150 : 1000)) return;
    const s = link.liveState();
    if (this.room.send(s)) { this.sentAt = now; this.lastN = s.n; }
  }
}
