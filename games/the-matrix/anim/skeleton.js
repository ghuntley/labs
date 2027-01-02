// Body skeleton, poses, forward kinematics and two-bone IK shared by the runtime and the build tools.
import { PARENT, REST } from '../core/rig.js';
import { qid, qcopy, qmul, qinvmul, qrot, qnlerp, qfromto, qalign, clamp } from './math.js';

export const BODY = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'];
for (const s of 'LR') for (const b of ['shoulder', 'upperArm', 'foreArm', 'hand']) BODY.push(b + s);
for (const s of 'LR') for (const b of ['thigh', 'shin', 'foot', 'toe']) BODY.push(b + s);
export const NB = BODY.length;
export const B = Object.fromEntries(BODY.map((n, i) => [n, i]));
export const PAR = Int8Array.from(BODY.map(n => (PARENT[n] ? B[PARENT[n]] : -1)));
export const MIRROR = Int8Array.from(BODY.map((n, i) => (i < 6 ? i : B[n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L')])));
export const { hips: HIPS, spine: SPINE, chest: CHEST, upperChest: UCHEST, neck: NECK, head: HEAD } = B;
// Limb descriptors: [upper, lower, end, side sign]
export const ARMS = [[B.upperArmL, B.foreArmL, B.handL, 1], [B.upperArmR, B.foreArmR, B.handR, -1]];
export const LEGS = [[B.thighL, B.shinL, B.footL, 1], [B.thighR, B.shinR, B.footR, -1]];
export const IS_UPPER = Uint8Array.from(BODY.map((n, i) => (i >= 1 && i < 14 ? 1 : 0)));

// Hand channels per hand: curl of thumb, index, middle, ring, pinky; spread; thumb opposition.
export const HC = 7;
// Extra scalar channels stored with each pose.
export const CH = { handL: 0, handR: HC, plantL: 14, plantR: 15, grip: 16, look: 17, face: 18, mouth: 19 };
export const NCH = 20;

const _mq = new Float32Array(NB * 4), _mc = new Float32Array(NCH);

export class Pose {
  constructor() {
    this.q = new Float32Array(NB * 4); this.p = new Float32Array(3); this.c = new Float32Array(NCH);
    this.reset();
  }
  reset() { for (let i = 0; i < NB; i++) qid(this.q, i * 4); this.p[0] = 0; this.p[1] = REST.hips[1]; this.p[2] = 0; this.c.fill(0); this.c[CH.look] = 1; return this; }
  copy(o) { this.q.set(o.q); this.p.set(o.p); this.c.set(o.c); return this; }
  clone() { return new Pose().copy(this); }
  // Blend toward o by w, optionally weighted per bone by mask.
  blend(o, w, mask = null, root = true) {
    if (w <= 0) return this;
    if (w >= 1 && !mask) return this.copy(o);
    const q = this.q, r = o.q;
    for (let b = 0; b < NB; b++) { const k = mask ? w * mask[b] : w; if (k > 0) qnlerp(q, b * 4, q, b * 4, r, b * 4, k); }
    if (root) for (let i = 0; i < 3; i++) this.p[i] += (o.p[i] - this.p[i]) * w;
    for (let i = 0; i < NCH; i++) { if (mask && (i === CH.plantL || i === CH.plantR)) continue; this.c[i] += (o.c[i] - this.c[i]) * w; }
    return this;
  }
  mirror() {
    const q = _mq, c = _mc; q.set(this.q); c.set(this.c);
    for (let b = 0; b < NB; b++) { const s = MIRROR[b] * 4, d = b * 4; this.q[d] = q[s]; this.q[d + 1] = -q[s + 1]; this.q[d + 2] = -q[s + 2]; this.q[d + 3] = q[s + 3]; }
    this.p[0] = -this.p[0];
    for (let i = 0; i < HC; i++) { this.c[i] = c[HC + i]; this.c[HC + i] = c[i]; }
    this.c[CH.plantL] = c[CH.plantR]; this.c[CH.plantR] = c[CH.plantL];
    return this;
  }
}

const _q = new Float64Array(4), _q2 = new Float64Array(4), _v = new Float64Array(3);

// A skeleton instance: local rest offsets plus scratch world transforms.
export class Skel {
  constructor(offsets = null) {
    this.off = new Float32Array(NB * 3);
    if (offsets) this.off.set(offsets);
    else for (let b = 0; b < NB; b++) for (let i = 0; i < 3; i++) this.off[b * 3 + i] = REST[BODY[b]][i] - (PAR[b] < 0 ? 0 : REST[BODY[PAR[b]]][i]);
    this.wq = new Float32Array(NB * 4); this.wp = new Float32Array(NB * 3);
    this.limbs = [...ARMS, ...LEGS].map((L, n) => {
      const [u, l, e, s] = L, o = this.off;
      const a = [o[l * 3], o[l * 3 + 1], o[l * 3 + 2]], b = [o[e * 3], o[e * 3 + 1], o[e * 3 + 2]];
      const la = Math.hypot(...a), lb = Math.hypot(...b);
      const da = a.map(v => v / la), db = b.map(v => v / lb);
      // hinge = cross(upper dir, bend dir)
      const bend = n < 2 ? [0, 0, 1] : [0, 0, -1];
      let h = [da[1] * bend[2] - da[2] * bend[1], da[2] * bend[0] - da[0] * bend[2], da[0] * bend[1] - da[1] * bend[0]];
      const hl = Math.hypot(...h); h = h.map(v => v / hl);
      return { u, l, e, s, la, lb, da, db, h, arm: n < 2 };
    });
    this.legLen = this.limbs[2].la + this.limbs[2].lb;
    this.armLen = this.limbs[0].la + this.limbs[0].lb;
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
  // Recompute one limb chain (and the toe) after editing its locals.
  fkLimb(pose, L) { this.fk(pose, L.u, L.arm ? L.e + 1 : L.e + 2); }
  // Set a bone's local rotation so that its world rotation becomes wq (parent must be current).
  setWorld(pose, b, wq, k = 0) {
    const p = PAR[b];
    if (p < 0) qcopy(pose.q, 0, wq, k); else qinvmul(pose.q, b * 4, this.wq, p * 4, wq, k);
    qcopy(this.wq, b * 4, wq, k);
  }
  // Apply a world-space delta rotation to bone b.
  addWorld(pose, b, d, k = 0) {
    qmul(_q2, 0, d, k, this.wq, b * 4);
    this.setWorld(pose, b, _q2, 0);
  }
  // Point in bone b's frame -> model space.
  point(o, i, b, x, y, z) {
    qrot(o, i, this.wq, b * 4, x, y, z);
    o[i] += this.wp[b * 3]; o[i + 1] += this.wp[b * 3 + 1]; o[i + 2] += this.wp[b * 3 + 2]; return o;
  }
  // Two-bone IK. Places the end joint at (tx,ty,tz). (px,py,pz) is the direction the middle joint bends toward;
  // pass null to keep the current bend plane. keepEnd preserves the end bone's world rotation.
  // soft: fraction of reach over which extension eases off. Returns the residual distance.
  ik(pose, n, tx, ty, tz, px, py, pz, keepEnd = true, w = 1, soft = 0.02) {
    const L = this.limbs[n], wp = this.wp, wq = this.wq, { u, l, e, la, lb } = L;
    const ax = wp[u * 3], ay = wp[u * 3 + 1], az = wp[u * 3 + 2];
    let dx = tx - ax, dy = ty - ay, dz = tz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-6) return 0;
    dx /= d; dy /= d; dz /= d;
    const max = la + lb, lim = max * 0.9995, s0 = max * (1 - soft);
    let reach = d;
    if (soft > 0 && d > s0) { const r = lim - s0; reach = s0 + r * (1 - Math.exp(-(d - s0) / r)); }
    else if (d > lim) reach = lim;
    const min = Math.abs(la - lb) + max * 0.12; if (reach < min) reach = min;
    // pole
    let bx, by, bz;
    if (px === null || px === undefined) {
      bx = wp[l * 3] - ax; by = wp[l * 3 + 1] - ay; bz = wp[l * 3 + 2] - az;
      // blend in the bend direction implied by the upper bone so straight limbs stay stable
      const h = L.h, da = L.da;
      // bend dir = cross(h, da); the middle joint moves opposite to it
      const cx = h[1] * da[2] - h[2] * da[1], cy = h[2] * da[0] - h[0] * da[2], cz = h[0] * da[1] - h[1] * da[0];
      qrot(_v, 0, wq, u * 4, cx, cy, cz);
      const k = 0.15 * la; bx -= _v[0] * k; by -= _v[1] * k; bz -= _v[2] * k;
    } else { bx = px; by = py; bz = pz; }
    let dd = bx * dx + by * dy + bz * dz; bx -= dx * dd; by -= dy * dd; bz -= dz * dd;
    let bl = Math.sqrt(bx * bx + by * by + bz * bz);
    if (bl < 1e-5) { bx = 0; by = L.arm ? -1 : 0; bz = L.arm ? -0.3 : 1; dd = bx * dx + by * dy + bz * dz; bx -= dx * dd; by -= dy * dd; bz -= dz * dd; bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1; if (bl < 1e-4) { bx = 1; by = 0; bz = 0; bl = 1; } }
    bx /= bl; by /= bl; bz /= bl;
    const ca = clamp((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const ux = dx * ca + bx * sa, uy = dy * ca + by * sa, uz = dz * ca + bz * sa;
    let lx = dx * reach - ux * la, ly = dy * reach - uy * la, lz = dz * reach - uz * la;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= ll; ly /= ll; lz /= ll;
    // hinge = cross(d, -bend)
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
  // Gentler IK that swings the existing limb onto the target, preserving its twist.
  ikSwing(pose, n, tx, ty, tz, keepEnd = true) {
    const L = this.limbs[n], wp = this.wp, wq = this.wq, { u, l, e, la, lb } = L;
    const ax = wp[u * 3], ay = wp[u * 3 + 1], az = wp[u * 3 + 2];
    let mx = wp[l * 3] - ax, my = wp[l * 3 + 1] - ay, mz = wp[l * 3 + 2] - az;
    let cx = wp[e * 3] - ax, cy = wp[e * 3 + 1] - ay, cz = wp[e * 3 + 2] - az;
    let dx = tx - ax, dy = ty - ay, dz = tz - az;
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz), c = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (d < 1e-6 || c < 1e-6) return;
    dx /= d; dy /= d; dz /= d; cx /= c; cy /= c; cz /= c;
    const max = (la + lb) * 0.999; let reach = Math.min(d, max); reach = Math.max(reach, Math.abs(la - lb) + 0.05);
    // bend plane from current pose, stabilised by the hinge of the upper bone
    let dd = mx * cx + my * cy + mz * cz, bx = mx - cx * dd, by = my - cy * dd, bz = mz - cz * dd;
    const h = L.h, da = L.da;
    qrot(_v, 0, wq, u * 4, -(h[1] * da[2] - h[2] * da[1]), -(h[2] * da[0] - h[0] * da[2]), -(h[0] * da[1] - h[1] * da[0]));
    const k = 0.02 * la; bx += _v[0] * k; by += _v[1] * k; bz += _v[2] * k;
    dd = bx * cx + by * cy + bz * cz; bx -= cx * dd; by -= cy * dd; bz -= cz * dd;
    let bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const ca = clamp((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1), sa = Math.sqrt(1 - ca * ca);
    // solve in the current frame, then swing the whole chain onto the target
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
const _sw = new Float64Array(4);
export const REF = new Skel();
