// The skeleton: poses, clip sampling, blending and forward and inverse kinematics. Pure maths, no renderer.
// Model space: +y up, facing +z, the left hand at +x. In the rest pose every rotation is the identity.
export const NAMES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L',
  'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR'];
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24];
export const NB = 26;
export const B = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const ARM = { L: 6, R: 12 }, LEG = { L: 18, R: 22 };   // clav, ua, fa, hand, fing, fing2 / th, sh, ft, toe
export const KIDS = NAMES.map((_, i) => { const out = []; for (let j = i + 1; j < NB; j++) { let p = PAR[j]; while (p > i) p = PAR[p]; if (p === i) out.push(j); } return out; });

export const LIB = { clips: null, B, par: PAR, names: NAMES, q: null, h: null };
export function useLibrary(pk) {
  const m = pk.meta;
  LIB.q = Float32Array.from(pk.i16n(m.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16n(m.h), v => v / 32767 * 4);
  LIB.clips = m.clips;
  for (const k in m.clips) m.clips[k].name = k;
}
// Further takes, stored as steps from frame to frame (tests/spaceballs/anim/more.py).
export function addLibrary(pk) {
  const m = pk.meta, base = LIB.q.length / (NB * 4);
  const un = (r, ch, k) => {
    const a = pk.u8(r), n = a.length / 2, per = n / ch, out = new Float32Array(n);
    for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < per; i++) { const j = c * per + i, z = a[j] | (a[n + j] << 8); v += (z >>> 1) ^ -(z & 1); out[i * ch + c] = v * k; } }
    return out;
  };
  const q = un(m.q, NB * 4, 1 / m.qk), h = un(m.h, 3, 1 / (m.hk || 4096));
  for (let i = 0; i < q.length; i += 4) { const l = 1 / (Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; }
  const Q = new Float32Array(LIB.q.length + q.length), H = new Float32Array(LIB.h.length + h.length);
  Q.set(LIB.q); Q.set(q, LIB.q.length); H.set(LIB.h); H.set(h, LIB.h.length); LIB.q = Q; LIB.h = H;
  for (const k in m.clips) { const c = m.clips[k]; c.name = k; c.o += base; LIB.clips[k] = c; }
}

const mask = f => Float32Array.from(NAMES, f);
export const UPPER = mask(b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
export const ARMS = mask(b => (/^(clav|ua|fa|hand|fing)/.test(b) ? 1 : 0));
export const ARMR = mask(b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
export const ARML = mask(b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
export const LOWER = mask(b => (/^(th|sh|ft|toe|hips)/.test(b) ? 1 : 0));

// ------------------------------------------------------------------ poses
export const newPose = () => { const q = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) q[i * 4 + 3] = 1; return { q, h: Float32Array.of(0, 1, 0) }; };
export const copy = (d, s) => { d.q.set(s.q); d.h.set(s.h); return d; };
export function reset(P) { P.q.fill(0); for (let i = 0; i < NB; i++) P.q[i * 4 + 3] = 1; P.h[0] = 0; P.h[1] = 1; P.h[2] = 0; return P; }

export function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : Math.min(1, Math.max(0, t / c.d));
  const x = u * (c.n - 1), i = Math.max(0, Math.min(c.n - 2, x | 0)), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k += 4) {
    const x = Q[a + k] + (Q[b + k] - Q[a + k]) * f, y = Q[a + k + 1] + (Q[b + k + 1] - Q[a + k + 1]) * f, z = Q[a + k + 2] + (Q[b + k + 2] - Q[a + k + 2]) * f, w = Q[a + k + 3] + (Q[b + k + 3] - Q[a + k + 3]) * f;
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); o[k] = x * l; o[k + 1] = y * l; o[k + 2] = z * l; o[k + 3] = w * l;
  }
  const ha = (c.o + i) * 3;
  for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
