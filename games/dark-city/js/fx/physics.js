// Rigid bodies for debris. No rendering here, so it runs under node --test.
// Each body is an oriented box whose eight corners meet the ground with impulses,
// restitution and Coulomb friction. Bodies also push one another apart so that rubble piles up.

export const DEFAULTS = { gravityMs2: 9.81, physicsHz: 60, physicsMaxSteps: 4, sleepSpeedMs: 0.08, sleepSpinRadS: 0.4, sleepAfterS: 0.4 };

export function makeBody() {
  return { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
    px: 0, py: 0, pz: 0, pqx: 0, pqy: 0, pqz: 0, pqw: 1,
    hx: 0.1, hy: 0.1, hz: 0.1, rad: 0.1, im: 1, ix: 1, iy: 1, iz: 1,
    bounce: 0.3, friction: 0.6, drag: 0.05, adrag: 0.3, gscale: 1, float: 0,
    sleep: false, still: 0, age: 0, delay: 0, hits: 0, ground: 0, m: new Float64Array(9), user: null, ghost: false, touch: false };
}

function rotm(b) {
  const { qx: x, qy: y, qz: z, qw: w } = b, m = b.m;
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
  m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
  m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y);
}

// out = I^-1 (world) * v
const _o = [0, 0, 0];
function invI(b, x, y, z) {
  const m = b.m;
  const lx = (m[0] * x + m[3] * y + m[6] * z) * b.ix, ly = (m[1] * x + m[4] * y + m[7] * z) * b.iy, lz = (m[2] * x + m[5] * y + m[8] * z) * b.iz;
  _o[0] = m[0] * lx + m[1] * ly + m[2] * lz; _o[1] = m[3] * lx + m[4] * ly + m[5] * lz; _o[2] = m[6] * lx + m[7] * ly + m[8] * lz;
  return _o;
}
function effMass(b, rx, ry, rz, nx, ny, nz) {
  const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx;
  const o = invI(b, cx, cy, cz);
  return b.im + nx * (o[1] * rz - o[2] * ry) + ny * (o[2] * rx - o[0] * rz) + nz * (o[0] * ry - o[1] * rx);
}
function impulse(b, rx, ry, rz, jx, jy, jz) {
  b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im;
  const o = invI(b, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
  b.wx += o[0]; b.wy += o[1]; b.wz += o[2];
}

const VK = ['vx', 'vy', 'vz'], PK = ['x', 'y', 'z'];

export class World {
  constructor(max = 64, T = DEFAULTS) {
    this.T = T; this.bodies = Array.from({ length: max }, (_, i) => Object.assign(makeBody(), { idx: i })); this.max = max;
    this.ground = () => 0; this.water = null; this.onHit = null; this.onSplash = null; this.collide = null;
    this.acc = 0; this.alpha = 0; this.piling = true; this.boxes = [];
    this.grid = new Map();
  }
  get count() { let n = 0; for (const b of this.bodies) if (b.on) n++; return n; }
  get awake() { let n = 0; for (const b of this.bodies) if (b.on && !b.sleep) n++; return n; }

  // A free body, or the oldest one when all are in use.
  take() {
    let best = null, score = -Infinity;
    for (const b of this.bodies) {
      if (!b.on) return this.reset(b);
      const s = b.age + (b.sleep ? 100 : 0) - (b.keep ? 1000 : 0);
      if (s > score) { score = s; best = b; }
    }
    if (best && this.onEvict) this.onEvict(best);
    return best && this.reset(best);
  }
  reset(b) {
    Object.assign(b, { on: true, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, sleep: false, still: 0, age: 0, delay: 0, hits: 0,
      drag: 0.05, adrag: 0.3, gscale: 1, float: 0, ghost: false, touch: false, wet: false, keep: false, user: null, free: false, pts: null, ext: 0, field: null });
    return b;
  }
  shape(b, hx, hy, hz, density = 1000) {
    b.hx = Math.max(hx, 0.004); b.hy = Math.max(hy, 0.004); b.hz = Math.max(hz, 0.004);
    const mass = Math.max(0.01, 8 * b.hx * b.hy * b.hz * density);
    b.im = 1 / mass;
    const X = Math.max(b.hx, 0.02) ** 2, Y = Math.max(b.hy, 0.02) ** 2, Z = Math.max(b.hz, 0.02) ** 2;
    b.ix = 3 / (mass * (Y + Z)); b.iy = 3 / (mass * (X + Z)); b.iz = 3 / (mass * (X + Y));
    b.rad = Math.cbrt(b.hx * b.hy * b.hz) * 1.15;
    return b;
  }
  // Meet the ground with the outermost points of the real shape instead of the corners of a box.
  hull(b, pts, sx = 1, sy = 1, sz = 1) {
    if (!pts || pts.length < 12) return b;
    const o = sx === 1 && sy === 1 && sz === 1 ? pts : Float32Array.from(pts, (v, i) => v * (i % 3 === 0 ? sx : i % 3 === 1 ? sy : sz));
    let e = 0; for (let i = 0; i < o.length; i += 3) e = Math.max(e, Math.hypot(o[i], o[i + 1], o[i + 2]));
    b.pts = o; b.ext = e; return b;
  }
  place(b, x, y, z) { b.x = b.px = x; b.y = b.py = y; b.z = b.pz = z; b.pqx = b.qx; b.pqy = b.qy; b.pqz = b.qz; b.pqw = b.qw; rotm(b); return b; }
  wake(b) { b.sleep = false; b.still = 0; }

  // Radial shove, as from a blast.
  push(x, y, z, radius, speed) {
    for (const b of this.bodies) {
      if (!b.on || b.delay > 0 || b.keep) continue;
      const dx = b.x - x, dy = b.y - y, dz = b.z - z, d = Math.hypot(dx, dy, dz);
      if (d > radius) continue;
      const k = speed * (1 - d / radius) / Math.max(d, 0.2);
      this.wake(b); b.vx += dx * k; b.vy += Math.abs(dy * k) + speed * 0.3 * (1 - d / radius); b.vz += dz * k;
      b.wx += dz * k * 2; b.wz -= dx * k * 2;
    }
  }

  update(dt) {
    const h = 1 / this.T.physicsHz;
    this.acc += dt;
    let n = 0;
    while (this.acc >= h - 1e-9 && n < this.T.physicsMaxSteps) { this.step(h); this.acc -= h; n++; }
    if (n === this.T.physicsMaxSteps) this.acc = Math.min(this.acc, h);
    this.alpha = Math.min(1, Math.max(0, this.acc / h));
  }

  step(h) {
    const T = this.T, g = T.gravityMs2;
    let any = false;
    for (const b of this.bodies) {
      if (!b.on) continue;
      b.px = b.x; b.py = b.y; b.pz = b.z; b.pqx = b.qx; b.pqy = b.qy; b.pqz = b.qz; b.pqw = b.qw;
      if (b.delay > 0) { b.delay -= h; continue; }
      b.age += h;
      if (b.sleep) continue;
      any = true;
      b.vy -= g * b.gscale * h;
      if (this.field) this.field(b, h);
      if (this.water) {
        const w = this.water(b.x, b.z);
        if (w && b.y < w.y) {
          if (!b.wet) { b.wet = true; if (this.onSplash && b.vy < -1.5) this.onSplash(b, w, -b.vy); }
          const sub = Math.min(1, (w.y - b.y) / (b.rad * 2) + 0.3), d = Math.exp(-3.5 * h);
          b.vy += g * b.float * sub * h * 1.6;
          b.vx = w.fx + (b.vx - w.fx) * d; b.vz = w.fz + (b.vz - w.fz) * d; b.vy *= d;
          b.wx *= d; b.wy *= d; b.wz *= d;
        } else b.wet = false;
      }
      const d = Math.exp(-b.drag * h), ad = Math.exp(-b.adrag * h);
      b.vx *= d; b.vy *= d; b.vz *= d; b.wx *= ad; b.wy *= ad; b.wz *= ad;
      const ox = b.x, oz = b.z;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      // integrate orientation
      const { qx, qy, qz, qw, wx, wy, wz } = b, s = 0.5 * h;
      let nx = qx + s * (wx * qw + wy * qz - wz * qy), ny = qy + s * (wy * qw + wz * qx - wx * qz), nz = qz + s * (wz * qw + wx * qy - wy * qx), nw = qw - s * (wx * qx + wy * qy + wz * qz);
      const l = 1 / Math.hypot(nx, ny, nz, nw); b.qx = nx * l; b.qy = ny * l; b.qz = nz * l; b.qw = nw * l;
      rotm(b);
      b.touch = false;
      if (b.ghost) continue;
      let gy = this.ground(b.x, b.z, b.y);
      if (!(gy > -1e8)) { if (b.y < -500 || b.age > 20) { b.on = false; this.onEvict?.(b); } continue; }
      // a step too tall to climb is a wall
      if (gy > b.y + Math.max(0.25, b.rad)) {
        const gx = this.ground(ox, b.z, b.y), gz = this.ground(b.x, oz, b.y);
        if (gx <= b.y + 0.25) { b.x = ox; b.vx *= -b.bounce; } else if (gz <= b.y + 0.25) { b.z = oz; b.vz *= -b.bounce; } else { b.x = ox; b.z = oz; b.vx *= -b.bounce; b.vz *= -b.bounce; }
        gy = this.ground(b.x, b.z, b.y);
        if (gy > b.y + Math.max(0.25, b.rad) + 0.5 && b.age < 0.05) gy = b.y - b.rad; // spawned inside something: let it out
      }
      b.ground = gy;
      if (this.collide) this.collide(b);
      for (const B of this.boxes) this.boxHit(b, B);
      this.groundHit(b, gy);
    }
    if (!any) return;
    if (this.piling) this.pairs();
    for (const b of this.bodies) {
      if (!b.on || b.sleep || b.delay > 0) continue;
      const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz, w2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
      if (b.touch) {
        // rolling resistance, stronger as the body settles
        const slow = v2 < 1 ? 4 : 0.8, k = Math.exp(-slow * h);
        b.wx *= k; b.wy *= k; b.wz *= k;
        if (v2 < 0.05) { b.vx *= k; b.vz *= k; }
      }
      if ((b.touch && v2 < T.sleepSpeedMs ** 2 * 4 && w2 < T.sleepSpinRadS ** 2 * 4) || (b.touch && b.age > 12)) {
        b.still += h;
        if (b.still > T.sleepAfterS) { b.sleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.px = b.x; b.py = b.y; b.pz = b.z; b.pqx = b.qx; b.pqy = b.qy; b.pqz = b.qz; b.pqw = b.qw; }
      } else b.still = Math.max(0, b.still - h * 0.5);
    }
  }

  groundHit(b, gy) {
    const m = b.m, P = b.pts, ext = P ? b.ext : Math.abs(m[3]) * b.hx + Math.abs(m[4]) * b.hy + Math.abs(m[5]) * b.hz;
    if (b.y - ext > gy) return;
    if (!P) b.touch = true;
    const C = this._c || (this._c = new Float64Array(16 * 4)); let n = 0, deep = 0, hardest = 0;
    const N = P ? Math.min(16, P.length / 3) : 8;
    for (let i = 0; i < N; i++) {
      const sx = P ? P[i * 3] : i & 1 ? b.hx : -b.hx, sy = P ? P[i * 3 + 1] : i & 2 ? b.hy : -b.hy, sz = P ? P[i * 3 + 2] : i & 4 ? b.hz : -b.hz;
      const ry = m[3] * sx + m[4] * sy + m[5] * sz, pen = gy - (b.y + ry);
      if (pen < -0.002) continue;
      C[n * 4] = m[0] * sx + m[1] * sy + m[2] * sz; C[n * 4 + 1] = ry; C[n * 4 + 2] = m[6] * sx + m[7] * sy + m[8] * sz;
      const rx = C[n * 4], rz = C[n * 4 + 2];
      const vn = b.vy + b.wz * rx - b.wx * rz;
      C[n * 4 + 3] = vn < -1.2 ? -vn * b.bounce : 0;
      if (-vn > hardest) hardest = -vn;
      if (pen > deep) deep = pen;
      n++;
    }
    if (!n) return;
    b.touch = true;
    const acc = this._a || (this._a = new Float64Array(16)); acc.fill(0);
    for (let it = 0; it < 4; it++) {
      for (let j = 0; j < n; j++) {
        const i = it & 1 ? n - 1 - j : j;
        const rx = C[i * 4], ry = C[i * 4 + 1], rz = C[i * 4 + 2];
        let vx = b.vx + b.wy * rz - b.wz * ry, vy = b.vy + b.wz * rx - b.wx * rz, vz = b.vz + b.wx * ry - b.wy * rx;
        let jn = (C[i * 4 + 3] - vy) / effMass(b, rx, ry, rz, 0, 1, 0);
        const old = acc[i]; acc[i] = Math.max(0, old + jn); jn = acc[i] - old;
        if (jn) impulse(b, rx, ry, rz, 0, jn, 0);
        vx = b.vx + b.wy * rz - b.wz * ry; vz = b.vz + b.wx * ry - b.wy * rx;
        const vt = Math.hypot(vx, vz);
        if (vt > 1e-5 && acc[i] > 0) {
          const tx = vx / vt, tz = vz / vt;
          const jt = Math.min(vt / effMass(b, rx, ry, rz, tx, 0, tz), acc[i] * b.friction * 0.5);
          impulse(b, rx, ry, rz, -tx * jt, 0, -tz * jt);
        }
      }
    }
    if (deep > 0) b.y += Math.min(deep, Math.max(0.2, b.rad * 0.3)) * (deep > 0.05 ? 0.5 : 0.9);
    if (hardest > 1.5) { b.hits++; this.onHit?.(b, hardest); }
  }

  // Static boxes [x0,y0,z0,x1,y1,z1] given by the scene.
  boxHit(b, B) {
    const r = b.rad;
    if (b.x < B[0] - r || b.x > B[3] + r || b.y < B[1] - r || b.y > B[4] + r || b.z < B[2] - r || b.z > B[5] + r) return;
    const p = this._p || (this._p = [0, 0, 0, 0, 0, 0]);
    p[0] = b.x - (B[0] - r); p[1] = B[3] + r - b.x; p[2] = b.y - (B[1] - r); p[3] = B[4] + r - b.y; p[4] = b.z - (B[2] - r); p[5] = B[5] + r - b.z;
    let i = 0; for (let k = 1; k < 6; k++) if (p[k] < p[i]) i = k;
    const s = i & 1 ? 1 : -1, ax = i >> 1, v = VK[ax], c = PK[ax];
    b[c] += s * p[i];
    if (b[v] * s < 0) { if (-b[v] * s > 1.5) { b.hits++; this.onHit?.(b, -b[v] * s); } b[v] *= -b.bounce; }
    if (i === 3) { b.touch = true; b.vx *= 0.9; b.vz *= 0.9; b.wx *= 0.9; b.wy *= 0.9; b.wz *= 0.9; }
  }

  pairs() {
    const G = this.grid; G.clear();
    let cell = 1.0;
    for (const b of this.bodies) if (b.on && b.rad * 1.8 > cell) cell = b.rad * 1.8;
    for (const b of this.bodies) {
      if (!b.on || b.ghost || b.delay > 0 || b.rad < 0.03) continue;
      const k = ((Math.floor(b.x / cell) & 1023) << 20) | ((Math.floor(b.y / cell) & 1023) << 10) | (Math.floor(b.z / cell) & 1023);
      const l = G.get(k); if (l) l.push(b); else G.set(k, [b]);
    }
    for (const a of this.bodies) {
      if (!a.on || a.sleep || a.ghost || a.delay > 0 || a.rad < 0.03) continue;
      const cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell), cz = Math.floor(a.z / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const l = G.get((((cx + i) & 1023) << 20) | (((cy + j) & 1023) << 10) | ((cz + k) & 1023));
        if (!l) continue;
        for (const b of l) {
          if (b === a || (!b.sleep && b.idx < a.idx)) continue;
          let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; const R = (a.rad + b.rad) * 0.85, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= R * R || d2 < 1e-10) continue;
          const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d;
          const pen = (R - d) * 0.5;
          const rv = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy + (a.vz - b.vz) * dz;
          if (b.sleep && rv < -2.5) this.wake(b);
          const ia = a.im, ib = b.sleep ? 0 : b.im, sum = ia + ib;
          // freshly spawned overlaps ease apart instead of exploding
          const corr = Math.min(pen, Math.max(0.02, R * 0.1));
          a.x += dx * corr * ia / sum; a.y += dy * corr * ia / sum; a.z += dz * corr * ia / sum;
          b.x -= dx * corr * ib / sum; b.y -= dy * corr * ib / sum; b.z -= dz * corr * ib / sum;
          if (rv < 0) {
            const jn = -(1 + Math.min(a.bounce, b.bounce) * 0.5) * rv / sum;
            a.vx += dx * jn * ia; a.vy += dy * jn * ia; a.vz += dz * jn * ia;
            b.vx -= dx * jn * ib; b.vy -= dy * jn * ib; b.vz -= dz * jn * ib;
            const f = 0.92; a.vx = b.vx + (a.vx - b.vx) * f; a.vz = b.vz + (a.vz - b.vz) * f;
          }
          if (dy > 0.5) a.touch = true; else if (dy < -0.5) b.touch = true;
        }
      }
    }
  }
  clear() { for (const b of this.bodies) { b.on = false; b.user = null; } this.acc = 0; }
}
