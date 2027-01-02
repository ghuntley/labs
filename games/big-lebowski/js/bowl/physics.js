// Deterministic fixed-step bowling physics. Pure JavaScript.
// Lane space: x to the bowler's right, y up, z down the lane from the foul line. Metres, kilograms, seconds.
import { LANE, SPOTS, SPEC, PROFILE, ALLPINS, maskOf } from './lane.js';
import { PI, DEG, len2, len3, cl, dsin, dcos, datan2 } from './dmath.js';

export const PHYS = {
  hz: 480,                 // substeps per second while pins are moving
  laneHz: 240,             // steps per second while the ball travels alone
  iters: 6,
  g: 9.81,
  // lane friction
  muOil: 0.008, muDry: 0.2, oilLen: 13.6, oilTaper: 2.4, rollDrag: 0.06,
  ballK: 0.36, fwd: 0.45,             // moment of inertia factor of the ball, I = k m r^2
  revGain: 1.1, 
  // contacts
  eBall: 0.72, ePin: 0.78, eWall: 0.62, eFloor: 0.3,
  fBall: 0.12, fPin: 0.1, fWall: 0.2, fFloor: 0.32, fBase: 0.28,
  deckGrip: 0.25,
  lift: 0.1,               // a little hop on a hard first hit
  settleMax: 4.2, settleMin: 1.2,
  downTilt: 0.72,          // cosine of the tilt beyond which a pin counts as fallen
};

const R = SPEC.ballR, HALF = SPEC.half, CG = SPEC.pinCg;

// ---------------------------------------------------------------- pin shape
// Radius of the pin at height h above its base.
export function pinRadius(h) {
  if (h <= 0) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) if (h <= PROFILE[i][0]) { const [h0, r0] = PROFILE[i - 1], [h1, r1] = PROFILE[i]; return r0 + (r1 - r0) * (h - h0) / (h1 - h0); }
  return 0;
}
// Mass properties from the solid of revolution, with the centre of mass moved to the regulation height.
function massProps() {
  const N = 200, H = SPEC.pinH, dh = H / N; let V = 0, M = 0;
  for (let i = 0; i < N; i++) { const h = (i + 0.5) * dh, r = pinRadius(h), v = r * r * dh; V += v; M += v * h; }
  const c = M / V; let Ia = 0, It = 0;
  for (let i = 0; i < N; i++) { const h = (i + 0.5) * dh, r = pinRadius(h), m = SPEC.pinKg * r * r * dh / V; Ia += m * r * r / 2; It += m * (r * r / 4 + (h - c) * (h - c)); }
  return { Ia, It, c };
}
export const MASS = massProps();

// Collision spheres along the axis: [offset from the centre of mass, radius].
const SPH = [[0.045, 0.040], [0.085, 0.0555], [0.1143, 0.0605], [0.148, 0.057], [0.185, 0.046], [0.222, 0.031], [0.262, 0.0235], [0.305, 0.0285], [0.346, 0.0323]].map(([h, r]) => [h - CG, r]);
const NS = SPH.length, SH = Float64Array.from(SPH, s => s[0]), SR = Float64Array.from(SPH, s => s[1]);
// Points on the rim of the base.
const NB = 6, BX = new Float64Array(NB), BZ = new Float64Array(NB);
for (let i = 0; i < NB; i++) { BX[i] = dcos(i * PI / 3) * SPEC.pinBase; BZ[i] = dsin(i * PI / 3) * SPEC.pinBase; }

// ---------------------------------------------------------------- the oil pattern
// Friction under the ball. A house pattern: heavy oil in the middle for forty feet, thinner toward the edges.
export function friction(x, z, P = PHYS) {
  const ax = Math.abs(x) / HALF;
  const edge = cl((ax - 0.45) / 0.45, 0, 1);                 // outside boards carry less oil
  const end = P.oilLen - edge * 1.2;
  const along = cl((z - (end - P.oilTaper)) / (P.oilTaper + 0.6), 0, 1);
  const dry = Math.max(along * along * (3 - 2 * along), edge * 0.08);
  return P.muOil + (P.muDry - P.muOil) * dry;
}

// ---------------------------------------------------------------- launch
// A throw: { x, a, v, rev, rot, tilt }
//   x    release point across the lane (m)
//   a    launch angle (radians, positive to the right)
//   v    speed (m/s)
//   rev  rev rate (rpm)
//   rot  axis rotation (degrees): 0 end over end, positive hooks left (right-hander), negative hooks right
//   tilt axis tilt (degrees)
export const LAUNCH = { x: 0.1, a: 0.02, v: 8.2, rev: 340, rot: 50, tilt: 12 };

