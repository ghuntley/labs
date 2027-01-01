// Particles, debris and lingering marks.
import { M, mTRS, hex } from './mesh.js';
import { ground, WATER } from '../../core/map.js';
import { rng } from '../../core/util.js';

export const lin = c => hex(c).map(v => Math.pow(v, 2.2));

export class FX {
  constructor(R, batches, scale = 1) {
    this.R = R; this.b = batches; this.scale = scale; this.r = rng(7);
    this.p = []; this.deb = []; this.marks = []; this.lights = []; this.m = M(); this.flash = 1;
    this.maxP = Math.round(1400 * Math.max(0.3, scale)); this.maxD = Math.round(320 * Math.max(0.3, scale));
  }
  clear() { this.p.length = this.deb.length = this.marks.length = this.lights.length = 0; }
  n(k) { return Math.max(1, Math.round(k * this.scale)); }
  rr(a, b) { return a + (b - a) * this.r(); }
  // kind: 0 puff, 1 glow, 2 soft, 3 streak
  add(o) { if (this.p.length < this.maxP) { o.t = 0; o.drag ??= 0; o.g ??= 0; o.rot ??= this.r() * 6.28; o.a ??= 1; o.s1 ??= o.s0; this.p.push(o); } return o; }

  puff(x, y, z, { n = 6, col = [0.5, 0.45, 0.4], size = 1, grow = 2.2, life = 1.2, speed = 2, up = 1, a = 0.7, spread = 0.5 } = {}) {
    for (let i = this.n(n); i--;) this.add({ x: x + this.rr(-spread, spread), y: y + this.rr(-spread, spread) * 0.5, z: z + this.rr(-spread, spread), vx: this.rr(-1, 1) * speed, vy: this.rr(0.2, 1) * up * speed * 0.6 + up * 0.3, vz: this.rr(-1, 1) * speed,
      life: life * this.rr(0.7, 1.3), s0: size * this.rr(0.6, 1.1), s1: size * grow * this.rr(0.8, 1.2), c: col, a, kind: 0, drag: 2.5 });
  }
  sparks(x, y, z, dx = 0, dy = 0.5, dz = 0, { n = 10, col = [4, 2.2, 0.6], speed = 9, life = 0.35, size = 0.035 } = {}) {
    for (let i = this.n(n); i--;) this.add({ x, y, z, vx: (dx + this.rr(-0.8, 0.8)) * speed * this.rr(0.4, 1), vy: (dy + this.rr(-0.5, 0.9)) * speed * this.rr(0.4, 1), vz: (dz + this.rr(-0.8, 0.8)) * speed * this.rr(0.4, 1), life: life * this.rr(0.5, 1.3), s0: size, s1: size * 0.3, c: col, kind: 3, add: 1, g: 14, drag: 1.5, len: 0.035 });
  }
  glow(x, y, z, size, col, life = 0.2, grow = 1.3) { this.add({ x, y, z, vx: 0, vy: 0, vz: 0, life, s0: size, s1: size * grow, c: col, kind: 1, add: 1, a: 0.4 + 0.6 * this.flash }); }
  ring(x, y, z, r0, r1, col, life = 0.5) { this.add({ x, y, z, vx: 0, vy: 0, vz: 0, life, s0: r0, s1: r1, c: col, kind: 4, add: 1 }); }
  light(x, y, z, r, col, life = 0.4) { if (this.lights.length > 6) this.lights.shift(); this.lights.push({ x, y, z, r, c: col, t: 0, life }); }
  chips(x, y, z, col, { n = 8, speed = 5, size = 0.12, dx = 0, dz = 0, life = 1.2, kind = 'cube', stretch = 1 } = {}) {
    for (let i = this.n(n); i--;) this.debris({ x, y, z, vx: dx * speed + this.rr(-1, 1) * speed * 0.7, vy: this.rr(0.3, 1.2) * speed, vz: dz * speed + this.rr(-1, 1) * speed * 0.7, s: size * this.rr(0.6, 1.4), c: col, life: life * this.rr(0.7, 1.3), kind, st: stretch });
  }
  debris(o) {
    if (this.deb.length >= this.maxD) this.deb.shift();
    o.t = 0; o.rx = this.r() * 6; o.ry = this.r() * 6; o.w = this.rr(-10, 10); o.st ??= 1; o.rest = false; o.k = this.rr(0.8, 1.1);
    this.deb.push(o);
  }
  mark(x, z, r, a = 0.5) { if (ground(x, z) < WATER) return; if (this.marks.length > 60) this.marks.shift(); this.marks.push({ x, y: ground(x, z) + 0.08, z, r, a, t: 0, rot: this.r() * 6 }); }

