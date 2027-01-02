// Link to other players. Solo play never waits on the network.
import { T } from './tuning.js';
import { R } from './rules.js';
import { heading } from './coop.js';
import { clamp, wrap } from './util.js';

export const MODES = { story: 'story-v1', coop: 'wesystem-v1' };
export const EV = { wave: 0, cheer: 1, here: 2 };
const PEERS = [0xe8b04a, 0x6fc3b8, 0x8fa8f0, 0xe88a9a, 0xa8d070, 0xc8a0e8];
export const peerColor = id => PEERS[((id % PEERS.length) + PEERS.length) % PEERS.length];
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
export function encode(g, scene, n) {
  const p = g.p, c = v => ci(v, 0, R.maxCount);
  const prog = (g.idx + (g.task ? g.task.progress : 0)) / Math.max(1, g.scene.steps.length);
  return { s: ci(scene, 0, R.maxScene), x: ci(p.x * 10, -R.lim, R.lim), z: ci(p.z * 10, -R.lim, R.lim), a: heading(p.yaw), f: (p.speed > 0.5 ? 1 : 0) | (g.mode === 'talk' ? 2 : 0) | (g.suspect > 0.5 ? 4 : 0), g: ci(prog * 100, 0, 100), d: c(n.d), c: c(n.c), k: c(n.k) };
}
export const decode = s => ({ scene: s.s ?? -1, x: s.x / 10, z: s.z / 10, yaw: s.a / 100, busy: !!(s.f & 2), g: (s.g || 0) / 100, r: s.r });
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.scene = 0;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.n = { d: 0, c: 0, k: 0 }; this.mode = MODES.story; this.ev = 0; this.sendT = 0; this.evT = 0; this.world = null; this.live = false;
    globalThis.addEventListener?.('online', () => { if (this.want && !this.room) this.join(); });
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
    const mode = game.coop ? MODES.coop : MODES.story;
    if (mode !== this.mode || (this.game && this.game !== game && game.coop)) { this.leave(); this.mode = mode; }
    this.game = game; this.scene = scene;
    if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; }
    this.join(); this.sendT = 0;
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.want = false; this.joining = false; this.waiting = false; this.roomId = null; this.drop('off'); this.game = null;
  }
  drop(status) { if (this.live && this.game?.coop) this.game.unlink(); this.live = false; this.peers.clear(); this.world = null; this.set(status); }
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
    if (first && g.coop && this.roomId !== v.roomId && (g.keeps(v.shared, me.seatId) || (this.waiting && v.shared.over))) {
      this.waiting = true; this.set('live'); return; // hold the seat without abandoning the round in hand
    }
    this.waiting = false;
    if (first) {
      if (this.live && g.coop) g.unlink();
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      const s = me.state; this.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0 };
      this.world = v.shared;
      if (g.coop) { g.v = s?.v || 0; g.h = s?.h || 0; g.link(v.shared, me.seatId); }
    } else if (g.coop) g.sync(v.shared);
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId); const q = decode(m.state);
      if (!pr) { this.peers.set(m.seatId, pr = { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Agent ').slice(0, 16), buf: [], seq: -1, speed: 0, ...q }); if (!first) this.on.join?.(pr); }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq;
        if (q.scene !== pr.scene || q.r !== pr.r) { pr.buf = []; Object.assign(pr, q); this.on.move?.(pr); }
        pr.buf.push({ t: v.serverMs, ...q }); if (pr.buf.length > 8) pr.buf.shift();
        pr.g = q.g; pr.busy = q.busy; pr.r = q.r;
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.on.part?.(pr); }
    const a = this.world, b = (this.world = v.shared);
    if (first || !a || g.coop) return;
    if (b.aids > a.aids && b.aidBy !== this.seat) this.on.aid?.(this.peers.get(b.aidBy));
    if (b.surges > a.surges) this.on.surge?.();
  }
  get here() { const g = this.game; if (!g) return []; return [...this.peers.values()].filter(p => (g.coop ? p.r === g.w.r : p.scene === this.scene)); }
  deed(n = 1) { if (this.live) this.n.d += n; }
  cleared() { if (this.live) { this.n.c++; this.flush(); } }
  give() { if (!this.live) return false; this.n.k++; this.flush(); return true; }
  emit(k) { if (this.live && this.room && this.peers.size && this.evT <= 0) { this.evT = 0.8; this.room.emit({ n: ++this.ev, k }); } }
  flush(s) { if (this.room && this.live && this.game) this.room.send(s || (this.game.coop ? this.game.state() : encode(this.game, this.scene, this.n))); }
  now() { return this.client ? this.client.now() : Date.now(); }
  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size || this.game.coop ? T.sendHz : 1); this.flush(); }
    const at = this.client.now() - T.interpS * 1000;
    for (const pr of this.peers.values()) {
      const b = pr.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 6;
      const u = B.t > A.t && !jump ? clamp((at - A.t) / (B.t - A.t), 0, 1) : 1;
      const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) pr.speed += ((jump ? 0 : Math.min(8, Math.hypot(x - pr.x, z - pr.z) / dt)) - pr.speed) * Math.min(1, dt * 8);
      pr.x = x; pr.z = z; pr.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
    }
  }
}
