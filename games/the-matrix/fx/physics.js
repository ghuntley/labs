// Compact rigid-body solver for cosmetic destruction. Pure JS, fixed step, deterministic.
// Bodies collide with the static world through a handful of hull points and with each other as spheres.
import { TUNE } from './tuning.js';

export class Body {
  constructor() {
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0];
    this.invM = 1; this.invI = [1, 1, 1]; this.pts = []; this.r = 0.2; this.rc = 0.15;
    this.bounce = 0.25; this.fric = 0.6; this.drag = 0.05; this.adrag = 0.3; this.grav = 1;
    this.sleep = false; this.still = 0; this.age = 0; this.fixed = false; this.delay = 0; this.ghost = false; this.user = null; this.onHit = null; this.near = []; this.dead = false;
  }
  // half extents and mass; pts default to box corners
  setup(he, mass, pts) {
    const [x, y, z] = he.map(v => Math.max(v, 0.01));
    this.he = [x, y, z]; this.invM = 1 / mass;
    this.invI = [3 / (mass * (y * y + z * z)), 3 / (mass * (x * x + z * z)), 3 / (mass * (x * x + y * y))];
    this.r = Math.hypot(x, y, z); this.rc = (x + y + z) / 3 * 0.95;
    if (pts) this.pts = pts; else { this.pts = []; for (let i = 0; i < 8; i++) this.pts.push([i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z]); }
    return this;
  }
  wake() { this.sleep = false; this.still = 0; }
  impulse(j, at) {
    if (this.fixed) return; this.wake();
    for (let i = 0; i < 3; i++) this.v[i] += j[i] * this.invM;
    if (at) { const r = [at[0] - this.p[0], at[1] - this.p[1], at[2] - this.p[2]]; this.applyI(r[1] * j[2] - r[2] * j[1], r[2] * j[0] - r[0] * j[2], r[0] * j[1] - r[1] * j[0], _t); for (let i = 0; i < 3; i++) this.w[i] += _t[i]; }
  }
  // world-space inverse inertia times vector
  applyI(x, y, z, out) {
    const q = this.q; qrotInv(q, x, y, z, out);
    return qrot(q, out[0] * this.invI[0], out[1] * this.invI[1], out[2] * this.invI[2], out);
  }
}
const _t = [0, 0, 0], _r = [0, 0, 0], _u = [0, 0, 0];
export function qrot(q, x, y, z, o) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + (qy * tz - qz * ty); o[1] = y + qw * ty + (qz * tx - qx * tz); o[2] = z + qw * tz + (qx * ty - qy * tx); return o;
}
export function qrotInv(q, x, y, z, o) {
  const qx = -q[0], qy = -q[1], qz = -q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + (qy * tz - qz * ty); o[1] = y + qw * ty + (qz * tx - qx * tz); o[2] = z + qw * tz + (qx * ty - qy * tx); return o;
}

