// Mirrors the Pantheon referee into a local World, for live and offline play alike.
import { World } from './sim.js';
import { Bot } from './bot.js';
import { T } from './tuning.js';
import { GODS } from './content.js';
import { clamp, damp, sign } from './util.js';
import * as Ref from './referee.js';
const { R, KINDS, OP, EV, FLAG, TITANS } = Ref;

const DROP_KIND = ['nectar', 'charge', 'glory'];
export const TITAN_NAMES = { cronus: ['Echo of Cronus', 'The Titan remembers'], typhon: ['Echo of Typhon', 'Etna stirs'], kampe: ['Echo of Kampe', 'The jailer returns'] };

export function makeArena(seed = 1) {
  const w = new World({ seed, W: R.W, coop: true, scene: 'pantheon' });
  w.plats = [{ x: 420, y: 180, w: 240 }, { x: 1180, y: 180, w: 240 }];
  w.prop('hearth', R.hearthX, 0);
  return w;
}
function addGod(w, g, o = {}) {
  const G = GODS[g % 6];
  const h = w.addHero({ form: 'king', god: G.id, gi: g % 6, col: G.col, x: 800, storm: T.smiteCost, maxHp: 6, ...o });
  return h;
}

export class Seat {
  constructor(h, id, ack = 0) { this.h = h; this.id = id; this.seq = ack; this.ops = []; this.pend = new Map(); this.rv = -1; this.revT = 0; this.claimed = new Set(); h.seat = this; h.sid = id; }
  op(op, a, b = 0) { if (this.ops.length < 24) this.ops.push([++this.seq, op, a, clamp(Math.round(b), 0, 1000)]); }
}

export class Mirror {
  constructor(w, { now, local = false }) {
    this.w = w; this.now = now; this.local = local; this.ref = null; this.seats = []; this.peers = new Map();
    this.foes = new Map(); this.drops = new Map(); this.seen = -1; this.titan = null; this.round = 0; this.bots = [];
    w.script = this;
  }
  seat(h, id, ack) { const s = new Seat(h, id, ack); this.seats.push(s); return s; }
  get live() { const r = this.ref; return !!r && !r.done && this.now() >= r.start; }

