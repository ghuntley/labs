// The shared skeleton and the maths that poses it. Plain arrays, no three.js, so it runs in tests.
// Rest pose is a T-pose facing +Z with the figure's left at +X; every rest rotation is identity.

export const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'];
const PARENT = { hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck' };
const add = (b, p) => { BONES.push(b); PARENT[b] = p; };
for (const s of 'LR') { add('shoulder' + s, 'upperChest'); add('upperArm' + s, 'shoulder' + s); add('foreArm' + s, 'upperArm' + s); add('hand' + s, 'foreArm' + s); }
for (const s of 'LR') { add('thigh' + s, 'hips'); add('shin' + s, 'thigh' + s); add('foot' + s, 'shin' + s); add('toe' + s, 'foot' + s); }
export const NT = BONES.length; // animated tracks
export const FINGERS = ['thumb', 'index', 'middle', 'pinky'];
for (const s of 'LR') for (const f of FINGERS) { add(f + s, 'hand' + s); add(f + '2' + s, f + s); }
add('eyeL', 'head'); add('eyeR', 'head'); add('twistL', 'foreArmL'); add('twistR', 'foreArmR'); add('hair', 'head'); add('belly', 'spine');
export const NB = BONES.length;
export const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const PAR = BONES.map(b => (PARENT[b] ? B[PARENT[b]] : -1));
export const MIRROR = BONES.map((b, i) => (/[LR]$/.test(b) && B[b.slice(0, -1) + (b.endsWith('L') ? 'R' : 'L')] !== undefined ? B[b.slice(0, -1) + (b.endsWith('L') ? 'R' : 'L')] : i));
export const SIDE = ['L', 'R'].map((s, i) => ({
  s, i, sg: i ? -1 : 1, shoulder: B['shoulder' + s], arm: B['upperArm' + s], fore: B['foreArm' + s], hand: B['hand' + s], twist: B['twist' + s],
  thigh: B['thigh' + s], shin: B['shin' + s], foot: B['foot' + s], toe: B['toe' + s], eye: B['eye' + s],
  fingers: FINGERS.map(f => [B[f + s], B[f + '2' + s]]),
}));

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
export function hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; }
export function rng(seed) { let a = (typeof seed === 'number' ? hash(seed) : hash(seed)) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Smooth 1D noise in about -1..1.
export function wobble(t, seed = 0) { return (Math.sin(t * 1.0 + seed * 1.7) * 0.5 + Math.sin(t * 2.31 + seed * 3.1) * 0.3 + Math.sin(t * 4.13 + seed * 5.3) * 0.2); }

// ------------------------------------------------------------------ quaternions in flat arrays
export function qmul(o, oi, a, ai, b, bi) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
// o = conj(a) * b
export function qinvmul(o, oi, a, ai, b, bi) {
  const ax = -a[ai], ay = -a[ai + 1], az = -a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qlerp(o, oi, a, ai, b, bi, t) {
  let bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3];
  if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
  const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, w = aw + (bw - aw) * t, l = 1 / (Math.hypot(x, y, z, w) || 1);
  o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l;
}
export function qrot(o, oi, q, qi, x, y, z) {
  const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], qw = q[qi + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oi] = x + qw * tx + qy * tz - qz * ty; o[oi + 1] = y + qw * ty + qz * tx - qx * tz; o[oi + 2] = z + qw * tz + qx * ty - qy * tx;
  return o;
}
export function qinvrot(o, oi, q, qi, x, y, z) {
  const qx = -q[qi], qy = -q[qi + 1], qz = -q[qi + 2], qw = q[qi + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oi] = x + qw * tx + qy * tz - qz * ty; o[oi + 1] = y + qw * ty + qz * tx - qx * tz; o[oi + 2] = z + qw * tz + qx * ty - qy * tx;
  return o;
}
export function qaxis(o, oi, x, y, z, a) { const s = Math.sin(a / 2); o[oi] = x * s; o[oi + 1] = y * s; o[oi + 2] = z * s; o[oi + 3] = Math.cos(a / 2); return o; }
// yaw about Y, then pitch about X, then roll about Z
export function qeuler(o, oi, x, y, z) {
  const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2), c2 = Math.cos(y / 2), s2 = Math.sin(y / 2), c3 = Math.cos(z / 2), s3 = Math.sin(z / 2);
  o[oi] = s1 * c2 * c3 + c1 * s2 * s3; o[oi + 1] = c1 * s2 * c3 - s1 * c2 * s3; o[oi + 2] = c1 * c2 * s3 - s1 * s2 * c3; o[oi + 3] = c1 * c2 * c3 + s1 * s2 * s3;
  return o;
}
// Shortest rotation from unit vector a to unit vector b.
export function qfrom(o, oi, ax, ay, az, bx, by, bz) {
  let w = 1 + ax * bx + ay * by + az * bz, x, y, z;
  if (w < 1e-6) { w = 0; if (Math.abs(ax) > Math.abs(az)) { x = -ay; y = ax; z = 0; } else { x = 0; y = -az; z = ay; } }
  else { x = ay * bz - az * by; y = az * bx - ax * bz; z = ax * by - ay * bx; }
  const l = 1 / Math.hypot(x, y, z, w); o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l; return o;
}
// Rotation whose columns are the given orthonormal axes.
export function qbasis(o, oi, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const tr = xx + yy + zz;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); o[oi + 3] = 0.25 / s; o[oi] = (yz - zy) * s; o[oi + 1] = (zx - xz) * s; o[oi + 2] = (xy - yx) * s; }
  else if (xx > yy && xx > zz) { const s = 2 * Math.sqrt(1 + xx - yy - zz); o[oi + 3] = (yz - zy) / s; o[oi] = 0.25 * s; o[oi + 1] = (yx + xy) / s; o[oi + 2] = (zx + xz) / s; }
  else if (yy > zz) { const s = 2 * Math.sqrt(1 + yy - xx - zz); o[oi + 3] = (zx - xz) / s; o[oi] = (yx + xy) / s; o[oi + 1] = 0.25 * s; o[oi + 2] = (zy + yz) / s; }
  else { const s = 2 * Math.sqrt(1 + zz - xx - yy); o[oi + 3] = (xy - yx) / s; o[oi] = (zx + xz) / s; o[oi + 1] = (zy + yz) / s; o[oi + 2] = 0.25 * s; }
  return o;
}
export const IDENT = new Float32Array([0, 0, 0, 1]);

