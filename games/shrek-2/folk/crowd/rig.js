// The short skeleton every crowd member shares, and the evaluation of baked motion on it.
// Order matches BONES in tests/shrek-2/folk/crowd/src.py.
export const BONES = ['hips', 'spine', 'chest', 'upperchest', 'neck', 'head', 'jaw',
  'clavicle_l', 'upperarm_l', 'forearm_l', 'hand_l', 'grip_l',
  'clavicle_r', 'upperarm_r', 'forearm_r', 'hand_r', 'grip_r',
  'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r',
  'skirt_l', 'skirt_r', 'prop_r', 'prop_l', 'sway'];
export const PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 10, 3, 12, 13, 14, 15, 0, 17, 18, 0, 20, 21, 0, 0, 15, 10, 3];
export const NB = BONES.length;
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
// Per frame: hip offset xyz, mouth, then one quaternion per bone.
export const HEAD = 4, STRIDE = HEAD + NB * 4;

// Expand a baked motion set into full frames.
export function decodeMotion(meta, T) {
  let n = 0; for (const c of Object.values(meta.clips)) n += c.n;
  const f = new Float32Array(n * STRIDE), clips = {}; let at = 0;
  for (const [name, c] of Object.entries(meta.clips)) {
    const o = at * STRIDE;
    if (c.base) { const b = clips[c.base]; f.copyWithin(o, b.at * STRIDE, (b.at + c.n) * STRIDE); }
    else for (let i = 0; i < c.n; i++) for (let k = 0; k < NB; k++) f[o + i * STRIDE + HEAD + k * 4 + 3] = 1;
    for (let j = 0; j < c.tr.length; j += 3) {
      const t = c.tr[j], src = c.tr[j + 1], moving = c.tr[j + 2], sc = t ? 1 / 2047 : 1 / 2000;
      for (let i = 0; i < c.n; i++) {
        const s = (src + (moving ? i : 0)) * 4, d = o + i * STRIDE + t * 4;
        let x = T[s] * sc, y = T[s + 1] * sc, z = T[s + 2] * sc, w = T[s + 3] * sc;
        if (t) { const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); x *= l; y *= l; z *= l; w *= l; }
        f[d] = x; f[d + 1] = y; f[d + 2] = z; f[d + 3] = w;
      }
    }
    const { tr: _, ...rest } = c; clips[name] = { name, ...rest, at }; at += c.n;
  }
  return { ...meta, f, clips, rest: Float32Array.from(meta.rest) };
}

