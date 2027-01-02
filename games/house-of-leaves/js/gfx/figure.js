// Skinned figures driven by motion capture. Model space: +y up, facing +z.
import { clamp, lerp, damp, smooth } from '../util.js';
import { loadPack, loadImage } from './assets.js';
import { dressPelt, peltUniforms } from './coats.js';

export const LIB = { clips: null, bodies: new Map(), jobs: new Map(), used: new Map(), clock: 0 };
const NB = 26; let PAR = [], B = {}, UPPER, ARML, ARMS, LEGS;

export function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  LIB.clips = clips;
  const mask = f => Float32Array.from(bones, f);
  UPPER = mask(b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  ARML = mask(b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
  LEGS = mask(b => (/^(th|sh|ft|toe)/.test(b) ? 1 : 0)); ARMS = mask(b => (/^(clav|ua|fa|hand|fing2?)[LR]$/.test(b) ? 1 : 0));
}
export const loadClips = () => (LIB.clipJob ||= loadPack('c/anim.bin').then(setClips).catch(e => { LIB.clipJob = null; throw e; }));
export const CREATURES = new Set(['shade', 'stalker', 'echo', 'keeper', 'lurker', 'maw', 'growl', 'minotaur', 'colossus', 'panther', 'cat']);
const define = (name, m, gpu) => ({ name, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, quad: !!m.quad, par: m.par, meta: m, cr: m.cr, gpu });
export const defineBody = (name, m, gpu) => { const d = define(name, m, gpu); LIB.bodies.set(name, d); return d; };
export function loadBody(R, name) {
  LIB.used.set(name, ++LIB.clock);
  if (!LIB.jobs.has(name) && CREATURES.has(name)) {
    const job = Promise.all([loadClips(), loadPack(`c/${name}.bin`), R.loadCoats()]).then(([, pk]) => { const m = pk.meta, idx = pk.u16(m.i), g = R.skin(dressPelt(name, m, pk.u8(m.v), idx), idx, m.sc, m.r, R.white, null); g.pelt = peltUniforms(name, m); return defineBody(name, m, g); });
    job.catch(() => LIB.jobs.delete(name)); LIB.jobs.set(name, job);
  }
  if (!LIB.jobs.has(name)) {
    const quad = name === 'dog' || name === 'deer';
    const job = Promise.all([loadClips(), loadPack(`c/${name}.bin`), loadImage(`c/${name}.webp`), R.q.lite || quad ? null : loadImage(`c/${name}_n.webp`)]).then(([, pk, img, n]) => {
      const m = pk.meta, sc = R.q.atlas;
      return defineBody(name, m, R.skin(pk.u8(m.v), pk.u16(m.i), m.sc, m.r, R.tex(img, { scale: sc }), n && R.tex(n, { srgb: false, scale: Math.max(sc, 0.5) })));
    });
    job.catch(() => LIB.jobs.delete(name));
    LIB.jobs.set(name, job);
  }
  return LIB.jobs.get(name);
}

// Let go of the bodies least recently wanted, beyond `budget`.
export function trimBodies(R, keep, budget) {
  const spare = [...LIB.bodies.keys()].filter(k => !keep.has(k)).sort((a, b) => (LIB.used.get(a) || 0) - (LIB.used.get(b) || 0));
  let over = LIB.bodies.size - budget;
  for (const k of spare) {
    if (over-- <= 0) break;
    const g = LIB.bodies.get(k).gpu;
    if (g) { R.free(g); if (g.tex !== R.white) R.gl.deleteTexture(g.tex); if (g.texN !== R.flatN) R.gl.deleteTexture(g.texN); }
    LIB.bodies.delete(k); LIB.jobs.delete(k); LIB.used.delete(k);
  }
}

const newPose = (n = NB) => { const q = new Float32Array(n * 4); for (let i = 3; i < q.length; i += 4) q[i] = 1; return { q, h: new Float32Array(3) }; };
const copy = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1), x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// post-multiply (local) unless pre
function rot(P, i, ax, ay, az, ang, pre) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = i * 4;
  let bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  if (pre) { [bx, x] = [x, bx]; [by, y] = [y, by]; [bz, z] = [z, bz]; [bw, w] = [w, bw]; }
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, B[b], 1, 0, 0, a), ry = (P, b, a) => rot(P, B[b], 0, 1, 0, a), rz = (P, b, a) => rot(P, B[b], 0, 0, 1, a);
function setQ(P, i, ex, ey, ez) { const o = i * 4; P.q[o] = P.q[o + 1] = P.q[o + 2] = 0; P.q[o + 3] = 1; rot(P, i, 0, 1, 0, ey); rot(P, i, 0, 0, 1, ez); rot(P, i, 1, 0, 0, ex); }
let T1, T2, T3;
// Point an arm in the chest frame: fwd swings it forward from the T, down lowers it, bend folds the elbow.
function arm(P, s, fwd, down, bend) {
  const k = s === 'L' ? 1 : -1;
  setQ(P, B['clav' + s], 0, 0, 0); setQ(P, B['ua' + s], 0, 0, 0);
  rot(P, B['ua' + s], 1, 0, 0, fwd); rot(P, B['ua' + s], 0, 0, 1, -k * down);
  setQ(P, B['fa' + s], 0, -k * bend, 0); setQ(P, B['hand' + s], 0, 0, 0);
}

// ---- small quaternion helpers and two-bone reach
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = a => [-a[0], -a[1], -a[2], a[3]];
const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], addv = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function qbasis(x, y, z) { // rotation whose columns are x, y, z
  const m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return q;
}
// rotation taking bind axes (d0, n0) onto (d1, n1)
function align(d0, n0, d1, n1) {
  const fr = (d, n) => { d = unit(d); const s = unit(cross(n, d)); return [d, s, cross(d, s)]; };
  return qmul(qbasis(...fr(d1, n1)), qinv(qbasis(...fr(d0, n0))));
}
const getQ = (P, i) => [P.q[i * 4], P.q[i * 4 + 1], P.q[i * 4 + 2], P.q[i * 4 + 3]], putQ = (P, i, q) => P.q.set(q, i * 4);
const jv = (J, i) => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]];

// How each family of feeling sits in the body: [lean, head down, shoulders, energy]
const BEARING = { sad: [0.12, 0.3, 0.1, 0.3], grief: [0.18, 0.4, 0.15, 0.4], guilt: [0.1, 0.3, 0.1, 0.3], weary: [0.14, 0.2, 0.12, 0.3], pain: [0.25, 0.15, 0.1, 0.5], flat: [0.05, 0.1, 0.05, 0.2],
  angry: [0.12, -0.05, -0.1, 1.6], shout: [0.1, -0.15, -0.1, 1.7], cross: [0.06, 0, 0, 1.3], urgent: [0.12, 0, 0, 1.5], panic: [0.05, -0.05, -0.12, 1.8], fear: [-0.08, 0.05, -0.12, 1.2], shock: [-0.12, -0.1, -0.1, 1.2],
  joy: [-0.05, -0.12, -0.05, 1.5], eager: [0.08, -0.05, 0, 1.5], joke: [-0.03, -0.08, 0, 1.3], manic: [0.12, 0, 0, 1.9], smug: [-0.08, -0.12, 0, 0.9], awe: [-0.06, -0.25, 0, 0.5], hush: [0.12, 0.1, 0.05, 0.4], dread: [0.04, 0.05, 0, 0.5], firm: [0.04, -0.05, -0.05, 1], plead: [0.14, 0, 0, 1.2] };