// ------------------------------------------------------------------ poses
// Finger curls per hand: thumb, index, middle, pinky, spread.
export const NF = 5;
export class Pose {
  constructor() {
    this.q = new Float32Array(NT * 4); this.p = new Float32Array(3); this.f = new Float32Array(NF * 2);
    this.reset();
  }
  reset() { this.q.fill(0); for (let i = 0; i < NT; i++) this.q[i * 4 + 3] = 1; this.p[0] = 0; this.p[1] = 1; this.p[2] = 0; this.f.fill(0.25); this.f[4] = this.f[9] = 0; return this; }
  copy(o) { this.q.set(o.q); this.p.set(o.p); this.f.set(o.f); return this; }
  // Blend toward o. mask: per-track weights.
  blend(o, w, mask = null) {
    if (w <= 0) return this;
    if (w >= 1 && !mask) return this.copy(o);
    const q = this.q;
    for (let i = 0; i < NT; i++) { const k = mask ? w * mask[i] : w; if (k > 0) qlerp(q, i * 4, q, i * 4, o.q, i * 4, k); }
    const r = mask ? w * mask[0] : w; if (r > 0) for (let i = 0; i < 3; i++) this.p[i] += (o.p[i] - this.p[i]) * r;
    for (let s = 0; s < 2; s++) { const k = mask ? w * mask[SIDE[s].hand] : w; if (k > 0) for (let i = s * NF; i < s * NF + NF; i++) this.f[i] += (o.f[i] - this.f[i]) * k; }
    return this;
  }
  mirror() {
    const q = this.q;
    for (let i = 0; i < NT; i++) {
      const j = MIRROR[i]; if (j < i) continue;
      const a = i * 4, b = j * 4, x = q[a], y = q[a + 1], z = q[a + 2], w = q[a + 3];
      q[a] = q[b]; q[a + 1] = -q[b + 1]; q[a + 2] = -q[b + 2]; q[a + 3] = q[b + 3];
      if (j !== i) { q[b] = x; q[b + 1] = -y; q[b + 2] = -z; q[b + 3] = w; }
    }
    this.p[0] = -this.p[0];
    for (let i = 0; i < NF; i++) { const t = this.f[i]; this.f[i] = this.f[i + NF]; this.f[i + NF] = t; }
    return this;
  }
}

