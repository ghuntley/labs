// Full-body posing by inverse kinematics. A pose names where the pelvis sits,
// how the trunk bends and where each hand and foot goes; the solver turns
// that into joint rotations for any body built on the shared skeleton.
import { Pose, TRACKS, TI, NT, matToQ } from './anim.js';
import { qmul, qaxis, qeuler, qinv, qrot, qfromTo, qslerp, norm, cross, dot, sub, add, scale, madd } from './math.js';

const D2R = Math.PI / 180;
const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
// Rest positions of the reference body (1.78 m), used when no model is at hand.
const REF = [[0, 0.966, 0], [0, 1.055, -0.033], [0, 1.196, -0.024], [0, 1.328, -0.033], [0, 1.527, 0.009], [0, 1.625, 0.049],
  [0.023, 1.45, 0.019], [0.252, 1.421, 0.015], [0.515, 1.421, 0.015], [0.783, 1.421, 0.015],
  [-0.023, 1.45, 0.019], [-0.252, 1.421, 0.015], [-0.515, 1.421, 0.015], [-0.783, 1.421, 0.015],
  [0.111, 0.961, -0.011], [0.111, 0.52, -0.011], [0.111, 0.073, -0.011], [0.115, 0.008, 0.116],
  [-0.111, 0.961, -0.011], [-0.111, 0.52, -0.011], [-0.111, 0.073, -0.011], [-0.115, 0.008, 0.116]];
export const REF_H = 1.8;
const len = v => Math.hypot(v[0], v[1], v[2]);
const eul = e => (e ? qeuler((e[0] || 0) * D2R, (e[1] || 0) * D2R, (e[2] || 0) * D2R) : [0, 0, 0, 1]);

function frameQ(d0, r0, d1, r1) {
  const basis = (d, r) => { const x = norm(d); let y = madd(r, x, -dot(r, x)); if (len(y) < 1e-4) { y = Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; y = madd(y, x, -dot(y, x)); } y = norm(y); return [x, y, cross(x, y)]; };
  const A = basis(d0, r0), B = basis(d1, r1);
  return matToQ([0, 1, 2].map(i => [0, 1, 2].map(j => B[0][i] * A[0][j] + B[1][i] * A[1][j] + B[2][i] * A[2][j])));
}

export const LIMBS = {
  handL: { a: TI.upperArmL, b: TI.foreArmL, c: TI.handL, sg: 1, arm: true }, handR: { a: TI.upperArmR, b: TI.foreArmR, c: TI.handR, sg: -1, arm: true },
  footL: { a: TI.thighL, b: TI.shinL, c: TI.footL, sg: 1, arm: false }, footR: { a: TI.thighR, b: TI.shinR, c: TI.footR, sg: -1, arm: false },
};
const LIMB_KEY = { handL: 'L', handR: 'R', footL: 'l', footR: 'r' };
const POLE_KEY = { handL: 'eL', handR: 'eR', footL: 'kl', footR: 'kr' };
const REF_HIP = REF[0][1] * REF_H / 1.78, REF_ARM = 0.531 * REF_H / 1.78, REF_LEG = 0.888 * REF_H / 1.78;
/** Lean the trunk in fighter axes: [toward +z, toward +x] degrees. */
const leanQ = l => (l ? qmul(qaxis(1, 0, 0, (l[0] || 0) * D2R), qaxis(0, 0, 1, -(l[1] || 0) * D2R)) : [0, 0, 0, 1]);

