// Flocking for the Sentinel swarm. Pure JS; gpu.js runs the same steering on WebGPU.
//
// Each machine steers toward a slot in a formation that travels with its leaders, keeps its
// distance from neighbours, matches their heading and drifts on a shared current.
import { TUNE } from './tuning.js';
import { rng } from './chain.js';

export const STRIDE = 12; // x y z, vx vy vz, dx dy dz (heading), spare, life (1 alive .. 0 dead), seed
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// The sewer: a cavern around the origin and tunnels along Z.
export const SEWER = { cavern: [68, 0, 85], top: 44, floor: -20, tunnel: 29, axis: 8 };

/** Radius of free space around the axis at z. */
export function clearance(B, z) {
  const t = clamp((Math.abs(z) - B.cavern[2] * 0.7) / (B.cavern[2] * 0.5), 0, 1);
  return B.cavern[0] + (B.tunnel - B.cavern[0]) * t * t * (3 - 2 * t);
}

export class Flock {
  constructor(n, o = {}) {
    this.n = n; this.s = new Float32Array(n * STRIDE); this.goal = new Float32Array(n * 4); this.slot = new Float32Array(n * 4);
    this.die = new Float32Array(n).fill(Infinity); this.time = 0; this.bounds = o.bounds === undefined ? SEWER : o.bounds;
    this.floor = o.floor ?? this.bounds?.floor ?? -Infinity;
    const r = this.rand = rng(o.seed ?? 11);
    for (let i = 0; i < n; i++) {
      // slot: along (0 front .. 1 tail), angle, radial share, spare
      const u = Math.pow(r(), 1.15) * 0.999, a = r() * Math.PI * 2, q = Math.sqrt(r());
      this.slot.set([u, a, q, r()], i * 4); this.s[i * STRIDE + 10] = 1; this.s[i * STRIDE + 11] = r(); this.s[i * STRIDE + 8] = 1;
    }
    this.F = { c: [0, 0, 0], v: [0, 0, 0], d: [0, 0, 1], gather: 0, target: [0, 0, 0], radius: 22, spread: 14, length: 90, speed: 30, path: null, mode: 'auto' };
    this.avoid = []; this.cam = [0, 0, 0]; this.clear = TUNE.swarmClearM; this.killed = false; this.placed = false;
    this.grid = new Map(); this.leaders = [];
    this.sight = null;        // [x, y, z, r]: keep the view from the camera to this point open
  }

  /** Work out every slot's goal for the current formation. */
  goals() {
    const F = this.F, S = this.slot, G = this.goal, t = this.time, [dx, dy, dz] = F.d;
    // frame across the heading
    let ux = -dz, uz = dx; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux;
    const L = this.leaders, nl = L.length;
    for (let i = 0; i < this.n; i++) {
      const u = S[i * 4], a = S[i * 4 + 1], q = S[i * 4 + 2], w = S[i * 4 + 3], sd = this.s[i * STRIDE + 11];
      let x, y, z;
      if (F.path && F.mode === 'stream') {
        const P = F.path, f = ((u + t * F.speed / P.len) % 1) * (P.pts.length - 1), k = Math.min(P.pts.length - 2, Math.floor(f)), e = f - k, A = P.pts[k], B = P.pts[k + 1];
        let px = B[0] - A[0], pz = B[2] - A[2]; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;
        const rr = F.spread * q, an = a + u * 6 + t * 0.2;
        x = A[0] + (B[0] - A[0]) * e - pz * Math.cos(an) * rr; y = A[1] + (B[1] - A[1]) * e + Math.sin(an) * rr * 0.7; z = A[2] + (B[2] - A[2]) * e + px * Math.cos(an) * rr;
      } else {
        // travelling: three braided streams, each a twisting ribbon with clumps along it
        const band = Math.floor(w * 3), bu = (Math.floor(u * 7) + 0.5 + (q - 0.5) * 0.9) / 7, uu = u * 0.45 + bu * 0.55;
        const along = (uu - 0.04) * F.length + band * 6, prof = 0.5 + 0.7 * Math.sin(Math.min(1, uu * 1.1 + 0.1) * Math.PI);
        const ba = band * 2.094 + uu * 4.5 - t * 0.35, br = F.spread * 0.62 * prof;
        const rr = F.spread * 0.42 * prof * (0.2 + 0.8 * q), an = a + uu * 7 + t * 0.4;
        const ox = Math.cos(ba) * br + Math.cos(an) * rr * 1.3, oy = Math.sin(ba) * br * 0.75 + Math.sin(an) * rr * 0.6;
        x = F.c[0] - dx * along + ux * ox + vx * oy; y = F.c[1] - dy * along + vy * oy; z = F.c[2] - dz * along + uz * ox + vz * oy;
        // a few keep close station on a leader
        if (nl && sd < 0.15) { const l = L[Math.floor(sd / 0.15 * nl) % nl], k = 6 + q * 6; x = l[0] + Math.cos(a) * k - dx * 8; y = l[1] + Math.sin(a) * k * 0.7; z = l[2] + Math.sin(a * 1.3) * k - dz * 8; }
        if (F.gather > 0.001) {
          // gathered: tilted rings of traffic wheeling around the target
          const ring = Math.floor(w * 4), dirn = ring % 2 ? 1 : -1, R = F.radius * (0.7 + ring * 0.22) * (0.9 + 0.2 * q);
          const an2 = a * 0.35 + Math.floor(u * 3) * 2.094 + (u * 3 % 1) * 1.6 + dirn * t * (0.42 - ring * 0.06) * (F.mode === 'hold' ? 0.1 : 1);
          const tilt = TILT[ring], node = ring * 1.7;
          const lx = Math.cos(an2) * R, lz = Math.sin(an2) * R, ly = (sd - 0.5) * 5 + Math.sin(an2 * 3 + t) * 1.5;
          const ty = ly + (lx * Math.cos(node) + lz * Math.sin(node)) * tilt;
          const gx = F.target[0] + lx, gy = F.target[1] + 5 + ring * 3.5 + ty, gz = F.target[2] + lz * 1.2;
          // the head of the river arrives first
          const g = clamp(F.gather * 1.6 - u * 0.6, 0, 1), e = g * g * (3 - 2 * g);
          x += (gx - x) * e; y += (gy - y) * e; z += (gz - z) * e;
        }
      }
      if (this.sight && this.aside(x, y, z, 1.25)) { x = _in[0]; y = _in[1]; z = _in[2]; }
      if (this.bounds) { const c = this.inside(x, y, z, 3); x = c[0]; y = c[1]; z = c[2]; }
      G[i * 4] = x; G[i * 4 + 1] = y; G[i * 4 + 2] = z; G[i * 4 + 3] = this.die[i];
    }
  }