// ------------------------------------------------------------------ body
const t4 = new Float32Array(4), u4 = new Float32Array(4), v4 = new Float32Array(4), w4 = new Float32Array(4), a3 = new Float32Array(3), b3 = new Float32Array(3), c3 = new Float32Array(3), d3 = new Float32Array(3);

// Measurements of one body, from its rest joint positions.
export class Frame {
  constructor(J, h, fit = {}, head = null) {
    this.J = Float32Array.from(J); this.h = h; this.k = h / 1.8; this.fit = fit; this.head = head;
    this.off = new Float32Array(NB * 3);
    for (let i = 1; i < NB; i++) for (let c = 0; c < 3; c++) this.off[i * 3 + c] = J[i * 3 + c] - J[PAR[i] * 3 + c];
    const len = i => Math.hypot(this.off[i * 3], this.off[i * 3 + 1], this.off[i * 3 + 2]);
    this.hip = J[1]; this.arm = len(B.foreArmL); this.fore = len(B.handL); this.thigh = len(B.shinL); this.shin = len(B.footL);
    this.ankle = J[B.footL * 3 + 1]; this.shoulderW = J[B.upperArmL * 3]; this.hipW = J[B.thighL * 3];
    this.palm = Math.abs(J[B.middleL * 3] - J[B.handL * 3]) * 0.72;
    this.eye = head ? [0, head.eye[1], head.eye[2]] : [0, J[B.eyeL * 3 + 1], J[B.eyeL * 3 + 2]];
    this.mouth = head ? head.mouth : [0, this.eye[1] - 0.07, this.eye[2] + 0.03];
    // depth of the dressed torso in front of and behind the spine at chest and belly
    this.front = this.depth(J[B.upperChest * 3 + 1] - 0.05, 1); this.belly = this.depth(J[B.spine * 3 + 1] + 0.05, 1); this.back = this.depth(J[B.chest * 3 + 1], -1);
    this.waist = this.girth(J[B.spine * 3 + 1], Math.PI / 2);
  }
  girth(y, a) {
    const s = this.fit.shell; if (!s) return 0.16 * this.k;
    const rows = 12, cols = 16, fy = clamp((y - s.y0) / (s.y1 - s.y0), 0, 1) * (rows - 1), r0 = Math.min(rows - 2, Math.floor(fy)), ty = fy - r0;
    let fa = ((a / (2 * Math.PI)) % 1 + 1) % 1 * cols; const c0 = Math.floor(fa) % cols, c1 = (c0 + 1) % cols, ta = fa - Math.floor(fa), R = s.r;
    return mix(mix(R[r0 * cols + c0], R[r0 * cols + c1], ta), mix(R[(r0 + 1) * cols + c0], R[(r0 + 1) * cols + c1], ta), ty) / 1000;
  }
  depth(y, sg) { const cz = this.fit.shell?.cz || 0; return sg > 0 ? cz + this.girth(y, 0) : this.girth(y, Math.PI) - cz; }
}