  apply(ref) {
    const w = this.w, first = !this.ref || ref.round !== this.round;
    this.ref = ref; this.round = ref.round;
    if (first) this.seen = ref.seq - (this.local || this.now() - ref.start < 1500 ? ref.log.length : 0);
    const now = this.now();
    // events first, so kills are attributed before foes vanish
    for (const e of ref.log) if (e[0] > this.seen) { this.seen = e[0]; this.event(e); }
    const ids = new Set();
    for (const f of ref.foes) {
      ids.add(f[0]);
      let m = this.foes.get(f[0]);
      if (!m) {
        const K = KINDS[f[1]], [x, y] = Ref.foePos(f, now);
        m = w.spawn(K.id, x, y, { rid: f[0], hp: f[4], maxHp: f[5], unkillable: true, anchored: true, armor: null, noDrop: true, quiet: now - f[2] > 1000, update: (w, m) => this.place(m), onHit: (w, m, dmg, info, hero) => this.hit(m, dmg, info, hero) });
        m.state = 'move'; m.wake = 0; m.face = -f[3]; this.foes.set(f[0], m);
      }
      m.ref = f; m.hp = Math.max(1, f[4] - this.pending(f[0])); m.maxHp = f[5];
    }
    for (const [id, m] of this.foes) if (!ids.has(id)) { this.foes.delete(id); if (!m.dead) { m.dead = true; m.deadT = 0.6; } }
    // titan
    if (ref.thp > 0 && !ref.done) {
      if (!this.titan) {
        const kind = TITANS[ref.titan], [name, title] = TITAN_NAMES[kind];
        this.titan = w.spawn('target', 800, 250, { kind: 'echo', echo: kind, boss: true, objective: false, heavy: true, unkillable: true, noDash: true, hp: ref.thp, maxHp: ref.tmax, w: 240, h: 260, ay: 130, hitR: 140, prio: -300, quiet: true, linger: 3,
          D: { name, title }, update: (w, m) => { const [x, y] = Ref.titanPos(this.ref, this.now()); m.x = x; m.y = y; }, onHit: (w, m, dmg, info, hero) => this.hit(m, dmg, info, hero) });
        w.boss = this.titan; this.titan.state = 'idle';
      }
      this.titan.hp = ref.thp; this.titan.maxHp = ref.tmax;
    } else if (this.titan && !this.titan.dead) {
      this.titan.dead = true; this.titan.deadT = 0; w.clearThreats();
      if (ref.won) w.emit('bossDown', { f: this.titan, kind: 'echo', x: this.titan.x, y: this.titan.y + 130 });
    }
    // drops
    const ds = new Set();
    for (const d of ref.drops) { ds.add(d[0]); if (!this.drops.has(d[0])) this.drops.set(d[0], w.prop('drop', d[2], 40, { drop: DROP_KIND[d[1]], rid: d[0] })); }
    for (const [id, p] of this.drops) if (!ds.has(id)) { p.gone = true; this.drops.delete(id); }
    // rows
    for (const s of this.seats) {
      const r = ref.rows.find(r => r.id === s.id); if (!r) continue;
      s.ops = s.ops.filter(o => o[0] > r.ack); s.seq = Math.max(s.seq, r.ack);
      s.h.score = r.s; s.h.stats.kills = r.k; s.row = r;
      if (s.rv < 0) s.rv = r.rv;
      if (r.rv !== s.rv) { s.rv = r.rv; if (s.h.down) this.raise(s.h); }
    }
    for (const [id, p] of this.peers) { const r = ref.rows.find(r => r.id === id); if (r) p.score = r.s; }
  }
  pending(id) { let n = 0; for (const s of this.seats) { n += s.pend.get(id) || 0; for (const o of s.ops) if (o[2] === id && (o[1] === OP.hit)) n += o[3]; } return n; }
  place(m) {
    if (!m.ref) return;
    const [x, y, arrived] = Ref.foePos(m.ref, this.now());
    m.vx = (x - m.x) * 60; m.x = x; m.y = y; m.face = -m.ref[3];
    if (m.kind === 'serpent') m.state = arrived && m.castT > this.w.t ? 'wind' : 'move';
    m.untargetable = x < 0 || x > R.W;
  }
  hit(m, dmg, info, hero) {
    m.hp = Math.max(1, m.hp);
    const s = hero?.seat; if (!s || !this.live) return;
    const key = m.rid ?? 0;
    s.pend.set(key, (s.pend.get(key) || 0) + dmg * (hero.bot ? 0.6 : 1));
    if (m.rid && m.hp <= 1 && !m.fading) { m.fading = this.w.t; }
  }
  heroBy(id) { return this.seats.find(s => s.id === id)?.h ?? this.peers.get(id); }
  raise(h) { h.down = false; h.hp = Math.ceil(h.maxHp * 0.67); h.mercy = 2; h.downT = 0; this.w.emit('revive', { h, x: h.x, y: h.y + 60 }); }

  event([, kind, a, b, c, at]) {
    const w = this.w, late = (this.now() - at) / 1000;
    if (late > 3 && kind !== EV.claim) return;
    switch (kind) {
      case EV.kill: {
        const m = this.foes.get(a); if (!m) break;
        m.dead = true; m.deadT = 0; this.foes.delete(a);
        const h = this.heroBy(c);
        w.emit('kill', { f: m, h, kind: m.kind, x: m.x, y: m.y + m.h / 2, dir: h ? sign(m.x - h.x) : 1 });
        if (h?.seat) { w.gainStorm(h, T.stormPerKill); w.emit('score', { h, v: KINDS[b].pts, x: m.x, y: m.y + m.h + 20 }); }
        break;
      }
      case EV.concord: {
        const m = a ? this.foes.get(a) : this.titan, A = this.heroBy(b), B = this.heroBy(c);
        if (m) w.emit('concord', { x: m.x, y: m.y + (m.ay ?? m.h / 2), A, B, h: A === w.me || B === w.me ? w.me : A });
        break;
      }
      case EV.wrath: w.emit('wrath', { x: 800, y: 200 }); w.clearThreats(); for (const s of this.seats) w.heal(s.h, 1); break;
      case EV.breach: w.emit('breach', { x: R.hearthX, y: 80, n: c }); break;
      case EV.wave: w.emit('wave', { n: a, of: R.waves }); break;
      case EV.titan: { const [name, title] = TITAN_NAMES[TITANS[a]]; w.emit('bossIn', { kind: TITANS[a], name, title, x: 800, y: 300 }); break; }
      case EV.slam: {
        const warn = Math.max(0.5, 1.15 + b / 1000 - late);
        if (c) { w.hazard({ x: clamp(a, 80, R.W - 80), y: 0, w: 130, h: 900, warn, live: 0.2, kind: 'rock', cause: 'rock' }); break; }
        w.hazard({ x: clamp(a, 80, R.W - 80), y: 0, w: 170, h: 900, warn, live: 0.2, kind: ['rock', 'flame', 'sting'][this.ref.titan], cause: TITANS[this.ref.titan], silent: b > 0 });
        if (this.titan) this.titan.atkT = w.t;
        break;
      }
      case EV.sweep: {
        const dir = a ? 1 : -1, y = b ? 175 : 0, hh = b ? 240 : 85;
        w.hazard({ x: 800, y, w: R.W, h: hh, warn: 1.1, live: 0.01, dmg: 0, kind: b ? 'laneHigh' : 'lane', dir,
          onFire: w => w.hazard({ shape: 'wave', x: dir > 0 ? -100 : R.W + 100, y, w: 140, h: hh, warn: 0, live: 2, vx: dir * 1300, kind: 'sickle', cause: 'cronus', dir }) });
        if (this.titan) this.titan.atkT = w.t;
        break;
      }
      case EV.volley: {
        const m = this.foes.get(a); if (m) { m.castT = w.t + 0.6; m.st = 0; }
        w.hazard({ x: clamp(b, 60, R.W - 60), y: 0, w: 130, h: 160, warn: 1.0, live: 0.2, kind: 'spit', cause: 'serpent', sx: c });
        break;
      }
      case EV.claim: {
        const h = this.heroBy(c); if (!h) break;
        const k = DROP_KIND[b];
        if (h.seat) { if (k === 'nectar') w.heal(h, 2); else if (k === 'charge') w.gainStorm(h, 40); else w.emit('score', { h, v: 300, x: h.x, y: h.y + 170 }); }
        w.emit('pickup', { h, kind: k, x: h.x, y: h.y + 60, n: 0 });
        break;
      }
    }
  }

