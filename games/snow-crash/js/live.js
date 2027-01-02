// Live link for the campaign network and Street Run. Play never waits on it.
import { T } from '../core/tuning.js';
import { CIC, RUN, NET, FLAG, EMOTES, cic, packPose, unpackPose, ci } from '../core/net.js';
import { wrap } from '../core/util.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
// What each deed is worth toward the shared charge.
const WORTH = { near: 3, trick: 3, wreck: 8, parry: 4, perfect: 4, down: 4, boom: 6, item: 5, mark: 2, ring: 2, good: 3, clash: 6, pick: 0.4, hit: 0.5, poon: 1, win: 10, open: 2 };
const label = n => String(n || 'Guest').replace(/^Guest-/, 'Agent ').slice(0, 14);

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.mode = null; this.game = null; this.race = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.w = null; this.seat = 0; this.ev = 0; this.sendT = 0;
    this.c = 0; this.d = 0; this.cf = 0; this.surges = -1; this.seen = {}; this.act = 0;
    // offline, the same charge rules run locally
    this.local = cic.initial(); this.localPrev = null; this.clock = 1000;
    globalThis.addEventListener?.('online', () => { if (this.mode && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.mode || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.mode) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach(mode) { if (this.mode === mode && (this.room || this.joining)) return; this.leave(); this.mode = mode; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { const r = this.room; this.room = null; try { r.leave(); } catch { /* gone */ } }
    this.drop('off'); this.mode = null; this.joining = false; this.known = false;
  }
  drop(status) {
    this.clearPeers(); this.live = false; this.w = null; this.surges = -1; this.seen = {}; this.set(status);
  }
  clearPeers() { for (const id of this.peers.keys()) this.game?.peers.delete(id); this.peers.clear(); }
  bind(g, race = null) { this.clearGamePeers(); this.game = g; this.race = race; this.seen = {}; }
  clearGamePeers() { if (this.game) for (const id of this.peers.keys()) this.game.peers.delete(id); }

  async join() {
    if (!this.mode || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(this.mode, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current() && EMOTES[e.k]) this.on.emote?.(this.name(seat), EMOTES[e.k], seat); },
      });
      if (current()) { this.room = h; this.failures = 0; this.ev = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }
  name(id) { return +id === this.seat ? 'You' : this.peers.get(+id)?.name || this.names?.[id] || 'Agent'; }
  now() { return this.live ? this.client.now() : this.clock; }
  get count() { return this.live ? this.peers.size + 1 : 1; }

  sync(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me || !v.shared) return;
    if (!this.live || this.seat !== me.seatId) {
      this.clearPeers(); this.seat = me.seatId; this.live = true; this.surges = v.shared.surges ?? -1; this.seen = {}; this.known = false;
      if (me.state?.c !== undefined) { this.c = Math.max(this.c, me.state.c); this.d = Math.max(this.d, me.state.d); }
    }
    this.set('live');
    this.names = {};
    const seen = new Set(); let slot = 0;
    for (const m of v.members) {
      this.names[m.seatId] = label(m.name); slot++;
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: label(m.name), buf: [], seq: -1, slot, p: unpackPose(m.state.p) }); if (this.known) this.on.join?.(p.name); }
      if (m.seq !== p.seq) {
        const s = m.state; p.seq = m.seq;
        const key = s.b ?? s.r; if (key !== p.b) { p.buf = []; p.b = key; }
        p.g = s.g ?? 0; p.f = s.f; p.tow = !!(s.f & FLAG.TOW); p.act = s.f & FLAG.ACT ? (p.act || 0) + 1 : 0;
        p.buf.push({ t: v.serverMs, p: unpackPose(s.p) }); if (p.buf.length > 8) p.buf.shift();
      }
    }
    this.known = true;
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); this.game?.peers.delete(id); }
    this.adopt(v.shared);
  }
  adopt(w) {
    this.w = w;
    if (w.surges === undefined) return;
    if (this.surges >= 0 && w.surges > this.surges) this.surge(w);
    this.surges = w.surges;
    const g = this.game; if (!g) return;
    for (const id in w.hits) {
      if (+id === this.seat) continue;
      const [b, d] = w.hits[id], was = this.seen[id];
      if (b === g.id && was && was[0] === b && d > was[1]) assist(g, d - was[1], this.name(id));
      this.seen[id] = [b, d];
    }
  }
  surge(w) {
    const g = this.game; if (!g) return;
    g.surge = NET.surgeMs / 1000; g.heal?.(25);
    this.on.surge?.(this.live ? this.name(w.by) : 'You');
  }
  get charge() { const w = this.live && this.w?.goal ? this.w : this.local; return w.until ? 1 : Math.min(1, w.charge / w.goal); }

  // Feed simulation events into the shared tallies.
  note(e) {
    const g = this.game; if (!g || this.race) return;
    if (WORTH[e.type]) { this.cf += WORTH[e.type]; const n = Math.floor(this.cf); this.c = Math.min(NET.maxCount, this.c + n); this.cf -= n; }
    if (e.type === 'swing' || e.type === 'fire' || e.type === 'dash') this.act = 0.25;
    if (e.type === 'fire' && e.f) this.d += T.shotDamage;
    if (e.type === 'hit' && g.mode === 'duel') this.d += e.heavy ? 20 : 10;
    if (e.type === 'down' && g.mode === 'duel') this.d += 20;
    this.d = Math.min(NET.maxCount, Math.round(this.d));
  }
  state() {
    if (this.mode === RUN || this.race) return this.race ? this.race.state() : null;
    const g = this.game; if (!g || g.id === undefined || g.id < 0) return null;
    const f = (this.act > 0 ? FLAG.ACT : 0) | (g.boosting ? FLAG.BOOST : 0) | (g.tow ? FLAG.TOW : 0) | (g.state === 'lost' ? FLAG.DOWN : 0);
    return { b: ci(g.id, 0, NET.maxBeat), p: packPose(g.pose()), f, g: ci(g.progress * 100, 0, 100), c: this.c, d: this.d };
  }
  flush() { const s = this.state(); if (s && this.room && this.live) this.room.send(s); }
  emote(k) { if (this.live && this.room) { this.room.emit({ n: ++this.ev, k }); return true; } return false; }

  update(dt) {
    this.clock += dt * 1000; this.act -= dt;
    const g = this.game; if (!g) return;
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / (g.manualLines ? 2 : T.sendHz);
      if (this.live) this.flush();
      else if (!this.race) { const s = this.state(); if (s) { cic.tick(this.local, this.clock); cic.reduce(this.local, s, this.localPrev, { seatId: 1, now: this.clock }); this.localPrev = s; if (this.local.surges !== (this.ls || 0)) { this.ls = this.local.surges; this.surge(this.local); } } }
    }
    if (!this.live) return;
    const at = this.client.now() - T.interpDelayMs, key = this.race ? this.race.round : g.id;
    for (const [id, p] of this.peers) {
      if (p.b !== key || !p.buf.length) { g.peers.delete(id); continue; }
      const b = p.buf; let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = Math.abs(B.p[0] - A.p[0]) + Math.abs(B.p[2] - A.p[2]) > 60;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const out = A.p.map((a, k) => a + (B.p[k] - a) * u);
      if (g.camYaw !== undefined) out[3] = A.p[3] + wrap(B.p[3] - A.p[3]) * u;
      if (g.track && at > B.t) out[0] += Math.min(0.5, (at - B.t) / 1000) * B.p[4];
      p.p = out; g.peers.set(id, p);
    }
  }
}

// Damage a partner dealt in the same fight lands on your foes too.
export function assist(g, d, who) {
  if (g.over || !g.foes) return;
  d *= 0.5;
  if (g.mode === 'duel') {
    const f = g.tgt && !g.tgt.K.ranged ? g.tgt : g.alive[0]; if (!f) return;
    f.hp -= d; f.flash = 1;
    if (f.hp <= 0) { f.hp = 0; f.st = 'down'; f.t = 0; g.emit('down', { f, n: 0, last: false, by: who }); }
    else g.emit('assist', { f, who });
  } else if (g.mode === 'shoot') {
    const f = g.on || g.foes.find(f => f.st !== 'down'); if (!f) return;
    f.hp -= d; f.flash = 1;
    if (f.hp <= 0) { f.hp = 0; f.st = 'down'; f.t = 0; g.kills++; g.emit('boom', { f, n: 0, by: who }); }
  }
}
export { CIC, RUN };
