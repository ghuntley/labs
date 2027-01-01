// Live city connection. Local play never waits on this.
import * as L from './rules.js';
import { TRICK } from './tricks.js';
import { dampAngle, lerp } from './util.js';

const FATAL = new Set(['policy', 'replaced', 'player_changed', 'forbidden', 'closed']);

export class Net {
  constructor(onChange) {
    this.client = null; this.room = null; this.game = null; this.want = false; this.joining = false;
    this.peers = new Map(); this.status = 'off'; this.retry = 0; this.timer = 0; this.n = 0; this.sendT = 0; this.evT = 0;
    this.onChange = onChange || (() => {});
  }
  attach(client) {
    this.client = client;
    client.onStatus(s => {
      if (s === 'retrying' || s === 'offline') { if (this.room) { this.clearPeers(); this.set('retrying'); } }
      else if (s === 'online' && this.room) this.set('live');
    });
    if (this.want) this.join();
  }
  set(s) { if (this.status !== s) { this.status = s; this.onChange(s); } }
  start(game) { this.game = game; this.want = true; this.retry = 0; this.dead = false; this.join(); }
  stop() {
    this.want = false; clearTimeout(this.timer); this.timer = 0;
    const r = this.room; this.room = null;
    if (r) r.leave({ flush: true });
    this.drop(); this.set('off');
  }
  drop() { this.peers.clear(); if (this.game) { this.game.peers = []; this.game.setLive(false); } }
  clearPeers() { this.peers.clear(); if (this.game) this.game.peers = []; }
  later(ms) {
    clearTimeout(this.timer);
    if (!this.want || this.dead) return;
    const wait = Math.max(ms || 0, Math.min(30000, 1500 * 2 ** this.retry++)) * (0.8 + Math.random() * 0.4);
    this.set('retrying');
    this.timer = setTimeout(() => { this.timer = 0; this.join(); }, wait);
  }
  async join() {
    if (!this.want || this.joining || this.room || this.dead) return;
    if (!this.client) { // the SDK loads lazily; give up quietly if it never arrives
      this.set('connecting'); clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.timer = 0; if (!this.client) this.set('off'); }, 8000);
      return;
    }
    clearTimeout(this.timer); this.timer = 0;
    this.joining = true; this.set('connecting');
    const game = this.game; let handle = null, early = null;
    try {
      handle = await this.client.joinLive(L.LIVE_MODE, {
        onView: v => { if (handle && this.room === handle) this.view(v); else early = v; },
        onEvent: (e, from) => { if (this.room === handle) this.event(e, from); },
        onClose: reason => {
          if (this.room !== handle) return;
          this.room = null; this.drop();
          if (FATAL.has(reason)) { this.dead = true; this.set('off'); } else if (reason !== 'left') this.later();
        },
      });
      if (!this.want || this.game !== game) { handle.leave(); handle = null; }
      else { this.room = handle; this.n = 0; this.retry = 0; this.set('live'); this.view(early || handle.view); this.sendT = 0; }
    } catch (err) {
      if (FATAL.has(err?.code) || err?.code === 'not_found' || err?.code === 'unauthorized') { this.dead = true; this.set('off'); }
      else this.later(err?.retryAfterMs);
    } finally { this.joining = false; }
    if (!handle && this.want && !this.room && !this.timer && !this.dead) this.join();
  }
  now() { return this.client ? this.client.now() : Date.now(); }

  view(v) {
    const g = this.game; if (!g || !this.room) return;
    if (this.status !== 'live') this.set('live');
    const t = performance.now(), seen = new Set();
    for (const m of v.members) {
      if (m.seatId === this.room.seatId || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      const s = L.decode(m.state);
      if (!p) { p = { id: m.seatId, name: m.name, ...s, buf: [], seq: -1, trickT: -9, say: '', sayT: 0 }; this.peers.set(m.seatId, p); g.emit('peerJoin', { name: m.name }); }
      if (m.seq !== p.seq) {
        p.seq = m.seq; p.buf.push({ t, ...s }); if (p.buf.length > 8) p.buf.shift();
        if (s.trick && s.trick !== p.trick) p.trickT = g.time;
        Object.assign(p, { mode: s.mode, trick: s.trick, flags: s.flags, look: s.look, deck: s.deck, heat: s.heat, speed: s.speed });
      }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    g.peers = [...this.peers.values()];
    // Alone in the room, the local crew keeps running events. Company hands over to the hub.
    const others = v.members.some(m => m.seatId !== this.room.seatId && m.online);
    if (others && !g.live) { g.setLive(true, this.room.seatId); for (const b of g.bots) b.val = 0; }
    else if (!others && g.live) g.setLive(false);
    if (g.live && v.shared) g.ref = v.shared;
  }
  event(e, from) {
    const p = this.peers.get(from), g = this.game; if (!p || !g) return;
    if (e.k === L.EV.bank) { if (e.a >= 1500) { p.say = `${e.a.toLocaleString('en-AU')}!`; p.sayT = 2.5; } }
    else if (e.k === L.EV.emote) { p.say = L.EMOTES[e.a]; p.sayT = 2.5; g.emit('emote', { name: p.name, text: p.say }); }
    else if (e.k === L.EV.trick) p.trickT = g.time;
    else if (e.k === L.EV.decoy && e.a === this.room.seatId && g.heat.stars && !g.mission) { g.heat.clear(false); g.emit('toast', { text: `${p.name} drew your heat away!` }); }
  }
  emit(k, a) {
    if (!this.room) return false;
    const t = performance.now();
    if (k === L.EV.trick && t - this.evT < 400) return false;
    if (t - (this.anyT || 0) < 120 && k !== L.EV.decoy) return false;
    this.evT = this.anyT = t;
    return this.room.emit({ n: ++this.n, k, a: Math.max(0, Math.min(L.SCORE_MAX, Math.round(a))) });
  }
  onGameEvent(e) {
    if (!this.room) return;
    if (e.type === 'bank') this.emit(L.EV.bank, e.value);
    else if (e.type === 'decoy') this.emit(L.EV.decoy, e.peer.id);
    else if (e.type === 'trick' && e.trick.kind !== 'bonus' && e.trick.kind !== 'air') this.emit(L.EV.trick, e.i);
  }

  update(dt) {
    const g = this.game; if (!this.room || !g) return;
    const t = performance.now() - 130;
    for (const p of this.peers.values()) {
      if (p.sayT > 0) p.sayT -= dt;
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
      const B = b[i], A = b[Math.max(0, i - 1)];
      if (Math.hypot(B.x - A.x, B.z - A.z) > 25 || A === B) { p.x = B.x; p.y = B.y; p.z = B.z; p.yaw = B.yaw; continue; }
      if (t > B.t) { const ex = Math.min(0.25, (t - B.t) / 1000); p.x = B.x + Math.sin(B.yaw) * B.speed * ex; p.z = B.z + Math.cos(B.yaw) * B.speed * ex; p.y = B.y; p.yaw = dampAngle(p.yaw, B.yaw, 15, dt); continue; }
      const u = Math.max(0, Math.min(1, (t - A.t) / Math.max(1, B.t - A.t)));
      p.x = lerp(A.x, B.x, u); p.y = lerp(A.y, B.y, u); p.z = lerp(A.z, B.z, u);
      let d = (B.yaw - A.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.yaw = A.yaw + d * u;
    }
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 0.1; this.room.send(this.sample()); }
  }
  sample() {
    const g = this.game, p = g.player, F = L.FLAG;
    const tr = p.flip || p.grab || (p.mode === 'grind' ? p.grindKind : null);
    const flags = (p.pushing ? F.push : 0) | (p.boosting ? F.boost : 0) | (p.manual ? F.manual : 0) | (p.poseT > 0 ? F.pose : 0) | (p.brake ? F.brake : 0) | (g.mission ? F.busy : 0) | (g.cheerT > 0 ? F.cheer : 0);
    return L.encode({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed, mode: p.mode, trick: tr ? TRICK[tr].i + 1 : 0, flags, look: g.save.look, deck: g.save.deck, heat: g.heat.stars, e: g.live ? g.ev.e : 0, v: g.live ? g.ev.v : 0 });
  }
}
