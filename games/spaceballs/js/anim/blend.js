// Joining motion: transitions that carry momentum across, and layers that borrow part of one take for another.
import { LIB, NB, NAMES, newPose, copy, sample, blendBone, qmul, qinv, qslerp, getBone, setBone } from './rig.js';
import { A } from './tune.js';

// Rotation vector taking b to a (a = r * b), written to out[o..].
function between(a, b, i, out, o) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = -b[i], by = -b[i + 1], bz = -b[i + 2], bw = b[i + 3];
  let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s > 1e-7 ? 2 * Math.atan2(s, w) / s : 2;
  out[o] = x * k; out[o + 1] = y * k; out[o + 2] = z * k;
}

// The head and trunk arrive first and the hands trail a little, as they do on a body.
const LAG = Float32Array.from(NAMES, n => (/^(fa|hand)/.test(n) ? 1.25 : /^(ua|fing)/.test(n) ? 1.12 : /^(head|neck)/.test(n) ? 0.85 : /^(th|sh|ft|toe)/.test(n) ? 0.9 : 1));
const N3 = NB * 3 + 3;

// Inertial transition. At a change the difference between what was shown and what is wanted is remembered, with
// the speed each joint had, and dies away on a critically damped spring while the new motion plays in full.
export class Inertia {
  constructor() { this.x = new Float32Array(N3); this.v = new Float32Array(N3); this.vel = new Float32Array(N3); this.prev = newPose(); this.from = newPose(); this.on = false; this.pending = 0; this.w = 10; this.age = 0; this.seen = false; }
  start(cur, T) { if (!this.seen) return; if (!this.pending) copy(this.from, cur); this.pending = Math.max(0.03, T); }
  stop() { this.on = false; this.pending = 0; }
  clear() { this.on = false; this.pending = 0; this.vel.fill(0); this.seen = false; }
  // Writes the pose to show into `out`.
  apply(out, P, dt) {
    const x = this.x, v = this.v;
    if (this.pending) {
      const T = this.pending; this.pending = 0;
      for (let i = 0; i < NB; i++) between(this.from.q, P.q, i * 4, x, i * 3);
      for (let k = 0; k < 3; k++) x[NB * 3 + k] = this.from.h[k] - P.h[k];
      this.w = A.inertiaK / T;
      for (let o = 0; o < N3; o += 3) {
        let vx = this.vel[o] * A.inertiaCarry, vy = this.vel[o + 1] * A.inertiaCarry, vz = this.vel[o + 2] * A.inertiaCarry;
        const sp = Math.hypot(vx, vy, vz), max = o < NB * 3 ? A.inertiaMaxRadS : A.inertiaMaxMps;
        if (sp > max) { vx *= max / sp; vy *= max / sp; vz *= max / sp; }
        // momentum away from the goal is kept small, so that nothing swings far past
        const d = Math.hypot(x[o], x[o + 1], x[o + 2]);
        if (d > 1e-5) { const along = (vx * x[o] + vy * x[o + 1] + vz * x[o + 2]) / d, cap = d * this.w * 0.5; if (along > cap) { const c = (along - cap) / d; vx -= x[o] * c; vy -= x[o + 1] * c; vz -= x[o + 2] * c; } }
        v[o] = vx; v[o + 1] = vy; v[o + 2] = vz;
      }
      this.on = true; this.age = 0; this.T = T;
    }
    copy(out, P);
    if (this.on) {
      this.age += dt;
      const q = out.q;
      for (let i = 0, o = 0; i <= NB; i++, o += 3) {
        const w = this.w / (i < NB ? LAG[i] : 1), e = Math.exp(-w * dt);
        for (let k = o; k < o + 3; k++) { const j = v[k] + x[k] * w; x[k] = (x[k] + j * dt) * e; v[k] = (v[k] - j * w * dt) * e; }
        if (i === NB) { out.h[0] += x[o]; out.h[1] += x[o + 1]; out.h[2] += x[o + 2]; break; }
        const a = Math.hypot(x[o], x[o + 1], x[o + 2]); if (a < 1e-6) continue;
        const s = Math.sin(a / 2) / a, rx = x[o] * s, ry = x[o + 1] * s, rz = x[o + 2] * s, rw = Math.cos(a / 2), b = i * 4;
        const qx = q[b], qy = q[b + 1], qz = q[b + 2], qw = q[b + 3];
        q[b] = rw * qx + rx * qw + ry * qz - rz * qy; q[b + 1] = rw * qy - rx * qz + ry * qw + rz * qx; q[b + 2] = rw * qz + rx * qy - ry * qx + rz * qw; q[b + 3] = rw * qw - rx * qx - ry * qy - rz * qz;
      }
      if (this.age > this.T * 2.2) this.on = false;
    }
    if (dt > 1e-4) {
      if (this.seen) {
        const k = 1 / dt, vel = this.vel;
        for (let i = 0; i < NB; i++) between(out.q, this.prev.q, i * 4, vel, i * 3);
        for (let k3 = 0; k3 < 3; k3++) vel[NB * 3 + k3] = out.h[k3] - this.prev.h[k3];
        for (let i = 0; i < N3; i++) vel[i] *= k;
      }
      copy(this.prev, out); this.seen = true;
    }
    return out;
  }
}

