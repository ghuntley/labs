// Live travellers: connection lifecycle, presence and the co-op battle mirror.
import { T, clamp } from './tuning.js';
import { HEROES } from './data.js';
import { MAPLIST } from './state.js';
import { MODE, OP, EMOTES, unpack } from './coop.js';
import * as B from './battle.js';
import { textCanvas } from './font.js';

const ADJ = ['Amber', 'Azure', 'Brisk', 'Clever', 'Dusky', 'Ember', 'Gilded', 'Hollow', 'Ivory', 'Jolly', 'Lucky', 'Misty', 'Noble', 'Quiet', 'Rosy', 'Silver', 'Tidal', 'Velvet', 'Wandering', 'Wistful'];
const NOUN = ['Lark', 'Fox', 'Heron', 'Comet', 'Wren', 'Otter', 'Moth', 'Lynx', 'Finch', 'Hare', 'Kestrel', 'Newt', 'Owl', 'Pike', 'Rook', 'Sparrow', 'Stag', 'Swift', 'Toad', 'Wyvern'];
// Friendly, stable traveller names derived from the public guest id.
export function alias(id = '') {
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `${ADJ[h % ADJ.length]} ${NOUN[(h >>> 8) % NOUN.length]}`;
}

export class Net {
  constructor(game) {
    this.g = game; this.peers = new Map(); this.world = null; this.seat = 0; this.room = null; this.want = false;
    this.nonce = 0; this.cmd = [0, 0, 0, 0, 0, 0]; this.outbox = []; this.inflight = false; this.evn = 0; this.tries = 0; this.gen = 0; this.lastSent = ''; this.names = {};
  }
  get online() { return !!this.room && !!this.world; }
  get me() { return this.world?.seats[this.seat]; }
  get mates() { const g = this.me?.g; return g ? [...this.peers.values()].filter(p => this.world.seats[p.seat]?.g === g) : []; }
  attach(client) {
    this.client = client;
    client.onStatus(s => { if (s === 'offline' || s === 'retrying' || s === 'closed') this.lost(); });
    addEventListener('online', () => this.join());
    this.join();
  }
  start() { this.want = true; this.join(); }
  stop() { this.want = false; this.gen++; clearTimeout(this.retry); const r = this.room; this.room = null; r?.leave(); this.lost(); this.reset(); }
  reset() { this.nonce = 0; this.cmd = [0, 0, 0, 0, 0, 0]; this.outbox = []; this.inflight = false; this.evn = 0; this.lastSent = ''; this.seat = 0; }
  lost() { const was = !!this.world; this.world = null; this.peers.clear(); this.lastSent = ''; if (was) this.g.onNetLost?.(); this.g.onNet?.(); }
  async join() {
    if (!this.client || !this.want || this.room || this.joining || this.dead || document.hidden) return;
    clearTimeout(this.retry);
    this.joining = true; const gen = ++this.gen;
    this.reset();
    const closed = (why, delay = 0) => {
      if (gen !== this.gen) return;
      this.room = null; this.lost(); this.reset();
      if (['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'].includes(why)) { this.dead = why; this.g.onNet?.(); return; }
      if (this.want) this.retry = setTimeout(() => this.join(), Math.max(delay, Math.min(T.maxRetryMs, T.retryMs * 2 ** this.tries++)));
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (gen === this.gen && this.want) this.view(v); },
        onEvent: (e, from) => { if (gen === this.gen) this.event(e, from); },
        onClose: closed,
      });
      if (gen !== this.gen || !this.want) { room.leave(); return; }
      this.room = room; this.tries = 0;
      this.send(true); this.g.onNet?.();
      if (this.world) this.g.onWorld?.(this.world, this.world, false);
    } catch (e) { closed(e.code, e.retryAfterMs); }
    finally { this.joining = false; if (gen !== this.gen && this.want) this.join(); }
  }

  view(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId);
    if (!me || !v.shared) return;
    const first = !this.world;
    this.seat = me.seatId; this.roomId = v.roomId;
    const before = this.world; this.world = v.shared;
    const now = performance.now(), seen = new Set();
    for (const m of v.members) {
      this.names[m.seatId] = alias(m.playerId);
      if (m.seatId === this.seat || !m.online || !m.state) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      const [map, x, y, dir, mv, hero, lv, busy] = m.state.p;
      if (!p) { p = { seat: m.seatId, pid: m.playerId, name: this.names[m.seatId], x, y, map, anim: 0, buf: [] }; this.peers.set(m.seatId, p); if (!first) this.g.onPeer?.(p, true); }
      if (p.map !== map || Math.hypot(p.x - x, p.y - y) > 200) { p.x = x; p.y = y; p.buf = []; }
      Object.assign(p, { map, dir, mv, hero, lv, busy, flags: m.state.k[6], tx: x, ty: y });
      if (p.seq !== m.seq) { p.seq = m.seq; p.at = now; p.buf.push({ t: now, x, y }); if (p.buf.length > 6) p.buf.shift(); }
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.g.onPeer?.(p, false); }
    if (this.inflight && (this.me?.ack ?? 0) >= this.cmd[0]) { this.inflight = false; const cb = this.ackCb; this.ackCb = null; cb?.(this.me); this.next(); }
    this.g.onWorld?.(this.world, before, first);
  }
  event(e, from) { const p = this.peers.get(from); if (p) p.emote = { s: EMOTES[e.e], t: 2.5 }; }
  emote(i) { if (!this.room) return false; const now = performance.now(); if (now - (this.lastEmote ?? 0) < 600) return false; this.lastEmote = now; return this.room.emit({ n: ++this.evn, e: i }); }

  // One command in flight; the hub acknowledges by nonce.
  command(op, a = 0, b = 0, c = 0, d = 0, cb) {
    if (!this.online) return false;
    if (this.outbox.length > 8) return false;
    this.outbox.push({ args: [op, a, b, c, d], cb });
    this.next();
    return true;
  }
  next() {
    if (this.inflight || !this.outbox.length) return;
    const { args, cb } = this.outbox.shift();
    this.cmd = [++this.nonce, ...args]; this.inflight = true; this.ackCb = cb; this.sentAt = performance.now();
    this.send(true);
  }
  send(force) {
    if (!this.room || !this.world) return;
    const st = this.g.netState(); if (!st) return;
    st.c = this.cmd;
    const key = JSON.stringify(st);
    if (!force && key === this.lastSent) return;
    if (this.room.send(st)) this.lastSent = key;
  }
  update(dt) {
    this.acc = (this.acc ?? 0) + dt * 1000;
    if (this.acc >= T.sendEveryMs) {
      this.acc = 0;
      const stale = this.inflight && performance.now() - this.sentAt > 1500;
      if (stale) this.sentAt = performance.now();
      this.send(stale);
    }
    const now = performance.now() - T.interpDelayMs;
    for (const p of this.peers.values()) {
      const b = p.buf; let x = p.tx, y = p.ty;
      if (b.length > 1) {
        let i = b.length - 1; while (i > 0 && b[i - 1].t > now) i--;
        const A = b[Math.max(0, i - 1)], C = b[i], k = C.t > A.t ? clamp((now - A.t) / (C.t - A.t)) : 1;
        x = A.x + (C.x - A.x) * k; y = A.y + (C.y - A.y) * k;
      }
      const d = Math.hypot(x - p.x, y - p.y);
      p.moving = d > 0.05;
      if (p.moving) p.anim += (d / T.walkPxPerSec) * T.walkCycleHz;
      p.x = x; p.y = y;
      if (p.emote && (p.emote.t -= dt) <= 0) p.emote = null;
    }
  }
  bodies(field, out, marks) {
    const labels = [];
    if (!this.online || this.g.inScene) return labels;
    const mi = MAPLIST.indexOf(field.id), g = this.me?.g;
    for (const p of this.peers.values()) {
      if (p.map !== mi) continue;
      const mate = g && this.world.seats[p.seat]?.g === g;
      out.push(field.body(p, HEROES[p.hero].id, { alpha: mate ? 1 : 0.85, outline: mate ? '#60e0ff' : undefined }));
      if (p.emote) marks.push([p, p.emote, 50]);
      labels.push(c => { const t = textCanvas(p.name + (p.busy === 2 ? ' !' : ''), mate ? '#80f0ff' : '#e8e8ff'); c.drawImage(t, Math.round(p.x - t.width / 2), Math.round(p.y - 46)); });
    }
    return labels;
  }
  fight(id = this.me?.f) { return this.world?.fights.find(f => f.id === id); }
  nameOf(seat) { return seat === this.seat ? 'You' : this.names[seat] ?? 'Traveller'; }
}