  // World script hook, once per step.
  update(w, dt) {
    if (!this.ref) return;
    for (const m of this.foes.values()) if (m.fading && w.t - m.fading > 0.6) { m.fading = 0; }
    for (const s of this.seats) {
      const h = s.h;
      if (!this.live) { w.clearInput(h); continue; }
      if (h.down) { if (h.downT > R.downMs / 1000 + 3) this.raise(h); continue; }
      for (const [id, p] of this.drops) {
        if (s.claimed.has(id) || Math.abs(p.x - h.x) > 70 || h.y > 140) continue;
        if (p.drop === 'nectar' && h.hp >= h.maxHp) continue;
        s.claimed.add(id); s.op(OP.claim, id); if (s.claimed.size > 40) s.claimed.clear();
      }
      // stand by a fallen god to raise them
      s.revT -= dt;
      const fallen = w.heroes.find(q => q !== h && q.down && Math.abs(q.x - h.x) < 130);
      h.raising = fallen ? (h.raising || 0) + dt : 0;
      if (fallen && h.raising > 0.8 && s.revT <= 0) { s.revT = 1; s.op(OP.revive, fallen.sid); }
      // brushing past marchers hurts
      for (const m of this.foes.values()) {
        if (m.kind === 'serpent' || m.fading) continue;
        const b = w.hurtbox(h);
        if (Math.abs(b.x - m.x) < m.w * 0.35 + b.hw && b.y + b.hh > m.y + 10 && b.y - b.hh < m.y + m.h * 0.8) w.hurt(h, 1, m.cause, m.x);
      }
    }
    for (const p of this.peers.values()) {
      p.px = p.x; p.py = p.y;
      const ox = p.x; p.x = damp(p.x, p.tx, 12, dt); p.y = damp(p.y, p.ty, 14, dt); p.vx = (p.x - ox) / dt;
      p.actT -= dt; if (p.actT <= 0) p.act = '';
    }
  }

  encode(s) {
    for (const [id, dmg] of s.pend) {
      const v = Math.round(dmg); if (v < 1) continue;
      s.op(id ? OP.hit : OP.titan, id, v);
    }
    s.pend.clear();
    const h = s.h;
    const f = (h.face < 0 ? FLAG.left : 0) | (!h.ground ? FLAG.air : 0) | (h.dashT > 0 ? FLAG.dash : 0) | (h.down ? FLAG.down : 0) | (h.act === 'throw' ? FLAG.act : 0) | (h.act === 'raise' ? FLAG.raise : 0);
    return { r: this.round, x: clamp(Math.round(h.x), 0, R.W), y: clamp(Math.round(h.y), 0, 1000), f, g: h.gi, h: clamp(Math.round(h.hp), 0, 20), o: s.ops.slice(0, R.maxOps).map(o => [...o]) };
  }