let seedN = 0;
class Rig {
  constructor(def, n, par) {
    this.def = def; this.gpu = def.gpu; this.nb = n; this.par = par;
    this.cur = newPose(n); this.wq = new Float32Array(n * 4); this.wt = new Float32Array(n * 3);
    this.bones = new Float32Array(28 * 12); this.root = new Float32Array(12);
    this.tint = [0, 0, 0, 1]; this.rim = [0, 0, 0, 0]; this.dye = [1, 1, 1, 0]; this.shade = [0, 0, 0, 1];
    this.x = this.y = this.z = 0; this.r = 1.6; this.t = (seedN = (seedN + 1.37) % 5); this.phase = 0; this.stretch = null;
  }
  solve(s, pitch = 0, roll = 0) {
    const J = this.def.J, q = this.cur.q, wq = this.wq, wt = this.wt, R = this.root, sc = s.scale || 1, st = this.stretch;
    this.x = s.x; this.y = s.y; this.z = s.z; this.r = 1.6 * sc;
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    R[0] = cy * cr * sc; R[1] = -cy * sr * sc; R[2] = sy * sc; R[3] = s.x;
    R[4] = sr * sc; R[5] = cr * sc; R[6] = 0; R[7] = s.y;
    R[8] = -sy * cr * sc; R[9] = sy * sr * sc; R[10] = cy * sc; R[11] = s.z;
    const cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    for (let i = 0; i < this.nb; i++) {
      const o = i * 4, t = i * 3; let x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
      const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
      if (i === 0) {
        wq[0] = cp * x + sp * w; wq[1] = cp * y - sp * z; wq[2] = cp * z + sp * y; wq[3] = cp * w - sp * x;
        wt[0] = this.cur.h[0]; wt[1] = this.cur.h[1]; wt[2] = this.cur.h[2];
      } else {
        const p = this.par[i], po = p * 4, pt = p * 3, ax = wq[po], ay = wq[po + 1], az = wq[po + 2], aw = wq[po + 3];
        wq[o] = aw * x + ax * w + ay * z - az * y; wq[o + 1] = aw * y - ax * z + ay * w + az * x; wq[o + 2] = aw * z + ax * y - ay * x + az * w; wq[o + 3] = aw * w - ax * x - ay * y - az * z;
        const k = st ? st[i] : 1, vx = (J[t] - J[pt]) * k, vy = (J[t + 1] - J[pt + 1]) * k, vz = (J[t + 2] - J[pt + 2]) * k;
        const tx = 2 * (ay * vz - az * vy), ty = 2 * (az * vx - ax * vz), tz = 2 * (ax * vy - ay * vx);
        wt[t] = wt[pt] + vx + aw * tx + (ay * tz - az * ty); wt[t + 1] = wt[pt + 1] + vy + aw * ty + (az * tx - ax * tz); wt[t + 2] = wt[pt + 2] + vz + aw * tz + (ax * ty - ay * tx);
      }
      x = wq[o]; y = wq[o + 1]; z = wq[o + 2]; w = wq[o + 3];
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w);
      const m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w);
      const m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y);
      const jx = J[t], jy = J[t + 1], jz = J[t + 2];
      const ex = wt[t] - (m0 * jx + m1 * jy + m2 * jz), ey = wt[t + 1] - (m3 * jx + m4 * jy + m5 * jz), ez = wt[t + 2] - (m6 * jx + m7 * jy + m8 * jz);
      const O = this.bones, b = i * 12;
      for (let r = 0; r < 12; r += 4) {
        const r0 = R[r], r1 = R[r + 1], r2 = R[r + 2];
        O[b + r] = r0 * m0 + r1 * m3 + r2 * m6; O[b + r + 1] = r0 * m1 + r1 * m4 + r2 * m7; O[b + r + 2] = r0 * m2 + r1 * m5 + r2 * m8; O[b + r + 3] = r0 * ex + r1 * ey + r2 * ez + R[r + 3];
      }
    }
  }
  at(i, out = [0, 0, 0]) {
    const t = i * 3, R = this.root, x = this.wt[t], y = this.wt[t + 1], z = this.wt[t + 2];
    out[0] = R[0] * x + R[1] * y + R[2] * z + R[3]; out[1] = R[4] * x + R[5] * y + R[6] * z + R[7]; out[2] = R[8] * x + R[9] * y + R[10] * z + R[11]; return out;
  }
  // a point given in bind space, carried by bone i
  on(i, p, out = [0, 0, 0]) { const b = i * 12, O = this.bones; for (let r = 0; r < 3; r++) out[r] = O[b + r * 4] * p[0] + O[b + r * 4 + 1] * p[1] + O[b + r * 4 + 2] * p[2] + O[b + r * 4 + 3]; return out; }
  // matrix for a prop fixed to bone i. local: row-major 3x3 mapping prop axes into bind space
  attachI(i, off, local, out = new Float32Array(16)) {
    const b = i * 12, O = this.bones, J = this.def.J, px = J[i * 3] + off[0], py = J[i * 3 + 1] + off[1], pz = J[i * 3 + 2] + off[2];
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 4 + r] = O[b + r * 4] * local[c] + O[b + r * 4 + 1] * local[3 + c] + O[b + r * 4 + 2] * local[6 + c];
    for (let r = 0; r < 3; r++) out[12 + r] = O[b + r * 4] * px + O[b + r * 4 + 1] * py + O[b + r * 4 + 2] * pz + O[b + r * 4 + 3];
    out[3] = out[7] = out[11] = 0; out[15] = 1; return out;
  }
}

export const MOVES = ['slash', 'slash2', 'heavy'];
// Where a rider meets the 'bike' prop, in its own metres. The left pedal is on top at crank angle 0.
export const BIKE = { seat: [0, 0.975, -0.22], grip: [0.255, 1.0, 0.342], axle: [0, 0.30, -0.06], crank: 0.17, tread: 0.135, lamp: [0, 0.93, 0.5] };
export const pedalAt = (a, s) => [s * BIKE.tread, BIKE.axle[1] + Math.cos(a) * BIKE.crank * s, BIKE.axle[2] + Math.sin(a) * BIKE.crank * s];
const qx = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
// Where the hips of someone carried rest, in the bearer's frame (x to the bearer's left, z ahead).
// A child faces back, on the left hip. A grown body lies across both arms, head to the bearer's left.
export const HELD = { child: [0.1, 1.04, 0.27], body: [-0.04, 1.02, 0.33] };

export class Figure extends Rig {
  constructor(def, look = {}) {
    super(def, NB, PAR); this.L = look;
    T1 ||= newPose(); T2 ||= newPose(); T3 ||= newPose();
    this.from = newPose(); this.tgt = newPose(); this.tgtH = new Float32Array(3);
    this.init = false; this.key = ''; this.fade = 1; this.fadeT = 0.15; this.sp = 0; this.move = 0; this.guard = 0; this.torch = 0; this.n = 0; this.lookA = 0; this.flinch = 0; this.pitch = 0;
    if (look.dye) this.dye = look.dye;
    if (look.stretch) { // elongated limbs for the things in the dark
      const [arm, leg, neck] = look.stretch; this.stretch = new Float32Array(NB).fill(1);
      for (const s of 'LR') { this.stretch[B['fa' + s]] = this.stretch[B['hand' + s]] = arm; this.stretch[B['fing2' + s]] = arm * 1.6; this.stretch[B['sh' + s]] = this.stretch[B['ft' + s]] = leg; }
      this.stretch[B.head] = neck; this.stretch[B.chest] = this.stretch[B.chest2] = 1 + (leg - 1) * 0.6;
    }
  }
  joint(n, out) { return this.at(B[n], out); }
  attach(n, off, local, out) { return this.attachI(B[n], off, local, out); }
  local(n) { const t = B[n] * 3; return [this.wt[t], this.wt[t + 1], this.wt[t + 2]]; }

