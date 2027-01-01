// Pantheon session: fight beside allied bots at once, look for a live room in
// the background, and move to the shared battle when another person arrives.
import { T } from './tuning.js';
import { R } from './referee.js';
import { LocalRoom, Mirror, makeArena, godFor } from './coop.js';
import { callsign, GODS } from './content.js';
import { clamp } from './util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];
export const MODE = 'pantheon-v1';

export class Session {
  constructor({ onWorld, setup }) {
    Object.assign(this, { onWorld, setup, client: null, room: null, local: null, dir: null, w: null, me: null });
    this.epoch = 0; this.errors = 0; this.humans = 1; this.alone = 0; this.sendT = 0; this.evN = 0; this.evT = 0;
    this.active = this.connected = this.stopped = this.joining = this.shared = false;
    this.names = new Map();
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
  get now() { return this.shared ? this.client.now() : this.local?.clock ?? 0; }
  get over() { return !!this.ref?.done; }

  start() { this.active = true; this.stopped = false; this.errors = 0; this.goLocal(); this.join(); }
  stop() { this.active = false; this.drop(); this.local = this.dir = this.w = this.me = null; this.shared = false; }
  suspend() { this.drop(); this.lost(); }
  resume() { if (this.active) this.join(); }
  skip() { if (!this.shared || this.humans < 2) { if (this.shared) { this.drop(); this.timer = setTimeout(() => this.join(), 500); } this.goLocal(); } }

  goLocal() {
    this.shared = false; this.alone = 0;
    this.local = new LocalRoom({ seed: (Math.random() * 2 ** 31) >>> 0, ...this.setup() });
    this.adopt(this.local.dir);
  }
  adopt(dir) { this.dir = dir; this.w = dir.w; this.me = dir.w.me; this.onWorld(this.w, this.me); }
  drop() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    try { r?.leave(); } catch { /* already gone */ }
    this.connected = false; this.humans = 1;
  }
  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer); this.joining = true;
    const epoch = this.epoch; let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.lost();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 800 * 2 ** this.errors++)) + Math.random() * 300);
    };
    try {
      let early = null, ready = false;
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (ready) this.onView(v); else early = v; },
        onEvent: (e, id) => { if (current() && this.shared) this.dir?.peerShot(id, e); },
        onClose: r => retry(r),
      });
      if (current()) { this.room = room; this.errors = 0; this.seatId = room.seatId; this.ack = 0; ready = true; this.onView(early ?? room.view); }
      else if (!closed) room.leave();
    } catch (err) { retry(err?.code, err?.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch && this.active && !this.room) this.timer = setTimeout(() => this.join(), 400);
    }
  }
  lost() {
    const was = this.shared; this.connected = false; this.humans = 1;
    if (was && this.active) { this.dir?.clearPeers(); this.goLocal(); }
  }

  onView(v) {
    const ref = v?.shared; if (!ref || !this.active) return;
    const online = v.members.filter(m => m.online), self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.lost();
    this.connected = true; this.humans = online.length; this.seatId = self.seatId;
    if (this.names.size > 64) this.names.clear();
    for (const m of v.members) this.names.set(m.seatId, callsign(m.playerId));
    for (const o of self.state?.o ?? []) this.ack = Math.max(this.ack, o[0]);
    const others = online.filter(m => m !== self);
    if (!this.shared) { if (!others.length || !ref.on) return; this.enter(ref, others); }
    else if (ref.round !== this.dir.round) { if (!others.length) return this.goLocal(); this.enter(ref, others); }
    const d = this.dir;
    // Two players who chose the same god: the later seat takes a free one.
    const taken = new Set(others.filter(m => m.seatId < this.seatId && m.state?.r === ref.round).map(m => m.state.g));
    if (taken.has(this.me.gi)) {
      let g = this.me.gi; for (let i = 0; i < 6 && taken.has(g); i++) g = (g + 1) % 6;
      Object.assign(this.me, { gi: g, god: GODS[g].id, col: GODS[g].col }); this.sendT = 0;
    }
    for (const id of [...d.peers.keys()]) if (!others.some(m => m.seatId === id)) d.dropPeer(id);
    for (const m of others) {
      if (!m.state || m.state.r !== ref.round) continue;
      const p = d.peers.get(m.seatId); if (p && p.seq === m.seq) continue;
      d.peer(m.seatId, this.names.get(m.seatId), m.state).seq = m.seq;
    }
    d.apply(ref);
  }
  enter(ref, others) {
    if (this.shared && this.seat) this.ack = Math.max(this.ack, this.seat.seq);
    const { god } = this.setup();
    const g = god;
    const w = makeArena(ref.round * 31 + this.seatId);
    const me = godFor(w, g, { x: 450 + ((this.seatId * 170) % 700) });
    const d = new Mirror(w, { now: () => this.client.now() });
    const row = ref.rows.find(r => r.id === this.seatId);
    this.seat = d.seat(me, this.seatId, Math.max(this.ack, row?.ack ?? 0));
    this.shared = true; this.local = null; this.alone = 0; this.sendT = 0;
    d.apply(ref); this.adopt(d);
  }

  // Forward a throttled copy of our own bolts so others see them fly.
  relay(e) {
    if (!this.shared || !this.room || e.h !== this.me || e.ghost) return;
    const big = e.type === 'smite';
    if (!big && (e.type !== 'shoot' || this.evT > 0)) return;
    this.evT = 0.2;
    this.room.emit?.({ n: ++this.evN, x: clamp(Math.round(e.x), -200, R.W + 200), y: clamp(Math.round(e.y), -200, 1400), a: big ? 0 : clamp(Math.round(e.ang * 100), -400, 400), k: big ? 2 : e.heavy ? 1 : 0 });
  }

  standings() {
    const ref = this.ref; if (!ref) return [];
    return ref.rows.filter(r => r.s > 0 || ref.live.includes(r.id)).map(r => {
      const h = this.dir.heroBy(r.id), mine = h === this.me;
      return { id: r.id, me: mine, name: mine ? 'You' : h?.name ?? this.names.get(r.id) ?? 'Departed', score: r.s, kills: r.k, g: h?.gi ?? r.g, god: GODS[h?.gi ?? r.g]?.name };
    }).sort((a, b) => b.score - a.score || a.id - b.id);
  }

  step(dt = T.stepSec) {
    if (!this.w) return;
    if (!this.shared) { if (this.local.step(dt)) this.adopt(this.local.dir); return; }
    this.w.step(dt); this.evT -= dt; this.sendT -= dt;
    if (this.room && this.sendT <= 0) { this.sendT = 0.1; if (!this.ref.done) this.room.send(this.dir.encode(this.seat)); }
    if (this.humans < 2) { this.alone += dt; if (this.alone > 6 && !this.ref.done) { this.goLocal(); } }
    else this.alone = 0;
  }
}
