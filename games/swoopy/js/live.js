// Live races: wire format, peer interpolation and room lifecycle.
import { exact, count } from '../../progress.js';
import { T } from './tuning.js';
import { SEAT_COLORS } from './cast.js';
import { botTape, sampleTape } from './bot.js';

export const FLOCK = 'flock-v1', MATES = 'mates-v1';
export const MAX_RACE = 500_000;

export const records = {
  initial: { best: 0, race: 0, swoops: 0, chain: 0, runs: 0, wins: 0 },
  legacy: () => null,
  valid: d => exact(d, 'best', 'race', 'swoops', 'chain', 'runs', 'wins') && count(d.best, T.score.maxPts) && count(d.race, MAX_RACE) &&
    count(d.swoops, 10_000_000) && count(d.chain, 99) && count(d.runs, 10_000_000) && count(d.wins, d.runs),
  describe: d => `Best ${d.best.toLocaleString()} · ${d.swoops.toLocaleString()} swoops · ${d.wins} race wins`,
};

const lim = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
export function encode(g, round, look, hit) {
  const b = g.bird;
  const f = (b.dir > 0 ? 1 : 0) | (b.state === 'swoop' ? 2 : 0) | (g.t < g.groundedUntil ? 4 : 0) | (g.over ? 8 : 0);
  return { r: round, x: lim(b.x * 100, -3000, 3000), y: lim(b.y * 100, -500, 2000), f, s: Math.min(MAX_RACE, g.score), h: Math.min(5000, hit.n), k: lim(hit.id, 0, 5000), c: lim(look, 0, 7) };
}

export const shortName = n => String(n || 'Guest').replace(/^Guest-/, 'Magpie ').slice(0, 14).replace(/^(Magpie .{4}).*/, '$1');

export class Peer {
  constructor(id, name, slot) {
    Object.assign(this, { id, name: shortName(name), slot, color: SEAT_COLORS[slot % T.race.seats], buf: [], seq: -1, x: 0, y: T.arena.perchYM, dir: 1, vy: 0, swoop: false, down: false, score: 0, hits: null, live: true, seen: false });
  }
  push(m, now, onHit) {
    const s = m.state;
    if (!s || m.seq <= this.seq) return;
    this.seq = m.seq;
    if (this.hits !== null && s.h > this.hits && s.r === this.round && s.r) onHit?.(s.k, s.f & 1 ? 1 : -1, this);
    if (s.r !== this.round) this.buf.length = 0;
    this.hits = s.h; this.round = s.r; this.raw = s;
    this.buf.push({ at: now, s });
    if (this.buf.length > 8) this.buf.shift();
    this.seen = true;
  }
  sample(now) {
    const b = this.buf; if (!b.length) return this;
    const t = now - T.race.interpSec * 1000;
    while (b.length > 2 && b[1].at <= t) b.shift();
    const A = b[0], B = b[1] && t > A.at ? b[1] : null;
    const span = B ? Math.max(1, B.at - A.at) : 1, u = B && span < 600 ? Math.min(1, (t - A.at) / span) : B ? 1 : 0;
    const C = B ? B.s : A.s;
    this.x = (A.s.x + (C.x - A.s.x) * u) / 100; this.y = (A.s.y + (C.y - A.s.y) * u) / 100;
    if (B && span < 600) this.vy = ((C.y - A.s.y) / 100) / (span / 1000); else this.vy *= 0.9;
    const f = (u > 0.5 ? C : A.s).f;
    this.dir = f & 1 ? 1 : -1; this.swoop = !!(f & 2); this.down = !!(f & 4);
    return this;
  }
}

// Humans first, then AI rivals up to the usual field size.
export function field(seed, peers) {
  const bots = [];
  const n = Math.max(0, T.race.fieldSize - 1 - peers.length);
  for (let i = 0; i < n; i++) {
    const tape = botTape(seed, i);
    bots.push({ id: 'bot' + i, name: tape.name, color: SEAT_COLORS[(7 - i) % 8], tape, slot: 6 - i, mark: 0, bot: true });
  }
  return bots;
}
export function driveBots(bots, t, onHit) {
  for (const b of bots) {
    sampleTape(b.tape, t, b);
    const m = b.tape.marks;
    if (b.mark > 0 && m[b.mark - 1].t > t) b.mark = 0;
    while (b.mark < m.length && m[b.mark].t <= t) { const e = m[b.mark++]; if (e.type === 'hit' && t - e.t < 0.5) onHit?.(e.id, e.dir, b); }
  }
}
export function standings(me, others) {
  return [me, ...others].sort((a, b) => b.score - a.score || (a.me ? -1 : b.me ? 1 : 0));
}