// ------------------------------------------------------------------ what is known about a take
const mask = f => Float32Array.from(NAMES, f);
export const NECK = mask(b => (b === 'head' || b === 'neck' ? 1 : b === 'chest2' ? 0.6 : b === 'chest' ? 0.3 : 0));

// The mean pose of a take, and the moments its hands strike.
export function about(c) {
  if (c.about) return c.about;
  const Q = LIB.q, mean = newPose(), n = c.n, step = Math.max(1, Math.floor(n / 24));
  mean.q.fill(0); mean.h.fill(0); let cnt = 0;
  const o0 = c.o * NB * 4;
  for (let f = 0; f < n; f += step, cnt++) {
    const o = (c.o + f) * NB * 4;
    for (let i = 0; i < NB * 4; i += 4) { const s = Q[o + i] * Q[o0 + i] + Q[o + i + 1] * Q[o0 + i + 1] + Q[o + i + 2] * Q[o0 + i + 2] + Q[o + i + 3] * Q[o0 + i + 3] < 0 ? -1 : 1; for (let k = 0; k < 4; k++) mean.q[i + k] += Q[o + i + k] * s; }
    for (let k = 0; k < 3; k++) mean.h[k] += LIB.h[(c.o + f) * 3 + k];
  }
  for (let i = 0; i < NB * 4; i += 4) { const l = Math.hypot(mean.q[i], mean.q[i + 1], mean.q[i + 2], mean.q[i + 3]) || 1; for (let k = 0; k < 4; k++) mean.q[i + k] /= l; }
  for (let k = 0; k < 3; k++) mean.h[k] /= cnt;
  // strokes: where the arms stop after moving fastest
  const sp = new Float32Array(n), dt = c.d / Math.max(1, n - 1);
  for (let f = 1; f < n; f++) {
    const a = (c.o + f - 1) * NB * 4, b = a + NB * 4; let s = 0;
    for (const j of [7, 8, 13, 14]) { const i = j * 4, d = Math.abs(Q[a + i] * Q[b + i] + Q[a + i + 1] * Q[b + i + 1] + Q[a + i + 2] * Q[b + i + 2] + Q[a + i + 3] * Q[b + i + 3]); s += Math.sqrt(Math.max(0, 2 - 2 * d)); }
    sp[f] = s / dt;
  }
  const sm = sp.map((_, i) => (sp[Math.max(0, i - 1)] + sp[i] * 2 + sp[Math.min(n - 1, i + 1)]) / 4);
  let avg = 0; for (const s of sm) avg += s / n;
  const strokes = [], gap = Math.max(2, Math.round(0.35 / dt));
  for (let f = 2; f < n - 2; f++) {
    if (sm[f] < Math.max(avg * 1.3, 0.8)) continue;
    let top = true; for (let g = Math.max(0, f - gap); g <= Math.min(n - 1, f + gap); g++) if (sm[g] > sm[f] || (sm[g] === sm[f] && g < f)) { top = false; break; }
    if (!top) continue;
    let e = f; while (e < n - 1 && e - f < gap && sm[e] > sm[f] * 0.5) e++;
    strokes.push(e * dt);
  }
  return (c.about = { mean, strokes, first: sample(c, 0, newPose()) });
}

