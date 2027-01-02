// Link to the shared OASIS. Solo play never waits on the network.
import { T } from '../core/tuning.js';
import { MODE, R, OP, EV, EMOTES, PHRASES } from '../core/live.js';
import { ZONES, ZONE_IDS } from '../core/zones.js';
import { ABILITIES, GIANT_ABILITIES } from '../core/data.js';
import { wrap, dist } from '../core/util.js';

export const PEER_ANIM = ['move', 'strike', 'heavy', 'shoot', 'cast', 'nova', 'channel', 'dash', 'dodge', 'dead', 'air', 'ride', 'wave', 'cheer', 'dance', 'bow', 'point', 'think', 'fly'];
export const PEER_FORM = [null, 'mech', 'mech_s', 'ultra'];
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export function pose(g, n, q, emote) {
  const p = g.sim.p;
  let a = p.dead > 0 ? 'dead' : p.mount ? 'ride' : p.flying ? 'fly' : !p.ground ? 'air' : emote && p.st === 'move' ? emote : p.st;
  a = Math.max(0, PEER_ANIM.indexOf(a));
  return {
    p: [ZONES[g.zone].i, ci(p.x * 10, -R.lim, R.lim), ci(p.y * 10, -R.lim, R.lim), ci(p.z * 10, -R.lim, R.lim), ci(wrap(p.a) * 100, -400, 400), a, ci(p.speed || 0, 0, 100)],
    c: [ci(g.d.skin, 0, 15), ci(g.d.lvl, 1, R.maxLevel), ci(g.d.ch, 0, R.chapters), ci(g.score, 0, R.maxScore), Math.max(0, PEER_FORM.indexOf(p.form))],
    n, q,
  };
}
export function readPose(s) {
  const [z, x, y, zz, a, anim, speed] = s.p, [skin, lvl, ch, score, form] = s.c;
  return { zone: ZONE_IDS[z] || 'incipio', x: x / 10, y: y / 10, z: zz / 10, a: a / 100, anim, speed, skin, lvl, ch, score, form };
}
export function enqueue(queue, cmd, locked) {
  if (cmd[0] === OP.HIT) for (let i = queue.length - 1; i >= locked; i--) {
    const c = queue[i];
    if (c[0] === OP.HIT && c[1] === cmd[1] && c[2] + cmd[2] <= R.maxHit) { c[2] += cmd[2]; return; }
  }
  if (queue.length < 20) queue.push(cmd.slice());
}

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.peers = new Map(); this.queue = []; this.ack = 0; this.sent = 0; this.ev = 0; this.sendT = 0; this.evT = 0; this.healT = 0;
    globalThis.addEventListener?.('online', () => { if (this.game && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.game?.net) this.game.detach();
    this.live = false; this.peers.clear(); this.queue = []; this.sent = 0; this.set(status);
  }
  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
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
      const h = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.sync(v); },
        onClose: reason => retry(reason),
        onEvent: (e, seat) => { if (current()) this.receive(e, seat); },
      });
      if (current()) { this.room = h; this.failures = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const g = this.game; if (!g || !v.shared?.b) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      if (g.net) g.detach();
      this.queue = []; this.sent = 0; this.ack = confirmed; this.peers.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true;
      this.rallyT = v.shared.rally?.t || 0;
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let pr = this.peers.get(m.seatId);
      if (!pr) {
        this.peers.set(m.seatId, pr = { buf: [], seq: -1, out: { id: m.seatId, name: String(m.name).replace(/^Guest-/, 'Gunter ').slice(0, 16), ...readPose(m.state) } });
        g.peers.set(m.seatId, pr.out);
        if (g.net) g.emit('peerjoin', { p: pr.out });
      }
      if (m.seq !== pr.seq) { pr.seq = m.seq; pr.buf.push({ t: v.serverMs, ...readPose(m.state) }); if (pr.buf.length > 8) pr.buf.shift(); }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { const pr = this.peers.get(id); this.peers.delete(id); g.peers.delete(id); g.emit('peerleft', { p: pr.out }); }
    if (!g.net) g.attach({ w: v.shared, seat: me.seatId, now: () => this.client.now(), send: c => enqueue(this.queue, c, this.sent) });
    else g.net.w = v.shared;
    const r = v.shared.rally;
    if (r && r.t > this.rallyT) { this.rallyT = r.t; const p = g.peers.get(r.id); if (p) g.emit('rally', { p, zone: ZONE_IDS[r.z] }); }
  }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g?.sim) return;
    const n = this.sent || Math.min(R.maxCmds, this.queue.length);
    if (this.room.send(pose(g, this.ack + n, this.queue.slice(0, n), this.emote?.()))) this.sent = n;
  }
  emit(k, v = 0, t = 0) {
    if (!this.live || !this.room || !this.peers.size) return;
    if (k === EV.CAST && this.evT > 0) return;
    if (k === EV.HEAL) { if (this.healT > 0) return; this.healT = R.healGapMs / 1000; }
    this.evT = 0.4;
    this.room.emit({ n: ++this.ev, k, v: ci(v, 0, 15), t: ci(t, 0, 1e9) });
  }
  receive(e, seat) {
    const g = this.game, p = g?.peers.get(seat); if (!p || !g.sim) return;
    const here = p.zone === g.zone, at = { x: p.x, y: p.y, z: p.z, a: p.a };
    if (e.k === EV.SAY && PHRASES[e.v]) g.emit('peersay', { p, i: e.v, here });
    else if (!here) return;
    else if (e.k === EV.EMOTE && EMOTES[e.v]) g.emit('peeremote', { p, e: EMOTES[e.v] });
    else if (e.k === EV.HEAL) {
      g.emit('peerfx', { kind: 'heal', ...at });
      const now = performance.now(), sim = g.sim;
      if (now - (p.healedAt ?? -1e9) > R.healGapMs * 0.8 && dist(p, sim.p) < 20 * sim.k && !sim.p.dead) { p.healedAt = now; sim.heal(sim.st.hp * 0.15); g.toast(`${p.name} patched you up`); }
    } else if (e.k === EV.CAST) g.emit('peerfx', { kind: 'cast', col: (p.form ? GIANT_ABILITIES : ABILITIES)[e.v]?.col, ...at });
    else if (e.k === EV.CHEER) g.emit('peerfx', { kind: 'cheer', ...at });
  }

  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt; this.evT -= dt; this.healT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.peers.size || this.queue.length ? T.sendHz : 2); this.flush(); }
    const at = this.client.now() - T.interpDelayMs;
    for (const { buf: b, out } of this.peers.values()) {
      if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      const jump = A.zone !== B.zone || Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) > 40;
      const u = B.t > A.t && !jump ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1;
      Object.assign(out, B, { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, z: A.z + (B.z - A.z) * u, a: jump ? B.a : wrap(A.a + wrap(B.a - A.a) * u) });
      if (at - B.t > 1000) out.speed = 0;
    }
  }
}
