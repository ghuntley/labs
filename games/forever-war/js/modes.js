// Simulations for the scenes away from walking: rides, relativistic transit,
// the command table and hands-on tasks. Pure logic, fixed step.
import { T, DIFFICULTY } from './tuning.js';
import { clamp, damp, rng } from './util.js';
import { gamma } from './campaign.js';

class Mode {
  constructor(def, o = {}) {
    this.def = def; this.rand = rng(o.seed || 11); this.t = 0; this.events = []; this.done = false; this.failed = null; this.bonus = 0; this.kills = 0;
    this.quick = !!o.quick; this.god = !!o.god; this.diff = DIFFICULTY[o.diff] || DIFFICULTY.normal; this.ease = o.ease || 1; this.gap = o.gap || 0; this.prev = {};
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  edge(inp, k) { const e = !!inp[k] && !this.prev[k]; this.prev[k] = !!inp[k]; return e; }
  win() { if (!this.done && !this.failed) { this.done = true; this.emit('complete'); } }
  lose(why) { if (!this.done && !this.failed) { this.failed = why; this.emit('fail', { why }); } }
}

// ------------------------------------------------------------------ ride
// def: { speed, len, half, fly:[lo,hi], gates, obstacles, targets, hp }
export class Ride extends Mode {
  constructor(def, o = {}) {
    super(def, o);
    this.def = def = { ...def, pillars: def.course === 'sea' };
    this.speed0 = def.speed || 30; this.len = (def.len || 1200) * (this.quick ? 0.15 : 1); this.half = def.half || 12; this.fly = def.fly || null;
    this.x = 0; this.y = this.fly ? (this.fly[0] + this.fly[1]) / 2 : 0; this.z = 0; this.vx = 0; this.vy = 0; this.thr = 1; this.hp = 100; this.mercy = 0; this.cd = 0; this.roll = 0; this.rollCd = 0;
    this.things = []; this.gates = 0; this.passed = 0; this.streak = 0;
    const R = this.rand, sp = def.spacing || this.speed0 * 1.6; let id = 0;
    const ry = () => (this.fly ? R.range(this.fly[0] + 2, this.fly[1] - 2) : 0);
    let gx = 0, gy = this.y;
    for (let z = sp * 2; z < this.len - sp; z += sp) {
      gx = clamp(gx + R.range(-0.7, 0.7) * this.half, -this.half * 0.8, this.half * 0.8);
      if (this.fly) gy = clamp(gy + R.range(-0.4, 0.4) * (this.fly[1] - this.fly[0]), this.fly[0] + 3, this.fly[1] - 3);
      if (def.gates !== false) { this.things.push({ id: id++, k: 'gate', x: gx, y: gy, z, r: def.gateR || this.half * 0.3 }); this.gates++; }
      const no = def.obstacles ?? 1;
      for (let i = 0; i < no; i++) {
        let ox = R.range(-this.half, this.half); if (Math.abs(ox - gx) < this.half * 0.45) ox = gx > 0 ? gx - this.half * 0.7 : gx + this.half * 0.7;
        this.things.push({ id: id++, k: 'rock', x: clamp(ox, -this.half, this.half), y: ry(), z: z + sp * R.range(0.35, 0.65), r: def.rockR || this.half * 0.14, v: R.int(0, 9) });
      }
      for (let i = 0; i < (def.targets || 0); i++) this.things.push({ id: id++, k: 'foe', x: R.range(-this.half, this.half), y: ry(), z: z + sp * R.range(0.2, 0.9), r: def.foeR || this.half * 0.15, hp: 2, ph: R() * 6 });
    }
  }
  get progress() { return clamp(this.z / this.len, 0, 1); }
  step(dt, inp) {
    if (this.done || this.failed) return;
    this.t += dt; this.mercy -= dt; this.cd -= dt; this.rollCd -= dt; this.roll -= dt;
    const steer = T.rideSteerPerS * this.half / 10;
    const dodge = this.edge(inp, 'dodge') || this.edge(inp, 'jump');
    if (dodge && this.rollCd <= 0) { this.roll = 0.5; this.rollCd = 1.5; this.vx = (inp.mx || 1) * steer * 2; this.emit('dodge'); }
    this.vx = damp(this.vx, inp.mx * steer, T.rideResponsePerS, dt);
    // screen right is -x when travelling toward +z
    this.x = clamp(this.x - this.vx * dt, -this.half, this.half);
    if (this.fly) { this.vy = damp(this.vy, inp.mz * steer * 0.8, T.rideResponsePerS, dt); this.y = clamp(this.y + this.vy * dt, this.fly[0], this.fly[1]); }
    const want = this.fly ? (inp.sprint ? T.rideMaxSpeed : 1) : inp.sprint || inp.mz > 0.3 ? T.rideMaxSpeed : inp.mz < -0.3 ? T.rideMinSpeed : 1;
    this.thr = damp(this.thr, want, 2.5, dt);
    const z0 = this.z; this.z += this.speed0 * this.thr * dt;
    if (inp.fire && this.cd <= 0 && this.def.targets) {
      this.cd = T.rideFireS; let best = null, bs = 1e9;
      for (const t of this.things) if (t.k === 'foe' && !t.gone && t.z > this.z && t.z < this.z + this.speed0 * 5) {
        const off = Math.hypot(t.x - this.x, this.fly ? t.y - this.y : 0); if (off < this.half * (inp.assist > 10 ? 0.6 : 0.4) && off + (t.z - this.z) * 0.05 < bs) { bs = off + (t.z - this.z) * 0.05; best = t; }
      }
      this.emit('rfire', { to: best ? { x: best.x, y: best.y, z: best.z } : { x: this.x, y: this.y, z: this.z + 150 } });
      if (best && --best.hp <= 0) { best.gone = true; this.kills++; this.bonus += 10; this.emit('rkill', { x: best.x, y: best.y, z: best.z }); }
    }
    for (const t of this.things) {
      if (t.gone) continue;
      if (t.k === 'foe') { t.x = clamp(t.x + Math.sin(this.t * 1.5 + t.ph) * dt * this.half * 0.3, -this.half, this.half); t.z += this.speed0 * 0.3 * dt; }
      if (t.z > this.z || t.z <= z0 - (t.k === 'foe' ? 5 : 0)) continue;
      if (t.hit) continue; t.hit = true;
      const d = t.k === 'rock' && this.def.pillars ? (this.y < t.y + t.r * 1.5 ? Math.abs(t.x - this.x) : 1e9) : Math.hypot(t.x - this.x, this.fly ? t.y - this.y : 0);
      if (t.k === 'gate') {
        if (d < t.r) { this.passed++; this.streak++; this.bonus += T.rideGateBonus + Math.min(this.streak, 10) * 2; this.hp = Math.min(100, this.hp + 4); this.emit('gate', { n: this.streak, x: t.x, y: t.y, z: t.z }); }
        else { this.streak = 0; this.emit('miss'); }
      } else if (d < t.r + this.half * 0.06 && this.roll <= 0 && this.mercy <= 0) {
        t.gone = t.k === 'foe'; this.mercy = T.rideMercyS; this.streak = 0; this.thr = 0.6;
        if (!this.god) this.hp -= T.rideHitCost * this.diff.dmg * this.ease * (1 + this.gap * 0.5);
        this.emit('crash', { x: t.x, y: t.y, z: t.z });
        if (this.hp <= 0) { this.hp = 0; this.lose(this.def.why || 'Wrecked'); }
      }
    }
    if (this.z >= this.len) { if (this.def.need && this.passed < this.gates * this.def.need && !this.quick && !this.god) this.lose(this.def.why || 'Too far off course'); else this.win(); }
  }
  auto(inp) {
    const look = this.things.filter(t => !t.hit && !t.gone && t.z > this.z).sort((a, b) => a.z - b.z);
    const g = look.find(t => t.k === 'gate'); let tx = g ? g.x : 0, ty = g ? g.y : this.y;
    const r = look.find(t => t.k === 'rock' && t.z - this.z < this.speed0 * 1.2);
    if (r && Math.abs(r.x - tx) < r.r * 2 && (!this.fly || this.def.pillars || Math.abs(r.y - ty) < r.r * 2)) tx = r.x + (r.x > 0 ? -1 : 1) * r.r * 2.5;
    inp.mx = clamp(-(tx - this.x) / (this.half * 0.2), -1, 1); inp.mz = this.fly ? clamp((ty - this.y) / (this.half * 0.2), -1, 1) : 0; inp.fire = true;
    return inp;
  }
}

// ------------------------------------------------------------------ transit
// def: { from, to, years, subj (years felt), beta, hops }
// The player trims the course. Riding high in the band arrives sooner in
// Earth's calendar; drifting low costs years but banks more pay.
export class Transit extends Mode {
  constructor(def, o = {}) {
    super(def, o);
    this.dur = this.quick ? 2 : def.dur || T.transitS; this.c = 0; this.v = 0; this.band = 0; this.acc = 0; this.inBand = 0; this.hop = 0;
    this.hops = def.hops || 1; this.ph = this.rand() * 10; this.choice = o.choice || 0; this.band = this.bandAt(0); this.c = this.band; this.inside = true;
  }
  bandAt(t) { return Math.sin(t * 0.45 + this.ph) * 0.45 + Math.sin(t * 1.1 + this.ph * 2) * 0.15; }
  get u() { return clamp(this.t / this.dur, 0, 1); }
  get beta() { const u = (this.u * this.hops) % 1, top = this.def.beta || 0.9; return top * Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.5; }
  get gamma() { return gamma(this.beta); }
  // years shown on the two clocks
  get earth() { return this.def.years * this.u; }
  get felt() { return this.def.subj * this.u; }
  get drift() { return clamp(this.acc + this.choice, -0.8, 0.8) * (this.def.years < 2 ? 0.4 : 1); }
  step(dt, inp) {
    if (this.done) return;
    this.t += dt;
    this.band = this.bandAt(this.t);
    const turb = (Math.sin(this.t * 2.3 + this.ph) + Math.sin(this.t * 3.7)) * T.transitTurbulence * 0.5;
    const steer = inp.mz || -inp.mx;
    this.v = damp(this.v, steer * T.transitSteerPerS + turb, 5, dt);
    this.c = clamp(this.c + this.v * dt, -1, 1);
    const off = this.c - this.band, k = this.quick ? 0 : dt;
    this.inside = Math.abs(off) < T.transitBand;
    if (this.inside) { this.inBand += dt; this.acc -= T.transitDriftPerS * 0.25 * k; }
    else this.acc += (off < 0 ? 1 : -0.6) * T.transitDriftPerS * k * Math.min(2, Math.abs(off) * 4);
    const h = Math.min(this.hops - 1, Math.floor(this.u * this.hops));
    if (h !== this.hop) { this.hop = h; this.emit('jump', { n: h }); }
    if (this.t >= this.dur) { this.bonus = Math.round(this.inBand / this.dur * 300); this.win(); }
  }
  auto(inp) { inp.mz = clamp((this.band - this.c) * 6, -1, 1); inp.mx = 0; return inp; }
}

// ------------------------------------------------------------------ command
// A plotting table. Contacts close on the centre; the player assigns lasers,
// interceptors and shelters. Coordinates are in a unit disc.
// def: { waves:[{n, kind, hp, speed}], lasers, interceptors, troops }
export const CONTACTS = {
  drone: { hp: 1, speed: 0.09, dmg: 10, label: 'Drone' }, missile: { hp: 1, speed: 0.16, dmg: 14, label: 'Missile' },
  split: { hp: 2, speed: 0.07, dmg: 16, label: 'Splitter', split: 3 }, cruiser: { hp: 14, speed: 0.025, dmg: 60, label: 'Cruiser', big: true },
  carrier: { hp: 3, speed: 0.06, dmg: 15, label: 'Carrier' }, mirv: { hp: 1, speed: 0.12, dmg: 7, label: 'Warhead' },
};
export class Command extends Mode {
  constructor(def, o = {}) {
    super(def, o);
    this.waves = this.quick ? def.waves.slice(0, 1) : def.waves; this.wave = -1; this.gapT = 1; this.foes = []; this.id = 1; this.heat = 0;
    this.lasers = Array.from({ length: def.lasers || 3 }, (_, i) => ({ i, cd: 0, a: i / (def.lasers || 3) * 6.283 }));
    this.icept = (def.interceptors ?? 4) + (o.icept || 0); this.slow = o.slow || 1; this.flying = []; this.beams = []; this.shield = 0; this.shieldCd = 0; this.sel = null; this.lost = 0;
    this.total = this.waves.reduce((s, w) => s + w.reduce((q, g) => q + g.n, 0), 0);
  }
  add(kind, x, y, g = {}) {
    const c = CONTACTS[kind], k = 1 + this.gap * 0.5;
    const f = { id: this.id++, kind, x, y, hp: (g.hp || c.hp), max: g.hp || c.hp, sp: (g.speed || c.speed) * k * this.slow * (this.quick ? 2 : 1), dmg: c.dmg, big: !!c.big, split: c.split, mark: 0 };
    this.foes.push(f); return f;
  }
  next() {
    this.wave++; const R = this.rand, base = R() * 6.283;
    for (const g of this.waves[this.wave]) for (let i = 0; i < g.n; i++) {
      const a = (g.arc ?? 6.283) >= 6.28 ? base + i / g.n * 6.283 + R() * 0.4 : base + (i / Math.max(1, g.n - 1) - 0.5) * g.arc, r = 1 + R() * 0.15 + (g.delay || 0);
      this.add(g.kind || 'drone', Math.cos(a) * r, Math.sin(a) * r, g);
    }
    this.emit('wave', { n: this.wave + 1, of: this.waves.length });
  }
  nearest(x, y, max = 0.2) { let b = null, bd = max; for (const f of this.foes) { const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; b = f; } } return b; }
  threat() { return this.foes.slice().sort((a, b) => (Math.hypot(a.x, a.y) / a.sp + a.mark * 3) - (Math.hypot(b.x, b.y) / b.sp + b.mark * 3))[0]; }
  // Assign the next ready laser, or an interceptor.
  engage(f = this.threat()) {
    if (!f || this.done || this.failed) return false;
    const L = this.lasers.find(l => l.cd <= 0);
    if (!L) { this.emit('deny'); return false; }
    L.cd = T.cmdLaserRechargeS; this.beams.push({ a: L.a, x: f.x, y: f.y, t: 0.4 }); this.emit('zap');
    this.damage(f, 1); return true;
  }
  intercept(f = this.threat()) {
    if (!f || this.done || this.failed) return false;
    if (this.icept <= 0) { this.emit('deny'); return false; }
    this.icept--; f.mark++; this.flying.push({ x: 0, y: 0, f, t: 0 }); this.emit('icept'); return true;
  }
  shelter() {
    if (this.shieldCd > 0 || this.done) { this.emit('deny'); return false; }
    this.shield = 4; this.shieldCd = 14; this.emit('shelter'); return true;
  }
  damage(f, n) {
    f.hp -= n; f.flash = 0.3; if (f.hp > 0) return;
    this.foes = this.foes.filter(q => q !== f); this.kills++; this.bonus += f.big ? 200 : 20; this.emit('ckill', { x: f.x, y: f.y, big: f.big });
  }
  step(dt, inp) {
    if (this.done || this.failed) return;
    this.t += dt;
    if (this.edge(inp, 'fire')) this.engage();
    if (this.edge(inp, 'alt')) this.intercept();
    if (this.edge(inp, 'dodge') || this.edge(inp, 'use')) this.shelter();
    for (const l of this.lasers) l.cd = Math.max(0, l.cd - dt);
    this.shield -= dt; this.shieldCd -= dt; this.heat = Math.max(0, this.heat - T.cmdHeatCoolPerS * dt);
    for (const b of this.beams) b.t -= dt; this.beams = this.beams.filter(b => b.t > 0);
    if (!this.foes.length) {
      if (this.wave >= this.waves.length - 1) { this.bonus += Math.round((100 - this.heat) * 3); return this.win(); }
      this.gapT -= dt; if (this.gapT <= 0) { this.next(); this.gapT = this.quick ? 0.5 : T.cmdWaveGapS; if (this.wave > 0) this.icept += this.def.resupply ?? 2; }
    }
    for (const f of this.foes.slice()) {
      const r = Math.hypot(f.x, f.y); f.flash = Math.max(0, (f.flash || 0) - dt);
      const st = f.sp * dt; f.x -= f.x / r * st; f.y -= f.y / r * st;
      if (f.split && r < 0.6) { this.foes = this.foes.filter(q => q !== f); for (let i = 0; i < f.split; i++) { const a = Math.atan2(f.y, f.x) + (i - 1) * 0.25; this.add('mirv', Math.cos(a) * r, Math.sin(a) * r); } this.emit('split', { x: f.x, y: f.y }); continue; }
      if (r < 0.1) {
        this.foes = this.foes.filter(q => q !== f); this.lost++;
        const dmg = f.dmg * (T.cmdHeatPerHit / 10) * this.diff.dmg * this.ease * (this.shield > 0 ? 0.25 : 1);
        if (!this.god) this.heat += dmg;
        this.emit('chit', { x: f.x, y: f.y, shielded: this.shield > 0 });
        if (this.heat >= T.cmdMaxHeat) { this.heat = 100; return this.lose(this.def.why || 'Defences overrun'); }
      }
    }
    for (const m of this.flying) {
      m.t += dt; const dx = m.f.x - m.x, dy = m.f.y - m.y, d = Math.hypot(dx, dy), st = dt / T.cmdInterceptS;
      if (!this.foes.includes(m.f)) { const n = this.threat(); if (!n) { m.dead = true; this.icept++; continue; } m.f = n; n.mark++; continue; }
      if (d <= st + 0.02) { m.dead = true; m.f.mark--; this.damage(m.f, 3); } else { m.x += dx / d * st; m.y += dy / d * st; }
    }
    this.flying = this.flying.filter(m => !m.dead);
  }
  auto() {
    const f = this.threat(); if (!f) return;
    if (this.lasers.some(l => l.cd <= 0)) this.engage(f);
    else if ((f.hp > 1 || Math.hypot(f.x, f.y) < 0.5) && !f.mark && this.icept > 0) this.intercept(f);
    if (Math.hypot(f.x, f.y) < 0.2 && this.shieldCd <= 0) this.shelter();
  }
}