  /** If a point lies in the cone of view toward the subject, put the nearest free point in _in. */
  aside(x, y, z, k = 1) {
    const S = this.sight, C = this.cam, ax = S[0] - C[0], ay = S[1] - C[1], az = S[2] - C[2], L = Math.hypot(ax, ay, az) || 1;
    const ux = ax / L, uy = ay / L, uz = az / L, px = x - C[0], py = y - C[1], pz = z - C[2], t = px * ux + py * uy + pz * uz;
    if (t < -4 || t > L + S[3] * 3.5) return false;
    let ex = px - ux * t, ey = py - uy * t, ez = pz - uz * t, d = Math.hypot(ex, ey, ez);
    const R = (S[3] * (0.6 + 0.4 * clamp(t / L, 0, 2)) + 2) * k;
    if (d >= R) return false;
    if (d < 1e-3) { ex = -uz; ey = 0.3; ez = ux; d = Math.hypot(ex, ey, ez) || 1; }
    const f = (R - d) / d; _in[0] = x + ex * f; _in[1] = y + ey * f; _in[2] = z + ez * f; return true;
  }
  /** Move everyone out of the sightline at once, for cuts. */
  part() {
    if (!this.sight) return; const s = this.s;
    for (let i = 0; i < this.n; i++) { const o = i * STRIDE; if (this.time < this.die[i] && this.aside(s[o], s[o + 1], s[o + 2], 1.1)) { s[o] = _in[0]; s[o + 1] = _in[1]; s[o + 2] = _in[2]; } }
  }

  inside(x, y, z, m = 0) {
    const B = this.bounds, R = clearance(B, z) - m, cy = B.axis;
    let ox = x, oy = y - cy; const d = Math.hypot(ox, oy);
    if (d > R) { ox *= R / d; oy *= R / d; }
    _in[0] = ox; _in[1] = clamp(cy + oy, B.floor + m, B.top); _in[2] = z; return _in;
  }