  // Forward kinematics of one bone in model space, before solving.
  fk(P, i) {
    const J = this.def.J, leg = this.def.leg * (this.L.stretch?.[1] || 1), chain = [];
    for (let k = i; k >= 0; k = this.par[k]) chain.unshift(k);
    let q = getQ(P, 0), t = [P.h[0] * leg, P.h[1] * leg, P.h[2] * leg + J[2]];
    for (let c = 1; c < chain.length; c++) { const k = chain[c], s = this.stretch ? this.stretch[k] : 1; t = addv(t, qrot(q, sub(jv(J, k), jv(J, chain[c - 1]))), s); q = qmul(q, getQ(P, k)); }
    return { q, t };
  }
  // Bring a hand to `to` (model space, metres for a 1.8 m body), the elbow toward `pole`.
  reach(P, s, to, pole) {
    const J = this.def.J, k = s === 'L' ? 1 : -1, c = B['clav' + s], u = B['ua' + s], f = B['fa' + s], h = B['hand' + s], sc = this.def.leg / 0.9;
    putQ(P, c, [0, 0, 0, 1]); putQ(P, u, [0, 0, 0, 1]);
    const { q: cq, t: sh } = this.fk(P, u), st = this.stretch ? this.stretch[f] : 1;
    const a0 = sub(jv(J, f), jv(J, u)), b0 = sub(jv(J, h), jv(J, f)), la = len(a0) * st, lb = len(b0) * st;
    let d = sub([to[0] * sc, to[1] * sc, to[2] * sc], sh); const L = clamp(len(d), 0.08, (la + lb) * 0.995); d = unit(d);
    const pl = pole || [k * 0.6, -1, -0.3], side = unit(addv(pl, d, -dot(pl, d)));
    const x = (la * la - lb * lb + L * L) / (2 * L), y = Math.sqrt(Math.max(0, la * la - x * x));
    const el = addv(addv(sh, d, x), side, y), wr = addv(sh, d, L);
    const n1 = unit(cross(d, side)), n0 = cross([k, 0, 0], [0, 0, -1]);
    const qu = align(a0, n0, sub(el, sh), n1), qf = align(b0, n0, sub(wr, el), n1);
    putQ(P, u, qmul(qinv(cq), qu)); putQ(P, f, qmul(qinv(qu), qf)); putQ(P, h, [0, 0, 0, 1]);
  }
  // The same for a leg.
  step(P, s, to, pole = [0, 0.2, 1]) {
    const J = this.def.J, u = B['th' + s], f = B['sh' + s], h = B['ft' + s], sc = this.def.leg / 0.9;
    putQ(P, u, [0, 0, 0, 1]);
    const { q: cq, t: sh } = this.fk(P, u), a0 = sub(jv(J, f), jv(J, u)), b0 = sub(jv(J, h), jv(J, f)), la = len(a0), lb = len(b0);
    let d = sub([to[0] * sc, to[1] * sc, to[2] * sc], sh); const L = clamp(len(d), 0.15, (la + lb) * 0.995); d = unit(d);
    const side = unit(addv(pole, d, -dot(pole, d))), x = (la * la - lb * lb + L * L) / (2 * L), y = Math.sqrt(Math.max(0, la * la - x * x));
    const kn = addv(addv(sh, d, x), side, y), an = addv(sh, d, L), n1 = unit(cross(d, side)), n0 = cross([0, -1, 0], [0, 0, 1]);
    const qu = align(a0, n0, sub(kn, sh), n1), qf = align(b0, n0, sub(an, kn), n1);
    putQ(P, u, qmul(qinv(cq), qu)); putQ(P, f, qmul(qinv(qu), qf)); putQ(P, h, [0, 0, 0, 1]);
  }
  // Turn a bone to a rotation in model space.
  face(P, n, q) { putQ(P, B[n], qmul(qinv(this.fk(P, this.par[B[n]]).q), q)); }
  // Posing in true model metres, whatever the size of the body.
  hipsAt(P, x, y, z, q = [0, 0, 0, 1]) {
    const leg = this.def.leg; sample(LIB.clips.idle, 0, P);
    P.h[0] = x / leg; P.h[1] = y / leg; P.h[2] = (z - this.def.J[2]) / leg; putQ(P, 0, q);
    for (const b of ['spine', 'chest', 'chest2', 'neck', 'head']) putQ(P, B[b], [0, 0, 0, 1]);
  }
  handTo(P, s, to, pole) { const k = 0.9 / this.def.leg; this.reach(P, s, to.map(v => v * k), pole); }
  footTo(P, s, to, pole) { const k = 0.9 / this.def.leg; this.step(P, s, to.map(v => v * k), pole); }
  curl(P, s, a) { const m = s === 'L' ? 1 : -1; setQ(P, B['fing' + s], 0, 0, -m * a); setQ(P, B['fing2' + s], 0, 0, -m * a); }
  // On hands and knees, opposite limbs reaching together.
  crawl(P, dt, s) {
    const sp = Math.abs(s.speed || 0), stride = 0.9;
    this.phase += dt * sp / stride * Math.PI * 2;
    this.move = this.init ? damp(this.move, clamp(sp / 1, 0, 1), 8, dt) : clamp(sp / 1, 0, 1);
    const a = this.phase, mv = this.move, sw = Math.sin(a) * mv;
    this.hipsAt(P, sw * 0.02, 0.5 + Math.cos(a * 2) * 0.012 * mv, -0.28, qx(1.42));
    rot(P, 0, 0, 1, 0, sw * 0.08);
    setQ(P, B.spine, 0.02, -sw * 0.1, 0); setQ(P, B.chest, 0.04, -sw * 0.08, 0); setQ(P, B.neck, -0.6, 0, 0); setQ(P, B.head, -0.45, 0, 0);
    for (const b of 'LR') {
      const m = b === 'L' ? 1 : -1, ph = a + (m > 0 ? 0 : Math.PI);
      // a limb travels back along the floor, then lifts and swings forward
      const gait = t => { const u = ((t / (Math.PI * 2)) % 1 + 1) % 1, on = 0.55; return u < on ? [(0.5 - u / on) * mv, 0] : [((u - on) / (1 - on) - 0.5) * mv, Math.sin((u - on) / (1 - on) * Math.PI) * mv]; };
      const [hz, hl] = gait(ph), [kz, kl] = gait(ph + Math.PI);
      this.handTo(P, b, [m * 0.22, 0.07 + hl * 0.1, 0.3 + hz * stride * 0.5], [m * 0.5, 0, -1]);
      this.face(P, 'hand' + b, align([m, 0, 0], [0, 1, 0], [m * 0.15, -0.15, 1], [0, 1, 0])); this.curl(P, b, 0.15);
      this.footTo(P, b, [m * 0.15, 0.1 + kl * 0.06, -0.66 + kz * stride * 0.5], [m * 0.15, -1, 0.6]);
      this.face(P, 'ft' + b, qx(2.75)); putQ(P, B['toe' + b], [0, 0, 0, 1]);
    }
  }
  // Held in someone's arms. The figure's origin is on the floor beneath its hips.
  borne(P, s) {
    const k = 1 / (s.scale || 1), at = (x, y, z) => [x * k, y * k, z * k];
    if (s.small) { // facing the bearer, whose middle lies 0.27 ahead and 0.1 to the child's left
      const h = HELD.child[1], br = Math.sin(this.t * 2) * 0.01;
      this.hipsAt(P, 0, h * k, 0, qx(0.12));
      setQ(P, B.spine, 0.1 + br, 0, 0); setQ(P, B.chest, 0.05, 0, 0); setQ(P, B.neck, 0.1, 0.5, 0); setQ(P, B.head, 0.05, 0.5, 0.15);
      this.handTo(P, 'L', at(0.2, 1.47, 0.25), [1, -0.5, 0]); this.handTo(P, 'R', at(-0.04, 1.47, 0.27), [-1, -0.5, 0]);
      this.footTo(P, 'L', at(0.3, h - 0.34, 0.24), [0.6, 0.1, 1]); this.footTo(P, 'R', at(-0.1, h - 0.36, 0.26), [-0.3, 0.1, 1]);
      this.curl(P, 'L', 0.5); this.curl(P, 'R', 0.5);
    } else { // across both arms: the head lies toward -z, the bearer stands toward +x
      const h = HELD.body[1];
      this.hipsAt(P, 0, h * k, 0, qx(-1.0));
      setQ(P, B.spine, 0.3, 0, 0); setQ(P, B.chest, 0.25, 0, 0); setQ(P, B.neck, 0.25, 0.35, 0); setQ(P, B.head, 0.2, 0.3, 0.1);
      const sw = Math.sin(this.t * 4) * 0.015;
      this.footTo(P, 'L', at(0.1, h - 0.3 + sw, 0.4), [0, 1, 0.6]); this.footTo(P, 'R', at(-0.1, h - 0.34 - sw, 0.36), [0, 1, 0.6]);
      this.handTo(P, 'L', at(0.0, h + 0.14, 0.02), [1, -0.5, 0]); this.handTo(P, 'R', at(-0.2, h - 0.12 + sw, -0.12), [-1, -0.2, -0.6]);
      this.curl(P, 'L', 0.4); this.curl(P, 'R', 0.4);
    }
  }
  // Astride the bicycle: hips on the saddle, hands round the grips, feet on the pedals.
  ride(P, dt, s) {
    const J = this.def.J, leg = this.def.leg, sc = leg / 0.9, k = 1 / (s.scale || 1), sp = Math.abs(s.speed || 0);
    const to = (x, y, z) => [x * k / sc, y * k / sc, z * k / sc];
    this.crank = ((this.crank ?? 0.6) + dt * Math.min(sp * 0.9, 9)) % (Math.PI * 2);
    this.move = this.init ? damp(this.move, clamp(sp / 6, 0, 1), 5, dt) : clamp(sp / 6, 0, 1);
    const a = this.crank, sway = Math.sin(a) * this.move, lean = 0.62 + 0.1 * this.move;
    sample(LIB.clips.idle, 0, P);
    P.h[0] = 0; P.h[1] = (BIKE.seat[1] + 0.006 * Math.cos(a * 2) * this.move) * k / leg; P.h[2] = (BIKE.seat[2] * k - J[2]) / leg;
    putQ(P, 0, qx(lean * 0.45)); rot(P, 0, 0, 0, 1, sway * 0.03);
    setQ(P, B.spine, lean * 0.35, 0, -sway * 0.03); setQ(P, B.chest, lean * 0.2, sway * 0.04, 0); setQ(P, B.chest2, 0.05, 0, 0);
    setQ(P, B.neck, -lean * 0.45, 0, 0); setQ(P, B.head, -lean * 0.4, 0, 0);
    for (const b of 'LR') {
      const m = b === 'L' ? 1 : -1, pd = pedalAt(a, m), tilt = 0.18 + 0.15 * Math.sin(a + (m > 0 ? 0 : Math.PI) - 0.6);
      // the ball of the foot rests on the pedal
      const off = qrot(qx(tilt), [0, 0.105, -0.09]);
      this.step(P, b, to(pd[0], pd[1] + off[1], pd[2] + off[2]), [m * 0.12, 0.3, 1]);
      this.face(P, 'ft' + b, qx(tilt)); putQ(P, B['toe' + b], [0, 0, 0, 1]);
      // palm down over the grip, fingers curled beneath it
      const g = BIKE.grip, d = unit([-m * 0.1, -0.45, 1]);
      this.reach(P, b, to(m * g[0] - d[0] * 0.085, g[1] + 0.025 - d[1] * 0.085, g[2] - d[2] * 0.085), [m * 0.45, -0.8, -0.4]);
      this.face(P, 'hand' + b, align([m, 0, 0], [0, 1, 0], d, [0, 1, 0]));
      setQ(P, B['fing' + b], 0, 0, -m * 1.0); setQ(P, B['fing2' + b], 0, 0, -m * 1.1);
    }
  }
  // Timed work. k runs 1 just after a press down to 0.
  labour(P, kind, k, n, low) {
    const C = LIB.clips, e = smooth(k), alt = n % 2 ? 1 : -1, both = (fn, pole) => { for (const s of 'LR') { const m = s === 'L' ? 1 : -1; this.reach(P, s, fn(m), pole && [pole[0] * m, pole[1], pole[2]]); } };
    if (kind === 'haul') {
      sample(C.guard, 0.3, P); rx(P, 'spine', -0.15 - 0.2 * e); rx(P, 'head', -0.1);
      both(m => [m * 0.06, 1.45 - 0.1 * e * m * alt + 0.1, 0.62 - 0.3 * e + m * alt * 0.08]);
    } else if (kind === 'climb') {
      sample(C.idle, 0, P); P.h[0] = P.h[2] = 0; P.h[1] = 1; rx(P, 'head', -0.35);
      both(m => [m * 0.2, 1.75 + 0.22 * m * alt * (e * 2 - 1) * -1, 0.32], [0.8, -1, 0]);
      for (const s of 'LR') { const m = s === 'L' ? 1 : -1; this.step(P, s, [m * 0.14, 0.3 + 0.18 * m * alt * (e * 2 - 1), 0.22]); }
    } else if (kind === 'knock') {
      sample(C.idle, this.t, P); rx(P, 'chest', 0.08 * e); ry(P, 'chest', 0.25 * e);
      this.reach(P, 'R', [-0.14, lerp(1.75, 1.4, e), lerp(0.25, 0.55, e)]); this.reach(P, 'L', [0.12, 1.35, 0.5]);
    } else if (kind === 'crank' || kind === 'tune') {
      if (low) { sample(C.crouch, this.t, P); const a = n * 2.4 + (1 - e) * 2.4; this.reach(P, 'R', [-0.1 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.1, 0.6]); this.reach(P, 'L', [0.15, 0.45, 0.55]); }
      else { sample(C.idle, this.t, P); rx(P, 'spine', 0.12); rx(P, 'head', 0.2); const a = n * 2.4 + (1 - e) * 2.4, r = kind === 'tune' ? 0.04 : 0.1; this.reach(P, 'R', [-0.12 + Math.cos(a) * r, 1.25 + Math.sin(a) * r, 0.48]); this.reach(P, 'L', [0.14, 1.2, 0.45]); }
    } else if (kind === 'dig') {
      sample(C.crouch, this.t, P); rx(P, 'spine', 0.15 * e);
      both(m => [m * 0.1 - 0.05, lerp(0.75, 0.2, e), lerp(0.45, 0.62, e)]);
    } else if (kind === 'burn') {
      sample(C.crouch, this.t, P); rx(P, 'spine', 0.1 * e);
      this.reach(P, 'R', [-0.1, lerp(0.6, 0.4, e), lerp(0.4, 0.7, e)]); this.reach(P, 'L', [0.2, 0.6, 0.4]);
    } else { sample(C.work, this.t, P); rx(P, 'spine', 0.1 * e); }
  }

