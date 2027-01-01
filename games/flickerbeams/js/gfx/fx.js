// Immediate-mode effect geometry and a small particle system.
import { rng } from '../util.js';

export const MODE = { flat: 0, glow: 1, orb: 2, streak: 3, disc: 4, hazard: 5, puff: 6, arc: 7, halo: 8, march: 9 };

export class Fx {
  constructor(R) { this.R = R; this.parts = []; this.decals = []; this.timers = []; this.rand = rng(4242); this.flashes = []; this.density = 1; this.clip = 0; this.clock = 0; this.bursts = {}; }
  clear() { this.parts.length = 0; this.decals.length = 0; this.timers.length = 0; this.flashes.length = 0; this.rand = rng(4242); this.clock = 0; this.bursts = {}; }

  // ---- primitives
  sprite(x, y, z, s, c, a = 1, mode = 1, B = this.R.add, sy = s, rot = 0) {
    const r = this.R.right, u = this.R.upv;
    let rx = r[0] * s, ry = r[1] * s, rz = r[2] * s, ux = u[0] * sy, uy = u[1] * sy, uz = u[2] * sy;
    if (rot) { const cs = Math.cos(rot), sn = Math.sin(rot); const ax = r[0] * cs + u[0] * sn, ay = r[1] * cs + u[1] * sn, az = r[2] * cs + u[2] * sn, bx = u[0] * cs - r[0] * sn, by = u[1] * cs - r[1] * sn, bz = u[2] * cs - r[2] * sn; rx = ax * s; ry = ay * s; rz = az * s; ux = bx * sy; uy = by * sy; uz = bz * sy; }
    B.v(x - rx - ux, y - ry - uy, z - rz - uz, -1, -1, c, a, mode); B.v(x + rx - ux, y + ry - uy, z + rz - uz, 1, -1, c, a, mode); B.v(x + rx + ux, y + ry + uy, z + rz + uz, 1, 1, c, a, mode);
    B.v(x - rx - ux, y - ry - uy, z - rz - uz, -1, -1, c, a, mode); B.v(x + rx + ux, y + ry + uy, z + rz + uz, 1, 1, c, a, mode); B.v(x - rx + ux, y - ry + uy, z - rz + uz, -1, 1, c, a, mode);
  }
  // camera-facing ribbon between two points
  beam(x0, y0, z0, x1, y1, z1, w, c, a = 1, mode = 3, B = this.R.add, w1 = w, a1 = a) {
    const f = this.R.fwd, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    let sx = dy * f[2] - dz * f[1], sy = dz * f[0] - dx * f[2], sz = dx * f[1] - dy * f[0];
    const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    B.v(x0 - sx * w, y0 - sy * w, z0 - sz * w, 0, -1, c, a, mode); B.v(x1 - sx * w1, y1 - sy * w1, z1 - sz * w1, 1, -1, c, a1, mode); B.v(x1 + sx * w1, y1 + sy * w1, z1 + sz * w1, 1, 1, c, a1, mode);
    B.v(x0 - sx * w, y0 - sy * w, z0 - sz * w, 0, -1, c, a, mode); B.v(x1 + sx * w1, y1 + sy * w1, z1 + sz * w1, 1, 1, c, a1, mode); B.v(x0 + sx * w, y0 + sy * w, z0 + sz * w, 0, 1, c, a, mode);
  }
  ground(x, z, s, c, a = 1, mode = 1, B = this.R.add, y = 0.05) {
    B.v(x - s, y, z - s, -1, -1, c, a, mode); B.v(x + s, y, z - s, 1, -1, c, a, mode); B.v(x + s, y, z + s, 1, 1, c, a, mode);
    B.v(x - s, y, z - s, -1, -1, c, a, mode); B.v(x + s, y, z + s, 1, 1, c, a, mode); B.v(x - s, y, z + s, -1, 1, c, a, mode);
  }
  // flat quad on the ground along direction a
  strip(x, z, ang, len, wid, c, a, mode = 0, B = this.R.alpha, y = 0.06, back = 0) {
    const v0 = mode === 3 || mode === 10 ? -1 : 0; mode += this.clip;
    const cx = Math.cos(ang), cz = Math.sin(ang), nx = -cz * wid / 2, nz = cx * wid / 2;
    const x0 = x - cx * back, z0 = z - cz * back, x1 = x + cx * len, z1 = z + cz * len, u = (len + back) / 1.5;
    B.v(x0 - nx, y, z0 - nz, 0, v0, c, a, mode); B.v(x1 - nx, y, z1 - nz, u, v0, c, a, mode); B.v(x1 + nx, y, z1 + nz, u, 1, c, a, mode);
    B.v(x0 - nx, y, z0 - nz, 0, v0, c, a, mode); B.v(x1 + nx, y, z1 + nz, u, 1, c, a, mode); B.v(x0 + nx, y, z0 + nz, 0, 1, c, a, mode);
  }
  // annular sector on the ground
  sector(x, z, r0, r1, a0, a1, c, a, mode = 0, B = this.R.alpha, y = 0.06, n = 0, a1pha = a, taper = 0) {
    n ||= Math.max(6, Math.ceil(Math.abs(a1 - a0) * Math.min(r1, 12) * 0.9));
    n = Math.min(n, 72);
    const v0 = mode === 3 || mode === 10 ? -1 : 0; mode += this.clip;
    let pc = Math.cos(a0), ps = Math.sin(a0), pa = a, pr = r0 + (r1 - r0) * taper;
    for (let i = 1; i <= n; i++) {
      const t = i / n, an = a0 + (a1 - a0) * t, cc = Math.cos(an), ss = Math.sin(an), al = a + (a1pha - a) * t, ri = r0 + (r1 - r0) * taper * (1 - t);
      const t0 = (i - 1) / n;
      B.v(x + pc * pr, y, z + ps * pr, t0, v0, c, pa, mode); B.v(x + pc * r1, y, z + ps * r1, t0, 1, c, pa, mode); B.v(x + cc * r1, y, z + ss * r1, t, 1, c, al, mode);
      if (pr > 0 || ri > 0) { B.v(x + pc * pr, y, z + ps * pr, t0, v0, c, pa, mode); B.v(x + cc * r1, y, z + ss * r1, t, 1, c, al, mode); B.v(x + cc * ri, y, z + ss * ri, t, v0, c, al, mode); }
      pc = cc; ps = ss; pa = al; pr = ri;
    }
  }
  ring(x, z, r, w, c, a, B = this.R.add, y = 0.07, mode = 0) { this.sector(x, z, Math.max(0, r - w), r, 0, Math.PI * 2, c, a, mode, B, y); }
  disc(x, z, r, c, a, mode = 0, B = this.R.alpha, y = 0.05) { this.sector(x, z, 0, r, 0, Math.PI * 2, c, a, mode, B, y, 28); }
  // vertical wall of light
  wall(x0, z0, x1, z1, h, c, a, y = 0, B = this.R.add, m = 7) {
    B.v(x0, y, z0, 0, 1, c, a, m); B.v(x1, y, z1, 1, 1, c, a, m); B.v(x1, y + h, z1, 1, 0, c, a, m);
    B.v(x0, y, z0, 0, 1, c, a, m); B.v(x1, y + h, z1, 1, 0, c, a, m); B.v(x0, y + h, z0, 0, 0, c, a, m);
  }
  column(x, z, r, h, c, a, n = 14, m = 7) {
    for (let i = 0; i < n; i++) { const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832; this.wall(x + Math.cos(a0) * r, z + Math.sin(a0) * r, x + Math.cos(a1) * r, z + Math.sin(a1) * r, h, c, a, 0, this.R.add, m); }
  }