export class Physics {
  constructor(col) { this.col = col; this.bodies = []; this.acc = 0; this.contacts = []; this.grid = new Map(); this.max = TUNE.maxBodies; this.seq = 0; }
  add(b) { b.id = ++this.seq; b.dead = false; this.bodies.push(b); return b; }
  remove(b) { b.dead = true; const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  clear() { for (const b of this.bodies) b.dead = true; this.bodies.length = 0; this.acc = 0; }
  get awake() { let n = 0; for (const b of this.bodies) if (!b.sleep && !b.fixed) n++; return n; }

  update(dt) {
    const h = TUNE.physicsStepSec; this.acc = Math.min(this.acc + dt, h * TUNE.physicsMaxSteps * 2);
    let n = 0;
    // In slow motion take proportionally smaller steps so motion stays smooth.
    if (dt > 0 && dt < h * 0.75) { this.step(dt); this.acc = 0; return; }
    while (this.acc >= h - 1e-6 && n < TUNE.physicsMaxSteps) { this.step(h); this.acc -= h; n++; }
    if (n === TUNE.physicsMaxSteps) this.acc = 0;
  }

  step(h) {
    const g = TUNE.gravityMps2, C = this.col, floor = C.floor;
    for (const b of this.bodies) {
      if (b.fixed || b.sleep) continue;
      if (b.delay > 0) { b.delay -= h; continue; }
      b.age += h;
      b.v[1] -= g * b.grav * h;
      const kd = Math.exp(-b.drag * h), ka = Math.exp(-b.adrag * h);
      for (let i = 0; i < 3; i++) { b.v[i] *= kd; b.w[i] *= ka; b.p[i] += b.v[i] * h; }
      const q = b.q, [wx, wy, wz] = b.w, hh = h * 0.5;
      const x = q[0] + hh * (wx * q[3] + wy * q[2] - wz * q[1]), y = q[1] + hh * (wy * q[3] + wz * q[0] - wx * q[2]), z = q[2] + hh * (wz * q[3] + wx * q[1] - wy * q[0]), w = q[3] - hh * (wx * q[0] + wy * q[1] + wz * q[2]);
      const l = Math.hypot(x, y, z, w) || 1; q[0] = x / l; q[1] = y / l; q[2] = z / l; q[3] = w / l;

      // gather contacts
      const cs = this.contacts; let nc = 0;
      const near = C.query(b.p[0] - b.r, b.p[2] - b.r, b.p[0] + b.r, b.p[2] + b.r, b.near);
      const nearFloor = floor !== null && b.p[1] - b.r < floor;
      if (nearFloor || near.length) {
        for (let i = 0; i < b.pts.length; i++) {
          const pt = b.pts[i]; qrot(q, pt[0], pt[1], pt[2], _r);
          const px = b.p[0] + _r[0], py = b.p[1] + _r[1], pz = b.p[2] + _r[2];
          if (nearFloor && py < floor) nc = this.push(nc, _r, 0, 1, 0, floor - py);
          for (let k = 0; k < near.length; k++) {
            const c = near[k]; if (c === b.ignore) continue;
            if (C.sphere(c, px, py, pz, 0.004)) {
              const H = C.hit; let nx = H.nx, ny = H.ny, nz = H.nz, d = H.d;
              // A hull point deep inside a thin wall resolves toward the side the centre is on.
              if (d > 0.06 && C.sphere(c, b.p[0], b.p[1], b.p[2], b.r + 0.02)) {
                const gap = b.r + 0.02 - H.d; // centre distance from the surface (negative inside)
                if (gap > 0 && H.nx * nx + H.ny * ny + H.nz * nz < 0.7) { nx = H.nx; ny = H.ny; nz = H.nz; d = -(_r[0] * nx + _r[1] * ny + _r[2] * nz) - gap; }
              }
              if (d > 0) nc = this.push(nc, _r, nx, ny, nz, Math.min(d, 0.5));
            }
          }
        }
      }
      b.touch = nc > 0;
      if (nc) this.solve(b, nc, h);
      const sp = Math.hypot(b.v[0], b.v[1], b.v[2]) + Math.hypot(b.w[0], b.w[1], b.w[2]) * b.rc;
      if ((nc || b.stacked) && sp < TUNE.bodySleepSpeedMps * 2) { b.still += h * (sp < TUNE.bodySleepSpeedMps ? 2 : 1); if (b.still > TUNE.bodySleepSec) { b.sleep = true; b.v.fill(0); b.w.fill(0); } }
      else b.still = Math.max(0, b.still - h);
      if (b.age > 12 && sp < 1) { b.sleep = true; b.v.fill(0); b.w.fill(0); }
      b.stacked = false;
      if (b.p[1] < C.killY - 5 || (b.ghost && b.age > 8)) { b.fallen = true; b.sleep = true; }
    }
    this.pairs();
  }
  push(n, r, nx, ny, nz, d) {
    const c = this.contacts[n] || (this.contacts[n] = { r: [0, 0, 0], n: [0, 0, 0], d: 0, acc: 0, bias: 0, m: 0 });
    c.r[0] = r[0]; c.r[1] = r[1]; c.r[2] = r[2]; c.n[0] = nx; c.n[1] = ny; c.n[2] = nz; c.d = d; c.acc = 0; return n + 1;
  }
  solve(b, nc, h) {
    const cs = this.contacts; let hardest = 0, cx = 0, cy = 0, cz = 0, maxd = [0, 0, 0];
    for (let i = 0; i < nc; i++) {
      const c = cs[i], r = c.r, n = c.n;
      const vn = (b.v[0] + b.w[1] * r[2] - b.w[2] * r[1]) * n[0] + (b.v[1] + b.w[2] * r[0] - b.w[0] * r[2]) * n[1] + (b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]) * n[2];
      c.bias = vn < -1.2 ? -vn * b.bounce : 0; if (-vn > hardest) hardest = -vn;
      cx = r[1] * n[2] - r[2] * n[1]; cy = r[2] * n[0] - r[0] * n[2]; cz = r[0] * n[1] - r[1] * n[0];
      b.applyI(cx, cy, cz, _u);
      c.m = 1 / (b.invM + n[0] * (_u[1] * r[2] - _u[2] * r[1]) + n[1] * (_u[2] * r[0] - _u[0] * r[2]) + n[2] * (_u[0] * r[1] - _u[1] * r[0]));
      for (let k = 0; k < 3; k++) { const e = n[k] * c.d; if (Math.abs(e) > Math.abs(maxd[k])) maxd[k] = e; }
    }
    if (hardest > 2 && b.onHit) b.onHit(b, hardest);
    for (let it = 0; it < 4; it++) for (let i = 0; i < nc; i++) {
      const c = cs[(it & 1) ? nc - 1 - i : i], r = c.r, n = c.n;
      let vx = b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], vy = b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], vz = b.v[2] + b.w[0] * r[1] - b.w[1] * r[0];
      const vn = vx * n[0] + vy * n[1] + vz * n[2];
      let j = (c.bias - vn) * c.m; const old = c.acc; c.acc = Math.max(0, old + j); j = c.acc - old;
      this.apply(b, r, n[0] * j, n[1] * j, n[2] * j);
      // friction
      vx = b.v[0] + b.w[1] * r[2] - b.w[2] * r[1]; vy = b.v[1] + b.w[2] * r[0] - b.w[0] * r[2]; vz = b.v[2] + b.w[0] * r[1] - b.w[1] * r[0];
      const vn2 = vx * n[0] + vy * n[1] + vz * n[2]; let tx = vx - vn2 * n[0], ty = vy - vn2 * n[1], tz = vz - vn2 * n[2]; const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-5 && c.acc > 0) { tx /= tl; ty /= tl; tz /= tl; const f = Math.min(tl * c.m * 0.8, c.acc * b.fric * 0.5); this.apply(b, r, -tx * f, -ty * f, -tz * f); }
    }
    for (let k = 0; k < 3; k++) b.p[k] += maxd[k] * 0.8;
    const damp = Math.exp(-2.5 * h); b.w[0] *= damp; b.w[1] *= damp; b.w[2] *= damp;
  }
  apply(b, r, x, y, z) {
    b.v[0] += x * b.invM; b.v[1] += y * b.invM; b.v[2] += z * b.invM;
    b.applyI(r[1] * z - r[2] * y, r[2] * x - r[0] * z, r[0] * y - r[1] * x, _t); b.w[0] += _t[0]; b.w[1] += _t[1]; b.w[2] += _t[2];
  }
  // Sphere-sphere contacts between chunks so rubble piles up.
  pairs() {
    const G = this.grid; G.clear(); const S = 1;
    let any = false;
    for (const b of this.bodies) {
      if (b.ghost || b.fixed || b.delay > 0 || b.age < 0.15 && !b.sleep) continue;
      if (!b.sleep) any = true;
      const k = (Math.floor(b.p[0] / S) * 73856093) ^ (Math.floor(b.p[1] / S) * 19349663) ^ (Math.floor(b.p[2] / S) * 83492791);
      let a = G.get(k); if (!a) G.set(k, a = []); a.push(b);
    }
    if (!any) return;
    for (const a of this.bodies) {
      if (a.sleep || a.ghost || a.fixed || a.delay > 0 || a.age < 0.15) continue;
      const ix = Math.floor(a.p[0] / S), iy = Math.floor(a.p[1] / S), iz = Math.floor(a.p[2] / S);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const L = G.get(((ix + i) * 73856093) ^ ((iy + j) * 19349663) ^ ((iz + k) * 83492791)); if (!L) continue;
        for (const b of L) {
          if (b === a || (!b.sleep && b.id < a.id)) continue;
          let dx = a.p[0] - b.p[0], dy = a.p[1] - b.p[1], dz = a.p[2] - b.p[2]; const rr = a.rc + b.rc, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= rr * rr || d2 < 1e-10) continue;
          const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d; const pen = rr - d;
          const rv = (a.v[0] - b.v[0]) * dx + (a.v[1] - b.v[1]) * dy + (a.v[2] - b.v[2]) * dz;
          if (b.sleep && rv < -2.5) b.wake();
          const ib = b.sleep ? 0 : b.invM, sum = a.invM + ib, wa = a.invM / sum, wb = ib / sum;
          a.p[0] += dx * pen * wa * 0.6; a.p[1] += dy * pen * wa * 0.6; a.p[2] += dz * pen * wa * 0.6;
          b.p[0] -= dx * pen * wb * 0.6; b.p[1] -= dy * pen * wb * 0.6; b.p[2] -= dz * pen * wb * 0.6;
          if (rv < 0) {
            const j2 = -rv * 1.15 / sum;
            a.v[0] += dx * j2 * a.invM; a.v[1] += dy * j2 * a.invM; a.v[2] += dz * j2 * a.invM;
            b.v[0] -= dx * j2 * ib; b.v[1] -= dy * j2 * ib; b.v[2] -= dz * j2 * ib;
            a.v[0] *= 0.97; a.v[2] *= 0.97; a.w[0] *= 0.95; a.w[1] *= 0.95; a.w[2] *= 0.95;
          }
          if (dy > 0.5) a.stacked = true;
        }
      }
    }
  }
  blast(p, R, F) {
    for (const b of this.bodies) {
      if (b.fixed && !b.breakable) continue;
      const dx = b.p[0] - p[0], dy = b.p[1] - p[1], dz = b.p[2] - p[2], d = Math.hypot(dx, dy, dz); if (d > R) continue;
      const k = F * (1 - d / R) / Math.max(d, 0.3) / Math.cbrt(Math.max(1, 0.05 / b.invM));
      b.fixed = false; b.delay = 0; b.wake(); b.age = Math.min(b.age, 1);
      b.v[0] += dx * k; b.v[1] += dy * k + F * 0.25 * (1 - d / R); b.v[2] += dz * k; b.w[0] += dz * 2; b.w[2] -= dx * 2;
    }
  }
}
