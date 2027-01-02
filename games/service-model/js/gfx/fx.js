// Pooled particles and short-lived effect shapes.
import { rng, clamp } from '../util.js';

// Height of the ground as drawn: floors, or the terrain mesh with any road laid over it.
export function surfaceOf(W) {
  const G = W.G, L = W.land;
  if (!W.drawn || !L) return (x, z) => G.height(x, z);
  const RG = new Map(), C = 16, key = (i, j) => i * 8192 + j;
  for (const [P, hw, lift, fy] of W.roads || []) for (let i = 0; i + 1 < P.length; i++) {
    const s = [P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], hw, lift, fy];
    for (let a = Math.floor((Math.min(s[0], s[2]) - hw) / C); a <= Math.floor((Math.max(s[0], s[2]) + hw) / C); a++) for (let b = Math.floor((Math.min(s[1], s[3]) - hw) / C); b <= Math.floor((Math.max(s[1], s[3]) + hw) / C); b++) { const k = key(a, b); let c = RG.get(k); if (!c) RG.set(k, c = []); c.push(s); }
  }
  return (x, z) => {
    if (x <= L[0] || x >= L[2] || z <= L[1] || z >= L[3] || G.floorAt(x, z)) return G.height(x, z);
    const t = W.drawn(x, z); let y = t;
    const c = RG.get(key(Math.floor(x / C), Math.floor(z / C)));
    if (c) for (const [ax, az, bx, bz, hw, lift, fy] of c) {
      const dx = bx - ax, dz = bz - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * u, z - az - dz * u);
      if (d < hw) { const r = (fy ?? G.terrain(x, z)) + lift + (1 - d / hw) * 0.03; if (r > y && r < t + 1) y = r; }
    }
    return y;
  };
}

