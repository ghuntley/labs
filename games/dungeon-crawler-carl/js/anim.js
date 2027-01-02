// Procedural skeletal animation: gait with planted feet, two-bone IK, keyed action poses.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, TAU } from '../core/util.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _g = V();
const _q = Q(), _q2 = Q(), _q3 = Q(), _m = new THREE.Matrix4(), _eu = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export const ease = {
  lin: t => t, io: t => t * t * (3 - 2 * t), out: t => 1 - (1 - t) ** 3, in: t => t * t * t,
  snap: t => 1 - (1 - t) ** 4, back: t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};

/** Two-bone chain solved in model space. */
export class Limb {
  constructor(rig, a, b, c) {
    this.a = rig.b[a]; this.b = rig.b[b]; this.c = rig.b[c];
    const A = rig.rest[a], B = rig.rest[b], C = rig.rest[c];
    this.d1 = B.clone().sub(A); this.l1 = this.d1.length(); this.d1.normalize();
    this.d2 = C.clone().sub(B); this.l2 = this.d2.length(); this.d2.normalize();
    this.len = this.l1 + this.l2;
  }
  /** root: model-space position of joint a; pq: parent's model-space rotation. Returns model rotation of b in outQ. */
  solve(root, pq, target, pole, outQ, outPos) {
    const dir = _a.subVectors(target, root); let d = dir.length();
    d = clamp(d, Math.abs(this.l1 - this.l2) + 1e-3, this.len * 0.999);
    dir.normalize();
    const along = (this.l1 * this.l1 - this.l2 * this.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, this.l1 * this.l1 - along * along));
    const bend = _b.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1).addScaledVector(dir, -dir.z);
    bend.normalize();
    const u = _c.copy(dir).multiplyScalar(along).addScaledVector(bend, h).normalize();
    const elbow = _d.copy(root).addScaledVector(u, this.l1);
    outPos.copy(root).addScaledVector(dir, d);
    const w = _e.subVectors(outPos, elbow).normalize();
    // keep the hinge consistent: build both frames from the bend plane
    const n = _f.crossVectors(dir, bend).normalize();
    this.frame(this.r1 ||= this.restFrame(this.d1, this.restN), u, n, _q);
    this.frame(this.r2 ||= this.restFrame(this.d2, this.restN), w, n, outQ);
    this.a.quaternion.copy(pq).invert().multiply(_q);
    this.b.quaternion.copy(_q).invert().multiply(outQ);
    return outQ;
  }
  restFrame(d, n) {
    const z = _g.crossVectors(n, d).normalize(), x = new THREE.Vector3().crossVectors(d, z);
    return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, d, z)).invert();
  }
  frame(inv, d, n, out) {
    const z = _g.crossVectors(n, d).normalize();
    _tmp.crossVectors(d, z);
    return out.setFromRotationMatrix(_m.makeBasis(_tmp, d, z)).multiply(inv);
  }
  hinge(bendDir) { this.restN = new THREE.Vector3().crossVectors(this.d1, bendDir).normalize(); return this; }
}
const _tmp = V();

// ------------------------------------------------------------------ poses
// Channels. Positions are in arm lengths from between the shoulders; x right-handed model space (+x = left).
const CH = ['hx', 'hy', 'hz', 'hp', 'hyaw', 'hroll', 'sp', 'syaw', 'sroll', 'np', 'nyaw', 'jaw',
  'rx', 'ry', 'rz', 'rdx', 'rdy', 'rdz', 'rex', 'rey', 'rez',
  'lx', 'ly', 'lz', 'ldx', 'ldy', 'ldz', 'lex', 'ley', 'lez',
  'two', 'fz', 'fx', 'spin', 'air', 'crouch'];
const I = Object.fromEntries(CH.map((c, i) => [c, i]));
const N = CH.length;

/** Compact pose literal -> channel array. r/l: [x,y,z, dx,dy,dz, ex,ey,ez]. */
export function P(o, base) {
  const p = base ? Float32Array.from(base) : new Float32Array(N);
  const put = (k, v) => { if (v) for (let i = 0; i < v.length; i++) p[I[k] + i] = v[i]; };
  put('hx', o.h); put('hp', o.hr); put('sp', o.s); put('np', o.n); put('rx', o.r); put('lx', o.l);
  for (const k of ['jaw', 'two', 'fz', 'fx', 'spin', 'air', 'crouch']) if (o[k] !== undefined) p[I[k]] = o[k];
  return p;
}
function mix(out, a, b, t) { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }

// Stances per grip style. Right hand is at -x.
const S = {};
S.axe = P({ h: [0, -0.07, 0], hr: [0.05, -0.3, 0], s: [0.14, -0.1, 0], n: [-0.12, 0.38], r: [-0.55, -0.85, 0.6, 0.75, 0.5, 0.45, 0.3, -0.8, 0.5], l: [0.5, -0.7, 0.3, 0, 0.3, 1, 0, -1, 0.3], two: 1, fz: 0.28, fx: 0.1 });
S.twin = P({ h: [0, -0.12, 0], hr: [0.1, -0.2, 0], s: [0.26, 0, 0], n: [-0.3, 0.2], r: [-0.85, -0.7, 0.5, -0.25, 0.35, 1, 0, -1, 0.3], l: [0.85, -0.62, 0.7, 0.25, 0.4, 1, 0, -1, 0.3], fz: 0.32, fx: 0.12 });
S.bow = P({ h: [0, -0.05, 0], hr: [0.03, -0.4, 0], s: [0.1, -0.1, 0], n: [-0.08, 0.5], r: [-0.75, -0.85, 0.25, 0, 0.2, 1, 0, -1, 0], l: [0.9, -0.6, 0.55, 0.25, 0.9, 0.35, 0.3, -0.35, 0.9], fz: 0.25, fx: 0.08 });
S.staff = P({ h: [0, -0.04, 0], hr: [0.03, -0.15, 0], s: [0.1, 0, 0], n: [-0.1, 0.15], r: [-1.0, -0.6, 0.75, -0.15, 1, 0.12, 0, -0.1, 1], l: [0.8, -0.8, 0.4, 0.1, 0.5, 0.8, 0, -0.8, 0.5], fz: 0.18, fx: 0.08 });
S.sword = P({ h: [0, -0.06, 0], hr: [0.05, 0.25, 0], s: [0.12, 0.1, 0], n: [-0.1, -0.3], r: [-0.75, -0.7, 0.4, -0.1, 0.6, 0.8, 0, -0.8, 0.6], l: [0.42, -0.5, 0.62, 0, 1, 0.1, -0.2, 0, 1], fz: 0.25, fx: 0.08 });
S.xbow = P({ h: [0, -0.05, 0], hr: [0.03, -0.3, 0], s: [0.08, -0.1, 0], n: [-0.05, 0.4], r: [-0.3, -0.5, 0.55, 0, 1, 0.2, 0.2, -0.2, 1], l: [-0.1, -0.55, 0.95, 0, 0.3, 1, 0, -1, 0.3], fz: 0.2, fx: 0.08 });
S.club = P({ h: [0, -0.06, 0], hr: [0.08, -0.2, 0], s: [0.18, 0, 0], n: [-0.2, 0.2], r: [-0.95, -0.8, 0.4, -0.15, 0.45, 0.9, 0, -0.9, 0.45], l: [0.95, -0.85, 0.3, 0, 0.2, 1, 0, -1, 0.2], fz: 0.2, fx: 0.1 });
S.fist = P({ h: [0, -0.06, 0], hr: [0.1, 0, 0], s: [0.2, 0, 0], n: [-0.25, 0], r: [-0.95, -0.9, 0.35, 0, 0.1, 1, 0, -1, 0.1], l: [0.95, -0.9, 0.35, 0, 0.1, 1, 0, -1, 0.1], fz: 0.15, fx: 0.1 });
S.caster = P({ h: [0, -0.03, 0], hr: [0, 0, 0], s: [0.05, 0, 0], n: [0, 0], r: [-0.65, -0.75, 0.4, 0, 0.7, 0.7, 0, -0.7, 0.7], l: [0.6, -0.65, 0.5, 0, 0.5, 0.8, 0, -0.8, 0.5], fz: 0.12, fx: 0.05 });
S.calm = P({ h: [0, -0.01, 0], hr: [0, 0, 0], s: [0.04, 0, 0], n: [-0.04, 0], r: [-0.62, -0.95, 0.12, 0, 0.3, 1, 0, -1, 0.3], l: [0.62, -0.95, 0.12, 0, 0.3, 1, 0, -1, 0.3], fz: 0.04, fx: 0.03 });
export const STANCES = S;

