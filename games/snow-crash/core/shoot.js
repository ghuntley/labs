// Reason: a mounted hypervelocity gun against boats and deck turrets.
import { T, FEEL } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, damp } from './util.js';

export class Shoot extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.turrets = !!this.p.turrets;
    this.total = this.quick ? 3 : (this.p.foes || 6) + (this.turrets ? 1 : 0);
    this.yaw = 0; this.pitch = 0.02; this.heat = 0; this.over2 = 0; this.cd = 0; this.firing = false; this.spin = 0;
    this.foes = []; this.spawned = 0; this.kills = 0; this.spawnT = 0.5; this.cover = 0; this.coverCd = 0; this.shots = [];
    this.span = this.turrets ? 0.9 : 1.2; this.assist = o.assist ?? true;
  }
  verbs() { return ['Fire', 'Take cover', '']; }
  spawn() {
    const i = this.spawned++, last = this.turrets && i === this.total - 1;
    let f;
    if (this.turrets) {
      const yaw = last ? 0 : (i / Math.max(1, this.total - 2) - 0.5) * 1.4, d = 70;
      f = { kind: last ? 'hull' : 'turret', x: Math.sin(yaw) * d, y: last ? 9 : 22, z: -Math.cos(yaw) * d, r: last ? 5 : 3.2, hp: last ? 500 : 220 };
      if (last) { f.z = -62; f.x = 0; }
    } else {
      const big = i === this.total - 1 && !this.quick, a = this.R.range(-0.9, 0.9), d = big ? 110 : this.R.range(90, 130);
      f = { kind: big ? 'trawler' : i % 3 === 2 ? 'zodiac' : 'speedboat', x: Math.sin(a) * d, y: big ? 4 : 1.2, z: -Math.cos(a) * d, r: big ? 9 : 3.4, hp: big ? 600 : i % 3 === 2 ? 70 : 120, a, d, sp: big ? 2 : this.R.range(4, 7), drift: this.R.range(-0.05, 0.05), stop: big ? 60 : this.R.range(28, 45) };
    }
    f.hp *= this.D.hp * (1 - this.ease * 0.5) * (this.quick ? 0.4 : 1); f.max = f.hp; f.id = i; f.t = 2 + this.R() * 2; f.st = 'move'; f.n = 0;
    this.foes.push(f); this.emit('spawn', { f });
  }
  angles(f) { return [Math.atan2(f.x, -f.z), Math.atan2(f.y - 1.6, Math.hypot(f.x, f.z))]; }
  err(f) { const [y, p] = this.angles(f), d = Math.hypot(f.x, f.y, f.z); return [Math.hypot((y - this.yaw) * Math.cos(p), p - this.pitch), Math.atan(f.r / d), y, p]; }

  step(dt, I) {
    const live = this.foes.filter(f => f.st !== 'down');
    this.spawnT -= dt;
    const cap = this.turrets ? 4 : 3;
    if (this.spawned < this.total && live.length < cap && this.spawnT <= 0 && !(this.turrets && this.spawned === this.total - 1 && live.length)) { this.spawn(); this.spawnT = this.turrets ? 0.3 : 1.8; return; }
    // aim
    let near = null, ne = 1e9;
    for (const f of live) { const [e, r] = this.err(f); if (e - r < ne) { ne = e - r; near = f; } }
    const help = FEEL.aimAssist && this.assist, cone = T.aimAssistDeg * Math.PI / 180;
    const slow = help && near && ne < cone ? 0.6 : 1;
    this.yaw += I.x * T.aimRateRadS * slow * dt + (I.dx || 0); this.pitch += I.y * T.aimRateRadS * 0.7 * slow * dt + (I.dy || 0);
    if (help && near && ne < cone && (I.touch || I.a) && !I.dx) { const [, , y, p] = this.err(near); this.yaw = damp(this.yaw, y, 3, dt); this.pitch = damp(this.pitch, p, 3, dt); }
    this.yaw = clamp(this.yaw, -this.span, this.span); this.pitch = clamp(this.pitch, -0.15, 0.6);
    this.on = near && ne < (help ? 0.02 : 0.005) ? near : null;

    this.coverCd -= dt; this.cover -= dt;
    if (this.take('b')) { if (this.coverCd <= 0) { this.cover = 1.3; this.coverCd = 2.2; this.emit('duck'); } else this.emit('deny'); }
    this.take('a'); this.take('c');
    const trig = (I.a || (I.touch && I.auto && this.on)) && this.cover <= 0;
    if (this.over2 > 0) { this.over2 -= dt; this.heat = Math.max(0, this.over2 / T.overheatS); if (I.pa) this.emit('deny'); }
    this.firing = trig && this.over2 <= 0;
    this.spin = damp(this.spin, this.firing ? 1 : 0, this.firing ? 12 : 3, dt);
    this.cd -= dt;
    if (this.firing) {
      while (this.cd <= 0) {
        this.cd += 1 / T.fireRateHz; this.heat += this.surge > 0 ? 0 : T.heatPerShot;
        const f = this.on; this.emit('fire', { f });
        if (f) {
          f.hp -= T.shotDamage * (this.surge > 0 ? 1.5 : 1); f.flash = 1; this.add(1);
          if (f.hp <= 0) { f.hp = 0; f.st = 'down'; f.t = 0; this.kills++; this.emit('boom', { f, n: this.streak(150, f.kind === 'hull' ? 'Hull breached' : f.kind === 'turret' ? 'Turret down' : 'Sunk') }); this.freeze(50); break; }
        }
        if (this.heat >= 1) { this.heat = 1; this.over2 = T.overheatS; this.emit('overheat'); break; }
      }
    } else { this.cd = Math.max(this.cd, 0); if (this.over2 <= 0) this.heat = Math.max(0, this.heat - T.coolPerS * (this.cover > 0 ? 2 : 1) * dt); }

    for (const f of this.foes) {
      f.flash = Math.max(0, (f.flash || 0) - dt * 6);
      if (f.st === 'down') { f.t += dt; continue; }
      if (f.d) { f.d = Math.max(f.stop, f.d - f.sp * dt); f.a = clamp(f.a + f.drift * dt, -1, 1); if (Math.abs(f.a) >= 1) f.drift *= -1; f.x = Math.sin(f.a) * f.d; f.z = -Math.cos(f.a) * f.d; }
      if (f.kind === 'hull') continue;
      f.t -= dt;
      if (f.st === 'move' && f.t <= 0 && this.foes.filter(o => o.st === 'aim').length < 2) { f.st = 'aim'; f.t = f.T = this.tele(T.foeShotWarnS); this.emit('telegraph', { f }); }
      else if (f.st === 'aim' && f.t <= 0) {
        f.st = 'move'; f.t = this.R.range(2.5, 4.5) * (1 + this.ease);
        const miss = (FEEL.firstMiss && !this.firstShot) || this.cover > 0; this.firstShot = true;
        this.emit('foeShot', { f, miss });
        if (!miss) { this.mercy = 0; this.hurt(T.foeShotDamage * (f.kind === 'trawler' || f.kind === 'turret' ? 1.5 : 1), this.turrets ? 'Cut down by the deck guns' : 'Overrun by pirates', f); }
        else if (this.cover > 0) this.add(50, 'Took cover');
      }
    }
    if (this.hurtT > 4) this.heal(4 * dt);
    this.progress = Math.min(0.99, this.kills / this.total);
    if (this.kills >= this.total) { this.add(500 + this.hp * 4); this.endDelay = 2.2; this.win(); }
  }
  idle(dt) { this.firing = false; this.spin = damp(this.spin, 0, 3, dt); for (const f of this.foes) if (f.st === 'down') f.t += dt; }
  hud() {
    const aiming = this.foes.some(f => f.st === 'aim');
    return { meters: [{ id: 'hp', label: 'Health', v: this.hp / 100 }, { id: 'heat', label: this.over2 > 0 ? 'Overheated' : 'Reason', v: this.heat }],
      info: `${this.kills}/${this.total} ${this.turrets ? 'targets' : 'sunk'}`, prompt: aiming && this.cover <= 0 ? 'b:Incoming! Take cover' : this.foes.some(f => f.kind === 'hull' && f.st !== 'down') ? 'a:Breach the hull' : '' };
  }
  pose() { return [this.yaw, this.pitch, 0, 0, 0]; }
}
