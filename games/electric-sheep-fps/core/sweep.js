// Night Sweep as one hunter sees it. Mirrors the shared roster into a local Sim.
import { Sim, dirOf } from './sim.js';
import { level } from './levels.js';
import { T, FOES, WEAPONS, KITS } from './tuning.js';
import { N, ROSTER, F_DOWN, F_ARMED, F_STASIS, initial, presence, tick, reduce, packFoes, unpackFoes } from './net.js';
import { damp, dampAngle, wrap } from './util.js';

export const SITES = [
  { level: 'yard', variant: '', at: 'gate', look: 'dusk', name: 'Bay Area Scavengers' },
  { level: 'row', variant: '', at: 'start', look: 'night', name: 'Animal row' },
  { level: 'rosen', variant: 'proving', at: 'start', look: 'proving', name: 'Rosen proving floor' },
  { level: 'roof', variant: '', at: 'lift', look: 'night', name: 'The roof pasture' },
  { level: 'yard', variant: 'wedge', at: 'start', look: 'dusk', name: 'The northern checkpoint' },
];
export const HUNTERS = ['partner', 'resch', 'rick', 'guard', 'crams', 'cop2'];
export const sweepLooks = () => [...new Set([...HUNTERS, ...ROSTER.flatMap(r => FOES[r[0]].looks || [])])];
export const blankState = () => ({ z: 0, p: [0, 0, 0, 0], f: 0, l: 0, r: 0, s: 0, h: [] });
const tag = id => (id % 63) + 1;

// Offline stand-in for the hub.
const copy = o => JSON.parse(JSON.stringify(o));
export class LocalHub {
  constructor(seed = 7) { this.w = initial(seed); this.now = 1000; this.prev = null; this.seat = 1; presence(this.w, [{ seatId: 1, online: true }], this.now); }
  // Carry on alone from where a shared round stood.
  static adopt(w, seat, now, mine) { const h = new LocalHub(); h.w = copy(w); h.seat = seat; h.now = now; h.prev = copy(mine); presence(h.w, [{ seatId: seat, online: true }], now); return h; }
  step(dt, mine) {
    this.now += dt * 1000; const c = copy(mine);
    reduce(this.w, c, this.prev, { seatId: this.seat, now: this.now }); this.prev = c; tick(this.w, this.now);
  }
}

// Another hunter, smoothed between samples.
export class Peer {
  constructor(id, name, color, look, ghost = false) { Object.assign(this, { id, name, color, look, ghost, x: 0, y: 0, z: 0, yaw: 0, speed: 0, shootT: 9, dead: false, armed: false, fresh: true, shots: 0, f: 0 }); }
  set(s) {
    const [x, y, z, yaw] = s.p.map(v => v / 100); this.to = { x, y, z, yaw };
    if (this.fresh) { Object.assign(this, this.to); this.shots = s.s; this.fresh = false; }
    this.fired = Math.min(3, (this.fired || 0) + Math.max(0, s.s - this.shots)); this.shots = s.s;
    this.stasis = !!(s.f & F_STASIS) && !(this.f & F_STASIS) || this.stasis;
    this.f = s.f; this.dead = !!(s.f & F_DOWN); this.armed = !!(s.f & F_ARMED); this.slot = (s.f >> 3) & 7;
  }
  update(dt) {
    if (!this.to) return; const t = this.to, ox = this.x, oz = this.z;
    if (Math.hypot(t.x - ox, t.z - oz) > 8) Object.assign(this, t);
    this.x = damp(this.x, t.x, 12, dt); this.y = damp(this.y, t.y, 12, dt); this.z = damp(this.z, t.z, 12, dt); this.yaw = dampAngle(this.yaw, t.yaw, 12, dt);
    this.speed = damp(this.speed, Math.min(8, Math.hypot(this.x - ox, this.z - oz) / Math.max(dt, 1e-3)), 8, dt); this.shootT += dt;
  }
}
export const pose = (p) => [p.x * 100, p.y * 100, p.z * 100, wrap(p.yaw) * 100].map(Math.round);