// Actions: list of [time 0..1, pose overrides, easing into this key]. `hit` marks the contact.
const K = (base, keys, o = {}) => ({ keys: keys.map(([t, k, e]) => [t, k ? P(k, base) : base, ease[e || 'io']]), ...o });
const A = {};
{
  const b = S.axe;
  const up = { h: [0, -0.02, -0.05], hr: [0, -0.5, 0], s: [-0.12, -0.45, 0.05], n: [0, 0.8], r: [-0.45, 0.45, 0.15, -0.2, 0.45, -0.85, 0, 0.9, 0.45], jaw: 0.5 };
  const mid = { h: [0, -0.06, 0.05], hr: [0.05, -0.2, 0], s: [0.15, -0.1, 0], n: [-0.15, 0.3], r: [-0.2, 0.3, 0.7, 0, 0.9, 0.45, 0, -0.45, 0.9], jaw: 0.8 };
  const down = { h: [0, -0.16, 0.12], hr: [0.15, 0.1, 0], s: [0.42, 0.2, 0], n: [-0.45, -0.3], r: [-0.05, -0.55, 0.95, 0.1, 0.2, 1, 0, -1, 0.2], jaw: 1 };
  A['axe.slash'] = K(b, [[0], [0.3, up, 'out'], [0.4, mid, 'in'], [0.48, down, 'lin'], [0.68, { ...down, r: [0.0, -0.65, 0.9, 0.15, 0.0, 1, 0, -1, 0] }, 'out'], [1]], { dur: 0.62, hit: 0.46 });
  A['axe.slash2'] = K(b, [[0], [0.3, { hr: [0, 0.3, 0], s: [0.05, 0.6, 0], n: [0, -0.8], r: [0.35, 0.05, 0.45, 0.6, 0.5, -0.6, 0.3, 0.3, 0.9] }, 'out'],
    [0.4, { h: [0, -0.1, 0.05], hr: [0.05, 0, 0], s: [0.2, 0.1, 0], n: [-0.2, 0], r: [0.0, -0.15, 0.8, 0.1, 0.3, 1, -1, -0.2, 0.1], jaw: 0.7 }, 'in'],
    [0.48, { h: [0, -0.14, 0.1], hr: [0.1, -0.4, 0], s: [0.35, -0.5, 0], n: [-0.3, 0.8], r: [-0.5, -0.45, 0.7, -0.6, -0.1, 0.8, -0.8, 0, -0.6], jaw: 0.8 }, 'lin'],
    [0.7, { h: [0, -0.14, 0.1], hr: [0.1, -0.5, 0], s: [0.35, -0.65, 0], n: [-0.3, 0.9], r: [-0.65, -0.5, 0.55, -0.85, -0.15, 0.5, -0.5, 0, -0.85] }, 'out'], [1]], { dur: 0.6, hit: 0.46 });
  A['axe.sweep'] = K(b, [[0], [0.32, { h: [0, -0.12, -0.05], hr: [0.05, -0.7, 0], s: [0.1, -0.8, 0], n: [0, 1.1], r: [-0.75, -0.25, 0.1, -0.5, 0.15, -0.85, -0.85, 0, 0.5], jaw: 0.5 }, 'out'],
    [0.4, { h: [0, -0.14, 0.03], hr: [0.08, -0.4, 0], s: [0.2, -0.4, 0], n: [-0.1, 0.6], r: [-0.6, -0.35, 0.6, -0.8, 0.05, 0.6, 0.6, 0, 0.8], jaw: 1 }, 'in'],
    [0.46, { h: [0, -0.16, 0.1], hr: [0.1, -0.1, 0], s: [0.3, 0, 0], n: [-0.25, 0.1], r: [-0.1, -0.4, 0.9, 0.1, 0, 1, 1, 0, -0.1], jaw: 1 }, 'lin'],
    [0.58, { h: [0, -0.16, 0.1], hr: [0.1, 0.5, 0], s: [0.3, 0.7, 0], n: [-0.25, -1], r: [0.6, -0.4, 0.55, 0.95, 0, 0.2, 0.2, 0, -1], jaw: 1 }, 'lin'],
    [0.75, { h: [0, -0.14, 0.08], hr: [0.1, 0.55, 0], s: [0.28, 0.8, 0], n: [-0.25, -1], r: [0.65, -0.42, 0.4, 0.9, 0, -0.3, -0.3, 0, -1] }, 'out'], [1]], { dur: 0.66, hit: 0.48 });
  const spin = { h: [0, -0.14, 0], hr: [0.1, 0, 0], s: [0.2, -0.3, 0], n: [-0.2, 0.3], r: [-0.7, -0.3, 0.55, -0.9, 0.05, 0.45, 0.45, 0, 0.9], l: [0.9, -0.3, 0.1, 0.3, 0.2, 1, 1, 0, 0], two: 0, jaw: 1 };
  A['axe.spin'] = K(b, [[0], [0.15, { ...spin, spin: -0.6 }, 'out'], [0.8, { ...spin, spin: TAU * 2 }, 'lin'], [1, { spin: TAU * 2 }, 'out']], { dur: 0.8, hit: 0.3, full: true });
  const hi2 = { h: [0, 0, -0.05], hr: [-0.08, -0.1, 0], s: [-0.25, -0.1, 0], n: [0, 0.2], r: [-0.15, 0.7, 0.2, 0, 0.5, -0.85, 0, 0.85, 0.5], jaw: 1 };
  const lo2 = { h: [0, -0.22, 0.12], hr: [0.2, 0, 0], s: [0.5, 0, 0], n: [-0.5, 0], r: [0, -0.7, 0.85, 0, -0.2, 1, 0, -1, -0.2], jaw: 1 };
  const sd2 = { hr: [0, -0.6, 0], s: [0.1, -0.8, 0], n: [0, 1.1], r: [-0.75, -0.25, 0.1, -0.6, 0.15, -0.8, -0.8, 0, 0.6], jaw: 0.6 };
  const sw2 = { h: [0, -0.16, 0.1], hr: [0.1, 0.5, 0], s: [0.3, 0.7, 0], n: [-0.25, -1], r: [0.6, -0.4, 0.55, 0.95, 0, 0.1, 0.1, 0, -1] };
  A['axe.windup'] = K(b, [[0], [0.7, hi2, 'out'], [1, { ...hi2, s: [-0.32, -0.1, 0] }]], { dur: 1.2, hit: 1, hold: true });
  A['axe.slam'] = K(b, [[0, hi2], [0.1, mid, 'in'], [0.18, lo2, 'lin'], [0.6, lo2], [1]], { dur: 1.0, hit: 0.18, cut: true });
  A['axe.windside'] = K(b, [[0], [0.7, sd2, 'out'], [1, sd2]], { dur: 1.2, hit: 1, hold: true });
  A['axe.cleave'] = K(b, [[0, sd2], [0.08, { s: [0.2, -0.4, 0], r: [-0.6, -0.35, 0.6, -0.8, 0.05, 0.6, 0.6, 0, 0.8] }, 'in'], [0.15, { h: [0, -0.16, 0.1], s: [0.3, 0, 0], r: [-0.1, -0.4, 0.9, 0.1, 0, 1, 1, 0, -0.1], jaw: 1 }, 'lin'], [0.3, sw2, 'out'], [0.6, sw2], [1]], { dur: 1.0, hit: 0.15, cut: true });
  A['axe.charge'] = K(b, [[0], [0.2, { h: [0, -0.15, 0.1], hr: [0.3, 0, 0], s: [0.5, 0.3, 0], n: [-0.6, -0.3], r: [-0.6, -0.6, -0.1, -0.3, 0.3, -0.9, 0, 1, 0.3], l: [0.4, -0.3, 0.7, 0, 1, 0.2, 0, 0, 1], two: 0, jaw: 1 }],
    [0.8, { h: [0, -0.15, 0.1], hr: [0.3, 0, 0], s: [0.5, 0.3, 0], n: [-0.6, -0.3], r: [-0.6, -0.6, -0.1, -0.3, 0.3, -0.9, 0, 1, 0.3], l: [0.4, -0.3, 0.7, 0, 1, 0.2, 0, 0, 1], two: 0, jaw: 1 }], [1]], { dur: 0.5, hit: 0.8 });
}
const roar = (b, two = 0) => {
  const gather = { h: [0, -0.16, 0], s: [0.45, 0, 0], n: [0.2, 0], r: [-0.3, -0.6, 0.5], l: [0.3, -0.6, 0.5], two: 0 };
  const out = { h: [0, -0.04, 0], hr: [-0.08, 0, 0], s: [-0.3, 0, 0], n: [-0.45, 0], r: [-1.15, 0.15, 0.15, -0.5, 0.85, 0.1, 0, 0, 1], l: [1.15, 0.15, 0.15, 0.5, 0.85, 0.1, 0, 0, 1], two, jaw: 1, fx: 0.2 };
  return K(b, [[0], [0.2, gather, 'out'], [0.36, out, 'back'], [0.78, { ...out, s: [-0.34, 0.05, 0.03] }], [1]], { dur: 1.0, hit: 0.32 });
};
const common = (st, b) => {
  A[st + '.roar'] = roar(b);
  const thr = { s: [0, -0.6, 0], n: [0, 0.6], l: [0.7, 0.1, -0.3, 0, 1, 0, 0, 0, 1], two: 0 };
  A[st + '.throw'] = K(b, [[0], [0.3, thr, 'out'], [0.5, { s: [0.3, 0.5, 0], n: [-0.2, -0.5], l: [0.15, -0.05, 1.0, 0, 0.2, 1, 0, -1, 0], two: 0, jaw: 0.7 }, 'snap'], [0.7, { s: [0.25, 0.4, 0], n: [-0.2, -0.4], l: [0.2, -0.15, 0.95, 0, 0.2, 1, 0, -1, 0], two: 0 }], [1]], { dur: 0.45, hit: 0.45 });
  const dr = { s: [-0.1, 0, 0], n: [-0.5, 0], l: [0.12, 0.12, 0.5, 0, 0.6, -0.8, 0, 0.8, 0.6], two: 0, jaw: 0.6 };
  A[st + '.drink'] = K(b, [[0], [0.3, dr], [0.7, dr], [1]], { dur: 0.6, hit: 0.4 });
  const ch = { h: [0, 0, 0], hr: [-0.05, 0, 0], s: [-0.15, 0, 0], n: [-0.3, 0], r: [-0.6, 0.85, 0.2, -0.1, 1, 0.1, 0, 0, 1], l: [0.7, 0.7, 0.25, 0.2, 1, 0.1, 0, 0, 1], two: 0, jaw: 1 };
  A[st + '.cheer'] = K(b, [[0], [0.2, ch, 'back'], [0.4, { ...ch, r: [-0.6, 0.6, 0.25, -0.1, 1, 0.1, 0, 0, 1], h: [0, -0.06, 0] }], [0.6, ch, 'back'], [0.85, ch], [1]], { dur: 1.8, hit: 0.2 });
  const tuck = { h: [0, -0.3, 0], hr: [0.6, 0, 0], s: [0.7, 0, 0], n: [0.3, 0], r: [-0.3, -0.5, 0.5], l: [0.3, -0.5, 0.5], crouch: 1 };
  A[st + '.roll'] = K(b, [[0], [0.2, tuck, 'out'], [0.75, tuck], [1]], { dur: 0.42, hit: 0, full: true, tumble: true });
  if (!A[st + '.cast']) {
    const c = { s: [-0.1, 0, 0], n: [-0.2, 0], l: [0.3, 0.1, 0.7, 0, 1, 0.2, 0, 0, 1], two: 0, jaw: 0.5 };
    A[st + '.cast'] = K(b, [[0], [0.35, c, 'out'], [0.7, c], [1]], { dur: 0.6, hit: 0.35 });
  }
};
{
  const b = S.twin;
  const r1 = { s: [0.25, -0.6, 0], n: [-0.25, 0.6], r: [-0.8, 0.1, 0.1, -0.3, 0.8, -0.5, 0.2, 0.5, 0.8] };
  const r2 = { h: [0, -0.16, 0.12], s: [0.4, 0.5, 0], n: [-0.35, -0.4], r: [0.35, -0.6, 0.7, 0.7, -0.4, 0.6, 0.5, -0.3, -0.8], jaw: 0.6 };
  const l1 = { ...r2, l: [0.85, 0.05, 0.15, 0.3, 0.8, -0.5, -0.2, 0.5, 0.8] };
  const l2 = { h: [0, -0.16, 0.14], s: [0.4, -0.5, 0], n: [-0.35, 0.5], r: [-0.6, -0.6, 0.3, -0.2, 0.2, 1, 0, -1, 0.2], l: [-0.3, -0.6, 0.72, -0.7, -0.4, 0.6, -0.5, -0.3, -0.8], jaw: 0.8 };
  A['twin.twin'] = K(b, [[0], [0.18, r1, 'out'], [0.34, r2, 'in'], [0.46, l1, 'out'], [0.62, l2, 'in'], [0.78, l2], [1]], { dur: 0.55, hit: 0.33 });
  A['twin.slash'] = K(b, [[0], [0.3, r1, 'out'], [0.5, r2, 'in'], [0.7, r2], [1]], { dur: 0.42, hit: 0.48 });
  A['twin.slash2'] = K(b, [[0], [0.3, { s: [0.25, 0.6, 0], n: [-0.25, -0.5], l: l1.l }, 'out'], [0.5, l2, 'in'], [0.7, l2], [1]], { dur: 0.42, hit: 0.48 });
  const wind = { h: [0, -0.2, -0.1], s: [0.1, 0, 0], n: [-0.2, 0], r: [-0.9, 0.2, -0.1, -0.4, 0.6, 0.7, 0.8, 0, 0.5], l: [0.9, 0.2, -0.1, 0.4, 0.6, 0.7, -0.8, 0, 0.5], jaw: 0.6 };
  const stab = { h: [0, -0.2, 0.25], hr: [0.2, 0, 0], s: [0.5, 0, 0], n: [-0.5, 0], r: [0.15, -0.45, 0.95, 0.6, -0.1, 0.8, 0.8, 0, -0.6], l: [-0.15, -0.5, 0.95, -0.6, -0.1, 0.8, -0.8, 0, -0.6], jaw: 1, fz: 0.45 };
  A['twin.stab'] = K(b, [[0], [0.3, wind, 'out'], [0.45, stab, 'snap'], [0.72, stab], [1]], { dur: 0.6, hit: 0.44 });
  const sp = { h: [0, -0.2, 0], s: [0.3, 0, 0], r: [-1.2, -0.3, 0.2, -1, 0, 0.3, -0.3, 0, -1], l: [1.2, -0.3, 0.2, 1, 0, 0.3, 0.3, 0, 1], jaw: 0.8 };
  A['twin.spin'] = K(b, [[0], [0.15, { ...sp, spin: 0.5 }, 'out'], [0.8, { ...sp, spin: -TAU }, 'out'], [1, { spin: -TAU }]], { dur: 0.55, hit: 0.35, full: true });
  const cr = { h: [0, -0.3, 0], s: [0.6, 0, 0], n: [-0.5, 0], crouch: 0.6 };
  A['twin.blink'] = K(b, [[0, cr], [0.4, cr], [1, null, 'out']], { dur: 0.4, hit: 0 });
}
{
  const b = S.bow;
  // The torso turns side-on; hand targets stay close to model space.
  const aimA = { hr: [0, -1.0, 0], s: [0.0, -0.35, 0], n: [0.05, 1.25], l: [-0.12, 0.12, 1.4, -0.15, 1, 0, 0, 0, 1], r: [-0.3, 0.14, 0.42, 0, 0, 1, 0, -1, 0] };
  const nock = { ...aimA, r: [-0.18, 0.12, 1.0, 0, 0, 1, 0, -1, 0] };
  const rel = { ...aimA, r: [-0.45, 0.2, 0.05, 0, 0, 1, 0, -1, 0], l: [-0.1, 0.16, 1.4, -0.2, 1, 0.15, 0, -0.15, 1] };

  A['bow.shoot'] = K(b, [[0], [0.25, nock, 'out'], [0.5, aimA, 'out'], [0.56, rel, 'snap'], [0.75, rel], [1]], { dur: 0.55, hit: 0.52, draw: [0.25, 0.53] });
  A['bow.aim'] = K(b, [[0], [0.3, nock, 'out'], [1, { ...aimA, h: [0, -0.1, 0] }, 'io']], { dur: 1.1, hit: 1, draw: [0.3, 1.01], hold: true });
  A['bow.loose'] = K(b, [[0, aimA], [0.1, rel, 'snap'], [0.5, rel], [1]], { dur: 0.5, hit: 0, cut: true });
  const sky = { hr: [-0.1, -1.1, 0], s: [-0.25, -0.3, -0.3], n: [-0.5, 1.2], l: [-0.1, 0.95, 1.1, -0.1, 0.7, -0.7, 0, 0.7, 0.7], r: [-0.3, 0.25, 0.45, 0, 0.7, 0.7, 0, -0.7, 0.7] };
  A['bow.skyward'] = K(b, [[0], [0.4, sky, 'out'], [0.5, { ...sky, r: [-0.25, -0.15, -0.15, 0, 0.7, 0.7, 0, -0.7, 0.7] }, 'snap'], [0.8, sky], [1]], { dur: 0.8, hit: 0.48, draw: [0.2, 0.47] });
  const lp = { h: [0, -0.1, 0], hr: [-0.3, 0, 0], s: [-0.2, 0, 0], crouch: 0.8, air: 1 };
  A['bow.leap'] = K(b, [[0], [0.3, lp, 'out'], [0.8, lp], [1]], { dur: 0.55, hit: 0, full: true });
}
for (const st of ['staff', 'caster']) {
  const b = S[st];
  const gather = { s: [0.0, -0.2, 0], n: [0, 0.2], r: [-0.85, -0.25, 0.6, -0.1, 1, 0.25, 0, -0.25, 1], l: [0.4, -0.1, 0.95, 0, 0.8, 0.6, 0, -0.6, 0.8], jaw: 0.3 };
  const rel = { h: [0, -0.08, 0.08], s: [0.25, 0.25, 0], n: [-0.2, -0.25], r: [-0.5, -0.15, 1.1, 0.1, 0.6, 0.8, 0, -0.8, 0.6], l: [0.35, -0.1, 1.2, 0, 0.8, 0.6, 0, -0.6, 0.8], jaw: 0.9 };
  A[st + '.cast'] = K(b, [[0], [0.6, gather, 'out'], [1, { ...gather, s: [-0.12, -0.3, 0], l: [0.5, 0.1, 0.85, 0, 0.8, 0.6, 0, -0.6, 0.8] }]], { dur: 1, hit: 1, hold: true });
  A[st + '.loose'] = K(b, [[0, gather], [0.2, rel, 'snap'], [0.55, rel], [1]], { dur: 0.55, hit: 0.1, cut: true });
  A[st + '.thrust'] = K(b, [[0], [0.3, { ...gather, s: [-0.1, -0.5, 0], r: [-0.7, 0.0, 0.0, 0, 0.9, -0.4, 0, 0.4, 0.9] }, 'out'], [0.45, rel, 'snap'], [0.72, rel], [1]], { dur: 0.6, hit: 0.42 });
  A[st + '.slash'] = A[st + '.thrust'];
  const hi = { h: [0, 0, 0], s: [-0.2, 0, 0], n: [-0.4, 0], r: [-0.8, 0.6, 0.5, -0.1, 1, 0.1, 0, 0, 1], l: [0.8, 0.6, 0.5, 0, 1, 0.2, 0, 0, 1], jaw: 1 };
  const lo = { h: [0, -0.2, 0.05], s: [0.45, 0, 0], n: [-0.3, 0], r: [-0.7, -0.6, 0.9, 0, 1, 0.15, 0, -0.15, 1], l: [0.6, -0.7, 0.8, 0, 0.2, 1, 0, -1, 0.2], jaw: 0.6 };
  A[st + '.slam'] = K(b, [[0], [0.35, hi, 'out'], [0.5, lo, 'in'], [0.75, lo], [1]], { dur: 0.7, hit: 0.5 });
  A[st + '.skyward'] = K(b, [[0], [0.25, lo, 'out'], [0.45, hi, 'back'], [0.8, hi], [1]], { dur: 1.1, hit: 0.42 });
}
for (const st of ['sword', 'club']) {
  const b = S[st], slow = st === 'club' ? 1.5 : 1;
  const up = { hr: [0, -0.3, 0], s: [-0.1, -0.5, 0], n: [0, 0.7], r: [-0.6, 0.5, 0.0, -0.2, 0.5, -0.85, 0, 0.85, 0.5], jaw: 0.5 };
  const dn = { h: [0, -0.14, 0.12], hr: [0.12, 0.3, 0], s: [0.42, 0.4, 0], n: [-0.4, -0.6], r: [0.1, -0.55, 0.85, 0.4, -0.3, 0.85, 0.3, -0.9, -0.3], jaw: 1 };
  A[st + '.slash'] = K(b, [[0], [0.4, up, 'out'], [0.55, dn, 'in'], [0.75, dn], [1]], { dur: 0.7 * slow, hit: 0.54 });
  const both = { h: [0, 0, -0.05], hr: [-0.08, 0, 0], s: [-0.25, 0, 0], n: [-0.1, 0], r: [-0.3, 0.75, 0.1, 0, 0.4, -0.9, 0, 0.9, 0.4], l: [0.3, 0.75, 0.1, 0, 0.4, -0.9, 0, 0.9, 0.4], jaw: 1 };
  const smash = { h: [0, -0.18, 0.12], hr: [0.15, 0, 0], s: [0.45, 0, 0], n: [-0.45, 0], r: [-0.35, -0.6, 0.95, 0.1, -0.1, 1, 0, -1, -0.1], l: [0.45, -0.65, 0.85, 0, -0.3, 1, 0, -1, -0.3], jaw: 1 };
  A[st + '.windup'] = K(b, [[0], [0.7, both, 'out'], [1, { ...both, s: [-0.32, 0, 0] }]], { dur: 1.2, hit: 1, hold: true });
  A[st + '.slam'] = K(b, [[0, both], [0.18, smash, 'in'], [0.6, smash], [1]], { dur: 0.8 * slow, hit: 0.18, cut: true });
  const side = { hr: [0, -0.6, 0], s: [0.1, -0.8, 0], n: [0, 1.1], r: [-0.9, -0.1, -0.1, -0.6, 0.2, -0.8, -0.8, 0, 0.6], jaw: 0.6 };
  A[st + '.windside'] = K(b, [[0], [0.7, side, 'out'], [1, side]], { dur: 1.2, hit: 1, hold: true });
  A[st + '.sweep'] = K(b, [[0, side], [0.15, { h: [0, -0.14, 0.1], s: [0.3, 0, 0], r: [-0.1, -0.35, 0.95, 0.2, 0, 1, 1, 0, -0.2], jaw: 1 }, 'in'], [0.3, { h: [0, -0.14, 0.1], hr: [0, 0.5, 0], s: [0.3, 0.7, 0], n: [-0.2, -1], r: [0.6, -0.35, 0.6, 0.95, 0, -0.2, -0.2, 0, -1] }, 'out'], [0.6, { h: [0, -0.14, 0.1], hr: [0, 0.5, 0], s: [0.3, 0.7, 0], n: [-0.2, -1], r: [0.6, -0.4, 0.55, 0.95, 0, -0.2, -0.2, 0, -1] }], [1]], { dur: 0.8 * slow, hit: 0.15, cut: true });
}
{
  const b = S.fist;
  const up = { s: [0, -0.6, 0], n: [-0.2, 0.6], r: [-0.9, 0.3, -0.2, 0, 1, 0, 0, 0, 1] };
  const dn = { h: [0, -0.15, 0.15], s: [0.5, 0.5, 0], n: [-0.4, -0.5], r: [0.2, -0.6, 0.9, 0.3, 0, 1, 0, -1, 0], jaw: 1 };
  A['fist.slash'] = K(b, [[0], [0.4, up, 'out'], [0.55, dn, 'in'], [0.75, dn], [1]], { dur: 0.9, hit: 0.54 });
  const both = { hr: [-0.1, 0, 0], s: [-0.3, 0, 0], n: [-0.2, 0], r: [-0.5, 0.8, 0.1, 0, 0.5, -0.8, 0, 0.8, 0.5], l: [0.5, 0.8, 0.1, 0, 0.5, -0.8, 0, 0.8, 0.5], jaw: 1 };
  const smash = { h: [0, -0.16, 0.1], hr: [0.15, 0, 0], s: [0.45, 0, 0], n: [-0.4, 0], r: [-0.5, -0.8, 0.9, 0, -0.3, 1, 0, -1, -0.3], l: [0.5, -0.8, 0.9, 0, -0.3, 1, 0, -1, -0.3], jaw: 1 };
  A['fist.windup'] = K(b, [[0], [0.7, both, 'out'], [1, { ...both, s: [-0.36, 0, 0] }]], { dur: 1.2, hit: 1, hold: true });
  A['fist.slam'] = K(b, [[0, both], [0.18, smash, 'in'], [0.6, smash], [1]], { dur: 1.1, hit: 0.18, cut: true });
}
{
  const b = S.xbow;
  const aim = { hr: [0, -0.4, 0], s: [0.1, -0.2, 0], n: [0.1, 0.6], r: [-0.2, -0.12, 0.6, 0, 1, 0, 0.1, 0, 1], l: [-0.1, -0.2, 1.0, 0, 0.2, 1, 0, -1, 0.2] };
  A['xbow.shoot'] = K(b, [[0], [0.35, aim, 'out'], [0.5, aim], [0.56, { ...aim, s: [-0.05, -0.2, 0], r: [-0.2, -0.05, 0.5, 0, 1, -0.2, 0.1, 0.2, 1] }, 'snap'], [1]], { dur: 0.7, hit: 0.52 });
  A['xbow.windup'] = K(b, [[0], [0.4, { ...aim, h: [0, -0.15, 0] }, 'out'], [1, { ...aim, h: [0, -0.15, 0] }]], { dur: 1.2, hit: 1, hold: true });
  A['xbow.slam'] = K(b, [[0, aim], [0.15, { ...aim, s: [-0.1, -0.2, 0] }, 'snap'], [1]], { dur: 0.5, hit: 0.1, cut: true });
}
for (const st of ['caster', 'staff']) { A[st + '.windup'] = A[st + '.cast']; }
for (const st of ['sword', 'club']) A[st + '.cleave'] = A[st + '.sweep'];
A['caster.slam'] = A['caster.loose'];
for (const k of ['slash', 'windup', 'slam']) A['calm.' + k] = A['fist.' + k];
for (const st in S) common(st, S[st]);
export const ACTIONS = A;