  /** Put everyone on their slot at once. */
  place() {
    this.goals(); const s = this.s, G = this.goal, F = this.F;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE; if (this.time >= this.die[i] && this.placed) continue;
      s[o] = G[i * 4]; s[o + 1] = G[i * 4 + 1]; s[o + 2] = G[i * 4 + 2];
      let dx = F.d[0], dy = F.d[1], dz = F.d[2], sp = Math.hypot(...F.v);
      if (F.gather > 0.5) { const rx = s[o] - F.target[0], rz = s[o + 2] - F.target[2], l = Math.hypot(rx, rz) || 1, sg = Math.floor(this.slot[i * 4 + 3] * 4) % 2 ? 1 : -1; dx = -rz / l * sg; dy = 0; dz = rx / l * sg; sp = 8; }
      s[o + 3] = dx * sp; s[o + 4] = dy * sp; s[o + 5] = dz * sp; s[o + 6] = dx; s[o + 7] = dy; s[o + 8] = dz;
    }
    this.placed = true;
  }

  /** Death spreads outward from `at`. */
  kill(at, o = {}) {
    const sp = o.speed ?? TUNE.empMps, dl = o.delay ?? TUNE.empDelaySec, s = this.s;
    for (let i = 0; i < this.n; i++) {
      const k = i * STRIDE, d = at ? Math.hypot(s[k] - at[0], s[k + 1] - at[1], s[k + 2] - at[2]) : 0;
      if (o.radius && d > o.radius) continue;
      this.die[i] = Math.min(this.die[i], this.time + dl + d / sp + s[k + 11] * 0.15);
    }
    this.killed = true;
  }
  revive() { this.die.fill(Infinity); this.killed = false; for (let i = 0; i < this.n; i++) this.s[i * STRIDE + 10] = 1; this.placed = false; }

  params() {
    const F = this.F, sp = Math.hypot(...F.v);
    return { maxV: Math.max(TUNE.swarmMaxMps, sp * 1.5, F.speed * 1.3), acc: TUNE.swarmAccel, sep: TUNE.swarmSpacingM, cruise: F.gather > 0.5 ? 14 : Math.max(10, sp) };
  }

  step(dt) {
    if (!(dt > 0)) return;
    this.time += dt; this.goals();
    const n = this.n, s = this.s, G = this.goal, { maxV, acc, sep, cruise } = this.params(), t = this.time, F = this.F;
    // bucket neighbours
    const grid = this.grid; grid.clear(); const cs = sep * 1.5, key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
    for (let i = 0; i < n; i++) { const o = i * STRIDE, k = key(Math.floor(s[o] / cs), Math.floor(s[o + 1] / cs), Math.floor(s[o + 2] / cs)); const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]); }
    const B = this.bounds, cam = this.cam, clr = this.clear, av = this.avoid;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE; let x = s[o], y = s[o + 1], z = s[o + 2], vx = s[o + 3], vy = s[o + 4], vz = s[o + 5];
      if (t >= this.die[i]) { this.fall(o, dt); continue; }
      let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, cnt = 0;
      const gx = Math.floor(x / cs), gy = Math.floor(y / cs), gz = Math.floor(z / cs);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cell = grid.get(key(gx + a, gy + b, gz + c)); if (!cell) continue;
        for (let m = 0; m < cell.length; m++) {
          const j = cell[m]; if (j === i) continue; const p = j * STRIDE, ex = x - s[p], ey = y - s[p + 1], ez = z - s[p + 2], d2 = ex * ex + ey * ey + ez * ez;
          if (d2 > cs * cs || d2 < 1e-6) continue;
          if (d2 < sep * sep) { const d = Math.sqrt(d2), f = (sep - d) / (sep * d); sx += ex * f; sy += ey * f; sz += ez * f; }
          ax += s[p + 3]; ay += s[p + 4]; az += s[p + 5]; cx -= ex; cy -= ey; cz -= ez; cnt++;
        }
      }
      // seek
      let tx = G[i * 4] - x, ty = G[i * 4 + 1] - y, tz = G[i * 4 + 2] - z; const td = Math.hypot(tx, ty, tz) || 1e-3;
      const want = Math.min(maxV, td * 1.6);
      const carry = 1 - F.gather;
      let wx = tx / td * want + F.v[0] * carry, wy = ty / td * want + F.v[1] * carry, wz = tz / td * want + F.v[2] * carry;
      wx += sx * 18; wy += sy * 18; wz += sz * 18;
      if (cnt) { wx += (ax / cnt - vx) * 0.35 + cx / cnt * 0.3; wy += (ay / cnt - vy) * 0.35 + cy / cnt * 0.3; wz += (az / cnt - vz) * 0.35 + cz / cnt * 0.3; }
      // shared current
      const fl = 3 + cruise * 0.12;
      wx += Math.sin(y * 0.11 + t * 0.7 + z * 0.05) * fl; wy += Math.sin(z * 0.09 + t * 0.6 + x * 0.07) * fl * 0.6; wz += Math.sin(x * 0.1 + t * 0.5 + y * 0.08) * fl;
      // keep clear of the camera and of obstacles
      let ex = x - cam[0], ey = y - cam[1], ez = z - cam[2], d = Math.hypot(ex, ey, ez);
      if (d < clr * 1.8 && d > 1e-3) { const f = (1 - d / (clr * 1.8)) * 60 / d; wx += ex * f; wy += ey * f; wz += ez * f; }
      for (const A of av) { ex = x - A[0]; ey = y - A[1]; ez = z - A[2]; d = Math.hypot(ex, ey, ez); if (d < A[3] && d > 1e-3) { const f = (1 - d / A[3]) * 80 / d; wx += ex * f; wy += ey * f; wz += ez * f; } }
      let wl = Math.hypot(wx, wy, wz); if (wl > maxV) { wx *= maxV / wl; wy *= maxV / wl; wz *= maxV / wl; }
      let ddx = wx - vx, ddy = wy - vy, ddz = wz - vz; const dl = Math.hypot(ddx, ddy, ddz), lim = acc * (1 + td / 30) * dt * 1.5;
      if (dl > lim) { ddx *= lim / dl; ddy *= lim / dl; ddz *= lim / dl; }
      vx += ddx; vy += ddy; vz += ddz; x += vx * dt; y += vy * dt; z += vz * dt;
      if (B) { const c = this.inside(x, y, z, 1.5); x = c[0]; y = c[1]; }
      ex = x - cam[0]; ey = y - cam[1]; ez = z - cam[2]; d = Math.hypot(ex, ey, ez);
      if (d < clr * 0.6 && d > 1e-3) { const f = clr * 0.6 / d; x = cam[0] + ex * f; y = cam[1] + ey * f; z = cam[2] + ez * f; }
      s[o] = x; s[o + 1] = y; s[o + 2] = z; s[o + 3] = vx; s[o + 4] = vy; s[o + 5] = vz;
      // heading eases after velocity
      const sp = Math.hypot(vx, vy, vz);
      if (sp > 0.5) { const k = 1 - Math.exp(-4 * dt); let hx = s[o + 6] + (vx / sp - s[o + 6]) * k, hy = s[o + 7] + (vy / sp - s[o + 7]) * k, hz = s[o + 8] + (vz / sp - s[o + 8]) * k; const hl = Math.hypot(hx, hy, hz) || 1; s[o + 6] = hx / hl; s[o + 7] = hy / hl; s[o + 8] = hz / hl; }
    }
  }

  fall(o, dt) {
    const s = this.s; s[o + 10] = Math.max(0, s[o + 10] - dt * 2.5);
    const dr = Math.exp(-0.8 * dt); s[o + 3] *= dr; s[o + 5] *= dr; s[o + 4] -= TUNE.swarmGravity * dt;
    s[o] += s[o + 3] * dt; s[o + 1] += s[o + 4] * dt; s[o + 2] += s[o + 5] * dt;
    if (s[o + 1] < this.floor + 0.8) { s[o + 1] = this.floor + 0.8; s[o + 3] = s[o + 4] = s[o + 5] = 0; }
    else { const k = 1 - Math.exp(-2 * dt); let hx = s[o + 6], hy = s[o + 7] + (-0.8 - s[o + 7]) * k, hz = s[o + 8]; const hl = Math.hypot(hx, hy, hz) || 1; s[o + 6] = hx / hl; s[o + 7] = hy / hl; s[o + 8] = hz / hl; }
  }
}
const _in = [0, 0, 0], TILT = [0.15, 0.5, -0.4, 0.25];

