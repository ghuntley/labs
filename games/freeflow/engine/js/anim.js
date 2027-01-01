// Skeletons, clip sampling, authored key poses and blending.
import { qmul, qaxis, qeuler, qinv, qrot, qfromTo, qslerp, qnorm, norm, cross, dot, sub, add, scale, madd } from './math.js';

export const TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
export const TI = Object.fromEntries(TRACKS.map((t, i) => [t, i]));
const TPARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const NT = TRACKS.length;
const D2R = Math.PI / 180;

/** A pose: local rotations for the 22 tracked bones, hip offset, and hand curl. */
export class Pose {
  constructor() { this.q = new Float32Array(NT * 4); for (let i = 0; i < NT; i++) this.q[i * 4 + 3] = 1; this.root = [0, 1, 0]; this.fist = [1, 1]; this.point = 0; }
  get(i) { return [this.q[i * 4], this.q[i * 4 + 1], this.q[i * 4 + 2], this.q[i * 4 + 3]]; }
  set(i, q) { this.q[i * 4] = q[0]; this.q[i * 4 + 1] = q[1]; this.q[i * 4 + 2] = q[2]; this.q[i * 4 + 3] = q[3]; }
  copy(p) { this.q.set(p.q); this.root[0] = p.root[0]; this.root[1] = p.root[1]; this.root[2] = p.root[2]; this.fist[0] = p.fist[0]; this.fist[1] = p.fist[1]; this.point = p.point; return this; }
  blend(p, t, mask) {
    if (t <= 0) return this;
    const a = this.q, b = p.q;
    for (let i = 0; i < NT; i++) {
      const w = mask ? t * mask[i] : t; if (w <= 0) continue;
      const o = i * 4; let s = (a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3]) < 0 ? -w : w;
      const k = 1 - w, x = a[o] * k + b[o] * s, y = a[o + 1] * k + b[o + 1] * s, z = a[o + 2] * k + b[o + 2] * s, ww = a[o + 3] * k + b[o + 3] * s, l = 1 / (Math.hypot(x, y, z, ww) || 1);
      a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
    }
    if (!mask) { for (let i = 0; i < 3; i++) this.root[i] += (p.root[i] - this.root[i]) * t; }
    this.fist[0] += (p.fist[0] - this.fist[0]) * t; this.fist[1] += (p.fist[1] - this.fist[1]) * t; this.point += (p.point - this.point) * t;
    return this;
  }
  /** Multiply an extra rotation in the bone's parent space. */
  pre(name, q) { const i = TI[name]; this.set(i, qmul(q, this.get(i))); }
  post(name, q) { const i = TI[name]; this.set(i, qmul(this.get(i), q)); }
  world(i) { let q = this.get(i); for (let p = TPARENT[i]; p >= 0; p = TPARENT[p]) q = qmul(this.get(p), q); return q; }
  setWorld(i, w) { const p = TPARENT[i]; this.set(i, p < 0 ? w : qmul(qinv(this.world(p)), w)); }
}
export const UPPER = Float32Array.from(TRACKS, (t, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.5 : 1));
export const LOWER = Float32Array.from(TRACKS, (t, i) => (i >= 14 ? 1 : 0));

export class AnimLib {
  constructor(pack) {
    this.rot = pack.v.rot; this.root = pack.v.root; this.clips = {};
    for (const [k, c] of Object.entries(pack.clips)) this.clips[k] = { ...c, name: k, dur: (c.loop ? c.frames : c.frames - 1) / c.fps };
  }
  has(n) { return !!this.clips[n]; }
  sample(name, t, out) {
    const c = this.clips[name] ?? this.clips.idle;
    let f = t * c.fps;
    if (c.loop) f = ((f % c.frames) + c.frames) % c.frames; else f = Math.max(0, Math.min(c.frames - 1, f));
    const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % c.frames : Math.min(c.frames - 1, i0 + 1), w = f - i0;
    const R = this.rot, a = (c.start + i0) * NT * 4, b = (c.start + i1) * NT * 4, o = out.q;
    for (let i = 0; i < NT * 4; i += 4) {
      const d = R[a + i] * R[b + i] + R[a + i + 1] * R[b + i + 1] + R[a + i + 2] * R[b + i + 2] + R[a + i + 3] * R[b + i + 3], s = d < 0 ? -w : w, k = 1 - w;
      const x = R[a + i] * k + R[b + i] * s, y = R[a + i + 1] * k + R[b + i + 1] * s, z = R[a + i + 2] * k + R[b + i + 2] * s, ww = R[a + i + 3] * k + R[b + i + 3] * s, l = 1 / (Math.hypot(x, y, z, ww) || 1);
      o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = ww * l;
    }
    for (let i = 0; i < 3; i++) out.root[i] = this.root[(c.start + i0) * 3 + i] * (1 - w) + this.root[(c.start + i1) * 3 + i] * w;
    out.fist[0] = out.fist[1] = 1; out.point = 0;
    return out;
  }
}