function sample(act, t, out) {
  const k = act.keys;
  if (t <= k[0][0]) { out.set(k[0][1]); return out; }
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const u = (t - k[i - 1][0]) / Math.max(1e-5, k[i][0] - k[i - 1][0]);
    return mix(out, k[i - 1][1], k[i][1], k[i][2](u));
  }
  out.set(k[k.length - 1][1]); return out;
}

// ------------------------------------------------------------------ springs for dangling parts
class Dangle {
  constructor(bones, stiff = 60, drag = 7, limit = 0.9, sub = 1) {
    this.sub = sub; this.bones = bones.filter(Boolean); this.k = stiff; this.c = drag; this.lim = limit; this.s = this.bones.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })); }
  update(dt, ax, az, floorX = -9) {

    for (let i = 0; i < this.s.length; i++) {
      const s = this.s[i], f = i ? this.sub : 1;
      s.vx += ((ax * f - s.x) * this.k - s.vx * this.c) * dt; s.vz += ((az * f - s.z) * this.k - s.vz * this.c) * dt;
      s.x = clamp(s.x + s.vx * dt, Math.max(-this.lim, floorX), this.lim); s.z = clamp(s.z + s.vz * dt, -this.lim, this.lim);
      this.bones[i].rotation.set(s.x, 0, s.z);
    }
  }
}

