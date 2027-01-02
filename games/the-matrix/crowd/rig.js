// The shared skeleton, decoded motion and pose evaluation. Pure; runs in node.

export const NB = 24, NT = 22;
export const B = { hips: 0, spine: 1, chest: 2, upperChest: 3, neck: 4, head: 5, shoulderL: 6, upperArmL: 7, foreArmL: 8, handL: 9,
  shoulderR: 10, upperArmR: 11, foreArmR: 12, handR: 13, thighL: 14, shinL: 15, footL: 16, toeL: 17, thighR: 18, shinR: 19, footR: 20, toeR: 21, fingersL: 22, fingersR: 23 };
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20, 9, 13];
// A pose: root xyz, grip L, grip R, then a local quaternion per tracked bone.
export const Q0 = 5, PS = Q0 + NT * 4;
export const newPose = () => { const p = new Float32Array(PS); for (let i = 0; i < NT; i++) p[Q0 + i * 4 + 3] = 1; return p; };

export const ARM_L = [6, 7, 8, 9], ARM_R = [10, 11, 12, 13], HEAD = [4, 5], UPPER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

/** Decode motion.bin into { m: Rig, f: Rig }. */
export function decodeMotion({ meta, data }) {
  const S = meta.stride, F = meta.frames, raw = data.m, all = new Float32Array(F * PS);
  for (let c = 0; c < S; c++) {
    let v = 0; const lo = c * F, hi = (S + c) * F;
    const dst = c < 3 ? c : Q0 + (((c - 3) / 3) | 0) * 4 + ((c - 3) % 3), k = c < 3 ? 1 / 2000 : 1 / 4096;
    for (let f = 0; f < F; f++) { const z = raw[lo + f] | (raw[hi + f] << 8); v += (z >>> 1) ^ -(z & 1); all[f * PS + dst] = v * k; }
  }
  for (let f = 0; f < F; f++) for (let b = 0; b < NT; b++) {
    const o = f * PS + Q0 + b * 4, x = all[o], y = all[o + 1], z = all[o + 2], l = x * x + y * y + z * z;
    if (l >= 1) { const s = 1 / Math.sqrt(l); all[o] *= s; all[o + 1] *= s; all[o + 2] *= s; all[o + 3] = 0; } else all[o + 3] = Math.sqrt(1 - l);
  }
  const rigs = {};
  for (const sex in meta.rigs) rigs[sex] = new Rig(sex, meta.rigs[sex], all);
  return rigs;
}

export class Rig {
  constructor(sex, d, all) {
    this.sex = sex; this.J = new Float32Array(d.joints.flat()); this.off = new Float32Array(NB * 3);
    for (let i = 1; i < NB; i++) for (let c = 0; c < 3; c++) this.off[i * 3 + c] = this.J[i * 3 + c] - this.J[PARENT[i] * 3 + c];
    this.hand = d.hand; this.eye = d.eye; this.data = all;
    // hinge the fingers curl about
    this.hinge = ['L', 'R'].map(s => { const [f, , n] = d.hand[s]; const a = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]], l = Math.hypot(...a); return a.map(v => v / l); });
    this.groups = {}; this.clips = d.clips.map((c, i) => {
      const k = { ...c, i, speed: c.stride ? c.stride / c.dur : 0 };
      for (let f = 0; f < c.n; f++) { all[(c.o + f) * PS + 3] = c.grip[0]; all[(c.o + f) * PS + 4] = c.grip[1]; }
      (this.groups[c.g] ||= []).push(k); return k;
    });
    this.height = sex === 'm' ? 1.8 : 1.72;
  }
  group(g) { return this.groups[g] || this.groups.idle; }

  /** Sample clip c at phase u (0..1) into out. */
  sample(c, u, out) {
    const n = c.n; let f = c.once ? Math.min(Math.max(u, 0), 1) * (n - 1) : (u - Math.floor(u)) * n;
    let i = f | 0; if (i >= n) i = n - 1;
    const t = f - i, j = i + 1 < n ? i + 1 : c.once ? i : 0, D = this.data, a = (c.o + i) * PS, b = (c.o + j) * PS;
    for (let k = 0; k < Q0; k++) out[k] = D[a + k] + (D[b + k] - D[a + k]) * t;
    for (let k = Q0; k < PS; k += 4) {
      const x = D[a + k], y = D[a + k + 1], z = D[a + k + 2], w = D[a + k + 3];
      let X = D[b + k], Y = D[b + k + 1], Z = D[b + k + 2], W = D[b + k + 3];
      if (x * X + y * Y + z * Z + w * W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; }
      X = x + (X - x) * t; Y = y + (Y - y) * t; Z = z + (Z - z) * t; W = w + (W - w) * t;
      const s = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W);
      out[k] = X * s; out[k + 1] = Y * s; out[k + 2] = Z * s; out[k + 3] = W * s;
    }
    return out;
  }
}

