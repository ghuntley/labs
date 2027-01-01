// Background link between a Race and the live Circle. Racing never waits on it.
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];

export class Live {
  constructor() {
    this.client = null; this.room = null; this.race = null; this.epoch = 0; this.errors = 0; this.want = false; this.sentAt = 0; this.emotes = 0; this.offset = 0;
    addEventListener('online', () => { this.errors = 0; this.join(); });
  }
  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    if (this.want) this.join();
  }
  // One clock for local and live play.
  now() { return this.client && this.race?.live ? this.client.now() : Date.now() + this.offset; }
  get status() {
    if (this.race?.live) return this.race.humans ? 'live' : 'open';
    if (this.adopting) return 'joining';
    return this.client && this.want && !this.stopped && navigator.onLine !== false ? 'joining' : 'offline';
  }
  start(race) { this.stop(); this.race = race; this.want = true; this.stopped = false; this.errors = 0; this.join(); }
  stop() { this.want = false; this.drop(); this.race = null; }
  suspend() { this.drop(); }
  resume() { if (this.want) this.join(); }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    try { r?.leave({ flush: true }); } catch { /* already gone */ }
    this.lost();
  }
  lost() {
    this.adopting = null; this.seat = 0;
    if (this.race) { if (this.race.live && this.client) this.offset = this.client.now() - Date.now(); this.race.detach(Date.now() + this.offset); }
  }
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
      const room = await this.client.joinLive('circle-v1', {
        onView: v => { if (current()) this.view(v); },
        onClose: r => retry(r),
        onEvent: (e, seat) => { if (current()) this.onEmote?.(seat, e.e); },
      });
      if (current()) { this.room = room; this.errors = 0; this.flush(); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.want && !this.room) this.timer = setTimeout(() => this.join(), 400);
    }
  }
  view(v) {
    const race = this.race; if (!race || !v.shared) return;
    const self = v.members.find(m => m.playerId === this.client.playerId && m.online);
    if (!self) return this.lost();
    const now = this.client.now();
    if (this.seat !== self.seatId) {
      this.seat = self.seatId;
      if (self.state) { race.k = Math.max(race.k, self.state.k); race.m = Math.max(race.m, self.state.m); }
      // Bring the local clock in line before comparing.
      const skew = now - (Date.now() + this.offset);
      if (!race.live && Math.abs(skew) > 1) { race.local.t0 += skew; race.local.ends += skew; if (race.local.hot) race.local.hot += skew; }
      this.offset = now - Date.now();
      this.hello = race.attach(v.shared, self.seatId, now);
      this.adopting = this.hello;
    }
    race.update(v.shared, v.members, now);
    if (race.live) this.adopting = null;
    this.flush();
  }
  flush() {
    if (!this.room || !this.race) return;
    if (this.hello) { if (this.room.send(this.hello)) { this.hello = null; this.sentAt = performance.now() + 300; } return; }
    this.send(true);
  }
  send(force) {
    const race = this.race;
    if (!this.room || !race?.canSend || this.hello) return;
    this.adopting = null;
    const t = performance.now();
    if (t - this.sentAt < (force || race.urgent ? 110 : 120)) return;
    if (!force && race.world.phase !== 'run' && t - this.sentAt < 1000) return;
    if (this.room.send(race.state())) { this.sentAt = t; race.urgent = false; }
  }
  emote(e) { return !!this.room?.emit({ n: ++this.emotes, e }); }
}