// ------------------------------------------------------------------ biped
export class BipedAnim {
  constructor(rig, style = 'axe', o = {}) {
    this.rig = rig; this.style = style; this.o = o;
    const b = rig.b, R = rig.rest;
    this.b = b; this.R = R;
    this.arm = { L: new Limb(rig, 'armL', 'foreL', 'handL').hinge(_a.set(0, -0.3, -1)), R: new Limb(rig, 'armR', 'foreR', 'handR').hinge(_a.set(0, -0.3, -1)) };
    this.leg = { L: new Limb(rig, 'thighL', 'shinL', 'footL').hinge(_a.set(0, 0, 1)), R: new Limb(rig, 'thighR', 'shinR', 'footR').hinge(_a.set(0, 0, 1)) };
    this.H = R.hips.y; this.L = this.arm.R.len;
    this.mid = R.armL.clone().add(R.armR).multiplyScalar(0.5);
    this.wide = o.wide ?? 0; this.deep = o.deep ?? 0;
    this.gripInv = {}; this.gripOff = {};
    for (const s of 'LR') {
      const g = rig.model.head.grip?.[s];
      const q = g ? Q().setFromRotationMatrix(_m.set(g[0], g[3], g[6], 0, g[1], g[4], g[7], 0, g[2], g[5], g[8], 0, 0, 0, 0, 1)) : Q();
      this.gripInv[s] = q.invert();
      this.gripOff[s] = R['grip' + s].clone().sub(R['hand' + s]);
    }
    this.base = S[style]; this.pose = Float32Array.from(this.base); this.cur = Float32Array.from(this.base); this.tmp = new Float32Array(N); this.from = new Float32Array(N);
    this.act = null; this.t = Math.random() * 10; this.phase = Math.random(); this.move = 0; this.blend = 1;
    this.flinch = 0; this.flinchDir = 0; this.dead = 0; this.lean = 0; this.look = 0; this.air = 0; this.land = 0;
    this.wq = { hips: Q(), spine: Q(), chest: Q(), neck: Q(), head: Q(), cL: Q(), cR: Q(), f: Q(), h: Q() };
    this.wp = { hips: V(), spine: V(), chest: V(), sh: V(), t: V(), e: V(), g: V(), dir: V(), edge: V(), pole: V(), mid: V(), gR: V(), dR: V() };
    this.feet = { L: V(), R: V() };
    this.hair = new Dangle([b.hair1, b.hair2], 50, 6, 0.6, 0.8);
    this.loin = new Dangle([b.cloth1, b.cloth2], 120, 14, 1.0, -0.3);
    this.tail = b.cape3 ? null : new Dangle([b.cape1, b.cape2], 90, 11, 0.8, 0.3);
    this.mv = new THREE.Vector2(0, 1); this.seed = Math.random() * 100;
    this.alt = false; this.draw = 0; this.hold2 = o.hold2 ?? 0.42;
  }
  setStyle(s) { this.style = s; this.base = S[s]; }
  /** Hand rotation closing the fist round axis `dir`, knuckles continuing the forearm. */
  wrapGrip(s, dir, fq, out) {
    const f = _wf.copy(this.arm[s].d2).applyQuaternion(fq);
    f.addScaledVector(dir, -f.dot(dir));
    if (f.lengthSq() < 1e-3) f.set(0.3, -0.5, 0.8).addScaledVector(dir, -(0.3 * dir.x - 0.5 * dir.y + 0.8 * dir.z));
    f.normalize();
    _wx.crossVectors(dir, f);
    return out.setFromRotationMatrix(_m.makeBasis(_wx, dir, f)).multiply(this.gripInv[s]);
  }

