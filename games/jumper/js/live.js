// Link to other jumpers. Solo play never waits on the network.
import { T } from './tuning.js';
import { R } from './rules.js';
import { SET_IDS } from './sets.js';
import { clamp } from './util.js';

export const MODES = { story: 'story-v1', relay: 'relay-v1' };
export const EV = { wave: 0, cheer: 1, here: 2, thanks: 3 };
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
export function encode(g, scene, n) {
  const p = g.p, c = v => ci(v, 0, R.maxCount);
  return { s: ci(scene, 0, R.maxScene), l: ci(SET_IDS.indexOf(g.L.id), 0, 127), x: ci(p.x * 10, -R.lim, R.lim), y: ci(p.y * 10, -R.lim, R.lim),
    f: (p.face < 0 ? 1 : 0) | (p.speed > 0.5 ? 2 : 0) | (p.carry ? 4 : 0) | (g.talk ? 8 : 0), g: ci(g.progress * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k) };
}
export const decode = s => ({ scene: s.s ?? -1, set: s.l === undefined ? '' : SET_IDS[s.l], x: s.x / 10, y: s.y / 10, face: s.f & 1 ? -1 : 1, carry: !!(s.f & 4), busy: !!(s.f & 8), g: (s.g || 0) / 100, r: s.r });

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.scene = 0;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0 }; this.mode = MODES.story; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
    addEventListener('online', () => { if (this.want && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.want || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach(game, scene) {
    const mode = game.relay ? MODES.relay : MODES.story;
    if (mode !== this.mode) { this.leave(); this.mode = mode; }
    this.game = game; this.scene = scene; if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; } this.join(); this.sendT = 0; }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.want = false; this.joining = false; this.waiting = false; this.roomId = null; this.drop('off'); this.game = null;
  }
  drop(status) { if (this.live && this.game?.relay) this.game.unlink(); this.live = false; this.peers.clear(); this.world = null; this.set(status); }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.mode, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && this.live) { const pr = this.peers.get(seat); if (pr) this.on.event?.(e.k, pr); } },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    if (!this.want || !v.shared || !this.game) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const g = this.game, first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first && g.relay && this.roomId !== v.roomId && (g.keeps(v.shared, me.seatId) || this.waiting && v.shared.over)) {
      // hold the seat without leaving the round in hand, until someone else turns up
      this.waiting = true; this.set('live'); return;
    }
    this.waiting = false;
    if (first) {
      if (this.live && g.relay) g.unlink();
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      const s = me.state; this.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0 };
      this.world = v.shared;
      if (g.relay) { g.v = s?.v || 0; g.link(v.shared, me.seatId); }
    } else if (g.relay) g.sync(v.shared);
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      const q = decode(m.state);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Jumper ').slice(0, 16), buf: [], seq: -1, speed: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.scene !== pr.scene || q.set !== pr.set) { const moved = q.scene !== pr.scene; pr.buf = []; Object.assign(pr, q); if (moved) this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.g = q.g; pr.carry = q.carry; pr.busy = q.busy; pr.r = q.r;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = this.world = v.shared;
    if (first || !a || g.relay) return;
    if (b.aids > a.aids && b.aidBy !== this.seat) this.on.aid?.(this.peers.get(b.aidBy));
    if (b.surges > a.surges) this.on.surge?.();
  }
  // Others in the same place.
  get here() { const g = this.game; if (!g) return []; return [...this.peers.values()].filter(p => (g.relay ? p.r === g.w.r : p.set === g.L.id)); }
  deed(n = 1) { if (this.live) this.n.d += n; }
  cleared() { if (this.live) { this.n.c++; this.flush(); } }
  give() { if (!this.live) return false; this.n.k++; this.flush(); return true; }
  emit(k) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.8; this.room.emit({ n: ++this.ev, k }); } }
  flush(s) { if (this.room && this.live && this.game) this.room.send(s || (this.game.relay ? this.game.state() : encode(this.game, this.scene, this.n))); }
  now() { return this.client ? this.client.now() : Date.now(); }

  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size || this.game.relay ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpS * 1000;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.hypot(B.x - A.x, B.y - A.y) > 2.5;
      const u = B.t > A.t && !jump ? clamp((at - A.t) / (B.t - A.t), 0, 1) : jump && at < B.t ? 0 : 1;
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u;
      if (Math.hypot(x - pr.x, y - pr.y) > 2.5) { this.on.jumped?.(pr, { x: pr.x, y: pr.y }, { x, y }); pr.speed = 0; }
      else if (dt > 0) pr.speed += (Math.min(8, Math.abs(x - pr.x) / dt) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.y = y; pr.face = B.face;
    }
  }
}
