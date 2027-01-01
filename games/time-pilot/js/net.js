// Live squadron transport over /sdk/labs.js.
import { T, clamp, wrapAngle, ease } from './tuning.js';
import { MODE, FLAG, LIMIT, packProgress } from './squad.js';
import { Mirror } from './mirror.js';

const CALLS = ['Kestrel', 'Vega', 'Nomad', 'Comet', 'Rook', 'Juno', 'Falcon', 'Echo', 'Orion', 'Wren', 'Atlas', 'Nyx', 'Sable', 'Indy', 'Halo', 'Pike'];
// A stable, friendly callsign for an anonymous guest.
export function callsign(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || '');
  if (!m) return String(name || 'Pilot').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16);
  return `${CALLS[n % 16]} ${10 + ((n >> 4) % 90)}`;
}

const STOP = ['closed', 'policy', 'replaced', 'player_changed', 'unauthorized', 'forbidden'];

export function packet(g, link) {
  const p = g.p, w = g.world;
  const f = (p.alive ? FLAG.alive : 0) | (p.firing ? FLAG.fire : 0) | (p.roll > 0 ? FLAG.roll : 0) |
    (p.over > 0 ? FLAG.over : 0) | (p.out ? FLAG.out : 0) | (p.mercy > 0 ? FLAG.mercy : 0);
  let s, o = [];
  if (w.mirror) {
    ({ n: link.n, o } = w.drain(link.n));
    s = g.score;
  } else {
    const done = w.phase === 'clear' || w.phase === 'warp';
    const boss = w.phase === 'boss' || w.phase === 'warning';
    s = packProgress(done ? w.stage + 1 : w.stage, done ? 0 : boss ? 1 : Math.min(0.99, w.kills / w.quota));
  }
  const c = v => clamp(Math.round(v), -LIMIT, LIMIT);
  return { g: w.mirror ? w.g : 0, x: c(p.x), y: c(p.y), a: clamp(Math.round(wrapAngle(p.a) * 1000), -3142, 3142), f, s, n: link.n, o };
}

export class Link {
  constructor(client, onChange = () => {}) {
    this.client = client;
    this.onChange = onChange;
    this.epoch = 0; this.errors = 0; this.n = 0;
    this.status = 'idle';
    this.count = 0;
    client.onStatus(s => {
      if (['retrying', 'offline', 'closed'].includes(s) && this.connected) this.drop();
    });
    addEventListener('online', () => this.join());
  }
  set(status) { this.status = status; this.onChange(this); }

  play(game) {
    this.leave();
    this.game = game;
    this.join();
  }
  leave() {
    this.epoch++;
    clearTimeout(this.timer);
    const room = this.room;
    this.room = null;
    if (room) {
      if (this.game?.coop) room.send(packet(this.game, this));
      room.leave({ flush: true });
    }
    this.drop();
    this.game = null;
    this.set('idle');
  }
  drop() {
    this.connected = false;
    this.count = 0;
    if (this.game?.coop) { this.game.detach(); this.game.emit('left'); }
    if (this.game) this.set('offline');
  }