function makeBall(L, P) {
  const ca = dcos(L.a), sa = dsin(L.a), w = (L.rev || 0) * 2 * PI / 60 * P.revGain;
  const rot = (L.rot || 0) * DEG, tilt = (L.tilt ?? 10) * DEG, ct = dcos(tilt);
  // forward-roll component about +x, side component about +z (hooks toward -x), in the direction of travel
  const f = Math.max(w * ct * dcos(rot), 0) * (1 - P.fwd) + P.fwd * L.v / R, s = w * ct * dsin(rot);
  return {
    ball: true, x: L.x, y: R, z: L.z || 0.3,
    vx: L.v * sa, vy: 0, vz: L.v * ca,
    wx: f * ca + s * sa, wy: w * dsin(tilt), wz: -f * sa + s * ca,
    qx: 0, qy: 0, qz: 0, qw: 1,
    im: 1 / SPEC.ballKg, ii: 1 / (P.ballK * SPEC.ballKg * R * R),
    gutter: 0, phase: 0, free: false, gone: false, hit: false,
  };
}

// One step of the ball alone on the lane. Returns the slip speed.
function laneStep(b, dt, P) {
  if (b.gutter) {
    const cx = b.gutter * (HALF + LANE.gutter / 2);
    b.vx += ((cx - b.x) * 60 - b.vx * 8) * dt; b.vz -= 0.5 * dt;
    b.y += (R - SPEC.trough - b.y) * Math.min(1, dt * 14);
    b.wx += (b.vz / R - b.wx) * Math.min(1, dt * 5); b.wz *= 1 - dt * 4; b.wy *= 1 - dt * 4;
    b.x += b.vx * dt; b.z += b.vz * dt; spin(b, dt); return 0;
  }
  // velocity of the contact point: v + w x (0, -R, 0)
  const ux = b.vx + b.wz * R, uz = b.vz - b.wx * R, u = len2(ux, uz);
  const mu = friction(b.x, b.z, P);
  if (u > 1e-4) {
    const k = 1 + 1 / P.ballK, dv = Math.min(mu * P.g * dt, u / k), nx = -ux / u, nz = -uz / u;
    b.vx += nx * dv; b.vz += nz * dv;
    // torque r x F = (-R Fz, 0, R Fx)
    const dw = dv / (P.ballK * R);
    b.wx -= nz * dw; b.wz += nx * dw;
    b.phase = u < 0.05 ? 2 : mu < (P.muOil + P.muDry) * 0.4 ? 0 : 1;
  } else b.phase = 2;
  const sp = len2(b.vx, b.vz), drag = P.rollDrag * dt / (sp || 1);
  b.vx -= b.vx * drag; b.vz -= b.vz * drag;
  if (b.phase === 2) { b.wx = b.vz / R; b.wz = -b.vx / R; }
  b.wy -= b.wy * 0.3 * dt;
  b.x += b.vx * dt; b.z += b.vz * dt;
  if (Math.abs(b.x) > HALF + 0.012) b.gutter = b.x > 0 ? 1 : -1;
  spin(b, dt);
  return u;
}

function spin(b, dt) {
  const hx = b.wx * dt * 0.5, hy = b.wy * dt * 0.5, hz = b.wz * dt * 0.5, { qx, qy, qz, qw } = b;
  let x = qx + hx * qw + hy * qz - hz * qy, y = qy + hy * qw + hz * qx - hx * qz, z = qz + hz * qw + hx * qy - hy * qx, w = qw - hx * qx - hy * qy - hz * qz;
  const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w); b.qx = x * n; b.qy = y * n; b.qz = z * n; b.qw = w * n;
}

// The path of a throw with no pins in the way.
// Returns { x, angle, v, t, gutter, brk: {x, z}, hook, roll, pts }.
export function trace(L, { to = LANE.length, every = 0, P = PHYS } = {}) {
  const b = makeBall(L, P), dt = 1 / P.laneHz, pts = every ? [[b.x, b.z]] : null;
  let t = 0, brk = { x: b.x, z: b.z }, hook = -1, roll = -1, n = 0, gut = -1;
  const side = (L.rot || 0) >= 0 ? 1 : -1;
  while (b.z < to && t < 8) {
    laneStep(b, dt, P); t += dt; n++;
    if (b.gutter && gut < 0) gut = b.z;
    if (!b.gutter) {
      if ((b.x - brk.x) * side > 0) { brk.x = b.x; brk.z = b.z; }
      if (b.phase >= 1 && hook < 0) hook = b.z;
      if (b.phase === 2 && roll < 0) roll = b.z;
    }
    if (every && n % every === 0) pts.push([b.x, b.z]);
  }
  if (every) pts.push([b.x, b.z]);
  return { x: b.x, angle: datan2(b.vx, b.vz), v: len2(b.vx, b.vz), t, gutter: b.gutter, gut, brk, hook, roll, pts };
}

