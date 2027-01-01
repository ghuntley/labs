// Flock Battle session. Starts locally at once, then joins the shared sky in
// the background and follows the hub's heat clock while connected.
import { T } from './tuning.js';
import { Heat } from './flock.js';
import { callsign } from './content.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];
export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

export class Flock {
  constructor({ onHeat, look }) {
    Object.assign(this, { onHeat, look, client: null, room: null, heat: null, shared: null });
    this.epoch = this.errors = 0;
    this.active = this.connected = this.synced = this.proposing = this.stopped = this.joining = false;
    this.humans = 1;
    this.names = new Map();
    this.wire = { n: 0, d: 0, h: 0 };
  }

  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.active) this.join();
  }

  start() {
    this.active = true;
    this.stopped = false;
    this.errors = 0;
    this.local();
    this.join();
  }
  stop() {
    this.active = false;
    this.drop();
    this.heat = null;
  }
  drop() {
    this.epoch++;
    clearTimeout(this.timer);
    const r = this.room;
    this.room = null;
    r?.leave();
    this.connected = this.synced = this.proposing = false;
    this.shared = null;
    this.humans = 1;
  }

  local() {
    this.synced = this.proposing = false;
    this.adopt(new Heat({ seed: randomSeed(), look: this.look() }));
  }
  adopt(heat) {
    this.base(heat);
    this.heat = heat;
    this.endedAt = 0;
    this.onHeat(heat);
  }
  // Wire counters only climb within one seating, across heats.
  base(h) {
    h.tootBase = Math.max(h.tootBase, this.wire.n - h.me.toots);
    h.dustBase = Math.max(h.dustBase, this.wire.d - (h.me.dustedN ?? 0));
  }

  get status() {
    if (this.connected) return this.humans > 1 ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine ? 'joining' : 'offline';
  }
  get following() { return this.connected && this.synced && this.shared; }
  get nextIn() {
    if (this.following) return Math.max(0, (this.shared.next - this.client.now()) / 1000);
    return this.endedAt ? Math.max(0, T.podiumSec - (performance.now() - this.endedAt) / 1000) : T.podiumSec;
  }
  get canSkip() { return !(this.following && this.humans > 1); }
  skip() {
    if (!this.canSkip || !this.heat?.over) return;
    this.drop();
    this.local();
    this.timer = setTimeout(() => this.join(), 500);
  }

  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true;
      this.room = null;
      this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      const wait = Math.max(after || 0, Math.min(15000, 700 * 2 ** this.errors++) + Math.random() * 300);
      this.timer = setTimeout(() => this.join(), wait);
    };
    try {
      this.wire = { n: 0, d: 0, h: 0 };
      const room = await this.client.joinLive('flock-v1', {
        onView: v => { if (current()) this.view(v); },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.send(true); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && !this.room) this.timer = setTimeout(() => this.join(), 300);
    }
  }

  lost() {
    this.connected = this.synced = this.proposing = false;
    this.humans = 1;
    const h = this.heat;
    if (!h) return;
    if (h.holding) return this.local();
    h.clearPeers();
  }

  view(v) {
    const sh = v.shared;
    if (!sh || !this.heat) return;
    const online = v.members.filter(m => m.online);
    const self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.lost();
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    if (self.state) this.wire = { n: Math.max(this.wire.n, self.state.n), d: Math.max(this.wire.d, self.state.d), h: Math.max(this.wire.h, self.state.h) };
    this.connected = true;
    this.shared = sh;
    this.humans = online.length;
    const others = online.filter(m => m !== self);
    const now = this.client.now(), elapsed = (now - sh.start) / 1000;
    let h = this.heat;

    if (h.holding || h.id !== sh.heat || h.seed !== sh.seed) {
      if (sh.fresh && !others.length && !h.over && !h.holding && h.elapsed < 40) {
        // Empty sky: carry the heat already under way into the room.
        this.proposing = true;
        this.synced = false;
        h.id = sh.heat;
        h.sit(self.seatId);
        this.base(h);
        return;
      }
      this.proposing = false;
      const late = sh.done || elapsed > T.heatSec - 8;
      if (late) {
        if (!others.length) { this.synced = false; h.clearPeers(); return; }
        if (h.holding) return;
        // Missed this one: wait on the start line for the next.
        h = new Heat({ seed: sh.seed, id: 0, look: this.look(), elapsed: -T.countdownSec, rivals: 0 });
        h.holding = true;
      } else {
        h = new Heat({ seed: sh.seed, id: sh.heat, look: this.look(), elapsed, rivals: others.length ? 0 : T.flockSize - 1 });
      }
      h.sit(self.seatId);
      this.synced = true;
      this.adopt(h);
      if (h.holding) return;
    }
    this.proposing = false;
    this.synced = true;
    h.sit(self.seatId);
    this.base(h);
    if (!h.over) h.sync(sh.start - now);

    if (others.length && !h.over) {
      if (h.bots.length) { h.dropRivals(); h.seat = 0; h.sit(self.seatId); }
      h.contest(true);
    } else if (!others.length && !h.over) h.contest(false);

    if (!h.over) for (const id of [...h.peers.keys()]) if (!others.some(m => m.seatId === id)) h.removePeer(id);
    for (const m of others) {
      const s = m.state;
      if (!s || s.h !== sh.heat || s.p !== sh.seed) continue;
      if (h.peers.get(m.seatId)?.seq === m.seq) continue;
      h.peer(m.seatId, this.names.get(m.seatId), s).seq = m.seq;
    }
    if (h.contested) h.golds(sh.gold);
    h.crowns = new Map(sh.crowns.map(c => [c.id === self.seatId ? 'me' : c.id, c.n]));
    if (h.over || sh.done) {
      for (const r of sh.rows) {
        const p = h.peers.get(r.id);
        if (p) p.score = Math.max(p.score, r.s);
      }
      h.extra = sh.rows.filter(r => r.id !== self.seatId && !h.peers.has(r.id)).map(r => ({
        id: r.id, name: this.names.get(r.id) ?? 'Departed goose', score: r.s, skin: Math.min(6, r.k >> 4), hat: Math.min(7, r.k & 15), color: 6,
      }));
      if (sh.done) h.final = true;
    }
  }

  send(force = false) {
    const h = this.heat, now = performance.now();
    if (!this.room || !this.connected || !h || h.holding || h.final) return;
    if (!this.synced && !this.proposing) return;
    if (!force && now - (this.sentAt ?? 0) < 100) return;
    const s = h.encode(this.proposing);
    if (s.h < this.wire.h) return;
    if (this.room.send(s)) {
      this.sentAt = now;
      this.wire = { n: s.n, d: s.d, h: s.h };
    }
  }

  update(dt) {
    const h = this.heat;
    if (!h) return;
    if (h.holding) {
      h.t0 = h.now() + T.countdownSec * 1000;
      if (!this.following || this.humans < 2) return this.local();
    }
    h.advance();
    h.follow(dt);
    if (h.over && !this.endedAt) { this.endedAt = performance.now(); this.send(true); }
    this.send();
    if (h.over) {
      const waited = (performance.now() - this.endedAt) / 1000;
      if (this.following ? waited > T.podiumSec + 8 : waited > T.podiumSec) {
        if (this.following) { this.drop(); this.timer = setTimeout(() => this.join(), 1000); }
        this.local();
      }
    }
  }
}