// ---------- authored poses ----------
function frameQ(d0, r0, d1, r1) {
  // rotation taking axis d0 -> d1 while aligning reference r0 -> r1
  const basis = (d, r) => { const x = norm(d); let y = madd(r, x, -dot(r, x)); if (Math.hypot(...y) < 1e-4) { y = Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; y = madd(y, x, -dot(y, x)); } y = norm(y); return [x, y, cross(x, y)]; };
  const A = basis(d0, r0), B = basis(d1, r1);
  const m = [0, 1, 2].map(i => [0, 1, 2].map(j => B[0][i] * A[0][j] + B[1][i] * A[1][j] + B[2][i] * A[2][j]));
  return matToQ(m);
}
export function matToQ(m) {
  const t = m[0][0] + m[1][1] + m[2][2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]; }
  return qnorm(q);
}
const eul = e => (e ? qeuler((e[0] || 0) * D2R, (e[1] || 0) * D2R, (e[2] || 0) * D2R) : [0, 0, 0, 1]);

/**
 * Build a Pose from a description. Limb directions are in chest space (arms) or hip space (legs),
 * written for the left side: +x is outward, +y up, +z forward. The right side mirrors automatically.
 *   arm: [upperDir, foreDir, palmDir?]   leg: [thighDir, shinDir, footPitch?]
 * Angles are [pitch(forward+), yaw(left+), roll] in degrees.
 */