export class Sweep {
  constructor(o = {}) {
    this.o = o; this.state = blankState(); this.events = []; this.peers = []; this.site = -1; this.round = 0; this.st = -1; this.wave = -1;
    this.map = new Map(); this.dealt = new Map(); this.score = 0; this.view = null; this.seat = 0; this.downT = 0; this.sendT = 0; this.lead = true; this.out = false; this.stasisT = 0;
    this.bind(blankState(), true);
  }
  emit(t, o = {}) { o.t = t; this.events.push(o); }
  // Move between the local stand-in and the hub.
  bind(state, solo) {
    this.state = state; state.z = N.sweepZone; state.h = []; state.r = 0; state.f = 0;
    this.solo = solo; this.round = 0; this.st = -1; this.wave = -1; this.view = null; this.score = 0; this.dealt.clear(); this.peers = []; this.out = false;
    if (this.sim) this.clear();
  }
  // Keep the round in progress on another authority.
  carry(state, solo) { const { r, h, f, p } = this.state; this.state = state; Object.assign(state, { z: N.sweepZone, r, h, f, p }); this.solo = solo; this.peers = []; }
  clear() { this.sim.clearFoes(); this.map.clear(); this.dealt.clear(); this.state.h = []; if (this.sim.p.dead) this.sim.revive(); this.downT = 0; this.sim.peers = []; }

  enter(site) {
    const S = SITES[site]; this.site = site; this.L = level(S.level, S.variant);
    const sim = this.sim = new Sim(this.L, { seed: 11 + site, diff: this.o.diff, touch: this.o.touch, assist: this.o.assist, stasis: true, god: this.o.god });
    sim.kit('full'); sim.onHit = (f, k, head) => this.hit(f, k, head);
    this.map.clear(); this.dealt.clear(); this.place();
    this.emit('site', { site });
  }
  place() { const m = this.L.marks[SITES[this.site].at], a = (this.seat % 6) * 1.05, d = this.seat % 6 ? 1.6 : 0; this.sim.place(m.x + Math.cos(a) * d, m.z + Math.sin(a) * d, m.yaw); }

  hit(f, k, head) {
    const d = Math.min(100000, (this.dealt.get(f.id) || 0) + Math.max(1, Math.round(k)));
    this.dealt.delete(f.id); this.dealt.set(f.id, d); f.head = head; f.mine = this.sim.t;
  }