  peer(id, name, st) {
    let p = this.peers.get(id);
    if (!p) { p = addGod(this.w, st.g, { x: st.x, y: st.y, remote: true, name, sid: id }); this.peers.set(id, p); this.w.emit('peerIn', { h: p, x: p.x, y: p.y }); }
    p.tx = st.x; p.ty = st.y; p.face = st.f & FLAG.left ? -1 : 1; p.ground = !(st.f & FLAG.air); p.dashT = st.f & FLAG.dash ? 0.1 : 0;
    p.down = !!(st.f & FLAG.down); p.hp = st.h; p.vy = 0;
    if (st.g !== p.gi) { p.gi = st.g; p.god = GODS[st.g].id; p.col = GODS[st.g].col; }
    if (st.f & FLAG.raise && p.act !== 'raise') this.w.setAct(p, 'raise', 0.45);
    return p;
  }
  peerShot(id, e) {
    const p = this.peers.get(id); if (!p) return;
    if (e.k >= 2) { this.w.setAct(p, 'raise', 0.45); this.w.emit('smite', { h: p, x: e.x, y: e.y, r: T.smiteRadiusU, ghost: true }); return; }
    const a = e.a / 100; this.w.setAct(p, 'throw', 0.24); p.aim = Math.atan2(Math.sin(a), Math.abs(Math.cos(a)));
    (this.w.ghosts ??= []).push({ x: e.x, y: e.y, vx: Math.cos(a) * T.boltSpeedU, vy: Math.sin(a) * T.boltSpeedU, t: 0, col: p.col, heavy: e.k === 1 });
    if (this.w.ghosts.length > 40) this.w.ghosts.shift();
  }
  dropPeer(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); this.w.heroes = this.w.heroes.filter(h => h !== p); }
  clearPeers() { for (const id of [...this.peers.keys()]) this.dropPeer(id); }
}

export const godFor = addGod;

export function makeBot(w, h, m, i) {
  const b = new Bot(w, h, { skill: 0.6, seed: 11 + i * 7 });
  b.homeX = 500 + ((i * 260) % 700);
  b.wayFn = () => { const f = w.heroes.find(q => q !== h && q.down); return f && (i % 2 === 0 || f === w.me) ? { x: f.x + 40, y: 0, urgent: true, hold: true } : null; };
  b.seek = () => { for (const p of m.drops.values()) if ((p.drop !== 'nectar' || h.hp < h.maxHp - 1) && Math.abs(p.x - h.x) < 500 && p.t > 1.5) return { x: p.x, y: 0 }; return null; };
  return b;
}

// Offline: the same referee on a local clock.
export class LocalRoom {
  constructor({ seed = 1, god = 0, bots = 3, names, skipTo = 0 } = {}) {
    this.clock = 1_000_000; this.ref = Ref.initial(seed); this.n = bots + 1; this.god = god; this.names = names; this.seed = seed;
    Ref.presence(this.ref, this.seatList(), this.clock);
    if (skipTo) { this.ref.start -= skipTo; this.ref.spawnAt = this.clock; }
    this.build();
  }
  seatList() { return Array.from({ length: this.n }, (_, i) => ({ seatId: i + 1, online: true })); }
  build() {
    const w = this.w = makeArena(this.seed + this.ref.round);
    const m = this.dir = new Mirror(w, { now: () => this.clock, local: true });
    this.me = addGod(w, this.god, { x: 700 }); m.seat(this.me, 1, this.ref.rows.find(r => r.id === 1)?.ack ?? 0);
    for (let i = 1; i < this.n; i++) {
      const g = (this.god + i) % 6, h = addGod(w, g, { x: 400 + i * 220, bot: true, name: this.names?.[i - 1] ?? GODS[g].name });
      m.seat(h, i + 1, this.ref.rows.find(r => r.id === i + 1)?.ack ?? 0); m.bots.push(makeBot(w, h, m, i));
    }
    this.acc = 0; this.sync();
  }
  sync() {
    for (const s of this.dir.seats) Ref.reduce(this.ref, this.dir.encode(s), null, { seatId: s.id, now: this.clock });
    Ref.tick(this.ref, this.clock);
  }
  step(dt = T.stepSec) {
    this.clock += dt * 1000; this.acc += dt;
    for (const b of this.dir.bots) b.update(dt);
    if (this.acc >= 0.05) {
      this.acc = 0; const round = this.ref.round; this.sync();
      if (round !== this.ref.round) { this.build(); this.dir.apply(this.ref); return true; }
      this.dir.apply(this.ref);
    }
    if (!this.dir.ref) this.dir.apply(this.ref);
    this.w.step(dt);
    return false;
  }
}