export function makePose(d) {
  const p = new Pose();
  p.set(TI.hips, eul(d.hips));
  const sp = d.spine || [0, 0, 0];
  for (const [b, k] of [['spine', 0.3], ['chest', 0.35], ['upperChest', 0.35]]) p.set(TI[b], eul([(sp[0] || 0) * k, (sp[1] || 0) * k, (sp[2] || 0) * k]));
  const hd = (d.head || [0, 0, 0]).map((v, i) => Math.max(i ? -70 : -60, Math.min(i ? 70 : 50, v || 0)));
  p.set(TI.neck, eul([(hd[0] || 0) * 0.4, (hd[1] || 0) * 0.4, (hd[2] || 0) * 0.4])); p.set(TI.head, eul([(hd[0] || 0) * 0.6, (hd[1] || 0) * 0.6, (hd[2] || 0) * 0.6]));
  p.root = d.root ? [d.root[0], d.root[1], d.root[2]] : [0, 1, 0];
  const chestW = p.world(TI.upperChest), hipsW = p.get(TI.hips);
  for (const [S, sg, k] of [['L', 1, 0], ['R', -1, 1]]) {
    const M = v => norm([v[0] * sg, v[1], v[2]]);
    let arm = d['arm' + S] || d.arms || [[0.25, -1, 0], [0.15, -1, 0.25]];
    let space = d.armSpace === 'body' ? [0, 0, 0, 1] : chestW;
    const reach = d['reach' + S];
    if (reach) { // place the wrist at a point (metres, body space, relative to the hips)
      const sh = refJoint(p, TI['upperArm' + S]), to = sub(reach, sh), L1 = 0.263, L2 = 0.268;
      const dist = Math.min(L1 + L2 - 0.005, Math.max(0.08, Math.hypot(...to))), dir = norm(to);
      const a = (L1 * L1 + dist * dist - L2 * L2) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      let pole = d['pole' + S] || [sg * 0.6, -1, -0.2]; pole = norm(madd(pole, dir, -dot(pole, dir)));
      const el = add(scale(dir, a), scale(pole, h)), wr = sub(scale(dir, dist), el);
      arm = [[el[0] * sg, el[1], el[2]], [wr[0] * sg, wr[1], wr[2]], arm[2], null, arm[4]]; space = [0, 0, 0, 1];
    }
    const u = qrot(space, M(arm[0])), f = qrot(space, M(arm[1]));
    // clavicle follows raised arms a little
    const lift = reach ? 0 : Math.max(0, M(arm[0])[1]) * 0.35, fwd = reach ? 0 : Math.max(0, M(arm[0])[2]) * 0.18;
    p.set(TI['shoulder' + S], qmul(qaxis(0, 0, 1, lift * sg), qaxis(0, 1, 0, -fwd * sg)));
    const ax = [sg, 0, 0], hinge0 = cross(ax, [0, 0, 1]);
    let hinge = cross(u, f); const bendAmt = Math.hypot(...hinge);
    const fallback = qrot(space, M(arm[3] || [0.3, -0.2, -1]));
    let pole = cross(u, scale(fallback, -1)); // elbow points along fallback
    hinge = bendAmt > 0.25 ? norm(hinge) : norm(add(scale(norm(pole), 1 - bendAmt * 4), scale(bendAmt > 1e-3 ? norm(hinge) : [0, 0, 0], bendAmt * 4)));
    const wu = frameQ(ax, hinge0, u, hinge); p.setWorld(TI['upperArm' + S], wu);
    let wf = qmul(qfromTo(u, f), wu);
    let wh = wf;
    if (arm[2]) { // palm direction: rotate about the forearm
      const want = qrot(space, M(arm[2])), cur = qrot(wf, [0, -1, 0]);
      const a = norm(madd(cur, f, -dot(cur, f))), b = norm(madd(want, f, -dot(want, f)));
      const ang = Math.atan2(dot(cross(a, b), f), dot(a, b));
      wf = qmul(qaxis(f[0], f[1], f[2], ang * 0.6), wf); wh = qmul(qaxis(f[0], f[1], f[2], ang), wh);
    }
    if (arm[4]) wh = qmul(wh, qaxis(0, 0, 1, arm[4] * D2R * sg)); // wrist extension
    p.setWorld(TI['foreArm' + S], wf); p.setWorld(TI['hand' + S], wh);

    const leg = d['leg' + S] || d.legs || [[0.08, -1, 0], [0.05, -1, -0.05]];
    const ls = d.legSpace === 'body' ? [0, 0, 0, 1] : hipsW;
    const t = qrot(ls, M(leg[0])), s = qrot(ls, M(leg[1]));
    const lh0 = cross([0, -1, 0], [0, 0, -1]);
    let lh = cross(t, s); const lb = Math.hypot(...lh);
    const knee = qrot(ls, M(leg[3] || [0.15, 0, 1]));
    const lp = norm(cross(knee, t));
    lh = lb > 0.3 ? norm(lh) : norm(add(scale(lp, 1 - lb * 3.3), scale(lb > 1e-3 ? norm(lh) : [0, 0, 0], lb * 3.3)));
    const wt = frameQ([0, -1, 0], lh0, t, lh); p.setWorld(TI['thigh' + S], wt);
    const ws = qmul(qfromTo(t, s), wt); p.setWorld(TI['shin' + S], ws);
    if (leg[2] === undefined && d.planted !== false && !d.air) {
      // keep the sole flat on the ground, pointing where the knee points
      const fw = qrot(wt, [0, 0, 1]), yaw = Math.atan2(fw[0], fw[2]);
      p.setWorld(TI['foot' + S], qaxis(0, 1, 0, yaw));
    } else p.set(TI['foot' + S], qaxis(1, 0, 0, (leg[2] ?? 35) * D2R));
    p.fist[k] = (Array.isArray(d.fist) ? d.fist[k] : d.fist) ?? 1;
  }
  p.point = d.point ?? 0;
  if (d.ground !== false && !d.air && !d.noGround) groundPose(p, d.lift ?? 0);
  return p;
}