// A posed skeleton in figure space.
export class Rig {
  constructor(frame) {
    this.F = frame; this.pose = new Pose();
    this.q = new Float32Array(NB * 4);  // local
    this.wq = new Float32Array(NB * 4); // figure space
    this.wp = new Float32Array(NB * 3);
    for (let i = 0; i < NB; i++) this.q[i * 4 + 3] = this.wq[i * 4 + 3] = 1;
  }
  // Take a pose; its root is in metres in figure space.
  set(pose) { this.q.set(pose.q); this.wp[0] = pose.p[0]; this.wp[1] = pose.p[1]; this.wp[2] = pose.p[2]; this.pose.f.set(pose.f); this.fk(0, NT); }
  get(pose) { pose.q.set(this.q.subarray(0, NT * 4)); pose.p[0] = this.wp[0]; pose.p[1] = this.wp[1]; pose.p[2] = this.wp[2]; pose.f.set(this.pose.f); return pose; }
  fk(from = 0, to = NB) {
    const { q, wq, wp } = this, off = this.F.off;
    for (let i = from; i < to; i++) {
      const a = i * 4, b = i * 3;
      if (i === 0) { wq[0] = q[0]; wq[1] = q[1]; wq[2] = q[2]; wq[3] = q[3]; continue; }
      const p = PAR[i]; qmul(wq, a, wq, p * 4, q, a); qrot(wp, b, wq, p * 4, off[b], off[b + 1], off[b + 2]);
      wp[b] += wp[p * 3]; wp[b + 1] += wp[p * 3 + 1]; wp[b + 2] += wp[p * 3 + 2];
    }
  }
  // Refresh a bone and everything hanging from it among the tracks.
  chain(i) {
    if (i <= B.upperChest) return this.fk(i, NT);
    if (i <= B.head) return this.fk(i, B.head + 1);
    return this.fk(i, i < B.thighL ? (i < B.shoulderR ? B.shoulderR : B.thighL) : (i < B.thighR ? B.thighR : NT));
  }
  setWorld(i, q, qi = 0) { if (i === 0) { this.q[0] = q[qi]; this.q[1] = q[qi + 1]; this.q[2] = q[qi + 2]; this.q[3] = q[qi + 3]; } else qinvmul(this.q, i * 4, this.wq, PAR[i] * 4, q, qi); this.chain(i); }
  // Rotate a bone in figure space, carrying its children.
  turn(i, q, qi = 0) { qmul(w4, 0, q, qi, this.wq, i * 4); this.setWorld(i, w4); }
  // Rotate a bone about axes of the figure (or of `ref`).
  bend(i, x, y, z, ref = -1) {
    if (!x && !y && !z) return;
    qeuler(t4, 0, x, y, z);
    if (ref >= 0) { qmul(u4, 0, this.wq, ref * 4, t4, 0); const r = ref * 4; v4[0] = -this.wq[r]; v4[1] = -this.wq[r + 1]; v4[2] = -this.wq[r + 2]; v4[3] = this.wq[r + 3]; qmul(t4, 0, u4, 0, v4, 0); }
    this.turn(i, t4);
  }
  // Rotate a bone in its own frame.
  twist(i, x, y, z) { qeuler(t4, 0, x, y, z); qmul(this.q, i * 4, this.q, i * 4, t4, 0); this.chain(i); }
  // A point given in rest space, carried by bone i.
  at(o, i, x, y, z) {
    const J = this.F.J, b = i * 3; qrot(o, 0, this.wq, i * 4, x - J[b], y - J[b + 1], z - J[b + 2]);
    o[0] += this.wp[b]; o[1] += this.wp[b + 1]; o[2] += this.wp[b + 2]; return o;
  }
  dir(o, i, x, y, z) { return qrot(o, 0, this.wq, i * 4, x, y, z); }