// Mirror of a hub-run battle with the same surface as a local one.
export function remoteSource(net, f) {
  const b = unpack(f.b), seat = net.seat, id = f.id;
  let hits = { ...(net.world?.raid.hits ?? {}) }, echoN = 0;
  const src = {
    b, remote: true, id, host: f.host, hosting: f.host === seat, gone: false, echoes: [],
    mine: u => u.side === 0 && u.owner === seat,
    send(u, k, i, t) { return net.command(OP.cmd, (u << 4) | k, i, k === B.K.timing ? 0 : t, k === B.K.timing ? t : id); },
    sync() {
      const q = net.fight(id);
      if (!q || !q.seats.includes(seat)) { if (!b.over) src.gone = true; return; }
      const shown = b.units.map(u => u.atb);
      unpack(q.b, b);
      b.units.forEach((u, i) => { if (!u.side && u.atb < 100 && shown[i] > u.atb && shown[i] - u.atb < 12) u.atb = shown[i]; });
      if (b.raid && net.world) {
        for (const [s, v] of Object.entries(net.world.raid.hits)) if (!q.seats.includes(+s) && v > (hits[s] ?? 0) && ++echoN % 3 === 1) src.echoes.push(net.nameOf(+s));
        hits = { ...net.world.raid.hits };
        src.share = (hits[seat] ?? 0) / net.world.raid.max;
      }
    },
    tick(dt) {
      if (b.over || b.busy) return;
      for (const u of b.units) {
        if (u.side === 0 && u.hp > 0 && u.atb < 100) u.atb = Math.min(99, u.atb + T.atbFillPerSec * (u.spd / 10) * (u.st.haste ? 1.5 : 1) * dt);
        if (u.side === 1 && u.charge > 0) u.charge = Math.max(0.05, u.charge - dt);
      }
    },
    name: u => (u.owner ? net.nameOf(u.owner) : 'Ally'),
    tag: u => (u.owner === seat ? (b.units.filter(v => v.owner === seat && !v.side).length === 1 ? 'You' : '') : u.owner ? net.nameOf(u.owner).split(' ')[1] : ''),
    raidText: b.raid ? () => { const r = net.world?.raid; if (!r) return ''; const n = Object.keys(r.hits).length; return `Shared Echo · ${Math.ceil((r.hp / r.max) * 100)}% · ${Math.max(1, n)} traveller${n > 1 ? 's' : ''} striking`; } : null,
  };
  return src;
}
