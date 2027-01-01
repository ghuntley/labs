// Pooled visual particles. Purely cosmetic; the simulation never reads them.
import { AW, AH, AD } from './sim.js';

export const GLOW = 0, PUFF = 1, FLAME = 2, DOT = 3, FLAT = 4, RING = 5, STREAK = 6;

export class Fx {
  constructor(max = 5000) {
    this.max = max; this.n = 0; this.p = [];
    for (let i = 0; i < max; i++) this.p.push({});
    this.seed = 1; this.density = 1;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  r(a, b) { return a + (b - a) * this.rnd(); }
  clear() { this.n = 0; }
  // count scaled by density, stochastic rounding
  many(c) { const v = c * this.density; const k = Math.floor(v); return k + (this.rnd() < v - k ? 1 : 0); }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, o) {
    if (this.n >= this.max) return null;
    const p = this.p[this.n++];
    p.k = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1;
    p.r = r; p.g = g; p.b = b; p.a = a; p.r1 = r; p.g1 = g; p.b1 = b;
    p.grav = 0; p.drag = 0; p.wind = 0; p.rot = this.rnd() * 6.28; p.spin = 0; p.seed = this.rnd(); p.stretch = 0; p.lit = 0; p.ero = 0; p.fin = 0.1; p.floor = -1e9; p.swirl = null; p.bounce = false;
    if (kind === FLAME) p.rot = 0;
    if (o) Object.assign(p, o);
    return p;
  }
  update(dt, sim) {
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      p.t += dt;
      if (p.t >= p.life) { this.n--; this.p[i] = this.p[this.n]; this.p[this.n] = p; i--; continue; }
      if (p.wind && sim) {
        const ax = Math.min(AW - 1, Math.max(0, (p.x / AD) | 0)), az = Math.min(AH - 1, Math.max(0, (p.z / AD) | 0)), a = az * AW + ax;
        const k = Math.min(1, p.wind * dt);
        p.vx += (sim.wu[a] - p.vx) * k; p.vz += (sim.wv[a] - p.vz) * k;
      }
      if (p.swirl) { // orbit a centre while rising
        const s = p.swirl; p.ang += p.om * dt; p.rad += p.vr * dt;
        p.x = s.x + Math.cos(p.ang) * p.rad; p.z = s.y + Math.sin(p.ang) * p.rad; p.y += p.vy * dt;
        p.vx = -Math.sin(p.ang) * p.om * p.rad; p.vz = Math.cos(p.ang) * p.om * p.rad;
        continue;
      }
      p.vy -= p.grav * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.y < p.floor) { if (p.bounce) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; } else p.t = p.life; }
    }
  }
  draw(R) {
    // alpha-blended first, additive on top
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if ((p.a < 0) !== (pass === 1)) continue;
      const u = Math.min(1, p.t / p.life);
      const hold = p.k === PUFF || p.k === DOT ? 0.6 : 0.3;
      const fade = Math.min(1, u / p.fin) * (1 - Math.max(0, (u - hold) / (1 - hold)));
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      const r = p.r + (p.r1 - p.r) * u, g = p.g + (p.g1 - p.g) * u, b = p.b + (p.b1 - p.b) * u;
      const a = p.a * Math.max(0.001, fade);
      if (p.stretch) R.streak(p.x, p.y, p.z, s, p.vx, p.vy, p.vz, p.stretch, r, g, b, a, p.k, p.lit);
      else R.sprite(p.x, p.y, p.z, s, r, g, b, a, p.k, p.rot, p.seed, p.k === PUFF ? p.ero + u * 0.35 : p.ero, p.lit);
    }
  }

  // ------------------------------------------------------------ recipes
  flame(x, y, z, s = 1, vx = 0, vz = 0) {
    return this.add(FLAME, x, y + s * 0.9, z, vx + this.r(-0.4, 0.4), this.r(1.2, 3) * s, vz + this.r(-0.4, 0.4), this.r(0.4, 0.8), s * this.r(0.7, 1.1), s * 0.3, 1.9, 0.62, 0.1, -1, { r1: 1.2, g1: 0.22, b1: 0.03, wind: 1.5, fin: 0.15 });
  }
  smoke(x, y, z, s = 1, dark = 0.12, a = 0.4, life = 3) {
    return this.add(PUFF, x, y, z, this.r(-0.5, 0.5), this.r(1.8, 3.2), this.r(-0.5, 0.5), life * this.r(0.7, 1.3), s * 0.6, s * 2.2, dark, dark * 0.95, dark * 0.92, a, { wind: 0.8, drag: 0.3, lit: 0.6, spin: this.r(-0.5, 0.5), fin: 0.15 });
  }
  steam(x, y, z, s = 1, a = 0.45) {
    return this.add(PUFF, x, y, z, this.r(-0.8, 0.8), this.r(2.5, 4.5), this.r(-0.8, 0.8), this.r(1.4, 2.6), s * 0.5, s * 2.0, 0.8, 0.82, 0.86, a, { wind: 1, drag: 0.6, lit: 0.8, spin: this.r(-0.6, 0.6), fin: 0.12 });
  }
  dust(x, y, z, s = 1, c = [0.55, 0.45, 0.35], a = 0.5) {
    const an = this.r(0, 6.28), sp = this.r(1, 4) * s;
    return this.add(PUFF, x, y + 0.3, z, Math.cos(an) * sp, this.r(0.5, 2), Math.sin(an) * sp, this.r(0.8, 1.6), s * 0.5, s * 1.6, c[0], c[1], c[2], a, { drag: 2.5, wind: 0.5, lit: 1, spin: this.r(-1, 1) });
  }
  ember(x, y, z, sp = 2) {
    return this.add(STREAK, x, y, z, this.r(-sp, sp), this.r(2, 6), this.r(-sp, sp), this.r(0.8, 2), 0.09, 0.03, 3, 1.3, 0.3, -1, { wind: 1.2, stretch: 0.06, g1: 0.4, b1: 0.05, grav: -0.5 });
  }
  spark(x, y, z, n, c = [3, 1.6, 0.5], sp = 10, life = 0.5) {
    for (let i = this.many(n); i > 0; i--) this.add(STREAK, x, y, z, this.r(-sp, sp), this.r(0, sp), this.r(-sp, sp), life * this.r(0.5, 1.2), 0.12, 0.02, c[0], c[1], c[2], -1, { grav: 18, drag: 1.5, stretch: 0.05 });
  }
  splash(x, y, z, n, s = 1) {
    for (let i = this.many(n); i > 0; i--) {
      const an = this.r(0, 6.28), sp = this.r(1, 5) * s;
      this.add(DOT, x, y + 0.2, z, Math.cos(an) * sp, this.r(4, 10) * s, Math.sin(an) * sp, this.r(0.5, 1), this.r(0.1, 0.22) * s, 0.06, 0.75, 0.9, 1, 0.85, { grav: 24, floor: y - 0.5, stretch: 0.025, lit: 0.7 });
    }
  }
  debris(x, y, z, n, c = [0.4, 0.33, 0.27], s = 1) {
    for (let i = this.many(n); i > 0; i--) {
      const an = this.r(0, 6.28), sp = this.r(2, 7) * s;
      this.add(DOT, x, y + 0.3, z, Math.cos(an) * sp, this.r(5, 12) * s, Math.sin(an) * sp, this.r(0.7, 1.3), this.r(0.12, 0.3) * s, 0.1, c[0], c[1], c[2], 1, { grav: 30, floor: y - 0.2, bounce: true, lit: 1, fin: 0.02 });
    }
  }
  glow(x, y, z, s, c, life = 0.3, a = 1) { return this.add(GLOW, x, y, z, 0, 0, 0, life, s, s * 1.3, c[0], c[1], c[2], -a, { fin: 0.05 }); }
  ring(x, y, z, r0, r1, c, life = 0.5, a = 1, w = 0.12) { return this.add(FLAT, x, y + 0.3, z, 0, 0, 0, life, r0, r1, c[0], c[1], c[2], -a, { ero: w, fin: 0.05 }); }
  mist(x, y, z, s, c, a = 0.4, life = 1.2) { return this.add(PUFF, x, y, z, this.r(-1, 1), this.r(0, 1), this.r(-1, 1), life, s * 0.6, s * 1.5, c[0], c[1], c[2], a, { drag: 1, wind: 0.6, lit: 0.6, spin: 0.5 }); }
}