  // Two-bone reach. Places the end of the chain (upper, lower, end) at the target, bending toward pole.
  ik(up, lo, end, tx, ty, tz, px, py, pz, w = 1, restX, restY, restZ, hingeX, hingeY, hingeZ) {
    const wp = this.wp, wq = this.wq, A = up * 3, M = lo * 3, E = end * 3, off = this.F.off;
    if (w <= 0) return;
    if (w < 1) { tx = mix(wp[E], tx, w); ty = mix(wp[E + 1], ty, w); tz = mix(wp[E + 2], tz, w); }
    const l1 = Math.hypot(off[M], off[M + 1], off[M + 2]), l2 = Math.hypot(off[E], off[E + 1], off[E + 2]);
    let dx = tx - wp[A], dy = ty - wp[A + 1], dz = tz - wp[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
    dx /= d; dy /= d; dz /= d;
    // soften the last stretch so that limbs never snap straight
    const max = (l1 + l2) * 0.999, soft = max * 0.97;
    if (d > soft) d = soft + (max - soft) * (1 - Math.exp(-(d - soft) / (max - soft)));
    d = Math.max(d, Math.abs(l1 - l2) + 0.02);
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    // pole perpendicular to the reach
    let k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k;
    let pl = Math.hypot(px, py, pz);
    if (pl < 1e-4) { px = wp[M] - wp[A]; py = wp[M + 1] - wp[A + 1]; pz = wp[M + 2] - wp[A + 2]; k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; pl = Math.hypot(px, py, pz) || 1; }
    px /= pl; py /= pl; pz /= pl;
    if (w < 1) { // ease the bend plane in too
      let cx = wp[M] - wp[A], cy = wp[M + 1] - wp[A + 1], cz = wp[M + 2] - wp[A + 2]; k = cx * dx + cy * dy + cz * dz; cx -= dx * k; cy -= dy * k; cz -= dz * k;
      const cl = Math.hypot(cx, cy, cz);
      if (cl > 0.02) { px = mix(cx / cl, px, w); py = mix(cy / cl, py, w); pz = mix(cz / cl, pz, w); k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl; }
    }
    const ux = (dx * along + px * out) / l1, uy = (dy * along + py * out) / l1, uz = (dz * along + pz * out) / l1;
    const lx = (dx * (d - along) - px * out) / l2, ly = (dy * (d - along) - py * out) / l2, lz = (dz * (d - along) - pz * out) / l2;
    // hinge axis: the lower bone swings from the upper direction away from the pole
    const hx = py * dz - pz * dy, hy = pz * dx - px * dz, hz = px * dy - py * dx;
    // keep the end's orientation when blending partially
    const e = end * 4; v4[0] = wq[e]; v4[1] = wq[e + 1]; v4[2] = wq[e + 2]; v4[3] = wq[e + 3];
    frameRot(t4, restX, restY, restZ, hingeX, hingeY, hingeZ, ux, uy, uz, hx, hy, hz);
    if (w < 1) qlerp(t4, 0, wq, up * 4, t4, 0, Math.min(1, w * 1.5));
    if (w < 1) { // partial: swing exactly onto the solved direction
      qrot(a3, 0, t4, 0, restX, restY, restZ); qfrom(u4, 0, a3[0], a3[1], a3[2], ux, uy, uz); qmul(t4, 0, u4, 0, t4, 0);
    }
    qinvmul(this.q, up * 4, wq, PAR[up] * 4, t4, 0);
    wq.set(t4, up * 4);
    frameRot(u4, restX, restY, restZ, hingeX, hingeY, hingeZ, lx, ly, lz, hx, hy, hz);
    if (w < 1) { qlerp(u4, 0, wq, lo * 4, u4, 0, Math.min(1, w * 1.5)); qrot(a3, 0, u4, 0, restX, restY, restZ); qfrom(t4, 0, a3[0], a3[1], a3[2], lx, ly, lz); qmul(u4, 0, t4, 0, u4, 0); }
    qinvmul(this.q, lo * 4, wq, up * 4, u4, 0);
    qinvmul(this.q, e, u4, 0, v4, 0);
    this.chain(up);
  }
  // Arms rest along ±X and bend forward (+Z): hinge is -Y on the left, +Y on the right.
  reachArm(s, x, y, z, px, py, pz, w = 1) { const S = SIDE[s]; this.ik(S.arm, S.fore, S.hand, x, y, z, px, py, pz, w, S.sg, 0, 0, 0, -S.sg, 0); }
  // Legs rest along -Y and bend backward: hinge +X.
  reachLeg(s, x, y, z, px, py, pz, w = 1) { const S = SIDE[s]; this.ik(S.thigh, S.shin, S.foot, x, y, z, px, py, pz, w, 0, -1, 0, 1, 0, 0); }
  // Orient a hand: fingers point along f, the palm faces n.
  aimHand(s, fx, fy, fz, nx, ny, nz, w = 1) {
    const S = SIDE[s]; let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let k = nx * fx + ny * fy + nz * fz; nx -= fx * k; ny -= fy * k; nz -= fz * k; l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    // rest: fingers ±X, palm -Y
    const xx = fx * S.sg, xy = fy * S.sg, xz = fz * S.sg, yx = -nx, yy = -ny, yz = -nz;
    qbasis(t4, 0, xx, xy, xz, yx, yy, yz, xy * yz - xz * yy, xz * yx - xx * yz, xx * yy - xy * yx);
    if (w < 1) qlerp(t4, 0, this.wq, S.hand * 4, t4, 0, w);
    this.setWorld(S.hand, t4);
  }
  // Where the grip of a hand is.
  grip(o, s) { const S = SIDE[s], F = this.F, b = S.hand * 3; qrot(o, 0, this.wq, S.hand * 4, S.sg * F.palm, -0.025 * F.k, 0); o[0] += this.wp[b]; o[1] += this.wp[b + 1]; o[2] += this.wp[b + 2]; return o; }
  // Current bend direction of a limb.
  pole(o, up, lo, end) {
    const p = this.wp; let dx = p[end * 3] - p[up * 3], dy = p[end * 3 + 1] - p[up * 3 + 1], dz = p[end * 3 + 2] - p[up * 3 + 2]; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    let x = p[lo * 3] - p[up * 3], y = p[lo * 3 + 1] - p[up * 3 + 1], z = p[lo * 3 + 2] - p[up * 3 + 2]; const k = x * dx + y * dy + z * dz; x -= dx * k; y -= dy * k; z -= dz * k;
    const l = Math.hypot(x, y, z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o;
  }
  // Move a limb's end while keeping its bend plane and end orientation.
  nudge(s, leg, x, y, z) {
    const S = SIDE[s], up = leg ? S.thigh : S.arm, lo = leg ? S.shin : S.fore, end = leg ? S.foot : S.hand, wq = this.wq;
    const keep = c3; this.pole(keep, up, lo, end);
    // blend in the limb's natural bend so that straight limbs stay stable
    if (leg) qrot(d3, 0, wq, up * 4, 0, 0, 1); else qrot(d3, 0, wq, up * 4, 0, 0, -1);
    let px = keep[0] + d3[0] * 0.3, py = keep[1] + d3[1] * 0.3, pz = keep[2] + d3[2] * 0.3;
    const q0 = this.q;
    // solve with minimal twist: swing the existing bones
    const wp = this.wp, off = this.F.off, A = up * 3, M = lo * 3, E = end * 3;
    const l1 = Math.hypot(off[M], off[M + 1], off[M + 2]), l2 = Math.hypot(off[E], off[E + 1], off[E + 2]);
    let dx = x - wp[A], dy = y - wp[A + 1], dz = z - wp[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d;
    d = clamp(d, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995);
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    const e = end * 4; v4[0] = wq[e]; v4[1] = wq[e + 1]; v4[2] = wq[e + 2]; v4[3] = wq[e + 3];
    qfrom(t4, 0, (wp[M] - wp[A]) / l1, (wp[M + 1] - wp[A + 1]) / l1, (wp[M + 2] - wp[A + 2]) / l1, (dx * along + px * out) / l1, (dy * along + py * out) / l1, (dz * along + pz * out) / l1);
    qmul(u4, 0, t4, 0, wq, lo * 4); qrot(b3, 0, t4, 0, (wp[E] - wp[M]) / l2, (wp[E + 1] - wp[M + 1]) / l2, (wp[E + 2] - wp[M + 2]) / l2);
    qmul(w4, 0, t4, 0, wq, up * 4); qinvmul(q0, up * 4, wq, PAR[up] * 4, w4, 0);
    qfrom(t4, 0, b3[0], b3[1], b3[2], (dx * (d - along) - px * out) / l2, (dy * (d - along) - py * out) / l2, (dz * (d - along) - pz * out) / l2);
    qmul(u4, 0, t4, 0, u4, 0); qinvmul(q0, lo * 4, w4, 0, u4, 0); qinvmul(q0, e, u4, 0, v4, 0);
    this.chain(up);
  }
  // Fingers, forearm twist and the rest of the helper bones.
  finish() {
    const q = this.q, f = this.pose.f;
    for (let s = 0; s < 2; s++) {
      const S = SIDE[s], o = s * NF, sg = S.sg, sp = f[o + 4];
      // thumb folds across the palm
      const th = f[o];
      qeuler(q, S.fingers[0][0] * 4, 0.25 * th, sg * (0.55 * th - 0.5 * sp), -sg * 0.35 * th);
      qeuler(q, S.fingers[0][1] * 4, 0, sg * 0.7 * th, -sg * 0.5 * th);
      for (let i = 1; i < 4; i++) {
        const c = f[o + i], [a, b] = S.fingers[i], fan = (i - 2) * 0.22 * sp;
        qeuler(q, a * 4, 0, sg * fan, -sg * c * 1.35);
        qaxis(q, b * 4, 0, 0, 1, -sg * c * 1.75);
      }
      // half of the wrist's roll goes to the forearm
      const h = S.hand * 4; let tx = q[h], tw = q[h + 3]; const l = Math.hypot(tx, tw) || 1; tx /= l; tw /= l;
      if (tw < 0) { tx = -tx; tw = -tw; }
      qlerp(q, S.twist * 4, IDENT, 0, (t4[0] = tx, t4[1] = 0, t4[2] = 0, t4[3] = tw, t4), 0, 0.6);
    }
    this.fk(NT, NB);
  }
}

// Rotation taking rest axes (d0, h0) onto (d1, h1).
const m0 = new Float32Array(4), m1 = new Float32Array(4);
function frameRot(o, ax, ay, az, hx, hy, hz, bx, by, bz, kx, ky, kz) {
  qbasis(m0, 0, ax, ay, az, hx, hy, hz, ay * hz - az * hy, az * hx - ax * hz, ax * hy - ay * hx);
  qbasis(m1, 0, bx, by, bz, kx, ky, kz, by * kz - bz * ky, bz * kx - bx * kz, bx * ky - by * kx);
  // o = m1 * conj(m0)
  const cx = -m0[0], cy = -m0[1], cz = -m0[2], cw = m0[3], x = m1[0], y = m1[1], z = m1[2], w = m1[3];
  o[0] = w * cx + x * cw + y * cz - z * cy; o[1] = w * cy - x * cz + y * cw + z * cx; o[2] = w * cz + x * cy - y * cx + z * cw; o[3] = w * cw - x * cx - y * cy - z * cz;
  return o;
}