export function blendBone(a, b, i, k) {
  const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
  const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, w = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
  const l = 1 / (Math.hypot(x, y, z, w) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = w * l;
}
export function blend(d, s, w, m) {
  if (w <= 0.001) return d;
  if (w >= 0.999 && !m) return copy(d, s);
  for (let i = 0; i < NB; i++) { const k = m ? w * m[i] : w; if (k > 0.001) blendBone(d.q, s.q, i, k); }
  if (!m) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
const SWAP = NAMES.map((n, i) => (i < 6 ? i : B[n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L')]));
export function mirror(d, s) {
  for (let i = 0; i < NB; i++) { const a = i * 4, b = SWAP[i] * 4; d.q[a] = s.q[b]; d.q[a + 1] = -s.q[b + 1]; d.q[a + 2] = -s.q[b + 2]; d.q[a + 3] = s.q[b + 3]; }
  d.h[0] = -s.h[0]; d.h[1] = s.h[1]; d.h[2] = s.h[2]; return d;
}

// ------------------------------------------------------------------ quaternions as [x, y, z, w]
export const qmul = (a, b, o = [0, 0, 0, 1]) => {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o;
};
export const qinv = (a, o = [0, 0, 0, 1]) => { o[0] = -a[0]; o[1] = -a[1]; o[2] = -a[2]; o[3] = a[3]; return o; };
export const qaxis = (x, y, z, a, o = [0, 0, 0, 1]) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
// yaw, then pitch, then roll
export function qeul(x, y, z, o = [0, 0, 0, 1]) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  o[0] = s1 * c2 * c3 + c1 * s2 * s3; o[1] = c1 * s2 * c3 + s1 * c2 * s3; o[2] = c1 * c2 * s3 - s1 * s2 * c3; o[3] = c1 * c2 * c3 - s1 * s2 * s3; return o;
}
export function qrot(q, v, o = [0, 0, 0]) {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx; return o;
}
export function qslerp(a, b, t, o = [0, 0, 0, 1]) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3], c = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let s0 = 1 - t, s1 = t;
  if (c < 0.9995) { const th = Math.acos(c), sn = Math.sin(th); s0 = Math.sin((1 - t) * th) / sn; s1 = Math.sin(t * th) / sn; }
  const x = a[0] * s0 + bx * s1, y = a[1] * s0 + by * s1, z = a[2] * s0 + bz * s1, w = a[3] * s0 + bw * s1, l = 1 / (Math.hypot(x, y, z, w) || 1);
  o[0] = x * l; o[1] = y * l; o[2] = z * l; o[3] = w * l; return o;
}
export const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vadd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vlen = a => Math.hypot(a[0], a[1], a[2]);
export const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vmix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const vscale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export function qfromto(a, b) {
  const c = vdot(a, b);
  if (c < -0.99999) { const ax = vnorm(Math.abs(a[0]) < 0.9 ? vcross(a, [1, 0, 0]) : vcross(a, [0, 1, 0])); return [ax[0], ax[1], ax[2], 0]; }
  const v = vcross(a, b), w = 1 + c, l = 1 / Math.hypot(v[0], v[1], v[2], w); return [v[0] * l, v[1] * l, v[2] * l, w * l];
}
// Quaternion of the rotation whose columns are x, y, z.
export function qbasis(X, Y, Z) {
  const m00 = X[0], m01 = Y[0], m02 = Z[0], m10 = X[1], m11 = Y[1], m12 = Z[1], m20 = X[2], m21 = Y[2], m22 = Z[2], tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
// An orthonormal frame with its first axis along d and its second as near as can be to n.
function frame(d, n) {
  const x = vnorm(d); let y = vadd(n, x, -vdot(n, x));
  if (vlen(y) < 1e-4) y = vcross(x, Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
  y = vnorm(y); return qbasis(x, y, vcross(x, y));
}
// The rotation carrying rest axes (d0, n0) onto (d, n).
export const qalign = (d0, n0, d, n) => qmul(frame(d, n), qinv(frame(d0, n0)));

// Post-multiply a bone's local rotation.
const _a = [0, 0, 0, 1], _b = [0, 0, 0, 1];
export function turnBone(P, i, r, pre = false) {
  const q = P.q, o = i * 4; _a[0] = q[o]; _a[1] = q[o + 1]; _a[2] = q[o + 2]; _a[3] = q[o + 3];
  if (pre) qmul(r, _a, _b); else qmul(_a, r, _b);
  q[o] = _b[0]; q[o + 1] = _b[1]; q[o + 2] = _b[2]; q[o + 3] = _b[3];
}
export const setBone = (P, i, r) => { const o = i * 4; P.q[o] = r[0]; P.q[o + 1] = r[1]; P.q[o + 2] = r[2]; P.q[o + 3] = r[3]; };
export const getBone = (P, i) => { const o = i * 4; return [P.q[o], P.q[o + 1], P.q[o + 2], P.q[o + 3]]; };
export function towardBone(P, i, r, k) { if (k >= 0.999) setBone(P, i, r); else if (k > 0.001) setBone(P, i, qslerp(getBone(P, i), r, k)); }

// ------------------------------------------------------------------ skeleton
export class Skel {
  constructor(J) {
    this.J = Array.from(J); this.leg = J[1];
    this.off = []; this.rest = [];
    for (let i = 0; i < NB; i++) { const p = PAR[i], r = [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]]; this.rest.push(r); this.off.push(p < 0 ? [0, 0, 0] : [r[0] - J[p * 3], r[1] - J[p * 3 + 1], r[2] - J[p * 3 + 2]]); }
    this.wq = NAMES.map(() => [0, 0, 0, 1]); this.wp = NAMES.map(() => [0, 0, 0]);
    this.len = this.off.map(vlen); this.dir = this.off.map(vnorm);
    this.arm = this.len[8] + this.len[9]; this.legL = this.len[19] + this.len[20];
    this.P = null;
  }
  bind(P) { this.P = P; this.fk(); return this; }
  fk(from = 0) {
    const q = this.P.q;
    if (from === 0) { const h = this.P.h; this.wp[0][0] = h[0] * this.leg; this.wp[0][1] = h[1] * this.leg; this.wp[0][2] = h[2] * this.leg + this.J[2]; }
    for (let i = from; i < NB; i++) this.one(i, q);
  }
  one(i, q = this.P.q) {
    const o = i * 4, w = this.wq[i]; _a[0] = q[o]; _a[1] = q[o + 1]; _a[2] = q[o + 2]; _a[3] = q[o + 3];
    if (i === 0) { w[0] = _a[0]; w[1] = _a[1]; w[2] = _a[2]; w[3] = _a[3]; return; }
    const p = PAR[i], pp = this.wp[p], t = this.wp[i];
    qmul(this.wq[p], _a, w); qrot(this.wq[p], this.off[i], t); t[0] += pp[0]; t[1] += pp[1]; t[2] += pp[2];
  }
  // Refresh a bone and everything below it.
  sub(i) { if (i === 0) return this.fk(); this.one(i); for (const k of KIDS[i]) this.one(k); }
  setWorld(i, w) { setBone(this.P, i, i === 0 ? w : qmul(qinv(this.wq[PAR[i]]), w)); this.sub(i); }
  // Rotate a bone about an axis given in model space.
  turnWorld(i, r) { this.setWorld(i, qmul(r, this.wq[i])); }
  // A point fixed to bone i, given in rest model space.
  point(i, r) { const o = this.rest[i]; return vadd(this.wp[i], qrot(this.wq[i], [r[0] - o[0], r[1] - o[1], r[2] - o[2]])); }
  moveHip(d) { const h = this.P.h; h[0] += d[0] / this.leg; h[1] += d[1] / this.leg; h[2] += d[2] / this.leg; this.fk(); }

  // Two-bone reach for the chain a, a+1, a+2. `pole` is the direction the middle joint bends toward.
  // `hinge` is the rest direction the middle joint points in when bent.
  reach(a, target, pole, hinge, w = 1) {
    const S = this.wp[a], l1 = this.len[a + 1], l2 = this.len[a + 2];
    let D = vsub(target, S); const d0 = vlen(D); D = d0 > 1e-6 ? vscale(D, 1 / d0) : [0, -1, 0];
    // soften the last stretch so that limbs do not snap straight
    const max = (l1 + l2), soft = max * 0.04; let d = d0;
    if (d > max - soft) d = max - soft + soft * (1 - Math.exp(-(d - (max - soft)) / soft)) * 0.98;
    d = Math.max(d, Math.abs(l1 - l2) + max * 0.12);
    let N = vadd(pole, D, -vdot(pole, D));
    if (vlen(N) < 1e-3) N = vcross(D, [1, 0, 0]);
    N = vnorm(N);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const E = vadd(vadd(S, D, x), N, h), T = vadd(S, D, d);
    const u1 = vnorm(vsub(E, S)), u2 = vnorm(vsub(T, E));
    // the bend plane fixes the twist of both bones
    const ax = vnorm(vcross(D, N)), ax0 = vnorm(vcross(this.dir[a + 1], hinge));
    const w1 = qalign(this.dir[a + 1], ax0, u1, ax), w2 = qalign(this.dir[a + 2], ax0, u2, ax);
    towardBone(this.P, a, qmul(qinv(this.wq[PAR[a]]), w1), w); this.one(a);
    towardBone(this.P, a + 1, qmul(qinv(this.wq[a]), w2), w); this.sub(a + 1);
  }
  // Nudge the end of the chain a, a+1, a+2 to `target`, keeping the twist and the bend the limb already has.
  // `hint` says which way the middle joint goes when the limb is straight. The end keeps its attitude.
  shift(a, target, hint, w = 1) {
    const S = this.wp[a], E = this.wp[a + 1], T = this.wp[a + 2], l1 = this.len[a + 1], l2 = this.len[a + 2];
    const goal = w < 1 ? vmix(T, target, w) : target;
    if (vlen(vsub(goal, T)) < 1e-4) return;
    const keep = this.wq[a + 2].slice(), w1 = this.wq[a].slice(), w2 = this.wq[a + 1].slice();
    let D = vsub(goal, S); const d0 = vlen(D); if (d0 < 1e-5) return; D = vscale(D, 1 / d0);
    const max = l1 + l2, cur = vlen(vsub(T, S)), lim = Math.max(max * 0.995, Math.min(cur, max * 0.9995));
    const d = Math.min(lim, Math.max(d0, Math.abs(l1 - l2) + max * 0.1));
    const D0 = vnorm(vsub(T, S)), off = vsub(E, S), bend = vadd(off, D0, -vdot(off, D0)), bl = vlen(bend);
    let N = vadd(vscale(bend, 1 / Math.max(bl, 1e-6)), hint, Math.max(0, 1 - bl / (max * 0.08)) + 0.02);
    N = vadd(N, D, -vdot(N, D)); if (vlen(N) < 1e-4) N = vcross(D, [1, 0, 0]); N = vnorm(N);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const E2 = vadd(vadd(S, D, x), N, h), T2 = vadd(S, D, d);
    const r1 = qfromto(vnorm(off), vnorm(vsub(E2, S)));
    const r2 = qfromto(qrot(r1, vnorm(vsub(T, E))), vnorm(vsub(T2, E2)));
    setBone(this.P, a, qmul(qinv(this.wq[PAR[a]]), qmul(r1, w1))); this.one(a);
    setBone(this.P, a + 1, qmul(qinv(this.wq[a]), qmul(r2, qmul(r1, w2)))); this.one(a + 1);
    setBone(this.P, a + 2, qmul(qinv(this.wq[a + 1]), keep)); this.sub(a + 2);
  }
  // Place the end of a limb, sharing part of the twist with the bone above.
  orient(i, w, k = 1, share = 0.5) {
    if (share > 0) {
      const f = i - 1, ax = this.dir[i];
      const loc = qmul(qinv(this.wq[f]), w), p = loc[0] * ax[0] + loc[1] * ax[1] + loc[2] * ax[2];
      let ang = 2 * Math.atan2(p, loc[3]); ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      turnBone(this.P, f, qaxis(ax[0], ax[1], ax[2], ang * share * k)); this.sub(f);
    }
    towardBone(this.P, i, qmul(qinv(this.wq[i - 1]), w), k); this.sub(i);
  }
}
