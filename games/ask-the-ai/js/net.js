// Press conference session. Play starts at once in a local room with
// stand-in reporters; the shared room on the hub takes over when it answers.
import { Room, LIVE, OP } from './room.js';
import { Seat } from './press.js';
import { callsign, BOT_NAMES } from './lines.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

export class Press {
  constructor({ onRound, look, quick }) {
    Object.assign(this, { onRound, look, quick });
    this.client = this.conn = this.local = this.seat = null;
    this.epoch = 0; this.errors = 0; this.humans = 1;
    this.active = this.joining = this.stopped = this.online = this.hosted = false;
    this.names = new Map();
    this.queue = []; this.serial = 0;
  }
  get status() {
    if (this.online) return this.humans > 1 ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine !== false ? 'joining' : 'offline';
  }
  get canSkip() { return this.seat?.room?.phase === 'done' && !(this.hosted && this.humans > 1); }
  name(id) {
    if (id === this.seat?.id) return 'You';
    if (id < 0) return BOT_NAMES[(-id - 1) % BOT_NAMES.length];
    return this.names.get(id) ?? 'Reporter';
  }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.active) this.join();
  }
  start() { this.active = true; this.stopped = false; this.errors = 0; this.goLocal(); this.join(); }
  stop() { this.active = false; this.drop(); this.local = null; this.seat = null; }
  drop() {
    this.epoch++;
    clearTimeout(this.timer);
    const c = this.conn;
    this.conn = null; this.online = this.hosted = false; this.humans = 1; this.pending = null; this.queue = [];
    c?.leave();
  }

  goLocal(from) {
    const old = from?.room, mine = from?.me;
    const room = this.local = new Room(randomSeed(), { first: old ? old.set : 0, ...(this.quick ? { length: 25, scale: 0.25 } : {}) });
    room.join(1);
    room.seats.get(1).look = this.look();
    this.carried = false;
    if (old && old.phase === 'live') {
      // Carry the fight over so a dropped connection doesn't erase it.
      room.phase = 'live'; room.t = Math.max(0, old.t); room.left = Math.min(room.len, Math.max(15, old.left));
      room.hp = Math.max(room.max * 0.1, room.max * old.hp / old.max);
      room.scrumAt = room.t + 10; room.tapeAt = room.t + 18;
      const s = room.seats.get(1);
      if (mine) Object.assign(s, { pts: mine.pts, dmg: mine.dmg, hits: mine.hits, helps: mine.helps });
      this.carried = true;
    }
    this.hosted = false;
    this.seat = new Seat(1, (op, arg) => { const s = room.seats.get(1); if (s) room.cmd(s, op, arg); });
    this.seat.apply(room.snapshot());
    if (this.carried && from.duel) Object.assign(this.seat.duel.stats, from.duel.stats);
    this.onRound(this.seat, this.carried ? 'carried' : 'new');
  }

  skip() {
    if (!this.canSkip) return;
    this.seat.send(OP.NEXT, 0);
    this.flush(true);
  }

  async join() {
    if (!this.active || !this.client || this.conn || this.joining || this.stopped) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false, early = null;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.conn = null;
      this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 800 * 2 ** this.errors++)) + Math.random() * 400);
    };
    try {
      const conn = await this.client.joinLive(LIVE.mode, {
        onView: v => { if (!current()) return; if (this.conn) this.view(v); else early = v; },
        onClose: r => retry(r),
      });
      if (current()) { this.conn = conn; this.serial = 0; this.queue = []; this.errors = 0; this.heard = performance.now(); this.view(early ?? conn.view); }
      else if (!closed) conn.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && !this.conn && !this.stopped) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 600); }
    }
  }
  lost() {
    const was = this.hosted;
    this.online = false; this.humans = 1; this.pending = null; this.queue = [];
    if (was && this.active) this.goLocal(this.seat);
    this.hosted = false;
  }

  view(v) {
    const w = v?.shared;
    if (!w?.pl || !this.active || !this.conn) return;
    const here = v.members.filter(m => m.online);
    if (!here.some(m => m.seatId === this.conn.seatId)) return;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    this.online = true; this.humans = here.length; this.heard = performance.now();
    const row = w.pl.find(r => r[0] === this.conn.seatId);
    if (!row) return;
    let why = 'new';
    if (!this.hosted) {
      const l = this.local;
      // Alone and well into a local round? Finish that one first.
      if (this.humans < 2 && l && ((l.phase === 'live' && l.t > 5) || l.phase === 'done')) { this.pending = v; return; }
      if (this.humans > 1 && l && l.phase === 'live' && l.t > 3) why = 'found';
      this.hosted = true; this.local = null; this.pending = null; this.carried = false;
      this.serial = Math.max(this.serial, row[9]); this.queue = [];
      this.seat = new Seat(this.conn.seatId, (op, arg) => { this.queue.push([++this.serial, op, arg]); if (this.queue.length > 24) this.queue.shift(); });
      this.seat.apply(w);
      this.onRound(this.seat, why);
      this.flush(true);
      return;
    }
    this.queue = this.queue.filter(c => c[0] > row[9]);
    if (this.seat.apply(w)) { this.queue = []; this.onRound(this.seat, 'new'); }
  }
  flush(force) {
    if (!this.conn || !this.hosted) return;
    const now = performance.now();
    if (!force && (!this.queue.length || now - (this.sentAt ?? 0) < 110)) return;
    // Resend the oldest unconfirmed commands; the referee skips repeats.
    let q = this.queue.slice(0, LIVE.maxCmds);
    if (q.length && q.at(-1)[0] - q[0][0] !== q.length - 1) q = q.slice(-1);
    const n = q.length ? q.at(-1)[0] : this.serial;
    if (!q.length && !force) return;
    if (this.conn.send({ k: this.seat.room.n, l: this.look(), n, q: q.map(c => [c[1], c[2]]) })) this.sentAt = now;
  }

  step(dt) {
    if (!this.seat) return;
    if (this.hosted) {
      this.seat.step(dt);
      this.flush(false);
      if (performance.now() - this.heard > 6000) { const from = this.seat; this.drop(); this.goLocal(from); this.timer = setTimeout(() => this.join(), 3000); }
      return;
    }
    const l = this.local;
    if (!l) return;
    const n = l.n;
    l.step(dt);
    if (l.n !== n && this.pending && this.conn) {
      const v = this.conn.view ?? this.pending;
      this.local = null; this.view(v);
      if (!this.hosted) this.goLocal();
      return;
    }
    if (this.seat.apply(l.snapshot())) this.onRound(this.seat, 'new');
    this.seat.step(dt);
  }
}