  /** Start an action. lead skips most of the wind-up so the blow answers the key at once. */
  play(name, { dur, lead = 0, speed = 1 } = {}) {
    if (name === 'slash') { this.alt = !this.alt; if (this.alt && A[this.style + '.slash2']) name = 'slash2'; }
    const def = A[this.style + '.' + name] || A[this.style + '.slash'] || A[this.style + '.shoot'] || A[this.style + '.thrust'];
    if (!def) return null;
    const d = (dur || def.dur) / speed;
    this.from.set(this.cur); this.blend = def.cut ? 1 : 0;
    this.act = { def, name, t: lead * def.hit, dur: d };
    return def;
  }
  stop() { if (this.act) { this.from.set(this.cur); this.blend = 0; this.act = null; } }
  get busy() { return !!this.act; }
  hit(strength = 1, dir = 0) { this.flinch = Math.min(1.4, this.flinch + strength); this.flinchDir = dir; }

  /** st: { speed (m/s, model scale), mx, mz (local move dir), air, dead, look, stun, combat } */
  update(dt, st) {
    const b = this.b, R = this.R, H = this.H, L = this.L, wq = this.wq, wp = this.wp;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const sp = st.speed || 0, gait = clamp(sp / (H * 6.5), 0, 1.3);
    this.move = damp(this.move, sp > 0.3 ? 1 : 0, 10, dt);
    if (sp > 0.3) { this.mv.x = damp(this.mv.x, st.mx ?? 0, 12, dt); this.mv.y = damp(this.mv.y, st.mz ?? 1, 12, dt); }
    const stride = H * (0.9 + gait * 0.75) * (this.o.stride || 1);
    this.phase = (this.phase + dt * sp / (stride * 2)) % 1;
    this.air = damp(this.air, st.air ? 1 : 0, 14, dt);
    this.flinch = damp(this.flinch, 0, 9, dt);
    this.land = damp(this.land, 0, 10, dt);
    this.dead = st.dead ? Math.min(1, this.dead + dt / (this.o.fall || 0.9)) : Math.max(0, this.dead - dt * 2);
    this.look = damp(this.look, clamp(st.look || 0, -1.1, 1.1), 6, dt);
    this.lean = damp(this.lean, clamp(st.turn || 0, -1, 1), 6, dt);

    // ---- choose pose
    const p = this.pose; p.set(this.base);
    const m = this.move, ph = this.phase * TAU, br = Math.sin(this.t * 1.9 + this.seed);
    // locomotion loosens the stance
    p[I.hyaw] *= 1 - m * 0.7; p[I.syaw] *= 1 - m * 0.6; p[I.nyaw] *= 1 - m * 0.7;
    p[I.fz] *= 1 - m; p[I.fx] *= 1 - m * 0.6;
    p[I.hy] = lerp(p[I.hy], -0.06, m) + (Math.cos(ph * 2) * 0.028 - 0.01) * m * (0.5 + gait * 0.5) + br * 0.004;
    p[I.hx] += Math.sin(ph) * 0.025 * m;
    p[I.hp] += 0.1 * m * gait * this.mv.y; p[I.sp] += 0.1 * m * gait * this.mv.y + br * 0.018;
    p[I.hyaw] += Math.sin(ph) * 0.16 * m; p[I.syaw] -= Math.sin(ph) * 0.3 * m;
    p[I.hroll] += Math.cos(ph) * 0.05 * m; p[I.sroll] -= this.lean * 0.18 + this.mv.x * 0.08 * m;
    p[I.np] -= 0.12 * m * gait;
    const sw = Math.sin(ph) * 0.28 * m * (p[I.two] > 0.5 ? 0.3 : 1);
    p[I.rz] += sw; p[I.lz] -= sw; p[I.ry] += Math.abs(sw) * 0.3 + br * 0.012; p[I.ly] += Math.abs(sw) * 0.3 - br * 0.012;
    if (m < 0.5 && !this.act) { // idle glances
      const g = Math.sin(this.t * 0.37 + this.seed) * Math.sin(this.t * 0.23 + this.seed * 2);
      p[I.nyaw] += g * 0.5; p[I.sroll] += Math.sin(this.t * 0.5 + this.seed) * 0.02;
    }
    this.talk = damp(this.talk || 0, st.talk ? 1 : 0, 8, dt);
    if (this.talk > 0.01) {
      const k = this.talk, g1 = Math.sin(this.t * 2.3 + this.seed), g2 = Math.sin(this.t * 3.1);
      p[I.jaw] = Math.max(p[I.jaw], k * (st.mouth !== undefined ? 0.8 * st.mouth : 0.2 + 0.5 * Math.abs(Math.sin(this.t * 12) * Math.sin(this.t * 4.7))));
      p[I.np] += k * g2 * 0.06; p[I.nyaw] *= 1 - k;
      if (!this.held?.R) { p[I.ry] = lerp(p[I.ry], -0.5 + g1 * 0.15, k * 0.8); p[I.rz] = lerp(p[I.rz], 0.6 + g2 * 0.1, k * 0.8); }
      p[I.ly] = lerp(p[I.ly], -0.6 - g1 * 0.12, k * 0.6); p[I.lz] = lerp(p[I.lz], 0.5, k * 0.6);
    }
    if (st.sit) { p[I.hy] = -0.42; p[I.hz] = -0.1; p[I.sp] = 0.12; p[I.ry] = p[I.ly] = Math.min(p[I.ry], -0.7); p[I.rz] = p[I.lz] = 0.6; }
    if (this.o.hunch) { p[I.sp] += this.o.hunch; p[I.np] -= this.o.hunch * 0.8; }
    this.draw = 0;
    let tumble = 0;
    if (this.act) {
      const a = this.act; a.t += dt / a.dur;
      if (a.t >= 1) { if (a.def.hold) a.t = 1; else { this.act = null; } }
      if (this.act) {
        sample(a.def, a.t, this.tmp);
        if (a.def.hold && a.t >= 1) { this.tmp[I.ry] += Math.sin(this.t * 30) * 0.008; this.tmp[I.ly] += Math.sin(this.t * 27) * 0.01; this.tmp[I.sp] += Math.sin(this.t * 5) * 0.02; }
        const keepLegs = a.def.full ? 0 : m;
        for (let i = 0; i < N; i++) p[i] = this.tmp[i];
        if (keepLegs > 0) { // running attacks keep the hips travelling
          p[I.hyaw] *= 1 - keepLegs * 0.6; p[I.hz] *= 1 - keepLegs; p[I.hy] = lerp(p[I.hy], -0.07 + Math.cos(ph * 2) * 0.025, keepLegs * 0.7);
          p[I.fz] *= 1 - keepLegs;
        }
        if (a.def.draw) this.draw = a.t >= a.def.draw[0] && a.t <= a.def.draw[1] ? 1 : 0;
        if (a.def.tumble) tumble = ease.io(clamp((a.t - 0.05) / 0.8, 0, 1));

      }
    }
    if (st.stun && !st.dead) { p[I.sp] = 0.45; p[I.np] = 0.4; p[I.sroll] = Math.sin(this.t * 4) * 0.15; p[I.nyaw] = Math.sin(this.t * 3) * 0.4; p[I.hy] = -0.12; p[I.two] = 0; p[I.ry] = -0.9; p[I.ly] = -0.9; p[I.rz] = p[I.lz] = 0.3; }
    // cross-fade from whatever was showing
    this.blend = Math.min(1, this.blend + dt / 0.09);
    const c = this.cur;
    if (this.blend < 1) { const s0 = p[I.spin]; mix(c, this.from, p, smooth(this.blend)); c[I.spin] = s0; } else c.set(p);

    // ---- death: knees buckle, then topple backwards
    const dk = this.dead;
    let fall = 0;
    if (dk > 0) {
      const k1 = smooth(dk / 0.4); fall = ease.in(clamp((dk - 0.25) / 0.6, 0, 1));
      const bounce = dk > 0.85 ? Math.sin((dk - 0.85) / 0.15 * Math.PI) * 0.04 : 0;
      fall = fall - bounce;
      c[I.hy] = lerp(c[I.hy], -0.3, k1) * (1 - fall); c[I.hz] *= 1 - k1; c[I.hp] *= 1 - fall; c[I.fz] = lerp(c[I.fz], 0.1, fall); c[I.fx] = lerp(c[I.fx], 0.15, fall); c[I.sroll] *= 1 - k1; c[I.hroll] *= 1 - k1; c[I.crouch] = 0;
      c[I.sp] = lerp(c[I.sp], 0.5, k1) * (1 - fall) - 0.12 * fall; c[I.np] = lerp(c[I.np], 0.3, k1) - 0.6 * fall;
      c[I.two] = 0; c[I.jaw] = 0.8; c[I.spin] = 0; c[I.syaw] *= 1 - k1; c[I.hyaw] *= 1 - k1; c[I.nyaw] = lerp(c[I.nyaw], 0.6, fall);
      const set = (k, v) => { for (let i = 0; i < 9; i++) c[I[k] + i] = lerp(c[I[k] + i], v[i], k1); };
      set('rx', [-1.0 - fall * 0.3, -0.8 + fall * 0.7, 0.3 - fall * 0.4, -0.6, 0.2 - fall, 0.6, 0, 0, 1]);
      set('lx', [1.0 + fall * 0.3, -0.8 + fall * 0.9, 0.3 - fall * 0.4, 0.6, 0.2 - fall, 0.6, 0, 0, 1]);
    }
    const fl = this.flinch * (1 - dk);

    // ---- root & spine
    const root = b.root;
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    if (fall > 0) { root.rotation.x = -fall * 1.5; root.position.y = fall * H * (this.o.lie ?? 0.2); root.position.z = fall * H * 0.3; }
    if (tumble > 0 && tumble < 1) {
      const ang = tumble * TAU, cy = H * 0.62;
      root.rotation.x = ang; root.position.set(0, cy - Math.cos(ang) * cy + Math.sin(tumble * Math.PI) * H * 0.15, -Math.sin(ang) * cy);
    }
    if (c[I.spin]) root.rotation.y = c[I.spin];


    const hy = (c[I.hy] - this.land * 0.12) * H;
    wp.hips.set(R.hips.x + c[I.hx] * H, R.hips.y + hy, R.hips.z + c[I.hz] * H);
    b.hips.position.copy(wp.hips);
    wq.hips.setFromEuler(_eu.set(c[I.hp] - fl * 0.05, c[I.hyaw], c[I.hroll], 'YXZ'));
    b.hips.quaternion.copy(wq.hips);
    const spx = c[I.sp] - fl * 0.22, spy = c[I.syaw] + fl * this.flinchDir * 0.2, spz = c[I.sroll];
    _q.setFromEuler(_eu.set(spx * 0.45, spy * 0.45, spz * 0.45, 'YXZ'));
    b.spine.quaternion.copy(_q); wq.spine.multiplyQuaternions(wq.hips, _q);
    wp.spine.copy(b.spine.position).applyQuaternion(wq.hips).add(wp.hips);
    _q.setFromEuler(_eu.set(spx * 0.55, spy * 0.55, spz * 0.55, 'YXZ'));
    b.chest.quaternion.copy(_q); wq.chest.multiplyQuaternions(wq.spine, _q);
    wp.chest.copy(b.chest.position).applyQuaternion(wq.spine).add(wp.spine);
    const lookY = this.look * (this.act ? 0.3 : 1) * (1 - dk);
    _q.setFromEuler(_eu.set(c[I.np] * 0.4 - fl * 0.1, (c[I.nyaw] + lookY) * 0.4, 0, 'YXZ'));
    b.neck.quaternion.copy(_q);
    b.head.quaternion.setFromEuler(_eu.set(c[I.np] * 0.6 - fl * 0.15, (c[I.nyaw] + lookY) * 0.6, 0, 'YXZ'));
    if (b.jaw) b.jaw.rotation.x = c[I.jaw] * (this.o.jaw ?? 0.22) + Math.max(0, br) * 0.02;

    // ---- arms. Targets live in a frame that follows the chest's position and part of its turn.
    wp.mid.subVectors(this.mid, R.chest).applyQuaternion(wq.chest).add(wp.chest);
    const follow = this.style === 'bow' ? 0.15 : this.act ? 0.3 : 0.4;
    _q3.identity().slerp(wq.chest, dk > 0 ? 1 : follow);
    for (const s of 'RL') {
      const o = s === 'R' ? I.rx : I.lx, sx = s === 'R' ? -1 : 1, arm = this.arm[s], clav = b['clav' + s];
      wp.g.set(c[o] + sx * this.wide * Math.min(1, Math.abs(c[o]) * 1.6), c[o + 1], c[o + 2] + this.deep).multiplyScalar(L).applyQuaternion(_q3).add(wp.mid);
      wp.dir.set(c[o + 3], c[o + 4], c[o + 5]).normalize().applyQuaternion(_q3);
      wp.edge.set(c[o + 6], c[o + 7], c[o + 8]).normalize().applyQuaternion(_q3);
      if (s === 'L' && c[I.two] > 0.01) {
        _tmp2.copy(wp.gR).addScaledVector(wp.dR, this.hold2);
        wp.g.lerp(_tmp2, c[I.two]); wp.dir.lerp(wp.dR, c[I.two]).normalize();
      }
      // clavicle lifts with the arm
      const lift = clamp((c[o + 1] + 0.5) * 0.25, -0.05, 0.25), fwd = clamp(c[o + 2] * 0.2 - 0.05, -0.1, 0.2);
      clav.quaternion.setFromEuler(_eu.set(0, -sx * fwd, sx * lift + sx * br * 0.01));
      const cq = s === 'L' ? wq.cL : wq.cR; cq.multiplyQuaternions(wq.chest, clav.quaternion);
      wp.sh.copy(clav.position).applyQuaternion(wq.chest).add(wp.chest);
      _tmp2.copy(arm.a.position).applyQuaternion(cq).add(wp.sh); wp.sh.copy(_tmp2);
      // hand orientation from the weapon frame
      const yv = wp.dir, xv = _x.crossVectors(yv, wp.edge);
      if (xv.lengthSq() < 1e-4) xv.crossVectors(yv, Math.abs(yv.y) < 0.9 ? Y : X);
      xv.normalize(); const zv = _z.crossVectors(xv, yv);
      wq.h.setFromRotationMatrix(_m.makeBasis(xv, yv, zv)).multiply(this.gripInv[s]);
      wp.t.copy(this.gripOff[s]).applyQuaternion(wq.h).negate().add(wp.g);
      wp.pole.set(sx * 0.7, -0.8, -0.35 + (c[o + 1] > 0.2 ? 0.9 : 0)).applyQuaternion(_q3);
      if (this.style === 'bow' && s === 'R' && this.act && c[I.hyaw] < -0.7) wp.pole.set(-0.6, 0.25, -1);
      const held = this.held?.[s], support = s === 'L' && c[I.two] > 0.3;
      if (!held) {
        // an empty fist continues the forearm; a supporting one closes round the haft
        if (support) {
          arm.solve(wp.sh, cq, wp.g, wp.pole, wq.f, wp.e);
          this.wrapGrip(s, wp.dR, wq.f, wq.h);
          wp.t.copy(this.gripOff[s]).applyQuaternion(wq.h).negate().add(wp.g);
          arm.solve(wp.sh, cq, wp.t, wp.pole, wq.f, wp.e);
          this.wrapGrip(s, wp.dR, wq.f, wq.h);
        } else {
          arm.solve(wp.sh, cq, wp.t.lerp(wp.g, 0.6), wp.pole, wq.f, wp.e);
          wq.h.slerp(wq.f, 0.75);
        }
      } else {
        // find the forearm first, then roll the fist round the haft to sit naturally on it
        _wq.copy(wq.h);
        for (let it = 0; it < 2; it++) {
          arm.solve(wp.sh, cq, wp.t, wp.pole, wq.f, wp.e);
          this.wrapGrip(s, wp.dir, wq.f, wq.h);
          wp.t.copy(this.gripOff[s]).applyQuaternion(wq.h).negate().add(wp.g);
        }
        arm.solve(wp.sh, cq, wp.t, wp.pole, wq.f, wp.e);
      }
      // share the twist with the forearm
      _q.copy(wq.f).invert().multiply(wq.h);
      const ax = arm.d2, pr = _q.x * ax.x + _q.y * ax.y + _q.z * ax.z;
      _q2.set(ax.x * pr, ax.y * pr, ax.z * pr, _q.w);
      if (_q2.lengthSq() > 1e-8) { _tw.identity().slerp(_q2.normalize(), 0.6); arm.b.quaternion.multiply(_tw); wq.f.multiply(_tw); }
      arm.c.quaternion.copy(wq.f).invert().multiply(wq.h);
      // the weapon keeps its authored roll inside the fist
      if (held) held.quaternion.copy(wq.h).invert().multiply(_wq).multiply(held.userData.base);
      if (s === 'R') { wp.gR.copy(this.gripOff.R).applyQuaternion(wq.h).add(wp.e); wp.dR.copy(wp.dir); }
    }

    // ---- legs
    const crouch = Math.max(c[I.crouch], this.air * 0.7);
    this.legSwing = 0; this.legBack = 0;
    for (const s of 'LR') {
      const sx = s === 'L' ? 1 : -1, leg = this.leg[s], rest = R['foot' + s];
      const f = this.feet[s];
      // stance
      let fx = rest.x + sx * c[I.fx] * H, fz = rest.z + (s === 'L' ? 1 : -1) * c[I.fz] * H * 0.6 + c[I.hz] * H * 0.5, fy = rest.y, pitch = 0;
      if (m > 0.01) {
        const u = (this.phase + (s === 'L' ? 0 : 0.5)) % 1, duty = lerp(0.6, 0.4, clamp(gait, 0, 1));
        let along, up = 0;
        const span = stride * 2 * duty * 0.5;
        const reach = Math.min(span, leg.len * 0.62);
        if (u < duty) { along = lerp(reach, -reach, u / duty); pitch = smooth((u / duty - 0.6) / 0.4) * 0.5; }
        else { const v = (u - duty) / (1 - duty); along = lerp(-reach, reach, smooth(v)); up = Math.sin(v * Math.PI) * H * (0.12 + gait * 0.16); pitch = lerp(0.7, -0.25, smooth(v * 1.2)); }
        fx = lerp(fx, rest.x * 0.85 + this.mv.x * along * 0.7, m); fz = lerp(fz, rest.z + this.mv.y * along, m); fy += up * m; pitch *= m * (this.mv.y < -0.3 ? -0.5 : 1);
      }
      if (crouch > 0.01) {
        fy = lerp(fy, rest.y + H * (s === 'L' ? 0.42 : 0.3) + hy, crouch); fz = lerp(fz, rest.z + H * (s === 'L' ? 0.25 : -0.05), crouch); pitch = lerp(pitch, 0.5, crouch);
      }
      if (st.sit) { fz = rest.z + H * 0.55; fx = rest.x * 1.2; }
      f.set(fx, fy, fz);
      wp.sh.copy(leg.a.position).applyQuaternion(wq.hips).add(wp.hips);
      wp.pole.set(sx * 0.25, 0.1, 1).applyQuaternion(_q.setFromAxisAngle(Y, c[I.hyaw] * 0.6));
      leg.solve(wp.sh, wq.hips, f, wp.pole, wq.f, wp.e);
      _tmp2.copy(leg.d1).applyQuaternion(_q2.multiplyQuaternions(wq.hips, leg.a.quaternion)).applyQuaternion(_q.copy(wq.hips).invert());
      const thigh = Math.atan2(_tmp2.z, -_tmp2.y);
      this.legSwing = Math.max(this.legSwing, thigh); this.legBack = Math.max(this.legBack, -thigh);
      _q2.setFromEuler(_eu.set(pitch, sx * 0.12 + c[I.hyaw] * 0.5 * (1 - m), 0, 'YXZ'));
      leg.c.quaternion.copy(wq.f).invert().multiply(_q2);
      const toe = b['toe' + s]; if (toe) toe.rotation.x = fy < rest.y + 0.02 ? -Math.max(0, pitch) * 0.8 : 0;
    }

    // ---- secondary motion
    const vz = this.mv.y * gait * m, vx = this.mv.x * gait * m, sway = Math.sin(this.t * 1.3 + this.seed) * 0.03;
    const sdt = Math.min(dt, 0.033);
    this.hair.update(sdt, -vz * 0.35 + fl * 0.3 - c[I.np] * 0.5 + Math.cos(ph * 2) * 0.08 * m, -this.lean * 0.4 + sway);
    // cloth hangs plumb against the pelvis tilt and is pushed out by the thighs
    this.loin.update(sdt, -Math.max(c[I.hp], this.legSwing * 0.8) - 0.03, -vx * 0.25 + sway);
    this.tail?.update(sdt, Math.max(-c[I.hp] * 0.5, 0) + 0.05 + vz * 0.3 + this.legBack * 0.6, -vx * 0.25 + sway);

  }
}
const _tmp2 = V(), _x = V(), _z = V(), _wq = Q(), _tw = Q(), _wf = V(), _wx = V();