// ------------------------------------------------------------------ tasks
// kind: gauge (stop a needle in the zone n times) | balance (hold a marker in
// the zone) | seq (press the shown order) | pick (budgeted choices) | mash
// | hold (keep pressure in a band) | code (enter digits)
export class Task extends Mode {
  constructor(def, o = {}) {
    super(def, o);
    this.kind = def.kind; this.n = 0; this.need = this.quick ? 1 : def.n || 3; this.miss = 0; this.v = 0; this.dir = 1; this.prog = 0; this.vel = 0; this.cool = 0.3;
    const R = this.rand;
    this.zone = (def.zone || T.taskZone) * (o.diff === 'story' ? 1.4 : o.diff === 'hard' ? 0.8 : 1);
    this.target = R.range(0.3, 0.7);
    if (this.kind === 'seq') { this.keys = def.keys || ['A', 'B', 'C', 'D']; this.order = def.order || Array.from({ length: def.len || 5 }, () => R.int(0, this.keys.length - 1)); if (this.quick) this.order = this.order.slice(0, 2); this.need = this.order.length; }
    if (this.kind === 'code') { this.order = String(def.code).split(''); this.entry = ''; this.need = this.order.length; }
    if (this.kind === 'pick') { this.budget = Math.round((def.budget || 100) * (o.budgetK || 1)); this.left = this.budget; this.chosen = new Set(); this.need = def.need || 1; this.priceK = o.priceK || 1; }
    if (this.kind === 'balance' || this.kind === 'hold') { this.v = this.kind === 'hold' ? 0 : 0.5; this.need = this.quick ? 0.6 : def.time || T.taskHoldS; this.target = def.target ?? 0.5; }
    if (this.kind === 'mash') this.need = this.quick ? 3 : def.n || 15;
    this.limit = this.quick ? 0 : def.limit || 0;
  }
  price(i) { return Math.round(this.def.items[i].cost * this.priceK); }
  good() { this.n++; this.bonus += this.kind === 'mash' ? 4 : 25; this.emit('good', { n: this.n }); if (this.n >= this.need) this.finish(); }
  bad() { this.miss++; this.emit('bad'); if (this.def.strikes && this.miss >= this.def.strikes && !this.quick) this.lose(this.def.why || 'Too many mistakes'); }
  finish() { this.result = { miss: this.miss, chosen: this.chosen ? [...this.chosen] : [], spent: this.budget ? this.budget - this.left : 0, perfect: this.miss === 0 }; if (!this.miss) this.bonus += 100; this.win(); }
  // Discrete input from UI or keys.
  press(i = 0) {
    if (this.done || this.failed) return;
    switch (this.kind) {
      case 'gauge':
        if (this.cool > 0) return; this.cool = 0.25;
        if (Math.abs(this.v - this.target) <= this.zone / 2) { this.target = this.rand.range(0.2, 0.8); this.good(); } else this.bad();
        break;
      case 'mash': this.good(); break;
      case 'seq': if (this.order[this.n] === i) this.good(); else this.bad(); break;
      case 'code':
        if (i === 'x') { this.entry = this.entry.slice(0, -1); this.n = this.entry.length; return; }
        this.entry += i; this.n = this.entry.length; this.emit('key');
        if (this.entry.length >= this.order.length) { if (this.entry === this.order.join('')) { this.n = this.need; this.emit('good'); this.finish(); } else { this.entry = ''; this.n = 0; this.bad(); } }
        break;
      case 'pick': {
        if (i === 'ok') { if (this.canFinish()) { this.bonus += 50; this.finish(); } else this.emit('deny'); return; }
        const it = this.def.items[i]; if (!it) return;
        if (this.chosen.has(i)) { this.chosen.delete(i); this.left += this.price(i); }
        else if (this.price(i) <= this.left) { this.chosen.add(i); this.left -= this.price(i); }
        else { this.emit('deny'); return; }
        this.n = this.chosen.size; this.emit('key');
      }
    }
  }
  canFinish() {
    const items = this.def.items, req = items.every((it, i) => !it.req || this.chosen.has(i));
    const val = [...this.chosen].reduce((s, i) => s + (items[i].val || 0), 0);
    return req && this.chosen.size >= this.need && val >= (this.def.goal || 0);
  }
  get value() { return this.chosen ? [...this.chosen].reduce((s, i) => s + (this.def.items[i].val || 0), 0) : 0; }
  step(dt, inp) {
    if (this.done || this.failed) return;
    this.t += dt; this.cool -= dt;
    if (this.limit && this.t > this.limit) { if (this.def.soft) return this.finish(); return this.lose(this.def.why || 'Out of time'); }
    const hit = this.edge(inp, 'fire') | this.edge(inp, 'use') | this.edge(inp, 'jump');
    switch (this.kind) {
      case 'gauge':
        this.v += this.dir * dt * (this.def.speed || T.taskGaugeSpeed) * (1 + this.n * 0.12);
        if (this.v > 1) { this.v = 1; this.dir = -1; } if (this.v < 0) { this.v = 0; this.dir = 1; }
        if (hit) this.press();
        break;
      case 'mash': if (hit) this.press(); break;
      case 'balance': {
        if (this.def.wander !== false) this.target = 0.5 + Math.sin(this.t * 0.7) * 0.22;
        const drift = (Math.sin(this.t * 1.9) * 0.6 + Math.sin(this.t * 3.1 + 1) * 0.4) * T.taskBalanceDrift;
        this.vel = damp(this.vel, (inp.mx || inp.mz) * T.taskBalancePush * 0.5 + drift, 6, dt);
        this.v = clamp(this.v + this.vel * dt, 0, 1); this.track(dt); break;
      }
      case 'hold': {
        if (this.def.wander) this.target = (this.def.target ?? 0.6) + Math.sin(this.t * 0.6) * 0.15;
        const on = inp.fire || inp.use || inp.jump || this.held;
        this.vel = damp(this.vel, on ? 0.55 : -0.4, 5, dt); this.v = clamp(this.v + this.vel * dt, 0, 1); this.track(dt); break;
      }
    }
  }
  track(dt) {
    this.inside = Math.abs(this.v - this.target) <= this.zone / 2 + 0.02;
    if (this.inside) { const before = Math.floor(this.prog); this.prog += dt; if (Math.floor(this.prog) > before) this.emit('tick'); }
    else if (this.t > 1.5) { this.outT = (this.outT || 0) + dt; if (this.outT > 1.5) { this.outT = 0; this.bad(); } }
    if (this.prog >= this.need) { this.bonus += 75; this.finish(); }
  }
  auto(inp) {
    inp.fire = false; inp.mx = 0;
    switch (this.kind) {
      case 'gauge': if (Math.abs(this.v - this.target) < this.zone / 3) this.press(); break;
      case 'mash': if (Math.floor(this.t * 10) !== this.lastA) { this.lastA = Math.floor(this.t * 10); this.press(); } break;
      case 'seq': if (this.t > (this.n + 1) * 0.15) this.press(this.order[this.n]); break;
      case 'code': if (this.t > (this.n + 1) * 0.1) this.press(this.order[this.n]); break;
      case 'balance': inp.mx = clamp((this.target - this.v) * 8, -1, 1); break;
      case 'hold': inp.fire = this.v + this.vel * 0.2 < this.target; break;
      case 'pick': {
        const idx = this.def.items.map((_, i) => i).sort((a, b) => (this.def.items[b].req ? 1 : 0) - (this.def.items[a].req ? 1 : 0) || ((this.def.items[b].val || 0) / (this.price(b) || 1)) - ((this.def.items[a].val || 0) / (this.price(a) || 1)));
        for (const i of idx) { if (this.canFinish()) break; if (!this.chosen.has(i)) this.press(i); }
        this.press('ok');
      }
    }
    return inp;
  }
}
