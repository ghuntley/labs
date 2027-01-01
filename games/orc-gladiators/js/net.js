// Connection to the shared pit. Local play never waits for it.
import { T } from './tuning.js';
import { MODE, MAX_OPS, Mirror, packPose, seedOps } from './wire.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid', 'left'];

export class Link {
  /** hooks: { local() -> {sim, me}, shared(mirror, me), solo(), status(s, n), emote(seat, k) } */
  constructor(hooks) {
    this.hooks = hooks; this.client = null; this.room = null; this.on = false; this.epoch = 0; this.fails = 0; this.status = 'off'; this.count = 0;
    this.reset();
    globalThis.addEventListener?.('online', () => { if (this.on && !this.room && !this.stopped) { this.fails = 0; this.join(); } });
  }
  reset() { this.live = false; this.q = []; this.n = 0; this.gen = -1; this.mirror = null; this.seedKey = ''; this.sendT = 0; this.seat = 0; this.evN = 0; this.me = 0; }
  set(s) { this.status = s; this.hooks.status?.(s, this.count); }
  setClient(c) {
    this.client = c;
    c.onStatus(s => { if (!this.on) return; if (s === 'retrying' || s === 'offline') this.drop('retrying'); });
    if (this.on) this.join();
  }

  unavailable() { this.none = true; if (this.on) this.set('offline'); }
  attach() { this.leave(); this.on = true; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer); this.joining = false;
    const r = this.room; this.room = null;
    if (r) try { r.leave(); } catch { /* already gone */ }
    this.on = false; this.drop('off');
  }
  drop(status) {
    if (this.mirror) { const m = this.mirror, me = this.me; this.mirror = null; if (me) this.hooks.solo(m, me); }
    const { n, evN, seat } = this; this.reset(); Object.assign(this, { n, evN, lastSeat: seat || this.lastSeat });
    this.count = 0; this.set(status);
  }
  async join() {
    if (!this.on || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.none ? 'offline' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!cur()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(15000, 1000 * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (cur() && this.room) this.sync(v); },
        onClose: retry,
        onEvent: (e, seat) => { if (cur() && this.mirror) this.hooks.emote?.(seat, e.k); },
      });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  get shared() { return !!this.mirror && !!this.me; }

  sync(v) {
    const w = v.shared, mine = v.members.find(m => m.playerId === this.client.playerId);
    if (!w || !mine) return;
    const acked = mine.state?.n ?? 0;
    if (!this.live) { this.live = true; if (this.lastSeat !== mine.seatId) { this.n = 0; this.evN = 0; } this.seat = mine.seatId; this.n = Math.max(this.n, acked); this.q = []; }
    this.q = this.q.filter(o => o.seq > acked);
    const count = v.members.filter(m => m.online).length;
    if (w.gen !== this.gen) {
      const had = this.mirror;
      if (had && !w.on) { this.mirror = null; if (this.me) this.hooks.solo(had, this.me); this.me = 0; }
      this.gen = w.gen; this.seedKey = ''; this.q = [];
      if (w.on) { this.mirror = new Mirror(); this.me = 0; }
      this.sendT = 0;
    }
    if (this.mirror && w.on) {
      const m = this.mirror;
      for (const p of v.members) m.names[p.seatId] = p.name;
      if (!this.me) { const r = w.h.find(r => r[1] === this.seat); if (r) { m.me = r[0]; } }
      m.apply(w);
      if (!this.me && m.me) { this.me = m.me; const h = m.unit(this.me); h.x = h.tx; h.z = h.tz; h.face = h.tface; h.warped = false; this.hooks.shared(m, h); }
    }
    if (count !== this.count || this.status !== 'live') { this.count = count; this.set('live'); }
  }
  send(op) { if (!this.live) return; if (this.q.length < 40) this.q.push({ seq: ++this.n, op }); this.urgent = true; }
  emote(k) {
    const now = performance.now();
    if (!this.room || !this.mirror || now - (this.emoteAt || 0) < 1000) return;
    this.emoteAt = now; this.room.emit({ n: ++this.evN, k });
  }

  update(dt) {
    if (!this.live || !this.room) return;
    this.sendT -= dt;
    if (this.sendT <= 0 || this.urgent) this.flush();
  }
  flush() {
    if (!this.live || !this.room) return;
    this.urgent = false;
    let h, y = 0;
    if (this.mirror) { h = this.me ? this.mirror.unit(this.me) : this.hooks.local().me; y = h.y || 0; this.sendT = 1 / T.sendHz; }
    else {
      const L = this.hooks.local(); h = L.me; this.sendT = 0.5;
      const key = `${L.sim.wave}|${L.sim.phase}|${h.gold}|${h.talents}|${h.boons.length}|${h.cls}`;
      if (key !== this.seedKey) { this.seedKey = key; for (const op of seedOps(L.sim, h)) this.q.push({ seq: ++this.n, op }); }
    }
    // stay inside the 256-byte budget
    const pkt = { g: Math.max(0, this.gen), c: h.cls + 8 * ((h.skin || 0) & 7), p: packPose(h, y), n: this.q.length ? this.q[0].seq - 1 : this.n, q: [] };
    for (const o of this.q.slice(0, MAX_OPS)) {
      pkt.q.push(o.op); pkt.n = o.seq;
      if (JSON.stringify(pkt).length > 250) { pkt.q.pop(); pkt.n = o.seq - 1; break; }
    }
    this.room.send(pkt);
  }
}
