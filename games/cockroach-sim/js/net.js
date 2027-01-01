// Live colony transport over /sdk/labs.js.
import { T, clamp, wrap, ease } from './tuning.js';
import { MODE, FLAG, toWire } from './colony.js';
import { Mirror } from './mirror.js';
import { HABITATS } from './layout.js';

const NAMES = ['Bramble', 'Clover', 'Fig', 'Hazel', 'Juniper', 'Sorrel', 'Tansy', 'Wren', 'Basil', 'Nutmeg', 'Pepper', 'Quince', 'Rowan', 'Saffron', 'Thistle', 'Yarrow'];
// A stable, friendly name for an anonymous guest.
export function nickname(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || '');
  if (!m) return String(name || 'Nestmate').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16);
  return `${NAMES[n % 16]} ${10 + ((n >> 4) % 90)}`;
}
const STOP = ['closed', 'policy', 'replaced', 'player_changed', 'unauthorized', 'forbidden'];

export function packet(g, link) {
  const p = g.p, c = g.colony;
  const f = (p.down ? FLAG.down : 0) | (p.out ? FLAG.out : 0) | (!p.ground && !p.climb ? FLAG.air : 0) | (p.gliding ? FLAG.glide : 0) |
    (p.dashT > 0 ? FLAG.dash : 0) | (p.climb ? FLAG.climb : 0) | (p.has('hauler') ? FLAG.strong : 0) | (p.has('scent') ? FLAG.royal : 0) | (p.speed > 3 ? FLAG.moving : 0);
  let s = 0, o = [];
  if (c.mirror) ({ n: link.n, o } = c.drain(link.n));
  else if (c.phase === 'forage') s = c.stage * 1000 + clamp(Math.floor((c.stock / c.goal) * 1000), 0, 999);
  else s = Math.min(HABITATS.length - 1, c.stage + 1) * 1000;
  return { g: c.mirror ? c.g : 0, x: toWire(p.x), y: Math.max(0, toWire(p.y)), z: toWire(p.z), a: clamp(Math.round(wrap(p.yaw) * 1000), -3142, 3142), f, s, n: link.n, o };
}

// Fold one room view into the game. Split from Link so tests can drive it.
export function receive(g, link, view, playerId, now) {
  const online = view.members.filter(m => m.online);
  const self = online.find(m => m.playerId === playerId);
  if (!self) return false;
  const w = view.shared, acked = self.state?.n ?? 0;
  if (acked > link.n) link.n = acked;
  link.count = online.length;
  if (!w?.on) { if (g.coop) g.detach(); return true; }
  if (g.coop && g.colony.gen !== w.g) g.detach();
  if (!g.coop) {
    if (w.ph === 3 || !w.m.some(m => m[0] === self.seatId)) return true; // wait out a finished run
    g.attach(new Mirror(w, self.seatId), self.seatId);
    link.sendT = 0;
  } else { g.colony.ack(acked); g.colony.push(w); }

  const c = g.colony;
  for (const id of g.peers.keys()) if (!online.some(m => m.seatId === id && m.state?.g === c.g)) g.peers.delete(id);
  for (const m of online) {
    if (m === self || !m.state || m.state.g !== c.g) continue;
    const s = m.state, x = s.x / 10, y = s.y / 10, z = s.z / 10, yaw = s.a / 1000;
    let q = g.peers.get(m.seatId);
    if (!q) g.peers.set(m.seatId, (q = { id: m.seatId, name: nickname(m.name), x, y, z, yaw, vx: 0, vy: 0, vz: 0, speed: 0, seq: -1, turn: 0 }));
    const mem = c.members.get(m.seatId);
    q.coat = mem?.coat ?? 1;
    if (q.seq === m.seq) continue;
    const gap = q.at ? clamp((now - q.at) / 1000, 0.05, 0.5) : 0, jump = Math.hypot(x - q.x, z - q.z) > 40;
    if (gap && !jump) { q.vx = clamp((x - q.tx) / gap, -100, 100); q.vy = clamp((y - q.ty) / gap, -80, 80); q.vz = clamp((z - q.tz) / gap, -100, 100); }
    else { q.vx = q.vy = q.vz = 0; q.x = x; q.y = y; q.z = z; q.yaw = yaw; }
    const down = !!(s.f & FLAG.down);
    if (down && !q.down && gap) g.emit('peerDown', { name: q.name, x, z });
    q.down = down; q.out = !!(s.f & FLAG.out); q.air = !!(s.f & FLAG.air); q.gliding = !!(s.f & FLAG.glide); q.dash = !!(s.f & FLAG.dash);
    q.climb = s.f & FLAG.climb ? { nx: -Math.sin(yaw), nz: -Math.cos(yaw) } : null;
    q.moving = !!(s.f & FLAG.moving);
    q.tx = x; q.ty = y; q.tz = z; q.tyaw = yaw; q.at = now; q.seq = m.seq;
    if (mem) c.pose(m.seatId, x, y, z, yaw, { down, out: q.out, strong: s.f & FLAG.strong, royal: s.f & FLAG.royal });
  }
  return true;
}