// ---------------------------------------------------------------- rigid bodies
function makePin(n) {
  const [x, z] = SPOTS[n - 1];
  return {
    n, x, y: CG, z, x0: x, z0: z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, qx: 0, qy: 0, qz: 0, qw: 1,
    im: 1 / SPEC.pinKg, ax: 0, ay: 1, az: 0, m: new Float64Array(9), c: new Float64Array(NS * 3),
    awake: false, still: 0, down: false, fell: -1, touched: -1, keep: 0, out: false,
  };
}
function orient(p) {
  const { qx: x, qy: y, qz: z, qw: w } = p, m = p.m;
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
  m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
  m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y);
  p.ax = m[1]; p.ay = m[4]; p.az = m[7];
  const c = p.c;
  for (let i = 0; i < NS; i++) { const h = SH[i]; c[i * 3] = p.x + p.ax * h; c[i * 3 + 1] = p.y + p.ay * h; c[i * 3 + 2] = p.z + p.az * h; }
}

const IT = 1 / MASS.It, IA = 1 / MASS.Ia;
// Applies an angular impulse.
function torque(b, tx, ty, tz) {
  if (b.ball) { b.wx += tx * b.ii; b.wy += ty * b.ii; b.wz += tz * b.ii; return; }
  const d = (tx * b.ax + ty * b.ay + tz * b.az) * (IA - IT);
  b.wx += tx * IT + b.ax * d; b.wy += ty * IT + b.ay * d; b.wz += tz * IT + b.az * d;
}
// Effective inverse mass along n at offset r.
function kAlong(b, rx, ry, rz, nx, ny, nz) {
  const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, c2 = cx * cx + cy * cy + cz * cz;
  if (b.ball) return b.im + c2 * b.ii;
  const d = cx * b.ax + cy * b.ay + cz * b.az;
  return b.im + c2 * IT + d * d * (IA - IT);
}
function push(b, rx, ry, rz, jx, jy, jz) {
  b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im;
  torque(b, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
}

// Height of the floor under a point.
function floorAt(x, z) {
  if (z > SPEC.deck) return -SPEC.pit;
  return Math.abs(x) > HALF ? (z > SPEC.kickFrom ? -SPEC.channel : -SPEC.trough) : 0;
}

const MAXC = 400;
export class Sim {
  // o: { pins, launch, P, keep: [pins that must stand], fell: [pins that must fall] }
  constructor(o = {}) {
    this.P = o.P ? { ...PHYS, ...o.P } : PHYS;
    this.rack = (o.pins || ALLPINS).slice();
    this.pins = this.rack.map(makePin); this.pins.forEach(orient);
    this.L = { ...LAUNCH, ...o.launch };
    this.b = makeBall(this.L, this.P);
    this.t = 0; this.hitT = -1; this.done = false; this.events = []; this.entry = null; this.steps = 0;
    this.C = Array.from({ length: MAXC }, () => ({ a: null, b: null, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, nx: 0, ny: 0, nz: 0, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0, sz: 0, kn: 0, kt: 0, ks: 0, bias: 0, mu: 0, jn: 0, jt: 0, js: 0, pen: 0 }));
    this.nc = 0; this.quiet = 0; this.deck = false;
    if (o.keep) for (const p of this.pins) if (o.keep.includes(p.n)) p.keep = 1;
    if (o.fell) for (const p of this.pins) if (o.fell.includes(p.n)) p.keep = -1;
    this.forced = !!(o.keep || o.fell);
  }

  // Advances one step. Returns the time covered.
  step() {
    const P = this.P, b = this.b;
    if (!this.deck) {
      const dt = 1 / P.laneHz, g0 = b.gutter;
      laneStep(b, dt, P); this.t += dt; this.steps++;
      if (b.gutter && !g0) this.events.push({ t: this.t, k: 'gutter', v: 1 });
      if (b.z >= LANE.length - 0.6 || this.t > 8) {
        this.deck = true; this.deckT = this.t;
        this.entry = { x: b.x + b.vx * (LANE.length - b.z) / b.vz, angle: datan2(b.vx, b.vz), v: len2(b.vx, b.vz), t: this.t };
      }
      return dt;
    }
    const dt = 1 / P.hz;
    this.sub(dt); this.t += dt; this.steps++;
    return dt;
  }

  contact(a, b, px, py, pz, nx, ny, nz, pen, e, mu) {
    if (this.nc >= MAXC) return;
    const c = this.C[this.nc++];
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.pen = pen; c.mu = mu; c.jn = c.jt = c.js = 0;
    c.ax = px - a.x; c.ay = py - a.y; c.az = pz - a.z;
    let vx = a.vx + a.wy * c.az - a.wz * c.ay, vy = a.vy + a.wz * c.ax - a.wx * c.az, vz = a.vz + a.wx * c.ay - a.wy * c.ax;
    if (b) {
      c.bx = px - b.x; c.by = py - b.y; c.bz = pz - b.z;
      vx -= b.vx + b.wy * c.bz - b.wz * c.by; vy -= b.vy + b.wz * c.bx - b.wx * c.bz; vz -= b.vz + b.wx * c.by - b.wy * c.bx;
    }
    const vn = vx * nx + vy * ny + vz * nz;
    c.bias = vn < -0.6 ? -e * vn : 0; c.vn = vn;
    // tangents
    let tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, tl = len3(tx, ty, tz);
    if (tl < 1e-5) { if (Math.abs(ny) < 0.9) { tx = -nz; ty = 0; tz = nx; } else { tx = 1; ty = 0; tz = 0; const d = nx; tx -= nx * d; ty -= ny * d; tz -= nz * d; } tl = len3(tx, ty, tz); }
    tx /= tl; ty /= tl; tz /= tl;
    c.tx = tx; c.ty = ty; c.tz = tz; c.sx = ny * tz - nz * ty; c.sy = nz * tx - nx * tz; c.sz = nx * ty - ny * tx;
    let kn = kAlong(a, c.ax, c.ay, c.az, nx, ny, nz), kt = kAlong(a, c.ax, c.ay, c.az, tx, ty, tz), ks = kAlong(a, c.ax, c.ay, c.az, c.sx, c.sy, c.sz);
    if (b) { kn += kAlong(b, c.bx, c.by, c.bz, nx, ny, nz); kt += kAlong(b, c.bx, c.by, c.bz, tx, ty, tz); ks += kAlong(b, c.bx, c.by, c.bz, c.sx, c.sy, c.sz); }
    c.kn = 1 / kn; c.kt = 1 / kt; c.ks = 1 / ks;
    return c;
  }

  wake(p) {
    if (p.touched < 0) { p.touched = this.t; if (this.hitT < 0) { this.hitT = this.t; this.events.push({ t: this.t, k: 'impact', v: len2(this.b.vx, this.b.vz) }); } }
    p.awake = true; p.still = 0;
  }

  sub(dt) {
    const P = this.P, b = this.b, pins = this.pins, G = P.g * dt;
    this.nc = 0;
    // gravity and lane drag
    if (!b.gone) {
      if (b.gutter && b.z < SPEC.deck) {
        const cx = b.gutter * (HALF + LANE.gutter / 2); b.vx += ((cx - b.x) * 60 - b.vx * 8) * dt;
        const fy = R - (b.z > SPEC.kickFrom ? SPEC.channel : SPEC.trough); b.y += (fy - b.y) * Math.min(1, dt * 14);
      } else if (b.z < SPEC.deck && Math.abs(b.x) < HALF + 0.02 && !b.gutter) {
        b.y = R; b.vy = 0;
        const ux = b.vx + b.wz * R, uz = b.vz - b.wx * R, u = len2(ux, uz);
        if (u > 1e-4) { const dv = Math.min(P.deckGrip * G, u / (1 + 1 / P.ballK)), nx = -ux / u, nz = -uz / u, dw = dv / (P.ballK * R); b.vx += nx * dv; b.vz += nz * dv; b.wx -= nz * dw; b.wz += nx * dw; }
      } else {
        b.vy -= G; const fy = floorAt(b.x, b.z) + R;
        if (b.y < fy) { b.y = fy; if (b.vy < 0) b.vy = b.vy < -1 ? -b.vy * 0.2 : 0; if (b.z > SPEC.deck) { b.vx *= 0.97; b.vz *= 0.97; } }
      }
      const lim = SPEC.kick - R;
      if (Math.abs(b.x) > lim) { b.x = Math.sign(b.x) * lim; b.vx *= -0.3; }
      if (b.z > SPEC.pitEnd - 0.25) { b.vz *= 0.9; b.vx *= 0.9; b.wx *= 0.9; b.wz *= 0.9; }
      if (b.z > SPEC.pitEnd - R) { b.z = SPEC.pitEnd - R; b.vz = 0; }
    }
    for (const p of pins) {
      if (!p.awake) continue;
      p.vy -= G;
      if (p.z > SPEC.deck + 0.05 && p.y < 0) { const k = 1 - 3 * dt; p.vx *= k; p.vz *= k; p.wx *= k; p.wy *= k; p.wz *= k; }
      if (this.forced) this.nudge(p, dt);
    }
    if (this.forced) this.lateNudge();

    // ball against pins
    if (!b.gone && !(b.gutter && !b.hit)) {
      for (const p of pins) {
        if (p.out) continue;
        const dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z;
        if (dx * dx + dy * dy + dz * dz > 0.16) continue;
        let best = 0, bi = -1;
        for (let i = 0; i < NS; i++) {
          const ex = p.c[i * 3] - b.x, ey = p.c[i * 3 + 1] - b.y, ez = p.c[i * 3 + 2] - b.z, rr = R + SR[i], d2 = ex * ex + ey * ey + ez * ez;
          if (d2 < rr * rr) { const pen = rr - Math.sqrt(d2); if (pen > best) { best = pen; bi = i; } }
        }
        if (bi < 0) continue;
        let nx = p.c[bi * 3] - b.x, ny = p.c[bi * 3 + 1] - b.y, nz = p.c[bi * 3 + 2] - b.z; const d = len3(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
        if (p.keep === 1) continue;
        const fresh = p.touched < 0;
        this.wake(p); b.hit = true;
        const c = this.contact(p, b, b.x + nx * R, b.y + ny * R, b.z + nz * R, nx, ny, nz, best, P.eBall, P.fBall);
        if (c && c.vn < -2) { this.events.push({ t: this.t, k: 'ball', v: -c.vn, n: p.n }); if (fresh) p.pop = -c.vn * P.lift; }
      }
    }
    // pin against pin
    for (let i = 0; i < pins.length; i++) {
      const A = pins[i]; if (A.out) continue;
      for (let j = i + 1; j < pins.length; j++) {
        const B = pins[j]; if (B.out || (!A.awake && !B.awake)) continue;
        const dx = A.x - B.x, dy = A.y - B.y, dz = A.z - B.z;
        if (dx * dx + dy * dy + dz * dz > 0.25) continue;
        let best = 0, ia = -1, ib = -1, second = 0, ja = -1, jb = -1;
        for (let s = 0; s < NS; s++) {
          const sx = A.c[s * 3], sy = A.c[s * 3 + 1], sz = A.c[s * 3 + 2];
          let bp = 0, bt = -1;
          for (let t = 0; t < NS; t++) {
            const ex = sx - B.c[t * 3], ey = sy - B.c[t * 3 + 1], ez = sz - B.c[t * 3 + 2], rr = SR[s] + SR[t], d2 = ex * ex + ey * ey + ez * ez;
            if (d2 < rr * rr) { const pen = rr - Math.sqrt(d2); if (pen > bp) { bp = pen; bt = t; } }
          }
          if (bt < 0) continue;
          if (bp > best) { if (ia >= 0 && Math.abs(ia - s) > 2) { second = best; ja = ia; jb = ib; } best = bp; ia = s; ib = bt; }
          else if (bp > second && Math.abs(ia - s) > 2) { second = bp; ja = s; jb = bt; }
        }
        if (ia < 0) continue;
        if (A.keep === 1 || B.keep === 1) { this.glance(A.keep === 1 ? A : B, A.keep === 1 ? B : A); continue; }
        this.wake(A); this.wake(B);
        this.pair(A, B, ia, ib, best, true);
        if (ja >= 0 && Math.abs(ja - ia) > 2) this.pair(A, B, ja, jb, second, false);
      }
    }
    // pins against the lane, channels, kickbacks and pit
    for (const p of pins) {
      if (!p.awake || p.out) continue;
      const m = p.m;
      if (p.ay > 0.5) {
        for (let i = 0; i < NB; i++) {
          const lx = BX[i], ly = -CG, lz = BZ[i];
          const px = p.x + m[0] * lx + m[1] * ly + m[2] * lz, py = p.y + m[3] * lx + m[4] * ly + m[5] * lz, pz = p.z + m[6] * lx + m[7] * ly + m[8] * lz;
          const f = floorAt(px, pz);
          if (py < f) this.contact(p, null, px, py, pz, 0, 1, 0, f - py, 0.15, f < -0.2 ? 0.8 : P.fBase);
        }
      }
      for (let i = 0; i < NS; i++) {
        if (i === 1 || i === 3 || i === 5 || i === 7) continue;
        const cx = p.c[i * 3], cy = p.c[i * 3 + 1], cz = p.c[i * 3 + 2], r = SR[i];
        let f = floorAt(cx, cz);
        if (cy - r < f && !(i === 0 && p.ay > 0.8)) {
          const inPit = f < -0.2;
          const c = this.contact(p, null, cx, cy - r, cz, 0, 1, 0, Math.min(f - (cy - r), 0.03), inPit ? 0.1 : P.eFloor, inPit ? 0.8 : P.fFloor);
          if (c && c.vn < -1.5 && !inPit) this.events.push({ t: this.t, k: 'floor', v: -c.vn, n: p.n });
        }
        // edge of the deck beside the channel
        if (f < 0 && f > -0.2 && Math.abs(cx) - r < HALF && cy < 0.0 + r * 0.5 && cy - r < 0) {
          const s = cx > 0 ? 1 : -1, ex = cx - s * HALF, ey = Math.max(cy, 0) , d = len2(ex, ey);
          if (d < r && d > 1e-6 && cy > -r) this.contact(p, null, s * HALF, 0, cz, ex / d, ey / d, 0, r - d, 0.2, P.fFloor);
        }
        if (f < -0.2 && cz - r < SPEC.deck && cy < r && Math.abs(cx) < HALF) {
          const ez = cz - SPEC.deck, ey = Math.max(cy, 0), d = len2(ez, ey);
          if (d < r && d > 1e-6) this.contact(p, null, cx, Math.min(cy, 0), SPEC.deck, 0, ey / d, ez / d, r - d, 0.2, P.fFloor);
        }
        if (cz > SPEC.kickFrom && Math.abs(cx) + r > SPEC.kick && cy < SPEC.kickH) {
          const s = cx > 0 ? 1 : -1, c = this.contact(p, null, s * SPEC.kick, cy, cz, -s, 0, 0, Math.abs(cx) + r - SPEC.kick, P.eWall, P.fWall);
          if (c && c.vn < -1.5) this.events.push({ t: this.t, k: 'wall', v: -c.vn, n: p.n });
        }
        if (cz + r > SPEC.pitEnd) this.contact(p, null, cx, cy, SPEC.pitEnd, 0, 0, -1, cz + r - SPEC.pitEnd, 0.05, 0.6);
        if (cy + r > 0.75 && cz > SPEC.kickFrom) this.contact(p, null, cx, 0.75, cz, 0, -1, 0, cy + r - 0.75, 0.3, 0.3);
      }
    }

    // solve
    const C = this.C, n = this.nc;
    for (let it = 0; it < P.iters; it++) {
      for (let i = 0; i < n; i++) {
        const c = C[i], a = c.a, o = c.b;
        let vx = a.vx + a.wy * c.az - a.wz * c.ay, vy = a.vy + a.wz * c.ax - a.wx * c.az, vz = a.vz + a.wx * c.ay - a.wy * c.ax;
        if (o) { vx -= o.vx + o.wy * c.bz - o.wz * c.by; vy -= o.vy + o.wz * c.bx - o.wx * c.bz; vz -= o.vz + o.wx * c.by - o.wy * c.bx; }
        const vn = vx * c.nx + vy * c.ny + vz * c.nz;
        let j = (c.bias - vn) * c.kn; const j0 = c.jn; c.jn = Math.max(0, j0 + j); j = c.jn - j0;
        if (j !== 0) { const jx = c.nx * j, jy = c.ny * j, jz = c.nz * j; push(a, c.ax, c.ay, c.az, jx, jy, jz); if (o) push(o, c.bx, c.by, c.bz, -jx, -jy, -jz); }
        const lim = c.mu * c.jn; if (lim <= 0) continue;
        vx = a.vx + a.wy * c.az - a.wz * c.ay; vy = a.vy + a.wz * c.ax - a.wx * c.az; vz = a.vz + a.wx * c.ay - a.wy * c.ax;
        if (o) { vx -= o.vx + o.wy * c.bz - o.wz * c.by; vy -= o.vy + o.wz * c.bx - o.wx * c.bz; vz -= o.vz + o.wx * c.by - o.wy * c.bx; }
        let jt = -(vx * c.tx + vy * c.ty + vz * c.tz) * c.kt; const t0 = c.jt; c.jt = cl(t0 + jt, -lim, lim); jt = c.jt - t0;
        let js = -(vx * c.sx + vy * c.sy + vz * c.sz) * c.ks; const s0 = c.js; c.js = cl(s0 + js, -lim, lim); js = c.js - s0;
        const fx = c.tx * jt + c.sx * js, fy = c.ty * jt + c.sy * js, fz = c.tz * jt + c.sz * js;
        push(a, c.ax, c.ay, c.az, fx, fy, fz); if (o) push(o, c.bx, c.by, c.bz, -fx, -fy, -fz);
      }
    }
    // separate overlaps
    for (let i = 0; i < n; i++) {
      const c = C[i]; if (c.pen < 0.0005) continue;
      const k = (c.pen - 0.0005) * (c.b ? 0.5 : 0.35), a = c.a, o = c.b;
      if (o) { const wa = a.im / (a.im + o.im); a.x += c.nx * k * wa; a.y += c.ny * k * wa; a.z += c.nz * k * wa; o.x -= c.nx * k * (1 - wa); o.z -= c.nz * k * (1 - wa); if (!o.ball) o.y -= c.ny * k * (1 - wa); }
      else { a.x += c.nx * k; a.y += c.ny * k; a.z += c.nz * k; }
    }

    // integrate
    if (!b.gone) {
      if (b.z < SPEC.deck && !b.gutter && Math.abs(b.x) < HALF + 0.02) { b.vy = 0; b.y = R; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; spin(b, dt);
      if (!b.gutter && Math.abs(b.x) > HALF + 0.03 && b.z < SPEC.deck) { if (!b.hit) { b.gutter = b.x > 0 ? 1 : -1; this.events.push({ t: this.t, k: 'gutter', v: 1 }); } }
      if (b.z > SPEC.deck && !b.inPit) { b.inPit = true; this.events.push({ t: this.t, k: 'pit', v: 1 }); }
    }
    let moving = 0;
    const late = this.hitT >= 0 ? this.t - this.hitT : 0;
    for (const p of pins) {
      if (!p.awake) continue;
      if (p.pop) { p.vy += p.pop; p.pop = 0; p.popped = true; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; spin(p, dt); orient(p);
      if (p.y < -SPEC.pit - 0.2 || p.z < 10) { p.out = true; p.awake = false; p.down = true; continue; }
      if (!p.down && (p.ay < P.downTilt || p.z > SPEC.deck + 0.02 || Math.abs(p.x) > HALF + 0.02)) { p.down = true; p.fell = this.t; }
      // rolling resistance for pins lying down, growing late so that play settles
      const sp = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz, w2 = p.wx * p.wx + p.wy * p.wy + p.wz * p.wz;
      if (p.down && p.y < 0.12) { const k = 1 - (late > 2 ? 4 : 0.8) * dt; p.wx *= k; p.wy *= k; p.wz *= k; if (late > 2) { p.vx *= k; p.vz *= k; } }
      else if (!p.down && late > 2.2) { const k = 1 - 3 * dt; p.wx *= k; p.wz *= k; p.vx *= k; p.vz *= k; }
      if (sp < 0.004 && w2 < 0.6) { p.still += dt; if (p.still > 0.25 && (p.down ? p.ay < 0.5 : p.ay > 0.995)) { p.awake = false; p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; } }
      else p.still = 0;
      if (p.awake && !(p.z > SPEC.deck + 0.1 && p.y < -0.1) && (sp > 0.02 || w2 > 2 || (!p.down && p.ay < 0.99))) moving++;
    }
    if (this.hitT < 0) { if (b.z > SPEC.deck + 0.25 || this.t - this.deckT > 2) { if (this.forced && pins.some(p => p.keep === -1)) { this.hitT = this.t; } else this.finish(); } }
    else if (late > P.settleMax || (late > P.settleMin && !moving && (this.quiet += dt) > 0.2)) this.finish();
    else if (moving) this.quiet = 0;
  }

  pair(A, B, s, t, pen, loud) {
    const P = this.P; let nx = A.c[s * 3] - B.c[t * 3], ny = A.c[s * 3 + 1] - B.c[t * 3 + 1], nz = A.c[s * 3 + 2] - B.c[t * 3 + 2];
    const d = len3(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
    const c = this.contact(A, B, B.c[t * 3] + nx * SR[t], B.c[t * 3 + 1] + ny * SR[t], B.c[t * 3 + 2] + nz * SR[t], nx, ny, nz, pen, P.ePin, P.fPin);
    if (loud && c && c.vn < -1.2) { this.events.push({ t: this.t, k: 'pin', v: -c.vn, n: A.n }); if (c.vn < -3) { if (A.ay > 0.95 && !A.popped) A.pop = -c.vn * P.lift * 0.6; if (B.ay > 0.95 && !B.popped) B.pop = -c.vn * P.lift * 0.6; } }
  }

  // ---- invisible help for scripted outcomes
  glance(K, O) {
    // a pin that must survive only shivers; the other slides off it
    let nx = O.x - K.x, nz = O.z - K.z; const d = len2(nx, nz) || 1; nx /= d; nz /= d;
    const vn = O.vx * nx + O.vz * nz;
    if (vn < 0 && O.keep !== 1) { O.vx -= 1.3 * vn * nx; O.vz -= 1.3 * vn * nz; }
    if (!K.awake && K.touched < 0) { K.touched = this.t; K.awake = true; K.wx = -nz * 0.9; K.wz = nx * 0.9; }
  }
  nudge(p, dt) {
    if (p.keep === 1) {
      // righting spring
      p.wx += (-p.az * 160 - p.wx * 9) * dt; p.wz += (p.ax * 160 - p.wz * 9) * dt;
      p.vx += ((p.x0 - p.x) * 40 - p.vx * 8) * dt; p.vz += ((p.z0 - p.z) * 40 - p.vz * 8) * dt;
    } else if (p.keep === -1 && !p.down && this.t - p.touched > 0.25) this.tip(p, 30 * dt);
  }
  tip(p, k) {
    let dx = p.x - this.b.x, dz = 0.6; const s = p.n % 2 ? 1 : -1; dx = dx * 2 + s * 0.3; const d = len2(dx, dz); dx /= d; dz /= d;
    p.wx += dz * k; p.wz -= dx * k;
  }
  lateNudge() {
    if (this.hitT < 0) return;
    for (const p of this.pins) {
      if (p.keep !== -1 || p.down) continue;
      const due = this.hitT + 0.35 + (p.n % 5) * 0.09 + (p.n > 6 ? 0.1 : 0);
      if (this.t > due && (!p.awake || p.touched < 0)) { if (p.touched < 0) p.touched = this.t - 0.3; p.awake = true; p.still = 0; this.tip(p, 3.2); p.vy = 0.3; this.events.push({ t: this.t, k: 'pin', v: 1.5, n: p.n }); }
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    for (const p of this.pins) {
      if (p.keep === 1) p.down = false;
      else if (p.keep === -1) { if (!p.down) { p.down = true; p.fell = this.t; } }
      else if (!p.down && p.ay < 0.94) { p.down = true; p.fell = this.t; }
    }
    this.left = this.pins.filter(p => !p.down).map(p => p.n);
  }

  run() { while (!this.done) this.step(); return this; }
}

// ---------------------------------------------------------------- recording
// Runs a whole throw and keeps its motion for playback.
// Frames hold, for the ball then each pin: x, y, z, qx, qy, qz, qw.
export const STRIDE = 7;
export function simulate(launch, pins = ALLPINS, o = {}) {
  const sim = new Sim({ ...o, launch, pins });
  return o.record === false ? summary(sim.run()) : record(sim, o.fps || 120);
}
export function summary(sim) {
  return { left: sim.left, mask: maskOf(sim.left), count: sim.rack.length - sim.left.length, gutter: !!sim.b.gutter && !sim.b.hit, entry: sim.entry, hitT: sim.hitT, dur: sim.t, launch: sim.L };
}
export class Recording {
  constructor(sim, fps = 120) { this.sim = sim; this.fps = fps; this.n = sim.pins.length + 1; this.buf = new Float32Array(this.n * STRIDE * 256); this.len = 0; this.next = 0; this.phase = []; this.cap(); }
  cap() {
    const w = this.n * STRIDE;
    if ((this.len + 1) * w > this.buf.length) { const nb = new Float32Array(this.buf.length * 2); nb.set(this.buf); this.buf = nb; }
    let o = this.len * w; const B = this.buf, put = q => { B[o++] = q.x; B[o++] = q.y; B[o++] = q.z; B[o++] = q.qx; B[o++] = q.qy; B[o++] = q.qz; B[o++] = q.qw; };
    put(this.sim.b); for (const p of this.sim.pins) put(p);
    this.phase.push(this.sim.b.gutter ? 3 : this.sim.b.phase);
    this.len++; this.next = this.len / this.fps;
  }
  // Works for up to `budget` steps. True once complete.
  work(budget = 1e9) {
    const s = this.sim;
    while (!s.done && budget-- > 0) { s.step(); if (s.t >= this.next - 1e-9) this.cap(); }
    if (s.done && !this.res) { this.cap(); this.res = { ...summary(s), rec: this, events: s.events, rack: s.rack, fell: s.pins.map(p => p.fell) }; }
    return !!this.res;
  }
  // Pose of body i (0 ball, 1.. pins) at time t into out[0..6].
  at(i, t, out) {
    const f = cl(t * this.fps, 0, this.len - 1), i0 = Math.floor(f), i1 = Math.min(this.len - 1, i0 + 1), u = f - i0, w = this.n * STRIDE, B = this.buf;
    const a = i0 * w + i * STRIDE, b = i1 * w + i * STRIDE;
    for (let k = 0; k < 3; k++) out[k] = B[a + k] + (B[b + k] - B[a + k]) * u;
    const sg = B[a + 3] * B[b + 3] + B[a + 4] * B[b + 4] + B[a + 5] * B[b + 5] + B[a + 6] * B[b + 6] < 0 ? -1 : 1;
    let l = 0; for (let k = 3; k < 7; k++) { out[k] = B[a + k] + (B[b + k] * sg - B[a + k]) * u; l += out[k] * out[k]; }
    l = 1 / Math.sqrt(l || 1); for (let k = 3; k < 7; k++) out[k] *= l;
    return out;
  }
}
function record(sim, fps) { const r = new Recording(sim, fps); r.work(); return r.res; }
