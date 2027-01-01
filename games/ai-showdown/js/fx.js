// Particles, floating words and flying chips. Purely cosmetic.
import { FX } from './tuning.js';
import { rng } from './rules.js';

export class Fx {
  constructor(seed = 7) { this.reset(seed); }
  reset(seed = 7) {
    this.r = rng(seed);
    this.parts = []; this.words = []; this.flyers = []; this.rings = []; this.decals = []; this.beams = [];
    this.trauma = 0;
  }
  rnd(a, b) { return a + (b - a) * this.r(); }
  add(p) {
    if (this.parts.length >= FX.maxParticles) this.parts.shift();
    p.life = p.max = p.life ?? 0.5; p.vx ??= 0; p.vy ??= 0; p.g ??= 0; p.drag ??= 3; p.rot ??= 0; p.vr ??= 0; p.size ??= 6; p.z ??= 0; p.vz ??= 0;
    this.parts.push(p);
    return p;
  }
  // World-space burst. z is height above the floor.
  burst(x, y, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + this.rnd(-(o.spread ?? 0.6), o.spread ?? 0.6) : this.rnd(0, 6.283);
      const sp = this.rnd(0.4, 1) * (o.speed ?? 300);
      const col = Array.isArray(o.col) ? o.col[i % o.col.length] : o.col ?? '#fff';
      this.add({ k: o.k ?? 'dot', x, y, z: o.z ?? 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: o.up ? this.rnd(0.5, 1) * o.up : 0,
        g: o.g ?? 0, drag: o.drag ?? 4, life: this.rnd(0.6, 1) * (o.life ?? 0.5), size: this.rnd(0.6, 1.2) * (o.size ?? 7), col, rot: this.rnd(0, 6), vr: this.rnd(-10, 10) });
    }
  }
  ring(x, y, r0, r1, col, life = 0.4, lw = 8) { this.rings.push({ x, y, r0, r1, col, life, max: life, lw }); }
  word(x, y, s, o = {}) {
    // Nudge away from fresh neighbours so callouts stay legible.
    let z = o.z ?? 120;
    // Retire stale neighbours quickly and stack fresh ones.
    for (const w of this.words) {
      if (Math.abs(w.x - x) > 220 || Math.abs(w.y - y) > 200) continue;
      if (w.max - w.life > 0.45) w.life = Math.min(w.life, 0.12);
      else if (Math.abs(w.z - z) < 50) z = w.z + 52;
    }
    if (this.words.length > 8) this.words.shift();
    this.words.push({ x, y, z, s, col: o.col ?? '#fff', size: o.size ?? 26, life: o.life ?? 1, max: o.life ?? 1, sub: o.sub });
  }
  fly(k, x0, y0, z0, x1, y1, z1, dur, o = {}) {
    this.flyers.push({ k, x0, y0, z0, x1, y1, z1, t: -(o.delay ?? 0), dur, arc: o.arc ?? 80, to: o.to, done: o.done, s: o.s ?? 1 });
  }
  decal(x, y, k, o = {}) {
    if (this.decals.length > 40) this.decals.shift();
    this.decals.push({ x, y, k, life: o.life ?? 6, max: o.life ?? 6, r: o.r ?? 60, rot: o.rot ?? this.rnd(-0.4, 0.4), ...o });
  }
  kick(a) { this.trauma = Math.min(1, this.trauma + a); }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - FX.traumaDecayPerSec * dt);
    for (const p of this.parts) {
      p.life -= dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vz -= p.g * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.z < 0 && p.g) { p.z = 0; p.vz *= -0.4; p.vx *= 0.7; p.vy *= 0.7; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const l of [this.rings, this.words, this.decals, this.beams]) for (const o of l) o.life -= dt;
    this.rings = this.rings.filter(o => o.life > 0);
    this.words = this.words.filter(o => o.life > 0);
    this.decals = this.decals.filter(o => o.life > 0);
    this.beams = this.beams.filter(o => o.life > 0);
    const list = this.flyers;
    this.flyers = [];
    for (const f of list) {
      f.t += dt;
      if (f.t >= f.dur) f.done?.(); else this.flyers.push(f);
    }
  }
}
