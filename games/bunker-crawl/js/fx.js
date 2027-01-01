// Particles, transient lights, ground decals and beams.
import { lin } from './mesh.js';
import { ELEMENTS } from './stats.js';
import { T } from './tuning.js';

export const EL = Object.fromEntries(Object.entries(ELEMENTS).map(([k, v]) => [k, lin(v.color)]));
EL.phys = [1.0, 0.82, 0.6]; EL.fire = [1.0, 0.36, 0.07]; EL.shock = [0.3, 0.6, 1.0]; EL.toxic = [0.4, 1.0, 0.12]; EL.frost = [0.45, 0.8, 1.0]; EL.sonic = [0.85, 0.3, 1.0];
export const SH = { glow: 0, smoke: 1, streak: 2, ring: 3, flame: 4, tCircle: 5, tLine: 6, tCone: 7, tRing: 8, decal: 9, slash: 10, zone: 11, shaft: 12, beam: 13, chip: 14, blob: 15, star: 16, sigil: 17, mist: 18, wave: 19, disc: 20 };
const TAU = Math.PI * 2;

export class Fx {
  constructor(r) { this.r = r; this.k = r.q.parts; this.rand = Math.random; this.flash = 1; this.reset(); }
  reset() { this.p = []; this.lights = []; this.decals = []; this.beams = []; this.later = []; this.heat = 0; }
  R(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  n(c) { const v = c * this.k; return Math.floor(v) + (this.rand() < v % 1 ? 1 : 0); }

  add(o) {
    if (this.p.length > 2600 * this.k) return o;
    o.t = 0; o.life ||= 0.5; o.vx ||= 0; o.vy ||= 0; o.vz ||= 0; o.s0 ??= 0.3; o.s1 ??= o.s0; o.a ??= 1; o.drag ??= 0; o.g ??= 0; o.rot ??= this.R(0, TAU); o.vr ||= 0; o.seed ??= this.rand(); o.cover ??= 0; o.mode ??= 0; o.sh ??= 0; o.i ??= 1;
    this.p.push(o); return o;
  }
  light(x, y, z, c, i = 6, r = 7, life = 0.3) {
    // Overlapping flashes share one budget so a chain of blasts doesn't white out the room.
    let near = 0; for (const l of this.lights) if (Math.abs(l.x - x) < 5 && Math.abs(l.z - z) < 5) near += l.i * (1 - l.t / l.life);
    i *= Math.max(0.15, 1 - near / 30);
    if (this.lights.length < 24) this.lights.push({ x, y, z, c, i: i * (0.35 + 0.65 * this.flash), r, t: 0, life }); }
  decal(x, z, s, c, a = 0.6, life = 30, sh = SH.decal) {
    this.decals.push({ x, z, s, c, a, t: 0, life, rot: this.R(0, TAU), seed: this.rand(), sh });
    if (this.decals.length > T.feel.maxDecals * Math.min(1, this.k)) this.decals.shift();
  }
  after(t, fn) { this.later.push({ t, fn }); }

  // ---- recipes ----
  sparks(x, y, z, c, n = 10, sp = 8, dir = null, o = {}) {
    for (let i = this.n(n); i > 0; i--) {
      const a = dir === null ? this.R(0, TAU) : dir + this.R(-0.9, 0.9), v = sp * this.R(0.4, 1.2);
      this.add({ x, y, z, vx: Math.sin(a) * v, vy: this.R(0.5, 5) * (o.up || 1), vz: Math.cos(a) * v, life: this.R(0.18, 0.5) * (o.life || 1), s0: o.s || 0.035, c, i: o.i || 6, sh: SH.streak, mode: 1, drag: 3, g: 9, stretch: 0.035, bounce: 1 });
    }
  }
  smoke(x, y, z, n = 4, o = {}) {
    for (let i = this.n(n); i > 0; i--) {
      const a = this.R(0, TAU), v = (o.v ?? 1) * this.R(0.3, 1), s = (o.s || 0.8) * this.R(0.7, 1.3);
      this.add({ x: x + Math.cos(a) * (o.r || 0.2) * this.rand(), y: y + this.R(0, 0.3), z: z + Math.sin(a) * (o.r || 0.2) * this.rand(), vx: Math.cos(a) * v, vy: (o.up ?? 0.8) * this.R(0.6, 1.4), vz: Math.sin(a) * v, life: (o.life || 1.2) * this.R(0.7, 1.3), s0: s * 0.5, s1: s * 1.5, c: o.c || [0.12, 0.11, 0.1], a: o.a ?? 0.45, cover: o.cover ?? 1, sh: SH.smoke, drag: o.drag ?? 1.5, vr: this.R(-0.8, 0.8), fin: 0.15, i: o.i || 1 });
    }
  }
  fire(x, y, z, n = 6, o = {}) {
    const c = o.c || EL.fire;
    for (let i = this.n(n); i > 0; i--) {
      const a = this.R(0, TAU), rr = (o.r || 0.3) * Math.sqrt(this.rand()), v = (o.v || 0) * this.R(0.3, 1);
      this.add({ x: x + Math.cos(a) * rr, y, z: z + Math.sin(a) * rr, vx: Math.cos(a) * v + (o.vx || 0), vy: (o.up ?? 1.8) * this.R(0.6, 1.3), vz: Math.sin(a) * v + (o.vz || 0), life: (o.life || 0.55) * this.R(0.7, 1.3), s0: (o.s || 0.5) * this.R(0.7, 1.2), s1: (o.s || 0.5) * (o.grow || 0.35), c, i: (o.i || 3.2) * 0.5, sh: SH.flame, rot: this.R(-0.3, 0.3), drag: o.drag ?? 2, cover: 0.45 });
    }
  }
  glow(x, y, z, c, s = 1, life = 0.2, i = 3) { this.add({ x, y, z, s0: s, s1: s * 1.3, life, c, i: i * (0.4 + 0.6 * this.flash) }); }
  ring(x, z, r, c, life = 0.4, o = {}) { this.add({ x, y: o.y ?? 0.08, z, s0: o.r0 ?? r * 0.2, s1: r, life, c, i: (o.i || 3) * (r > 3 ? 0.6 : 0.8), sh: o.sh ?? SH.wave, mode: 2, k: o.k || 0, ease: 1, layer: 0, a: o.a ?? 1 }); }
  debris(x, y, z, c, n = 8, sp = 5, o = {}) {
    for (let i = this.n(n); i > 0; i--) {
      const a = o.dir === undefined ? this.R(0, TAU) : o.dir + this.R(-1, 1), v = sp * this.R(0.3, 1.1);
      this.add({ x, y, z, vx: Math.sin(a) * v, vy: this.R(2, 7) * (o.up || 1), vz: Math.cos(a) * v, life: this.R(0.6, 1.3), s0: (o.s || 0.06) * this.R(0.6, 1.5), c, i: o.i || 1, cover: o.cover ?? 1, sh: SH.chip, g: o.g ?? 16, drag: o.drag ?? 0.5, vr: this.R(-15, 15), bounce: 1, flutter: o.flutter });
    }
  }
  motes(x, y, z, c, n = 8, r = 0.6, o = {}) {
    for (let i = this.n(n); i > 0; i--) { const a = this.R(0, TAU), d = r * Math.sqrt(this.rand()); this.add({ x: x + Math.cos(a) * d, y: y + this.R(0, o.h || 0.5), z: z + Math.sin(a) * d, vy: (o.up ?? 1.5) * this.R(0.5, 1.5), vx: this.R(-0.3, 0.3), vz: this.R(-0.3, 0.3), life: (o.life || 0.9) * this.R(0.6, 1.3), s0: o.s || 0.09, s1: 0.01, c, i: o.i || 5, fin: 0.2 }); }
  }
  slash(x, y, z, dir, r, arc, c, o = {}) {
    this.add({ x, y, z, s0: r, s1: r * 1.08, life: o.life || 0.22, c, i: (o.i || 2.6) * 0.8, sh: SH.slash, mode: o.mode ?? 2, rot: -dir, seed: Math.min(3.1, arc / 2), sweep: 1, flip: o.flip, hold: 1 });
  }
  bolt(x, y, z, x2, y2, z2, c, life = 0.22, w = 0.09) {
    const pts = [], n = Math.max(4, Math.ceil(Math.hypot(x2 - x, z2 - z) / 0.7));
    for (let i = 0; i <= n; i++) { const u = i / n, j = i && i < n ? 0.35 : 0; pts.push([x + (x2 - x) * u + this.R(-j, j), y + (y2 - y) * u + this.R(-j, j), z + (z2 - z) * u + this.R(-j, j)]); }
    this.beams.push({ pts, c, t: 0, life, w });
  }
  beam(x, y, z, x2, y2, z2, c, w = 0.5, life = 0.3) { this.beams.push({ pts: [[x, y, z], [x2, y2, z2]], c, t: 0, life, w, beam: 1, seed: this.rand() }); }

  // Element-flavoured burst used by hits and explosions.
  burst(x, y, z, el, r = 1, o = {}) {
    const c = EL[el] || EL.phys, big = r / 2;
    // Bursts landing together thin each other out.
    const k0 = this.k, thin = 1 / (1 + this.heat * 0.35); this.heat = Math.min(8, this.heat + 1); this.k = k0 * Math.max(0.35, thin);
    switch (el) {
      case 'fire':
        const rr = Math.min(r, 4);
        this.smoke(x, y + 0.6, z, 3 + rr * 2, { r: rr * 0.5, s: 0.6 + rr * 0.4, v: rr * 1.2, up: 1.8, life: 1.6, c: [0.05, 0.045, 0.04], a: 0.55 });
        this.fire(x, y + 0.3, z, 6 + rr * 4, { r: rr * 0.55, v: rr * 2.4, s: 0.5 + rr * 0.24, up: 2.5, life: 0.65, grow: 1.1, drag: 4, i: 2.4 });
        this.sparks(x, y + 0.3, z, [1, 0.5, 0.15], 8 + r * 5, 5 + r * 2, null, { life: 1.6 });
        if (!o.noDecal) this.decal(x, z, r * 0.9, [0.01, 0.01, 0.01], 0.7); break;
      case 'frost':
        this.debris(x, y + 0.4, z, [0.6, 0.85, 1], 10 + r * 5, 4 + r * 2, { i: 2.5, cover: 0.3, s: 0.07 });
        this.smoke(x, y + 0.2, z, 4 + r * 2, { r: r * 0.6, s: 0.6 + r * 0.35, v: r * 1.5, up: 0.3, c: [0.5, 0.7, 0.9], a: 0.3, cover: 0.5, drag: 3 });
        if (!o.noDecal) this.decal(x, z, r, [0.35, 0.5, 0.65], 0.35, 8); break;
      case 'shock':
        for (let i = 0; i < 3 + r; i++) { const a = this.R(0, TAU); this.bolt(x, y + 0.8, z, x + Math.cos(a) * r, 0.1, z + Math.sin(a) * r, c, 0.25, 0.06); }
        this.sparks(x, y + 0.6, z, c, 12 + r * 4, 9); break;
      case 'toxic':
        this.smoke(x, y + 0.3, z, 5 + r * 3, { r: r * 0.6, s: 0.6 + r * 0.4, v: r * 1.6, up: 0.6, c: [0.25, 0.5, 0.06], a: 0.45, cover: 0.6, drag: 3, life: 1.3 });
        this.debris(x, y + 0.4, z, [0.4, 0.9, 0.1], 10 + r * 3, 3 + r * 1.5, { i: 2, cover: 0.5, s: 0.06 });
        if (!o.noDecal) this.decal(x, z, r * 0.8, [0.08, 0.16, 0.02], 0.55, 12); break;
      case 'sonic':
        this.ring(x, z, r * 1.1, c, 0.35); this.ring(x, z, r * 0.8, c, 0.5, { y: 0.9, i: 2 }); this.ring(x, z, r * 1.3, [1, 0.7, 1], 0.28, { sh: SH.ring, k: 0.05 });
        this.motes(x, 0.5, z, c, 10, r * 0.7, { up: 3 }); break;
      default:
        this.smoke(x, 0.2, z, 4 + r * 2.5, { r: r * 0.5, s: 0.5 + r * 0.3, v: r * 2.5, up: 0.5, c: [0.24, 0.21, 0.18], a: 0.32, drag: 4, life: 1.0 });
        this.debris(x, 0.2, z, [0.22, 0.2, 0.18], 6 + r * 4, 3 + r * 1.5, { s: 0.08 });
        this.sparks(x, y + 0.5, z, c, 6 + r * 2, 7);
        if (!o.noDecal && r > 2) this.decal(x, z, r * 0.8, [0.03, 0.03, 0.03], 0.5);
    }
    this.k = k0;
    if (el !== 'sonic') this.ring(x, z, r * 1.15, c, 0.35, { i: (el === 'phys' ? 1 : 1.8) * thin });
    this.glow(x, y + 0.8, z, c, Math.min(r, 3), 0.2, 0.8 * thin);
    this.light(x, 1.8, z, c, 6 + Math.min(big, 2) * 5, 5 + r * 2.2, 0.35 + big * 0.1);
  }
  hit(x, z, el, dir, heavy, crit) {
    const c = crit ? [1, 0.75, 0.3] : EL[el] || EL.phys, y = 1.1 + this.R(-0.2, 0.3);
    this.sparks(x, y, z, c, heavy ? 12 : 6, heavy ? 10 : 7, dir);
    this.add({ x, y, z, s0: heavy ? 0.9 : 0.55, s1: 0.2, life: 0.1, c, i: 3 * (0.3 + 0.7 * this.flash), sh: SH.star });
    if (el === 'fire') this.fire(x, y - 0.2, z, 2, { s: 0.4 });
    else if (el === 'toxic' || el === 'frost') this.smoke(x, y, z, 1, { s: 0.4, c: c.map(v => v * 0.5), a: 0.35, cover: 0.5, life: 0.5 });
  }

  update(dt) {
    this.heat = Math.max(0, this.heat - dt * 8);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].fn; this.later.splice(i, 1); f(); }
    let w = 0;
    for (const p of this.p) {
      p.t += dt; if (p.t >= p.life) continue;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.flutter) { p.x += Math.sin(p.t * 7 + p.seed * 9) * dt; }
      if (p.bounce && p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.vr *= 0.5; }
      this.p[w++] = p;
    }
    this.p.length = w;
    for (const l of this.lights) l.t += dt; this.lights = this.lights.filter(l => l.t < l.life);
    for (const b of this.beams) b.t += dt; this.beams = this.beams.filter(b => b.t < b.life);
    for (const d of this.decals) d.t += dt; if (this.decals.length && this.decals[0].t > this.decals[0].life) this.decals = this.decals.filter(d => d.t < d.life);
  }

  draw(cx, cz, range = 30) {
    const r = this.r;
    for (const d of this.decals) {
      if (Math.abs(d.x - cx) > range || Math.abs(d.z - cz) > range) continue;
      const a = d.a * Math.min(1, (d.life - d.t) / 3, d.t * 8 + 0.2);
      r.quad(0, d.x, 0.025, d.z, d.s, d.c[0], d.c[1], d.c[2], a, 0, 0, 0, d.rot, d.sh, 2, d.seed, 0, 1);
    }
    for (const p of this.p) {
      const u = p.t / p.life, e = p.ease ? 1 - (1 - u) ** 3 : u, s = p.s0 + (p.s1 - p.s0) * e;
      const ages = p.sh === SH.flame || p.sh === SH.smoke;
      let a = p.a * (p.hold ? 1 - u * u : ages ? Math.min(1, (1 - u) * 2.2) : 1 - u); if (p.fin) a *= Math.min(1, u / p.fin);
      if (p.sh === SH.chip) a = p.a * Math.min(1, (1 - u) * 4);
      const k = p.i, c = p.c, L = p.layer ?? 1;
      if (p.mode === 1) { const st = p.stretch || 0.04; r.quad(L, p.x, p.y, p.z, s, c[0] * k, c[1] * k, c[2] * k, a, p.vx * st + 1e-4, p.vy * st, p.vz * st, 0, p.sh, 1, p.seed, 0, p.cover); }
      else r.quad(L, p.x, p.y, p.z, s, c[0] * k, c[1] * k, c[2] * k, a, 0, 0, 0, p.rot, p.sh, p.mode, p.flip ? -p.seed : p.seed, p.sweep || ages ? u : p.k || 0, p.cover);
    }
    for (const b of this.beams) {
      const a = (1 - b.t / b.life) * (b.beam ? 1 : 0.6 + 0.4 * Math.sin(b.t * 90));
      for (let i = 0; i < b.pts.length - 1; i++) this.seg(b.pts[i], b.pts[i + 1], b.w * (b.beam ? 0.5 + a * 0.5 : 1), b.c, a * (b.beam ? (b.w > 0.8 ? 1.7 : 2.6) : 5), b.beam ? SH.beam : SH.streak, b.seed || 0);
    }
    for (const l of this.lights) { const u = 1 - l.t / l.life, k = l.i * u * u; r.light(l.x, l.y, l.z, l.r, l.c[0] * k, l.c[1] * k, l.c[2] * k, 0.5); }
  }
  seg(A, B, w, c, k, sh = SH.streak, seed = 0) {
    const hx = (B[0] - A[0]) / 2, hy = (B[1] - A[1]) / 2, hz = (B[2] - A[2]) / 2, ext = sh === SH.streak ? 1.5 : 1;
    this.r.quad(1, A[0] + hx, A[1] + hy, A[2] + hz, w, c[0] * k, c[1] * k, c[2] * k, 1, hx * ext, hy * ext, hz * ext, 0, sh, 1, seed, 0);
  }
}