// A grid of heights that lays a round ground marker over uneven land.
// flat: one quad will do. Markers hung off the ground, and ledges, stay level.
export function drapeGrid(surf, walk, x, y, z, r, most = 10) {
  const n = clamp(Math.ceil(r / 0.7) * 2, 2, most), w = n + 1, h = new Float32Array(w * w), s = r * 2 / n, m = n / 2;
  if (Math.abs(walk(x, z) - y) > 0.25) return { x, z, r, n, h: h.fill(y), y, flat: true };
  const c = surf(x, z); let lo = c, hi = c;
  // grow outward from the middle; a sudden step is a ledge, and the marker carries on level past it
  const grow = (i, j, from) => {
    let v = surf(x + (i - m) * s, z + (j - m) * s);
    if (Math.abs(v - from) > 0.3 + s * 0.7) v = from;
    h[j * w + i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  };
  h[m * w + m] = c;
  for (let i = m + 1; i <= n; i++) grow(i, m, h[m * w + i - 1]);
  for (let i = m - 1; i >= 0; i--) grow(i, m, h[m * w + i + 1]);
  for (let i = 0; i <= n; i++) {
    for (let j = m + 1; j <= n; j++) grow(i, j, h[(j - 1) * w + i]);
    for (let j = m - 1; j >= 0; j--) grow(i, j, h[(j + 1) * w + i]);
  }
  return { x, z, r, n, h, y: c, flat: hi - lo < 0.03 };
}

export class Fx {
  constructor(R) { this.R = R; this.p = []; this.max = Math.round(1600 * R.q.parts); this.r = rng(99); this.scale = R.q.parts; this.glare = 1; }
  clear() { this.p.length = 0; this.r = rng(99); }
  n(k) { return Math.max(1, Math.round(k * this.scale)); }
  add(o) {
    if (this.p.length >= this.max) { this.p.copyWithin(0, 200); this.p.length -= 200; }
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, s0: 0.3, s1: 0, c: [1, 1, 1], a: 1, drag: 0, g: 0, shape: 0, add: true, rot: 0, vr: 0, stretch: 0, flat: false, p1: 0, floor: null, ...o };
    this.p.push(p); return p;
  }
  burst(x, y, z, k, o = {}) {
    const r = this.r, { c = [1, 0.8, 0.5], sp = 5, up = 0.3, life = 0.5, size = 0.08, g = 0, drag = 2.5, shape = 3, add = true, a = 1, dir = null, grow = 0, floor = null } = o;
    for (let i = 0, n = this.n(k); i < n; i++) {
      const th = r() * 6.283, ph = Math.acos(1 - 2 * r()), v = sp * (0.35 + r() * 0.75);
      let vx = Math.sin(ph) * Math.cos(th), vy = Math.cos(ph) + up, vz = Math.sin(ph) * Math.sin(th);
      if (dir) { vx = vx * 0.5 + dir[0]; vy = vy * 0.5 + dir[1]; vz = vz * 0.5 + dir[2]; }
      const s = size * (0.6 + r() * 0.8);
      this.add({ x, y, z, vx: vx * v, vy: vy * v, vz: vz * v, life: life * (0.6 + r() * 0.7), s0: s, s1: grow ? s * grow : shape === 12 ? s * 2.5 : shape === 7 ? s : 0, c: Array.isArray(c[0]) ? c[i % c.length] : c, a, drag, g, shape, add, stretch: shape === 3 ? 0.04 : 0, rot: r() * 6, vr: (r() - 0.5) * 12, p1: r(), floor });
    }
  }
  ring(x, y, z, r0, r1, life, c, a = 0.6, w = 0.04) { this.add({ x, y, z, s0: r0, s1: r1, life, c, a, shape: 2, p1: w, ease: true, flat: true }); }
  flash(x, y, z, s, life, c, a = 1) { if (this.glare > 0) this.add({ x, y, z, s0: s, s1: s * 1.3, life, c, a: a * this.glare }); }
  light(x, y, z, r, c, life = 0.3) { if (this.glare > 0) this.add({ x, y, z, life, light: [r, ...c.map(v => v * this.glare)] }); }

  // named recipes
  play(k, x, y, z, s = 1, floor = y - 1) {
    const smoke = (c, n, sz, a = 0.5) => this.burst(x, y, z, n, { c, sp: 1.5 * s, up: 0.8, life: 1.6, size: sz * s, shape: 12, add: false, a, drag: 1.5 });
    switch (k) {
      case 'sparks': this.burst(x, y, z, 18 * s, { c: [3, 1.8, 0.6], sp: 6, g: 12, life: 0.5, size: 0.04, floor }); this.flash(x, y, z, 0.7 * Math.min(s, 2), 0.15, [3, 2, 1], 0.7); this.light(x, y, z, 6, [1.8, 1.1, 0.5], 0.2); break;
      case 'zap': this.burst(x, y, z, 16, { c: [0.8, 1.6, 4], sp: 7, life: 0.25, size: 0.05 }); this.flash(x, y, z, 1.2 * s, 0.2, [1, 2, 5]); this.light(x, y, z, 8, [1, 2, 5], 0.25); break;
      case 'dust': smoke([0.26, 0.23, 0.19], 8, 0.5, 0.36); break;
      case 'smoke': smoke([0.12, 0.11, 0.1], 10, 0.8, 0.6); break;
      case 'steam': smoke([0.8, 0.82, 0.85], 8, 0.4, 0.35); break;
      case 'boom': {
        const r = this.r, k = Math.min(s, 1.6), big = Math.sqrt(Math.max(1, s / 1.6));
        this.burst(x, y, z, 14 * k * big, { c: [3, 1.3, 0.4], sp: 5 * s, life: 0.7 * big, size: 0.9 * s, grow: 1.8, shape: 15, drag: 3 });
        // a column of fire climbing out of the blast, then the smoke it leaves
        for (let i = 0, n = this.n(7 * big); i < n; i++) this.add({ x: x + r.range(-0.5, 0.5) * s, y: y + r.range(0, 1) * s, z: z + r.range(-0.5, 0.5) * s, vx: r.range(-1.2, 1.2) * s, vy: r.range(2, 5.5) * s, vz: r.range(-1.2, 1.2) * s, life: r.range(0.55, 1) * big, s0: 0.7 * s, s1: 1.8 * s, c: [3.2, 1.4, 0.4], shape: 15, drag: 2, p1: r(), rot: r() * 6 });
        this.burst(x, y, z, 24 * big, { c: [3, 1.6, 0.5], sp: 12 * s, g: 12, life: 0.9 * big, size: 0.06 * Math.max(1, s * 0.7), floor });
        this.burst(x, y, z, 10, { c: [0.08, 0.07, 0.06], sp: 8 * s, up: 1, g: 14, life: 1.2, size: 0.1 * s, shape: 7, add: false, floor, drag: 0.5 });
        for (let i = 0, n = this.n(8 * big); i < n; i++) this.add({ x: x + r.range(-0.9, 0.9) * s, y: y + r.range(0, 1.8) * s, z: z + r.range(-0.9, 0.9) * s, vx: r.range(-1, 1.4) * s, vy: r.range(1.2, 3.5) * s, vz: r.range(-1, 1) * s, life: r.range(1.8, 3) * big, s0: 0.8 * s, s1: 3 * s, c: [0.09, 0.08, 0.07], a: 0.55, add: false, shape: 12, drag: 1.2, p1: r(), vr: 0.3, late: 0.25 });
        this.flash(x, y + 0.6 * s, z, 2.6 * s, 0.2, [3, 1.6, 0.6], 0.45);
        this.light(x, y + 1.2 * s, z, 18 * Math.min(s, 3), [6, 3, 1], 0.7); this.ring(x, floor + 0.1, z, 0.5, 5 * s, 0.45, [2, 1.2, 0.6], 0.35); break;
      }
      case 'rubble': {
        const r = this.r;
        this.burst(x, y, z, 16, { c: [0.16, 0.14, 0.12], sp: 6 * s, up: 1, g: 14, life: 1.2, size: 0.1 * s, shape: 7, add: false, floor, drag: 0.5 });
        // dust rolls outward along the ground
        for (let i = 0, n = this.n(12); i < n; i++) { const a = i / n * 6.283 + r(), v = r.range(1.5, 3.5) * s; this.add({ x: x + Math.cos(a) * 0.4, y: y + r.range(0, 0.5), z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: r.range(0.3, 1.6) * s, vz: Math.sin(a) * v, life: r.range(1.2, 2.2), s0: 0.6 * s, s1: 1.9 * s, c: [0.2, 0.17, 0.14], a: 0.42, add: false, shape: 12, drag: 2, p1: r(), rot: r() * 6, vr: 0.4 }); }
        break;
      }
      case 'paper': { // loose sheets that scatter and seesaw down
        const r = this.r;
        for (let i = 0, n = this.n(16); i < n; i++) {
          const th = r() * 6.283, v = r.range(0.8, 2.6) * s, k = r.range(0.34, 0.5), sz = r.range(0.07, 0.11);
          this.add({ x: x + r.range(-0.3, 0.3) * s, y: y + r.range(-0.2, 0.3) * s, z: z + r.range(-0.3, 0.3) * s, vx: Math.cos(th) * v, vy: r.range(0.5, 3) * s, vz: Math.sin(th) * v, life: r.range(1.8, 3), s0: sz, s1: sz, c: [k, k * 0.95, k * 0.82], g: 1.6, drag: 2.2, shape: 20, add: false, rot: r() * 6.283, vr: r.range(-3, 3), p1: r(), floor, sway: r.range(0.6, 1.4) });
        }
        break;
      }
      case 'confetti': this.burst(x, y, z, 40, { c: [[0.9, 0.2, 0.2], [0.9, 0.7, 0.2], [0.2, 0.5, 0.9], [0.3, 0.8, 0.4]], sp: 6 * s, up: 1.2, g: 3, life: 2.5, size: 0.05, shape: 13, add: false, drag: 1.5 }); break;
      case 'data': this.burst(x, y, z, 20, { c: [0.5, 2.2, 1.6], sp: 1.5 * s, up: 1.5, life: 1, size: 0.05, shape: 13, drag: 1 }); this.ring(x, floor + 0.1, z, 0.3, 2 * s, 0.6, [0.4, 1.6, 1.2]); break;
      case 'glint': case 'burst': this.burst(x, y, z, 14, { c: [2.6, 1.9, 0.9], sp: 3 * s, life: 0.6, size: 0.06, shape: 11 }); this.flash(x, y, z, 1 * s, 0.3, [2, 1.5, 0.8], 0.6); if (k === 'burst') this.ring(x, floor + 0.1, z, 0.5, 4 * s, 0.6, [2, 1.6, 0.9]); break;
      case 'splash': this.burst(x, y, z, 16, { c: [0.6, 0.7, 0.8], sp: 4 * s, up: 1.5, g: 12, life: 0.7, size: 0.04 }); break;
      case 'glitch': this.burst(x, y, z, 16, { c: [[3, 0.3, 0.4], [0.3, 2, 3]], sp: 2 * s, life: 0.4, size: 0.07, shape: 13 }); this.light(x, y, z, 6, [2, 0.3, 0.5], 0.3); break;
      case 'leaves': this.burst(x, y, z, 14, { c: [0.2, 0.3, 0.1], sp: 3, up: 1, g: 2.5, life: 1.6, size: 0.06, shape: 7, add: false }); break;
      default: this.burst(x, y, z, 10, { c: [2, 1.7, 1.2], sp: 2.5, life: 0.4, size: 0.05, shape: 0 });
    }
  }
  update(dt) {
    const P = this.p; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue;
      const d = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.sway && (p.floor === null || p.y > p.floor + 0.02)) { const w = Math.sin(p.t * 5 + p.p1 * 40) * p.sway * dt; p.x += w * Math.cos(p.p1 * 9); p.z += w * Math.sin(p.p1 * 9); }
      if (p.floor !== null && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; p.vr *= 0.5; }
      P[j++] = p;
    }
    P.length = j;
  }
  draw() {
    const R = this.R;
    for (const p of this.p) {
      if (p.light) { const k = 1 - p.t / p.life, l = p.light; R.lights.push([p.x, p.y, p.z, l[0], l[1] * k, l[2] * k, l[3] * k, 0, 50]); continue; }
      const u = p.t / p.life, e = p.ease ? 1 - (1 - u) ** 3 : u, s = p.s0 + (p.s1 - p.s0) * e;
      const a = p.a * (p.shape === 12 || p.shape === 15 ? Math.min(1, p.late ? p.t / p.late : u * 6) * (1 - u) : p.shape === 7 || p.shape === 20 || (!p.add && p.shape === 13) ? Math.min(1, (1 - u) * 4) : 1 - u * u);
      const [r, g, b] = p.c;
      if (p.stretch) R.sprite(p.add, p.x, p.y, p.z, s * 0.5, r, g, b, a, 3, p.vx * p.stretch + 1e-3, p.vy * p.stretch, p.vz * p.stretch, 0, 0, 1);
      else if (p.flat) R.sprite(p.add, p.x, p.y, p.z, s, r, g, b, a, p.shape, s, s, 0, p.rot, p.p1, 3);
      else R.sprite(p.add, p.x, p.y, p.z, s, r, g, b, a, p.shape, 0, 0, 0, p.rot, p.p1, 0);
    }
  }
}