  // ---- particles
  // kind: 0 spark streak, 1 glow mote, 2 square shard (alpha), 3 puff, 4 glow square
  emit(n, x, y, z, o) {
    const R = this.rand;
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 900) this.parts.shift();
      const ang = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1) : R() * 6.2832;
      const sp = (o.speed ?? 5) * (0.35 + R() * 0.65), up = (o.up ?? 2) * (0.4 + R() * 0.8);
      const jr = o.jit || 0;
      this.parts.push({
        x: x + (R() - 0.5) * jr, y: y + (R() - 0.5) * jr * 0.5, z: z + (R() - 0.5) * jr,
        vx: Math.cos(ang) * sp, vy: up, vz: Math.sin(ang) * sp,
        life: 0, max: (o.life ?? 0.4) * (0.6 + R() * 0.6), size: (o.size ?? 0.12) * (0.6 + R() * 0.8),
        c: Array.isArray(o.c[0]) ? o.c[(R() * o.c.length) | 0] : o.c, kind: o.kind ?? 0, drag: o.drag ?? 4, g: o.g ?? 9, a: o.a ?? 1,
      });
    }
  }
  // timed effect drawn by fn(u, t)
  add(dur, fn, delay = 0) { this.timers.push({ t: -delay, dur, fn }); if (this.timers.length > 160) this.timers.shift(); }
  // overlapping flashes merge so a crowd of hits never whites out the frame
  flash(x, y, z, r, c, k = 1.5, dur = 0.2) {
    const o = this.flashes.find(f => Math.abs(f.x - x) < 4 && Math.abs(f.z - z) < 4);
    if (o) { if (k >= o.k * (1 - o.t / o.dur)) Object.assign(o, { x, y, z, r: Math.max(r, o.r), c, k, t: 0, dur }); return; }
    this.flashes.push({ x, y, z, r, c, k, t: 0, dur }); if (this.flashes.length > 4) this.flashes.shift();
  }
  // 1 for a lone burst, less for each further burst in the same instant
  share(kind) { let b = this.bursts[kind]; if (!b || this.clock - b.t > 0.08) b = this.bursts[kind] = { t: this.clock, n: 0 }; return 1 / ++b.n; }
  shock(x, z, r, c, dur = 0.4, w = 0.5) { this.add(dur, u => { const e = 1 - (1 - u) ** 3; this.ring(x, z, 0.3 + r * e, w * (1 - u) + 0.05, c, 1 - u); }); }
  scorch(x, z, r, c = [0.03, 0.02, 0.02], a = 0.5) {
    const pts = []; for (let i = 0; i < 9; i++) pts.push(r * (0.55 + this.rand() * 0.6));
    this.decals.push({ x, z, pts, c, a, rot: this.rand() * 6 });
    if (this.decals.length > 120) this.decals.shift();
  }
  slash(x, z, ang, reach, arc, c, dir = 1, dur = 0.16, y = 1.0, width = 1.3) {
    this.add(dur, u => {
      const head = Math.min(1, u * 3.2 + 0.45), tail = Math.max(0, u * 1.5 - 0.35);
      const s = ang - (dir * arc) / 2, A0 = s + dir * arc * tail, A1 = s + dir * arc * head;
      const r1 = reach * (0.92 + u * 0.12);
      this.sector(x, z, r1 - width * (1 - u * 0.6), r1, A0, A1, c, 0.15, 7, this.R.add, y, 16, 1.3 * (1 - u * 0.7), 0.9);
      this.sector(x, z, r1 - 0.25, r1 + 0.05, A0, A1, [1, 1, 1], 0, 0, this.R.add, y + 0.01, 16, 0.9 * (1 - u), 0.8);
    });
  }

  update(dt) {
    this.clock += dt;
    for (const p of this.parts) {
      p.life += dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * (p.kind === 3 || p.kind === 1 ? k : 1) - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03 && p.g > 0 && p.kind !== 5) { if (p.kind === 2) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; } else if (p.kind === 0) p.life = p.max; }
    }
    this.parts = this.parts.filter(p => p.life < p.max);
    for (const t of this.timers) t.t += dt;
    this.timers = this.timers.filter(t => t.t < t.dur);
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter(f => f.t < f.dur);
  }
  draw(cx, cz, range = 40) {
    const A = this.R.alpha, D = this.R.add;
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (Math.abs(d.x - cx) > range || Math.abs(d.z - cz) > range) continue;
      const n = d.pts.length, y = 0.02 + (i % 10) * 0.002, fade = Math.min(1, (i + 10) / 30) * d.a;
      for (let k = 0; k < n; k++) {
        const a0 = d.rot + (k / n) * 6.2832, a1 = d.rot + ((k + 1) / n) * 6.2832, r0 = d.pts[k], r1 = d.pts[(k + 1) % n];
        A.v(d.x, y, d.z, 0, 0, d.c, fade, 0); A.v(d.x + Math.cos(a0) * r0, y, d.z + Math.sin(a0) * r0, 0, 0, d.c, fade * 0.7, 0); A.v(d.x + Math.cos(a1) * r1, y, d.z + Math.sin(a1) * r1, 0, 0, d.c, fade * 0.7, 0);
      }
    }
    for (const f of this.flashes) this.R.light(f.x, f.y, f.z, f.r, f.c, f.k * (1 - f.t / f.dur));
    for (const t of this.timers) if (t.t >= 0) t.fn(t.t / t.dur, t.t);
    for (const p of this.parts) {
      const u = p.life / p.max, s = p.size * (1 - u * 0.7);
      switch (p.kind) {
        case 0: this.beam(p.x, p.y, p.z, p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.z - p.vz * 0.035, s * 0.5, p.c, 1.4 * (1 - u) + 0.2); break;
        case 1: this.sprite(p.x, p.y, p.z, p.size * (1 - u * 0.5), p.c, p.a * Math.sin(u * 3.1416)); break;
        case 2: this.sprite(p.x, p.y, p.z, u > 0.8 ? p.size * (1 - u) * 5 : p.size, p.c, 1, 0, A, undefined, p.vx); break;
        case 3: this.sprite(p.x, p.y, p.z, p.size * (0.6 + u * 0.9), p.c, p.a * (1 - u), 6, A); break;
        case 4: this.sprite(p.x, p.y, p.z, s, p.c, 1 - u, 0, D); break;
        case 5: this.sprite(p.x, p.y, p.z, p.size * 2.2, p.c, (1 - u) * p.a, 0, D, p.size * 0.35); break; // glitch sliver
      }
    }
  }
}
