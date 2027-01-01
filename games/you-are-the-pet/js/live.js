// Roommates session. Plays locally with bots at once, joins the shared room in
// the background, and moves over to the hub's round when another person shows up.
import { T } from './tuning.js';
import { R } from './referee.js';
import { LocalRoom, Director, makePartyWorld } from './party.js';
import { callsign } from './content.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];
export const MODE = 'roomies-v1';
const seed = () => (Math.random() * 2 ** 31) >>> 0;

export class Session {
  constructor({ onWorld, setup }) {
    Object.assign(this, { onWorld, setup, client: null, room: null, local: null, dir: null, w: null, me: null });
    this.epoch = 0; this.errors = 0; this.humans = 1; this.active = this.connected = this.stopped = this.joining = this.shared = false;
    this.names = new Map(); this.alone = 0; this.sendT = 0; this.view = null;
  }
  setClient(c) {
    if (this.client) return;
    this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.errors = 0; this.join(); });
    if (this.active) this.join();
  }
  get status() {
    if (this.connected) return this.shared && this.humans > 1 ? 'live' : 'open';
    return this.client && !this.stopped && navigator.onLine ? 'joining' : 'offline';
  }
  get ref() { return this.shared ? this.dir?.ref : this.local?.ref; }
  get now() { return this.shared ? this.client.now() : this.local.clock; }
  get over() { const r = this.ref; return !!r && (r.done || this.now >= r.end); }
  get nextIn() { const r = this.ref; return r ? Math.max(0, (r.next - this.now) / 1000) : 0; }
  get mySeat() { return this.shared ? this.seatId : 1; }

  start() { this.active = true; this.stopped = false; this.errors = 0; this.goLocal(); this.join(); }
  stop() { this.active = false; this.drop(); this.local = this.dir = this.w = this.me = null; this.shared = false; }
  // Skip the podium when nobody else is waiting on it.
  skip() { if (!this.shared || this.humans < 2) { if (this.shared) { this.drop(); this.timer = setTimeout(() => this.join(), 400); } this.goLocal(); } }

  goLocal() {
    this.shared = false; this.alone = 0;
    this.local = new LocalRoom({ seed: seed() % 100000, ...this.setup() });
    this.adopt(this.local.dir);
  }
  adopt(dir) { this.dir = dir; this.w = dir.w; this.me = dir.w.me; this.onWorld(this.w, this.me); }

  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; this.view = null;
    try { r?.leave(); } catch { /* already gone */ }
    this.connected = false; this.humans = 1;
  }
  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch; let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 700 * 2 ** this.errors++)) + Math.random() * 300);
    };
    try {
      let early = null, ready = false;
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (ready) this.onView(v); else early = v; },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.seatId = room.seatId; this.carry = { seq: 0, style: 0 }; ready = true; this.onView(early ?? room.view); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && !this.room) this.timer = setTimeout(() => this.join(), 300);
    }
  }
  lost() {
    const was = this.shared;
    this.connected = false; this.humans = 1;
    if (was && this.active) { this.dir?.clearPeers(); this.goLocal(); }
  }

  onView(v) {
    const ref = v?.shared; if (!ref || !this.active) return;
    const online = v.members.filter(m => m.online), self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.lost();
    this.view = v; this.connected = true; this.humans = online.length; this.seatId = self.seatId;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    if (self.state) { this.carry.style = Math.max(this.carry.style, self.state.c); for (const o of self.state.o) this.carry.seq = Math.max(this.carry.seq, o[0]); }
    const others = online.filter(m => m !== self);

    if (!this.shared) {
      if (!others.length) return;
      this.enterShared(ref);
    } else if (ref.round !== this.dir.round) {
      if (!others.length) return this.goLocal();
      this.enterShared(ref);
    }
    const d = this.dir;
    for (const id of [...d.peers.keys()]) if (!others.some(m => m.seatId === id)) d.dropPeer(id);
    for (const m of others) {
      if (!m.state || m.state.r !== ref.round) continue;
      const p = d.peers.get(m.seatId);
      if (p && p.seq === m.seq) continue;
      d.peer(m.seatId, this.names.get(m.seatId), m.state).seq = m.seq;
    }
    d.apply(ref);
  }
  enterShared(ref) {
    if (this.shared && this.seat) { this.carry.seq = Math.max(this.carry.seq, this.seat.seq); this.carry.style = Math.max(this.carry.style, this.seat.style); }
    const { room, skin, mut } = this.setup();
    const { w, me } = makePartyWorld({ venue: ref.venue, seed: (ref.start % 100000) + this.seatId, room, skin, mut });
    const row = ref.rows.find(r => r.id === this.seatId);
    if (row) me.score = row.s;
    const d = new Director(w, { now: () => this.client.now(), send: () => { this.urgent = true; } });
    this.seat = d.seat(me, this.seatId, Math.max(this.carry.seq, row?.ack ?? 0), Math.max(this.carry.style, row?.c ?? 0));
    this.shared = true; this.local = null; this.alone = 0;
    d.apply(ref);
    this.adopt(d);
    this.urgent = true; this.sendT = 0;
  }

  standings() {
    const ref = this.ref; if (!ref) return [];
    const rows = this.w.pets.map(p => ({ name: p === this.me ? 'You' : p.name, me: p === this.me, score: p.score, skin: p.skin, muts: p.muts, id: p.sid }));
    if (this.shared) for (const r of ref.rows) {
      const mine = rows.find(q => q.id === r.id);
      if (mine) { if (ref.done || !mine.me) mine.score = r.s; }
      else if (r.s > 0) rows.push({ name: this.names.get(r.id) ?? 'Moved out', me: false, score: r.s, skin: (r.k & 15) % 8, muts: [], id: r.id, left: true });
    }
    return rows.sort((a, b) => b.score - a.score || a.id - b.id);
  }

  step(dt = T.stepSec) {
    if (!this.w) return;
    if (!this.shared) { if (this.local.step(dt)) this.adopt(this.local.dir); return; }
    const ref = this.dir.ref, now = this.client.now();
    if (now >= ref.start && now < ref.end && !ref.done) this.w.step(dt);
    else { for (const p of this.w.pets) { p.px = p.x; p.py = p.y; } this.w.clearInput(this.me); this.dir.sync(); }
    this.sendT -= dt;
    if (this.room && (this.sendT <= 0 || (this.urgent && this.sendT < 0.06))) {
      if (!ref.done) this.room.send(this.dir.encode(this.seat));
      this.sendT = 0.1; this.urgent = false;
    }
    // Left on our own: head back to the bots rather than haunt an empty egg.
    if (this.humans < 2) { this.alone += dt; if (this.alone > 4 && (ref.end - now > 15000)) this.goLocal(); }
    else this.alone = 0;
    if (ref.done && now > ref.next + R.podiumMs) { this.drop(); this.goLocal(); this.timer = setTimeout(() => this.join(), 1000); }
  }
}