export function stepPeers(g, dt, now) {
  for (const q of g.peers.values()) {
    const age = now - q.at, stale = age > T.staleMs, lead = stale ? 0 : Math.min(age, 150) / 1000, k = ease(12, dt);
    if (!q.moving && age > 200) { q.vx *= 0.8; q.vz *= 0.8; }
    const ox = q.x, oy = q.y, oz = q.z;
    q.x += (q.tx + q.vx * lead - q.x) * k; q.z += (q.tz + q.vz * lead - q.z) * k;
    q.y = Math.max(0, q.y + (q.ty + (q.air || q.climb ? q.vy * lead * 0.5 : 0) - q.y) * k);
    const da = wrap(q.tyaw - q.yaw) * k;
    q.yaw = wrap(q.yaw + da);
    if (dt > 0) {
      q.speed += (Math.min(100, Math.hypot(q.x - ox, q.z - oz, q.climb ? q.y - oy : 0) / dt) - q.speed) * ease(10, dt);
      q.turn += (da / dt - q.turn) * ease(8, dt);
    }
  }
}

export class Link {
  constructor(client, onChange = () => {}) {
    this.client = client; this.onChange = onChange;
    this.epoch = 0; this.errors = 0; this.n = 0; this.status = 'idle'; this.count = 0;
    client.onStatus(s => { if (['retrying', 'offline', 'closed'].includes(s) && this.connected) this.drop(); });
    addEventListener('online', () => this.join());
  }
  set(s) { this.status = s; this.onChange(this); }
  play(game) { this.leave(); this.game = game; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const room = this.room; this.room = null;
    if (room) { if (this.game?.coop && this.game.stage === this.game.colony.stage) room.send(packet(this.game, this)); room.leave({ flush: true }); }
    const g = this.game; this.game = null;
    this.connected = false; this.count = 0;
    if (g?.coop && !g.over) g.detach();
    this.set('idle');
  }
  drop() {
    this.connected = false; this.count = 0;
    if (this.game?.coop && !this.game.over) this.game.detach();
    if (this.game) this.set('offline');
  }
  async join() {
    if (!this.game || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch; let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.drop();
      if (STOP.includes(reason)) { this.stopped = true; this.set('stopped'); return; }
      const backoff = Math.min(T.maxRetryMs, T.retryMs * 2 ** this.errors++) + Math.random() * 400;
      this.timer = setTimeout(() => this.join(), Math.max(backoff, after));
    };
    this.set('joining'); this.n = 0;
    try {
      const room = await this.client.joinLive(MODE, { onView: v => { if (current()) this.view(v); }, onClose: r => retry(r) });
      if (current()) { this.room = room; this.errors = 0; this.send(); } else if (!closed) room.leave();
    } catch (err) { retry(err.code, err.retryAfterMs); }
    finally { this.joining = false; if (epoch !== this.epoch) this.join(); }
  }
  view(v) {
    const g = this.game;
    if (!g || g.over) return;
    const before = this.connected ? this.count : -1, coop = g.coop;
    if (!receive(g, this, v, this.client.playerId, performance.now())) return this.drop();
    this.connected = true;
    if (before !== this.count || coop !== g.coop) this.set('live');
  }
  send() {
    const g = this.game;
    if (this.room && this.connected && g && !g.over && g.stage === g.colony.stage) this.room.send(packet(g, this));
  }
  update(dt) {
    const g = this.game;
    if (!g || !this.connected) return;
    this.sendT = (this.sendT || 0) - dt;
    if (this.sendT <= 0) { this.sendT = g.coop ? 1 / T.sendHz : 1; this.send(); }
    if (g.coop) stepPeers(g, dt, performance.now());
  }
}
