import { count, exact } from '../../progress.js';
import { T, clamp, delta } from './tuning.js';

export const records = {
  initial: { best: 0 }, legacy: () => null,
  valid: d => exact(d, 'best') && count(d.best, T.maxScore) && d.best % 50 === 0,
  describe: d => `Best hunt · ${d.best.toLocaleString()} points`,
};

const round = Math.round;
const vector = t => ({ x: round(t.x), y: round(t.y), vx: round(t.vx), vy: round(t.vy) });
export function encode(g) {
  const s = g.sub, t = s.hull && g.shots.find(t => t.own);
  return { x: round(s.x), y: round(s.y), heading: round(s.angle * 1000),
    pingAgeMs: Math.min(9999, round((g.time - g.pingAt) * 1000)), pingSeq: g.pingSeq,
    loud: g.noise > 0, shot: g.shot,
    torpedo: t ? { ...vector(t), active: true } : { x: 0, y: 0, vx: 0, vy: 0, active: false },
    score: g.score, hull: s.hull, alive: s.hull > 0, by: g.by, hit: g.hit };
}

// A launch event lets the victim dodge at display rate. Motion samples back
// it up if lost. Only the victim's later snapshot can award a kill.
function incoming(g, peer, t, shot) {
  if (!peer || shot <= peer.shot || !g.sub.hull) return;
  peer.shot = shot;
  peer.echo = T.fireNoiseSec;
  g.shots.push({ ...t, shot, seat: peer.seat, life: T.torpedoLifeSec });
  g.sound('enemyFire');
}

function updatePeer(g, m, self, now) {
  const s = m.state, id = m.seatId, p = g.peers.get(id);
  if (!s || p?.seq === m.seq) return;
  if (!p) {
    // A hot join or reconnect is a baseline, not a replay of earlier shots.
    g.peers.set(id, { seat: id, name: m.name, seq: m.seq, at: now, state: s, x: s.x, y: s.y,
      angle: s.heading / 1000, vx: 0, vy: 0, tick: 0, echo: s.loud ? T.fireNoiseSec : 0,
      hull: s.hull, score: s.score, shot: s.shot, acknowledged: s.by === self ? s.hit : 0 });
    return;
  }
  const prev = p.state;
  if (s.pingSeq > prev.pingSeq && s.pingAgeMs < T.pingNoiseSec * 1000) g.pulse(p, false, s.pingAgeMs / 1000);
  if (s.loud) p.echo = Math.max(p.echo, T.scopeFadeSec);
  const t = s.torpedo;
  if (s.shot > p.shot && t.active) incoming(g, p, t, s.shot);
  p.shot = Math.max(s.shot, p.shot);
  const elapsed = Math.max(T.sampleMs, now - p.at) / 1000;
  p.vx = (s.x - prev.x) / elapsed;
  p.vy = (s.y - prev.y) / elapsed;
  p.from = { x: p.x, y: p.y, angle: p.angle };
  Object.assign(p, { state: s, seq: m.seq, hull: s.hull, score: s.score, at: now });
  // At maximum range the next round may already be in the water.
  const confirmed = s.by === self && s.hit > p.acknowledged && s.hit <= g.shot && s.hit >= g.shot - 1;
  if (confirmed && g.sub.hull) {
    p.acknowledged = s.hit;
    const shot = g.shots.find(t => t.own && t.shot === s.hit) ?? { vx: p.x - g.sub.x, vy: p.y - g.sub.y };
    if (!s.alive) g.sink(p, shot);
    else { p.echo = T.echoSec; g.impact(p, shot, false, 'HIT'); }
  }
  g.shots = g.shots.filter(b => {
    if (b.own && confirmed && b.shot === s.hit) return false;
    if (b.seat !== id || b.shot > s.shot) return true;
    return b.shot === s.shot && t.active;
  });
}

export class Trench {
  constructor(client) {
    this.client = client;
    this.epoch = this.errors = 0;
    client.onStatus(status => { if (['retrying', 'offline', 'closed'].includes(status)) this.clear(); });
    addEventListener('offline', () => this.clear());
    addEventListener('online', () => {
      if (this.room && this.game?.sub.hull) this.room.send(encode(this.game));
      else this.join();
    });
  }
  clear() {
    this.connected = false;
    if (!this.game) return;
    this.game.peers.clear();
    this.game.shots = this.game.shots.filter(t => !t.seat);
  }
  receive({ members }) {
    if (!navigator.onLine) return;
    const g = this.game, now = performance.now(), online = members.filter(m => m.online);
    const self = online.find(m => m.playerId === this.client.playerId);
    if (!self) return this.clear();
    this.connected = true;
    for (const id of g.peers.keys()) if (!online.some(m => m.seatId === id)) {
      g.peers.delete(id);
      g.shots = g.shots.filter(t => t.seat !== id);
    }
    for (const m of online) if (m !== self) updatePeer(g, m, self.seatId, now);
  }
  sample(now) {
    if (!this.connected) return;
    const g = this.game;
    for (const p of g.peers.values()) {
      const age = now - p.at;
      if (age > T.staleMs) { p.vx = p.vy = 0; continue; }
      if (!p.from) continue;
      const u = clamp(age / T.sampleMs);
      p.x = p.from.x + (p.state.x - p.from.x) * u;
      p.y = p.from.y + (p.state.y - p.from.y) * u;
      p.angle = p.from.angle + delta(p.state.heading / 1000 - p.from.angle) * u;
    }
    // SDK coalesces at 10 Hz. Leave the terminal sample pending during hitstop.
    if (!this.sentDeath && this.room?.send(encode(g))) this.sentDeath = !g.sub.hull;
  }
  launch(t) {
    if (this.connected) this.room?.emit({ shot: t.shot, ...vector(t) });
  }
  play(game) {
    this.game = game;
    this.sentDeath = false;
    this.join();
  }
  leave() {
    this.epoch++;
    clearTimeout(this.timer);
    this.clear();
    if (this.game) this.game.by = this.game.hit = 0;
    this.game = null;
    this.room?.leave();
    this.room = null;
  }
  async join() {
    if (!this.game || this.room || this.joining || this.stopped || document.hidden || !navigator.onLine) return;
    clearTimeout(this.timer);
    this.joining = true;
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    const retry = (reason, after = 0) => {
      if (!current()) return;
      closed = true;
      this.room = null;
      this.clear();
      if (['closed', 'policy', 'replaced', 'player_changed', 'unauthorized', 'forbidden'].includes(reason)) {
        this.stopped = true;
        return;
      }
      const backoff = Math.min(16000, 800 * 2 ** this.errors++) + Math.random() * 300;
      this.timer = setTimeout(() => this.join(), Math.max(backoff, after));
    };
    try {
      const room = await this.client.joinLive('trench-v1', {
        onView: view => { if (current()) this.receive(view); },
        onEvent: (e, id) => { if (current()) incoming(this.game, this.game.peers.get(id), e, e.shot); },
        onClose: reason => retry(reason),
      });
      if (current()) { this.room = room; this.errors = 0; }
      else if (!closed) room.leave();
    } catch (err) { retry(err.code, err.retryAfterMs); }
    finally {
      this.joining = false;
      if (epoch !== this.epoch) this.join();
    }
  }
}