  // Both hands placed from the shoulders, in arm lengths: out, up, forward.
  hands(P, out, up, fwd, pole = [1, -0.3, -0.5], alt = 0) {
    const J = this.def.J, sc = this.def.leg / 0.9, st = this.stretch ? this.stretch[B.faL] : 1, R = (J[B.handL * 3] - J[B.uaL * 3]) * st / sc;
    for (const s of 'LR') {
      const m = s === 'L' ? 1 : -1; putQ(P, B['clav' + s], [0, 0, 0, 1]); putQ(P, B['ua' + s], [0, 0, 0, 1]);
      const sh = this.fk(P, B['ua' + s]).t;
      this.reach(P, s, [sh[0] / sc + m * out * R, sh[1] / sc + up * R, sh[2] / sc + (fwd + alt * m) * R], [pole[0] * m, pole[1], pole[2]]);
    }
  }
  // A wide, planted stance, sunk by `k`.
  plant(P, k, lead = 0) {
    sample(LIB.clips.idle, 0, P); P.h[0] = 0; P.h[1] = 0.97 - 0.3 * k; P.h[2] = -0.05 * k;
    putQ(P, 0, [0, 0, 0, 1]);
    this.step(P, 'L', [0.26, 0.1, 0.1 + lead], [0.4, 0.2, 1]); this.step(P, 'R', [-0.26, 0.1, -0.12 - lead], [-0.4, 0.2, 1]);
  }
  // Heavy things rear up with both fists and bring them down together. up: raised; down: struck.
  hammer(P, up, down) {
    this.plant(P, 0.25 * (1 - up) + 0.1 * up + 0.75 * down, 0.08);
    const lean = -0.3 * up * (1 - down) + 0.75 * down;
    rx(P, 'spine', lean * 0.55); rx(P, 'chest', lean * 0.45); rx(P, 'head', -0.3 * up * (1 - down) - 0.5 * down);
    const o = lerp(lerp(0.4, -0.25, up), -0.2, down), u = lerp(lerp(-0.8, 0.9, up), -0.85, down), f = lerp(lerp(0.3, 0.15, up), 0.5, down);
    this.hands(P, o, u, f + 0.5 * Math.sin(down * Math.PI), [1, -0.2, -0.3]);
  }
  // Head down like a bull. k: how far it has gathered; run: seconds into the charge, or < 0 while gathering.
  charge(P, k, run) {
    if (run < 0) {
      this.plant(P, 0.15 + 0.35 * k, 0.25 * k);
      const paw = Math.sin(this.t * 11) * k; this.step(P, 'R', [-0.24, 0.1 + Math.max(0, paw) * 0.12, -0.3 - 0.12 * Math.cos(this.t * 11) * k], [-0.3, 0.2, 1]);
    } else { sample(LIB.clips.run, 0.1 + run * 1.5, P); P.h[0] = 0; P.h[2] = 0; }
    const ln = run < 0 ? k : k * 0.7;
    rx(P, 'spine', 0.35 * ln); rx(P, 'chest', 0.2 * ln); rx(P, 'neck', 0.05 * k); rx(P, 'head', -0.1 * k);
    this.hands(P, 0.4, -0.7, lerp(0.2, -0.15, k), [1, 0, -0.6], run < 0 ? 0 : Math.sin(run * 15.7) * 0.4);
  }