// ------------------------------------------------------------------ quadruped
export class QuadAnim {
  constructor(rig, o = {}) {
    this.rig = rig; this.b = rig.b; this.R = rig.rest; this.o = o;
    this.legs = ['fl', 'bl'].flatMap(k => ['L', 'R'].map(s => ({ k, s, limb: new Limb(rig, k + '1' + s, k + '2' + s, k + '3' + s).hinge(_a.set(0, 0, k === 'fl' ? -1 : 1)), end: k + '3' + s, off: 0 })));
    // gallop phasing
    const offs = { flL: 0.5, flR: 0.62, blL: 0.0, blR: 0.1 };
    for (const l of this.legs) l.off = offs[l.k + l.s];
    this.H = this.R.hips.y; this.t = Math.random() * 9; this.phase = Math.random(); this.move = 0; this.act = null; this.flinch = 0; this.dead = 0; this.look = 0;
    this.q = { hips: Q(), spine: Q(), chest: Q(), f: Q() }; this.v = { hips: V(), spine: V(), chest: V(), sh: V(), t: V(), e: V(), pole: V() };
  }
  play(name, { dur, lead = 0 } = {}) {
    const D = { slash: [0.55, 0.45], bite: [0.55, 0.45], windup: [1, 1, true], slam: [0.6, 0.15], roar: [1.4, 0.3], leap: [0.5, 0.5] }[name] || [0.55, 0.45];
    this.act = { name, t: lead * D[1], dur: dur || D[0], hold: !!D[2] };
    return { dur: this.act.dur, hit: D[1] };
  }
  stop() { this.act = null; }
  get busy() { return !!this.act; }
  hit(s = 1) { this.flinch = Math.min(1.3, this.flinch + s); }
  update(dt, st) {
    dt = Math.min(dt, 0.1); this.t += dt;
    const b = this.b, R = this.R, H = this.H, { q, v } = this;
    const sp = st.speed || 0, g = clamp(sp / (H * 8), 0, 1.2);
    this.move = damp(this.move, sp > 0.3 ? 1 : 0, 8, dt);
    const stride = H * (1.0 + g * 1.3);
    this.phase = (this.phase + dt * sp / stride) % 1;
    this.flinch = damp(this.flinch, 0, 8, dt);
    this.dead = st.dead ? Math.min(1, this.dead + dt / 0.8) : 0;
    // riding a shoulder, she glances about and sways against each stride
    const ride = st.tuck === 'perch' ? 1 : 0, sway = ride ? clamp((st.sway || 0) / 5, 0, 1) : 0;
    const glance = ride && !st.look ? clamp(Math.sin(this.t * 0.7) * 1.6 + Math.sin(this.t * 1.9) * 0.5, -0.7, 0.8) * 0.7 + 0.15 : 0;
    this.look = damp(this.look, clamp(st.look || glance, -0.8, 0.8), 5, dt);
    const m = this.move, ph = this.phase * TAU, br = Math.sin(this.t * 3);
    let y = -0.04 + Math.sin(ph) * 0.06 * m + br * 0.006, z = 0, pitch = Math.cos(ph) * 0.1 * m, flex = Math.sin(ph) * 0.1 * m, neck = 0.15 * (1 - m) + 0.1 * m - Math.cos(ph) * 0.08 * m, head = -0.1, jaw = -0.05 + br * 0.08 + m * 0.3, yaw = 0, front = 0;
    if (this.act) {
      const a = this.act; a.t += dt / a.dur; if (a.t >= 1) { if (a.hold) a.t = 1; else this.act = null; }
      const t = Math.min(1, a.t);
      if (a.name === 'windup') { const k = ease.out(Math.min(1, t * 1.6)); y -= 0.2 * k; z -= 0.15 * k; pitch += 0.12 * k; neck += 0.25 * k; head -= 0.3 * k; jaw = 0.5 + Math.sin(this.t * 40) * 0.08; }
      else if (a.name === 'roar') { const k = Math.sin(Math.min(1, t) * Math.PI) ** 0.6; neck -= 0.6 * k; head -= 0.3 * k; pitch -= 0.15 * k; jaw = 0.2 + 0.6 * k; y -= 0.08 * k; }
      else if (a.name === 'leap') { const k = Math.sin(t * Math.PI); y += 0.5 * k; pitch = lerp(-0.35, 0.3, t); front = k; jaw = 0.8; }
      else {
        const hitT = a.name === 'slam' ? 0.15 : 0.45;
        const w = a.name === 'slam' ? 1 - smooth(t / hitT) : Math.sin(clamp(t / hitT, 0, 1) * Math.PI * 0.5) * (t < hitT ? 1 - smooth((t - hitT * 0.6) / (hitT * 0.4)) : 0);
        const s = t < hitT ? smooth((t - hitT * 0.6) / (hitT * 0.4)) : 1 - smooth((t - hitT) / (1 - hitT));
        z += (-0.12 * w + 0.35 * s); y += -0.1 * w + 0.02 * s; pitch += 0.1 * s; neck += 0.2 * w - 0.05 * s + 0.1; head += 0.1 * s;
        jaw = t < hitT ? 0.3 + 0.7 * smooth(t / hitT) : 0.1 + 0.2 * (1 - s); yaw = Math.sin(t * 25) * 0.25 * s;
      }
    }
    if (this.o.calm) { jaw = -0.1; neck = 0.02 * (1 - m) + 0.1 * m; head = 0; }
    this.talk = damp(this.talk || 0, st.talk ? 1 : 0, 10, dt);
    if (this.talk > 0.01) { jaw = Math.max(jaw, this.talk * (st.mouth !== undefined ? 0.6 * st.mouth : 0.1 + 0.45 * Math.abs(Math.sin(this.t * 13) * Math.sin(this.t * 5.1)))); head += Math.sin(this.t * 3) * 0.06 * this.talk; }
    this.sit = damp(this.sit || 0, st.sit && sp < 0.3 ? 1 : 0, 6, dt);
    const sit = this.sit;
    if (sit > 0.01) { y -= 0.42 * sit; pitch -= 0.62 * sit; neck += 0.5 * sit; z -= 0.1 * sit; }
    if (ride) { y -= 0.42 + sway * 0.06 - Math.sin(this.t * 11) * 0.03 * sway; pitch += -0.42 + sway * 0.2; neck += 0.36 - sway * 0.15; z -= 0.05; }
    if (st.stun) { neck = 0.5; yaw = Math.sin(this.t * 4) * 0.3; y -= 0.1; }
    neck -= this.flinch * 0.3; z -= this.flinch * 0.08; jaw += this.flinch * 0.3;
    const dk = smooth(this.dead);
    b.root.rotation.set(0, 0, dk * 1.5); b.root.position.set(dk * H * 0.75, dk * H * 0.2, 0);
    if (dk) { y = lerp(y, -0.1, dk); jaw = 0.4; neck = lerp(neck, 0.1, dk); }
    v.hips.set(0, R.hips.y + y * H, R.hips.z + z * H); b.hips.position.copy(v.hips);
    q.hips.setFromEuler(_eu.set(pitch - flex, 0, 0)); b.hips.quaternion.copy(q.hips);
    b.spine.quaternion.setFromEuler(_eu.set(flex, yaw * 0.3, 0)); q.spine.multiplyQuaternions(q.hips, b.spine.quaternion);
    v.spine.copy(b.spine.position).applyQuaternion(q.hips).add(v.hips);
    b.chest.quaternion.setFromEuler(_eu.set(flex + br * 0.01, yaw * 0.3, 0)); q.chest.multiplyQuaternions(q.spine, b.chest.quaternion);
    v.chest.copy(b.chest.position).applyQuaternion(q.spine).add(v.spine);
    b.neck.quaternion.setFromEuler(_eu.set(neck, this.look * 0.5 + yaw, 0, 'YXZ'));
    b.head.quaternion.setFromEuler(_eu.set(head, this.look * 0.5 + yaw * 0.5, ride ? Math.sin(this.t * 1.1) * 0.12 : 0, 'YXZ'));
    b.jaw.rotation.x = clamp(jaw, -0.2, 1) * 0.45 - 0.1;
    for (let i = 1; i <= 3; i++) b['tail' + i].rotation.set(-0.25 * m + 0.1 + Math.sin(ph + i) * 0.1 * m + (this.act ? -0.15 : 0.1) + (i === 1 ? sit * 0.7 - ride * 0.3 : 0), Math.sin(this.t * 2.2 - i * 0.8) * (0.18 + ride * 0.15) + sit * 0.45 + ride * 0.25, 0);
    for (const l of this.legs) {
      const fr = l.k === 'fl', pq = fr ? q.chest : q.hips, pp = fr ? v.chest : v.hips, rest = R[l.end];
      const u = (this.phase + l.off + (g <= 0.5 && l.s === 'R' ? 0.4 : 0)) % 1, duty = 0.45, reach = Math.min(stride * duty * 0.5, l.limb.len * 0.6);
      let along = 0, up = 0;
      if (u < duty) along = lerp(reach, -reach, u / duty); else { const w = (u - duty) / (1 - duty); along = lerp(-reach, reach, smooth(w)); up = Math.sin(w * Math.PI) * 0.22 * H; }
      v.t.set(rest.x, rest.y + up * m + y * H * dk, rest.z + along * m + (fr ? 0.05 : -0.03) * H * (1 - m));
      if (front) { v.t.y += front * 0.45 * H + y * H * 0.5; v.t.z += (fr ? 0.35 : -0.35) * front * H; }
      if (sit > 0.01) v.t.z += (fr ? -0.12 : 0.45) * H * sit;
      if (ride) { v.t.z += (fr ? -0.28 : 0.5) * H; v.t.y -= (fr ? 0.08 : 0.05) * H; v.t.x *= 0.9; }
      else if (st.tuck) { v.t.y += 0.3 * H; v.t.z += (fr ? 0.1 : -0.1) * H; }
      if (dk) { v.t.z += (fr ? 0.2 : -0.15) * H * dk; v.t.y += 0.1 * H * dk; }
      v.sh.copy(l.limb.a.position).applyQuaternion(pq).add(pp);
      v.pole.set(0, 0, fr ? -1 : 1);
      l.limb.solve(v.sh, pq, v.t, v.pole, q.f, v.e);
      _q2.setFromEuler(_eu.set(up / H * 3 * m + front * 0.6, 0, 0));
      l.limb.c.quaternion.copy(q.f).invert().multiply(_q2);
    }
  }
}

