// Process control: timed pulses, holding a gauge in its band, and balancing two coupled gauges.
import { T } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, damp, lerp } from './util.js';

export class Proc extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.mode = beat.mode; this.k = (beat.diff || 0.5) * this.D.push;
    this.labels = beat.labels; this.ph = this.R() * 10; this.streak = 0;
    this.dur = (beat.dur || 20) * T.procDurScale * (this.quick ? 0.15 : 1);
    if (this.mode === 'pulse') {
      this.n = beat.n || 5; this.hits = 0; this.needle = 0; this.dir = 1; this.lock = 0;
      this.win_ = T.pulseWindow * this.D.window * (beat.diff > 1 ? 0.85 : 1); this.zone = 0.5 + (this.R() - 0.5) * 0.3;
      this.period = T.pulsePeriodS * (beat.diff > 1 ? 0.85 : 1.1);
    } else {
      this.half = (T.bandHalf * this.D.band) / (0.85 + this.k * 0.15);
      this.val = 0.5; this.vel = 0; this.band = 0.5; this.heat = 0.35; this.danger = 0; this.inBand = true; this.out = 0;
      if (this.mode === 'twin') { this.val = 0.45; this.heat = 0.3; }
    }
  }
  get why() { return this.labels[this.mode === 'twin' ? 5 : 3] || 'It got away from you.'; }
  aid() { if (this.mode !== 'pulse') { this.danger = 0; this.heat = Math.max(0.2, this.heat - 0.3); this.progress = Math.min(0.99, this.progress + 0.15); } }

  step(dt, I) {
    if (this.over) return;
    this.t += dt;
    if (this.mode === 'pulse') return this.pulse(dt, I);
    const t = this.t * T.bandDriftPerS * (0.7 + this.k * 0.3) + this.ph;
    const on = I.act ? 1 : 0;
    this.on = !!on; this.on2 = !!I.alt;
    this.band = 0.5 + (Math.sin(t * 0.9) * 0.6 + Math.sin(t * 1.7 + 1) * 0.3) * 0.26 * Math.min(1, this.t / 3);
    const target = on ? T.ctlRisePerS : -T.ctlFallPerS;
    this.vel = lerp(this.vel, target, damp(T.ctlLagPerS, dt));
    this.val = clamp(this.val + this.vel * dt * 0.8, 0, 1);
    if (this.val === 0 || this.val === 1) this.vel = 0;
    const err = Math.abs(this.val - this.band);
    const was = this.inBand; this.inBand = err < this.half;
    if (was !== this.inBand) this.emit(this.inBand ? 'inBand' : 'outBand');
    let ok = this.inBand;
    if (this.mode === 'twin') {
      // heat climbs with the feed; the second control cools it but also saps the feed
      this.heat += (this.val - 0.25) * T.heatPerS * 1.6 * (0.8 + this.k * 0.2) * dt;
      if (I.alt) { this.heat -= T.coolPerS * 2.2 * dt; this.val = Math.max(0, this.val - 0.12 * dt); }
      this.heat = clamp(this.heat, 0, 1);
      if (this.heat > 0.8 && !this.hot) { this.hot = true; this.emit('warn'); }
      if (this.heat < 0.65) this.hot = false;
      if (this.heat >= 1) return this.lose(this.why);
      ok = this.inBand && this.heat > 0.08;
    } else {
      if (!this.inBand && this.t > T.graceS) {
        this.out += dt;
        this.danger = clamp(this.danger + dt * T.dangerPerS * (err > this.half * 1.8 ? 1.3 : 0.7) * this.D.push, 0, 1);
        if (this.danger > 0.6 && !this.hot) { this.hot = true; this.emit('warn'); }
      } else this.danger = Math.max(0, this.danger - dt * 0.2);
      if (this.danger < 0.4) this.hot = false;
      if (this.danger >= 1) return this.lose(this.why);
    }
    if (ok) this.progress += dt / this.dur; else this.progress = Math.max(0, this.progress - (T.drainPerS * dt) / 2);
    const tick = Math.floor(this.progress * 5);
    if (tick > (this.tick || 0)) { this.tick = tick; this.emit('tick', { n: tick }); }
    if (this.progress >= 1) { if (this.t > this.dur * 1.6) this.misses++; this.bonus = Math.round(20 * clamp(1.5 - this.t / this.dur, 0, 0.5) * 2); this.win(); }
  }
  pulse(dt, I) {
    this.lock -= dt;
    if (this.lock > 0) return;
    this.needle += (this.dir * dt * 2) / this.period;
    if (this.needle > 1) { this.needle = 2 - this.needle; this.dir = -1; }
    if (this.needle < 0) { this.needle = -this.needle; this.dir = 1; }
    if (!I.actP) return;
    const e = Math.abs(this.needle - this.zone);
    this.lock = T.pulseLockS;
    if (e <= this.win_) {
      const perfect = e <= T.pulsePerfect * this.D.window;
      this.hits++; this.streak++; if (perfect) this.bonus += 3;
      this.progress = this.hits / this.n;
      this.emit('hit', { n: this.hits, of: this.n, perfect, streak: this.streak });
      if (this.hits >= this.n) { this.bonus = Math.min(this.bonus, 25); return this.win(); }
      let z; do z = 0.2 + this.R() * 0.6; while (Math.abs(z - this.zone) < 0.15);
      this.zone = z;
    } else { this.streak = 0; this.miss('Off the mark. Press when the needle is inside the band.'); }
  }
}
