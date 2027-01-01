// Particles, trails, floating text and camera trauma. Purely cosmetic.
import { T, TAU, rng } from './tuning.js';

export class Fx {
  constructor() { this.r = rng(1234); this.reset(); this.density = 1; }
  reset() { this.parts = []; this.texts = []; this.rings = []; this.trauma = 0; this.timers = []; this.debris = []; }

  add(p) {
    if (this.parts.length >= T.maxParticles * this.density) { if (p.minor) return; this.parts.shift(); }
    p.t = 0; p.drag ??= 0; p.g ??= 0; p.rot ??= 0; p.vr ??= 0;
    this.parts.push(p);
    return p;
  }
  n(k) { return Math.max(1, Math.round(k * this.density)); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  later(t, fn) { this.timers.push({ t, fn }); }

  ring(x, y, r0, r1, life, col, w = 4) { this.rings.push({ x, y, r0, r1, life, col, w, t: 0 }); }
  // `pin` keeps a callout riding above the pilot instead of drifting through them.
  text(x, y, str, col = '#fff', size = 20, life = 1.1, pin = false) {
    if (this.texts.length > 14) this.texts.shift();
    if (pin) { for (const t of this.texts) if (t.pin) t.y -= 30; x = 0; y = -70; }
    this.texts.push({ x, y, str, col, size, life, t: 0, pin });
  }

  sparks(x, y, a, n, col = '#ffd27a', sp = 300, spread = 0.8) {
    const r = this.r;
    for (let i = 0; i < this.n(n); i++) {
      const d = a + r.range(-spread, spread), s = sp * r.range(0.4, 1.2);
      this.add({ k: 'spark', x, y, vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: r.range(0.15, 0.35), drag: 5, col, size: r.range(1.5, 3), minor: true });
    }
  }
  smoke(x, y, size = 14, life = 0.9, vx = 0, vy = 0, light = false, alpha = 0.5) {
    this.add({ k: 'smoke', x, y, vx, vy, life, size, grow: 2.2, drag: 1.5, i: (this.r() * 3) | 0, light, alpha, rot: this.r() * TAU, minor: true });
  }

  explode(x, y, s = 1, vx = 0, vy = 0, col = '#ffb347') {
    const r = this.r, cool = col === '#ff6ae0' || col === '#7fd8ff' ? 1 : 0;
    this.add({ k: 'glow', x, y, vx: 0, vy: 0, life: 0.25, size: 90 * s, col });
    this.add({ k: 'glow', x, y, vx: 0, vy: 0, life: 0.1, size: 50 * s, col: '#ffffff' });
    for (let i = 0; i < this.n(4 * Math.min(s, 2.5)); i++) {
      const a = r() * TAU, d = (i ? r.range(40, 130) : 0) * s;
      this.add({ k: 'fire', x: x + Math.cos(a) * 6 * s, y: y + Math.sin(a) * 6 * s, vx: vx * 0.4 + Math.cos(a) * d, vy: vy * 0.4 + Math.sin(a) * d,
        life: r.range(0.4, 0.7) * (0.8 + s * 0.25), size: r.range(20, 32) * s, drag: 3.5, i: i % 3, cool });
    }
    for (let i = 0; i < this.n(5 * Math.min(s, 2.5)); i++) {
      const a = r() * TAU, d = r.range(10, 70) * s;
      this.smoke(x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, r.range(12, 18) * s, r.range(0.7, 1.2), vx * 0.3 + Math.cos(a) * d, vy * 0.3 + Math.sin(a) * d - 10, false, cool ? 0.2 : 0.32);
    }
    this.sparks(x, y, 0, 12 * Math.min(s, 2), '#ffcf70', 420 * Math.sqrt(s), Math.PI);
    for (let i = 0; i < this.n(5 * Math.min(s, 2)); i++) {
      const a = r() * TAU, d = r.range(80, 260) * Math.sqrt(s);
      this.add({ k: 'chunk', x, y, vx: vx * 0.5 + Math.cos(a) * d, vy: vy * 0.5 + Math.sin(a) * d - 60, life: r.range(0.7, 1.3), size: r.range(2.5, 5) * Math.sqrt(s), g: 260, drag: 1, vr: r.range(-12, 12), minor: true });
    }
    this.ring(x, y, 8 * s, 55 * s, 0.3, col, 2.5 * Math.sqrt(s));
  }

  // A stricken airframe tumbling away, trailing smoke.
  fall(x, y, vx, vy, spr, a, flip) {
    if (this.debris.length > 8) this.debris.shift();
    this.debris.push({ x, y, vx: vx * 0.6, vy: vy * 0.6, spr, a, flip, vr: this.r.sign() * this.r.range(3, 7), t: 0, life: 1.3, sm: 0 });
  }

  implode(x, y, col) {
    for (let i = 0; i < this.n(14); i++) {
      const a = (i / 14) * TAU, d = this.r.range(150, 320);
      this.add({ k: 'spark', x, y, vx: Math.cos(a) * d, vy: Math.sin(a) * d, life: 0.5, drag: 3, col, size: 3 });
    }
  }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    let j = 0;
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.life) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      this.parts[j++] = p;
    }
    this.parts.length = j;
    for (const d of this.debris) {
      d.t += dt; d.vy += 220 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.vr * dt;
      if ((d.sm -= dt) <= 0) { d.sm = 0.04; this.smoke(d.x, d.y, 9, 0.7, 0, 0, false, 0.5); }
    }
    this.debris = this.debris.filter(d => d.t < d.life);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < r.life);
    for (const t of this.texts) { t.t += dt; t.y -= (t.pin ? 18 : 40) * dt * (1 - t.t / t.life); }
    this.texts = this.texts.filter(t => t.t < t.life);
  }
}