  // Take in the shared world.
  sync(w, seat) {
    const S = w?.sweep; if (!S) return;
    this.seat = seat; const me = w.seats.find(s => s.id === seat);
    if (S.r !== this.round) {
      this.round = S.r; this.state.r = S.r; this.st = -1; this.wave = -1; this.score = 0;
      if (S.site !== this.site || !this.sim) this.enter(S.site); else { this.clear(); this.place(); this.sim.revive(); }
      this.sim.allies = [];
      this.emit('round', { depth: S.depth, site: SITES[S.site] });
    }
    this.view = S; this.sim.buff = w.fused ? 1.4 : 1;
    // an AI partner keeps a lone hunter company
    this.team = w.seats.filter(s => s.on && s.sweep).length;
    const lone = this.team <= 1 && this.o.ally !== false;
    if (lone && !this.sim.allies.length) { const p = this.sim.p, q = this.L.snap(p.x + 1.5, p.z + 0.5); this.sim.addAlly('partner', q.x, q.z, 'partner').dmg = 16; }
    else if (!lone && this.sim.allies.length) this.sim.allies = [];
    if (me) { this.score = me.score; this.out = me.out; this.kills = me.kills; }
    const lead = S.lead === seat;
    if (lead !== this.lead || this.sim.puppet === lead) {
      this.lead = lead; this.sim.puppet = !lead;
      for (const f of this.map.values()) { f.path = null; f.st = 'move'; f.stT = 0; f.cd = 1; f.nx = undefined; f.wn = f.n || 0; }
    }
    if (S.st !== this.st || S.wave !== this.wave) {
      const was = this.st; this.st = S.st; this.wave = S.wave;
      if (S.st === 1) { this.sim.fight = { total: S.total, left: S.total, pts: this.L.zones['-'], t: 0, wave: 99, sent: 0 }; this.sim.calm = false; this.emit('wave', { wave: S.wave, boss: S.wave === N.waves - 1 }); }
      else {
        this.sim.fight = null; this.sim.calm = true; this.sim.bolts = [];
        if (was === 1 && S.st === 0) this.emit('clear', { wave: S.wave });
        if (S.st >= 2 && was >= 0) { this.settleKills(S); this.emit(S.st === 2 ? 'won' : 'lost', { score: this.score, wave: S.wave }); }
        if (this.sim.p.dead && S.st === 0) this.revive();
      }
    }
    this.settleKills(S);
    for (const [id, k, hp, max, seed] of S.foes) {
      let f = this.map.get(id);
      if (!f) {
        const pts = this.L.zones['-'], kind = ROSTER[k][0];
        // the same choice on every screen: the seeded point, moved on if someone stands on it
        let q = pts[seed % pts.length];
        for (let i = 0; i < pts.length && Math.hypot(q.x - this.sim.p.x, q.z - this.sim.p.z) < 6; i++) q = pts[(seed + i + 1) % pts.length];
        const at = this.L.snap(q.x + ((seed % 7) - 3) * 0.2, q.z + ((seed % 5) - 2) * 0.2, 0.4);
        f = this.sim.spawn(kind, at.x, at.z, { id }); f.hp = hp; f.max = max; f.n = 0; f.wn = 0;
        if (f.d.looks) f.look = f.d.looks[id % f.d.looks.length];
        this.map.set(id, f); if (k >= 5) this.emit('heavy', { f });
      }
      f.hp = Math.min(f.hp, hp); if (hp - f.hp > 300) f.hp = hp; f.max = max;
      f.phase = f.d.boss && hp < max / 2 ? 1 : 0;
    }
    if (this.sim.fight) { this.sim.fight.left = S.foes.length + S.queue.length; this.sim.fight.total = S.total; }
  }
  settleKills(S) {
    for (const [id, f] of this.map) {
      if (S.foes.some(q => q[0] === id)) continue;
      this.map.delete(id); this.dealt.delete(id);
      if (S.st === 3) { f.dead = true; f.deadT = 9; continue; }
      const mine = (S.last === id && S.by === this.seat) || (S.last !== id && f.mine !== undefined && this.sim.t - f.mine < 1);
      this.sim.kill(f, mine && f.head, mine ? 'me' : 'ally');
    }
  }
  // Enemy positions from the lead.
  hear(d, from) {
    if (this.lead || !this.view || from !== this.view.lead) return;
    for (const r of unpackFoes(d)) {
      const f = this.map.get(r.id); if (!f) continue;
      f.nx = r.x; f.nz = r.z; f.ny = this.L.floorAt(r.x, r.z) + f.alt; f.nyaw = r.yaw;
      const tgt = r.tgt === tag(this.seat) ? this.sim.p : this.peers.find(p => tag(p.id) === r.tgt) || null; f.tgt = tgt;
      const st = r.st === 'stun' || r.st === 'frozen' ? 'move' : r.st;
      if (r.st === 'frozen') f.frozen = Math.max(f.frozen, 0.4); else if (f.frozen > 0.4 && !f.held) f.frozen = 0.2;
      f.stun = r.st === 'stun' ? 0.3 : 0;
      if (r.mode) f.mode = r.mode;
      if (st === 'wind' && (f.st !== 'wind' || f.n !== r.n)) { f.wind = f.mode === 'slam' ? 0.8 : f.mode === 'charge' ? 0.75 : f.d.windSec; f.stT = 0; f.st = 'wind'; f.n = r.n; this.sim.emit('wind', { f, mode: f.mode }); continue; }
      if (st !== f.st) {
        const prev = f.st; f.st = st; f.stT = 0; f.n = r.n;
        if (prev === 'wind' || (st === 'fire')) this.release(f, tgt);
      }
    }
  }
  // A puppet's attack lands here.
  release(f, tgt) {
    const sim = this.sim, p = sim.p, d = Math.hypot(f.x - p.x, f.z - p.z);
    if (f.mode === 'melee') { sim.emit('swing', { f }); if (tgt === p && d < f.d.far + 1) sim.hurt(f.d.dmg, f); }
    else if (f.mode === 'slam') { sim.emit('slam', { f }); if (d < 4.5) sim.hurt(16, f); }
    else if (f.mode === 'charge') { sim.emit('charge', { f }); f.ram = 1; }
    else if (tgt && (f.mode === 'bolt' || f.mode === 'stone')) { f.burst = f.d.burst + (f.phase ? 1 : 0); f.bt = 0; }
  }
  revive() { this.sim.revive(); this.place(); this.downT = 0; this.emit('revive'); }