  async join() {
    if (!this.game || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true;
      this.room = null;
      this.drop();
      if (STOP.includes(reason)) { this.stopped = true; this.set('stopped'); return; }
      const backoff = Math.min(T.maxRetryMs, T.retryMs * 2 ** this.errors++) + Math.random() * 400;
      this.timer = setTimeout(() => this.join(), Math.max(backoff, after));
    };
    this.set('joining');
    this.n = 0;
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => { if (current()) this.receive(v); },
        onClose: reason => retry(reason),
      });
      if (current()) { this.room = room; this.errors = 0; this.send(); }
      else if (!closed) room.leave();
    } catch (err) { retry(err.code, err.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch) this.join();
    }
  }

  receive(view) {
    const g = this.game;
    if (!g || g.over) return;
    const online = view.members.filter(m => m.online);
    const self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.drop();
    const w = view.shared;
    this.seat = self.seatId;
    const changed = !this.connected || this.count !== online.length;
    this.connected = true;
    this.count = online.length;
    const acked = self.state?.n ?? 0;
    if (acked > this.n) this.n = acked;

    if (w?.on) {
      if (g.coop && g.world.g !== w.g) g.detach();
      if (!g.coop) {
        if (g.p.out) return; // finishing a solo run
        const m = new Mirror(w, self.seatId);
        g.join(m, self.seatId, m.pilots.get(self.seatId)?.coat ?? 0);
        this.sendT = 0;
      } else {
        g.world.ack(acked);
        g.world.push(w);
      }
      const now = performance.now();
      for (const id of g.peers.keys()) if (!online.some(m => m.seatId === id)) g.peers.delete(id);
      for (const m of online) {
        if (m === self || !m.state || m.state.g !== w.g) continue;
        const s = m.state, led = g.world.pilots.get(m.seatId);
        let q = g.peers.get(m.seatId);
        if (!q) {
          q = { id: m.seatId, name: callsign(m.name), x: s.x, y: s.y, a: s.a / 1000, vx: 0, vy: 0, flip: 1, bank: 0, cool: 0, seq: -1 };
          g.peers.set(m.seatId, q);
        }
        q.coat = led?.coat ?? 0;
        if (q.seq === m.seq) continue;
        const gap = q.at ? clamp((now - q.at) / 1000, 0.05, 0.5) : 0;
        const wasAlive = q.alive;
        q.alive = !!(s.f & FLAG.alive); q.firing = !!(s.f & FLAG.fire); q.rolling = !!(s.f & FLAG.roll);
        q.over = !!(s.f & FLAG.over); q.out = !!(s.f & FLAG.out); q.mercy = !!(s.f & FLAG.mercy);
        q.score = s.s;
        if (gap && q.alive && wasAlive) { q.vx = clamp((s.x - q.tx) / gap, -500, 500); q.vy = clamp((s.y - q.ty) / gap, -500, 500); }
        else { q.vx = q.vy = 0; }
        if (wasAlive && !q.alive) g.emit('peerDown', { x: s.x, y: s.y, coat: q.coat, name: q.name });
        if (!gap || (!wasAlive && q.alive) || Math.hypot(s.x - q.x, s.y - q.y) > 400) { q.x = s.x; q.y = s.y; q.a = s.a / 1000; }
        q.tx = s.x; q.ty = s.y; q.ta = s.a / 1000; q.at = now; q.seq = m.seq;
      }
    } else if (g.coop) {
      g.detach();
      g.emit('left');
    }
    if (changed) this.set('live');
  }

  send() {
    if (this.room && this.connected && this.game && !this.game.over) this.room.send(packet(this.game, this));
  }

  update(dt) {
    const g = this.game;
    if (!g || !this.connected) return;
    this.sendT = (this.sendT || 0) - dt;
    if (this.sendT <= 0) {
      this.sendT = g.coop ? 1 / T.sendHz : 1;
      this.send();
    }
    if (g.coop) stepPeers(g, dt, performance.now());
  }
}

// Dead-reckon wingmen and draw their (cosmetic) cannon fire.
export function stepPeers(g, dt, now) {
  for (const q of g.peers.values()) {
    if (q.tx !== undefined) {
      const age = now - q.at;
      const lead = age > T.staleMs ? 0 : Math.min(age, 250) / 1000;
      const k = ease(12, dt);
      q.x += q.vx * dt * (age > T.staleMs ? 0 : 1); q.y += q.vy * dt * (age > T.staleMs ? 0 : 1);
      q.x += (q.tx + q.vx * lead - q.x) * k; q.y += (q.ty + q.vy * lead - q.y) * k;
      const da = wrapAngle(q.ta - q.a) * k;
      q.a = wrapAngle(q.a + da);
      if (dt > 0) q.bank += (clamp(da / dt / T.turnRateRad, -1, 1) - q.bank) * ease(8, dt);
      q.rollT = q.rolling ? (q.rollT || 0) + dt : 0;
    }
    const c = Math.cos(q.a);
    if (Math.abs(c) > 0.2) q.left = c < 0;
    q.flip += ((q.left ? -1 : 1) - q.flip) * ease(T.flipEasePerSec, dt);
    q.cool -= dt;
    if (q.alive && q.firing && q.cool <= 0 && g.world.phase !== 'warp') {
      q.cool = q.over ? T.overdriveIntervalSec : T.fireIntervalSec;
      const sp = T.shotSpeed + T.cruiseSpeed;
      for (const off of q.over ? [-1, 0, 1] : [0]) {
        const a = q.a + off * T.overdriveSpreadRad;
        g.bullets.push({ x: q.x + Math.cos(a) * T.muzzleOffset, y: q.y + Math.sin(a) * T.muzzleOffset,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a, t: 0, ghost: true, coat: q.coat });
      }
    }
  }
}