  loco(P, dt, s) {
    const L = this.L, F = this.def.female, C = LIB.clips, sp = Math.abs(s.speed || 0);
    this.sp = this.init ? damp(this.sp, sp, 14, dt) : sp;
    const v = this.sp / (this.def.leg * (s.scale || 1) * (L.stretch?.[1] || 1));
    const walk = C[F ? 'walkF' : 'walk'], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k = 0;
    if (v > jog.v) { a = jog; b = run; k = clamp((v - jog.v) / (run.v - jog.v), 0, 1); } else k = clamp((v - walk.v * 1.25) / (jog.v * 0.85 - walk.v * 1.25), 0, 1);
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 10) / lerp(a.v * a.d, b.v * b.d, k);
    this.tt = (this.tt ?? this.t) + dt * (this.bear?.[3] || 1);
    sample(C[s.idle || L.idle || (F ? 'idleF' : 'idle')], s.idle === 'talk' ? this.tt : this.t, P);
    this.guard = damp(this.guard, s.combat ? 1 : 0, 8, dt);
    if (this.guard > 0.01 && !L.prowl) blend(P, sample(C.guard, this.t, T1), this.guard * 0.8);
    const mv = clamp((sp - 0.15) / 0.7, 0, 1); this.move = this.init ? damp(this.move, mv, 16, dt) : mv;
    if (this.move > 0.01) { sample(a, this.phase * a.d, T1); if (k > 0.01) blend(T1, sample(b, this.phase * b.d, T2), k); blend(P, T1, this.move); }
    if (L.prowl && this.guard > 0.01) { // arms spread and reaching, weight low
      const [out, fwd, up] = L.prowl, w = Math.sin(this.t * 2.1) * 0.05, g = this.guard * (1 - this.move * 0.4);
      copy(T3, P);
      for (const b of 'LR') { rx(T3, 'th' + b, -0.3); rx(T3, 'sh' + b, 0.55); rx(T3, 'ft' + b, -0.25); }
      rz(T3, 'thL', 0.12); rz(T3, 'thR', -0.12); T3.h[1] -= 0.06;
      blend(P, T3, g * (1 - this.move));
      copy(T3, P);
      const J = this.def.J, sc = this.def.leg / 0.9, sh = this.fk(T3, B.uaL).t, reachL = (J[B.handL * 3] - J[B.uaL * 3]) / sc, sx = sh[0] / sc, sy = sh[1] / sc, sz = sh[2] / sc;
      this.reach(T3, 'L', [sx + out * reachL, sy - up * reachL + w, sz + fwd * reachL], [1, -0.3, -0.6]);
      this.reach(T3, 'R', [-sx - out * reachL, sy - up * reachL - w, sz + fwd * reachL], [-1, -0.3, -0.6]);
      blend(P, T3, g, ARMS);
    }
  }

  // s: {x,y,z,yaw,speed,st,stT,act,wind,mode,combat,torch,look,scale,idle,clip,clipT,chair,crawl,ride}
  update(dt, s) {
    const L = this.L, C = LIB.clips, P = this.tgt, T = s.stT || 0, st = s.st || 'move';
    this.t += dt;
    const entered = st !== this.lastSt || T < (this.lastT ?? 0) - 1e-4 || s.act !== this.lastAct;
    const moves = L.moves || MOVES;
    if ((entered && st !== 'act' && st !== 'rec') || !this.pick) { this.n++; this.pick = moves[(this.n + (L.seed || 0)) % moves.length]; }
    this.lastSt = st; this.lastT = T; this.lastAct = s.act;
    let key = 'loco', fadeT = 0.14, pitch = 0, spin = 0;
    const play = (n, t) => sample(C[n], t, P);
    const blow = (n, t, lead = 0.07, rate = 1.4, pre = 0.18) => { const c = C[n], h = c.h ?? c.d * 0.4, t0 = Math.max(0, h - pre); return play(n, t < lead ? lerp(t0, h, t / lead) : h + Math.max(0, t - lead - 0.03) * rate); };

    if (s.clip) { key = 'c' + s.clip; fadeT = s.fade ?? 0.2; play(s.clip, s.clipT ?? this.t); }
    else if (s.chair && st !== 'dead') {
      key = 'chair'; play('sit', this.t);
      const sp = Math.abs(s.speed || 0); this.phase += dt * sp * 3; this.move = damp(this.move, sp > 0.2 ? 1 : 0, 10, dt);
      const w = Math.sin(this.phase) * this.move;
      rx(P, 'uaL', -0.5 * w); rx(P, 'uaR', -0.5 * w); rx(P, 'spine', 0.12 * this.move + 0.06 * w);
      if (st === 'strike' || st === 'flash' || st === 'call' || st === 'throw') { const c = C[st === 'strike' ? 'slash' : 'cast']; blend(P, sample(c, (c.h || 0.1) + T - 0.07, T3), 1 - smooth((T - 0.25) / 0.2), UPPER); }
      if (st === 'use') { blend(P, sample(C.work, this.t, T3), 1, UPPER); if (s.work) rx(P, 'spine', 0.2 * (s.kick || 0)); }
      if (st === 'cheer') { this.reach(P, 'L', [0.05, 1.6, 0.25]); this.reach(P, 'R', [-0.45, 1.45 + Math.sin(this.t * 6) * 0.05, 0.2]); rx(P, 'head', 0.3); }
      if (st === 'aim') { this.reach(P, 'L', [0.08, 1.3, 0.3]); this.reach(P, 'R', [-0.08, 1.3, 0.3]); }
      if (st === 'hurt') rx(P, 'chest', -0.3 * (1 - smooth(T / 0.3)));
      if (st === 'down') { rx(P, 'spine', 0.5); rx(P, 'head', 0.4); }
    } else switch (st) {
      case 'strike': {
        key = 's' + this.n; fadeT = 0.05;
        if (s.act === 3 && !L.moves) { blow('slash', T, 0.06, 1.5); blend(P, sample(C.dash, 0.1 + T, T3), 0.35 * (1 - smooth(T / 0.3))); rx(P, 'spine', 0.3 * (1 - smooth(T / 0.3))); break; }
        if (s.act === 4 && !L.moves) { blow('slash2', T, 0.06, 1.2); upright(P, 0.6); arm(P, 'L', -0.7, 1.0, 1.5); spin = Math.PI * 2 * (1 - (1 - clamp(T / 0.3, 0, 1)) ** 2); break; }
        const i = (s.act || 0) % moves.length; blow(moves[i], T, i === 2 ? 0.1 : 0.07, i === 2 ? 1.3 : 1.6);
        if (!L.moves && i > 0) upright(P, i === 1 ? 0.65 : 0.4); break;
      }
      case 'aim': key = 'aim'; fadeT = 0.15; play(this.def.female ? 'idleF' : 'idle', this.t); rx(P, 'head', 0.08); this.reach(P, 'L', [0.09, 1.6, 0.32], [0.8, -1, 0]); this.reach(P, 'R', [-0.09, 1.6, 0.32], [-0.8, -1, 0]); break;
      case 'carried': key = 'carried'; fadeT = 0.25; this.borne(P, s); break;
      case 'dodge': { // a burst of sprinting strides, thrown forward. Too brief for a roll.
        key = 'd' + this.n; fadeT = 0.05;
        const c = C[this.def.female ? 'runF' : 'run'], u = clamp(T / 0.28, 0, 1), lean = smooth(u * 5) * (1 - 0.6 * smooth((u - 0.55) / 0.45));
        if (entered) this.burst = this.move > 0.5 ? this.phase : 0.1 + (this.n % 2) * 0.5;
        this.phase = (this.burst ?? 0) + u * 0.85; this.sp = Math.max(this.sp, 6); this.move = 1;
        sample(c, this.phase * c.d, P); P.h[0] = P.h[2] = 0; P.h[1] -= 0.07 * lean;
        rx(P, 'spine', 0.3 * lean); rx(P, 'chest', 0.15 * lean); rx(P, 'head', -0.35 * lean);
        break;
      }
      case 'hurt': key = 'h' + this.n; fadeT = 0.04; play(this.n % 2 ? 'hit' : 'hit2', T * 1.2); rx(P, 'chest', -0.25 * (1 - smooth(T / 0.3))); break;
      case 'flash': key = 'f' + this.n; fadeT = 0.05; blow('cast', T, 0.06, 1.1, 0.1); break;
      case 'call': key = 'k' + this.n; fadeT = 0.08; play('castHold', this.t); rx(P, 'chest', -0.25); rx(P, 'head', -0.35); rz(P, 'uaL', 0.5); rz(P, 'uaR', -0.5); break;
      case 'throw': key = 't' + this.n; fadeT = 0.05; blow('throw', T, 0.12, 1.5, 0.25); break;
      case 'use': if (s.work) { key = 'w' + s.work; fadeT = 0.2; this.labour(P, s.work, s.kick || 0, s.beats || 0, s.low); break; }
        key = 'use'; fadeT = 0.18; if (s.low) { play('crouch', this.t); blend(P, sample(C.work, this.t * 1.3, T3), 0.8, ARMS); } else play('work', this.t * 1.3); break;
      case 'down': case 'dead': key = 'dead'; fadeT = 0.08; play(s.slow ? 'die' : 'knock', (s.slow ? 0.2 : 0.05) + T * 1.1); break;
      case 'getup': key = 'getup'; fadeT = 0.1; play('getup', 0.2 + T * 1.8); break;
      case 'wind': {
        const p = clamp(T / (s.wind || 0.6), 0, 1); key = 'w' + this.n; fadeT = 0.1;
        if (L.heavy && s.mode === 'lunge') this.charge(P, smooth(p * 1.5), -1);
        else if (L.heavy && s.mode === 'slam') { const d = clamp((p - 0.86) / 0.14, 0, 1); this.hammer(P, smooth(p * 1.6), d * d); if (d <= 0) rx(P, 'chest', Math.sin(this.t * 40) * 0.015 * p); }
        else if (s.mode === 'lunge') { play('lungeWind', smooth(p * 1.4) * 0.25); rx(P, 'spine', 0.3 * p); }
        else if (s.mode === 'pull') { play('castHold', this.t); const e = smooth(p * 1.5); rx(P, 'spine', 0.25 * e); this.reach(P, 'L', [0.5 - 0.2 * e, 1.4, 0.6]); this.reach(P, 'R', [-0.5 + 0.2 * e, 1.4, 0.6]); }
        else if (s.mode === 'cast' || s.mode === 'slam') { play('castHold', this.t); const e = smooth(p * 1.5); rz(P, 'uaL', 1.0 * e); rz(P, 'uaR', -1.0 * e); rx(P, 'chest', -0.25 * e); rx(P, 'head', -0.3 * e); }
        else if (s.mode === 'shoot') play('aim', 0);
        else { const c = C[this.pick], hold = Math.max(0.02, c.h - Math.min(0.14, c.h * 0.6)); sample(c, p < 0.8 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, c.h, (p - 0.8) / 0.2), P); ry(P, 'chest', -0.35 * smooth(p / 0.6) * (1 - smooth((p - 0.8) / 0.2))); }
        break;
      }
      case 'act':
        key = 'a' + this.n; fadeT = 0.04;
        if (L.heavy && s.mode === 'lunge') { fadeT = 0.08; this.charge(P, 1, T); }
        else if (L.heavy && s.mode === 'slam') { key = 'w' + this.n; this.hammer(P, 1, 1); }
        else if (s.mode === 'lunge') play('lunge', 0.1 + T * 1.1);
        else if (s.mode === 'cast') play('cast', 0.1 + T);
        else if (s.mode === 'slam') play('heavy', C.heavy.h + T);
        else if (s.mode === 'shoot') play('shoot', T);
        else { const c = C[this.pick]; sample(c, c.h + T * 1.1, P); }
        break;
      case 'rec': // the weight of the blow holds it down a moment
        if (L.heavy && s.mode === 'slam' && T < 0.7) { key = 'w' + this.n; this.hammer(P, 1 - smooth((T - 0.3) / 0.4), 1 - smooth((T - 0.25) / 0.45)); }
        else { this.loco(P, dt, s); fadeT = this.key === 'loco' ? 0.14 : 0.25; }
        break;
      case 'stun': key = 'stun'; fadeT = 0.1; play('stun', this.t * 1.5); rx(P, 'spine', 0.25); rx(P, 'chest', 0.2); rx(P, 'head', 0.3); rz(P, 'chest', Math.sin(this.t * 4) * 0.12); break;
      case 'float': key = 'float'; fadeT = 0.5; play('float', this.t * 0.7); pitch = s.drift ? -0.9 + Math.sin(this.t * 0.5) * 0.25 : Math.sin(this.t * 0.5) * 0.3 + 0.5; break;
      case 'sit': key = 'sit'; fadeT = 0.3; play('sit', this.t); break;
      case 'tend': { // seated, hands busy with someone in front
        key = 'tend'; fadeT = 0.3; play('sit', this.t); const w = Math.sin(this.t * 3.2), v = Math.sin(this.t * 3.2 + 2);
        rx(P, 'spine', 0.3); rx(P, 'chest', 0.15); rx(P, 'head', 0.2);
        this.reach(P, 'L', [0.05 + w * 0.03, 0.9 + v * 0.03, 0.44]); this.reach(P, 'R', [-0.05 + v * 0.03, 0.88 + w * 0.03, 0.46]); break;
      }
      case 'crouch': key = 'crouch'; fadeT = 0.25; play('crouch', this.t); break;
      case 'work': key = 'work'; fadeT = 0.3; play('work', this.t); break;
      case 'supine': // laid out on a stretcher, hands folded
        key = 'supine'; fadeT = 0.3; play('idle', 0); P.h[0] = P.h[2] = 0; P.h[1] = 0.3; pitch = -1.52; rx(P, 'neck', 0.2);
        this.step(P, 'L', [0.12, -0.55, 0.02]); this.step(P, 'R', [-0.12, -0.55, 0.02]);
        this.reach(P, 'L', [0.06, 0.42, 0.2], [1, 0, -0.3]); this.reach(P, 'R', [-0.06, 0.46, 0.2], [-1, 0, -0.3]); break;
      case 'lie': key = 'lie'; fadeT = 0.3; play('die', 9); break;
      case 'ride': key = 'ride'; fadeT = 0.2; this.ride(P, dt, s); break;
      case 'crawl': key = 'crawl'; fadeT = 0.3; this.crawl(P, dt, s); break;
      default: this.loco(P, dt, s); fadeT = this.key === 'loco' ? 0.14 : this.key[0] === 'd' ? 0.12 : 0.16;
    }
    if (L.rifle && key === 'loco') blend(P, sample(C.gun, this.t, T3), 0.9, UPPER);

    // arms full
    this.held2 = this.init ? damp(this.held2 || 0, s.carry && key === 'loco' ? 1 : 0, 10, dt) : s.carry ? 1 : 0;
    if (this.held2 > 0.01) {
      copy(T3, P); rx(T3, 'spine', -0.12); rx(T3, 'chest', -0.06);
      const bob = this.bob = (T3.h[1] - 1) * 0.9, k = 1 / (s.scale || 1), hold = (b, x, y, z, pole) => { this.handTo(T3, b, [x * k, y * k + bob, z * k], pole); this.curl(T3, b, 0.4); };
      if (s.carry === 'child') { const [x, y, z] = HELD.child; hold('L', x + 0.06, y - 0.1, z + 0.06, [0.8, -1, -0.3]); hold('R', x - 0.02, y + 0.18, z + 0.13, [-0.8, -1, -0.2]); }
      else if (s.carry === 'body') { const [x, y, z] = HELD.body; rx(T3, 'spine', 0.1); hold('L', x + 0.3, y + 0.16, z + 0.1, [0.8, -1, -0.3]); hold('R', x - 0.28, y - 0.02, z + 0.12, [-0.8, -1, -0.3]); }
      else { this.reach(T3, 'L', [0.27, 1.02 + bob, 0.42], [0.5, -1, -0.4]); this.reach(T3, 'R', [-0.27, 1.02 + bob, 0.42], [-0.5, -1, -0.4]); }
      blend(P, T3, this.held2, UPPER);
    }
    // creeping
    this.low = damp(this.low || 0, s.sneak && key === 'loco' ? 1 : 0, 6, dt);
    if (this.low > 0.01) { const k = this.low; rx(P, 'spine', 0.3 * k); rx(P, 'chest', 0.15 * k); rx(P, 'head', -0.35 * k); for (const b of 'LR') { rx(P, 'th' + b, -0.45 * k); rx(P, 'sh' + b, 0.8 * k); rx(P, 'ft' + b, -0.35 * k); } P.h[1] -= 0.1 * k; }
    // feeling in the body while speaking
    const bear = s.mood && (key === 'loco' || key === 'sit' || key === 'tend') ? BEARING[s.mood] : null;
    this.bear ||= [0, 0, 0, 1];
    for (let i = 0; i < 4; i++) this.bear[i] = damp(this.bear[i], bear ? bear[i] : i === 3 ? 1 : 0, 4, dt);
    if (Math.abs(this.bear[0]) + Math.abs(this.bear[1]) > 0.005) { const [ln, hd, sh] = this.bear; rx(P, 'spine', ln * 0.6); rx(P, 'chest', ln * 0.5); rx(P, 'neck', hd * 0.4); rx(P, 'head', hd * 0.6); rz(P, 'clavL', -sh); rz(P, 'clavR', sh); }
    if (s.mood && key === 'loco') { rx(P, 'head', Math.sin(this.t * 7) * 0.025 * this.bear[3]); ry(P, 'head', Math.sin(this.t * 2.3) * 0.08 * this.bear[3]); }

    // torch held out in the left hand
    const tw = s.torch && !s.carry && (key === 'loco' || key === 'chair') ? 1 : 0;
    this.torch = this.init ? damp(this.torch, tw, 10, dt) : tw;
    if (this.torch > 0.01) {
      copy(T3, P);
      // left arm in bind pose points +x. Swing it forward and down.
      arm(T3, 'L', -0.35, 1.3, 1.35 - (s.aim || 0));
      blend(P, T3, this.torch * 0.95, ARML);
    }
    if (L.hunch && key !== 'dead') { const hu = L.heavy && (s.mode === 'lunge' || s.mode === 'slam') && key !== 'loco' ? L.hunch * 0.4 : L.hunch; rx(P, 'spine', hu); rx(P, 'chest', hu * 0.7); rx(P, 'head', -hu * 1.2); rz(P, 'head', Math.sin(this.t * 1.3) * 0.25 + (Math.sin(this.t * 7.1) > 0.97 ? 0.3 : 0)); }
    if (this.flinch > 0.01) { rx(P, 'chest', -0.25 * this.flinch); rx(P, 'head', -0.25 * this.flinch); this.flinch = damp(this.flinch, 0, 12, dt); }
    this.lookA = damp(this.lookA, s.look || 0, 6, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    this.pitch = this.init ? damp(this.pitch, pitch, 3, dt) : pitch;

    if (key !== this.key) { if (this.init) { copy(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.key = key; }
    this.init = true;
    this.fade = Math.min(1, this.fade + dt / this.fadeT);
    copy(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const leg = this.def.leg * (L.stretch?.[1] || 1), H = this.cur.h;
    this.tgtH.set(H);
    H[0] *= leg; H[1] = H[1] * leg + (s.lift || 0); H[2] = H[2] * leg + this.def.J[2];
    if (spin) this.solve({ ...s, yaw: s.yaw + spin }, this.pitch); else this.solve(s, this.pitch);
    H.set(this.tgtH);
  }
}

// Keep a swinging body over its feet: the arms keep the blow, the legs and back rise toward a guard.
function upright(P, k) {
  sample(LIB.clips.guard, 0.4, T2);
  for (let i = 0; i < NB; i++) LEGW[i] = i > 0 && i <= 3 ? k * 0.6 : (1 - UPPER[i]) * k;
  blend(P, T2, 1, LEGW);
  for (let c = 0; c < 3; c++) P.h[c] += (T2.h[c] - P.h[c]) * k;
}
const LEGW = new Float32Array(NB);

// Four-legged gait: 0 hips 1 chest 2 neck 3 head 4 tail, then FL FR BL BR pairs.
// Sculpted beasts add 13 jaw, 14 and 15 more tail.
export class Beast extends Rig {
  constructor(def, look = {}) { super(def, def.par.length, def.par); this.L = look; this.move = 0; this.pose = 0; this.crouch = 0; this.lunge = 0; this.gape = 0; this.rear = 0; this.flinch = 0; if (look.dye) this.dye = look.dye; }
  update(dt, s) {
    const P = this.cur, J = this.def.J, sp = Math.abs(s.speed || 0), st = s.st || 'move', T = s.stT || 0, more = this.nb > 13, H = J[1];
    this.t += dt; this.move = damp(this.move, clamp(sp / (1.5 * Math.max(0.5, H * 1.8)), 0, 1), 10, dt);
    const rel = sp / ((s.scale || 1) * H), run = clamp((rel - 5) / 5, 0, 1), m = this.move;
    this.phase += dt * rel * lerp(3.2, 1.9, run);
    P.q.fill(0); for (let i = 3; i < this.nb * 4; i += 4) P.q[i] = 1;
    const ph = this.phase, offs = [0, lerp(Math.PI, 0.6, run), lerp(Math.PI, 3.2, run), lerp(0, 3.8, run)];
    let crouch = 0, lunge = 0, gape = 0, rear = 0;
    if (st === 'wind') { crouch = smooth(T / (s.wind || 0.6)); gape = crouch; if (s.mode === 'slam' || s.mode === 'cast' || s.mode === 'pull') { rear = crouch; crouch *= 0.3; } }
    else if (st === 'act' || st === 'strike') { lunge = 1 - smooth(T / 0.6); gape = 1; }
    else if (st === 'stun' || st === 'crouch') crouch = 0.6;
    else if (st === 'call') gape = 1;
    else if (s.combat) gape = 0.15 + 0.1 * Math.sin(this.t * 3);
    this.crouch = crouch = damp(this.crouch, crouch, 14, dt); this.lunge = lunge = damp(this.lunge, lunge, 25, dt); this.gape = damp(this.gape, gape, 12, dt); this.rear = rear = damp(this.rear, rear, 10, dt);
    for (let i = 0; i < 4; i++) {
      const a = ph + offs[i], sw = Math.sin(a) * lerp(0.4, 0.75, run) * m, bend = Math.max(0, Math.cos(a)) * 0.8 * m, front = i < 2;
      const swipe = front && i === 0 ? -0.6 * lunge : 0;
      rot(P, 5 + i * 2, 1, 0, 0, -sw + (front ? -0.5 * lunge - 0.3 * crouch - 0.7 * rear + swipe : -0.4 * crouch + 0.6 * lunge + 0.5 * rear));
      rot(P, 6 + i * 2, 1, 0, 0, front ? bend + 0.5 * crouch + 0.6 * rear : -bend * 0.6 + 0.6 * crouch);
    }
    const breath = Math.sin(this.t * 2.2) * 0.015;
    rot(P, 1, 1, 0, 0, Math.sin(ph) * 0.08 * run + 0.15 * crouch - 0.2 * lunge - 0.25 * rear + breath - 0.2 * this.flinch);
    rot(P, 2, 1, 0, 0, 0.1 * m + 0.25 * crouch - 0.3 * lunge - 0.3 * rear + Math.sin(this.t * 1.1) * 0.04 + (st === 'sniff' ? 0.7 : 0));
    rot(P, 2, 0, 1, 0, (s.look || 0) + Math.sin(this.t * 0.7) * 0.2 * (1 - m));
    rot(P, 3, 1, 0, 0, -0.2 * crouch - 0.2 * lunge - 0.2 * this.gape * (more ? 1 : 0));
    const wag = Math.sin(this.t * (this.L.wag ? 12 : 2)) * (this.L.wag ? 0.5 : 0.2);
    rot(P, 4, 0, 1, 0, wag);
    if (more) {
      rot(P, 13, 1, 0, 0, this.gape * 0.5);
      rot(P, 4, 1, 0, 0, 0.3 * run + 0.3 * crouch);
      for (const b of [14, 15]) { rot(P, b, 0, 1, 0, Math.sin(this.t * 2.4 - b) * 0.35); rot(P, b, 1, 0, 0, 0.25 * run); }
    }
    this.flinch = damp(this.flinch, 0, 10, dt);
    P.h[0] = J[0]; P.h[1] = H + Math.abs(Math.sin(ph)) * 0.1 * m * H - crouch * 0.14 * H + lunge * 0.2 * H; P.h[2] = J[2] + lunge * 0.3 * H;
    this.pose = damp(this.pose, st === 'dead' || st === 'down' || st === 'lie' ? 1 : 0, 6, dt);
    P.h[1] *= 1 - this.pose * 0.7;
    this.solve(s, -0.45 * rear, this.pose * 1.45);
    this.r = Math.max(1.6, H * 3) * (s.scale || 1);
  }
}
export const makeFigure = (name, look) => { const d = LIB.bodies.get(name); return d ? (d.quad ? new Beast(d, look) : new Figure(d, look)) : null; };