const FATAL = ['policy', 'player_changed', 'replaced', 'unauthorized', 'forbidden', 'closed'];

// One seat in either the public flock or a private room.
export class Flock {
  constructor(client, hooks) {
    this.client = client; this.hooks = hooks; this.peers = new Map();
    this.room = null; this.want = false; this.joining = false; this.epoch = 0; this.tries = 0; this.online = false; this.kind = null;
    client.onStatus(s => { if (s === 'offline' || s === 'retrying' || s === 'closed') this.drop(); });
    addEventListener('online', () => this.join());
  }
  get list() { return [...this.peers.values()]; }
  now() { return this.client.now(); }
  drop() { const was = this.online; this.online = false; this.peers.clear(); if (was) this.hooks.status?.(0); }

  receive(view) {
    const me = view.members.find(m => m.playerId === this.client.playerId);
    if (!me) return;
    this.view = view; this.online = true; this.me = me;
    const now = performance.now();
    const here = view.members.filter(m => m.online || this.kind === 'mates');
    const ids = new Set();
    here.forEach(m => {
      if (m === me) return;
      const id = m.seatId ?? m.playerId; ids.add(id);
      let p = this.peers.get(id);
      if (!p) {
        const used = new Set(this.list.map(q => q.slot)); let slot = 1; while (used.has(slot)) slot++;
        this.peers.set(id, (p = new Peer(id, m.name, slot)));
      }
      p.away = !m.online;
      p.push(m, now, this.hooks.hit);
    });
    for (const id of this.peers.keys()) if (!ids.has(id)) this.peers.delete(id);
    this.hooks.status?.(here.filter(m => m.online).length);
    this.hooks.view?.(view, this);
  }

  // Public drop-in. Never blocks local play.
  enter() { this.want = true; this.kind = 'flock'; this.join(); }
  async join() {
    if (!this.want || this.kind !== 'flock' || this.room || this.joining || this.stopped || document.hidden) return;
    this.joining = true;
    const ep = this.epoch; let closed = false;
    const live = () => ep === this.epoch && !closed;
    const retry = (why, after = 0) => {
      if (!live()) return;
      closed = true; this.room = null; this.drop();
      if (FATAL.includes(why)) { this.stopped = true; return; }
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 1000 * 2 ** this.tries++) + Math.random() * 400));
    };
    try {
      const room = await this.client.joinLive(FLOCK, { onView: v => live() && this.receive(v), onClose: why => retry(why) });
      if (live()) { this.room = room; this.tries = 0; this.hooks.joined?.(this); } else if (!closed) room.leave();
    } catch (e) { retry(e.code, e.retryAfterMs); }
    finally { this.joining = false; if (ep !== this.epoch && this.want) this.join(); }
  }

  // Private room with an invite code.
  async invite(code) {
    this.leave();
    this.kind = 'mates';
    const ep = ++this.epoch;
    const opts = { mode: MATES, onView: v => ep === this.epoch && this.receive(v), onClose: why => {
      if (ep !== this.epoch) return;
      this.room = null; this.online = false; this.kind = null;
      this.hooks.closed?.(why, this);
      this.peers.clear();
    } };
    try {
      const room = code ? await this.client.joinRoom({ ...opts, code }) : await this.client.createRoom(opts);
      if (ep !== this.epoch) { room.leave(); return null; }
      this.room = room;
      return room;
    } catch (e) { if (ep === this.epoch) { this.kind = null; this.drop(); } throw e; }
  }
  start() { return this.room?.start(); }

  send(state) { return this.online && this.room ? this.room.send(state) : false; }
  leave(flush = false) {
    this.want = false; this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; this.kind = null; this.view = null;
    r?.leave({ flush });
    this.online = false; this.peers.clear(); this.hooks.status?.(0);
  }
}

