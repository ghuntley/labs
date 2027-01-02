// The 22 animated body bones, poses, and per-figure fitting and kinematics.
import { BONES, PARENTS, BONE } from '../core/rig.js';
import { clamp, qid, qcopy, qmul, qinvmul, qmulinv, qnlerp, qrot, qirot, qfromto, qalign, qtwist, qaxis } from './math.js';

export const BODY = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'clavR', 'uaR', 'faR', 'handR',
  'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR'];
export const NB = BODY.length;
export const B = Object.fromEntries(BODY.map((n, i) => [n, i]));
export const KIT = BODY.map(n => BONE[n]);                       // body index -> core/rig.js index
export const PAR = KIT.map(k => (PARENTS[k] < 0 ? -1 : KIT.indexOf(PARENTS[k])));
export const MIRROR = BODY.map((n, i) => (/[LR]$/.test(n) ? B[n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L')] : i));
// Body bone that carries each core bone.
export const OWNER = BONES.map((n, i) => { while (!BODY.includes(BONES[i])) i = PARENTS[i]; return B[BONES[i]]; });

export const HC = 7;   // per hand: curl thumb, index, middle, ring, pinky, spread, thumb opposition
export const CH = { handL: 0, handR: 7, plantL: 14, plantR: 15, grip: 16, look: 17 };
export const NCH = 18;
export const CHANNELS = ['thumbL', 'idxL', 'midL', 'ringL', 'pinkyL', 'spreadL', 'oppL', 'thumbR', 'idxR', 'midR', 'ringR', 'pinkyR', 'spreadR', 'oppR', 'plantL', 'plantR', 'grip', 'look'];

// Reference T-pose the clips are fitted to (mirrors py/anim/rig.py).
const RJ = { hips: [0, 0.96, 0], spine: [0, 1.06, -0.005], chest: [0, 1.19, -0.01], chest2: [0, 1.32, -0.015], neck: [0, 1.49, -0.02], head: [0, 1.585, 0] };
const RL = { clav: [0.04, 1.44, -0.01], ua: [0.185, 1.43, -0.03], fa: [0.465, 1.43, -0.03], hand: [0.72, 1.43, -0.03], th: [0.09, 0.92, 0], sh: [0.09, 0.50, 0], ft: [0.09, 0.085, 0], toe: [0.09, 0.02, 0.135] };
for (const [k, v] of Object.entries(RL)) { RJ[k + 'L'] = v; RJ[k + 'R'] = [-v[0], v[1], v[2]]; }
export const REF_JOINTS = Float32Array.from(BODY.flatMap(n => RJ[n]));
export const REF_HEIGHT = 1.75;

const RELAX = [0.25, 0.22, 0.28, 0.34, 0.4, 0.25, 0.25];
const _mq = new Float32Array(NB * 4), _mc = new Float32Array(NCH);

// Local rotations in canonical space, hip position in metres, channels.
export class Pose {
  constructor() { this.q = new Float32Array(NB * 4); this.p = new Float32Array(3); this.c = new Float32Array(NCH); this.reset(); }
  reset() {
    for (let i = 0; i < NB; i++) qid(this.q, i * 4);
    this.p[0] = 0; this.p[1] = REF_JOINTS[1]; this.p[2] = 0;
    this.c.fill(0); this.c.set(RELAX, 0); this.c.set(RELAX, 7); this.c[CH.look] = 1; return this;
  }
  copy(o) { this.q.set(o.q); this.p.set(o.p); this.c.set(o.c); return this; }
  clone() { return new Pose().copy(this); }
  blend(o, w, mask = null) {
    if (w <= 0) return this;
    if (w >= 1 && !mask) return this.copy(o);
    const q = this.q, r = o.q;
    for (let b = 0; b < NB; b++) { const k = mask ? w * mask[b] : w; if (k > 0) qnlerp(q, b * 4, q, b * 4, r, b * 4, k); }
    const kr = mask ? w * mask[0] : w;
    if (kr > 0) for (let i = 0; i < 3; i++) this.p[i] += (o.p[i] - this.p[i]) * kr;
    this.blendChannels(o, w, mask);
    return this;
  }
  blendChannels(o, w, mask = null) {
    const c = this.c, s = o.c;
    const wl = mask ? w * mask[B.handL] : w, wr = mask ? w * mask[B.handR] : w, wf = mask ? w * mask[B.ftL] : w, wh = mask ? w * mask[B.head] : w;
    for (let i = 0; i < HC; i++) { c[i] += (s[i] - c[i]) * wl; c[HC + i] += (s[HC + i] - c[HC + i]) * wr; }
    c[14] += (s[14] - c[14]) * wf; c[15] += (s[15] - c[15]) * wf;
    c[16] += (s[16] - c[16]) * Math.max(wl, wr); c[17] += (s[17] - c[17]) * wh;
  }
  mirror() {
    const q = _mq, c = _mc; q.set(this.q); c.set(this.c);
    for (let b = 0; b < NB; b++) { const s = MIRROR[b] * 4, d = b * 4; this.q[d] = q[s]; this.q[d + 1] = -q[s + 1]; this.q[d + 2] = -q[s + 2]; this.q[d + 3] = q[s + 3]; }
    this.p[0] = -this.p[0];
    for (let i = 0; i < HC; i++) { this.c[i] = c[HC + i]; this.c[HC + i] = c[i]; }
    this.c[14] = c[15]; this.c[15] = c[14];
    return this;
  }
}

// ------------------------------------------------------------------ masks and regions
export const REGION = BODY.map((n, i) => (i === 0 ? 'hips' : i < 4 ? 'spine' : i < 6 ? 'head' : i < 10 ? 'armL' : i < 14 ? 'armR' : i < 18 ? 'legL' : 'legR'));
const GROUPS = { all: null, full: null, upper: ['spine', 'head', 'armL', 'armR'], lower: ['hips', 'legL', 'legR'], arms: ['armL', 'armR'], legs: ['legL', 'legR'], torso: ['spine'], body: ['hips', 'spine', 'legL', 'legR'] };
const mask = f => Float32Array.from(BODY.map((n, i) => f(n, i, REGION[i])));
const isArm = r => r === 'armL' || r === 'armR';
export const MASKS = {
  full: mask(() => 1),
  upper: mask((n, i, r) => (r === 'hips' || i >= 14 ? 0 : i === 1 ? 0.5 : i === 2 ? 0.85 : 1)),
  upperFull: mask((n, i) => (i === 0 || i >= 14 ? 0 : 1)),
  lower: mask((n, i) => (i === 0 || i >= 14 ? 1 : 0)),
  legs: mask((n, i) => (i >= 14 ? 1 : 0)),
  arms: mask((n, i, r) => (isArm(r) ? 1 : i === 3 ? 0.3 : 0)),
  armL: mask((n, i, r) => (r === 'armL' ? 1 : 0)),
  armR: mask((n, i, r) => (r === 'armR' ? 1 : 0)),
  sideL: mask((n, i, r) => (r === 'armL' ? 1 : i === 1 ? 0.5 : i === 2 ? 0.8 : i === 3 ? 1 : r === 'head' ? 0.9 : 0)),
  sideR: mask((n, i, r) => (r === 'armR' ? 1 : i === 1 ? 0.5 : i === 2 ? 0.8 : i === 3 ? 1 : r === 'head' ? 0.9 : 0)),
  head: mask((n, i, r) => (r === 'head' ? 1 : i === 3 ? 0.4 : 0)),
  spine: mask((n, i, r) => (r === 'spine' ? 1 : 0)),
  torso: mask((n, i) => (i === 0 || i >= 14 ? 0 : i < 6 ? 1 : i === 6 || i === 10 ? 0.5 : 0.15)),
  talk: mask((n, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.3 : i === 2 ? 0.6 : i === 3 ? 0.8 : i < 6 ? 0.6 : 1)),
  loose: mask((n, i) => (i === 0 || i >= 14 ? 0 : i < 4 ? 0.3 : i < 6 ? 0.7 : 0.8)),
};
export const flipMask = n => ({ sideR: 'sideL', sideL: 'sideR', armR: 'armL', armL: 'armR' }[n] || n);

// Per-bone weights from a number, a mask name, or { region|group|bone: weight }.
export function weights(spec, out = new Float32Array(NB), dflt = 1) {
  if (spec == null) return out.fill(dflt);
  if (typeof spec === 'number') return out.fill(spec);
  if (typeof spec === 'string') return out.set(MASKS[spec] || MASKS.full), out;
  if (spec.length === NB) return out.set(spec), out;
  out.fill(spec.all ?? spec.full ?? dflt);
  for (const g in GROUPS) if (GROUPS[g] && spec[g] != null) for (let i = 0; i < NB; i++) if (GROUPS[g].includes(REGION[i])) out[i] = spec[g];
  for (const k in spec) {
    if (k in GROUPS) continue;
    if (B[k] != null) out[B[k]] = spec[k];
    for (let i = 0; i < NB; i++) if (REGION[i] === k) out[i] = spec[k];
  }
  return out;
}

// ------------------------------------------------------------------ skeleton
const _q = new Float64Array(4), _q2 = new Float64Array(4), _v = new Float64Array(3), _sw = new Float64Array(4);
const LIMB_DEF = [[B.uaL, B.faL, B.handL, 1], [B.uaR, B.faR, B.handR, -1], [B.thL, B.shL, B.ftL, 1], [B.thR, B.shR, B.ftR, -1]];
export const LIMB = { armL: 0, armR: 1, legL: 2, legR: 3, L: 0, R: 1, handL: 0, handR: 1, footL: 2, footR: 3 };

const sub = (J, a, b) => [J[a * 3] - J[b * 3], J[a * 3 + 1] - J[b * 3 + 1], J[a * 3 + 2] - J[b * 3 + 2]];
const len = v => Math.hypot(v[0], v[1], v[2]);
const unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function metrics(J) {
  const leg = (len(sub(J, B.shL, B.thL)) + len(sub(J, B.ftL, B.shL)) + len(sub(J, B.shR, B.thR)) + len(sub(J, B.ftR, B.shR))) / 2;
  const mid = [0, 1, 2].map(i => (J[B.thL * 3 + i] + J[B.thR * 3 + i]) / 2);
  return { leg: leg || 0.8, mid, ankle: (J[B.ftL * 3 + 1] + J[B.ftR * 3 + 1]) / 2, off: [J[0] - mid[0], J[1] - mid[1], J[2] - mid[2]] };
}
export const REF = metrics(REF_JOINTS);

// A figure's skeleton seen through the canonical frame.
export class Skel {
  // joints: Float32Array in core/rig.js order, or null for the reference skeleton.
  constructor(joints = null, ref = REF_JOINTS) {
    this.J = joints;
    const J = this.bind = new Float32Array(NB * 3);
    for (let b = 0; b < NB; b++) for (let i = 0; i < 3; i++) J[b * 3 + i] = joints ? joints[KIT[b] * 3 + i] : ref[b * 3 + i];
    // A[b] takes this figure's bind limb direction onto the canonical one.
    const A = this.A = new Float32Array(NB * 4); for (let b = 0; b < NB; b++) qid(A, b * 4);
    this.fixed = false;
    if (joints) {
      for (const [u, l, e, s] of LIMB_DEF) {
        const arm = u < 14, cd = arm ? [s, 0, 0] : [0, -1, 0];
        for (const [a, c] of [[u, l], [l, e]]) {
          const d = unit(sub(J, c, a));
          if (d[0] * cd[0] + d[1] * cd[1] + d[2] * cd[2] < 0.99999) { qfromto(A, a * 4, d[0], d[1], d[2], cd[0], cd[1], cd[2]); this.fixed = true; }
        }
        if (arm) {
          const sd = s > 0 ? 'L' : 'R', f = BONE['fing' + sd], ix = BONE['idx' + sd], pk = BONE['pinky' + sd];
          const d = unit([joints[f * 3] - J[e * 3], joints[f * 3 + 1] - J[e * 3 + 1], joints[f * 3 + 2] - J[e * 3 + 2]]);
          const r = unit(sub(joints, ix, pk));
          if (len(d) > 0.5 && (d[0] * s < 0.995 || r[2] < 0.97)) {
            qalign(A, e * 4, d[0], d[1], d[2], r[0], r[1], r[2], s, 0, 0, 0, 0, 1); this.fixed = true;
          }
        }
      }
    }
    this.off = new Float32Array(NB * 3);
    for (let b = 1; b < NB; b++) { const o = sub(J, b, PAR[b]); qrot(this.off, b * 3, A, PAR[b] * 4, o[0], o[1], o[2]); }
    const m = metrics(J), r = ref === REF_JOINTS ? REF : metrics(ref);
    this.m = m; this.ref = r; this.k = m.leg / r.leg; this.leg = m.leg; this.ankle = m.ankle;
    this.hipHeight = J[1] || 1;
    this.wq = new Float32Array(NB * 4); this.wp = new Float32Array(NB * 3);
    this.limbs = LIMB_DEF.map(([u, l, e, s], n) => {
      const a = [this.off[l * 3], this.off[l * 3 + 1], this.off[l * 3 + 2]], b = [this.off[e * 3], this.off[e * 3 + 1], this.off[e * 3 + 2]];
      const da = unit(a), db = unit(b), arm = n < 2;
      const h = unit(cross(da, arm ? [0, 0, 1] : [0, 0, -1]));
      return { u, l, e, s, la: len(a) || 0.3, lb: len(b) || 0.3, da, db, h, pole: cross(h, da).map(x => -x), arm };
    });
    this.armLen = this.limbs[0].la + this.limbs[0].lb;
    this.scale = (J[B.head * 3 + 1] / REF_JOINTS[B.head * 3 + 1]) || 1;
    // palm centre in the canonical hand frame (left hand; mirror x for the right)
    let palm = 0.085 * this.scale;
    if (joints) { const f = BONE.fingL; const d = Math.hypot(joints[f * 3] - J[B.handL * 3], joints[f * 3 + 1] - J[B.handL * 3 + 1], joints[f * 3 + 2] - J[B.handL * 3 + 2]); if (d > 0.02) palm = d; }
    this.palm = palm;
    this.foot = [this.off[B.toeL * 3], this.off[B.toeL * 3 + 1], this.off[B.toeL * 3 + 2]];
  }

  // Reference-space hip position -> this figure's, in place.
  fit(pose) {
    const r = this.ref, m = this.m, k = this.k, p = pose.p;
    qrot(_v, 0, pose.q, 0, -r.off[0], -r.off[1], -r.off[2]);
    const x = (p[0] + _v[0]) * k, y = (p[1] + _v[1] - r.ankle) * k + m.ankle, z = (p[2] + _v[2]) * k;
    qrot(_v, 0, pose.q, 0, m.off[0], m.off[1], m.off[2]);
    p[0] = x + _v[0]; p[1] = y + _v[1]; p[2] = z + _v[2];
    return pose;
  }
  unfit(pose) {
    const r = this.ref, m = this.m, k = 1 / this.k, p = pose.p;
    qrot(_v, 0, pose.q, 0, -m.off[0], -m.off[1], -m.off[2]);
    const x = (p[0] + _v[0]) * k, y = (p[1] + _v[1] - m.ankle) * k + r.ankle, z = (p[2] + _v[2]) * k;
    qrot(_v, 0, pose.q, 0, r.off[0], r.off[1], r.off[2]);
    p[0] = x + _v[0]; p[1] = y + _v[1]; p[2] = z + _v[2];
    return pose;
  }

  // Write body rotations and hips into a core pose.
  write(pose, out, from = 0, to = NB) {
    const q = pose.q, o = out.q, A = this.A;
    for (let b = from; b < to; b++) {
      const d = KIT[b] * 4;
      if (!this.fixed) { o[d] = q[b * 4]; o[d + 1] = q[b * 4 + 1]; o[d + 2] = q[b * 4 + 2]; o[d + 3] = q[b * 4 + 3]; continue; }
      qmul(_q, 0, q, b * 4, A, b * 4);
      if (PAR[b] < 0) qcopy(o, d, _q, 0); else qinvmul(o, d, A, PAR[b] * 4, _q, 0);
    }
    if (from === 0) { const k = 1 / this.hipHeight; out.hips[0] = (pose.p[0] - this.bind[0]) * k; out.hips[1] = (pose.p[1] - this.bind[1]) * k; out.hips[2] = (pose.p[2] - this.bind[2]) * k; }
    return out;
  }
  read(src, pose) {
    const q = pose.q, o = src.q, A = this.A;
    for (let b = 0; b < NB; b++) {
      const d = KIT[b] * 4;
      if (!this.fixed) { qcopy(q, b * 4, o, d); continue; }
      if (PAR[b] < 0) qcopy(_q, 0, o, d); else qmul(_q, 0, A, PAR[b] * 4, o, d);
      qmulinv(q, b * 4, _q, 0, A, b * 4);
    }
    const k = this.hipHeight;
    pose.p[0] = this.bind[0] + src.hips[0] * k; pose.p[1] = this.bind[1] + src.hips[1] * k; pose.p[2] = this.bind[2] + src.hips[2] * k;
    return pose;
  }

  fk(pose, from = 0, to = NB) {
    const q = pose.q, wq = this.wq, wp = this.wp, o = this.off;
    for (let b = from; b < to; b++) {
      const p = PAR[b], i = b * 4, j = b * 3;
      if (p < 0) { qcopy(wq, 0, q, 0); wp[0] = pose.p[0]; wp[1] = pose.p[1]; wp[2] = pose.p[2]; continue; }
      qmul(wq, i, wq, p * 4, q, i);
      qrot(_v, 0, wq, p * 4, o[j], o[j + 1], o[j + 2]);
      wp[j] = wp[p * 3] + _v[0]; wp[j + 1] = wp[p * 3 + 1] + _v[1]; wp[j + 2] = wp[p * 3 + 2] + _v[2];
    }
    return this;
  }
  fkLimb(pose, L) { this.fk(pose, L.u, L.arm ? L.e + 1 : L.e + 2); }
  setWorld(pose, b, wq, k = 0) {
    const p = PAR[b];
    if (p < 0) qcopy(pose.q, 0, wq, k); else qinvmul(pose.q, b * 4, this.wq, p * 4, wq, k);
    qcopy(this.wq, b * 4, wq, k);
  }
  // Apply a model-space delta rotation to bone b (children follow on the next fk).
  addWorld(pose, b, d, k = 0) { qmul(_q2, 0, d, k, this.wq, b * 4); this.setWorld(pose, b, _q2, 0); }
  point(o, i, b, x, y, z) {
    qrot(o, i, this.wq, b * 4, x, y, z);
    o[i] += this.wp[b * 3]; o[i + 1] += this.wp[b * 3 + 1]; o[i + 2] += this.wp[b * 3 + 2]; return o;
  }

  // Two-bone IK with an explicit bend direction. Rebuilds the limb about its hinge.
  ik(pose, n, tx, ty, tz, px, py, pz, keepEnd = true, w = 1, soft = 0.02) {
    const L = this.limbs[n], wp = this.wp, wq = this.wq, { u, l, e, la, lb } = L;
    const ax = wp[u * 3], ay = wp[u * 3 + 1], az = wp[u * 3 + 2];
    let dx = tx - ax, dy = ty - ay, dz = tz - az; const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-6) return 0;
    dx /= d; dy /= d; dz /= d;
    const max = la + lb, lim = max * 0.9995, s0 = max * (1 - soft);
    let reach = d;
    if (soft > 0 && d > s0) { const r = lim - s0; reach = s0 + r * (1 - Math.exp(-(d - s0) / r)); } else if (d > lim) reach = lim;
    const min = Math.abs(la - lb) + max * 0.12; if (reach < min) reach = min;
    let bx, by, bz;
    if (px === null || px === undefined) {
      bx = wp[l * 3] - ax; by = wp[l * 3 + 1] - ay; bz = wp[l * 3 + 2] - az;
      qrot(_v, 0, wq, u * 4, L.pole[0], L.pole[1], L.pole[2]);
      const k = 0.15 * la; bx += _v[0] * k; by += _v[1] * k; bz += _v[2] * k;
    } else { bx = px; by = py; bz = pz; }
    let dd = bx * dx + by * dy + bz * dz; bx -= dx * dd; by -= dy * dd; bz -= dz * dd;
    let bl = Math.sqrt(bx * bx + by * by + bz * bz);
    if (bl < 1e-5) { bx = 0; by = L.arm ? -1 : 0; bz = L.arm ? -0.3 : 1; dd = bx * dx + by * dy + bz * dz; bx -= dx * dd; by -= dy * dd; bz -= dz * dd; bl = Math.sqrt(bx * bx + by * by + bz * bz); if (bl < 1e-4) { bx = 1; by = 0; bz = 0; bl = 1; } }
    bx /= bl; by /= bl; bz /= bl;
    const ca = clamp((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const ux = dx * ca + bx * sa, uy = dy * ca + by * sa, uz = dz * ca + bz * sa;
    let lx = dx * reach - ux * la, ly = dy * reach - uy * la, lz = dz * reach - uz * la;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= ll; ly /= ll; lz /= ll;
    const hx = -(dy * bz - dz * by), hy = -(dz * bx - dx * bz), hz = -(dx * by - dy * bx);
    const ex = wq[e * 4], ey = wq[e * 4 + 1], ez = wq[e * 4 + 2], ew = wq[e * 4 + 3];
    const { da, db, h } = L;
    qalign(_q, 0, da[0], da[1], da[2], h[0], h[1], h[2], ux, uy, uz, hx, hy, hz);
    if (w < 1) qnlerp(_q, 0, wq, u * 4, _q, 0, w);
    this.setWorld(pose, u, _q);
    qalign(_q, 0, db[0], db[1], db[2], h[0], h[1], h[2], lx, ly, lz, hx, hy, hz);
    if (w < 1) { qmul(_q2, 0, wq, u * 4, pose.q, l * 4); qnlerp(_q, 0, _q2, 0, _q, 0, w); }
    this.setWorld(pose, l, _q);
    if (keepEnd) { _q[0] = ex; _q[1] = ey; _q[2] = ez; _q[3] = ew; this.setWorld(pose, e, _q); }
    this.fkLimb(pose, L);
    return d - reach;
  }

  // Gentler IK that swings the existing limb onto the target and keeps its twist.
  ikSwing(pose, n, tx, ty, tz, keepEnd = true) {
    const L = this.limbs[n], wp = this.wp, wq = this.wq, { u, l, e, la, lb } = L;
    const ax = wp[u * 3], ay = wp[u * 3 + 1], az = wp[u * 3 + 2];
    let mx = wp[l * 3] - ax, my = wp[l * 3 + 1] - ay, mz = wp[l * 3 + 2] - az;
    let cx = wp[e * 3] - ax, cy = wp[e * 3 + 1] - ay, cz = wp[e * 3 + 2] - az;
    let dx = tx - ax, dy = ty - ay, dz = tz - az;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), c = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (d < 1e-6 || c < 1e-6) return;
    dx /= d; dy /= d; dz /= d; cx /= c; cy /= c; cz /= c;
    const reach = Math.max(Math.min(d, (la + lb) * 0.9995), Math.abs(la - lb) + 0.05);
    let dd = mx * cx + my * cy + mz * cz, bx = mx - cx * dd, by = my - cy * dd, bz = mz - cz * dd;
    qrot(_v, 0, wq, u * 4, L.pole[0], L.pole[1], L.pole[2]);
    const k = 0.03 * la; bx += _v[0] * k; by += _v[1] * k; bz += _v[2] * k;
    dd = bx * cx + by * cy + bz * cz; bx -= cx * dd; by -= cy * dd; bz -= cz * dd;
    const bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const ca = clamp((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const ux = cx * ca + bx * sa, uy = cy * ca + by * sa, uz = cz * ca + bz * sa;
    let lx = cx * reach - ux * la, ly = cy * reach - uy * la, lz = cz * reach - uz * la;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= ll; ly /= ll; lz /= ll;
    const ox = (cx * c - mx) / lb, oy = (cy * c - my) / lb, oz = (cz * c - mz) / lb;
    const ex = wq[e * 4], ey = wq[e * 4 + 1], ez = wq[e * 4 + 2], ew = wq[e * 4 + 3];
    qfromto(_sw, 0, cx, cy, cz, dx, dy, dz);
    qfromto(_q, 0, mx / la, my / la, mz / la, ux, uy, uz); qmul(_q, 0, _q, 0, wq, u * 4); qmul(_q, 0, _sw, 0, _q, 0);
    this.setWorld(pose, u, _q);
    qfromto(_q, 0, ox, oy, oz, lx, ly, lz); qmul(_q, 0, _q, 0, wq, l * 4); qmul(_q, 0, _sw, 0, _q, 0);
    this.setWorld(pose, l, _q);
    if (keepEnd) { _q[0] = ex; _q[1] = ey; _q[2] = ez; _q[3] = ew; this.setWorld(pose, e, _q); }
    this.fkLimb(pose, L);
  }
}

export const refSkel = new Skel();

// Share wrist roll with the forearm twist bones when nobody else drives them.
export function driveTwist(q) {
  for (let s = 0; s < 2; s++) {
    const S = s ? 'R' : 'L', h = BONE['hand' + S] * 4;
    qaxis(q, BONE['twist' + S] * 4, 1, 0, 0, qtwist(q, h, 1, 0, 0) * 0.6);
    qaxis(q, BONE['uatwist' + S] * 4, 1, 0, 0, -qtwist(q, BONE['ua' + S] * 4, 1, 0, 0) * 0.6);
    qaxis(q, BONE['thtwist' + S] * 4, 0, 1, 0, -qtwist(q, BONE['th' + S] * 4, 0, 1, 0) * 0.6);
  }
}