/** Proportions of one body, in units where the body is REF_H tall. */
export class Rig {
  constructor(ch) {
    let rest = REF, k = REF_H / 1.78;
    if (ch) { k = REF_H / ch.height; rest = TRACKS.map(n => ch.bones[ch.bi[n]].pos); }
    rest = rest.map(p => scale(p, k));
    this.hipH = rest[0][1];
    this.off = rest.map((p, i) => (PAR[i] < 0 ? [0, 0, 0] : sub(p, rest[PAR[i]])));
    this.len = {};
    for (const [n, L] of Object.entries(LIMBS)) this.len[n] = [len(this.off[L.b]), len(this.off[L.c])];
    this.ankle = rest[TI.footL][1];
    // Proportions relative to the body the poses were written for.
    this.kHip = this.hipH / REF_HIP; this.kArm = (this.len.handL[0] + this.len.handL[1]) / REF_ARM; this.kLeg = (this.len.footL[0] + this.len.footL[1]) / REF_LEG;
    this.cache = new Map();
    this.wq = Array.from({ length: NT }, () => [0, 0, 0, 1]); this.wp = Array.from({ length: NT }, () => [0, 0, 0]);
  }
  /** Forward kinematics in rig units. Returns shared scratch arrays. */
  fk(P, upto = NT) {
    const wq = this.wq, wp = this.wp, h = this.hipH;
    for (let i = 0; i < upto; i++) {
      const p = PAR[i];
      if (p < 0) { wq[i] = P.get(i); wp[i] = [P.root[0] * h, P.root[1] * h, P.root[2] * h]; }
      else { wq[i] = qmul(wq[p], P.get(i)); wp[i] = add(wp[p], qrot(wq[p], this.off[i])); }
    }
    return this;
  }
  joint(P, name) { const i = TI[name]; this.fk(P, i + 1); return this.wp[i]; }

