// Live co-op session. Play starts at once in a local arena with a stand-in
// teammate; the shared arena on the hub takes over as soon as it answers.
import { Arena, Mirror, LIVE } from './arena.js';
import { callsign, BOT_NAMES } from './content.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

export class Crew {
  constructor({ onRound, look, length }) {
    Object.assign(this, { onRound, look, length });
    this.client = this.room = this.local = this.mirror = null;
    this.epoch = 0; this.errors = 0; this.humans = 1;
    this.active = this.joining = this.stopped = this.online = false;
    this.names = new Map();
  }
  get m() { return this.mirror ? this.mirror.m : this.local?.m; }
  get me() { return this.mirror ? this.mirror.me : this.local?.m.player(1); }
  get wait() { return this.mirror ? this.mirror.wait : this.local?.wait ?? 0; }
  get status() {
    if (this.online) return this.humans > 1 ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine !== false ? 'joining' : 'offline';
  }
  get canSkip() { return !!this.m?.over && !(this.mirror && this.humans > 1); }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.active) this.join();
  }
  start() {
    this.active = true; this.stopped = false; this.errors = 0;
    this.goLocal();
    this.join();
  }
  stop() { this.active = false; this.drop(); this.local = null; }
  drop() {
    this.epoch++;
    clearTimeout(this.timer);
    const r = this.room;
    this.room = null; this.mirror = null; this.online = false; this.humans = 1; this.pending = null;
    r?.leave();
  }
  name(id, slot) { return id < 0 ? BOT_NAMES[slot % BOT_NAMES.length] : this.names.get(id) ?? 'Teammate'; }

  goLocal(from) {
    const a = this.local = new Arena(randomSeed(), { local: true, n: from ? from.vi - 1 + (from.over ? 1 : 0) : -1, length: this.length });
    a.join(1, this.look());
    if (from && !from.over && from.t > 0) {
      // Carry the score over so a dropped connection doesn't erase the round.
      const k = a.m.target / from.target;
      a.m.t = Math.min(from.t, a.m.length - 10);
      a.m.score = from.score.map(s => Math.min(a.m.target - 50, Math.round(s * k)));
      a.m.surged = from.surged && a.m.t >= from.t;
      const me = a.m.player(1), old = from.players.find(p => !p.remote && !p.bot);
      if (me && old) { me.x = old.x; me.y = old.y; me.pts = old.pts; me.banked = old.banked; Object.assign(me.stats, old.stats); me.carried = true; }
    }
    this.label();
    this.onRound(this.m, this.me, !!from);
  }
  label() { for (const p of this.local.m.players) p.name = p.bot ? this.name(p.id, p.slot) : 'You'; }

  skip() {
    if (!this.canSkip) return;
    if (this.mirror) { this.mirror.next(); this.send(true); }
    else if (this.local.wait > 0) this.local.wait = 0.001;
  }

  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.stopped) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false, early = null;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null;
      this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 800 * 2 ** this.errors++)) + Math.random() * 400);
    };
    try {
      const room = await this.client.joinLive(LIVE.mode, {
        onView: v => { if (!current()) return; if (this.room) this.view(v); else early = v; },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.heard = performance.now(); this.view(early ?? room.view); this.send(true); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && !this.room && !this.stopped) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 600); }
    }
  }
  lost() {
    const was = this.mirror?.m;
    this.online = false; this.humans = 1; this.mirror = null; this.pending = null;
    if (was && this.active) this.goLocal(was);
  }

  view(v) {
    const w = v?.shared;
    if (!w?.pl || !this.active) return;
    const here = v.members.filter(m => m.online);
    if (!here.some(m => m.seatId === this.room.seatId)) return;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    this.online = true; this.humans = here.length;
    this.heard = performance.now();
    if (!this.mirror) {
      // Alone and well into a local round? Finish it first.
      const lm = this.local?.m;
      if (this.humans < 2 && lm && ((lm.t > 4 && !lm.over) || (lm.over && this.local.wait > 1))) { this.pending = v; return; }
      const mine = w.pl.find(r => r[0] === this.room.seatId);
      if (!mine) return;
      this.mirror = new Mirror(this.room.seatId, (id, slot) => this.name(id, slot));
      this.mirror.serial = mine[11];
      this.pending = null;
    }
    const lag = Math.min(0.25, Math.max(0, (this.client.now() - (w.at ?? v.serverMs)) / 1000));
    if (this.mirror.apply(w, lag)) {
      this.local = null;
      const me = this.mirror.me;
      if (me) { me.look = this.look(); me.late = w.t > 8000; me.spectator = w.w >= 0; }
      this.onRound(this.m, this.me, false);
    }
  }
  send(force) {
    const now = performance.now();
    if (!this.room || !this.mirror || (!force && now - (this.sentAt ?? 0) < 100)) return;
    const pk = this.mirror.packet(this.look());
    if (pk && this.room.send(pk)) this.sentAt = now;
  }
  step(dt) {
    if (this.mirror) {
      this.mirror.step(dt);
      this.send(false);
      // A silent hub: carry on locally.
      if (performance.now() - this.heard > 6000) { const from = this.m; this.drop(); this.goLocal(from); this.timer = setTimeout(() => this.join(), 3000); }
    } else if (this.local) {
      const before = this.local.m;
      this.local.step(dt);
      if (this.local.m !== before) {
        if (this.pending && this.room) { const v = this.room.view ?? this.pending; this.local = null; this.view(v); if (this.mirror) return; this.goLocal(); return; }
        this.label();
        this.onRound(this.m, this.me, false);
      }
    }
  }
}
