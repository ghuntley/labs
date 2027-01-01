// Column-major 4x4 matrices and small vector helpers.
export const m4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };

export function mul(o, a, b) {
  const r = mul.t;
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    r[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    r[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    r[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    r[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  o.set(r);
  return o;
}
mul.t = new Float32Array(16);

export function perspective(o, fovy, aspect, near, far, sx = 0, sy = 0) {
  const f = 1 / Math.tan(fovy / 2);
  o.fill(0);
  o[0] = f / aspect; o[5] = f; o[8] = sx; o[9] = sy;
  o[10] = (far + near) / (near - far); o[11] = -1; o[14] = (2 * far * near) / (near - far);
  return o;
}

export function ortho(o, l, r, b, t, n, f) {
  o.fill(0);
  o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  return o;
}

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

// View matrix from basis vectors (right, up, back) and eye.
export function viewFrom(o, r, u, b, e) {
  o[0] = r[0]; o[4] = r[1]; o[8] = r[2]; o[12] = -dot(r, e);
  o[1] = u[0]; o[5] = u[1]; o[9] = u[2]; o[13] = -dot(u, e);
  o[2] = b[0]; o[6] = b[1]; o[10] = b[2]; o[14] = -dot(b, e);
  o[3] = o[7] = o[11] = 0; o[15] = 1;
  return o;
}

export function lookBasis(fwd, upHint = [0, 1, 0]) {
  const f = norm(fwd);
  let r = cross(f, upHint);
  if (len(r) < 1e-5) r = cross(f, [0, 0, 1]);
  r = norm(r);
  const u = cross(r, f);
  return { r, u, f };
}

// Model matrix: object looks down -Z, +X right, +Y up.
export function basis(o, r, u, f, p, s = 1) {
  o[0] = r[0] * s; o[1] = r[1] * s; o[2] = r[2] * s; o[3] = 0;
  o[4] = u[0] * s; o[5] = u[1] * s; o[6] = u[2] * s; o[7] = 0;
  o[8] = -f[0] * s; o[9] = -f[1] * s; o[10] = -f[2] * s; o[11] = 0;
  o[12] = p[0]; o[13] = p[1]; o[14] = p[2]; o[15] = 1;
  return o;
}

// yaw > 0 turns right (toward +X), pitch > 0 nose up, roll > 0 right wing down.
export function orient(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const f = [sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, sy];
  const u0 = cross(r0, f);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr];
  const u = [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr + r0[2] * sr];
  return { r, u, f };
}

export function rotateAbout(v, axis, a) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(axis, v) * (1 - c), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * d, v[1] * c + x[1] * s + axis[1] * d, v[2] * c + x[2] * s + axis[2] * d];
}

// Inverse of proj*view for a rotation-only view, evaluated so that
// unprojecting NDC stays accurate with a tiny near/far ratio.
export function invertVP(o, proj, view) {
  // view-space ray scale
  const a = proj[0], b = proj[5], A = proj[10], B = proj[14], sx = proj[8], sy = proj[9];
  // clip = (a*x + sx*z, b*y + sy*z, A*z + B, -z)  =>  view = ((cx+sx*cw)/a, (cy+sy*cw)/b, -cw, (cz + A*cw)/B)
  const ip = [1 / a, 0, 0, 0, 0, 1 / b, 0, 0, 0, 0, 0, 1 / B, sx / a, sy / b, -1, A / B];
  for (let c = 0; c < 4; c++) {
    const x = ip[c * 4], y = ip[c * 4 + 1], z = ip[c * 4 + 2], w = ip[c * 4 + 3];
    // transpose of view rotation
    o[c * 4] = view[0] * x + view[1] * y + view[2] * z;
    o[c * 4 + 1] = view[4] * x + view[5] * y + view[6] * z;
    o[c * 4 + 2] = view[8] * x + view[9] * y + view[10] * z;
    o[c * 4 + 3] = w;
  }
  return o;
}
