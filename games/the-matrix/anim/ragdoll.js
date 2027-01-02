// Position-based ragdoll. Particles live in world space; bone rotations are rebuilt from them.
import { B, NB, PAR, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { qmul, qmulinv, qinvmul, qrot, qalign, qfromto, qslerp, clamp } from './math.js';
import { TUNE } from './tuning.js';

// particle -> bone whose joint it follows (head top is synthetic)
const J = ['hips', 'upperChest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PEL = 0, CHE = 1, NEC = 2, HED = 3, SL = 4, EL = 5, HL = 6, SR = 7, ER = 8, HR = 9, TL = 10, KL = 11, FL = 12, TR = 13, KR = 14, FR = 15, TOP = 16;
const N = 17;
const RAD = [0.12, 0.13, 0.08, 0.1, 0.07, 0.05, 0.04, 0.07, 0.05, 0.04, 0.09, 0.06, 0.06, 0.09, 0.06, 0.06, 0.09];
const MASS = [3, 3, 1.5, 1.2, 1.2, 0.7, 0.5, 1.2, 0.7, 0.5, 2, 1.2, 0.8, 2, 1.2, 0.8, 1];
const RIGID = [[PEL, TL], [PEL, TR], [TL, TR], [CHE, NEC], [CHE, SL], [CHE, SR], [SL, SR], [NEC, SL], [NEC, SR]];
const LINKS = [[SL, EL], [EL, HL], [SR, ER], [ER, HR], [TL, KL], [KL, FL], [TR, KR], [KR, FR], [NEC, HED], [HED, TOP]];
const SPINES = [[PEL, CHE], [TL, CHE], [TR, CHE], [PEL, SL], [PEL, SR], [TL, SL], [TR, SR], [TL, SR], [TR, SL]];

const WALLS = [PEL, CHE, TOP];
const JB = J.map(n => B[n] * 3);
const SIDE = ['L', 'R'].map(s => ['shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'].map(n => B[n + s]));
const _q = new Float64Array(4), _q2 = new Float64Array(4), _v = new Float64Array(3), _w = [0, 0, 0];

export class Ragdoll {
  constructor(sk, scale) {
    this.sk = sk; this.k = scale;
    this.x = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.v = new Float32Array(N * 3);
    this.ref = new Float32Array(N * 3);       // animated targets (world)
    this.q0 = new Float32Array(NB * 4);       // world rotations at capture
    this.l0 = new Float32Array(NB * 4);       // local rotations at capture
    this.f0 = new Float32Array(8);            // pelvis and chest frames at capture
    this.d0 = new Float32Array(N * 3);
    this.cons = []; this.on = false; this.t = 0; this.still = 0; this.asleep = false; this.ground = new Float32Array(N);
    this.wq = new Float32Array(NB * 4); this.wp = new Float32Array(NB * 3);
  }
  dist(a, b, X = this.x) { return Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]); }
  // Read particle positions from the skeleton's current FK (model space) through xf(x,y,z,out,i).
  read(X, xf) {
    const sk = this.sk;
    for (let i = 0; i < 16; i++) { const b = JB[i]; xf(sk.wp[b], sk.wp[b + 1], sk.wp[b + 2], X, i * 3); }
    sk.point(_v, 0, HEAD, 0, 0.16 * this.k, 0.02 * this.k); xf(_v[0], _v[1], _v[2], X, TOP * 3);
  }
  frame(X, out, i, chest) {
    const a = chest ? SL : TL, b = chest ? SR : TR, lo = chest ? CHE : PEL, hi = chest ? NEC : CHE;
    // X axis = left, reference = up
    qalign(out, i, 1, 0, 0, 0, 1, 0, X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2], X[hi * 3] - X[lo * 3], X[hi * 3 + 1] - X[lo * 3 + 1], X[hi * 3 + 2] - X[lo * 3 + 2]);
  }
  // Capture the current pose. rootQ is the figure's world rotation.
  start(pose, xf, rootQ, vel, impulse, point) {
    const sk = this.sk; sk.fk(pose);
    this.read(this.x, xf); this.o.set(this.x); this.d0.set(this.x); this.ref.set(this.x);
    for (let b = 0; b < NB; b++) qmul(this.q0, b * 4, rootQ, 0, sk.wq, b * 4);
    this.l0.set(pose.q);
    this.frame(this.x, this.f0, 0, false); this.frame(this.x, this.f0, 4, true);
    const C = this.cons = [], k = this.k;
    const add = (a, b, lo, hi, s = 1) => C.push([a, b, lo, hi, s]);
    for (const [a, b] of [...RIGID, ...LINKS]) { const d = this.dist(a, b); add(a, b, d, d); }
    for (const [a, b] of SPINES) { const d = this.dist(a, b); add(a, b, d * 0.93, d * 1.04, 0.6); }
    const L = sk.limbs, arm = (L[0].la + L[0].lb), leg = L[2].la + L[2].lb;
    add(SL, HL, arm * 0.35, arm); add(SR, HR, arm * 0.35, arm);
    add(TL, FL, leg * 0.45, leg); add(TR, FR, leg * 0.45, leg);
    const nt = this.dist(NEC, TOP); add(NEC, TOP, nt * 0.9, nt * 1.02, 0.5);
    add(CHE, TOP, this.dist(CHE, TOP) * 0.85, 9, 0.5);
    add(SL, TOP, 0.2 * k, 9, 0.5); add(SR, TOP, 0.2 * k, 9, 0.5);
    add(KL, KR, 0.14 * k, 0.75 * k, 0.5); add(FL, FR, 0.12 * k, 1.3 * k, 0.5);
    add(KL, CHE, 0.35 * k, 9, 0.5); add(KR, CHE, 0.35 * k, 9, 0.5);
    add(FL, PEL, 0.3 * k, 9, 0.5); add(FR, PEL, 0.3 * k, 9, 0.5);
    add(HL, CHE, 0.16 * k, 9, 0.5); add(HR, CHE, 0.16 * k, 9, 0.5); add(EL, PEL, 0.2 * k, 9, 0.5); add(ER, PEL, 0.2 * k, 9, 0.5);
    add(HL, PEL, 0.18 * k, 9, 0.5); add(HR, PEL, 0.18 * k, 9, 0.5);
    for (let i = 0; i < N; i++) {
      let g = 1;
      if (point) g = clamp(1.6 - Math.hypot(this.x[i * 3] - point[0], this.x[i * 3 + 1] - point[1], this.x[i * 3 + 2] - point[2]) * 1.5, 0.4, 1.6);
      else g = i >= KL && i <= FR && i !== TR ? 0.6 : i === PEL || i === TL || i === TR ? 0.85 : 1.15;
      for (let d = 0; d < 3; d++) this.v[i * 3 + d] = (vel ? vel[d] : 0) + (impulse ? impulse[d] * g : 0);
    }
    this.on = true; this.t = 0; this.still = 0; this.asleep = false; this.home = [this.x[0], this.x[1], this.x[2]];
  }
  push(imp) { for (let i = 0; i < N; i++) for (let d = 0; d < 3; d++) this.v[i * 3 + d] += imp[d]; this.asleep = false; this.still = 0; this.t = Math.min(this.t, 0.1); }
  // power 0..1 pulls toward this.ref.
  step(dt, world, ground, power = 0) {
    if (!this.on || dt <= 0) return;
    this.t += dt;
    if (this.asleep && power <= 0.01) return;
    const n = Math.min(6, Math.max(1, Math.ceil(dt / (1 / 60) - 0.01))), h = Math.min(dt, 0.1) / n;
    const X = this.x, O = this.o, V = this.v, k = this.k;
    for (let i = 0; i < N; i++) {
      const j = i * 3, g = ground(X[j], X[j + 1], X[j + 2]);
      // ease out of the side of a step instead of popping on top of it
      this.ground[i] = g > X[j + 1] + 0.05 && this.t > dt ? Math.min(g, Math.max(this.ground[i], X[j + 1] - RAD[i] * k) + 1.5 * dt) : g;
    }
    let energy = 0;
    // bodies calm down as they settle
    const calm = TUNE.ragdollDamp + clamp((this.t - 1) * 1.5, 0, 5);
    const fr = Math.pow(1 - TUNE.ragdollFriction * 0.5, h * 60), dm = Math.exp(-calm * h);
    for (let s = 0; s < n; s++) { let e0 = 0, e1 = 0;
      for (let i = 0; i < N * 3; i += 3) {
        V[i] *= dm; V[i + 1] = V[i + 1] * dm - TUNE.gravity * h; V[i + 2] *= dm;
        if (power > 0) { const g = power * 60 * h; for (let d = 0; d < 3; d++) V[i + d] += ((this.ref[i + d] - X[i + d]) * 12 - V[i + d]) * Math.min(1, g * 0.25); }
        e0 += V[i] * V[i] + V[i + 1] * V[i + 1] + V[i + 2] * V[i + 2];
        O[i] = X[i]; O[i + 1] = X[i + 1]; O[i + 2] = X[i + 2];
        X[i] += V[i] * h; X[i + 1] += V[i + 1] * h; X[i + 2] += V[i + 2] * h;
      }
      for (let it = 0; it < TUNE.ragdollIters; it++) {
        for (let c = 0; c < this.cons.length; c++) {
          const C = this.cons[c], a = C[0], b = C[1], lo = C[2], hi = C[3], st = C[4], A = a * 3, Bi = b * 3;
          const dx = X[Bi] - X[A], dy = X[Bi + 1] - X[A + 1], dz = X[Bi + 2] - X[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const tgt = d < lo ? lo : d > hi ? hi : d; if (tgt === d) continue;
          const wa = 1 / MASS[a], wb = 1 / MASS[b], f = ((d - tgt) / d) * st / (wa + wb);
          X[A] += dx * f * wa; X[A + 1] += dy * f * wa; X[A + 2] += dz * f * wa;
          X[Bi] -= dx * f * wb; X[Bi + 1] -= dy * f * wb; X[Bi + 2] -= dz * f * wb;
        }
        this.hinge(TL, KL, FL); this.hinge(TR, KR, FR);
        for (let i = 0; i < N; i++) { const g = this.ground[i] + RAD[i] * k; if (X[i * 3 + 1] < g) X[i * 3 + 1] = g; }
      }
      if (world?.collide && s === 0) for (const i of WALLS) {
        _w[0] = X[i * 3]; _w[1] = X[i * 3 + 1] - 0.1; _w[2] = X[i * 3 + 2];
        if (world.collide(_w, 0.15 * k, 0.2, 0.3)) { X[i * 3] = O[i * 3] = _w[0]; X[i * 3 + 2] = O[i * 3 + 2] = _w[2]; }
      }
      energy = 0;
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        let vx = (X[j] - O[j]) / h, vy = (X[j + 1] - O[j + 1]) / h, vz = (X[j + 2] - O[j + 2]) / h;
        if (X[j + 1] <= this.ground[i] + RAD[i] * k + 0.005) { vx *= fr; vz *= fr; vy = clamp(vy, 0, Math.max(0, V[j + 1]) + 0.5); }
        // constraints may not add much energy in one step
        const was = Math.sqrt(V[j] * V[j] + V[j + 1] * V[j + 1] + V[j + 2] * V[j + 2]) + 2.5, now = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (now > was) { vx *= was / now; vy *= was / now; vz *= was / now; }
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz); if (sp > 30) { vx *= 30 / sp; vy *= 30 / sp; vz *= 30 / sp; }
        V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; energy += Math.min(sp, 30); e1 += vx * vx + vy * vy + vz * vz;
      }
      // the solver may only remove energy
      if (e1 > e0 + 1e-6 && power <= 0) { const f = Math.sqrt(e0 / e1); for (let i = 0; i < N * 3; i++) V[i] *= f; energy *= f; }
    }
    // keep near home
    const hx = X[0] - this.home[0], hz = X[2] - this.home[2], hd = Math.hypot(hx, hz);
    if (hd > TUNE.ragdollMaxM && !this.free) { const f = (hd - TUNE.ragdollMaxM) / hd; for (let i = 0; i < N; i++) { X[i * 3] -= hx * f; X[i * 3 + 2] -= hz * f; } }
    if (energy / N < (this.t > 3 ? 0.25 : 0.08) && this.t > 0.5) { this.still += dt; if (this.still > TUNE.ragdollSleepSec * 0.5) this.asleep = true; } else this.still = 0;
    if (this.t > TUNE.ragdollRestSec && power <= 0.01 && X[1] - this.ground[0] < 0.5) this.asleep = true;
  }
  // Knees only bend forward relative to the pelvis.
  hinge(t, kn, f) {
    const X = this.x;
    let lx = X[TL * 3] - X[TR * 3], ly = X[TL * 3 + 1] - X[TR * 3 + 1], lz = X[TL * 3 + 2] - X[TR * 3 + 2];
    const ux = X[CHE * 3] - X[0], uy = X[CHE * 3 + 1] - X[1], uz = X[CHE * 3 + 2] - X[2];
    let fx = ly * uz - lz * uy, fy = lz * ux - lx * uz, fz = lx * uy - ly * ux; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const mx = (X[t * 3] + X[f * 3]) / 2, my = (X[t * 3 + 1] + X[f * 3 + 1]) / 2, mz = (X[t * 3 + 2] + X[f * 3 + 2]) / 2;
    const d = (X[kn * 3] - mx) * fx + (X[kn * 3 + 1] - my) * fy + (X[kn * 3 + 2] - mz) * fz - 0.02;
    if (d >= 0) return;
    // face down on the floor the knee has nowhere to go
    if (fy < -0.3 && X[kn * 3 + 1] < this.ground[kn] + RAD[kn] * this.k + 0.03) return;
    // share the correction so the leg gains no momentum
    const c = Math.min(-d, 0.05) * 0.5, a = c * 0.5, b = c * 0.25 * MASS[kn] / ((MASS[t] + MASS[f]) / 2) * 2;
    X[kn * 3] += fx * a; X[kn * 3 + 1] += fy * a; X[kn * 3 + 2] += fz * a;
    X[t * 3] -= fx * b; X[t * 3 + 1] -= fy * b; X[t * 3 + 2] -= fz * b;
    X[f * 3] -= fx * b; X[f * 3 + 1] -= fy * b; X[f * 3 + 2] -= fz * b;
  }
  // Write the simulated pose into `pose` (model space). inv maps world -> model; rootInv is the inverse root rotation.
  write(pose, inv, rootInv) {
    const X = this.x, W = this.wq, D = this.d0, P = this.wp, off = this.sk.off;
    this.frame(X, _q, 0, false); qmulinv(_q, 0, _q, 0, this.f0, 0); qmul(W, HIPS * 4, _q, 0, this.q0, 0);
    this.frame(X, _q2, 0, true); qmulinv(_q2, 0, _q2, 0, this.f0, 4); qmul(W, UCHEST * 4, _q2, 0, this.q0, UCHEST * 4);
    qslerp(W, SPINE * 4, W, HIPS * 4, W, UCHEST * 4, 0.33); qslerp(W, CHEST * 4, W, HIPS * 4, W, UCHEST * 4, 0.66);
    const place = b => { const p = PAR[b], j = b * 3; qrot(P, j, W, p * 4, off[j], off[j + 1], off[j + 2]); P[j] += P[p * 3]; P[j + 1] += P[p * 3 + 1]; P[j + 2] += P[p * 3 + 2]; };
    const aimAt = (ax, ay, az, bx, by, bz) => {
      const l = Math.hypot(ax, ay, az) || 1, m = Math.hypot(bx, by, bz) || 1;
      qfromto(_q2, 0, ax / l, ay / l, az / l, bx / m, by / m, bz / m);
    };
    P[0] = X[0]; P[1] = X[1]; P[2] = X[2];
    // bend the rebuilt spine onto the simulated chest
    place(SPINE); place(CHEST); place(UCHEST);
    const c = UCHEST * 3;
    aimAt(P[c] - P[0], P[c + 1] - P[1], P[c + 2] - P[2], X[3] - X[0], X[4] - X[1], X[5] - X[2]);
    for (let b = HIPS; b <= CHEST; b++) qmul(W, b * 4, _q2, 0, W, b * 4);
    place(SPINE); place(CHEST); place(UCHEST);
    const swing = (b, a, c) => {
      const p = PAR[b], j = b * 3; qmul(_q, 0, W, p * 4, this.l0, b * 4);
      qmulinv(_q2, 0, _q, 0, this.q0, b * 4);
      qrot(_v, 0, _q2, 0, D[c * 3] - D[a * 3], D[c * 3 + 1] - D[a * 3 + 1], D[c * 3 + 2] - D[a * 3 + 2]);
      // aim from where the joint really is, so small errors do not accumulate
      aimAt(_v[0], _v[1], _v[2], X[c * 3] - P[j], X[c * 3 + 1] - P[j + 1], X[c * 3 + 2] - P[j + 2]); qmul(W, b * 4, _q2, 0, _q, 0);
    };
    const follow = b => qmul(W, b * 4, W, PAR[b] * 4, this.l0, b * 4);
    place(NECK); swing(NECK, NEC, TOP); qslerp(W, NECK * 4, W, UCHEST * 4, W, NECK * 4, 0.6);
    place(HEAD); swing(HEAD, HED, TOP);
    for (let i = 0; i < 2; i++) {
      const D8 = SIDE[i], sh = D8[0], ua = D8[1], fa = D8[2], th = D8[4], sn = D8[5], ft = D8[6];
      const S = i ? SR : SL, T = i ? TR : TL;
      place(sh); follow(sh); place(ua); swing(ua, S, S + 1); place(fa); swing(fa, S + 1, S + 2); follow(D8[3]);
      place(th); swing(th, T, T + 1); place(sn); swing(sn, T + 1, T + 2); follow(ft); follow(D8[7]);
    }
    qmul(pose.q, 0, rootInv, 0, W, 0);
    for (let b = 1; b < NB; b++) qinvmul(pose.q, b * 4, W, PAR[b] * 4, W, b * 4);
    inv(X[0], X[1], X[2], pose.p, 0);
    return pose;
  }
}
