// Cosmetic physics without rendering: loose bodies, verlet ropes and cloth. Fixed 60 Hz steps.
export const PHYS = { stepSec: 1 / 60, maxSteps: 4, gravity: 14, restSpeed: 0.25, sleepSec: 0.4, ropeIters: 8, clothIters: 4 };

// ground(x, y, z) -> height or null; push(p, r, h) mutates p and returns a normal or null.
export class Body {
  constructor(o = {}) {
    this.p = [...(o.pos || [0, 0, 0])]; this.v = [...(o.vel || [0, 0, 0])]; this.w = [...(o.spin || [0, 0, 0])];
    this.r = o.radius ?? 0.2; this.mass = o.mass ?? 1; this.bounce = o.bounce ?? 0.35; this.fric = o.friction ?? 0.6; this.drag = o.drag ?? 0.05;
    this.grav = o.gravity ?? 1; this.life = o.life ?? Infinity; this.t = 0; this.still = 0; this.asleep = false; this.rot = [0, 0, 0]; this.hits = 0;
  }
  push(v) { for (let i = 0; i < 3; i++) this.v[i] += v[i] / this.mass; this.wake(); }
  wake() { this.asleep = false; this.still = 0; }
  step(dt, W) {
    this.t += dt;
    if (this.asleep) return;
    const { p, v, w } = this, k = Math.exp(-this.drag * dt);
    v[0] *= k; v[1] = v[1] * k - PHYS.gravity * this.grav * dt; v[2] *= k;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    for (let i = 0; i < 3; i++) this.rot[i] += w[i] * dt;
    if (W.push) {
      const q = [p[0], p[1] - this.r, p[2]], n = W.push(q, this.r, this.r * 2);
      if (n) { p[0] = q[0]; p[2] = q[2]; const d = v[0] * n[0] + v[2] * n[2]; if (d < 0) { v[0] -= (1 + this.bounce) * d * n[0]; v[2] -= (1 + this.bounce) * d * n[2]; } }
    }
    const g = W.ground(p[0], p[1], p[2]);
    if (g != null && p[1] - this.r < g) {
      p[1] = g + this.r;
      if (v[1] < 0) { if (v[1] < -2) { this.hits++; this.onHit?.(-v[1]); } v[1] = -v[1] * this.bounce; if (v[1] < 0.6) v[1] = 0; }
      const f = Math.exp(-this.fric * 8 * dt); v[0] *= f; v[2] *= f;
      // roll with the motion
      w[0] = v[2] / this.r; w[2] = -v[0] / this.r; w[1] *= f;
      if (Math.hypot(v[0], v[1], v[2]) < PHYS.restSpeed) { if ((this.still += dt) > PHYS.sleepSec) { this.asleep = true; v[0] = v[1] = v[2] = 0; } } else this.still = 0;
    }
  }
}

export class Rope {
  constructor(a, b, length, n = 16) {
    this.n = n; this.len = length; this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 3); this.a = a; this.b = b; this.grav = 1; this.damp = 0.985;
    this.place(a, b || [a[0], a[1] - length, a[2]]);
  }
  place(a, b) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = this.b ? Math.sqrt(Math.max(0, this.len * this.len - d * d)) * 0.4 : 0;
    for (let i = 0; i < this.n; i++) { const u = i / (this.n - 1); for (let k = 0; k < 3; k++) this.P[i * 3 + k] = a[k] + (b[k] - a[k]) * u - (k === 1 ? sag * 4 * u * (1 - u) : 0); }
    this.O.set(this.P);
  }
  step(dt, a, b, wind, ground) {
    const { P, O, n } = this, g = PHYS.gravity * this.grav * dt * dt;
    let seg = this.len / (n - 1);
    if (b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d > this.len) seg = d / (n - 1); }
    // a jump of the anchors is a teleport
    if (Math.hypot(P[0] - a[0], P[1] - a[1], P[2] - a[2]) > Math.max(4, this.len)) this.place(a, b || [a[0], a[1] - this.len, a[2]]);
    for (let i = 3; i < n * 3; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      P[i] += (x - O[i]) * this.damp + (wind ? wind[0] * dt * dt : 0); P[i + 1] += (y - O[i + 1]) * this.damp - g; P[i + 2] += (z - O[i + 2]) * this.damp + (wind ? wind[2] * dt * dt : 0);
      O[i] = x; O[i + 1] = y; O[i + 2] = z;
    }
    const last = (n - 1) * 3;
    for (let it = 0; it < PHYS.ropeIters; it++) {
      P[0] = a[0]; P[1] = a[1]; P[2] = a[2];
      if (b) { P[last] = b[0]; P[last + 1] = b[1]; P[last + 2] = b[2]; }
      for (let i = 0; i < last; i += 3) {
        const dx = P[i + 3] - P[i], dy = P[i + 4] - P[i + 1], dz = P[i + 5] - P[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d <= seg && !this.stiff) continue;
        const f = (d - seg) / d, wa = i === 0 ? 0 : b && i + 3 === last ? 1 : 0.5, wb = 1 - wa;
        P[i] += dx * f * wa; P[i + 1] += dy * f * wa; P[i + 2] += dz * f * wa; P[i + 3] -= dx * f * wb; P[i + 4] -= dy * f * wb; P[i + 5] -= dz * f * wb;
      }
    }
    P[0] = a[0]; P[1] = a[1]; P[2] = a[2]; if (b) { P[last] = b[0]; P[last + 1] = b[1]; P[last + 2] = b[2]; }
    if (ground != null) for (let i = 4; i < n * 3; i += 3) if (P[i] < ground) P[i] = ground;
  }
  at(u, out = [0, 0, 0]) { const f = Math.min(1, Math.max(0, u)) * (this.n - 1), i = Math.min(this.n - 2, f | 0), t = f - i; for (let k = 0; k < 3; k++) out[k] = this.P[i * 3 + k] + (this.P[i * 3 + 3 + k] - this.P[i * 3 + k]) * t; return out; }
}

