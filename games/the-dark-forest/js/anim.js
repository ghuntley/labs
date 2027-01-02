// Clip sampling, authored key poses and blending for the shared human rig.
import { qmul, qaxis, qeuler, qinv, qrot, qfromTo, qslerp, qnorm, norm, cross, dot, sub, add, scale, madd } from './math.js';

export const TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
export const TI = Object.fromEntries(TRACKS.map((t, i) => [t, i]));
const TPARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const NT = TRACKS.length;
const D2R = Math.PI / 180;

export { TPARENT };
const HANDS = [0.3, 0.24, 0.3, 0.3, 0.24, 0.3, 1, 1];

/** A pose: local rotations for the 22 tracked bones, hip offset, and `h`: curl of fingers, index and thumb
 * for the left then the right hand, followed by how firmly each foot is planted. */
export class Pose {
  constructor() { this.q = new Float32Array(NT * 4); for (let i = 0; i < NT; i++) this.q[i * 4 + 3] = 1; this.root = [0, 1, 0]; this.h = Float32Array.from(HANDS); }
  get fist() { return [this.h[0], this.h[3]]; }
  set fist(v) { this.hands(0, v[0]); this.hands(1, v[1]); }
  get point() { return Math.max(0, this.h[3] - this.h[4] - 0.2); }
  hands(k, curl, index = curl * 0.85, thumb = 0.2 + curl * 0.5) { this.h[k * 3] = curl; this.h[k * 3 + 1] = index; this.h[k * 3 + 2] = thumb; return this; }
  get(i) { return [this.q[i * 4], this.q[i * 4 + 1], this.q[i * 4 + 2], this.q[i * 4 + 3]]; }
  set(i, q) { this.q[i * 4] = q[0]; this.q[i * 4 + 1] = q[1]; this.q[i * 4 + 2] = q[2]; this.q[i * 4 + 3] = q[3]; }
  copy(p) { this.q.set(p.q); this.root[0] = p.root[0]; this.root[1] = p.root[1]; this.root[2] = p.root[2]; this.h.set(p.h); return this; }
  blend(p, t, mask) {
    if (t <= 0) return this;
    const a = this.q, b = p.q;
    for (let i = 0; i < NT; i++) {
      const w = mask ? t * mask[i] : t; if (w <= 0) continue;
      const o = i * 4, s = (a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3]) < 0 ? -w : w;
      const k = 1 - w, x = a[o] * k + b[o] * s, y = a[o + 1] * k + b[o + 1] * s, z = a[o + 2] * k + b[o + 2] * s, ww = a[o + 3] * k + b[o + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + ww * ww) || 1);
      a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
    }
    if (!mask) for (let i = 0; i < 3; i++) this.root[i] += (p.root[i] - this.root[i]) * t;
    for (let i = 0; i < 8; i++) { const w = mask ? t * mask[i < 3 ? 9 : i < 6 ? 13 : i === 6 ? 16 : 20] : t; this.h[i] += (p.h[i] - this.h[i]) * w; }
    return this;
  }
  /** Add the difference between `p` and `base`, scaled by t. */
  add(p, base, t, mask) {
    if (t <= 0) return this;
    const a = this.q, b = p.q, c = base.q;
    for (let i = 0; i < NT; i++) {
      const w = mask ? t * mask[i] : t; if (w <= 0) continue;
      const o = i * 4, bx = b[o], by = b[o + 1], bz = b[o + 2], bw = b[o + 3], cx = -c[o], cy = -c[o + 1], cz = -c[o + 2], cw = c[o + 3];
      let x = bw * cx + bx * cw + by * cz - bz * cy, y = bw * cy - bx * cz + by * cw + bz * cx, z = bw * cz + bx * cy - by * cx + bz * cw, ww = bw * cw - bx * cx - by * cy - bz * cz;
      if (ww < 0) { x = -x; y = -y; z = -z; ww = -ww; }
      x *= w; y *= w; z *= w; ww = 1 + (ww - 1) * w;
      let l = 1 / Math.sqrt(x * x + y * y + z * z + ww * ww); x *= l; y *= l; z *= l; ww *= l;
      const ax = a[o], ay = a[o + 1], az = a[o + 2], aw = a[o + 3];
      a[o] = ww * ax + x * aw + y * az - z * ay; a[o + 1] = ww * ay - x * az + y * aw + z * ax; a[o + 2] = ww * az + x * ay - y * ax + z * aw; a[o + 3] = ww * aw - x * ax - y * ay - z * az;
    }
    return this;
  }
  /** Multiply an extra rotation in the bone's parent space. */
  pre(name, q) { const i = typeof name === 'number' ? name : TI[name]; this.set(i, qmul(q, this.get(i))); }
  post(name, q) { const i = typeof name === 'number' ? name : TI[name]; this.set(i, qmul(this.get(i), q)); }
  world(i) { let q = this.get(i); for (let p = TPARENT[i]; p >= 0; p = TPARENT[p]) q = qmul(this.get(p), q); return q; }
  setWorld(i, w) { const p = TPARENT[i]; this.set(i, p < 0 ? w : qmul(qinv(this.world(p)), w)); }
}
export const UPPER = Float32Array.from(TRACKS, (t, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.5 : 1));
export const LOWER = Float32Array.from(TRACKS, (t, i) => (i >= 14 ? 1 : 0));
export const ARMS = Float32Array.from(TRACKS, (t, i) => (i >= 6 && i < 14 ? 1 : 0));
export const maskOf = o => Float32Array.from(TRACKS, t => o[t] ?? o[t.replace(/[LR]$/, '')] ?? 0);