function nlerpAt(o, k, s, m, t) {
  const x = o[k], y = o[k + 1], z = o[k + 2], w = o[k + 3];
  let X = s[m], Y = s[m + 1], Z = s[m + 2], W = s[m + 3];
  if (x * X + y * Y + z * Z + w * W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; }
  X = x + (X - x) * t; Y = y + (Y - y) * t; Z = z + (Z - z) * t; W = w + (W - w) * t;
  const l = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W);
  o[k] = X * l; o[k + 1] = Y * l; o[k + 2] = Z * l; o[k + 3] = W * l;
}
/** Blend `src` into `out` by t, over every bone or only those listed. */
export function blend(out, src, t, bones = null) {
  if (t <= 0) return out;
  if (bones) {
    for (const b of bones) { nlerpAt(out, Q0 + b * 4, src, Q0 + b * 4, t); if (b === 9) out[3] += (src[3] - out[3]) * t; else if (b === 13) out[4] += (src[4] - out[4]) * t; }
    return out;
  }
  if (t >= 1) { out.set(src); return out; }
  for (let k = 0; k < Q0; k++) out[k] += (src[k] - out[k]) * t;
  for (let k = Q0; k < PS; k += 4) nlerpAt(out, k, src, k, t);
  return out;
}

/** Rotate bone b of a pose by an axis-angle in its parent's frame. */
export function twist(p, b, ax, ay, az, ang) {
  const s = Math.sin(ang / 2), X = ax * s, Y = ay * s, Z = az * s, W = Math.cos(ang / 2), k = Q0 + b * 4;
  const x = p[k], y = p[k + 1], z = p[k + 2], w = p[k + 3];
  p[k] = W * x + X * w + Y * z - Z * y; p[k + 1] = W * y + Y * w + Z * x - X * z; p[k + 2] = W * z + Z * w + X * y - Y * x; p[k + 3] = W * w - X * x - Y * y - Z * z;
}

/** Solved skeleton: model-space rotation (quat) and position per bone. */
export class Skeleton {
  constructor(rig) { this.rig = rig; this.q = new Float32Array(NB * 4); this.p = new Float32Array(NB * 3); }

