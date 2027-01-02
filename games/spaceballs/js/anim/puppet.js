// A puppet to pose in plain terms: lean, look, put a hand here, plant a foot there.
// Distances are metres on a 1.75 m adult and are rescaled to each body. For limbs, x points outward from the
// midline, so the same numbers serve either side. Angles are radians: pitch forward or down, yaw to the left.
import { plain } from './shape.js';
import { B, ARM, LEG, qeul, qrot, qmul, qinv, qaxis, qalign, qslerp, turnBone, towardBone, vadd, vsub, vnorm, vmix, vlen, vscale, vdot } from './rig.js';

export const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sm = x => { x = sat(x); return x * x * (3 - 2 * x); };
export const ramp = (u, a, b) => sm((u - a) / (b - a));
export const lin = (u, a, b) => sat((u - a) / (b - a));
export const win = (u, a, b, c, d) => ramp(u, a, b) * (1 - ramp(u, c, d));
export const bump = (u, a, b) => Math.sin(Math.PI * lin(u, a, b));
export const mix = (a, b, t) => a + (b - a) * t;
export const EASE = {
  s: sm, l: sat, i: t => t * t * t, o: t => 1 - (1 - t) ** 3, I: t => t * t, O: t => 1 - (1 - t) * (1 - t),
  b: t => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },          // overshoot
  B: t => { const c = 3.2; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  a: t => { const c = 1.9; return (c + 1) * t * t * t - c * t * t; },                         // wind back first
  e: t => (t <= 0 || t >= 1 ? sat(t) : 2 ** (-9 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1),
  n: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  h: t => (t < 1 ? 0 : 1),
};
// Keyframes: K(u, [t0, v0, t1, v1, 'ease'?, t2, v2, ...]). The ease after a value shapes the way into it.
export function K(u, k) {
  let t0 = k[0], v0 = k[1];
  if (u <= t0) return v0;
  for (let i = 2; i < k.length; i += 2) {
    const t1 = k[i], v1 = k[i + 1]; let e = 's';
    if (typeof k[i + 2] === 'string') { e = k[i + 2]; i++; }
    if (u <= t1) {
      const f = EASE[e](sat((u - t0) / (t1 - t0 || 1)));
      return typeof v0 === 'number' ? v0 + (v1 - v0) * f : v0.map((x, j) => x + (v1[j] - x) * f);
    }
    t0 = t1; v0 = v1;
  }
  return v0;
}
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Smooth wandering noise in -1..1.
export const wob = (t, s = 0) => { const i = Math.floor(t), f = sm(t - i); return mix(hash(i + s * 57.3), hash(i + 1 + s * 57.3), f) * 2 - 1; };
export const TAU = Math.PI * 2;
export const S = Math.sin, C = Math.cos;
// A decaying wobble after an impact at time 0.
export const ring = (t, f = 18, d = 7) => (t < 0 ? 0 : Math.exp(-t * d) * Math.sin(t * f));

const ID = [0, 0, 0, 1];
const SIDES = ['L', 'R'];
export const other = s => (s === 'L' ? 'R' : 'L');

// Hand shapes: [curl, index curl]
export const GRIP = { open: [0.05, 0.05], relax: [0.3, 0.25], fist: [1, 1], hold: [0.8, 0.75], point: [1, 0], claw: [0.55, 0.55], flat: [0, 0], cup: [0.45, 0.4], pinch: [0.6, 0.5], gun: [0.85, 0.4] };

export class Puppet {
  constructor(skel, def, scale = 1) {
    this.k = skel; this.def = def; this.scale = scale;
    const R = skel.rest, m = def.meta || {};
    this.hs = m.hs || 1; this.shape = def.shape || plain(def);
    this.eye = [0, def.eye[1], def.eye[2]];
    this.u = skel.leg / 0.9;                 // legs
    this.ua = skel.arm / 0.55;               // arms
    this.sh = R[7][0];                       // half shoulder width
    this.mid = [0, R[7][1], R[7][2]];        // between the shoulders
    this.girth = Math.max(0.7, (this.sh / this.ua) / 0.2) * (m.girth || 1);
    this.deep = m.deep ?? 1;
    this.ankle = R[20][1];
    this.hipW = R[18][0];
    this.palm = skel.len[10];
    this.torso = (R[4][1] - R[0][1]) / 0.62;
    const sock = def.sock || {};
    this.mouth = sock.mouth ? sock.mouth.slice(1) : [0, def.eye[1] - 0.075 * this.hs, def.eye[2] + 0.04 * this.hs];
    this.headR = (m.headR || 0.1) * this.hs;
    this.arms = { L: {}, R: {} }; this.legs = { L: {}, R: {} };
    this.face = {}; this.drive = {};
    this.w = 1; this.lower = true; this.flip = false;
  }
  begin(P) {
    this.P = P; this.k.bind(P);
    for (const s of SIDES) { this.arms[s] = { w: 0 }; this.legs[s] = { w: 0, at: this.k.wp[LEG[s] + 2].slice(), q: this.k.wq[LEG[s] + 2].slice() }; }
    this.face = {}; this.drive = {}; this.w = 1; this.lower = true; this.flip = false; this.plant = 0; this.lookK = 1; this.dirty = false; this.yaw = 0; this.soft = false; this.after = null; this.touchK = 0; this.seated = false;
    return this;
  }
  side(s) { return this.flip ? other(s) : s; }
  get sg() { return this.flip ? -1 : 1; }

  // ---------------------------------------------------------------- trunk
  // Move the hips.
  move(x, y, z) { if (!this.lower || this.w <= 0) return this; const k = this.u * this.w; this.k.moveHip([x * k * this.sg, y * k, z * k]); this.plant = Math.max(this.plant, 1); return this; }
  // Put the hips at a height above the floor (standard metres), or in true metres with `real`.
  hipAt(y, z = 0, x = 0, real = false) {
    if (!this.lower || this.w <= 0) return this;
    const k = real ? 1 / this.scale : this.u, c = this.k.wp[0];
    this.k.moveHip(vscale([x * k * this.sg - c[0], y * k - c[1], z * k - c[2]], this.w)); return this;
  }
  // Turn the whole body about the hips.
  tilt(p = 0, y = 0, r = 0) { if (!this.lower || this.w <= 0) return this; const w = this.w; turnBone(this.P, 0, qeul(p * w, y * w * this.sg, r * w * this.sg), true); this.k.fk(); return this; }
  // Set the body's attitude outright.
  lie(p = 0, y = 0, r = 0, order) {
    if (!this.lower || this.w <= 0) return this;
    const q = order === 'zyx' ? qmul(qaxis(0, 1, 0, y * this.sg), qmul(qaxis(0, 0, 1, r * this.sg), qaxis(1, 0, 0, p))) : qeul(p, y * this.sg, r * this.sg);
    towardBone(this.P, 0, q, this.w); this.k.fk(); return this;
  }
  // Straighten the captured pose of the trunk toward rest.
  erect(k = 1, legs = false) {
    k *= this.w; if (k <= 0) return this;
    for (let i = this.lower ? 0 : 1; i < 6; i++) towardBone(this.P, i, ID, k);
    if (legs && this.lower) for (let i = 18; i < 26; i++) towardBone(this.P, i, ID, k);
    this.k.fk(); return this;
  }
  // Bend the spine: forward, sideways (+ to the left), twist (+ to the left).
  lean(p = 0, side = 0, tw = 0) {
    const w = this.w; if (w <= 0) return this;
    const q = qeul(p * w / 3, tw * w * this.sg / 3, -side * w * this.sg / 3);
    for (let i = 1; i <= 3; i++) turnBone(this.P, i, q);
    this.k.sub(1); return this;
  }
  // Turn the head: down, to the left, tilt to the left.
  head(p = 0, y = 0, r = 0) {
    const w = this.w; if (w <= 0) return this;
    turnBone(this.P, 4, qeul(p * w * 0.4, y * w * this.sg * 0.4, -r * w * this.sg * 0.4));
    turnBone(this.P, 5, qeul(p * w * 0.6, y * w * this.sg * 0.6, -r * w * this.sg * 0.6));
    this.k.sub(4); return this;
  }
  shrug(k, fwd = 0, s) {
    for (const sd of s ? [this.side(s)] : SIDES) { const g = sd === 'L' ? 1 : -1; turnBone(this.P, ARM[sd], qeul(0, -g * fwd * this.w, g * k * this.w)); this.k.sub(ARM[sd]); }
    return this;
  }
  bone(n, x, y = 0, z = 0) { const i = B[n]; turnBone(this.P, i, qeul(x * this.w, y * this.w, z * this.w)); this.k.sub(i); return this; }

  // ---------------------------------------------------------------- frames
  // A point given in a frame of the body, in model space.
  at(fr, x, y, z, g = 1) {
    const k = this.k;
    switch (fr) {
      case 'head': return k.point(5, [x * g * this.hs, this.eye[1] + y * this.hs, this.eye[2] + z * this.hs]);
      case 'mouth': return k.point(5, [x * g * this.hs, this.mouth[1] + y * this.hs, this.mouth[2] + z * this.hs]);
      case 'hips': return k.point(0, [x * g * this.u * this.girth, k.leg + y * this.u, k.J[2] + z * this.u * this.deep]);
      case 'sh': return k.point(3, [g * (this.sh + x * this.ua), this.mid[1] + y * this.ua, this.mid[2] + z * this.ua]);
      case 'ground': return [x * g * this.u, y * this.u, z * this.u];
      case 'real': return [x * g / this.scale, y / this.scale, z / this.scale];
      case 'body': { // upright frame carried by the hips
        const c = k.wp[0]; return [c[0] + x * g * this.ua * this.girth, c[1] + (this.mid[1] - k.leg) + y * this.ua, c[2] + z * this.ua * this.deep];
      }
      default: return k.point(3, [x * g * this.ua * this.girth, this.mid[1] + y * this.ua, this.mid[2] + z * this.ua * (z > 0 ? this.deep : 1)]);
    }
  }
  frameQ(fr) { return fr === 'head' || fr === 'mouth' ? this.k.wq[5] : fr === 'hips' ? this.k.wq[0] : fr === 'ground' || fr === 'real' || fr === 'body' ? ID : this.k.wq[3]; }

  // ---------------------------------------------------------------- arms
  // Put the grip of a hand at (x, y, z) in frame `o.at` (default 'chest': from between the shoulders).
  // o.f direction the fingers point, o.n direction the palm faces; or o.up / o.fw for the axes of what is held.
  // o.e direction the elbow points. o.g grip name or [curl, index]. o.w weight.
  hand(s, x, y, z, o = {}) {
    let w = (o.w ?? 1) * this.w;
    if (o.touch && this.touchK) w = Math.min(1, w * this.touchK); if (w <= 0.001) return this;
    const sd = this.side(s), g = sd === 'L' ? 1 : -1, fr = o.at || 'chest', A = this.arms[sd];
    const t = o.pos || this.at(fr, x, y, z, g), fq = o.fq || this.frameQ(o.dir || fr);
    const D = v => qrot(fq, [v[0] * g, v[1], v[2]]);
    let q = null;
    let f = o.f, n = o.n;
    if (o.up) { // prop axes: +y out of the thumb side, +z through the knuckles
      const up = vnorm(o.up); f = o.fw || [0, 0, 1];
      f = vnorm(vadd(f, up, -vdot(f, up)));
      // on the left hand the palm faces f x up
      n = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
    }
    if (f || n) {
      if (!f) { const d = qrot(qinv(fq), vnorm(vsub(t, this.k.wp[ARM[sd] + 1]))); f = [d[0] * g, d[1], d[2]]; }
      if (!n) n = Math.abs(f[1]) > 0.8 ? [-1, 0, 0] : [0, -1, 0];
      q = qalign([g, 0, 0], [0, -1, 0], D(f), D(n));
    }
    const e = o.e ? D(o.e) : qrot(this.k.wq[3], vnorm([g * 0.55, -1, -0.35]));
    const grip = o.g === undefined ? null : typeof o.g === 'string' ? GRIP[o.g] : typeof o.g === 'number' ? [o.g, o.g] : o.g;
    const an = o.pos ? -1 : fr === 'head' || fr === 'mouth' ? 5 : fr === 'hips' ? 0 : fr === 'ground' || fr === 'real' || fr === 'body' ? -1 : 3;
    this.setArm(A, t, q, e, grip, w, o, an);
    return this;
  }
  // Targets ride with the bone they were measured from, should a later layer move it.
  anchor(A, an) {
    A.an = an; if (an < 0) return;
    const iq = qinv(this.k.wq[an]);
    A.lt = qrot(iq, vsub(A.t, this.k.wp[an])); A.le = qrot(iq, A.e); A.lq = A.q ? qmul(iq, A.q) : null;
  }
  follow(A) {
    if (!(A.an >= 0)) return;
    const q = this.k.wq[A.an]; A.t = vadd(this.k.wp[A.an], qrot(q, A.lt)); A.e = qrot(q, A.le); if (A.lq) A.q = qmul(q, A.lq);
  }
  setArm(A, t, q, e, grip, w, o, an) {
    if (A.w > 0 && w < 1) {
      this.follow(A);
      A.t = vmix(A.t, t, w); A.e = vnorm(vmix(A.e, e, w));
      if (q) A.q = A.q ? qslerp(A.q, q, w) : q; else if (A.q && w > 0.5) A.q = null;
      if (grip) A.g = A.g ? [mix(A.g[0], grip[0], w), mix(A.g[1], grip[1], w)] : grip;
      A.w = Math.max(A.w, w); this.anchor(A, w > 0.5 ? an : A.an); return;
    }
    A.t = t; A.q = q; A.e = e; A.g = grip || (A.gw ? A.g : null); A.w = w; A.wrist = o.wrist; if (grip) A.gw = undefined;
    this.anchor(A, an);
  }
  both(x, y, z, o) { this.hand('L', x, y, z, o); return this.hand('R', x, y, z, o); }
  // Only shape the fingers.
  grip(s, g) { const A = this.arms[this.side(s)]; A.g = typeof g === 'string' ? GRIP[g] : typeof g === 'number' ? [g, g] : g; A.gw = this.w; return this; }
  // Swing an arm outright from the shoulder: `out` from hanging (0) through level (1.57) to overhead (3), `fwd` forward, `bend` at the elbow.
  arm(s, out, fwd = 0, bend = 0.2, o = {}) {
    const w = (o.w ?? 1) * this.w; if (w <= 0.001) return this;
    const sd = this.side(s), g = sd === 'L' ? 1 : -1, a = ARM[sd], P = this.P;
    towardBone(P, a, ID, w);
    // down from the T, then forward about the body's side axis
    const q = qmul(qaxis(1, 0, 0, -fwd), qmul(qaxis(0, 0, 1, -g * (1.5708 - out)), qaxis(1, 0, 0, o.tw ?? 0)));
    towardBone(P, a + 1, q, w);
    towardBone(P, a + 2, o.side ? qaxis(0, 0, 1, g * bend) : qaxis(0, 1, 0, -g * bend), w);
    towardBone(P, a + 3, qeul(o.roll || 0, -g * (o.flex || 0), -g * (o.droop ?? 0.1)), w);
    this.k.sub(a);
    const A = this.arms[sd]; A.w *= 1 - w;
    if (o.g !== undefined) this.grip(s, o.g);
    return this;
  }
  arms2(out, fwd, bend, o) { this.arm('L', out, fwd, bend, o); return this.arm('R', out, fwd, bend, o); }

  // ---------------------------------------------------------------- legs
  // Plant a foot at (x outward, y up, z forward) on the floor. o.p pitch (+ toes down), o.y toe-out, o.k knee direction.
  foot(s, x, y, z, o = {}) {
    const w = (o.w ?? 1) * this.w; if (!this.lower || w <= 0.001) return this;
    const sd = this.side(s), g = sd === 'L' ? 1 : -1, L = this.legs[sd], u = o.real ? 1 / this.scale : this.u;
    const wx = o.real ? u : u * Math.max(1, this.hipW / (0.09 * this.u) * 0.9);
    let t = [x * g * wx, y * u + this.ankle, z * u];
    if (o.rel) { const c = this.k.wp[0]; t = [c[0] + x * g * wx, c[1] + y * u, c[2] + z * u]; }
    const q = qeul(o.p || 0, g * (o.y ?? 0.12), -g * (o.r || 0));
    const kn = o.k ? [o.k[0] * g, o.k[1], o.k[2]] : qrot(qaxis(0, 1, 0, g * (o.y ?? 0.12)), [0, 0.1, 1]);
    if (L.w > 0 && w < 1) { L.t = vmix(L.t, t, w); L.tq = qslerp(L.tq, q, w); L.kn = vmix(L.kn, kn, w); L.w = Math.max(L.w, w); }
    else { L.t = t; L.tq = q; L.kn = kn; L.w = w; }
    L.toe = o.toe || 0;
    return this;
  }
  feet(x, y, z, o) { this.foot('L', x, y, z, o); return this.foot('R', x, y, z, o); }
  // Swing a leg outright: forward, outward, knee bend, toe point.
  leg(s, fwd, out = 0, bend = 0, toe = 0, w = 1) {
    w *= this.w; if (!this.lower || w <= 0.001) return this;
    const sd = this.side(s), g = sd === 'L' ? 1 : -1, a = LEG[sd], P = this.P;
    towardBone(P, a, qmul(qaxis(0, 0, 1, g * out), qaxis(1, 0, 0, -fwd)), w);
    towardBone(P, a + 1, qaxis(1, 0, 0, bend), w); towardBone(P, a + 2, qaxis(1, 0, 0, toe), w); towardBone(P, a + 3, ID, w);
    this.k.sub(a); this.legs[sd].w *= 1 - w; this.legs[sd].free = true;
    return this;
  }
  legs2(fwd, out, bend, toe, w) { this.leg('L', fwd, out, bend, toe, w); return this.leg('R', fwd, out, bend, toe, w); }
  // Take the legs as they now stand for where the feet belong.
  mark() { for (const s of SIDES) { const L = this.legs[s], a = LEG[s] + 2; L.at = this.k.wp[a].slice(); L.q = this.k.wq[a].slice(); } return this; }
  // Where the grip of a hand is now.
  gripAt(s) { const sd = this.side(s), a = ARM[sd] + 3, g = sd === 'L' ? 1 : -1; return vadd(this.k.wp[a], qrot(this.k.wq[a], [g * this.palm * 0.82, -this.palm * 0.36, this.palm * 0.05])); }
  // Move a hand by an offset from where the motion has it, keeping the arm's own form.
  nudge(s, d, w = 1) { const A = this.arms[this.side(s)]; w *= this.w; A.n = A.n ? vadd(A.n, d, w) : vscale(d, w); return this; }
  free() { if (this.lower) { this.legs.L.free = this.legs.R.free = true; } return this; }

  // ---------------------------------------------------------------- expression
  feel(o, k = 1) { k *= this.w; if (k <= 0.01) return this; for (const n in o) this.face[n] = Math.max(this.face[n] || 0, o[n] * k); return this; }
  set(n, v) { this.drive[n] = typeof v === 'number' ? v * this.w : v; return this; }
  nolook(k = 0) { this.lookK = Math.min(this.lookK, mix(1, k, this.w)); return this; }

  // ---------------------------------------------------------------- solve
  solve() {
    const k = this.k, P = this.P;
    for (const s of SIDES) {
      const L = this.legs[s], a = LEG[s];
      let t = L.t, q = L.tq, w = L.w, kn = L.kn;
      if (w <= 0.001) {
        if (!this.plant || L.free) continue;
        if (this.soft) { k.shift(a, L.at, qrot(k.wq[0], [0, 0.1, 1])); continue; }
        t = L.at; q = L.q; w = 1; kn = null;
      }
      else if (w < 1 && this.plant && !L.free) { t = vmix(L.at, t, w); q = qslerp(L.q, q, w); w = 1; }
      if (!kn) { const mid = vmix(k.wp[a], k.wp[a + 2], 0.5); kn = vnorm(vadd(vsub(k.wp[a + 1], mid), qrot(k.wq[0], [0, 0, 1]), 0.15 * this.u)); }
      k.reach(a, t, kn, [0, 0, 1], w);
      k.orient(a + 2, q, w, 0);
      if (L.w > 0) towardBone(P, a + 3, qaxis(1, 0, 0, -(L.toe || 0)), w);
    }
    for (const s of SIDES) {
      const A = this.arms[s], a = ARM[s], g = s === 'L' ? 1 : -1;
      if (A.w > 0.001) {
        this.follow(A);
        const off = [g * this.palm * 0.82, -this.palm * 0.36, this.palm * 0.05];
        let t = A.t;
        if (!A.wrist) t = A.q ? vsub(t, qrot(A.q, off)) : vadd(t, vnorm(vsub(t, k.wp[a + 1])), -this.palm * 0.8);
        // the shoulder follows a long or high reach
        const d = vsub(t, k.wp[a + 1]), dl = vlen(d) / k.arm, up = qrot(qinv(k.wq[3]), d)[1] / k.arm;
        const lift = sat((up + 0.1) * 0.8) * 0.3, fw = sat((dl - 0.85) * 3) * 0.15;
        if (lift > 0 || fw > 0) { turnBone(P, a, qeul(0, -g * fw * A.w, g * lift * A.w)); k.sub(a); }
        k.reach(a + 1, t, A.e, [0, 0, -1], A.w);
        if (A.q) k.orient(a + 3, A.q, A.w, 0.6);
        else towardBone(P, a + 3, qaxis(0, 0, 1, -g * 0.1), A.w);
      }
      if (A.n && A.w < 0.999) k.shift(a + 1, vadd(k.wp[a + 3], A.n, 1 - A.w), qrot(k.wq[3], [g * 0.5, -1, -0.3]));
      if (A.g) {
        const w = A.gw ?? Math.max(A.w, 0.001), c = A.g[0];
        towardBone(P, a + 4, qaxis(0, 0, 1, -g * c * 1.35), w); towardBone(P, a + 5, qaxis(0, 0, 1, -g * c * 1.5), w);
      }
    }
    k.fk();
    if (this.after) for (const f of this.after) f(this);
  }
  then(f) { (this.after ||= []).push(f); return this; }
}