export function makePath(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  return len > 0 ? { pts, len } : null;
}

/** Summarise the leaders: centre of the leading pack, mean velocity and heading. */
export function pack(leaders, out = {}) {
  let x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, dx = 0, dy = 0, dz = 0, W = 0;
  for (const l of leaders) { const w = l.w ?? 1; W += w; x += l.p[0] * w; y += l.p[1] * w; z += l.p[2] * w; vx += l.v[0] * w; vy += l.v[1] * w; vz += l.v[2] * w; dx += l.d[0] * w; dy += l.d[1] * w; dz += l.d[2] * w; }
  W ||= 1; out.c = [x / W, y / W, z / W]; out.v = [vx / W, vy / W, vz / W];
  const sp = Math.hypot(...out.v); let d = sp > 3 ? out.v : [dx, dy, dz]; const l = Math.hypot(...d) || 1; out.d = d.map(c => c / l); out.speed = sp;
  // front of the pack and its extent
  let front = -Infinity, back = Infinity, wide = 0;
  for (const l of leaders) { const rx = l.p[0] - out.c[0], ry = l.p[1] - out.c[1], rz = l.p[2] - out.c[2], a = rx * out.d[0] + ry * out.d[1] + rz * out.d[2]; front = Math.max(front, a); back = Math.min(back, a); wide = Math.max(wide, Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - a * a))); }
  out.front = leaders.length ? front : 0; out.extent = leaders.length ? front - back : 0; out.wide = wide;
  return out;
}
