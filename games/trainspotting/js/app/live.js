// Link to the live worlds. Play never waits on the network.
import { T } from '../core/tuning.js';
import { wrap } from '../core/world.js';
import { chapterIndex } from '../campaign.js';
import { isSeated } from '../core/director.js';
import { isSolemn } from '../core/script.js';
import * as R from '../play/fives-rules.js';
import { MODE, LIVE, NET, ACT, CMD, encodeCrew, decodeCrew, encodeFives, hashSet, crewName } from '../play/wire.js';
export { MODE, LIVE };

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const EV = { kick: 'shot', tackle: 'tackle', stumble: 'steal', save: 'save' };

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.game = null; this.mode = MODE;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off'; this.text = '';
    this.peers = new Map(); this.n = { d: 0, f: 0, k: 0, o: 0 }; this.sendT = 0; this.world = null; this.live = false; this.aidT = 0; this.helpT = 0; this.boost = 0;
    this.match = null; this.events = []; this.cmdN = 0; this.cmd0 = {}; this.pose = null; this.paid = 0;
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
  set(s, text) {
    text ??= { off: this.want ? (this.mode === LIVE ? 'Offline match' : '') : '', connecting: 'Connecting…', retrying: 'Reconnecting…' }[s] ?? this.text;
    if (s !== this.status || text !== this.text) { this.status = s; this.text = text; this.on.status?.(s, text); }
  }
  attach(game, mode = MODE) {
    if (this.want && mode !== this.mode) this.leave();
    this.game = game; this.mode = mode;
    if (!this.want) { this.want = true; this.stopped = false; this.failures = 0; }
    this.join(); this.sendT = 0;
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.want = false; this.joining = false; this.drop('off'); this.game = null; this.helpT = 0; this.setBoost(0);
  }
  drop(status) { this.live = false; this.peers.clear(); this.world = null; this.match = null; this.events = []; this.pose = null; this.set(status); }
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
        onEvent: (e, seat) => { const p = current() && this.live && this.peers.get(seat); if (p) p.wave = 1.6; },
      });
      if (current()) { this.room = h; this.failures = 0; this.evN = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    if (!this.want || !v?.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const first = !this.live || this.seat !== me.seatId || this.roomId !== v.roomId;
    if (first) {
      this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      const s = me.state; this.n = { d: s?.d || 0, f: s?.f || 0, k: s?.k || 0, o: 0 }; this.world = v.shared;
      this.match = null; this.events = []; this.cmdN = s?.n || 0; this.cmd0 = {}; this.pose = null; this.paid = v.shared.r?.n || 0;
    }
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || (this.mode === MODE && !m.state)) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      if (this.mode === LIVE) { if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: crewName(m.name) }); if (!first) this.on.toast?.(`${p.name} joins the match`); } continue; }
      const q = decodeCrew(m.state);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: crewName(m.name), buf: [], seq: -1, speed: 0, wave: 0, ...q }); if (!first) this.on.toast?.(`${p.name} joined the crew`); }
      if (m.seq !== p.seq) {
        p.seq = m.seq;
        if (q.set !== p.set || q.ch !== p.ch) { p.buf = []; Object.assign(p, q); }
        p.buf.push({ t: v.serverMs, ...q }); if (p.buf.length > 8) p.buf.shift();
        p.act = q.act; p.sc = q.sc;
      }
    }
    for (const id of this.peers.keys()) if (!seen.has(id)) this.peers.delete(id);
    const a = this.world, b = this.world = v.shared;
    if (this.mode === LIVE) this.mirror(b, first); else if (!first && a) this.news(a, b);
    this.label();
  }
  label() {
    const n = this.peers.size, w = this.world; if (!w) return;
    if (this.mode === LIVE) return this.set('live', n ? `Live · ${n + 1} players` : 'Live · waiting for rivals');
    if (!n) return this.set('live', 'Crew: just you');
    const sh = w.shout;
    this.set('live', `Crew of ${n + 1}\n` + (sh.live ? (sh.by.includes(this.seat) ? `Chipped in ${sh.by.length}/${sh.need}` : `Whose round? Chip in! ${sh.by.length}/${sh.need}`) : w.until ? 'The crew has your back' : `Kitty ${w.kitty}/${NET.goal}`));
  }
  news(a, b) {
    if (b.aids > a.aids && b.aidBy !== this.seat) { const p = this.peers.get(b.aidBy); if (p) p.wave = 1.6; this.helpT = 15; this.on.toast?.(`${p?.name || 'The crew'} lent you a hand`, 'good'); }
    if (b.boosts > a.boosts) this.on.toast?.('The kitty is full: the crew has your back', 'good');
    if (b.shout.live && (!a.shout.live || a.shout.n !== b.shout.n)) this.on.toast?.('Whose round is it? Chip in with the crew');
    if (!b.shout.live && b.shout.n && (a.shout.live || a.shout.n !== b.shout.n)) this.on.toast?.(b.shout.won ? 'Round bought. Cheers!' : 'Nobody got a round in', b.shout.won ? 'good' : '');
  }
  setBoost(v) { if (v !== this.boost) { this.boost = v; this.on.boost?.(v); } }

  // ---- crew
  state() {
    const g = this.game; if (!g?.me) return null; const b = g.me.b;
    const act = g.mode === 'fail' ? ACT.down : g.mode !== 'play' || g.me.hidden || isSolemn(g) || b.free || isSeated(g.me) ? ACT.hidden : g.talk || g.choice ? ACT.talk : g.game ? ACT.game : !g.roam ? ACT.hidden : g.me.gait === 'sneak' ? ACT.sneak : b.speed > 0.3 ? ACT.move : ACT.idle;
    return { ch: Math.max(0, chapterIndex(g.ch.id)), sc: g.si, set: hashSet(g.sc.set), x: b.x, y: b.y, z: b.z, ry: b.ry, act };
  }
  // Crew members on their feet in the same place.
  here(g) {
    if (!g?.sc || g.talk || g.frozen || isSolemn(g) || !(g.roam || g.game?.controls.move === true)) return [];
    const set = hashSet(g.sc.set);
    return [...this.peers.values()].filter(p => p.set === set && (p.act <= ACT.sneak || p.act === ACT.game));
  }
  deed(n = 1) { if (this.live && this.mode === MODE) this.n.d += n; }
  cleared() { if (this.live && this.mode === MODE) { this.n.f++; this.flush(); } }
  // Returns what happened, or false.
  aid() {
    if (!this.live || this.mode !== MODE) return false;
    const sh = this.world?.shout;
    if (sh?.live && this.n.o !== sh.n) { this.n.o = sh.n; this.flush(); this.wave(); return 'You chipped in'; }
    if (!this.peers.size) { this.on.toast?.('Nobody else is in the crew yet'); return false; }
    if (this.aidT > 0) { this.on.toast?.(`Give it ${Math.ceil(this.aidT)} seconds`); return false; }
    this.aidT = NET.aidMs / 1000; this.n.k++; this.flush(); this.wave(); return 'You gave the crew a hand';
  }
  wave() { if (this.room && this.peers.size) try { this.room.emit({ n: ++this.evN, k: 0 }); } catch { /* optional */ } }

  // ---- fives
  mirror(s, first) {
    const old = this.match && { phase: this.match.phase, score: this.match.score.slice(), round: this.match.round, acts: this.match.players.map(p => p.actN) };
    const m = this.match = R.restore(s, this.match);
    if (old && !first) {
      m.players.forEach((p, i) => { if (p.actN !== old.acts[i] && EV[p.act]) this.events.push({ k: p.act === 'kick' && Math.hypot(m.ball.vx, m.ball.vz) < 16 ? 'pass' : EV[p.act], slot: i, x: p.x, z: p.z }); });
      for (const t of [0, 1]) if (m.round === old.round && m.score[t] > old.score[t]) this.events.push({ k: 'goal', team: t, slot: m.ball.by, x: m.ball.x, z: m.ball.z });
      if (m.round !== old.round) this.events.push({ k: 'start', slot: -1, x: 0, z: 0 });
    }
    if (s.r && s.r.n !== this.paid) {
      this.paid = s.r.n; const mine = s.r.p.find(p => p[0] === this.seat);
      if (mine) { this.events.push({ k: 'over', slot: -1, x: 0, z: 0, points: mine[2], team: mine[1], score: s.r.s }); }
    }
    if (this.events.length > 20) this.events.splice(0, this.events.length - 20);
  }
  drain() { const e = this.events; this.events = []; return e; }
  cmd(c) {
    const p = this.match && R.slotOf(this.match, this.seat); if (!p) return;
    this.pose = { x: c.x, z: c.z, ry: c.ry, speed: c.speed, warp: c.warp ?? p.warp };
    const k = c.kick ? CMD.kick : c.pass ? CMD.pass : c.tackle ? CMD.tackle : 0;
    if (k) { this.cmdN++; this.cmd0 = { k, kx: c.kx, kz: c.kz, power: c.power }; this.flush(); }
  }

  flush() {
    if (!this.room || !this.live || !this.game) return;
    if (this.mode === LIVE) { if (this.pose) this.room.send(encodeFives(this.pose, this.cmdN, this.cmd0)); return; }
    const s = this.state(); if (s) this.room.send(encodeCrew(s, this.n));
  }
  update(dt) {
    this.aidT -= dt; this.helpT -= dt;
    if (this.want && !this.client && this.unavailable) this.set('off');
    this.setBoost(this.mode === MODE && this.live ? (this.world?.until ? 0.2 : this.helpT > 0 ? 0.12 : 0) : 0);
    if (!this.live || !this.game) return;
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / (this.mode === LIVE ? 10 : this.peers.size ? T.sendHz : 1); this.flush(); }
    if (this.mode === LIVE) { // carry the ball on between snapshots
      const m = this.match, b = m?.ball; if (b && b.owner < 0 && m.phase === 'play') { b.x += b.vx * dt; b.z += b.vz * dt; b.y = Math.max(0.11, b.y + b.vy * dt); if (b.y > 0.11) b.vy -= R.F.gravity * dt; }
      if (m) for (const p of m.players) if (p.speed > 0.5 && m.phase === 'play') { p.x += Math.sin(p.ry) * p.speed * dt; p.z += Math.cos(p.ry) * p.speed * dt; }
      return;
    }
    const at = this.client.now() - T.interpSec * 1000 - 50;
    for (const p of this.peers.values()) {
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], jump = Math.hypot(B.x - A.x, B.z - A.z) > 30;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u, z = A.z + (B.z - A.z) * u;
      if (dt > 0) p.speed += (Math.min(30, Math.hypot(x - p.x, z - p.z) / dt) - p.speed) * Math.min(1, dt * 8);
      p.x = x; p.y = y; p.z = z; p.ry = A.ry + wrap(B.ry - A.ry) * u;
    }
  }
}