  /** Bend a two-bone limb so its end reaches `target` (rig space). */
  reach(P, limb, target, pole, w = 1, keepEnd = false) {
    const L = LIMBS[limb], [l1, l2] = this.len[limb];
    this.fk(P, L.c + 1);
    const S = this.wp[L.a], E0 = this.wp[L.b], H0 = this.wp[L.c];
    const tgt = w >= 1 ? target : madd(H0, sub(target, H0), w);
    let to = sub(tgt, S), d = len(to);
    if (d < 1e-5) return P;
    const dir = scale(to, 1 / d);
    d = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 0.05, d));
    let pl = pole ?? sub(E0, madd(S, norm(sub(H0, S)), dot(sub(E0, S), norm(sub(H0, S)))));
    pl = madd(pl, dir, -dot(pl, dir));
    if (len(pl) < 1e-3) { pl = L.arm ? [L.sg * 0.5, -1, -0.3] : [0, 0, 1]; pl = madd(pl, dir, -dot(pl, dir)); if (len(pl) < 1e-3) pl = cross(dir, [1, 0, 0]); }
    pl = norm(pl);
    const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const E = add(madd(S, dir, a), scale(pl, h)), H = madd(S, dir, d);
    const u = norm(sub(E, S)), f = norm(sub(H, E));
    const pq = this.wq[PAR[L.a]], endQ = this.wq[L.c], endL = P.get(L.c);
    let wa;
    if (L.arm) { const ax = [L.sg, 0, 0]; wa = frameQ(ax, cross(ax, [0, 0, 1]), u, cross(dir, scale(pl, -1))); }
    else wa = frameQ([0, -1, 0], cross([0, -1, 0], [0, 0, -1]), u, cross(pl, dir));
    const wb = qmul(qfromTo(u, f), wa);
    P.set(L.a, qmul(qinv(pq), wa)); P.set(L.b, qmul(qinv(wa), wb));
    if (keepEnd) P.set(L.c, qmul(qinv(wb), endQ)); else P.set(L.c, endL);
    return P;
  }

  /** Solve a pose description. */
  solve(d) {
    let P = this.cache.get(d); if (P) return P;
    P = new Pose();
    const a0 = d.at ?? [0, 0.9, 0];
    // Short-legged bodies sit lower when standing on the floor.
    const lift = (this.hipH - REF_HIP) * Math.min(1, Math.max(0, (a0[1] - 0.3) / 0.5));
    const at = [a0[0], a0[1] + lift, a0[2]];
    P.root = [at[0] / this.hipH, at[1] / this.hipH, at[2] / this.hipH];
    const body = d.lean ? qmul(leanQ(d.lean), eul(d.body)) : eul(d.body);
    P.set(TI.hips, body);
    const b = d.bend ?? [0, 0, 0];
    for (const [n, k] of [['spine', 0.3], ['chest', 0.35], ['upperChest', 0.35]]) P.set(TI[n], eul([(b[0] || 0) * k, (b[1] || 0) * k, (b[2] || 0) * k]));
    this.fk(P, 4);
    const chest = this.wq[TI.upperChest];
    // Head: by default it stays level and looks ahead, within the neck's limits.
    let hq;
    if (d.neck) hq = qmul(chest, eul(d.neck));
    else {
      const want = eul(d.look ?? [0, 0, 0]);
      let rel = qmul(qinv(chest), want); if (rel[3] < 0) rel = rel.map(v => -v);
      const ang = 2 * Math.acos(Math.min(1, rel[3])), max = 80 * D2R;
      hq = qmul(chest, ang > max ? qslerp([0, 0, 0, 1], rel, max / ang) : rel);
    }
    const rel = qmul(qinv(chest), hq);
    P.set(TI.neck, qslerp([0, 0, 0, 1], rel, 0.4)); P.set(TI.head, qmul(qinv(P.get(TI.neck)), rel));

    for (const limb of ['handL', 'handR', 'footL', 'footR']) {
      const L = LIMBS[limb], sg = L.sg, spec = d[LIMB_KEY[limb]];
      const frameQ_ = L.arm ? chest : body;
      const kl = L.arm ? this.kArm : this.kLeg, [l1, l2] = this.len[limb];
      const local = v => qrot(frameQ_, [v[0] * sg, v[1], v[2]]);
      this.fk(P, L.a + 1);
      let S = this.wp[L.a];
      let T, pole = d[POLE_KEY[limb]];
      if (pole && pole.c) pole = local(pole.c);
      const dirs = spec && (spec.d || spec.g);
      const place = S => {
        if (!spec) return L.arm ? add(S, local([0.08 * kl, -0.48 * kl, 0.08 * kl])) : add(S, local([0.03, -0.86 * kl, 0]));
        if (Array.isArray(spec)) return spec.length === 2 ? [spec[0], this.ankle, spec[1]] : spec;
        if (spec.c) return add(S, scale(local(spec.c), kl));
        if (spec.o) return add(S, scale(spec.o, kl)); // offset from the joint in fighter axes
        if (spec.m) return add(at, qrot(body, spec.m)); // offset from the pelvis in pelvis axes
        if (dirs) { // directions of the upper and lower bone
          const f = spec.d ? v => norm(local(v)) : norm;
          const u = f(dirs[0]), w = f(dirs[1] ?? dirs[0]), E = madd(S, u, l1), H = madd(E, w, l2);
          const ax = norm(sub(H, S)), off = sub(E, S), pp = madd(off, ax, -dot(off, ax));
          if (!pole && len(pp) > 0.01) pole = pp;
          return H;
        }
        return S;
      };
      T = place(S);
      if (!pole) pole = L.arm ? local([0.55, -1, -0.35]) : local([0.25, 0.1, 1]);
      if (L.arm) {
        // The collarbone follows the arm.
        const dirL = qrot(qinv(chest), norm(sub(T, S)));
        const up = Math.max(0, dirL[1]) * 0.4, fw = Math.max(-0.5, dirL[2]) * 0.22;
        P.set(L.a - 1, qmul(qaxis(0, 0, 1, up * sg), qaxis(0, 1, 0, -fw * sg)));
        if (dirs || spec?.c || spec?.o) { this.fk(P, L.a + 1); S = this.wp[L.a]; T = place(S); }
      }
      this.reach(P, limb, T, pole);
      this.fk(P, L.c + 1);
      if (L.arm) {
        const palm = d['p' + LIMB_KEY[limb]];
        let wb = this.wq[L.b], wc = wb;
        const f = qrot(wb, [sg, 0, 0]);
        if (palm) {
          const cur = qrot(wb, [0, -1, 0]), A = norm(madd(cur, f, -dot(cur, f))), B = norm(madd(palm, f, -dot(palm, f)));
          const ang = Math.atan2(dot(cross(A, B), f), dot(A, B));
          wc = qmul(qaxis(f[0], f[1], f[2], ang), wb); wb = qmul(qaxis(f[0], f[1], f[2], ang * 0.6), wb);
          P.set(L.b, qmul(qinv(this.wq[L.a]), wb));
        }
        P.set(L.c, qmul(qinv(wb), wc));
        if (d['w' + LIMB_KEY[limb]]) P.set(L.c, qmul(P.get(L.c), qaxis(0, 0, 1, d['w' + LIMB_KEY[limb]] * D2R * sg)));
      } else {
        const fp = d['f' + LIMB_KEY[limb]];
        const planted = fp === undefined && Array.isArray(spec) && T[1] < this.ankle + 0.06;
        if (planted) {
          const fw = qrot(this.wq[L.a], [0, 0, 1]);
          const yaw = d['y' + LIMB_KEY[limb]] !== undefined ? d['y' + LIMB_KEY[limb]] * D2R : Math.atan2(fw[0], fw[2]);
          P.set(L.c, qmul(qinv(this.wq[L.b]), qaxis(0, 1, 0, yaw)));
        } else P.set(L.c, qaxis(1, 0, 0, (fp ?? 35) * D2R));
      }
    }
    const fist = d.fist ?? 1;
    P.fist = Array.isArray(fist) ? [...fist] : [fist, fist];
    // Remember planted feet so they stay put between keys.
    P.plant = ['footL', 'footR'].map(n => { const k = LIMB_KEY[n], s = d[k]; return Array.isArray(s) && d['f' + k] === undefined && (s.length === 2 || s[1] < this.ankle + 0.06) ? this.joint(P, n) : null; });
    this.cache.set(d, P);
    return P;
  }
}
export const REF_RIG = new Rig();

