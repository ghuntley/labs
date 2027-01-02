// Vehicle beats: speeder chases, flight corridors and dogfights. Forward is -Z.
import { T } from './tuning.js';
import { clamp, damp, rng, approach } from './util.js';
import { makeLayout } from './layout.js';

export class Ride {
  constructor(beat, o = {}) {
    this.beat = beat; this.o = o; this.R = rng(o.seed ?? beat.goal);
    this.L = makeLayout(beat, o.seed ?? beat.goal); this.kind = this.L.kind;
    this.air = this.kind !== 'drive'; this.ride = true;
    this.diff = T.difficulty[o.difficulty] || T.difficulty.normal;
    this.quick = !!o.quick;
    this.t = 0; this.events = []; this.done = this.failed = false; this.cause = ''; this.score = 0; this.kills = 0; this.radGain = 0; this.found = 0;
    this.base = this.air ? T.flySpeedMps : T.driveSpeedMps;
    this.hw = this.air ? 16 : T.laneHalfM; this.hh = this.air ? 9 : 0;
    this.len = this.quick ? this.base * 3 : this.L.len;
    this.p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, hp: 100, max: 100, inv: 0, speed: this.base, boost: 1, roll: 0, rollCd: 0, fireCd: 0, heat: 0, bank: 0, st: 'move' };
    this.obs = []; this.foes = []; this.bolts = []; this.gates = []; this.nid = 1; this.combat = this.kind === 'dogfight';
    if (this.combat) {
      this.waves = (beat.foes || [['fighter', 3]]).map(w => w.reduce((s, f) => s + f[1], 0));
      if (this.quick) this.waves = [1];
      this.wave = -1; this.waveT = 0.8;
    } else {
      const gap = this.air ? 90 : 42; let lane = 0;
      for (let d = gap * 2; d < this.len - gap; d += gap * this.R.range(0.8, 1.2)) {
        lane = clamp(lane + this.R.range(-0.9, 0.9), -0.75, 0.75);
        const gx = lane * this.hw, gy = this.air ? this.R.range(-0.6, 0.6) * this.hh : 0;
        this.gates.push({ x: gx, y: gy, z: -d, r: this.air ? 6 : 3.2, got: false });
        const n = this.air ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const r = this.air ? this.R.range(3, 6) : this.R.range(1.3, 2.2);
          let x = this.R.range(-this.hw, this.hw), y = this.air ? this.R.range(-this.hh, this.hh) : 0;
          if (Math.hypot(x - gx, this.air ? y - gy : 0) < r + (this.air ? 7 : 4)) x = gx + (gx > 0 ? -1 : 1) * (r + (this.air ? 8 : 4.5) + i * 3);
          if (Math.abs(x) > this.hw + 3) continue;
          this.obs.push({ x, y, z: -d - gap * this.R.range(0.3, 0.6), r, v: this.R.int(0, 99), hit: false });
        }
      }
    }
  }
  emit(type, d = {}) { d.type = type; this.events.push(d); }
  addScore(n, why) { this.score += n; this.emit('score', { n, why }); }
  get progress() { return this.combat ? clamp((this.wave + (this.wave >= 0 ? 1 - this.foes.length / this.waves[this.wave] : 0)) / this.waves.length, 0, 1) : clamp(-this.p.z / this.len, 0, 1); }

  press(a) {
    const p = this.p; if (this.done || p.st === 'dead') return;
    if (a === 'dodge') {
      if (p.rollCd > 0) return this.emit('deny', { a });
      p.roll = 0.5; p.rollCd = 1.1; p.inv = 0.55; p.rollDir = Math.sign(this.input?.mx || 1) || 1; this.emit('dodge', {});
    } else if (a === 'strike' || a === 'shoot' || a === 'will') this.fire();
  }
  target() {
    let best = null, bs = 1e9; const p = this.p;
    for (const f of this.foes) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < bs) { bs = d; best = f; } }
    return best;
  }
  fire() {
    const p = this.p; if (!this.combat || p.fireCd > 0) return;
    if (p.heat > 1) { if (!p.over) { p.over = true; this.emit('deny', { a: 'shoot' }); } return; }
    p.fireCd = 0.13; p.heat += 0.07;
    const f = this.target(); let tx = p.x, ty = p.y, tz = p.z - 150;
    if (f && Math.hypot(f.x - p.x, f.y - p.y) < 7) {
      tx = f.x; ty = f.y; tz = f.z; f.hp -= 10 / this.diff.hp * (this.quick ? 5 : 1);
      this.emit('rideHit', { f });
      if (f.hp <= 0) { this.foes.splice(this.foes.indexOf(f), 1); this.kills++; this.addScore(150, 'kill'); this.emit('rideKill', { f }); }
    }
    this.emit('rideShot', { x: p.x, y: p.y, z: p.z, tx, ty, tz });
  }
  hurt(n, cause) {
    const p = this.p; if (p.inv > 0 || this.god || this.done || p.st === 'dead') return;
    p.hp -= n * this.diff.dmg; p.inv = 0.8; this.emit('hurt', { n, cause });
    if (p.hp <= 0) { p.hp = 0; p.st = 'dead'; this.cause = cause; this.failT = 1.5; this.emit('died', { cause }); }
  }
  win() { if (!this.done) { this.done = true; this.addScore(T.beatScore, 'beat'); this.emit('won'); } }

  update(dt, i = {}) {
    this.input = i; this.t += dt; const p = this.p;
    if (p.st === 'dead') { this.failT -= dt; if (this.failT <= 0 && !this.failed) { this.failed = true; this.emit('failed', { cause: this.cause }); } return; }
    for (const k of ['inv', 'roll', 'rollCd', 'fireCd']) p[k] = Math.max(0, p[k] - dt);
    p.heat = Math.max(0, p.heat - dt * (p.over ? 0.6 : 0.35)); if (p.over && p.heat < 0.3) p.over = false;
    const mx = i.mx || 0, my = -(i.mz || 0);
    const boosting = !this.combat && (i.boost || (!this.air && my > 0.5) || i.fire) && p.boost > 0.05;
    p.boosting = boosting; p.boost = clamp(p.boost + (boosting ? -0.35 : 0.15) * dt, 0, 1);
    const brake = !this.air && my < -0.5;
    p.speed = damp(p.speed, this.base * (boosting ? 1.45 : brake ? 0.7 : 1), 3, dt);
    const lat = this.air ? 20 : 13;
    p.vx = damp(p.vx, mx * lat + (p.roll > 0 ? p.rollDir * lat * 0.8 : 0), 7, dt);
    p.vy = this.air ? damp(p.vy, my * lat * 0.75, 7, dt) : 0;
    p.x = clamp(p.x + p.vx * dt, -this.hw, this.hw); p.y = clamp(p.y + p.vy * dt, -this.hh, this.hh);
    p.bank = damp(p.bank, -p.vx / lat, 6, dt);
    p.z -= p.speed * dt;
    if (this.done) return;
    if (this.combat) return this.dogfight(dt, i);
    for (const o of this.obs) {
      if (o.hit || Math.abs(o.z - p.z) > o.r + 1) continue;
      if (Math.hypot(o.x - p.x, this.air ? o.y - p.y : 0) < o.r + 0.6) { o.hit = true; p.speed *= 0.6; this.hurt(20, this.air ? 'Hull breach' : 'Wrecked on the road'); this.emit('crash', { o }); }
    }
    for (const g of this.gates) if (!g.got && !g.miss && p.z < g.z) {
      if (Math.hypot(g.x - p.x, this.air ? g.y - p.y : 0) < g.r) { g.got = true; p.boost = Math.min(1, p.boost + 0.25); this.chain = (this.chain || 0) + 1; this.addScore(20 + this.chain * 5, 'gate'); this.emit('gate', { g, n: this.chain }); }
      else { g.miss = true; this.chain = 0; }
    }
    if (-p.z >= this.len) this.win();
  }

  dogfight(dt, i) {
    const p = this.p;
    if (i.fire || i.auto) this.fire();
    if (!this.foes.length) {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        if (++this.wave >= this.waves.length) { this.wave = this.waves.length; return this.win(); }
        this.waveT = 1.5;
        for (let k = 0; k < this.waves[this.wave]; k++) this.foes.push({ id: this.nid++, x: this.R.range(-10, 10), y: this.R.range(-5, 5), z: p.z - 220, d: 220, hp: 160, max: 160, ph: this.R.range(0, 6), cd: this.R.range(2, 4), tx: 0, ty: 0, hold: 0, wind: 0 });
        this.emit('wave', { i: this.wave, n: this.waves.length });
      }
    }
    for (const f of this.foes) {
      f.hold -= dt; f.ph += dt;
      if (f.hold <= 0) { f.hold = this.R.range(1.5, 3); f.tx = this.R.range(-12, 12); f.ty = this.R.range(-6, 6); }
      f.d = approach(f.d, 70 + (f.id % 3) * 18, 60 * dt);
      const ox = f.x; f.x = damp(f.x, f.tx + Math.sin(f.ph) * 2, 0.9, dt); f.y = damp(f.y, f.ty + Math.cos(f.ph * 1.3) * 1.5, 0.9, dt);
      f.bank = (ox - f.x) / Math.max(dt, 1e-3) * 0.08; f.z = p.z - f.d;
      f.cd -= dt;
      if (f.cd <= 0 && f.d < 130) {
        if (!f.wind) { f.wind = 0.8; this.emit('rideWind', { f }); }
      }
      if (f.wind > 0) {
        f.wind -= dt;
        if (f.wind <= 0) {
          f.wind = 0; f.cd = this.R.range(2.5, 4.5);
          for (let k = 0; k < 3; k++) this.bolts.push({ x: f.x, y: f.y, d: f.d + k * 8, vx: (p.x - f.x) / (f.d / 90), vy: (p.y - f.y) / (f.d / 90), z: f.z });
          this.emit('foeShot', { f });
        }
      }
    }
    for (const b of this.bolts) {
      b.d -= 90 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z = p.z - b.d;
      if (b.d < 1 && !b.dead) { b.dead = true; if (Math.hypot(b.x - p.x, b.y - p.y) < 2.2) this.hurt(10, 'Shot down'); }
    }
    this.bolts = this.bolts.filter(b => !b.dead);
  }
}
