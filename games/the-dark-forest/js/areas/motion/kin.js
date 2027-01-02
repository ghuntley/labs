// Forward and inverse kinematics on one body's own skeleton. Pure arithmetic; positions are in body metres.
import { TRACKS, TI, TPARENT, NT, frameQ } from '../../anim.js';
import { qmul, qinv, qrot, qfromTo, qaxis, qslerp, norm, cross, dot, sub, add, scale, madd, len } from '../../math.js';

const SIDES = ['L', 'R'];
export const LEG = SIDES.map(s => [TI['thigh' + s], TI['shin' + s], TI['foot' + s]]);
export const ARM = SIDES.map(s => [TI['upperArm' + s], TI['foreArm' + s], TI['hand' + s]]);

export class Body {
  constructor(def) {
    const J = def.J, at = n => { const i = def.bi[n] * 3; return [J[i], J[i + 1], J[i + 2]]; };
    this.J = TRACKS.map(at); this.hip = this.J[0][1]; this.z0 = this.J[0][2];
    this.off = this.J.map((j, i) => (i ? sub(j, this.J[TPARENT[i]]) : [0, 0, 0]));
    this.W = TRACKS.map(() => [0, 0, 0, 1]); this.P = TRACKS.map(() => [0, 0, 0]);
    this.len = [...LEG, ...ARM].map(([a, b, c]) => [len(this.off[b]), len(this.off[c])]);
    this.ankle = this.J[TI.footL][1]; this.toe = this.J[TI.toeL][1];
    this.eye = def.eye ? sub(def.eye, this.J[TI.head]) : [0, 0.06, 0.09];
    this.lift = 0;
  }
  // Solve world rotations and positions of a pose.
  fk(p) {
    const L = this.hip, W = this.W, P = this.P, q = p.q;
    for (let i = 0; i < NT; i++) {
      const o = i * 4, l = [q[o], q[o + 1], q[o + 2], q[o + 3]], par = TPARENT[i];
      if (par < 0) { W[i] = l; P[i][0] = p.root[0] * L; P[i][1] = p.root[1] * L + this.lift; P[i][2] = p.root[2] * L + this.z0; }
      else { qmul(W[par], l, W[i]); qrot(W[par], this.off[i], P[i]); P[i][0] += P[par][0]; P[i][1] += P[par][1]; P[i][2] += P[par][2]; }
    }
    return this;
  }
  at(n) { return this.P[typeof n === 'number' ? n : TI[n]]; }
  // A point fixed to a bone, given in that bone's rest frame.
  on(n, v) { const i = typeof n === 'number' ? n : TI[n]; return add(this.P[i], qrot(this.W[i], v)); }
  eyes() { return this.on(TI.head, this.eye); }
  setW(p, i, w) { const par = TPARENT[i]; p.set(i, par < 0 ? w : qmul(qinv(this.W[par]), w)); this.W[i] = w.slice(); }
  // Turn a bone in body space. Children follow.
  turn(p, i, q) { this.setW(p, i, qmul(q, this.W[i])); this.fk(p); }

  // Bring the end of limb `k` (0, 1 legs; 2, 3 arms) to `target`. `pole` says where the middle joint points.
  reach(p, k, target, pole, w = 1, keep = true) {
    if (w <= 0.001) return;
    const arm = k >= 2, [a, b, c] = arm ? ARM[k - 2] : LEG[k], [l1, l2] = this.len[k], sg = k % 2 ? -1 : 1;
    const A = this.P[a], B = this.P[b], C = this.P[c];
    const T = w < 1 ? madd(C, sub(target, C), w) : target;
    const d = sub(T, A), dist = Math.max(0.05, Math.min((l1 + l2) * 0.999, len(d))), u = norm(d);
    const x = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const ax = arm ? [sg, 0, 0] : [0, -1, 0], hg = arm ? [0, -sg, 0] : [1, 0, 0];
    let pl = pole;
    if (!pl || w < 1) {
      // the bend the pose already has, steadied by the hinge when the limb is nearly straight
      const cur = norm(sub(C, A)), off = sub(B, A), bend = madd(off, cur, -dot(off, cur)), hint = cross(qrot(this.W[a], ax), qrot(this.W[a], hg));
      pl = madd(bend, hint, 0.02);
      if (pole) pl = madd(scale(norm(pl), 1 - w), norm(pole), w);
    }
    pl = norm(madd(pl, u, -dot(pl, u)));
    const K = add(A, madd(scale(u, x), pl, h)), E = madd(A, u, dist);
    const du = norm(sub(K, A)), dl = norm(sub(E, K)), nh = norm(cross(pl, u));
    const end = this.W[c].slice(), oldL = this.W[b].slice();
    let U = qmul(qfromTo(norm(sub(B, A)), du), this.W[a]), Lw = qmul(qfromTo(norm(sub(C, B)), dl), oldL);
    if (pole) {
      // roll the upper bone so that the hinge lies across the new bend
      const R = frameQ(ax, hg, du, nh); U = w < 1 ? qslerp(U, R, w) : R;
      const L2 = qmul(qfromTo(du, dl), U); Lw = w < 1 ? qmul(qfromTo(qrot(qslerp(Lw, L2, w), ax), dl), qslerp(Lw, L2, w)) : L2;
    }
    this.setW(p, a, U); this.setW(p, b, Lw);
    if (keep) this.setW(p, c, end);
    this.fk(p);
  }
  // Orient a hand: fingers along `dir`, palm facing `palm`. Half the twist goes to the forearm.
  hand(p, side, dir, palm, w = 1) {
    if (w <= 0.001) return;
    const [, b, c] = ARM[side], sg = side ? -1 : 1;
    let H = frameQ([sg, 0, 0], [0, -1, 0], norm(dir), palm);
    if (w < 1) H = qslerp(this.W[c], H, w);
    const loc = qmul(qinv(this.W[b]), H), s = loc[3] < 0 ? -1 : 1, ang = 2 * Math.atan2(loc[0] * s, loc[3] * s);
    this.setW(p, b, qmul(this.W[b], qaxis(1, 0, 0, ang * 0.5))); this.setW(p, c, H);
  }
}