  hit(x, y, z, dx, dz, heavy) {
    // stylised: bright chips rather than gore
    this.chips(x, y, z, [0.75, 0.04, 0.03], { n: heavy ? 10 : 6, speed: heavy ? 5 : 3.5, size: 0.07, dx: dx * 0.6, dz: dz * 0.6, life: 0.6 });
    this.glow(x, y, z, heavy ? 0.7 : 0.45, [2.5, 1.6, 1.2], 0.08);
  }
  explosion(x, y, z, r, fiery = true) {
    const gy = ground(x, z), k = r / 5;
    if (gy < WATER - 0.2 && y < 1.5) { // splash
      this.puff(x, 0.5, z, { n: 14, col: [0.8, 0.9, 1], size: 1.2 * k, speed: 4, up: 4, life: 1.4, a: 0.8 });
      this.chips(x, 0.3, z, [0.6, 0.8, 1], { n: 14, speed: 9, size: 0.18 });
      this.ring(x, 0.15, z, 1, r * 1.6, [0.8, 0.9, 1], 0.8); return;
    }
    this.glow(x, y + 0.8, z, r * 1.1, [1.1, 0.4, 0.08], 0.18, 1.3);
    this.light(x, y + 2, z, r * 3.5, [1.8 * this.flash + 0.4, 0.8 * this.flash + 0.2, 0.25], 0.45);
    if (fiery) for (let i = this.n(14 * Math.min(1.6, k)); i--;) {
      const a = this.r() * 6.28, s = this.rr(1.5, 7) * k;
      this.add({ x: x + Math.cos(a) * r * 0.15, y: y + this.rr(0.2, 1.4), z: z + Math.sin(a) * r * 0.15, vx: Math.cos(a) * s, vy: this.rr(1, 8) * k, vz: Math.sin(a) * s, life: this.rr(0.4, 0.85), s0: r * this.rr(0.25, 0.4), s1: r * this.rr(0.4, 0.65), c: [2.4, 0.3, 0.02], c1: [0.3, 0.04, 0.02], kind: 6, drag: 4, a: 0.95, bias: 2 });
    }
    for (let i = this.n(8 * Math.min(1.4, k)); i--;) {
      const a = this.r() * 6.28, s = this.rr(0.5, 3.5) * k, g = fiery ? this.rr(0.08, 0.16) : this.rr(0.3, 0.42);
      this.add({ x: x + Math.cos(a) * r * 0.3, y: y + this.rr(0.3, 2), z: z + Math.sin(a) * r * 0.3, vx: Math.cos(a) * s, vy: this.rr(1.5, 5) * k, vz: Math.sin(a) * s, life: this.rr(1.3, 2.6), s0: r * 0.3, s1: r * this.rr(0.55, 0.85), c: fiery ? [g, g * 0.95, g * 0.9] : [g * 1.2, g, g * 0.8], kind: 0, drag: 1.8, a: 0.6, g: -0.6 });
    }
    // ground dust ring
    for (let i = this.n(8); i--;) { const a = i / 8 * 6.28; this.add({ x, y: gy + 0.5, z, vx: Math.cos(a) * r * 2.2, vy: 0.5, vz: Math.sin(a) * r * 2.2, life: 1.1, s0: 0.8 * k, s1: 2.2 * k, c: [0.42, 0.34, 0.25], kind: 0, drag: 3, a: 0.55 }); }
    this.sparks(x, y + 0.5, z, 0, 1, 0, { n: 18, speed: 16 * Math.sqrt(k), life: 0.8, size: 0.06 });
    this.chips(x, Math.max(y, gy) + 0.4, z, [0.16, 0.11, 0.07], { n: 12, speed: 9 * Math.sqrt(k), size: 0.22 * Math.sqrt(k), life: 2.5, kind: 'rock' });
    if (y - gy < 2) { this.ring(x, gy + 0.3, z, r * 0.3, r * 1.7, [0.5, 0.25, 0.08], 0.35); this.mark(x, z, r * 0.75, 0.55); }
  }
  trail(x, y, z, fire, size = 0.3) {
    if (fire) this.add({ x, y, z, vx: this.rr(-0.3, 0.3), vy: this.rr(0, 0.8), vz: this.rr(-0.3, 0.3), life: 0.3, s0: size * 1.3, s1: size * 0.3, c: [1.6, 0.55, 0.08], c1: [0.8, 0.15, 0.02], kind: 1, add: 1 });
    this.add({ x, y, z, vx: this.rr(-0.3, 0.3), vy: this.rr(0.2, 0.8), vz: this.rr(-0.3, 0.3), life: this.rr(0.6, 1.1), s0: size * 0.6, s1: size * 2.2, c: fire ? [0.1, 0.09, 0.09] : [0.5, 0.48, 0.45], kind: 0, a: 0.45 });
  }
  flame(x, y, z, size = 0.6) {
    this.add({ x: x + this.rr(-0.3, 0.3) * size, y, z: z + this.rr(-0.3, 0.3) * size, vx: this.rr(-0.3, 0.3), vy: this.rr(1.5, 3) * (0.6 + size * 0.5), vz: this.rr(-0.3, 0.3), life: this.rr(0.4, 0.8), s0: size, s1: size * 0.25, c: [2.2, 0.42, 0.03], c1: [0.8, 0.1, 0.02], kind: 6, a: 0.9 });
  }

