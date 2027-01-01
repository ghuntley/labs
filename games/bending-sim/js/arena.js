// Live co-op: back-to-back defences of shared valleys for up to four benders.
// The hub runs `Arena` with authority. Browsers run the same class offline and,
// when connected, follow hub snapshots through a `Mirror` (mirror.js).
import { Battle, CAUSES } from './battle.js';
import { Bot } from './bot.js';
import { MAPS, SKIRMISH } from './maps.js';
import { TileStream } from './codec.js';
import { DT, W, H } from './sim.js';
import { hash, clamp } from './util.js';

export const LIVE = { mode: 'concord-v1', seats: 4, length: 300, results: 12, maxCmds: 10, snapMs: 100, maxEvents: 40, maxInputs: 48, tileBudget: 700, joinBudget: 3200, hosted: 3, idleMs: 10000, cap: 64 };
export const OP = { MOVE: 8, UP: 9, ASCEND: 10, PING: 11, NEXT: 12 };
export const ROTATION = [SKIRMISH, MAPS[1], MAPS[4], MAPS[2], MAPS[0], MAPS[3]];
export const HURTS = ['', 'flood', 'fire', 'lava', 'mud', 'steam', 'ice', 'shock', 'quake', 'storm'];
const QX = W * 2 - 1, QY = H * 2 - 1;
export const q = v => Math.round(v * 2);

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 5) return false;
  for (const k of ['r', 'x', 'y', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  return int(s.r, 0, 1e6) && int(s.x, 0, QX) && int(s.y, 0, QY) && int(s.n, prev ? prev.n : 0, 1e8) &&
    Array.isArray(s.q) && s.q.length <= LIVE.maxCmds && s.q.length <= s.n &&
    s.q.every(c => Array.isArray(c) && c.length === 3 && int(c[0], 0, OP.NEXT) && int(c[1], 0, QX) && int(c[2], 0, QY));
}

// [foundry strength, wave size] so every valley lasts about as long.
const WEIGHT = { skirmish: [1.0, 0.68], emberwood: [0.8, 0.9], cinderfall: [0.8, 0.9], frostmere: [0.6, 0.85], reedwater: [1.3, 2.4], dunesea: [0.8, 0.62] };
export function makeBattle(seed, n, o = {}) {
  const def = ROTATION[(n + (seed % ROTATION.length)) % ROTATION.length];
  // Each valley is reweighted for a full kit and a shared defence.
  const b = new Battle(def, { seed: (hash(seed, n) % 100000) + 1, mode: 'coop', limit: o.length ?? LIVE.length, cap: LIVE.cap, first: o.first ?? 10, ward: o.first !== undefined ? Math.min(o.first, 8) : 15 });
  b.temple.hp = b.temple.max = 160;
  const total = def.forges.reduce((a, f) => a + f.hp, 0), [fw, ww] = WEIGHT[def.id], want = 6500 * fw * (o.forgeMul ?? 1);
  for (const f of b.forges) { f.hp = f.max = Math.round(f.hp / total * want); f.plates = 3; }
  b.regenMul = 1;
  b.scale = k => {
    b.waveMul = [1.5, 1.5, 1.75, 2.4, 3.1][clamp(k, 1, 4)] * ww;
  };
  b.baseForge = b.forges.map(f => f.max);
  return b;
}

// [type, ...fields]; positions travel in half cells.
const EV = {
  kill: ['id', 'kind', 'x', 'y', 'z', 'cause', 'o', 'pts'], rx: ['r', 'x', 'y', 'o', 'fresh', 'pts', 'combo', 'minor'],
  leak: ['x', 'y', 'dmg', 'kind'], plate: ['i', 'x', 'y', 'kind', 'left', 'o'], razed: ['i', 'x', 'y', 'kind', 'o'], unward: ['i', 'x', 'y'],
  fshock: ['i', 'x', 'y'], primed: ['i', 'x', 'y', 'cold'], wave: ['n', 'kinds'], ascend: ['o'], descend: [], ready: [],
  bolt: ['x', 'y'], link: ['x', 'y', 'o', 'o2', 'e1', 'e2'], shatter: ['x', 'y', 'id'], impact: ['x', 'y', 's', 'wet', 'kind'], ping: ['x', 'y', 'o'], over: ['won', 'why'], lob: ['x', 'y', 'x2', 'y2', 'kind'],
};
const EVK = Object.keys(EV);
const POS = new Set(['x', 'y', 'x2', 'y2', 'z', 's', 'dmg']);
export function packEvent(e) {
  const f = EV[e.k]; if (!f) return null;
  return [EVK.indexOf(e.k), ...f.map(k => { const v = e[k]; return POS.has(k) ? q(v || 0) : typeof v === 'boolean' ? +v : k === 'cause' ? CAUSES.indexOf(v) : v ?? 0; })];
}
export function unpackEvent(a) {
  const k = EVK[a[0]]; if (!k) return null;
  const e = { k };
  EV[k].forEach((f, i) => { const v = a[i + 1]; e[f] = POS.has(f) ? v / 2 : f === 'cause' ? CAUSES[v] : v; });
  return e;
}
export const unitFlags = u => (u.frozen > 0 ? 1 : 0) | (u.burn > 0 ? 2 : 0) | (u.air ? 4 : 0) | (u.swim ? 8 : 0) | ((u.state & 3) << 4) | (u.hitT > 0 ? 64 : 0) | (u.wet > 0 ? 128 : 0) | (u.chill > 0.4 ? 256 : 0);

export class Arena {
  constructor(seed, o = {}) {
    this.seed = seed >>> 0; this.o = o; this.local = !!o.local;
    this.seats = new Map(); // seat id -> { pid, ack, away, inbox, budget }
    this.n = (o.n ?? 0) - 1; this.evSeq = 0; this.inSeq = 0; this.wins = 0;
    this.open();
  }
  open() {
    this.n++;
    this.b = makeBattle(this.seed, this.n, this.o);
    this.bots = []; this.wait = 0; this.acc = 0; this.log = []; this.inputs = []; this.lastIn = new Map();
    this.stream = this.local ? null : new TileStream(this.b.sim);
    this.tileSeq = 0;
    // Route every stroke through one door so mirrors can replay it.
    const b = this.b;
    if (!this.local) {
      const press = b.press.bind(b), end = b.endStroke.bind(b);
      b.press = (id, tech, x, y) => { const ok = press(id, tech, x, y); if (ok) { this.note(id, tech, x, y); this.lastIn.delete(id); } return ok; };
      b.endStroke = p => { if (p.s) this.note(p.id, OP.UP, p.s.x, p.s.y); end(p); };
    }
    for (const s of this.seats.values()) { s.inbox = []; this.seat(s); }
    this.fill();
  }
  note(id, code, x, y) {
    if (this.local) return;
    this.inputs.push([++this.inSeq, this.b.tick, id, code, q(x), q(y)]);
    if (this.inputs.length > LIVE.maxInputs) this.inputs.shift();
  }
  seat(s) { const p = this.b.addPlayer(s.pid, { slot: s.pid }); return p; }
  get humans() { let n = 0; for (const s of this.seats.values()) if (!s.away) n++; return n; }

  join(id) {
    if (this.seats.has(id)) return;
    const used = new Set([...this.seats.values()].map(s => s.pid));
    let pid = 0; while (used.has(pid)) pid++;
    if (pid >= LIVE.seats) return;
    const bot = this.bots.findIndex(x => x.id === pid);
    if (bot >= 0) { this.bots.splice(bot, 1); this.b.removePlayer(pid); }
    const s = { id, pid, ack: 0, away: false, inbox: [], budget: 30, pingT: -9 };
    this.seats.set(id, s); this.seat(s); this.fill();
    if (this.stream && this.b.tick > 40) this.stream.refreshAll();
  }
  leave(id) { const s = this.seats.get(id); if (!s) return; this.seats.delete(id); this.b.removePlayer(s.pid); this.fill(); }
  away(id, v) {
    const s = this.seats.get(id); if (!s || s.away === v) return;
    s.away = v;
    if (v) { s.inbox = []; this.b.release(s.pid, true); } else if (this.stream) this.stream.refreshAll();
    this.fill();
  }
  // Keep at least two benders on the field.
  fill() {
    const b = this.b, want = this.o.noBots ? 0 : Math.max(0, 2 - this.seats.size);
    while (this.bots.length > want) b.removePlayer(this.bots.pop().id);
    while (this.bots.length < want) {
      let pid = LIVE.seats - 1; while (b.players.has(pid)) pid--;
      b.addPlayer(pid, { slot: pid, bot: true });
      this.bots.push(new Bot(b, pid, { skill: 0.55, seed: this.seed + this.n, rest: 1.3 }));
    }
    const k = Math.max(1, this.humans);
    b.scale(k);
    // Foundry strength follows the crowd, keeping each one's share of damage.
    const mul = [1, 1, 1.25, 1.75, 2.2][clamp(k, 1, 4)];
    b.forges.forEach((f, i) => { const m = Math.round(b.baseForge[i] * mul); if (!f.dead && m !== f.max) { f.hp = f.hp / f.max * m; f.max = m; } });
  }

  input(id, pk) {
    const s = this.seats.get(id); if (!s) return;
    s.live = true;
    const fresh = pk.n - s.ack; if (fresh < 0) return;
    const cmds = fresh > 0 ? pk.q.slice(Math.max(0, pk.q.length - fresh)) : [];
    s.ack = pk.n;
    const p = this.b.players.get(s.pid);
    if (p && !p.s && !s.inbox.length) { p.x = pk.x / 2; p.y = pk.y / 2; }
    if (pk.r !== this.n) return;
    for (const c of cmds) {
      if (s.budget < 1) break;
      s.budget -= c[0] === OP.MOVE ? 0.25 : 1;
      if (s.inbox.length < 24) s.inbox.push(c);
    }
  }
  run(s, [code, X, Y]) {
    const b = this.b, x = X / 2, y = Y / 2;
    if (code < 8) b.press(s.pid, code, x, y);
    else if (code === OP.MOVE) b.move(s.pid, x, y);
    else if (code === OP.UP) { b.move(s.pid, x, y); b.release(s.pid); }
    else if (code === OP.ASCEND) b.tryAscend(s.pid);
    else if (code === OP.PING) { if (b.t - s.pingT > 1) { s.pingT = b.t; b.ev({ k: 'ping', x, y, o: s.pid }); } }
    else if (code === OP.NEXT) { if (b.over && this.humans <= 1 && this.wait > 0) this.wait = 0.01; }
  }

  step(dt) {
    this.acc = Math.min(this.acc + dt, 0.5);
    while (this.acc >= DT - 1e-9) { this.acc -= DT; this.tick(); }
  }
  tick() {
    const b = this.b;
    for (const s of this.seats.values()) {
      s.budget = Math.min(30, s.budget + DT * 12);
      // Spread queued path points over ticks so curves survive the trip.
      let moves = 0; const allow = s.inbox.length > 4 ? 3 : 1;
      while (s.inbox.length) {
        const c = s.inbox[0];
        if (c[0] === OP.MOVE && moves++ >= allow) break;
        if (c[0] < 8 && moves > 0) break;
        s.inbox.shift(); this.run(s, c);
        if (c[0] < 8 || c[0] === OP.UP) break;
      }
    }
    if (b.over) {
      this.wait -= DT;
      if (b.overT < 6) { b.step(); this.collect(); }
      if (this.wait <= 0) this.open();
      return;
    }
    for (const bot of this.bots) bot.update(DT);
    if (this.local) for (const u of b.units) { u.px = u.x; u.py = u.y; }
    b.step();
    if (!this.local && b.tick % 2 === 0) for (const p of b.players.values()) if (p.s) {
      const l = this.lastIn.get(p.id), X = q(p.tx), Y = q(p.ty);
      if (!l || l[0] !== X || l[1] !== Y) { this.lastIn.set(p.id, [X, Y]); this.note(p.id, OP.MOVE, p.tx, p.ty); }
    }
    this.collect();
    if (b.over) { this.wait = this.o.results ?? LIVE.results; if (b.over.won) this.wins++; }
  }
  collect() {
    if (this.local) return;
    for (const e of this.b.events) {
      const a = packEvent(e); if (!a) continue;
      this.log.push([++this.evSeq, this.b.tick, ...a]);
    }
    this.b.events.length = 0;
    if (this.log.length > LIVE.maxEvents) this.log.splice(0, this.log.length - LIVE.maxEvents);
  }

  snapshot() {
    const b = this.b;
    this.log = this.log.filter(e => b.tick - e[1] < 30 || b.over);
    this.inputs = this.inputs.filter(e => b.tick - e[1] < 30);
    // Lost chunks are healed by the rolling refresh.
    const tiles = this.stream && this.humans > 0 && !(b.over && b.overT > 6) ? this.stream.next(this.stream.pending ? LIVE.joinBudget : LIVE.tileBudget, LIVE.snapMs / 1000) : '';
    const bySeat = new Map([...this.seats.values()].map(s => [s.pid, s]));
    return {
      n: this.n, sd: this.seed, k: b.tick, hp: Math.ceil(b.temple.hp), sc: b.score, kl: b.kills, wv: b.wave, wt: Math.ceil(b.waveT),
      hm: Math.floor(b.harmony), as: Math.ceil(b.ascend * 10), cb: b.combo, ln: Math.round(b.limit),
      ov: b.over ? [b.over.won ? 1 : 0, b.over.why, b.over.stars, b.over.bonusHp || 0, b.over.bonusTime || 0] : 0,
      nx: Math.ceil(this.wait * 10), wn: this.wins, seen: [...b.seen].reduce((m, r) => m | (1 << r), 0),
      pl: [...b.players.values()].map(p => { const s = bySeat.get(p.id); return [p.id, s ? s.id : 0, q(p.x), q(p.y), Math.floor(p.chi), p.score, p.kills, s ? s.ack : 0, p.s ? p.s.tech : -1, s?.away ? 1 : 0]; }),
      fg: b.forges.map(f => [Math.ceil(f.hp), f.max, f.plate, f.plates, Math.ceil(f.ward * 10), Math.ceil(f.wardMax), Math.round(f.heat * 10), (f.chillMark > 0 ? 1 : 0) | (f.hotMark > 0 ? 2 : 0) | (f.purge ? 4 : 0) | (f.blocked > 0 ? 8 : 0), HURTS.indexOf(f.hurtBy), HURTS.indexOf(f.resist)]),
      un: b.units.map(u => { const a = [u.id, u.k, Math.round(u.x * 8), Math.round(u.y * 8), Math.ceil(u.hp / u.max * 100), unitFlags(u)]; if ((u.z > 0.2 && !u.d.flies) || u.fall) a.push(Math.round(u.z * 4)); return a; }),
      vx: b.sim.vortices.map(v => [v.id, q(v.x), q(v.y), v.kind, Math.ceil(v.life * 10), v.o, v.power > 1 ? 1 : 0]),
      ev: this.log.map(e => [e[0], ...e.slice(2)]),
      in: this.inputs.map(e => [e[0], ...e.slice(2)]),
      tl: tiles, tq: ++this.tileSeq,
    };
  }
}

// ------------------------------------------------------------ hub adapter
// Simulations hide in a side table; only snapshots are serialised.
const hidden = new WeakMap(), hosted = new Set();
export const hub = {
  initial(seed) {
    const w = { n: -1 };
    hidden.set(w, { seed, w, a: null, last: 0, sent: 0, beat: 0 });
    return w;
  },
  presence(w, seats, now) {
    const h = hidden.get(w); if (!h) return;
    h.beat = now; h.seats = seats;
    if (!h.a) {
      if (!seats.some(s => s.online)) return;
      // Closed rooms stop ticking; reclaim their slots.
      for (const o of hosted) if (now - o.beat > 3000) drop(o);
      // Valleys are the costly thing on this hub, so bound how many run at once.
      if (hosted.size >= LIVE.hosted) { w.full = 1; return; }
      h.a = new Arena(h.seed); h.last = now; hosted.add(h); delete w.full;
    }
    if (!h.a.humans) h.last = now;
    for (const id of [...h.a.seats.keys()]) if (!seats.some(s => s.seatId === id)) h.a.leave(id);
    for (const s of seats) { h.a.join(s.seatId); h.a.away(s.seatId, !s.online); }
    publish(w, h, now);
  },
  tick(w, now) {
    const h = hidden.get(w); if (!h) return false;
    h.beat = now;
    if (!h.a) {
      if (w.full && now - h.sent > 2000) { h.sent = now; hub.presence(w, h.seats, now); return !!h.a; }
      return false;
    }
    advance(h, now);
    if (!h.a.humans || now - h.sent < (h.a.b.over && h.a.b.overT > 6 ? 500 : LIVE.snapMs - 5)) return false;
    publish(w, h, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const h = hidden.get(w); if (!h?.a) return w;
    advance(h, now);
    h.heard = now;
    h.a.input(seatId, s);
    return w;
  },
  count: () => hosted.size,
  reset() { for (const o of [...hosted]) drop(o); },
};
function drop(h) { hosted.delete(h); h.a = null; }
function advance(h, now) {
  const dt = (now - h.last) / 1000;
  if (dt <= 0) return;
  h.last = now;
  // A valley nobody is looking at waits.
  if (now - (h.heard ?? 0) > LIVE.idleMs) return;
  for (const s of h.a.seats.values()) if (s.live && !s.away) { h.a.step(Math.min(dt, 0.25)); break; }
}
function publish(w, h, now) { Object.assign(w, h.a.snapshot()); w.at = now; h.sent = now; }
