// Simulated tentacle chains. Pure JS, no three.js.
//
// Every arm is a row of nodes in world space. A target shape, built in body space from the current
// mix of poses, pulls on the nodes through springs that soften toward the tip, so motion starts at
// the root and follows through. Length and bend limits keep the arm whole.
import { TUNE } from './tuning.js';

export const MODES = ['swim', 'open', 'attack', 'crawl', 'dead'];
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export function rng(seed) { let s = (Math.floor(seed * 7919) ^ 0x9e3779b9) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Per pose: spring rate at root and tip (rad/s), damping ratio, gravity (m/s2), drag.
const FEEL = {
  swim:   [22, 9, 0.7, 0.5, 3.0],
  open:   [20, 8, 0.6, 0.3, 2.5],
  attack: [26, 13, 0.6, 0.2, 2.5],
  crawl:  [20, 14, 0.8, 0.5, 4.0],
  dead:   [4, 2.2, 1.0, 14, 2.0],
};

// Attack rhythm: draw back slowly, strike fast, recover. Returns -1 (coiled) .. 1 (extended).
export function lash(t, period = TUNE.lashPeriodSec) {
  const u = ((t / period) % 1 + 1) % 1, w = TUNE.lashWindup;
  if (u < w) return -smooth(0, w, u);
  if (u < w + 0.12) return -1 + 2 * smooth(w, w + 0.12, u);
  if (u < w + 0.25) return 1;
  return 1 - smooth(w + 0.25, 1, u);
}

/**
 * arms: [{root:[x,y,z], dir:[x,y,z], len, radius}] in body space.
 */
export class Chains {
  constructor(arms, nodes = 16, seed = 1) {
    this.n = nodes; this.arms = arms.map((a, i) => {
      const r = rng(seed * 31 + i * 7.3 + 1), [x, y] = a.dir, l = Math.hypot(x, y) || 1;
      return { ...a, i, seg: a.len / (nodes - 1), rx: x / l, ry: y / l, ph: r() * TAU, j1: r(), j2: r(), j3: r(), delay: r() * TUNE.staggerSec, striker: a.striker ?? i % 3 === 0, w: [1, 0, 0, 0, 0], foot: null, step: 0, from: [0, 0, 0], to: [0, 0, 0] };
    });
    const N = this.arms.length * nodes * 3;
    this.p = new Float32Array(N); this.v = new Float32Array(N); this.tgt = new Float32Array(N); this.loc = new Float32Array(nodes * 3);
    this.mode = 0; this.prevMode = 0; this.since = 10; this.time = seed * 1.37; this.acc = 0; this.ready = false;
    this.M = new Float32Array(16); this.last = [0, 0, 0]; this.vel = [0, 0, 0]; this.scale = 1;
    this.floor = -Infinity;   // world height nothing sinks below
    this.ground = null;       // (x, y, z) -> height of the surface under a point, for crawling
    this.reach = null;        // world point attacks aim at
    this.speed = 1;
    this.scan = 0;            // 0..1: searching, with some arms probing ahead and the rest fanned out
    this.wall = -Infinity;    // world z nothing comes in front of (a window)
    this.keep = 1;            // scale on the distance kept from the camera
    // crawlers stand on a few legs; the other arms trail
    const legs = this.arms.filter(a => !a.inner);
    this.arms.forEach(a => { a.leg = !a.inner; });
    legs.forEach((a, i) => { a.probe = i % 2 === 0; });
    for (const side of [1, -1]) {
      const L = legs.filter(a => (Math.abs(a.rx) < 0.25 ? (a.i % 2 ? 1 : -1) : Math.sign(a.rx)) === side).sort((p, q) => q.ry - p.ry);
      L.forEach((a, i) => { a.side = side; a.slot = L.length > 1 ? i / (L.length - 1) : 0.5; a.rank = i; });
    }
    this.cam = null;          // {x, y, z} the arms keep away from
  }

  setMode(m, snap = false) {
    const i = Math.max(0, MODES.indexOf(m));
    if (i !== this.mode) { this.prevMode = this.mode; this.mode = i; this.since = 0; }
    if (snap) { for (const a of this.arms) { a.w.fill(0); a.w[i] = 1; a.foot = null; } this.since = 10; }
  }

  // ---------------------------------------------------------------- target shapes (body space)
  shape(a, mode, out) {
    const n = this.n, t = this.time, [x0, y0, z0] = a.root, [dx0, dy0, dz0] = a.dir;
    const rx = a.rx, ry = a.ry, sx = -ry, sy = rx, seg = a.seg, sp = clamp(this.speed, 0.3, 2);
    let x = x0, y = y0, z = z0; out[0] = x; out[1] = y; out[2] = z;
    const amp = 0.6 + 0.4 * Math.min(sp, 1.5);
    const L = mode === 2 ? lash(t + a.j1 * 3, TUNE.lashPeriodSec * (0.8 + 0.5 * a.j2)) : 0;
    for (let k = 1; k < n; k++) {
      const u = k / (n - 1);
      const w1 = Math.sin(u * TAU * TUNE.waveLen - t * TAU * TUNE.waveHz + a.ph), w2 = Math.sin(u * TAU * 0.8 - t * TAU * TUNE.waveHz * 0.73 + a.ph * 1.7);
      let o, s, f; // outward, sideways, forward components of the heading
      if (mode === 0) {
        // a trailing bundle that opens a little, then streams back under a travelling wave
        const g = 0.2 + 0.8 * u;
        o = (0.5 + 0.5 * a.j1) * Math.exp(-u * 4.5) - 0.02 + w1 * 0.36 * g * amp;
        s = w2 * 0.32 * g * amp; f = -1;
        if (this.scan > 0.01) {
          // Searching: probes reach out and ahead in slow, feeling curves; the rest fan wide behind.
          const probe = a.probe, sl = Math.sin(u * 4 - t * 1.1 + a.ph), sl2 = Math.sin(u * 3 - t * 0.8 + a.ph * 2.3);
          let th, s2;
          if (probe) { th = -0.3 + (1.2 + 0.4 * a.j2) * smooth(0.05, 0.5, u) - 0.5 * smooth(0.6, 1, u) * a.j3 + sl * 0.3 * u; s2 = sl2 * 0.35 * u + (a.j1 - 0.5) * 0.4; }
          else { th = -1.2 + (0.5 + 0.6 * a.j2) * smooth(0, 0.5, u) + sl * 0.25 * u; s2 = sl2 * 0.3 * u; }
          const q = this.scan, l0 = Math.hypot(o, f);
          o = lerp(o / l0, Math.cos(th), q); f = lerp(f / l0, Math.sin(th), q); s = lerp(s / l0, s2, q);
        }
      } else if (mode === 1) {
        // a crown: long, nearly straight rays out to the sides, tips hooking in
        const th = -0.6 + (0.7 + a.j2 * 0.4) * smooth(0, 0.3, u) + (0.2 + 0.8 * a.j3 * a.j3) * smooth(0.65, 1, u) + w1 * 0.1 * u;
        o = Math.cos(th); f = Math.sin(th); s = (a.j3 - 0.5) * 0.35 * Math.sin(u * 3.1) + w2 * 0.12 * u;
      } else if (mode === 2) {
        if (a.striker) {
          // coiled wide when drawing back, thrown forward and inward on the strike
          const e = L * 0.5 + 0.5;
          const th = -0.4 + 1.1 * smooth(0, 0.3, u) + (0.2 + 0.9 * e) * smooth(0.25, 0.75, u) + (1 - e) * 1.1 * smooth(0.55, 1, u) + w1 * 0.1;
          o = Math.cos(th); f = Math.sin(th); s = (a.j3 - 0.5) * 0.5 + w2 * 0.15 * u;
        } else {
          const th = -0.8 + (0.6 + a.j2 * 0.6) * smooth(0, 0.5, u) + 0.8 * smooth(0.6, 1, u) + w1 * 0.3 * u;
          o = Math.cos(th); f = Math.sin(th) - 0.2; s = w2 * 0.35 * u;
        }
      } else if (mode === 3) {
        // arms that carry no weight trail low behind
        o = 0.9 * Math.exp(-u * 3) + 0.15; f = -1; s = w2 * 0.3 * u + (a.j3 - 0.5) * 0.5;
      } else {
        o = 0.7 * (1 - u) + 0.25; s = (a.j1 - 0.5) * 0.6 + Math.sin(u * 7 + a.ph) * 0.9; f = -0.8;
      }
      let dx = rx * o + sx * s, dy = ry * o + sy * s, dz = f;
      if (mode === 0) dy -= 0.12 * u * (0.5 + a.j2);
      if (mode === 4) dy -= 1.6 * u;
      if (mode === 3) { dx = rx * o + sx * s; dy = 0.3 * Math.exp(-u * 5) - 0.9 * smooth(0.05, 0.4, u) * (1 - smooth(0.5, 0.8, u)) + w1 * 0.08; }
      // leave the socket along its own axis
      const b = smooth(0, 0.22, u); const l = Math.hypot(dx, dy, dz) || 1;
      dx = dx0 + (dx / l - dx0) * b; dy = dy0 + (dy / l - dy0) * b; dz = dz0 + (dz / l - dz0) * b;
      const l2 = seg / (Math.hypot(dx, dy, dz) || 1);
      x += dx * l2; y += dy * l2; z += dz * l2; out[k * 3] = x; out[k * 3 + 1] = y; out[k * 3 + 2] = z;
    }
    return out;
  }

  // ---------------------------------------------------------------- world helpers
  toWorld(x, y, z, o, i) { const m = this.M; o[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; o[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; o[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
  toLocal(x, y, z, o, i) {
    const m = this.M, s2 = this.scale * this.scale; x -= m[12]; y -= m[13]; z -= m[14];
    o[i] = (m[0] * x + m[1] * y + m[2] * z) / s2; o[i + 1] = (m[4] * x + m[5] * y + m[6] * z) / s2; o[i + 2] = (m[8] * x + m[9] * y + m[10] * z) / s2;
  }
  floorAt(x, y, z) { const g = this.ground ? this.ground(x, y, z) : -Infinity; return Math.max(this.floor, g); }

  // Where a crawling foot wants to stand.
  home(a, o) {
    // feet fan out to either side, from beside the face to well behind, leaving the face and the cut in view
    const ang = lerp(0.45, -1.25, a.slot) + (a.j2 - 0.5) * 0.3, r = 3.0 + 1.6 * a.j1 + (a.rank % 2) * 0.7;
    const lx = a.side * Math.cos(ang) * r, lz = Math.sin(ang) * r - 0.8;
    this.toWorld(lx, -2.4, lz, o, 0);
    const g = this.floorAt(o[0], this.M[13], o[2]);
    if (g > -Infinity && g > o[1] - 4 * this.scale) o[1] = g + a.radius * 0.4 * this.scale;
    return o;
  }

  crawl(a, out, dt) {
    if (!a.leg) return this.shape(a, 3, out);
    const h = this.home(a, _h), S = this.scale;
    if (!a.foot) { a.foot = [h[0], h[1], h[2]]; a.step = 0; }
    const d = Math.hypot(h[0] - a.foot[0], h[1] - a.foot[1], h[2] - a.foot[2]);
    if (!a.step && d > (0.9 + a.j3 * 0.8) * S) {
      // only some feet move at once
      let moving = 0; for (const b of this.arms) if (b.step) moving++;
      if (moving < this.arms.length / 3 || d > 3 * S) {
        for (let i = 0; i < 3; i++) { a.from[i] = a.foot[i]; a.to[i] = h[i] + (i === 1 ? 0 : this.vel[i] * 0.25); }
        a.step = 1e-4;
      }
    }
    let lift = 0;
    if (a.step) {
      a.step = Math.min(1, a.step + dt / (0.32 + a.j2 * 0.15)); const e = smooth(0, 1, a.step);
      for (let i = 0; i < 3; i++) a.foot[i] = a.from[i] + (a.to[i] - a.from[i]) * e;
      lift = Math.sin(a.step * Math.PI) * 0.7 * S; if (a.step >= 1) a.step = 0;
    }
    // an arch from the socket up and over to the foot, in world space
    this.toWorld(a.root[0], a.root[1], a.root[2], _r, 0);
    const fx = a.foot[0], fy = a.foot[1] + lift, fz = a.foot[2];
    // the foremost legs arch highest; those behind stay low
    const up = lerp(2.3, 0.5, a.slot) * (0.7 + 0.6 * a.j2) * S, sway = Math.sin(this.time * 1.3 + a.ph) * 0.15 * S;
    const c1x = _r[0] + (fx - _r[0]) * 0.2, c1y = _r[1] + up, c1z = _r[2] + (fz - _r[2]) * 0.2 + sway;
    const c2x = fx + (fx - _r[0]) * (0.05 + 0.2 * a.j3), c2y = Math.max(_r[1], fy) + up * 0.7, c2z = fz + (fz - _r[2]) * 0.15;
    const n = this.n, M = 24; let L = 0;
    for (let k = 0; k <= M; k++) {
      const u = k / M, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u, i = k * 3;
      _c[i] = b0 * _r[0] + b1 * c1x + b2 * c2x + b3 * fx; _c[i + 1] = b0 * _r[1] + b1 * c1y + b2 * c2y + b3 * fy; _c[i + 2] = b0 * _r[2] + b1 * c1z + b2 * c2z + b3 * fz;
      if (k) L += Math.hypot(_c[i] - _c[i - 3], _c[i + 1] - _c[i - 2], _c[i + 2] - _c[i - 1]); _l[k] = L;
    }
    // links telescope so the arch spans exactly to the foot
    a.arch = clamp(L / S / (n - 1), a.seg * 0.45, a.seg * 1.5);
    const span = a.arch * S * (n - 1);
    for (let k = 0, j = 1; k < n; k++) {
      const d = Math.min(L, span * k / (n - 1)); while (j < M && _l[j] < d) j++;
      const f = clamp((d - _l[j - 1]) / (_l[j] - _l[j - 1] || 1), 0, 1), i = j * 3;
      this.toLocal(lerp(_c[i - 3], _c[i], f), lerp(_c[i - 2], _c[i + 1], f), lerp(_c[i - 1], _c[i + 2], f), out, k * 3);
    }
    return out;
  }

  // Limp arms fall straight down in the world, however the body lies, and spill out over the floor.
  slump(a, out) {
    const n = this.n, S = this.scale, seg = a.seg * S;
    this.toWorld(a.root[0], a.root[1], a.root[2], _r, 0); this.toWorld(a.root[0] + a.dir[0], a.root[1] + a.dir[1], a.root[2] + a.dir[2], _h, 0);
    let hx = _h[0] - _r[0], hz = _h[2] - _r[2], hl = Math.hypot(hx, hz);
    if (hl < 0.2 * S) { hx = Math.cos(a.ph); hz = Math.sin(a.ph); hl = 1; }
    let ang = Math.atan2(hz / hl, hx / hl) + (a.j1 - 0.5) * 0.8, x = _r[0], y = _r[1], z = _r[2];
    const fl = this.floorAt(x, this.M[13], z) + a.radius * S * 0.6, curl = (a.j2 - 0.5) * 5 / n;
    out[0] = a.root[0]; out[1] = a.root[1]; out[2] = a.root[2];
    for (let k = 1; k < n; k++) {
      const u = k / (n - 1), drop = Math.min(seg * lerp(0.55, 0.92, smooth(0, 0.3, u)), Math.max(0, y - fl)), run = Math.sqrt(Math.max(0, seg * seg - drop * drop));
      ang += curl * (drop < seg * 0.5 ? 1 : 0.2) + Math.sin(u * 6 + a.ph) * 1.5 / n;
      x += Math.cos(ang) * run; z += Math.sin(ang) * run; y -= drop;
      this.toLocal(x, y, z, out, k * 3);
    }
    return out;
  }

  target(a, dt) {
    const n = this.n, o = a.i * n * 3, T = this.tgt; let tot = 0;
    T.fill(0, o, o + n * 3);
    for (let m = 0; m < 5; m++) {
      const w = a.w[m]; if (w < 0.01) continue; tot += w;
      const L = m === 3 ? this.crawl(a, this.loc, dt) : m === 4 ? this.slump(a, this.loc) : this.shape(a, m, this.loc);
      for (let k = 0; k < n * 3; k += 3) { this.toWorld(L[k], L[k + 1], L[k + 2], _w, 0); T[o + k] += _w[0] * w; T[o + k + 1] += _w[1] * w; T[o + k + 2] += _w[2] * w; }
    }
    if (a.w[3] < 0.01) a.foot = null;
    for (let k = 0; k < n * 3; k++) T[o + k] /= tot || 1;
    // attacks lean toward what they are after
    if (this.reach && a.striker && a.w[2] > 0.05) {
      const e = o + (n - 1) * 3, R = this.reach, pull = a.w[2] * 0.45 * Math.max(0, lash(this.time + a.j1 * 3, TUNE.lashPeriodSec * (0.8 + 0.5 * a.j2)));
      const ex = R[0] - T[e], ey = R[1] - T[e + 1], ez = R[2] - T[e + 2];
      for (let k = 1; k < n; k++) { const u = (k / (n - 1)) ** 2 * pull; T[o + k * 3] += ex * u; T[o + k * 3 + 1] += ey * u; T[o + k * 3 + 2] += ez * u; }
    }
  }

  setMatrix(m) {
    this.M.set(m); this.scale = Math.hypot(m[0], m[1], m[2]) || 1;
  }

  reset(m) {
    if (m) this.setMatrix(m);
    this.setMode(MODES[this.mode], true);
    for (const a of this.arms) this.target(a, 0);
    this.p.set(this.tgt); this.v.fill(0);
    this.last[0] = this.M[12]; this.last[1] = this.M[13]; this.last[2] = this.M[14]; this.vel.fill(0);
    this.ready = true; this.acc = 0;
    // let the springs find their balance, and the dead fall
    const pre = this.mode === 4 ? 90 : Math.round(TUNE.settleSec * 30);
    for (let i = 0; i < pre; i++) this.step(1 / 30, 0, 0, 0);
  }

  /** Advance. m: body-to-world matrix elements. */
  update(dt, m) {
    this.setMatrix(m);
    if (!this.ready) { this.reset(); return; }
    const dx = m[12] - this.last[0], dy = m[13] - this.last[1], dz = m[14] - this.last[2], d = Math.hypot(dx, dy, dz);
    if (d > Math.max(TUNE.teleportM * this.scale, 120 * dt)) { this.reset(); return; }
    if (!(dt > 0)) return;
    this.last[0] = m[12]; this.last[1] = m[13]; this.last[2] = m[14];
    const kv = 1 - Math.exp(-10 * dt);
    this.vel[0] += (dx / dt - this.vel[0]) * kv; this.vel[1] += (dy / dt - this.vel[1]) * kv; this.vel[2] += (dz / dt - this.vel[2]) * kv;
    // carry most of the motion along; what is left becomes lag
    const sp = d / dt, lag = Math.min(sp * (1 - TUNE.inherit), TUNE.maxLagMps * 0.3 * this.scale);
    const carry = d > 1e-9 ? 1 - (lag * dt) / d : 0;
    const steps = clamp(Math.round(dt / TUNE.stepSec), 1, TUNE.maxSteps), h = Math.min(dt, TUNE.stepSec * TUNE.maxSteps * 2.5) / steps;
    const c = this.mode === 4 ? 0 : this.mode === 3 ? carry * 0.3 : carry;
    for (let i = 0; i < steps; i++) this.step(h, dx * c / steps, dy * c / steps, dz * c / steps);
  }

  step(h, cx, cy, cz) {
    const dead = this.mode === 4;
    this.since += h;
    this.time += h * (0.5 + 0.5 * clamp(this.speed, 0, 2.5)) * (this.mode === 2 ? 1.3 : 1);
    const rate = 1 - Math.exp(-(dead ? TUNE.blendDeadPerSec : TUNE.blendPerSec) * h);
    const n = this.n, P = this.p, V = this.v, T = this.tgt, S = this.scale, cam = this.cam, keepR = TUNE.camKeepM * Math.max(S, 0.8) * this.keep, keep2 = keepR * keepR;
    for (const a of this.arms) {
      if (this.since >= a.delay * (dead ? 0.3 : 1)) for (let m = 0; m < 5; m++) a.w[m] += ((m === this.mode ? 1 : 0) - a.w[m]) * rate;
      let k0 = 0, k1 = 0, z = 0, g = 0, dr = 0, tot = 0;
      for (let m = 0; m < 5; m++) { const w = a.w[m]; if (w < 0.01) continue; const F = FEEL[MODES[m]]; k0 += F[0] * w; k1 += F[1] * w; z += F[2] * w; g += F[3] * w; dr += F[4] * w; tot += w; }
      k0 /= tot; k1 /= tot; z /= tot; g = g / tot * S; dr /= tot;
      this.target(a, h);
      const o = a.i * n * 3, drag = Math.exp(-dr * h * 0.3);
      const seg = (a.arch ? a.seg + (a.arch - a.seg) * a.w[3] : a.seg) * S, limp = a.w[4], pin = a.w[3];
      P[o] = T[o]; P[o + 1] = T[o + 1]; P[o + 2] = T[o + 2];
      const fl0 = this.floor + a.radius * S * 0.6, useG = this.ground && (limp > 0.3 || pin > 0.3);
      let px = 0, py = 0, pz = 0;
      for (let k = 1; k < n; k++) {
        const i = o + k * 3, j = i - 3, u = k / (n - 1), w = k0 + (k1 - k0) * Math.sqrt(u), K = w * w, C = 2 * z * w;
        const ox = P[i] + cx, oy = P[i + 1] + cy, oz = P[i + 2] + cz;
        // The goal leans on where the parent really is, so the arm keeps its shape while it lags.
        let gx = T[i] - T[j], gy = T[i + 1] - T[j + 1], gz = T[i + 2] - T[j + 2]; const gl = seg / (Math.hypot(gx, gy, gz) || 1); gx *= gl; gy *= gl; gz *= gl;
        const abs = 0.7 + 0.3 * pin;
        const tx = lerp(P[j] + gx, T[i], abs), ty = lerp(P[j + 1] + gy, T[i + 1], abs), tz = lerp(P[j + 2] + gz, T[i + 2], abs);
        const inv = 1 / (1 + C * h + K * h * h);
        const vx = (V[i] * drag + K * (tx - ox) * h) * inv, vy = (V[i + 1] * drag + (K * (ty - oy) - g) * h) * inv, vz = (V[i + 2] * drag + K * (tz - oz) * h) * inv;
        let x = ox + vx * h - P[j], y = oy + vy * h - P[j + 1], zz = oz + vz * h - P[j + 2], d = Math.hypot(x, y, zz);
        if (d < 1e-6) { x = gx; y = gy; zz = gz; d = seg; }
        x /= d; y /= d; zz /= d;
        // muscle tone: ease the heading back toward the intended one
        const tone = (1 - limp) * (1 - Math.exp(-h * (10 - 6 * u)));
        x += (gx / seg - x) * tone; y += (gy / seg - y) * tone; zz += (gz / seg - zz) * tone; d = Math.hypot(x, y, zz) || 1; x /= d; y /= d; zz /= d;
        if (k > 1) { // limit the bend at each joint
          const c = x * px + y * py + zz * pz, lim = 0.75 - 0.45 * limp;
          if (c < lim) { const f = (lim - c) / (1 - c + 1e-6); x += (px - x) * f; y += (py - y) * f; zz += (pz - zz) * f; d = Math.hypot(x, y, zz) || 1; x /= d; y /= d; zz /= d; }
        }
        if (cam && limp < 0.5) { // never into the lens
          const ex = P[j] + x * seg - cam.x, ey = P[j + 1] + y * seg - cam.y, ez = P[j + 2] + zz * seg - cam.z, e2 = ex * ex + ey * ey + ez * ez;
          if (e2 < keep2) { const e = Math.sqrt(e2) || 1, f = (1 - e / keepR) * 3 / e; x += ex * f; y += ey * f; zz += ez * f; d = Math.hypot(x, y, zz) || 1; x /= d; y /= d; zz /= d; }
        }
        let nx = P[j] + x * seg, ny = P[j + 1] + y * seg, nz = P[j + 2] + zz * seg, hit = false;
        if (nz < this.wall) { // slide along the glass
          nz = Math.max(this.wall, P[j + 2] - seg); const dz = nz - P[j + 2], hl = Math.sqrt(Math.max(0, seg * seg - dz * dz)), hd = Math.hypot(x, y) || 1;
          nx = P[j] + x / hd * hl; ny = P[j + 1] + y / hd * hl;
        }
        const fl = useG ? Math.max(fl0, this.floorAt(nx, this.M[13], nz) + a.radius * S * 0.6) : fl0;
        if (ny < fl) {
          ny = fl; hit = true; const dy = ny - P[j + 1], hl = Math.sqrt(Math.max(0, seg * seg - dy * dy)), hd = Math.hypot(x, zz) || 1;
          nx = P[j] + x / hd * hl; nz = P[j + 2] + zz / hd * hl;
        }
        P[i] = nx; P[i + 1] = ny; P[i + 2] = nz;
        const keep = hit ? 0.7 : 0.97;
        V[i] = (nx - ox) / h * keep; V[i + 1] = hit ? 0 : (ny - oy) / h * keep; V[i + 2] = (nz - oz) / h * keep;
        px = (nx - P[j]) / seg; py = (ny - P[j + 1]) / seg; pz = (nz - P[j + 2]) / seg;
      }
      if (pin > 0.5 && a.foot) this.pinFoot(a, seg);
    }
  }

  pinFoot(a, seg) {
    const n = this.n, P = this.p, o = a.i * n * 3, e = o + (n - 1) * 3;
    for (let it = 0; it < 2; it++) {
      P[e] = this.tgt[e]; P[e + 1] = this.tgt[e + 1]; P[e + 2] = this.tgt[e + 2];
      for (let k = n - 2; k > 0; k--) limit(P, o + k * 3 + 3, o + k * 3, seg, 0.7);
      for (let k = 1; k < n; k++) limit(P, o + k * 3 - 3, o + k * 3, seg, 1);
    }
  }

  /** Nodes of arm i in body space. */
  local(i, out) { const o = i * this.n * 3; for (let k = 0; k < this.n * 3; k += 3) this.toLocal(this.p[o + k], this.p[o + k + 1], this.p[o + k + 2], out, k); return out; }
}

const _c = new Float32Array(75), _l = new Float32Array(25), _h = [0, 0, 0], _r = [0, 0, 0], _w = [0, 0, 0];
function limit(P, a, b, seg, k) {
  const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.hypot(x, y, z);
  if (d < 1e-7) { P[b + 2] = P[a + 2] - seg; return; }
  const f = (seg - d) / d * k; P[b] += x * f; P[b + 1] += y * f; P[b + 2] += z * f;
}