// Cloth in its own frame: x across (0..w), y down (0..-h), z out of the sheet.
export class Cloth {
  constructor(w, h, nx, ny, pin = 'top') {
    Object.assign(this, { w, h, nx, ny, pin });
    const n = (nx + 1) * (ny + 1); this.n = n;
    this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 3); this.R = new Float32Array(n * 3); this.fixed = new Uint8Array(n); this.gather = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i; this.R[k * 3] = (i / nx) * w; this.R[k * 3 + 1] = (-j / ny) * h;
      this.fixed[k] = pin === 'left' ? +(i === 0) : pin === 'corners' ? +(j === 0 && (i === 0 || i === nx)) : pin === 'all' || pin === 'frame' ? +((j === 0 || j === ny) && (i === 0 || i === nx)) || +(pin === 'frame' && (j === 0)) : pin === 'sides' ? +(i === 0 || i === nx) : +(j === 0);
    }
    this.P.set(this.R); this.O.set(this.R);
    const C = [], link = (a, b, s = 1) => C.push(a, b, Math.hypot(this.R[a * 3] - this.R[b * 3], this.R[a * 3 + 1] - this.R[b * 3 + 1]), s);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      if (i < nx) link(k, k + 1); if (j < ny) link(k, k + nx + 1);
      if (i < nx - 1) link(k, k + 2, 0.3); if (j < ny - 1) link(k, k + 2 * (nx + 1), 0.3);
    }
    this.C = new Float32Array(C); this.t = 0;
  }
  // wind in cloth space, m/s^2
  step(dt, wind, grav = 9) {
    const { P, O, R, fixed, C } = this; this.t += dt; const d2 = dt * dt;
    for (let k = 0; k < this.n; k++) {
      const i = k * 3;
      if (fixed[k]) { P[i] = R[i] * (1 - this.gather); P[i + 1] = R[i + 1]; P[i + 2] = this.gather ? Math.sin(R[i] * 9) * 0.08 * this.gather * 2 : 0; continue; }
      const gust = 0.6 + 0.5 * Math.sin(this.t * 2.3 + R[i] * 1.7 + R[i + 1]) + 0.3 * Math.sin(this.t * 5.1 - R[i] * 3 + R[i + 1] * 2);
      const fl = Math.sin(this.t * 7 - R[i] * 4 + R[i + 1] * 1.5) * (Math.abs(wind[0]) + Math.abs(wind[2])) * 0.5;
      const x = P[i], y = P[i + 1], z = P[i + 2];
      P[i] += (x - O[i]) * 0.97 + wind[0] * gust * d2; P[i + 1] += (y - O[i + 1]) * 0.97 + (wind[1] * gust - grav) * d2; P[i + 2] += (z - O[i + 2]) * 0.97 + (wind[2] * gust + fl) * d2;
      O[i] = x; O[i + 1] = y; O[i + 2] = z;
    }
    for (let it = 0; it < PHYS.clothIters; it++) for (let c = 0; c < C.length; c += 4) {
      const a = C[c], b = C[c + 1], A = a * 3, B = b * 3, fa = fixed[a], fb = fixed[b]; if (fa && fb) continue;
      const dx = P[B] - P[A], dy = P[B + 1] - P[A + 1], dz = P[B + 2] - P[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
      const rest = C[c + 2]; if (this.gather && Math.abs(R[A + 1] - R[B + 1]) < 1e-5) { if (d < rest) continue; }
      const f = ((d - rest) / d) * C[c + 3], wa = fa ? 0 : fb ? 1 : 0.5, wb = 1 - wa;
      P[A] += dx * f * wa; P[A + 1] += dy * f * wa; P[A + 2] += dz * f * wa; P[B] -= dx * f * wb; P[B + 1] -= dy * f * wb; P[B + 2] -= dz * f * wb;
    }
  }
}