  step(dt, inp) {
    const sim = this.sim; if (!sim) return;
    const p = sim.p;
    for (const q of this.peers) {
      q.update(dt);
      if (q.fired) {
        q.fired--; q.shootT = 0; const w = WEAPONS[KITS.full[q.slot] || 'laser'], [dx, , dz] = dirOf(q.yaw, 0), ox = q.x + dx * 0.5, oy = q.y + 1.4, oz = q.z + dz * 0.5;
        let t = this.L.ray(ox, oy, oz, dx, 0, dz, 60), tx = ox + dx * t, ty = oy, tz = oz + dz * t, best = 0.25;
        for (const f of this.map.values()) { const c = sim.center(f), a = Math.abs(wrap(Math.atan2(c[0] - ox, c[2] - oz) - q.yaw)); if (a < best) { best = a; [tx, ty, tz] = c; } }
        sim.emit('peerfire', { x: ox, y: oy, z: oz, tx, ty, tz, color: w.color });
      }
      if (q.stasis) { q.stasis = false; for (const f of this.map.values()) if (Math.hypot(f.x - q.x, f.z - q.z) < T.stasisRadiusM) { f.frozen = f.d.boss ? T.stasisSec * 0.6 : T.stasisSec; f.st = 'move'; f.stT = 0; f.held = true; } sim.emit('peerstasis', { q }); }
    }
    sim.peers = this.lead ? this.peers : [];
    if (sim.fight) sim.fight.t += dt;
    sim.step(dt, inp);
    this.stasisT -= dt;
    for (const e of sim.events) { if (e.t === 'fire') this.state.s++; if (e.t === 'stasis') { this.stasisT = 0.6; for (const f of this.map.values()) if (f.frozen > 0) f.held = true; } }
    if (!this.lead) for (const f of this.map.values()) {
      if (f.frozen > 0) { f.frozen -= dt; if (f.frozen <= 0) f.held = false; continue; }
      if (f.burst > 0 && f.tgt) { f.bt -= dt; if (f.bt <= 0) { sim.loose(f, f.tgt); f.burst--; f.bt = f.d.armor ? 0.11 : 0.16; } }
      if (f.ram > 0) { f.ram -= dt; if (Math.hypot(f.x - p.x, f.z - p.z) < 1.4) { f.ram = 0; sim.hurt(16, f); } }
      if (f.st === 'fire' && f.stT > 1.5) f.st = 'move';
    } else for (const f of this.map.values()) if (f.frozen <= 0) f.held = false;
    if (p.dead) { this.downT += dt; if (this.downT > T.reviveSec && !this.out && this.st < 2) this.revive(); }
    const s = this.state;
    s.p = pose(p); s.f = (p.dead ? F_DOWN : 0) | F_ARMED | (this.stasisT > 0 ? F_STASIS : 0) | (sim.cur << 3);
    s.h = [...this.dealt].slice(-3).flat();
  }
  // What the lead tells the others, a few times a second.
  report(dt) {
    if (!this.lead || this.solo || !this.map.size) return null;
    this.sendT -= dt; if (this.sendT > 0) return null; this.sendT = 1 / T.foeHz;
    return packFoes([...this.map.values()].map(f => ({ id: f.id, x: f.x, z: f.z, yaw: f.yaw, st: f.frozen > 0 ? 'frozen' : f.stun > 0 ? 'stun' : f.st, mode: f.mode, tgt: !f.tgt ? 0 : f.tgt === this.sim.p ? tag(this.seat) : tag(f.tgt.id), n: f.wn })));
  }
}