// Sample a looping clip at phase u (0..1) into out, blending with what is there by w.
export function sample(M, clip, u, out, w = 1) {
  const n = clip.n, x = (u - Math.floor(u)) * n, i0 = Math.min(n - 1, x | 0), t = x - i0, i1 = (i0 + 1) % n;
  const F = M.f, a = (clip.at + i0) * STRIDE, b = (clip.at + i1) * STRIDE;
  for (let k = 0; k < HEAD; k++) { const v = F[a + k] + (F[b + k] - F[a + k]) * t; out[k] = w >= 1 ? v : out[k] + (v - out[k]) * w; }
  for (let k = HEAD; k < STRIDE; k += 4) {
    const ax = F[a + k], ay = F[a + k + 1], az = F[a + k + 2], aw = F[a + k + 3];
    let bx = F[b + k], by = F[b + k + 1], bz = F[b + k + 2], bw = F[b + k + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let qx = ax + (bx - ax) * t, qy = ay + (by - ay) * t, qz = az + (bz - az) * t, qw = aw + (bw - aw) * t;
    if (w < 1) {
      const ox = out[k], oy = out[k + 1], oz = out[k + 2], ow = out[k + 3];
      if (ox * qx + oy * qy + oz * qz + ow * qw < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
      qx = ox + (qx - ox) * w; qy = oy + (qy - oy) * w; qz = oz + (qz - oz) * w; qw = ow + (qw - ow) * w;
    }
    const l = 1 / (Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1);
    out[k] = qx * l; out[k + 1] = qy * l; out[k + 2] = qz * l; out[k + 3] = qw * l;
  }
  return out;
}

// Turn a bone further about its own axes: yaw about Y then pitch about X, applied in the parent frame.
export function turn(P, bone, yaw, pitch) {
  const k = HEAD + bone * 4, cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
  // r = yaw * pitch
  const rx = cy * sx, ry = sy * cx, rz = -sy * sx, rw = cy * cx;
  const x = P[k], y = P[k + 1], z = P[k + 2], w = P[k + 3];
  P[k] = rw * x + rx * w + ry * z - rz * y; P[k + 1] = rw * y - rx * z + ry * w + rz * x; P[k + 2] = rw * z + rx * y - ry * x + rz * w; P[k + 3] = rw * w - rx * x - ry * y - rz * z;
}

const WQ = new Float32Array(NB * 4), WP = new Float32Array(NB * 3);
// Forward kinematics. Writes 3x4 skinning matrices (12 floats per bone) into out at offset o,
// carried into the world by position (px,py,pz), yaw and scale (sx, sy).
export function solve(M, P, out, o, px, py, pz, yaw, sx, sy, hide) {
  const R = M.rest, c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < NB; i++) {
    const k = HEAD + i * 4, p = PARENT[i], q = i * 4, t = i * 3;
    const lx = P[k], ly = P[k + 1], lz = P[k + 2], lw = P[k + 3];
    let x, y, z, w;
    if (p < 0) { x = lx; y = ly; z = lz; w = lw; WP[0] = R[0] + P[0]; WP[1] = R[1] + P[1]; WP[2] = R[2] + P[2]; }
    else {
      const a = p * 4, ax = WQ[a], ay = WQ[a + 1], az = WQ[a + 2], aw = WQ[a + 3], b = p * 3;
      x = aw * lx + ax * lw + ay * lz - az * ly; y = aw * ly - ax * lz + ay * lw + az * lx; z = aw * lz + ax * ly - ay * lx + az * lw; w = aw * lw - ax * lx - ay * ly - az * lz;
      const vx = R[t] - R[b], vy = R[t + 1] - R[b + 1], vz = R[t + 2] - R[b + 2];
      const tx = 2 * (ay * vz - az * vy), ty = 2 * (az * vx - ax * vz), tz = 2 * (ax * vy - ay * vx);
      WP[t] = WP[b] + vx + aw * tx + (ay * tz - az * ty); WP[t + 1] = WP[b + 1] + vy + aw * ty + (az * tx - ax * tz); WP[t + 2] = WP[b + 2] + vz + aw * tz + (ax * ty - ay * tx);
    }
    WQ[q] = x; WQ[q + 1] = y; WQ[q + 2] = z; WQ[q + 3] = w;
    const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - z * w), m02 = 2 * (x * z + y * w);
    const m10 = 2 * (x * y + z * w), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - x * w);
    const m20 = 2 * (x * z - y * w), m21 = 2 * (y * z + x * w), m22 = 1 - 2 * (x * x + y * y);
    const rx = R[t], ry = R[t + 1], rz = R[t + 2];
    const tx = (WP[t] - (m00 * rx + m01 * ry + m02 * rz)) * sx, ty = (WP[t + 1] - (m10 * rx + m11 * ry + m12 * rz)) * sy, tz = (WP[t + 2] - (m20 * rx + m21 * ry + m22 * rz)) * sx;
    const j = o + i * 12;
    if (hide && hide[i]) { // collapse onto the joint
      const hx = WP[t] * sx, hz = WP[t + 2] * sx;
      out[j] = out[j + 1] = out[j + 2] = out[j + 4] = out[j + 5] = out[j + 6] = out[j + 8] = out[j + 9] = out[j + 10] = 0;
      out[j + 3] = px + c * hx + s * hz; out[j + 7] = py + WP[t + 1] * sy; out[j + 11] = pz - s * hx + c * hz; continue;
    }
    const cs = c * sx, ss = s * sx;
    out[j] = cs * m00 + ss * m20; out[j + 1] = cs * m01 + ss * m21; out[j + 2] = cs * m02 + ss * m22; out[j + 3] = px + c * tx + s * tz;
    out[j + 4] = m10 * sy; out[j + 5] = m11 * sy; out[j + 6] = m12 * sy; out[j + 7] = py + ty;
    out[j + 8] = cs * m20 - ss * m00; out[j + 9] = cs * m21 - ss * m01; out[j + 10] = cs * m22 - ss * m02; out[j + 11] = pz - s * tx + c * tz;
  }
  return WP;
}