// Undoes the delta coding of tests/the-dark-forest/motion/build.py.
function undelta(src, n, d, k) {
  const out = new Float32Array(n * d), N = n * d;
  for (let c = 0; c < d; c++) {
    let acc = 0;
    for (let i = 0, j = c * n; i < n; i++, j++) { const z = src[j] | (src[N + j] << 8); acc += (z >>> 1) ^ -(z & 1); out[i * d + c] = acc * k; }
  }
  return out;
}
const ALIAS = { sittalk: 'talk', interact: 'bench' };

export class AnimLib {
  constructor(pack) { this.clips = {}; this.add(pack); }
  add(pack) {
    let rot, root, h = null;
    if (pack.kind === 'anims2') {
      const n = pack.v.r.length / 6; rot = undelta(pack.v.q, n, NT * 4, pack.qs); root = undelta(pack.v.r, n, 3, pack.rs);
      for (let i = 0; i < rot.length; i += 4) { const l = 1 / Math.sqrt(rot[i] ** 2 + rot[i + 1] ** 2 + rot[i + 2] ** 2 + rot[i + 3] ** 2); rot[i] *= l; rot[i + 1] *= l; rot[i + 2] *= l; rot[i + 3] *= l; }
      h = Float32Array.from(pack.v.h, x => x / 255);
    } else { rot = pack.v.rot; root = pack.v.root; }
    for (const [k, c] of Object.entries(pack.clips)) this.clips[k] = { ...c, name: k, dur: (c.loop ? c.frames : c.frames - 1) / c.fps, R: rot, O: root, H: h };
    return this;
  }
  has(n) { return !!(this.clips[n] || this.clips[ALIAS[n]]); }
  clip(n) { return this.clips[n] ?? this.clips[ALIAS[n]] ?? this.clips.idle; }
  /** The average pose of a clip, for additive use. */
  mean(n) {
    const c = this.clip(n); if (c.mean) return c.mean;
    const m = new Pose(), t = new Pose(), N = 12;
    for (let i = 0; i < N; i++) m.blend(this.sample(n, c.dur * i / N, t), 1 / (i + 1));
    return (c.mean = m);
  }
  sample(name, t, out) {
    const c = typeof name === 'string' ? this.clip(name) : name;
    let f = t * c.fps;
    if (c.loop) f = ((f % c.frames) + c.frames) % c.frames; else f = Math.max(0, Math.min(c.frames - 1, f));
    const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % c.frames : Math.min(c.frames - 1, i0 + 1), w = f - i0, k = 1 - w;
    const R = c.R, f0 = c.start + i0, f1 = c.start + i1, a = f0 * NT * 4, b = f1 * NT * 4, o = out.q;
    for (let i = 0; i < NT * 4; i += 4) {
      const s = R[a + i] * R[b + i] + R[a + i + 1] * R[b + i + 1] + R[a + i + 2] * R[b + i + 2] + R[a + i + 3] * R[b + i + 3] < 0 ? -w : w;
      const x = R[a + i] * k + R[b + i] * s, y = R[a + i + 1] * k + R[b + i + 1] * s, z = R[a + i + 2] * k + R[b + i + 2] * s, ww = R[a + i + 3] * k + R[b + i + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + ww * ww) || 1);
      o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = ww * l;
    }
    for (let i = 0; i < 3; i++) out.root[i] = c.O[f0 * 3 + i] * k + c.O[f1 * 3 + i] * w;
    if (c.H) for (let i = 0; i < 8; i++) out.h[i] = c.H[f0 * 8 + i] * k + c.H[f1 * 8 + i] * w; else out.h.set(HANDS);
    return out;
  }
}

// ---------- authored poses ----------
export function frameQ(d0, r0, d1, r1) {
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
    p.hands(k, (Array.isArray(d.fist) ? d.fist[k] : d.fist) ?? 0.25);
    p.h[6 + k] = d.air || d.planted === false ? 0 : 1;
  }
  if (d.point) p.h[4] = p.h[3] * (1 - d.point);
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
export { qslerp, qmul, qaxis, qeuler, qinv, qrot, qfromTo };