// ------------------------------------------------------------------ spider
export class SpiderAnim {
  constructor(rig) {
    this.rig = rig; this.b = rig.b; this.R = rig.rest; this.legs = [];
    for (const s of 'LR') for (let i = 0; i < 4; i++) {
      const n = k => `l${i}${k}${s}`;
      // solve hip->ankle with the last segment folded into the lower bone
      const limb = new Limb(rig, n('a'), n('b'), n('d')).hinge(_a.set(0, 1, 0));
      this.legs.push({ limb, i, s, end: this.R[n('d')], off: ((i % 2) ^ (s === 'L' ? 1 : 0)) * 0.5 + i * 0.06 });
    }
    this.H = this.R.body.y; this.t = Math.random() * 9; this.phase = Math.random(); this.move = 0; this.act = null; this.flinch = 0; this.dead = 0;
    this.q = Q(); this.f = Q(); this.p = V(); this.sh = V(); this.tg = V(); this.e = V(); this.pole = V();
  }
  play(name, o) { return QuadAnim.prototype.play.call(this, name, o); }
  stop() { this.act = null; }
  get busy() { return !!this.act; }
  hit(s = 1) { this.flinch = Math.min(1.3, this.flinch + s); }
  update(dt, st) {
    dt = Math.min(dt, 0.1); this.t += dt;
    const b = this.b, R = this.R, H = this.H, sp = st.speed || 0;
    this.move = damp(this.move, sp > 0.3 ? 1 : 0, 10, dt);
    const stride = H * 2.4; this.phase = (this.phase + dt * sp / stride) % 1;
    this.flinch = damp(this.flinch, 0, 8, dt);
    this.dead = st.dead ? Math.min(1, this.dead + dt / 0.9) : 0;
    const m = this.move, dk = smooth(this.dead);
    let y = Math.sin(this.t * 2.5) * 0.03 + Math.sin(this.phase * TAU * 2) * 0.04 * m, z = -this.flinch * 0.15, pitch = -this.flinch * 0.15, rear = 0, fang = Math.sin(this.t * 6) * 0.1;
    if (this.act) {
      const a = this.act; a.t += dt / a.dur; if (a.t >= 1) { if (a.hold) a.t = 1; else this.act = null; }
      const t = Math.min(1, a.t);
      if (a.hold) { rear = ease.out(Math.min(1, t * 1.5)); fang = 0.5; }
      else if (a.name === 'roar') { rear = Math.sin(t * Math.PI); fang = 0.6 * rear; }
      else {
        const hT = a.name === 'slam' ? 0.15 : 0.45;
        rear = a.name === 'slam' ? 1 - smooth(t / hT) : (t < hT ? Math.sin(t / hT * Math.PI) * 0.7 : 0);
        const s = t < hT ? smooth((t - hT * 0.5) / (hT * 0.5)) : 1 - smooth((t - hT) / (1 - hT));
        z += 0.6 * s; pitch += 0.25 * s; fang = 0.7 * (1 - s) - 0.2;
      }
    }
    y += rear * 0.35; pitch -= rear * 0.5; z -= rear * 0.2;
    if (st.stun) { y -= 0.3; pitch = 0.15; }
    y = lerp(y, -0.72, dk); pitch = lerp(pitch, 0.1, dk);
    this.p.set(0, R.body.y + y * H, R.body.z + z * H); b.body.position.copy(this.p);
    this.q.setFromEuler(_eu.set(pitch, 0, Math.sin(this.phase * TAU) * 0.05 * m + dk * 0.25)); b.body.quaternion.copy(this.q);
    b.abd.rotation.set(Math.sin(this.t * 2.5 + 1) * 0.05 + rear * 0.3 - this.flinch * 0.1, Math.sin(this.t * 1.3) * 0.06, 0);
    b.abd.scale.setScalar(1 + Math.sin(this.t * 2.5) * 0.025 + (st.swell || 0));
    b.fangL.rotation.set(-fang * 0.5, 0, fang * 0.4); b.fangR.rotation.set(-fang * 0.5, 0, -fang * 0.4);
    for (const l of this.legs) {
      const u = (this.phase + l.off) % 1, reach = stride * 0.25;
      let along, up = 0;
      if (u < 0.5) along = lerp(reach, -reach, u * 2); else { const w = u * 2 - 1; along = lerp(-reach, reach, smooth(w)); up = Math.sin(w * Math.PI) * 0.35 * H; }
      this.tg.set(l.end.x, up * m + 0.01, l.end.z + along * m);
      if (!m || m < 1) this.tg.y += Math.max(0, Math.sin(this.t * 1.5 + l.i * 2 + (l.s === 'L' ? 1 : 0)) - 0.93) * 2 * H;
      if (l.i < 2 && rear > 0) { const k = rear * (l.i ? 0.5 : 1); this.tg.y += k * 1.5 * H + Math.sin(this.t * 12 + l.i) * 0.08 * k; this.tg.z += k * 0.3 * H; this.tg.x *= 1 - k * 0.2; }
      this.sh.copy(l.limb.a.position).applyQuaternion(this.q).add(this.p);
      if (dk) { _tmp2.set(l.end.x * 0.45, this.p.y + 0.1 * H + (l.i % 2) * 0.1, R.body.z + (l.end.z - R.body.z) * 0.5); this.tg.lerp(_tmp2, dk); }
      this.pole.set(l.end.x * 0.3, 1.5, 0).normalize();
      l.limb.solve(this.sh, this.q, this.tg, this.pole, this.f, this.e);
    }
  }
}
