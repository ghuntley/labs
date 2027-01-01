// Pooled particles and short-lived effect shapes.
import { rng } from '../util.js';

export class Fx {
  constructor(R) { this.R = R; this.p = []; this.max = Math.round(1800 * R.q.parts); this.r = rng(99); this.scale = R.q.parts; }
  clear() { this.p.length = 0; this.r = rng(99); }
  n(k) { return Math.max(1, Math.round(k * this.scale)); }
  add(o) {
    if (this.p.length >= this.max) { this.p.copyWithin(0, 200); this.p.length -= 200; }
    const p = { x: 0, y: 0, z: 0.5, vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, s0: 0.3, s1: 0, c: [1, 1, 1], a: 1, drag: 0, gx: 0, gy: 0, shape: 0, add: true, rot: 0, vr: 0, stretch: 0, mode: 0, p1: 0, sx: 1, sy: 1, floor: null, ...o };
    this.p.push(p); return p;
  }
  burst(x, y, k, o = {}) {
    const r = this.r, { c = [1, 0.8, 0.5], sp = 6, dir = null, spread = Math.PI, life = 0.4, size = 0.12, g = 0, drag = 3, shape = 3, add = true, z = 0.6, up = [0, 1], a = 1 } = o;
    for (let i = 0, n = this.n(k); i < n; i++) {
      const ang = dir === null ? r() * Math.PI * 2 : dir + (r() - 0.5) * 2 * spread, v = sp * (0.35 + r() * 0.75);
      this.add({ x, y, z: z + (r() - 0.5) * 0.6, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vz: (r() - 0.5) * sp * 0.4, life: life * (0.6 + r() * 0.7), s0: size * (0.6 + r() * 0.8), s1: shape === 12 ? size * 2.5 : 0,
        c: Array.isArray(c[0]) ? c[i % c.length] : c, a, drag, gx: -up[0] * g, gy: -up[1] * g, shape, add, stretch: shape === 3 ? 0.035 : 0, rot: r() * 6, vr: (r() - 0.5) * 14, p1: r() });
    }
  }
  ring(x, y, r0, r1, life, c, a = 1, w = 0.08, z = 0.8) { const big = Math.max(r0, r1); const k = big > 4 ? 0.3 : 0.6; this.add({ x, y, z, s0: r0, s1: r1, life, c: [c[0] * k, c[1] * k, c[2] * k], a: a * 0.5, shape: 2, p1: Math.min(w, Math.max(0.01, (0.08 + w) / big)), ease: true }); }
  flash(x, y, s, life, c, a = 1) { this.add({ x, y, z: 0.9, s0: s, s1: s * 1.3, life, c, a, shape: 0 }); }
  // ang is the direction of the blow; the crescent sweeps across it
  slash(x, y, ang, s, c, flip = 1, life = 0.16) { this.add({ x, y, z: 0.9, s0: s, s1: s * 1.15, life, c, a: 1, shape: 4, rot: ang - 0.5 - 0.45 * flip, vr: 6 * flip, mode: 2, ease: true }); }

  update(dt) {
    const P = this.p; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.delay > 0) { p.delay -= dt; P[j++] = p; continue; }
      p.t += dt; if (p.t >= p.life) continue;
      const d = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx = p.vx * d + p.gx * dt; p.vy = p.vy * d + p.gy * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.floor !== null && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vr *= 0.5; }
      P[j++] = p;
    }
    P.length = j;
  }
  draw() {
    const R = this.R;
    for (const p of this.p) {
      if (p.delay > 0) continue;
      if (p.light) { const k = 1 - p.t / p.life, l = p.light; R.lights.push([p.x, p.y, p.z, l[0], l[1] * k, l[2] * k, l[3] * k, 0, 50]); continue; }
      const u = p.t / p.life, e = p.ease ? 1 - (1 - u) ** 3 : u, s = p.s0 + (p.s1 - p.s0) * e;
      const a = p.a * (p.shape === 12 || p.shape === 7 ? Math.min(1, u * 8) * (1 - u) : 1 - u * u);
      const [r, g, b] = p.c;
      if (p.stretch) R.sprite(p.add, p.x, p.y, p.z, s * 0.5, r, g, b, a, 3, p.vx * p.stretch + 1e-3, p.vy * p.stretch, p.vz * p.stretch, 0, 0, 1);
      else if (p.mode === 2) R.sprite(p.add, p.x, p.y, p.z, s, r, g, b, a, p.shape, s * p.sx, s * p.sy, 0, p.rot, p.p1, 2);
      else R.sprite(p.add, p.x, p.y, p.z, s, r, g, b, a, p.shape, 0, 0, 0, p.rot, p.p1, 0);
    }
  }
}
