// Co-op session. Play begins at once in a local valley with an allied master;
// the shared valley on the hub takes over when it answers.
import { Arena, LIVE } from './arena.js';
import { Mirror, adopt } from './mirror.js';
import { callsign, BOT_NAMES } from './content.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
export const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;

export class Session {
  constructor({ onRound, opts = {}, offline = false }) {
    this.onRound = onRound; this.opts = opts; this.offline = offline;
    this.client = this.room = this.local = this.mirror = null;
    this.epoch = 0; this.errors = 0; this.humans = 1;
    this.active = this.joining = this.stopped = this.online = false;
    this.names = new Map(); this.sentAt = 0; this.heard = 0;
  }
  get b() { return this.mirror ? this.mirror.b : this.local?.b; }
  get me() { return this.mirror ? this.mirror.me : 0; }
  get wait() { return this.mirror ? this.mirror.wait : this.local?.wait ?? 0; }
  get round() { return this.mirror ? this.mirror.n : this.local?.n ?? 0; }
  get status() {
    if (this.online && this.mirror) return this.humans > 1 ? 'live' : 'open';
    if (this.online) return 'open';
    if (this.full) return 'offline';
    return this.client && !this.stopped && !this.offline && navigator.onLine !== false ? 'joining' : 'offline';
  }
  get canSkip() { return !!this.b?.over && !(this.mirror && this.humans > 1); }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.active) this.join();
  }
  start() { this.active = true; this.stopped = false; this.errors = 0; this.rejoin = false; this.goLocal(); this.join(); }
  stop() { this.active = false; this.drop(); this.local = null; }
  // Pausing gives the seat up but keeps the valley on screen.
  suspend() { if (!this.active) return; this.held = true; const m = this.mirror; if (m) this.rejoin = true; this.drop(); if (m) this.goLocal(m); }
  resume() { if (!this.held) return; this.held = false; this.errors = 0; this.join(); }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room;
    this.room = null; this.mirror = null; this.online = false; this.humans = 1; this.pending = null; this.full = false;
    r?.leave();
  }
  name(seat, pid) { return seat ? this.names.get(seat) ?? 'Ally' : BOT_NAMES[pid % BOT_NAMES.length]; }
  label() { for (const p of this.local.b.players.values()) p.name = p.bot ? this.name(0, p.id) : 'You'; }

  goLocal(from) {
    const a = this.local = new Arena(from ? from.seed : randomSeed(), { ...this.opts, local: true, n: from ? from.n + (from.b?.over ? 1 : 0) : 0 });
    a.join(1);
    if (from) adopt(a, from);
    this.label();
    this.onRound(a.b, 0, !!from);
  }
  skip() {
    if (!this.canSkip) return;
    if (this.mirror) { this.mirror.next(); this.send(true); } else if (this.local.wait > 0) this.local.wait = 0.01;
  }
  ping(x, y) { if (this.mirror) this.mirror.ping(x, y); else this.local?.b.ev({ k: 'ping', x, y, o: 0 }); }

  async join() {
    if (!this.active || this.held || this.offline || !this.client || this.room || this.joining || this.stopped) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false, early = null;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 1000 * 2 ** this.errors++)) + Math.random() * 500);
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
      if (epoch !== this.epoch && this.active && !this.room && !this.stopped) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 700); }
    }
  }
  lost() {
    const m = this.mirror;
    this.online = false; this.humans = 1; this.mirror = null; this.pending = null;
    if (m && this.active) this.goLocal(m);
  }
  view(v) {
    const w = v?.shared;
    this.full = !!w?.full;
    if (!w?.pl || !this.active || !this.room) return;
    const here = v.members.filter(m => m.online);
    if (!here.some(m => m.seatId === this.room.seatId)) return;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    this.online = true; this.humans = here.length; this.heard = performance.now();
    if (!this.mirror) {
      // Well into a valley alone? Finish it before moving over, unless company is waiting.
      const lb = this.local?.b;
      if (this.humans < 2 && lb && lb.t > 6 && !this.rejoin) { this.pending = v; return; }
      this.pending = null; this.rejoin = false;
      this.mirror = new Mirror(this.room.seatId, (s, p) => (s === this.room?.seatId ? 'You' : this.name(s, p)));
    }
    if (this.mirror.apply(w)) { this.local = null; this.onRound(this.mirror.b, this.mirror.me, false); }
  }
  send(force) {
    const now = performance.now();
    if (!this.room || !this.mirror || (!force && now - this.sentAt < 110)) return;
    const m = this.mirror;
    if (!force && m.serial === this.sentN && now - this.sentAt < (m.queue.length ? 300 : 400)) return;
    if (this.room.send(m.packet())) { this.sentAt = now; this.sentN = m.serial; }
  }
  step(dt) {
    if (this.mirror) {
      this.mirror.step(dt); this.send(false);
      if (performance.now() - this.heard > 6000) { const m = this.mirror; this.drop(); this.goLocal(m); this.timer = setTimeout(() => this.join(), 3000); }
    } else if (this.local) {
      const before = this.local.b;
      if (this.pending && this.room && before.over && this.local.wait < 1) { const v = this.room.view ?? this.pending; this.local = null; this.view(v); if (this.mirror) return; this.goLocal(); return; }
      this.local.step(dt);
      if (this.local.b !== before) { this.label(); this.onRound(this.local.b, 0, false); }
    }
  }
}