const mx = v => (Array.isArray(v) ? (v.length === 2 ? [-v[0], v[1]] : [-v[0], v[1], v[2]]) : v && v.o ? { o: mx(v.o) } : v && v.m ? { m: mx(v.m) } : v && v.g ? { g: v.g.map(mx) } : v && v.w ? { w: mx(v.w) } : v);
const mr = e => e && [e[0] || 0, -(e[1] || 0), -(e[2] || 0)];
/** Mirror a pose description left to right. */
export function mirror(d) {
  const o = { ...d };
  if (d.at) o.at = mx(d.at);
  if (d.lean) o.lean = [d.lean[0] || 0, -(d.lean[1] || 0)];
  for (const k of ['body', 'bend', 'look', 'neck']) if (d[k]) o[k] = mr(d[k]);
  for (const [a, b] of [['L', 'R'], ['l', 'r'], ['eL', 'eR'], ['kl', 'kr'], ['pL', 'pR']]) { delete o[a]; delete o[b]; if (d[a]) o[b] = mx(d[a]); if (d[b]) o[a] = mx(d[b]); }
  for (const [a, b] of [['wL', 'wR'], ['fl', 'fr'], ['yl', 'yr']]) { delete o[a]; delete o[b]; const s = a === 'yl' ? -1 : 1; if (d[a] !== undefined) o[b] = d[a] * s; if (d[b] !== undefined) o[a] = d[b] * s; }
  if (Array.isArray(d.fist)) o.fist = [d.fist[1], d.fist[0]];
  return o;
}
export const otherSide = n => (n && /[LR]$/.test(n) ? n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L') : n);