const REFOFF = { spine: [0, 0.089, -0.033], chest: [0, 0.141, 0.009], upperChest: [0, 0.132, -0.009], shoulderL: [0.023, 0.122, 0.052], upperArmL: [0.229, -0.029, -0.004], shoulderR: [-0.023, 0.122, 0.052], upperArmR: [-0.229, -0.029, -0.004] };
function refJoint(p, i) {
  if (i <= 0) return [0, 0, 0];
  const par = TPARENT[i]; return add(refJoint(p, par), qrot(p.world(par), REFOFF[TRACKS[i]]));
}
// Reference leg geometry, in hip heights, used to seat authored poses on the floor.
const REF = { hip: [0.115, -0.005, -0.01], thigh: 0.456, shin: 0.463, ankle: 0.076, toe: 0.14 };
export function groundPose(p, lift = 0) {
  const h = p.get(TI.hips); let lo = 9;
  for (const [S, sg] of [['L', 1], ['R', -1]]) {
    const a = qrot(h, [REF.hip[0] * sg, REF.hip[1], REF.hip[2]]);
    const k = madd(a, qrot(p.world(TI['thigh' + S]), [0, -1, 0]), REF.thigh);
    const f = madd(k, qrot(p.world(TI['shin' + S]), [0, -1, 0]), REF.shin);
    const t = madd(f, qrot(p.world(TI['foot' + S]), [0, -0.4, 1]), REF.toe);
    lo = Math.min(lo, f[1] - REF.ankle, k[1] - 0.06, t[1] - 0.02);
  }
  p.root[1] = -lo + lift;
  return p;
}

/** Mirror a pose description left/right. */
export function mirrorDef(d) {
  const o = { ...d };
  for (const k of ['arm', 'leg']) { if (d[k + 'L'] || d[k + 'R']) { o[k + 'L'] = d[k + 'R']; o[k + 'R'] = d[k + 'L']; } }
  for (const k of ['reach', 'pole']) if (d[k + 'L'] || d[k + 'R']) { const m = v => v && [-v[0], v[1], v[2]]; o[k + 'L'] = m(d[k + 'R']); o[k + 'R'] = m(d[k + 'L']); }
  for (const k of ['hips', 'spine', 'head']) if (d[k]) o[k] = [d[k][0] || 0, -(d[k][1] || 0), -(d[k][2] || 0)];
  if (d.root) o.root = [-d.root[0], d.root[1], d.root[2]];
  if (Array.isArray(d.fist)) o.fist = [d.fist[1], d.fist[0]];
  return o;
}