  update(dt) {
    let j = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      this.p[j++] = p;
    }
    this.p.length = j;
    j = 0;
    for (let i = 0; i < this.deb.length; i++) {
      const o = this.deb[i]; o.t += dt; if (o.t >= o.life) continue;
      if (!o.rest) {
        o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.w * dt; o.ry += o.w * 0.7 * dt;
        const g = ground(o.x, o.z) + o.s * 0.3;
        if (o.y < g) { o.y = g; if (Math.abs(o.vy) < 3) { o.rest = true; } else { o.vy *= -0.3; o.vx *= 0.5; o.vz *= 0.5; o.w *= 0.5; } }
      }
      this.deb[j++] = o;
    }
    this.deb.length = j;
    for (const l of this.lights) l.t += dt;
    this.lights = this.lights.filter(l => l.t < l.life);
    for (const m of this.marks) m.t += dt;
  }
  draw() {
    const R = this.R, e = R.eye;
    for (const m of this.marks) { const a = m.a * Math.min(1, Math.max(0, (60 - m.t) / 10)); if (a > 0 && Math.abs(m.x - e[0]) < 120 && Math.abs(m.z - e[2]) < 120) R.alpha.put(m.x, m.y, m.z, m.r, 0.02, 0.015, 0.01, a, 5, m.rot); }
    // back to front for smoke
    for (const p of this.p) p.d = ((p.x - e[0]) ** 2 + (p.y - e[1]) ** 2 + (p.z - e[2]) ** 2) * (p.bias ? 0.8 : 1);
    this.p.sort((a, b) => b.d - a.d);
    for (const p of this.p) {
      const u = p.t / p.life, ease = 1 - (1 - u) * (1 - u), s = p.s0 + (p.s1 - p.s0) * ease;
      let [r, g, b] = p.c; if (p.c1) { r += (p.c1[0] - r) * u; g += (p.c1[1] - g) * u; b += (p.c1[2] - b) * u; }
      const a = p.a * (p.kind === 0 && !p.add ? Math.min(1, u * 8) * (1 - u) : 1 - u * u);
      const tgt = p.add ? R.add : R.alpha;
      if (p.kind === 3) tgt.put(p.x, p.y, p.z, s, r, g, b, a, 3, 0, 0, p.vx * p.len, p.vy * p.len, p.vz * p.len);
      else {
        // keep big puffs from swallowing the camera
        const near = p.add ? 1 : Math.min(1, Math.max(0, (Math.sqrt(p.d) - s * 0.5) / (s + 1)));
        tgt.put(p.x, p.y, p.z, s, r, g, b, a * near, p.kind, p.rot);
      }
    }
    for (const o of this.deb) {
      const k = Math.min(1, (o.life - o.t) / 0.4) * o.s;
      mTRS(this.m, o.x, o.y, o.z, o.ry, o.rx, 0, k, k, k * o.st);
      this.b[o.kind].put(this.m, o.c[0] * o.k, o.c[1] * o.k, o.c[2] * o.k, 0);
    }
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i], f = 1 - l.t / l.life; R.lights.push([l.x, l.y, l.z, l.r, l.c[0] * f, l.c[1] * f, l.c[2] * f]); }
  }
}