// Adds how far `S` strays from `R` onto `P`.
const _d = [0, 0, 0, 1], _e = [0, 0, 0, 1], _f = [0, 0, 0, 1], ID = [0, 0, 0, 1];
export function add(P, S, R, w, m) {
  if (w <= 0.001) return P;
  for (let i = 0; i < NB; i++) {
    const k = m ? w * m[i] : w; if (k <= 0.001) continue;
    const o = i * 4;
    for (let c = 0; c < 4; c++) { _d[c] = R.q[o + c]; _e[c] = S.q[o + c]; }
    qmul(_e, qinv(_d, _d), _f);
    if (Math.abs(k - 1) > 0.001) { if (_f[3] < 0) for (let c = 0; c < 4; c++) _f[c] = -_f[c]; const l = Math.hypot(_f[0] * k, _f[1] * k, _f[2] * k, 1 + (_f[3] - 1) * k) || 1; _f[0] *= k / l; _f[1] *= k / l; _f[2] *= k / l; _f[3] = (1 + (_f[3] - 1) * k) / l; }
    for (let c = 0; c < 4; c++) _e[c] = P.q[o + c];
    qmul(_f, _e, _d); for (let c = 0; c < 4; c++) P.q[o + c] = _d[c];
  }
  if (!m) for (let k = 0; k < 3; k++) P.h[k] += (S.h[k] - R.h[k]) * w;
  return P;
}

// Lays the upper body of take S over P, whose hips may be tilted or turned differently (a standing speaker's
// arms and trunk on a seated body). `keep` is how much of P's own carriage of the trunk survives.
const _s = [0, 0, 0, 1];
const chestOf = Q => qmul(qmul(qmul(getBone(Q, 0), getBone(Q, 1)), getBone(Q, 2)), getBone(Q, 3));
export function graft(P, S, w, { keep = 0.5, arms = 1, L = 1, R = 1, head = 1, mean = null, chest = false } = {}) {
  if (w <= 0.001) return P;
  // the trunk's attitude in model space
  const hp = getBone(P, 0), hs = getBone(S, 0);
  let wp = qmul(hp, getBone(P, 1)), ws = qmul(hs, getBone(S, 1));
  if (mean) { // carry over the motion, and only part of the stance
    const wm = qmul(getBone(mean, 0), getBone(mean, 1));
    if (!chest) ws = qmul(qslerp(ID, qmul(wp, qinv(wm)), keep), ws);
    // a seated back is curved where a standing one is straight: match the carriage of the chest
    if (chest) ws = qmul(qslerp(ID, qmul(chestOf(P), qinv(chestOf(mean))), keep), ws);
  } else ws = qslerp(ws, wp, keep);
  qslerp(wp, ws, w, _s);
  setBone(P, 1, qmul(qinv(hp), _s));
  for (let i = 2; i < 18; i++) {
    const k = w * (i < 4 ? 1 : i < 6 ? head : arms * (i < 12 ? L : R));
    if (k > 0.001) blendBone(P.q, S.q, i, Math.min(1, k));
  }
  return P;
}

// A clock for a speaking take that hurries or waits a little so that its strokes land on the stresses of the line.
export class Phrasing {
  constructor() { this.c = null; this.t = 0; this.rate = 1; }
  begin(c, off, beats, now = 0) {
    this.c = c; this.t = off; this.rate = 1;
    const S = about(c).strokes; if (!S.length || !beats?.length) return;
    let b = null; for (const x of beats) if (x.t > now + 0.15 && (!b || x.k > b.k + 0.25) && x.t < now + 2.5) b = x;
    if (!b) return;
    const lead = b.t - now, want = ((off % c.d) + c.d) % c.d;
    let best = S[0]; for (const s of S) if (Math.abs(s - lead - want) < Math.abs(best - lead - want)) best = s;
    this.t = best - lead + c.d;
  }
  step(dt, beats, now) {
    const c = this.c; if (!c) return 0;
    let want = 1;
    if (beats?.length) {
      const S = about(c).strokes; let b = null;
      for (const x of beats) if (x.t > now + 0.1) { b = x; break; }
      if (b && S.length && b.t - now < 1.2) {
        const u = ((this.t % c.d) + c.d) % c.d, lead = b.t - now; let near = Infinity;
        for (const s of S) { const d = ((s - u) % c.d + c.d) % c.d; if (d > 0.05 && Math.abs(d - lead) < Math.abs(near - lead)) near = d; }
        if (Math.abs(near - lead) < 0.5) want = Math.min(1 + A.phraseK, Math.max(1 - A.phraseK, near / lead));
      }
    }
    this.rate += (want - this.rate) * (1 - Math.exp(-8 * dt));
    this.t += dt * this.rate; return this.t;
  }
}