// ---------- skeleton ----------
export const MAX_BONES = 64;
export class Skeleton {
  constructor(ch) {
    this.bones = ch.bones; this.n = ch.bones.length; this.bi = ch.bi;
    if (this.n > MAX_BONES) throw new Error(`Too many bones (${this.n})`);
    this.off = ch.bones.map(b => (b.parent < 0 ? b.pos : sub(b.pos, ch.bones[b.parent].pos)));
    this.track = ch.bones.map(b => TI[b.name] ?? -1);
    this.wq = ch.bones.map(() => [0, 0, 0, 1]); this.wp = ch.bones.map(() => [0, 0, 0]);
    this.local = ch.bones.map(() => [0, 0, 0, 1]);
    this.mats = new Float32Array(MAX_BONES * 12);
    this.hipH = ch.bones[0].pos[1];
    this.chains = (ch.chains || []).map(c => ({ ...c, pts: null, rest: [...c.bones.map(b => ch.bones[b].pos), c.tip] }));
    this.fingers = ['L', 'R'].map((S, k) => ({ sg: k ? -1 : 1, k, ids: ['thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2'].map(n => this.bi[n + S]) }));
  }
  /** rootQ/rootP/scale place the model in the world. */
  solve(pose, rootP, rootQ, s = 1) {
    for (const F of this.fingers) {
      const c = pose.fist[F.k], sg = F.sg, pt = F.k === 1 ? pose.point : 0, ci = c * (1 - pt);
      const z = a => qaxis(0, 0, 1, -a * sg);
      this.local[F.ids[4]] = z(0.25 + c * 1.25); this.local[F.ids[5]] = z(0.3 + c * 1.45);
      this.local[F.ids[2]] = z(0.2 + ci * 1.3); this.local[F.ids[3]] = z(0.25 + ci * 1.5);
      this.local[F.ids[0]] = qmul(qaxis(0, 1, 0, (0.1 + c * 0.5) * sg), qaxis(1, 0, 0, c * 0.5));
      this.local[F.ids[1]] = qmul(qaxis(0, 1, 0, c * 0.6 * sg), z(c * 0.5));
    }
    this.s = s;
    for (let i = 0; i < this.n; i++) {
      const b = this.bones[i], t = this.track[i];
      const lq = t >= 0 ? [pose.q[t * 4], pose.q[t * 4 + 1], pose.q[t * 4 + 2], pose.q[t * 4 + 3]] : this.local[i];
      if (b.parent < 0) {
        qmul(rootQ, lq, this.wq[i]);
        const r = qrot(rootQ, [pose.root[0] * this.hipH * s, pose.root[1] * this.hipH * s, pose.root[2] * this.hipH * s]);
        this.wp[i][0] = rootP[0] + r[0]; this.wp[i][1] = rootP[1] + r[1]; this.wp[i][2] = rootP[2] + r[2];
      } else {
        const pq = this.wq[b.parent], pp = this.wp[b.parent];
        qmul(pq, lq, this.wq[i]);
        const o = qrot(pq, this.off[i], this.wp[i]);
        o[0] = pp[0] + o[0] * s; o[1] = pp[1] + o[1] * s; o[2] = pp[2] + o[2] * s;
      }
    }
  }
  /** Verlet follow-through for tails, sashes and long hair. */
  simulate(dt, time, ground = -1e9, on = true) {
    const s = this.s;
    for (const c of this.chains) {
      const n = c.bones.length, pq = this.wq[c.parent], pp = this.wp[c.parent], pr = this.bones[c.parent].pos;
      const target = c.rest.map((r, i) => {
        let o = sub(r, pr);
        if (c.sway) { const k = i / n; o = [o[0] + Math.sin(time * 2.2 - i * 0.6) * 0.18 * k, o[1] + Math.sin(time * 1.7 - i * 0.5) * 0.06 * k, o[2]]; }
        return add(pp, scale(qrot(pq, o), s));
      });
      if (!c.pts || !on || Math.hypot(...sub(c.pts[0], target[0])) > 6) { c.pts = target.map(t => [...t]); c.prev = target.map(t => [...t]); }
      const steps = on && dt > 0 ? Math.min(4, Math.ceil(dt / 0.017)) : 0, h = steps ? dt / steps : 0;
      for (let st = 0; st < steps; st++) {
        c.pts[0] = target[0];
        for (let i = 1; i <= n; i++) {
          const p = c.pts[i], q = c.prev[i], k = 1 - Math.pow(1 - c.stiff * (1.3 - i / n * 0.6), h * 60);
          for (let a = 0; a < 3; a++) { const v = (p[a] - q[a]) * 0.9; q[a] = p[a]; p[a] += v + (target[i][a] - p[a]) * k; }
          p[1] -= 4 * c.grav * h * h * 10 * (1 - c.stiff);
          const L = Math.hypot(...sub(c.rest[i], c.rest[i - 1])) * s, d = norm(sub(p, c.pts[i - 1]));
          for (let a = 0; a < 3; a++) p[a] = c.pts[i - 1][a] + d[a] * L;
          if (p[1] < ground + 0.04) p[1] = ground + 0.04;
        }
      }
      let parentQ = pq;
      for (let i = 0; i < n; i++) {
        const b = c.bones[i], rest = norm(sub(c.rest[i + 1], c.rest[i]));
        const w = on ? qmul(qfromTo(norm(qrot(parentQ, rest)), norm(sub(c.pts[i + 1], c.pts[i]))), parentQ) : pq;
        this.wq[b] = [...w]; this.wp[b] = on ? [...c.pts[i]] : target[i]; parentQ = w;
      }
    }
  }
  /** Pack 3x4 skinning matrices. */
  pack() {
    const m = this.mats, s = this.s;
    for (let i = 0; i < this.n; i++) {
      const [x, y, z, w] = this.wq[i], p = this.wp[i], r = this.bones[i].pos, o = i * 12;
      const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
      const a = (1 - 2 * (yy + zz)) * s, b = 2 * (xy - wz) * s, c = 2 * (xz + wy) * s, d = 2 * (xy + wz) * s, e = (1 - 2 * (xx + zz)) * s, f = 2 * (yz - wx) * s, g = 2 * (xz - wy) * s, h = 2 * (yz + wx) * s, k = (1 - 2 * (xx + yy)) * s;
      m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 3] = p[0] - (a * r[0] + b * r[1] + c * r[2]);
      m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = p[1] - (d * r[0] + e * r[1] + f * r[2]);
      m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 11] = p[2] - (g * r[0] + h * r[1] + k * r[2]);
    }
    return m;
  }
  at(name) { return this.wp[this.bi[name]]; }
}
export { qslerp };
