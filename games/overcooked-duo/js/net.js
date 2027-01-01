// Online sessions. Public co-op starts at once in a local kitchen with an
// autopilot partner and moves to the shared kitchen on the hub when it
// answers. Private kitchens are opened with an invite code.
import { Shift, Mirror, LIVE, prefs as packPrefs } from '../core/live.js';
import { callsign } from './content.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;
const ERRORS = {
  not_found: 'No kitchen with that code.', full: 'That kitchen already has two chefs.', wrong_phase: 'That kitchen has already started cooking.',
  expired: 'The invite expired. Make a new one.', owner_left: 'Your friend closed the kitchen.', rate_limited: 'Too many tries. Wait a moment.',
  busy: 'The kitchens are packed. Try again shortly.', already_seated: 'You are already cooking online in another tab.',
  room_gone: 'That kitchen closed.', replaced: 'This kitchen continued in another tab.', invalid: 'That code doesn’t look right.',
};
export const explain = c => ERRORS[c] ?? 'Can’t reach online play right now. Solo and local co-op still work.';

export class Session {
  constructor({ onRound, onLobby, onEnd, pick }) {
    Object.assign(this, { onRound, onLobby, onEnd, pick });
    this.client = this.room = this.local = this.mirror = null;
    this.epoch = 0; this.errors = 0; this.humans = 1; this.kind = null;
    this.active = this.joining = this.stopped = this.online = false;
    this.names = new Map(); this.shared = false;
  }
  get K() { return this.mirror ? this.mirror.K : this.local?.K; }
  get me() { return this.mirror ? this.mirror.me : this.local?.chefOf(1); }
  get wait() { return this.mirror ? this.mirror.wait : this.local?.wait ?? 0; }
  get voted() { return this.mirror ? this.mirror.voted : false; }
  get status() {
    if (this.online) return this.humans > 1 ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine !== false ? 'joining' : 'offline';
  }
  get canPick() { return this.kind === 'duo' || !this.mirror || this.humans < 2; }
  packed() { const p = this.pick(); return packPrefs(p.chef, p.hat, p.level); }
  name(c) { return c.seat ? (c === this.me ? 'You' : this.names.get(c.seat) ?? 'Friend') : 'Autopilot'; }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if ((s === 'retrying' || s === 'offline' || s === 'closed') && this.kind === 'live') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
  }

  // ---------------------------------------------------------- public
  start() {
    this.stop();
    this.kind = 'live'; this.active = true; this.stopped = false; this.errors = 0;
    this.goLocal();
    this.join();
  }
  stop() {
    this.active = false; clearInterval(this.beat);
    this.drop(); this.local = null; this.kind = null;
  }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room;
    this.room = null; this.mirror = null; this.online = false; this.humans = 1; this.pending = null; this.firstAt = undefined;
    r?.leave();
  }
  goLocal(from) {
    const p = this.pick();
    if (from?.K) this.local = from.toLocal();
    else { this.local = new Shift(randomSeed(), { local: true, level: p.level, len: p.len }); this.local.join(1, p.chef); }
    const me = this.local.chefOf(1); me.hat = p.hat; this.local.seats.get(1).hat = p.hat;
    this.carried = !!from;
    this.onRound(this.K, this.me, !!from);
  }
  async join() {
    if (!this.active || this.kind !== 'live' || !this.client || this.room || this.joining || this.stopped) return;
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
      if (current()) { this.room = room; this.errors = 0; this.heard = performance.now(); this.hello(); this.view(early ?? room.view); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && this.kind === 'live' && !this.room && !this.stopped) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 600); }
    }
  }
  // Tell the hub which chef and kitchen we'd like before taking a seat.
  hello() { this.helloAt = performance.now(); this.room?.send({ k: 0, x: 0, z: 0, f: 0, b: 0, w: 0, p: this.packed(), n: 0, q: [] }); }
  lost() {
    const was = this.mirror;
    this.online = false; this.humans = 1; this.mirror = null; this.pending = null;
    if (was && this.active) this.goLocal(was);
  }
  view(v) {
    const w = v?.shared;
    if (!w?.ch || !this.active) return;
    const here = v.members.filter(m => m.online);
    if (!here.some(m => m.seatId === this.room.seatId)) return;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    this.online = true; this.humans = here.length; this.heard = performance.now();
    if (!this.mirror) {
      if (performance.now() - this.helloAt < 450) { this.pending = v; return; }
      const L = this.local?.K;
      // Alone and well into a local service? Finish it here first.
      if (this.humans < 2 && L && ((L.t > 5 && !L.over) || (L.over && this.local.wait > 1))) { this.pending = v; return; }
      if (!w.ch.some(a => a[10] === this.room.seatId)) return;
      this.mirror = new Mirror(this.room.seatId); this.pending = null;
    }
    this.follow(w, v.serverMs);
  }
  follow(w, serverMs) {
    const lag = Math.min(0.25, Math.max(0, (this.client.now() - (w.at ?? serverMs)) / 1000));
    const before = this.mirror.me;
    const fresh = this.mirror.apply(w, lag);
    if (this.humans > 1) this.shared = true;
    if (fresh) { this.local = null; this.carried = false; this.shared = this.humans > 1; this.late = w.t > 15000; this.onRound(this.K, this.me, false); }
    else if (before !== this.mirror.me && this.mirror.me) this.onRound(this.K, this.mirror.me, false, true);
  }

  // ---------------------------------------------------------- private
  async invite(code) {
    this.stop();
    if (!this.client) { this.onLobby({ error: explain('offline') }); return; }
    this.kind = 'duo'; this.active = true;
    const epoch = ++this.epoch;
    const live = () => epoch === this.epoch;
    this.onLobby({ state: 'connecting' });
    const opts = { mode: LIVE.room, code, onView: v => { if (live() && this.room) this.duoView(v); }, onClose: r => { if (live()) this.duoClosed(r); } };
    try {
      let room;
      for (let i = 0; ; i++) {
        try { room = await (code ? this.client.joinRoom(opts) : this.client.createRoom(opts)); break; }
        catch (e) { if (e.code === 'already_seated' && i < 6 && live()) { await new Promise(r => setTimeout(r, 300)); continue; } throw e; }
      }
      if (!live()) { room.leave(); return; }
      this.room = room;
      this.beat = setInterval(() => this.pulse(), 100);
      this.duoView(room.view);
    } catch (e) { if (live()) { this.kind = null; this.active = false; this.onLobby({ error: explain(e.code) }); } }
  }
  pulse() {
    if (!this.room || this.kind !== 'duo') return;
    if (this.mirror) this.room.send(this.mirror.packet(this.packed()));
    else this.room.send({ k: 0, x: 0, z: 0, f: 0, b: 0, w: 0, p: this.packed(), n: 0, q: [] });
  }
  duoView(v) {
    const host = v.ownerId === this.client.playerId;
    if (v.phase === 'lobby' || v.phase === 'countdown') {
      this.onLobby({ state: v.phase, code: v.code, host, count: v.members.length });
      if (host && v.phase === 'lobby' && v.members.length === 2 && v.members.every(m => m.online) && !this.starting) {
        this.starting = true; this.room.start().catch(() => {}).finally(() => { this.starting = false; });
      }
      return;
    }
    const m = v.match;
    if (v.phase === 'finished') return this.duoClosed('left_by_friend');
    if (!m?.w) return;
    // Give the host's kitchen choice a moment to land.
    if (!this.mirror) { this.firstAt ??= performance.now(); if (performance.now() - this.firstAt < 400) return; this.mirror = new Mirror(m.me); }
    m.ids.forEach((id, i) => this.names.set(i + 1, callsign(id)));
    this.online = true; this.humans = v.members.filter(x => x.online).length; this.heard = performance.now();
    this.follow(m.w, v.serverMs);
  }
  duoClosed(reason) {
    clearInterval(this.beat); this.firstAt = undefined;
    if (reason === 'left') return;
    const was = this.mirror;
    this.epoch++; const r = this.room; this.room = null; this.mirror = null; this.online = false; this.humans = 1;
    r?.leave();
    if (was?.K) { this.kind = 'live'; this.stopped = true; this.goLocal(was); this.onEnd?.('Your friend left. Autopilot is taking over.'); }
    else { this.kind = null; this.active = false; this.onLobby({ error: explain(reason) }); }
  }

  // ---------------------------------------------------------- shared
  next(level = -1) {
    if (this.mirror) { this.mirror.next(level); this.send(true); }
    else if (this.local?.K.over) { this.local.vote(1, level); this.local.wait = 0.001; }
  }
  emote(e) {
    if (this.mirror) { this.mirror.emote(e); this.send(true); }
    else if (this.me) this.K.emit('emote', { c: this.me.i, e });
  }
  send(force) {
    if (!this.room || !this.mirror || this.kind !== 'live') return;
    const now = performance.now();
    if (!force && now - (this.sentAt ?? 0) < 100) return;
    if (this.room.send(this.mirror.packet(this.packed()))) this.sentAt = now;
  }
  step(dt) {
    if (this.mirror) {
      this.mirror.step(dt);
      this.send(this.mirror.queue.length > 0 && performance.now() - (this.sentAt ?? 0) > 50);
      if (this.kind === 'live' && performance.now() - this.heard > 6000) {
        const from = this.mirror; this.drop(); this.goLocal(from); this.timer = setTimeout(() => this.join(), 3000);
      }
    } else if (this.local) {
      const before = this.local.K;
      if (this.pending && this.room && performance.now() - this.helloAt >= 450) { const v = this.room.view ?? this.pending; this.pending = null; this.view(v); if (this.mirror) return; }
      this.local.step(dt);
      if (this.local.K !== before) {
        this.carried = false;
        if (this.pending && this.room) { this.view(this.room.view ?? this.pending); if (this.mirror) return; }
        this.onRound(this.K, this.me, false);
      }
    }
  }
}