  /** Forward kinematics. look = {yaw, pitch, w} turns the head toward a direction in model space. */
  solve(pose, look = null) {
    const q = this.q, p = this.p;
    q[0] = pose[Q0]; q[1] = pose[Q0 + 1]; q[2] = pose[Q0 + 2]; q[3] = pose[Q0 + 3];
    p[0] = pose[0]; p[1] = pose[1]; p[2] = pose[2];
    for (let i = 1; i < NT; i++) {
      this.step(i, pose[Q0 + i * 4], pose[Q0 + i * 4 + 1], pose[Q0 + i * 4 + 2], pose[Q0 + i * 4 + 3]);
      if (look && look.w > 0.001 && (i === 3 || i === 4 || i === 5)) this.look(i, look);
    }
    for (let h = 0; h < 2; h++) {
      const a = this.rig.hinge[h], ang = pose[3 + h] * 1.25, s = Math.sin(ang / 2);
      this.step(22 + h, a[0] * s, a[1] * s, a[2] * s, Math.cos(ang / 2));
    }
    return this;
  }
  step(i, x, y, z, w) {
    const q = this.q, p = this.p, off = this.rig.off, j = PARENT[i], a = j * 4, X = q[a], Y = q[a + 1], Z = q[a + 2], W = q[a + 3], o = i * 4;
    q[o] = W * x + X * w + Y * z - Z * y; q[o + 1] = W * y + Y * w + Z * x - X * z; q[o + 2] = W * z + Z * w + X * y - Y * x; q[o + 3] = W * w - X * x - Y * y - Z * z;
    const vx = off[i * 3], vy = off[i * 3 + 1], vz = off[i * 3 + 2];
    const tx = 2 * (Y * vz - Z * vy), ty = 2 * (Z * vx - X * vz), tz = 2 * (X * vy - Y * vx);
    p[i * 3] = p[j * 3] + vx + W * tx + (Y * tz - Z * ty); p[i * 3 + 1] = p[j * 3 + 1] + vy + W * ty + (Z * tx - X * tz); p[i * 3 + 2] = p[j * 3 + 2] + vz + W * tz + (X * ty - Y * tx);
  }
  /** Pre-multiply bone i's model rotation by an axis-angle. */
  turn(i, ax, ay, az, ang) {
    const q = this.q, o = i * 4, s = Math.sin(ang / 2), X = ax * s, Y = ay * s, Z = az * s, W = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
    q[o] = W * x + X * w + Y * z - Z * y; q[o + 1] = W * y + Y * w + Z * x - X * z; q[o + 2] = W * z + Z * w + X * y - Y * x; q[o + 3] = W * w - X * x - Y * y - Z * z;
  }
  look(i, L) {
    const q = this.q, o = i * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
    // current forward of this bone
    const fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y);
    const share = (i === 3 ? 0.2 : i === 4 ? 0.45 : 1) * L.w;
    let dy = L.yaw - Math.atan2(fx, fz); dy -= Math.round(dy / 6.283185) * 6.283185;
    const lim = i === 3 ? 0.35 : 1.3; dy = Math.max(-lim, Math.min(lim, dy)) * share;
    this.turn(i, 0, 1, 0, dy);
    if (i > 3) {
      const dp = Math.max(-0.9, Math.min(0.9, L.pitch - Math.asin(Math.max(-1, Math.min(1, fy))))) * share;
      const yaw = Math.atan2(fx, fz) + dy;
      this.turn(i, Math.cos(yaw), 0, -Math.sin(yaw), -dp);
    }
  }
  /** Model-space position of a rest-space point carried by bone i. */
  point(i, x, y, z, out) {
    const q = this.q, J = this.rig.J, o = i * 4, X = q[o], Y = q[o + 1], Z = q[o + 2], W = q[o + 3], vx = x - J[i * 3], vy = y - J[i * 3 + 1], vz = z - J[i * 3 + 2];
    const tx = 2 * (Y * vz - Z * vy), ty = 2 * (Z * vx - X * vz), tz = 2 * (X * vy - Y * vx);
    out[0] = this.p[i * 3] + vx + W * tx + (Y * tz - Z * ty); out[1] = this.p[i * 3 + 1] + vy + W * ty + (Z * tx - X * tz); out[2] = this.p[i * 3 + 2] + vz + W * tz + (X * ty - Y * tx);
    return out;
  }
  /**
   * Write 3x4 skinning matrices, with the placement folded in: position (px,py,pz), yaw, and scale (sw, sh).
   */
  write(out, at, px, py, pz, yaw, sw, sh) {
    const q = this.q, p = this.p, J = this.rig.J, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < NB; i++) {
      const o = i * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
      const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
      const m00 = 1 - 2 * (yy + zz), m01 = 2 * (xy - wz), m02 = 2 * (xz + wy), m10 = 2 * (xy + wz), m11 = 1 - 2 * (xx + zz), m12 = 2 * (yz - wx), m20 = 2 * (xz - wy), m21 = 2 * (yz + wx), m22 = 1 - 2 * (xx + yy);
      const jx = J[i * 3], jy = J[i * 3 + 1], jz = J[i * 3 + 2];
      const tx = (p[i * 3] - (m00 * jx + m01 * jy + m02 * jz)) * sw, ty = (p[i * 3 + 1] - (m10 * jx + m11 * jy + m12 * jz)) * sh, tz = (p[i * 3 + 2] - (m20 * jx + m21 * jy + m22 * jz)) * sw;
      const k = at + i * 12;
      out[k] = (c * m00 + s * m20) * sw; out[k + 1] = (c * m01 + s * m21) * sw; out[k + 2] = (c * m02 + s * m22) * sw; out[k + 3] = px + c * tx + s * tz;
      out[k + 4] = m10 * sh; out[k + 5] = m11 * sh; out[k + 6] = m12 * sh; out[k + 7] = py + ty;
      out[k + 8] = (c * m20 - s * m00) * sw; out[k + 9] = (c * m21 - s * m01) * sw; out[k + 10] = (c * m22 - s * m02) * sw; out[k + 11] = pz + c * tz - s * tx;
    }
  }
}
